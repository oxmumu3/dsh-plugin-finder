import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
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
    if (closed || runningSessions.size > 0 || activeRun && !activeRun.done) return;
    const hasQueue = queuedUpdates.size > 0;
    const autoCandidates = persisted.settings.mode === 'auto' ? computeAutoEligibleIds() : [];
    if (!hasQueue && !autoCandidates.length) return;
    clearIdleTimer();
    idleTimer = setTimeout(() => {
      idleTimer = null;
      if (closed || runningSessions.size > 0 || activeRun && !activeRun.done) return;
      if (queuedUpdates.size > 0) {
        const allQueued = [...queuedUpdates.values()];
        const regularBatch = allQueued.filter(x => !x.confirmSelf);
        const batch = regularBatch.length ? regularBatch : allQueued.slice(0, 1);
        for (const entry of batch) queuedUpdates.delete(entry.packageName);
        idleWorkPromise = applyUpdates({
          items: batch.map(entry => ({ packageName: entry.packageName, targetVersion: entry.targetVersion })),
          mode: '空闲队列自动执行',
          confirmSwitch: batch.some(entry => entry.confirmSwitch),
          confirmSelf: batch.some(entry => entry.confirmSelf),
          forceNow: true,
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
            items: eligible.map(packageName => ({ packageName })),
            mode: '空闲自动更新',
            forceNow: true,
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
      if (persisted.ignored[item.id] === target) return false;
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
        headers: { Accept: 'application/json', 'User-Agent': 'dsh-plugin-finder/0.15.0' },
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
      .filter(v => VERSION_RE.test(v) && !v.includes('-') && isNewerVersion(v, installedVersion))
      .sort((a, b) => compareVersions(b, a));
    const latestTag = typeof distTags.latest === 'string' && VERSION_RE.test(distTags.latest) && isNewerVersion(distTags.latest, installedVersion)
      ? distTags.latest
      : newer[0] ?? null;

    if (!latestTag && !newer.length) return { latestVersion: installedVersion, bestCompatibleVersion: installedVersion, behindCount: 0, incompatibleReason: null, releaseSummary: '' };

    const ordered = latestTag && !newer.includes(latestTag) ? [latestTag, ...newer] : newer;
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

    if (bundle.official === true || name.startsWith('@deepseek-ai/')) {
      return { ...base, sourceKind: 'official', latestVersion: installed, bestCompatibleVersion: installed, behindCount: 0, incompatibleReason: null, releaseNotes: '' };
    }
    if (source.startsWith('link:') || source.startsWith('workspace:')) {
      return { ...base, sourceKind: 'link', latestVersion: installed, bestCompatibleVersion: installed, behindCount: 0, incompatibleReason: null, releaseNotes: '' };
    }
    if (source.startsWith('file:')) {
      if (!networkAllowed() || !installed || !VERSION_RE.test(installed)) {
        return { ...base, sourceKind: 'file-private', latestVersion: installed, bestCompatibleVersion: installed, behindCount: 0, incompatibleReason: null, releaseNotes: '' };
      }
      const fetched = await fetchRegistryDoc(name, signal);
      if (!fetched) {
        return { ...base, sourceKind: 'file-private', latestVersion: installed, bestCompatibleVersion: installed, behindCount: 0, incompatibleReason: null, releaseNotes: '' };
      }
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
    if (!installed || !VERSION_RE.test(installed)) {
      return { ...base, sourceKind: 'npm', latestVersion: installed, bestCompatibleVersion: installed, behindCount: 0, incompatibleReason: null, releaseNotes: '' };
    }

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

    if (!analyzed) {
      return { ...base, sourceKind: 'npm', latestVersion: installed, bestCompatibleVersion: installed, behindCount: 0, incompatibleReason: null, releaseNotes: '' };
    }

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

  async function scan({ force = false, signal } = {}) {
    await init();
    if (closed) return buildStatus({ available: false, items: [] });
    if (!force && lastScan && now() - lastCheckedAt < CACHE_TTL_MS) {
      return buildStatus(lastScan);
    }
    if (scanPromise && !force) return scanPromise;

    const run = (async () => {
      const manager = getManager();
      if (!manager || typeof manager.listBundles !== 'function') {
        const empty = { available: false, items: [] };
        lastScan = empty;
        return buildStatus(empty);
      }
      const bundles = await manager.listBundles();
      if (!Array.isArray(bundles)) {
        const empty = { available: false, items: [] };
        lastScan = empty;
        return buildStatus(empty);
      }
      const installedBundles = bundles.filter(b => b && b.installed === true);
      const profileDir = getProfileDir();
      const { manifests, reverseInjected } = await readLocalManifests(profileDir, installedBundles.map(b => b.name));
      const items = await mapConcurrent(installedBundles, 4, bundle => inspectBundleUpdate(bundle, manifests.get(bundle.name), reverseInjected, signal));
      lastCheckedAt = now();
      lastScan = { available: true, items };
      scheduleIdleWork();
      return buildStatus(lastScan);
    })();

    scanPromise = run;
    try {
      return await run;
    } finally {
      if (scanPromise === run) scanPromise = null;
    }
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
    if (!lastScan) return scan({ force: false });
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
              const prev = prevById.get(b.name);
              const installed = text(b.version) || text(manifests.get(b.name)?.version);
              const sourceKind = b.official ? 'official' : text(b.source).startsWith('link:') ? 'link' : text(b.source).startsWith('file:') ? (prev?.sourceKind === 'file' ? 'file' : 'file-private') : 'npm';
              return {
                id: b.name,
                title: text(b.meta?.title) || text(manifests.get(b.name)?.dsh?.title) || b.name,
                description: prev?.description || text(b.meta?.description) || text(b.description) || text(manifests.get(b.name)?.description),
                installed,
                enabled: Boolean(b.enabled),
                source: text(b.source),
                sourceKind,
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
      if (triggerBackground && networkAllowed() && !scanPromise) {
        void scan({ force: true }).catch(() => undefined);
      }
    }
    const full = buildStatus(lastScan ?? { available: false, items: [] });
    return {
      available: full.available,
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

  async function installOrReplaceSingle(manager, item, targetVersion, onStep = () => {}) {
    const requestId = randomUUID();
    const enabled = item.enabled !== false;

    if (item.selfUpdate) {
      onStep('backing-up');
      let res;
      if (typeof manager.installBundle === 'function') {
        onStep('installing');
        try {
          res = await manager.installBundle(`${item.id}@${targetVersion}`, { enabled: true, saveExact: true, registry: 'https://registry.npmjs.org/', requestId });
        } catch {
          res = null;
        }
      }
      if (res?.application === 'applied' || res?.application === 'restart-required') {
        return { ok: true, restartRequired: true, application: res.application };
      }
      if (typeof manager.updateBundle === 'function') {
        onStep('installing');
        const upd = await manager.updateBundle(item.id, targetVersion, { requestId });
        if (upd?.result?.application === 'applied' || upd?.result?.application === 'restart-required') {
          return { ok: true, restartRequired: true, application: upd.result.application };
        }
        return { ok: false, error: upd?.result?.error?.diagnostic || '自身更新未成功，已保留原版本。' };
      }
      return { ok: false, error: '当前宿主不支持自身覆盖更新。' };
    }

    if (item.sourceKind === 'file') {
      const prevSpec = item.source;
      if (typeof manager.removeBundle !== 'function' || typeof manager.installBundle !== 'function') {
        return { ok: false, error: '当前宿主缺少切换源所需的管理器方法。' };
      }
      onStep('backing-up');
      onStep('removing');
      const rem = await manager.removeBundle(item.id);
      if (rem?.application === 'failed' || rem?.application === 'cancelled') {
        return { ok: false, error: rem?.error?.diagnostic || '移除旧本地包失败，未替换。' };
      }
      onStep('installing');
      let inst;
      try {
        inst = await manager.installBundle(`${item.id}@${targetVersion}`, { enabled, saveExact: true, registry: 'https://registry.npmjs.org/', requestId });
      } catch (err) {
        inst = { application: 'failed', error: { diagnostic: err?.message } };
      }
      if (inst?.application === 'applied' || inst?.application === 'restart-required') {
        return { ok: true, restartRequired: item.hasClient || inst.application === 'restart-required', application: inst.application };
      }
      await manager.installBundle(prevSpec, { enabled }).catch(() => undefined);
      return { ok: false, error: inst?.error?.diagnostic || '切回 npm 失败，已自动恢复原本地 .tgz 包。' };
    }

    // Standard npm update
    if (typeof manager.updateBundle === 'function') {
      onStep('backing-up');
      onStep('installing');
      const upd = await manager.updateBundle(item.id, targetVersion, { requestId });
      if (upd?.result?.application === 'applied' || upd?.result?.application === 'restart-required') {
        return { ok: true, restartRequired: item.hasClient || upd.result.application === 'restart-required', application: upd.result.application };
      }
      return { ok: false, error: upd?.result?.error?.diagnostic || '更新失败，宿主已恢复原版本。' };
    }
    if (typeof manager.removeBundle === 'function' && typeof manager.installBundle === 'function') {
      onStep('backing-up');
      onStep('removing');
      const rem = await manager.removeBundle(item.id);
      if (rem?.application === 'failed') return { ok: false, error: '移除旧版失败，未替换。' };
      onStep('installing');
      const inst = await manager.installBundle(`${item.id}@${targetVersion}`, { enabled, saveExact: true, registry: 'https://registry.npmjs.org/', requestId });
      if (inst?.application === 'applied' || inst?.application === 'restart-required') {
        return { ok: true, restartRequired: item.hasClient || inst.application === 'restart-required', application: inst.application };
      }
      await manager.installBundle(`${item.id}@${item.installed}`, { enabled, saveExact: true }).catch(() => undefined);
      return { ok: false, error: '安装新版失败，已自动装回旧版本。' };
    }
    return { ok: false, error: '当前宿主未提供更新接口。' };
  }

  async function applyUpdates({ items, mode = 'manual', confirmSwitch = false, confirmSelf = false, forceNow = false, background = false } = {}) {
    await init();
    if (!Array.isArray(items) || !items.length || items.length > MAX_BATCH_ITEMS) throw new FinderError('INVALID_INPUT', 400);
    if (!lastScan) await scan({ force: false });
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
      if (entry.sourceKind === 'file' && !confirmSwitch) throw new FinderError('INVALID_INPUT', 400);
      if (entry.selfUpdate && !confirmSelf) throw new FinderError('INVALID_INPUT', 400);
      resolved.push({ entry, targetVersion });
    }
    if (resolved.some(r => r.entry.selfUpdate) && resolved.length > 1) {
      throw new FinderError('INVALID_INPUT', 409);
    }
    if (!resolved.length) return { started: false, queued: false, status: buildStatus(lastScan) };

    if (runningSessions.size > 0 && !forceNow) {
      for (const r of resolved) {
        queuedUpdates.set(r.entry.id, {
          packageName: r.entry.id,
          targetVersion: r.targetVersion,
          confirmSwitch: Boolean(confirmSwitch && r.entry.sourceKind === 'file'),
          confirmSelf: Boolean(confirmSelf && r.entry.selfUpdate),
        });
      }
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
      for (let i = 0; i < resolved.length; i += 1) {
        if (closed || runState.cancelled) break;
        const { entry, targetVersion } = resolved[i];
        runState.currentIndex = i;
        runState.items[i].status = 'running';
        runState.step = 'checking';
        const outcome = await installOrReplaceSingle(manager, entry, targetVersion, step => { runState.step = step; });
        runState.step = 'verifying';
        let verified = outcome.ok;
        if (verified) {
          try {
            const freshBundles = await manager.listBundles();
            const found = Array.isArray(freshBundles) ? freshBundles.find(b => b?.name === entry.id) : null;
            if (!found || found.installed !== true || (found.version && found.version !== targetVersion)) verified = false;
          } catch {}
        }
        if (verified) {
          runState.items[i].status = 'done';
          runState.completedCount += 1;
          justUpdatedIds.add(entry.id);
          if (outcome.restartRequired || entry.hasClient || entry.selfUpdate) pendingRestartPackages.add(entry.id);
          const record = {
            id: randomUUID(),
            pluginId: entry.id,
            title: entry.title,
            from: entry.installed,
            to: targetVersion,
            fromSource: entry.sourceKind,
            fromSpec: entry.source || `${entry.id}@${entry.installed}`,
            toSource: 'npm',
            mode: runState.mode,
            updatedAt: new Date(now()).toISOString(),
            hasClient: entry.hasClient || entry.selfUpdate,
            rolledBack: false,
          };
          await persistNext(d => {
            d.history = [record, ...d.history].slice(0, HISTORY_LIMIT);
            delete d.ignored[entry.id];
          });
          autoSummaryItems.push({ pluginId: entry.id, title: entry.title, from: entry.installed, to: targetVersion });
          runState.results.push({ id: entry.id, ok: true, from: entry.installed, to: targetVersion });
        } else {
          runState.items[i].status = 'failed';
          runState.failedCount += 1;
          runState.results.push({ id: entry.id, ok: false, error: outcome.error || '校验未通过，已恢复旧版本。' });
        }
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
      runState.step = 'done';
      runState.done = true;
      await scan({ force: true }).catch(() => undefined);
      return { started: true, queued: false, runId, status: buildStatus(lastScan) };
    });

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

    return withPluginInstallationLock(manager, 'finder-updates', async () => {
      const rem = await manager.removeBundle(record.pluginId);
      if (rem?.application === 'failed') throw new FinderError('PLUGIN_INSTALL_FAILED', 500);
      const restoreSpec = record.fromSource === 'file' && record.fromSpec?.startsWith('file:')
        ? record.fromSpec
        : `${record.pluginId}@${record.from}`;
      const inst = await manager.installBundle(restoreSpec, { enabled: true, saveExact: true });
      if (inst?.application !== 'applied' && inst?.application !== 'restart-required') {
        await manager.installBundle(`${record.pluginId}@${record.to}`, { enabled: true, saveExact: true }).catch(() => undefined);
        throw new FinderError('PLUGIN_INSTALL_FAILED', 500);
      }
      justUpdatedIds.delete(record.pluginId);
      if (record.hasClient || inst.application === 'restart-required') pendingRestartPackages.add(record.pluginId);
      await persistNext(d => {
        const target = d.history.find(row => row.id === historyId);
        if (target) target.rolledBack = true;
      });
      await scan({ force: true }).catch(() => undefined);
      return buildStatus(lastScan);
    });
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
