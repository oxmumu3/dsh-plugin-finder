import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCatalogArchive } from './catalog-archive.js';
import { getActiveCommunityCatalog } from './community-catalog.js';
import { featuredCatalog } from './featured-catalog.js';
import { assessCompatibility } from '../catalog/index.mjs';
import { FinderError } from './contracts.js';
import { compareVersions, isNewerVersion } from './featured.js';
import { withPluginInstallationLock } from './plugin-installation.js';

const CACHE_TTL_MS = 30 * 60 * 1000;
const HISTORY_LIMIT = 50;
const MAX_BATCH_ITEMS = 25;
const FETCH_TIMEOUT_MS = 8000;
const GITHUB_NOTES_TIMEOUT_MS = 4000;
const REGISTRY_URLS = ['https://registry.npmjs.org/', 'https://registry.npmmirror.com/'];
const DEFAULT_TRUSTED = [
  '@oxmumu3/dsh-project-companion',
  '@oxmumu3/dsh-family-assistant',
  '@oxmumu3/dsh-agent-twin',
  '@oxmumu3/dsh-incidental-learn',
  '@oxmumu3/dot-memory',
  '@oxmumu3/dsh-superagent',
];
const PACKAGE_RE = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;
const VERSION_RE = /^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const text = value => (typeof value === 'string' ? value : '');
const isObj = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const clone = value => structuredClone(value);

const applied = result => ['applied', 'restart-required'].includes(result?.application);
const diagnostic = (result, fallback) => text(result?.error?.diagnostic || result?.message).slice(0, 300) || fallback;
const publicFeatured = new Set(featuredCatalog.filter(e => e.status === 'available' && e.install?.spec?.startsWith('https://registry.npmjs.org/')).map(e => e.components[0]));
function registrySource(name, spec) {
  const raw = text(spec).replace(/^npm:/, '');
  return raw.startsWith(name + '@') && /^[~^]?[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(raw.slice(name.length + 1));
}

function classifySource(bundle, manifest, self) {
  const { name, source = '' } = bundle;
  if (bundle.official || name.startsWith('@deepseek-ai/')) return 'official';
  if (source.startsWith('workspace:') || source.startsWith('link:')) return 'link';
  if (bundle.private === true || manifest?.private === true || manifest?.publishConfig?.access === 'restricted'
    || manifest?.name && manifest.name !== name || !PACKAGE_RE.test(name)) return 'file-private';
  if (source.startsWith('file:')) {
    // An arbitrary local archive is not permission to search public registries by name.
    const published = self || publicFeatured.has(name) || (getActiveCommunityCatalog()?.entries ?? []).some(e => e.npmName === name);
    return published && /\.tgz$/i.test(source) ? 'file' : 'file-private';
  }
  return bundle.update === 'registry' || registrySource(name, source) ? 'npm' : 'file-private';
}

async function archiveDigest(spec, name, version) {
  try {
    const filename = fileURLToPath(spec);
    const stat = await fs.lstat(filename);
    if (!stat.isFile() || stat.size > 16 * 1024 * 1024) return null;
    const bytes = await fs.readFile(filename);
    const manifest = JSON.parse(readCatalogArchive(bytes).get('package.json').toString('utf8'));
    if (manifest.name !== name || manifest.version !== version || manifest.private === true || !manifest.dsh?.bundle) return null;
    return createHash('sha256').update(bytes).digest('hex');
  } catch { return null; }
}

function defaultPersisted() {
  return {
    schemaVersion: 1,
    settings: {
      mode: 'manual',
      scope: 'trusted',
      minorPatchOnly: true,
      trustedPackages: [...DEFAULT_TRUSTED],
    },
    ignored: {},
    history: [],
    lastAutoRunSummary: null,
  };
}

function normalizePersisted(raw) {
  const base = defaultPersisted();
  if (!isObj(raw) || raw.schemaVersion !== 1) return base;
  if (isObj(raw.settings)) {
    if (raw.settings.mode === 'manual' || raw.settings.mode === 'auto') base.settings.mode = raw.settings.mode;
    if (raw.settings.scope === 'trusted' || raw.settings.scope === 'all') base.settings.scope = raw.settings.scope;
    if (typeof raw.settings.minorPatchOnly === 'boolean') base.settings.minorPatchOnly = raw.settings.minorPatchOnly;
    if (Array.isArray(raw.settings.trustedPackages)) {
      base.settings.trustedPackages = [...new Set(raw.settings.trustedPackages.filter(n => typeof n === 'string' && PACKAGE_RE.test(n)).slice(0, 100))];
    }
  }
  if (isObj(raw.ignored)) {
    for (const [k, v] of Object.entries(raw.ignored)) {
      if (PACKAGE_RE.test(k) && typeof v === 'string' && VERSION_RE.test(v)) base.ignored[k] = v;
    }
  }
  if (Array.isArray(raw.history)) {
    base.history = raw.history.filter(row => isObj(row) && typeof row.id === 'string' && PACKAGE_RE.test(row.pluginId || '')).slice(0, HISTORY_LIMIT);
  }
  if (isObj(raw.lastAutoRunSummary) && Number.isInteger(raw.lastAutoRunSummary.count)) {
    base.lastAutoRunSummary = {
      at: text(raw.lastAutoRunSummary.at),
      count: raw.lastAutoRunSummary.count,
      items: Array.isArray(raw.lastAutoRunSummary.items) ? raw.lastAutoRunSummary.items.slice(0, 20) : [],
      dismissed: Boolean(raw.lastAutoRunSummary.dismissed),
    };
  }
  return base;
}

function majorOf(version) {
  const m = /^(\d+)\./.exec(text(version).trim());
  return m ? Number(m[1]) : null;
}

function formatRequirements(incompatible) {
  if (!incompatible) return '';
  if (typeof incompatible === 'string') return incompatible;
  const req = incompatible.requirements;
  if (isObj(req)) {
    const parts = Object.entries(req).map(([k, v]) => `${k} ${v}`);
    if (parts.length) return `需要 ${parts.join('、')}`;
  }
  return '不满足当前宿主兼容范围';
}

function dshRangeFromManifest(manifest) {
  if (typeof manifest?.engines?.dsh === 'string' && manifest.engines.dsh.trim()) return manifest.engines.dsh.trim();
  const peers = Object.entries(manifest?.peerDependencies ?? {})
    .filter(([name]) => name === '@deepseek-ai/dsh' || name.startsWith('@deepseek-ai/dsh-'))
    .map(([, range]) => range)
    .filter(range => typeof range === 'string' && !['*', 'workspace:*', 'workspace:^', 'workspace:~'].includes(range));
  return peers[0] ?? '';
}

function githubSlugFromRepo(repo) {
  const raw = typeof repo === 'string' ? repo : repo?.url;
  if (!raw) return null;
  const cleaned = raw.replace(/^git\+/, '').replace(/\.git$/i, '').replace(/^ssh:\/\/git@github\.com\//i, 'https://github.com/');
  try {
    const u = new URL(cleaned);
    if (u.hostname.toLowerCase() !== 'github.com') return null;
    const parts = u.pathname.split('/').filter(Boolean);
    if (parts.length < 2) return null;
    if (!/^[A-Za-z0-9_.-]+$/.test(parts[0]) || !/^[A-Za-z0-9_.-]+$/.test(parts[1])) return null;
    return `${parts[0]}/${parts[1]}`;
  } catch {
    return null;
  }
}

function stripMarkdown(input) {
  return text(input)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_`>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 800);
}

async function mapConcurrent(items, limit, worker) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, Math.max(1, items.length)) }, async () => {
    while (next < items.length) {
      const idx = next++;
      out[idx] = await worker(items[idx], idx);
    }
  }));
  return out;
}

export function createPluginUpdateManager({
  ctx,
  store,
  model = null,
  hostVersion = '',
  nodeVersion = process.versions.node,
  platform = process.platform,
  fetchImpl = globalThis.fetch,
  now = Date.now,
  signal: lifetimeSignal,
  allowNetworkInTests = false,
  selfPackageName = '@oxmumu3/dsh-plugin-finder',
  idleQuietMs = 10000,
} = {}) {
  let closed = false;
  let initialized = null;
  let persisted = defaultPersisted();
  let saveQueue = Promise.resolve();

  let lastScan = null;
  let lastCheckedAt = 0;
  let scanPromise = null;
  let activeRun = null;
  let activeRunPromise = null;
  let idleTimer = null;
  let refreshTimer = null;
  const failedAutoTargets = new Map();
  let lastScanError = '';
  let rollingBack = false;
  const queuedUpdates = new Map();
  let idleWorkPromise = null;
  const pendingRestartPackages = new Set();
  const justUpdatedIds = new Set();
  const runningSessions = new Set();
  const briefCache = new Map();
  const notesCache = new Map();
  const disposers = [];

  const env = typeof process !== 'undefined' ? process?.env : undefined;
  const hasMockFetch = typeof fetchImpl === 'function' && fetchImpl !== globalThis.fetch;
  const networkAllowed = () => (allowNetworkInTests === true && hasMockFetch)
    || (globalThis.__dshCiNetwork?.nonLoopbackAllowed !== false
      && !env?.DSH_CI_OS_SANDBOX
      && !env?.NODE_TEST_CONTEXT);

  function getManager() {
    try { return ctx?.get?.('pluginManager', false); } catch { return undefined; }
  }

  function getProfileDir() {
    try {
      const dir = ctx?.get?.('profileContext', false)?.dir;
      return typeof dir === 'string' && path.isAbsolute(dir) ? dir : null;
    } catch {
      return null;
    }
  }

  async function init() {
    if (!initialized) {
      initialized = (async () => {
        if (!store?.read) return;
        try {
          const raw = await store.read();
          persisted = normalizePersisted(raw);
        } catch {
          persisted = defaultPersisted();
        }
      })();
    }
    return initialized;
  }

  function persistNext(mutator) {
    saveQueue = saveQueue.catch(() => undefined).then(async () => {
      await init();
      const draft = clone(persisted);
      mutator(draft);
      persisted = normalizePersisted(draft);
      if (store?.write) {
        await store.write(clone(persisted));
      }
      return persisted;
    });
    return saveQueue;
  }

  function attachSessionListeners() {
    if (typeof ctx?.on !== 'function') return;
    try {
      const off1 = ctx.on('agent/status', payload => {
        const id = payload?.agent?.id ?? payload?.sessionId;
        if (!id) return;
        if (payload?.status === 'running') runningSessions.add(String(id));
        else runningSessions.delete(String(id));
        onSessionActivityChange();
      });
      if (typeof off1 === 'function') disposers.push(off1);
    } catch {}
    try {
      const off2 = ctx.on('api-session/status', (sessionId, running) => {
        if (!sessionId) return;
        if (running) runningSessions.add(String(sessionId));
        else runningSessions.delete(String(sessionId));
        onSessionActivityChange();
      });
      if (typeof off2 === 'function') disposers.push(off2);
    } catch {}
  }

  attachSessionListeners();

  function clearIdleTimer() {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  }

  function onSessionActivityChange() {
    if (closed) return;
    if (runningSessions.size > 0) {
      clearIdleTimer();
      return;
    }
    scheduleIdleWork();
  }

  function scheduleIdleWork() {
    if (closed || rollingBack || runningSessions.size > 0 || activeRun && !activeRun.done) return;
    const hasQueue = queuedUpdates.size > 0;
    const autoCandidates = persisted.settings.mode === 'auto' ? computeAutoEligibleIds() : [];
    if (!hasQueue && !autoCandidates.length) return;
    clearIdleTimer();
    idleTimer = setTimeout(() => {
      idleTimer = null;
      if (closed || rollingBack || runningSessions.size > 0 || activeRun && !activeRun.done) return;
      if (queuedUpdates.size > 0) {
        const allQueued = [...queuedUpdates.values()];
        const regularBatch = allQueued.filter(x => !x.confirmSelf);
        const batch = regularBatch.length ? regularBatch.slice(0, MAX_BATCH_ITEMS) : allQueued.slice(0, 1);
        for (const entry of batch) queuedUpdates.delete(entry.packageName);
        idleWorkPromise = applyUpdates({
          items: batch.map(entry => ({ packageName: entry.packageName, targetVersion: entry.targetVersion })),
          mode: '空闲队列自动执行',
          confirmSwitch: batch.some(entry => entry.confirmSwitch),
          confirmSelf: batch.some(entry => entry.confirmSelf),
        }).then(res => {
          if (queuedUpdates.size > 0) scheduleIdleWork();
          return res;
        }).catch(() => undefined);
        return;
      }
      if (persisted.settings.mode === 'auto') {
        const eligible = computeAutoEligibleIds();
        if (eligible.length) {
          idleWorkPromise = applyUpdates({
            items: eligible.slice(0, MAX_BATCH_ITEMS).map(packageName => ({ packageName })),
            mode: '空闲自动更新',
          }).catch(() => undefined);
        }
      }
    }, Math.max(0, idleQuietMs));
  }

  function computeAutoEligibleIds() {
    if (!lastScan?.items?.length || persisted.settings.mode !== 'auto') return [];
    const trusted = new Set(persisted.settings.trustedPackages);
    return lastScan.items.filter(item => {
      if (item.sourceKind !== 'npm') return false;
      if (item.selfUpdate || item.startupCritical) return false;
      if (item.incompatibleReason) return false;
      const target = item.bestCompatibleVersion || item.latestVersion;
      if (!target || !isNewerVersion(target, item.installed)) return false;
      if (persisted.ignored[item.id] === target || failedAutoTargets.get(item.id) === target) return false;
      if (persisted.settings.scope === 'trusted' && !trusted.has(item.id)) return false;
      if (persisted.settings.minorPatchOnly) {
        const fromMaj = majorOf(item.installed);
        const toMaj = majorOf(target);
        if (fromMaj !== null && toMaj !== null && toMaj > fromMaj) return false;
      }
      return true;
    }).map(item => item.id);
  }

  async function readLocalManifests(profileDir, bundleNames) {
    const manifests = new Map();
    const reverseInjected = new Set();
    if (!profileDir) return { manifests, reverseInjected };
    const baseModules = path.resolve(profileDir, 'node_modules');
    await Promise.all(bundleNames.map(async name => {
      if (!PACKAGE_RE.test(name)) return;
      const target = path.resolve(baseModules, name, 'package.json');
      const rel = path.relative(baseModules, target);
      if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return;
      try {
        const pkg = JSON.parse(await fs.readFile(target, 'utf8'));
        manifests.set(name, pkg);
        const injects = pkg?.dsh?.client?.inject;
        if (Array.isArray(injects)) {
          for (const dep of injects) {
            if (typeof dep === 'string' && PACKAGE_RE.test(dep)) reverseInjected.add(dep);
          }
        }
      } catch {}
    }));
    return { manifests, reverseInjected };
  }

  async function fetchJson(url, timeoutMs, signal) {
    if (!networkAllowed() || typeof fetchImpl !== 'function') return null;
    const signals = [signal, lifetimeSignal, AbortSignal.timeout(timeoutMs)].filter(Boolean);
    const combined = AbortSignal.any(signals);
    try {
      const res = await fetchImpl(url, {
        method: 'GET',
        redirect: 'follow',
        signal: combined,
        headers: { Accept: 'application/json', 'User-Agent': 'dsh-plugin-finder/0.16.2' },
      });
      if (!res?.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async function fetchRegistryDoc(packageName, signal) {
    const encoded = encodeURIComponent(packageName).replace(/%40/g, '@');
    for (const base of REGISTRY_URLS) {
      const doc = await fetchJson(`${base}${encoded}`, FETCH_TIMEOUT_MS, signal);
      if (doc && isObj(doc.versions)) return { doc, registry: base };
    }
    return null;
  }

  function evaluateManifestCompat(manifest) {
    const range = dshRangeFromManifest(manifest);
    if (range && hostVersion) {
      const res = assessCompatibility({ compatibility: { dsh: range } }, hostVersion);
      if (res.status === 'incompatible') return `需要 DSH ${range}（当前 ${hostVersion}）`;
    }
    if (manifest?.engines?.node && nodeVersion) {
      const res = assessCompatibility({ compatibility: { dsh: manifest.engines.node } }, nodeVersion);
      if (res.status === 'incompatible') return `需要 Node ${manifest.engines.node}`;
    }
    if (Array.isArray(manifest?.os) && platform) {
      const blocked = manifest.os.includes('!' + platform)
        || (manifest.os.some(x => !String(x).startsWith('!')) && !manifest.os.includes(platform));
      if (blocked) return `不支持当前系统 ${platform}`;
    }
    return null;
  }

  function analyzeRegistryDoc(doc, installedVersion) {
    const versions = isObj(doc?.versions) ? doc.versions : {};
    const distTags = isObj(doc?.['dist-tags']) ? doc['dist-tags'] : {};
    const time = isObj(doc?.time) ? doc.time : {};
    const newer = Object.keys(versions)
      .filter(v => VERSION_RE.test(v) && !v.includes('-') && isNewerVersion(v, installedVersion)
        && !versions[v]?.deprecated && versions[v]?.dsh?.bundle)
      .sort((a, b) => compareVersions(b, a));
    if (!newer.length) return { latestVersion: installedVersion, bestCompatibleVersion: installedVersion, behindCount: 0, incompatibleReason: null, releaseSummary: '' };
    const latestTag = newer.includes(distTags.latest) ? distTags.latest : newer[0];
    const ordered = [latestTag, ...newer.filter(v => v !== latestTag && !isNewerVersion(v, latestTag))];
    const latestManifest = versions[latestTag || ordered[0]] || {};
    const latestCompatError = evaluateManifestCompat(latestManifest);

    let bestCompatible = null;
    for (const v of ordered) {
      const m = versions[v];
      if (!m || m.deprecated || !m.dsh?.bundle) continue;
      if (!evaluateManifestCompat(m)) {
        bestCompatible = v;
        break;
      }
    }

    const repoSlug = githubSlugFromRepo(latestManifest.repository || doc.repository);
    return {
      latestVersion: latestTag || ordered[0],
      bestCompatibleVersion: bestCompatible,
      behindCount: newer.length || (latestTag ? 1 : 0),
      incompatibleReason: latestCompatError,
      publishedAt: text(time[bestCompatible || latestTag || ordered[0]]),
      repoSlug,
      fallbackDescription: text(latestManifest.description || doc.description),
    };
  }

  async function resolveReleaseNotes(packageName, version, repoSlug, fallbackDescription, signal) {
    const cacheKey = `${packageName}@${version}`;
    if (notesCache.has(cacheKey)) return notesCache.get(cacheKey);
    let notes = '';
    if (repoSlug && networkAllowed()) {
      for (const tag of [`v${version}`, version]) {
        const data = await fetchJson(`https://api.github.com/repos/${repoSlug}/releases/tags/${encodeURIComponent(tag)}`, GITHUB_NOTES_TIMEOUT_MS, signal);
        const body = stripMarkdown(data?.body);
        if (body) { notes = body; break; }
      }
    }
    if (!notes) notes = text(fallbackDescription).slice(0, 300);
    notesCache.set(cacheKey, notes);
    return notes;
  }

  async function inspectBundleUpdate(bundle, localManifest, reverseInjected, signal) {
    const name = text(bundle.name);
    const installed = text(bundle.version) || text(localManifest?.version);
    const source = text(bundle.source);
    const title = text(bundle.meta?.title) || text(localManifest?.dsh?.title) || name;
    const description = text(bundle.meta?.description) || text(bundle.description) || text(localManifest?.description);
    const selfUpdate = name === selfPackageName;
    const hasClient = Boolean(localManifest?.dsh?.client);
    const startupCritical = Boolean(localManifest?.dsh?.client?.immediately) || reverseInjected.has(name);
    const trusted = persisted.settings.trustedPackages.includes(name);
    const base = {
      id: name,
      title,
      description,
      installed,
      enabled: Boolean(bundle.enabled),
      source,
      hasClient,
      startupCritical,
      selfUpdate,
      trusted,
      justUpdated: justUpdatedIds.has(name),
      ignoredVersion: persisted.ignored[name] ?? null,
    };

    const sourceKind = classifySource(bundle, localManifest, selfUpdate);
    const unchanged = { ...base, sourceKind, latestVersion: installed, bestCompatibleVersion: installed, behindCount: 0, incompatibleReason: null, releaseNotes: '' };
    if (['official', 'link', 'file-private'].includes(sourceKind)) return unchanged;
    if (!networkAllowed() || !VERSION_RE.test(installed)) return { ...unchanged, unchecked: true };
    if (sourceKind === 'file') {
      const fetched = await fetchRegistryDoc(name, signal);
      if (!fetched) return { ...unchanged, unchecked: true };
      const analyzed = analyzeRegistryDoc(fetched.doc, installed);
      const target = analyzed.bestCompatibleVersion || analyzed.latestVersion;
      const releaseNotes = target && isNewerVersion(target, installed)
        ? await resolveReleaseNotes(name, target, analyzed.repoSlug, analyzed.fallbackDescription || description, signal)
        : '';
      return {
        ...base,
        sourceKind: 'file',
        canSwitchToNpm: Boolean(analyzed.bestCompatibleVersion && isNewerVersion(analyzed.bestCompatibleVersion, installed)),
        latestVersion: analyzed.latestVersion || installed,
        bestCompatibleVersion: analyzed.bestCompatibleVersion,
        behindCount: analyzed.behindCount,
        incompatibleReason: analyzed.incompatibleReason,
        releaseNotes,
        aiBrief: briefCache.get(`${name}@${target}`) ?? null,
      };
    }

    // Standard npm / registry bundle
    const manager = getManager();
    let analyzed = null;
    if (networkAllowed() && typeof manager?.listVersions === 'function') {
      try {
        const listed = await manager.listVersions(name, {}, signal);
        if (listed?.status === 'listed' && Array.isArray(listed.versions)) {
          const candidates = listed.versions
            .filter(v => v && typeof v.version === 'string' && VERSION_RE.test(v.version) && !v.prerelease && !v.deprecated && v.bundle !== false && isNewerVersion(v.version, installed))
            .sort((a, b) => compareVersions(b.version, a.version));
          if (!candidates.length) {
            analyzed = { latestVersion: installed, bestCompatibleVersion: installed, behindCount: 0, incompatibleReason: null, repoSlug: githubSlugFromRepo(localManifest?.repository), fallbackDescription: description };
          } else {
            const latestItem = candidates[0];
            const compatItem = candidates.find(v => !v.incompatible);
            analyzed = {
              latestVersion: latestItem.version,
              bestCompatibleVersion: compatItem?.version ?? null,
              behindCount: candidates.length,
              incompatibleReason: latestItem.incompatible ? formatRequirements(latestItem.incompatible) : null,
              repoSlug: githubSlugFromRepo(localManifest?.repository),
              fallbackDescription: description,
            };
          }
        }
      } catch {}
    }

    if (!analyzed && networkAllowed()) {
      const fetched = await fetchRegistryDoc(name, signal);
      if (fetched) analyzed = analyzeRegistryDoc(fetched.doc, installed);
    }

    if (!analyzed) return { ...unchanged, unchecked: true };

    const target = analyzed.bestCompatibleVersion || analyzed.latestVersion;
    const releaseNotes = target && isNewerVersion(target, installed)
      ? await resolveReleaseNotes(name, target, analyzed.repoSlug, analyzed.fallbackDescription || description, signal)
      : '';
    return {
      ...base,
      sourceKind: 'npm',
      latestVersion: analyzed.latestVersion || installed,
      bestCompatibleVersion: analyzed.bestCompatibleVersion,
      behindCount: analyzed.behindCount,
      incompatibleReason: analyzed.incompatibleReason,
      releaseNotes,
      aiBrief: briefCache.get(`${name}@${target}`) ?? null,
    };
  }

  function scheduleRefresh() {
    if (closed || !networkAllowed()) return;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => {
      refreshTimer = null;
      if (!closed) void scan({ force: true }).catch(() => {});
    }, CACHE_TTL_MS);
    refreshTimer.unref?.();
  }

  async function scan({ force = false, signal } = {}) {
    await init();
    if (closed) return buildStatus({ available: false, items: [] });
    if (scanPromise) {
      await scanPromise;
      if (!force) return buildStatus(lastScan);
      if (scanPromise) return scan({ signal });
    }
    if (!force && lastScan && lastCheckedAt && now() - lastCheckedAt < CACHE_TTL_MS) return buildStatus(lastScan);
    const run = (async () => {
      const manager = getManager();
      const bundles = await manager?.listBundles?.();
      if (!Array.isArray(bundles)) throw new FinderError('PLUGIN_INSTALL_UNAVAILABLE', 503);
      const installed = bundles.filter(b => b?.installed === true && typeof b.name === 'string');
      const { manifests, reverseInjected } = await readLocalManifests(getProfileDir(), installed.map(b => b.name));
      const items = await mapConcurrent(installed, 4, b => inspectBundleUpdate(b, manifests.get(b.name), reverseInjected, signal));
      lastScanError = '';
      lastScan = { available: true, items };
    })().catch(() => {
      lastScanError = '暂时无法核对已装插件，请重新检查。';
      lastScan = { available: false, items: [] };
    }).finally(() => {
      lastCheckedAt = now();
      scanPromise = null;
      scheduleRefresh();
      scheduleIdleWork();
    });
    scanPromise = run;
    await run;
    return buildStatus(lastScan);
  }

  function actionableTarget(item) {
    if (!item || ['official', 'link', 'file-private'].includes(item.sourceKind)) return null;
    const target = item.incompatibleReason ? item.bestCompatibleVersion : (item.bestCompatibleVersion || item.latestVersion);
    return target && item.installed && isNewerVersion(target, item.installed) ? target : null;
  }

  function hasActionableUpdate(item) {
    const target = actionableTarget(item);
    return Boolean(target && persisted.ignored[item.id] !== target);
  }

  function buildStatus(scanState) {
    const items = (scanState?.items ?? []).map(item => ({
      ...item,
      targetVersion: actionableTarget(item),
      hasUpdate: hasActionableUpdate(item),
      trusted: persisted.settings.trustedPackages.includes(item.id),
      ignoredVersion: persisted.ignored[item.id] ?? null,
      justUpdated: justUpdatedIds.has(item.id),
    }));
    const updatableCount = items.filter(hasActionableUpdate).length;
    return {
      available: Boolean(scanState?.available),
      hostVersion: hostVersion || null,
      lastCheckedAt: lastCheckedAt ? new Date(lastCheckedAt).toISOString() : null,
      checking: Boolean(scanPromise),
      checkError: lastScanError,
      uncheckedCount: items.filter(i => i.unchecked).length,
      waitingForIdle: Boolean(idleTimer),
      sessionBusy: runningSessions.size > 0,
      busySessions: runningSessions.size,
      queuedIds: [...queuedUpdates.keys()],
      pendingRestartCount: pendingRestartPackages.size,
      pendingRestartPackages: [...pendingRestartPackages],
      updatableCount,
      settings: clone(persisted.settings),
      lastAutoRunSummary: persisted.lastAutoRunSummary ? clone(persisted.lastAutoRunSummary) : null,
      activeRun: activeRun ? clone(activeRun) : null,
      items,
      history: clone(persisted.history),
    };
  }

  async function status() {
    await init();
    if (!lastScan || (!scanPromise && (!lastCheckedAt || now() - lastCheckedAt >= CACHE_TTL_MS))) return scan();
    return buildStatus(lastScan);
  }

  async function summary({ triggerBackground = false, refreshLocal = false } = {}) {
    await init();
    if (!lastScan || refreshLocal) {
      const manager = getManager();
      if (manager && typeof manager.listBundles === 'function') {
        try {
          const bundles = await manager.listBundles();
          if (Array.isArray(bundles)) {
            const installedBundles = bundles.filter(b => b && b.installed === true);
            const prevById = new Map((lastScan?.items ?? []).map(item => [item.id, item]));
            const profileDir = getProfileDir();
            const { manifests, reverseInjected } = await readLocalManifests(profileDir, installedBundles.map(b => b.name));
            const items = installedBundles.map(b => {
              const cached = prevById.get(b.name);
              const installed = text(b.version) || text(manifests.get(b.name)?.version);
              const sourceKind = classifySource(b, manifests.get(b.name), b.name === selfPackageName);
              const prev = cached?.installed === installed && cached.sourceKind === sourceKind && cached.source === text(b.source) ? cached : null;
              return {
                id: b.name,
                title: text(b.meta?.title) || text(manifests.get(b.name)?.dsh?.title) || b.name,
                description: prev?.description || text(b.meta?.description) || text(b.description) || text(manifests.get(b.name)?.description),
                installed,
                enabled: Boolean(b.enabled),
                source: text(b.source),
                sourceKind,
                unchecked: ['npm', 'file'].includes(sourceKind) && (!prev || Boolean(prev.unchecked)),
                selfUpdate: b.name === selfPackageName,
                startupCritical: Boolean(manifests.get(b.name)?.dsh?.client?.immediately) || reverseInjected.has(b.name),
                hasClient: Boolean(manifests.get(b.name)?.dsh?.client),
                latestVersion: prev?.latestVersion && isNewerVersion(prev.latestVersion, installed) ? prev.latestVersion : installed,
                bestCompatibleVersion: prev?.bestCompatibleVersion && isNewerVersion(prev.bestCompatibleVersion, installed) ? prev.bestCompatibleVersion : installed,
                behindCount: prev?.latestVersion && isNewerVersion(prev.latestVersion, installed) ? (prev.behindCount || 1) : 0,
                incompatibleReason: prev?.latestVersion && isNewerVersion(prev.latestVersion, installed) ? (prev.incompatibleReason ?? null) : null,
                releaseNotes: prev?.releaseNotes ?? '',
                aiBrief: prev?.aiBrief ?? null,
                justUpdated: justUpdatedIds.has(b.name),
              };
            });
            lastScan = { available: true, items };
          }
        } catch {}
      }
    }
    const due = triggerBackground && networkAllowed() && !scanPromise && (!lastCheckedAt || now() - lastCheckedAt >= CACHE_TTL_MS);
    if (due) void scan().catch(() => {});
    const full = buildStatus(lastScan ?? { available: false, items: [] });
    return {
      available: full.available,
      checking: Boolean(due || full.checking),
      checkError: full.checkError,
      uncheckedCount: full.uncheckedCount,
      waitingForIdle: full.waitingForIdle,
      totalCount: full.items.length,
      updatableCount: full.updatableCount,
      pendingRestartCount: full.pendingRestartCount,
      lastCheckedAt: full.lastCheckedAt,
      lastAutoRunSummary: full.lastAutoRunSummary,
      items: full.items.map(item => ({
        id: item.id,
        title: item.title,
        installed: item.installed,
        targetVersion: actionableTarget(item),
        sourceKind: item.sourceKind,
        startupCritical: item.startupCritical,
        selfUpdate: item.selfUpdate,
        incompatibleReason: item.incompatibleReason ?? null,
        hasUpdate: hasActionableUpdate(item),
        justUpdated: item.justUpdated,
      })),
    };
  }

  async function readBundle(manager, id) {
    const list = await manager.listBundles();
    if (!Array.isArray(list)) throw new FinderError('PLUGIN_INSTALL_UNAVAILABLE', 503);
    const matches = list.filter(b => b?.name === id && b.installed === true);
    if (matches.length > 1) throw new FinderError('PLUGIN_INSTALL_CONFLICT', 409);
    return matches[0];
  }

  function matchesInstall(bundle, record, original) {
    if (!bundle || bundle.version !== (original ? record.from : record.to) || bundle.enabled !== record.enabled || bundle.error) return false;
    if (original && record.fromSource === 'file') {
      try { return fileURLToPath(bundle.source) === fileURLToPath(record.fromSpec); } catch { return false; }
    }
    return registrySource(record.pluginId, bundle.source) || bundle.update === 'registry';
  }

  async function restoreOriginal(manager, record) {
    const file = record.fromSource === 'file';
    if (file && (!record.digest || record.digest !== await archiveDigest(record.fromSpec, record.pluginId, record.from))) {
      throw new Error('原本地安装包缺失或内容已改变，请找回原文件再恢复。');
    }
    const spec = file ? record.fromSpec : record.pluginId + '@' + record.from;
    const result = await manager.installBundle(spec, {
      enabled: record.enabled, saveExact: true, expected: { name: record.pluginId, version: record.from },
    });
    if (!applied(result)) throw new Error(diagnostic(result, '原版本安装失败。'));
    if (!matchesInstall(await readBundle(manager, record.pluginId), record, true)) {
      throw new Error('恢复后未能核实原版本、来源和启用状态。');
    }
    return result;
  }

  async function installOrReplaceSingle(manager, item, record, run) {
    const { pluginId: id, to: target, enabled } = record;
    const requestId = randomUUID();
    const mayStart = () => !closed && !run.cancelled && !runningSessions.size;
    const file = item.sourceKind === 'file';
    const useHost = !file && !item.selfUpdate && typeof manager.updateBundle === 'function';
    const removeFirst = !item.selfUpdate && !useHost;
    let removed = false;
    let hostRestore;
    let result;
    try {
      run.step = 'backing-up';
      if (file) {
        record.digest = await archiveDigest(item.source, id, item.installed);
        if (!record.digest) return { ok: false, error: '无法核实原本地安装包。请找回原文件再切换来源，未移除当前版本。' };
      }
      if (!matchesInstall(await readBundle(manager, id), record, true)) {
        return { ok: false, error: '当前版本、启用状态或来源有变，请重新检查。' };
      }
      if (!mayStart()) return { deferred: true };
      if (useHost) {
        run.step = 'installing';
        const update = await manager.updateBundle(id, target, { requestId });
        result = update?.result;
        hostRestore = update?.restore;
      } else {
        if (typeof manager.installBundle !== 'function') return { ok: false, error: '当前宿主无法安装指定版本。' };
        if (removeFirst) {
          run.step = 'removing';
          const removal = await manager.removeBundle(id);
          if (!applied(removal)) return { ok: false, error: diagnostic(removal, '移除未完成，请核对当前版本。') };
          removed = true;
          if (!mayStart()) throw new Error('已暂停升级。');
        }
        run.step = 'installing';
        result = await manager.installBundle(id + '@' + target, {
          enabled, saveExact: true, registry: REGISTRY_URLS[0], requestId, expected: { name: id, version: target },
        });
      }
      if (!applied(result)) throw new Error(diagnostic(result, '更新未完成。'));
      run.step = 'verifying';
      if (!matchesInstall(await readBundle(manager, id), record, false)) throw new Error('未能核实新版、来源和启用状态。');
      return { ok: true, restartRequired: result.application === 'restart-required' || item.hasClient || item.selfUpdate };
    } catch (error) {
      const failure = { ok: false, error: diagnostic(error, '更新中断。') };
      try {
        const current = await readBundle(manager, id);
        if (matchesInstall(current, record, true)) return { ...failure, originalVerified: true };
        if (!current && removed) {
          const restored = await restoreOriginal(manager, record);
          return { ...failure, originalVerified: true, restartRequired: restored.application === 'restart-required' || item.hasClient };
        }
        if (current && !matchesInstall(current, record, false)) {
          return { ...failure, restoreError: '本机状态与原记录不一致，请到插件管理器核对。' };
        }
        return { ...failure, recoveryPending: true, restoreError: diagnostic(hostRestore, '尚未恢复原版本。') };
      } catch (restoreError) {
        return { ...failure, recoveryPending: true, restoreError: diagnostic(restoreError, '恢复结果未能核实。') };
      }
    }
  }

  async function applyUpdates({ items, mode = 'manual', confirmSwitch = false, confirmSelf = false, background = false } = {}) {
    await init();
    if (!Array.isArray(items) || !items.length || items.length > MAX_BATCH_ITEMS) throw new FinderError('INVALID_INPUT', 400);
    if (closed || rollingBack) throw new FinderError('BUSY', 409);
    if (!lastScan || scanPromise || !lastCheckedAt || now() - lastCheckedAt >= CACHE_TTL_MS) await scan();
    const manager = getManager();
    if (!manager || typeof manager.listBundles !== 'function') throw new FinderError('PLUGIN_INSTALL_UNAVAILABLE', 503);

    const byId = new Map((lastScan?.items ?? []).map(item => [item.id, item]));
    const resolved = [];
    for (const req of items) {
      const id = typeof req === 'string' ? req : req?.packageName;
      if (!id || !PACKAGE_RE.test(id)) throw new FinderError('INVALID_INPUT', 400);
      const entry = byId.get(id);
      if (!entry) throw new FinderError('INVALID_INPUT', 400);
      const explicitTarget = typeof req === 'object' && typeof req.targetVersion === 'string' && VERSION_RE.test(req.targetVersion)
        ? req.targetVersion
        : null;
      const safeTarget = actionableTarget(entry);
      if (explicitTarget && entry.incompatibleReason && explicitTarget !== entry.bestCompatibleVersion) {
        throw new FinderError('PLUGIN_INCOMPATIBLE', 409);
      }
      const targetVersion = explicitTarget || safeTarget;
      if (!targetVersion || !isNewerVersion(targetVersion, entry.installed)) continue;
      if (entry.incompatibleReason && targetVersion !== entry.bestCompatibleVersion) {
        throw new FinderError('PLUGIN_INCOMPATIBLE', 409);
      }
      if (!safeTarget || safeTarget !== targetVersion || !['file', 'npm'].includes(entry.sourceKind)) throw new FinderError('PLUGIN_INSTALL_CONFLICT', 409);
      if (entry.sourceKind === 'file' && confirmSwitch !== true) throw new FinderError('INVALID_INPUT', 400);
      if (entry.selfUpdate && confirmSelf !== true) throw new FinderError('INVALID_INPUT', 400);
      resolved.push({ entry, targetVersion });
    }
    if (resolved.some(r => r.entry.selfUpdate) && resolved.length > 1) {
      throw new FinderError('INVALID_INPUT', 409);
    }
    if (!resolved.length) return { started: false, queued: false, status: buildStatus(lastScan) };

    function enqueue({ entry, targetVersion }) {
      queuedUpdates.set(entry.id, {
        packageName: entry.id, targetVersion,
        confirmSwitch: Boolean(confirmSwitch && entry.sourceKind === 'file'),
        confirmSelf: Boolean(confirmSelf && entry.selfUpdate),
      });
    }
    if (runningSessions.size > 0) {
      if (mode !== '空闲自动更新') resolved.forEach(enqueue);
      scheduleIdleWork();
      return { started: false, queued: true, queuedIds: [...queuedUpdates.keys()], status: buildStatus(lastScan) };
    }

    if (activeRun && !activeRun.done) {
      throw new FinderError('BUSY', 409);
    }

    const runId = randomUUID();
    const runState = {
      id: runId,
      mode: text(mode) || 'manual',
      items: resolved.map(r => ({ id: r.entry.id, title: r.entry.title, from: r.entry.installed, target: r.targetVersion, status: 'pending' })),
      currentIndex: 0,
      step: 'checking',
      completedCount: 0,
      failedCount: 0,
      cancelled: false,
      done: false,
      results: [],
    };
    activeRun = runState;

    const executeRun = withPluginInstallationLock(manager, 'finder-updates', async () => {
      const autoSummaryItems = [];
      const automatic = runState.mode === '空闲自动更新';
      const postpone = start => {
        runState.deferred = true;
        for (const r of resolved.slice(start)) {
          if (!automatic) enqueue(r);
          const item = runState.items.find(i => i.id === r.entry.id);
          if (item) item.status = 'deferred';
        }
      };
      for (let i = 0; i < resolved.length; i += 1) {
        if (closed || runState.cancelled) break;
        if (runningSessions.size) { postpone(i); break; }
        const { entry, targetVersion } = resolved[i];
        if (automatic && !computeAutoEligibleIds().includes(entry.id)) { runState.items[i].status = 'skipped'; continue; }
        runState.currentIndex = i;
        runState.items[i].status = 'running';
        runState.step = 'checking';
        const record = {
          id: randomUUID(), pluginId: entry.id, title: entry.title,
          from: entry.installed, to: targetVersion, fromSource: entry.sourceKind, fromSpec: entry.source,
          enabled: entry.enabled, toSource: 'npm', mode: runState.mode, updatedAt: new Date(now()).toISOString(),
          hasClient: entry.hasClient || entry.selfUpdate, rolledBack: false,
        };
        const outcome = await installOrReplaceSingle(manager, entry, record, runState);
        if (outcome.deferred) {
          if (!closed && !runState.cancelled) postpone(i);
          break;
        }
        if (outcome.restartRequired) pendingRestartPackages.add(entry.id);
        if (outcome.ok) {
          runState.items[i].status = 'done';
          runState.completedCount += 1;
          justUpdatedIds.add(entry.id);
          failedAutoTargets.delete(entry.id);
          autoSummaryItems.push({ pluginId: entry.id, title: entry.title, from: entry.installed, to: targetVersion });
          runState.results.push({ id: entry.id, ok: true, from: entry.installed, to: targetVersion });
        } else {
          runState.items[i].status = 'failed';
          runState.failedCount += 1;
          failedAutoTargets.set(entry.id, targetVersion);
          if (outcome.recoveryPending) Object.assign(record, { recoveryPending: true, error: outcome.error, restoreError: outcome.restoreError });
          runState.results.push({ id: entry.id, ...outcome, ...(record.recoveryPending ? { historyId: record.id } : {}) });
        }
        if (outcome.ok || record.recoveryPending) await persistNext(d => {
          d.history = [record, ...d.history].slice(0, HISTORY_LIMIT);
          if (outcome.ok) delete d.ignored[entry.id];
        });
      }
      if (runState.mode === '空闲自动更新' && autoSummaryItems.length) {
        await persistNext(d => {
          d.lastAutoRunSummary = {
            at: new Date(now()).toISOString(),
            count: autoSummaryItems.length,
            items: autoSummaryItems,
            dismissed: false,
          };
        });
      }
    }).catch(error => {
      runState.error = diagnostic(error, '更新记录未完成，请核对已装版本。');
      for (const { entry, targetVersion } of resolved) failedAutoTargets.set(entry.id, targetVersion);
    }).finally(async () => {
      for (const item of runState.items) {
        if (item.status === 'running' || item.status === 'pending') item.status = runState.cancelled ? 'cancelled' : 'stopped';
      }
      runState.step = 'done';
      runState.done = true;
      if (!closed) await scan({ force: true }).catch(() => {});
    }).then(() => ({ started: true, queued: false, runId, status: buildStatus(lastScan) }));

    activeRunPromise = executeRun;
    if (background) {
      void executeRun.catch(() => undefined);
      return { started: true, queued: false, runId, status: buildStatus(lastScan) };
    }
    return executeRun;
  }

  function cancelActive() {
    if (activeRun && !activeRun.done) {
      activeRun.cancelled = true;
    }
    queuedUpdates.clear();
    clearIdleTimer();
    return buildStatus(lastScan);
  }

  async function rollback({ historyId } = {}) {
    await init();
    if (typeof historyId !== 'string' || !historyId) throw new FinderError('INVALID_INPUT', 400);
    const record = persisted.history.find(row => row.id === historyId);
    if (!record || record.rolledBack) throw new FinderError('INVALID_INPUT', 400);
    const manager = getManager();
    if (!manager || typeof manager.removeBundle !== 'function' || typeof manager.installBundle !== 'function') {
      throw new FinderError('PLUGIN_INSTALL_UNAVAILABLE', 503);
    }

    if (closed || runningSessions.size || activeRun && !activeRun.done || rollingBack) throw new FinderError('BUSY', 409);
    rollingBack = true;
    clearIdleTimer();
    try {
      return await withPluginInstallationLock(manager, 'finder-rollback', async () => {
        const current = await readBundle(manager, record.pluginId);
        if (current && current.version !== record.to || !current && !record.recoveryPending) throw new FinderError('PLUGIN_INSTALL_CONFLICT', 409);
        const enabled = typeof current?.enabled === 'boolean' ? current.enabled : record.enabled;
        if (typeof enabled !== 'boolean') throw new FinderError('PLUGIN_INSTALL_CONFLICT', 409);
        const source = { ...record, enabled };
        if (current && !matchesInstall(current, source, false)) throw new FinderError('PLUGIN_INSTALL_CONFLICT', 409);
        if (record.fromSource === 'file' && (!record.digest || record.digest !== await archiveDigest(record.fromSpec, record.pluginId, record.from))) {
          throw new FinderError('PLUGIN_INSTALL_INVALID', 409);
        }
        if (closed || runningSessions.size) throw new FinderError('BUSY', 409);
        if (current && record.pluginId !== selfPackageName) {
          const removal = await manager.removeBundle(record.pluginId);
          if (!applied(removal)) throw new FinderError('PLUGIN_INSTALL_FAILED', 500);
        }
        let restored;
        try {
          restored = await restoreOriginal(manager, source);
        } catch (error) {
          let recoveryError = '';
          try {
            if (current && !await readBundle(manager, record.pluginId)) {
              const result = await manager.installBundle(record.pluginId + '@' + record.to, { enabled, saveExact: true });
              if (!applied(result)) throw new Error(diagnostic(result, '恢复当前版本失败。'));
            }
            if (!matchesInstall(await readBundle(manager, record.pluginId), source, false)) throw new Error('当前版本未能核实。');
          } catch (second) { recoveryError = diagnostic(second, '恢复失败。'); }
          await persistNext(d => {
            const target = d.history.find(row => row.id === historyId);
            if (target) Object.assign(target, { enabled, recoveryPending: Boolean(recoveryError), error: diagnostic(error, '回退未完成。'), restoreError: recoveryError });
          });
          throw new FinderError('PLUGIN_INSTALL_FAILED', 500);
        }
        justUpdatedIds.delete(record.pluginId);
        queuedUpdates.delete(record.pluginId);
        failedAutoTargets.set(record.pluginId, record.to);
        if (record.hasClient || restored.application === 'restart-required') pendingRestartPackages.add(record.pluginId);
        await persistNext(d => {
          const target = d.history.find(row => row.id === historyId);
          if (target) Object.assign(target, { rolledBack: true, recoveryPending: false, error: '', restoreError: '' });
          d.ignored[record.pluginId] = record.to;
        });
        if (activeRun?.done) activeRun = null;
        return await scan({ force: true });
      });
    } finally {
      rollingBack = false;
      scheduleIdleWork();
    }
  }

  async function summarizeBrief({ packageName, signal } = {}) {
    await init();
    if (typeof packageName !== 'string' || !PACKAGE_RE.test(packageName)) throw new FinderError('INVALID_INPUT', 400);
    if (!lastScan) await scan({ force: false, signal });
    const item = lastScan?.items?.find(x => x.id === packageName);
    if (!item) throw new FinderError('INVALID_INPUT', 404);
    const target = item.bestCompatibleVersion || item.latestVersion;
    const key = `${packageName}@${target}`;
    if (briefCache.has(key)) {
      return { packageName, targetVersion: target, brief: briefCache.get(key), cached: true };
    }
    if (typeof model?.call !== 'function') {
      throw new FinderError('MODEL_UNAVAILABLE', 503);
    }
    const res = await model.call({
      system: '你是 DSH 插件更新助手。请用1-2句平实中文总结插件更新说明：新增了什么、有无风险或破坏性变更、是否值得升级。禁止编造说明里没有的功能。',
      data: {
        packageName: item.id,
        title: item.title,
        installed: item.installed,
        targetVersion: target,
        sourceKind: item.sourceKind,
        startupCritical: item.startupCritical,
        releaseNotes: item.releaseNotes || item.description,
      },
      signal,
      maxTokens: 280,
    });
    const brief = text(res?.text).trim().slice(0, 500);
    if (brief) briefCache.set(key, brief);
    return { packageName, targetVersion: target, brief, cached: false };
  }

  async function updateSettings(patch = {}) {
    await init();
    if (!isObj(patch)) throw new FinderError('INVALID_INPUT', 400);
    await persistNext(d => {
      if (patch.mode === 'manual' || patch.mode === 'auto') d.settings.mode = patch.mode;
      if (patch.scope === 'trusted' || patch.scope === 'all') d.settings.scope = patch.scope;
      if (typeof patch.minorPatchOnly === 'boolean') d.settings.minorPatchOnly = patch.minorPatchOnly;
      if (Array.isArray(patch.trustedPackages)) {
        d.settings.trustedPackages = [...new Set(patch.trustedPackages.filter(n => typeof n === 'string' && PACKAGE_RE.test(n)).slice(0, 100))];
      }
    });
    scheduleIdleWork();
    return buildStatus(lastScan);
  }

  async function setIgnored({ packageName, version = null } = {}) {
    await init();
    if (typeof packageName !== 'string' || !PACKAGE_RE.test(packageName)) throw new FinderError('INVALID_INPUT', 400);
    if (version !== null && (typeof version !== 'string' || !VERSION_RE.test(version))) throw new FinderError('INVALID_INPUT', 400);
    await persistNext(d => {
      if (version === null) delete d.ignored[packageName];
      else d.ignored[packageName] = version;
    });
    if (version === null) failedAutoTargets.delete(packageName);
    scheduleIdleWork();
    return buildStatus(lastScan);
  }

  async function dismissAutoNotice() {
    await init();
    await persistNext(d => {
      if (d.lastAutoRunSummary) d.lastAutoRunSummary.dismissed = true;
    });
    return buildStatus(lastScan);
  }

  function close() {
    closed = true;
    clearIdleTimer();
    clearTimeout(refreshTimer);
    while (disposers.length) {
      try { disposers.pop()(); } catch {}
    }
  }

  return {
    init,
    scan,
    status,
    summary,
    applyUpdates,
    cancelActive,
    rollback,
    summarizeBrief,
    updateSettings,
    setIgnored,
    dismissAutoNotice,
    waitForIdleWork: async () => { await idleWorkPromise; await activeRunPromise; },
    close,
  };
}
