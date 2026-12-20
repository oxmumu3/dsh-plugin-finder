import { createHash } from 'node:crypto';
import { assessCompatibility, inferCapabilities } from '../catalog/index.mjs';
import {fullCatalog,repositoryOf,safeRepositoryPath as safePath} from './supply.js';
import {getCommunityEntry} from './community-catalog.js';
import {recordProgress, currentProgressId} from './progress.js';

const INDEX_URL = 'https://awesome-dsh-plugin.com/index.json';
const FULL_URL = 'https://awesome-dsh-plugin.com/plugins.json';
const TOPIC_URL = 'https://github.com/topics/dsh-plugin';
const TTL = 5 * 60 * 1000;
const ALLOWED_HOSTS = new Set(['awesome-dsh-plugin.com', 'api.github.com', 'registry.npmjs.org', 'raw.githubusercontent.com']);
const sha256 = value => createHash('sha256').update(value).digest('hex');
const localized = value => typeof value === 'string' ? value : value?.zh ?? value?.en ?? Object.values(value ?? {}).find(text => typeof text === 'string') ?? '';
const unique = values => [...new Set(values.filter(Boolean))];
const GENERIC_TERMS=new Set(['插件','需要','支持','生成','使用','进行','一个','相关','作者','自述','实际','验证','待核','信息','平台','来源','公开','日期','展示','条目']);

function sourceIdentity(candidate){return JSON.stringify([candidate.install.packageName,candidate.install.version,candidate.install.type,candidate.install.spec]);}
function distinctCandidateIds(candidates){
  const counts=new Map();for(const candidate of candidates)counts.set(candidate.name,(counts.get(candidate.name)??0)+1);
  const ids=new Set();return candidates.map(candidate=>{
    const id=counts.get(candidate.name)>1?candidate.name.slice(0,175)+'~'+sha256(sourceIdentity(candidate)).slice(0,24):candidate.id;
    if(ids.has(id))throw new Error('Distinct author source identities could not be separated');ids.add(id);
    return id===candidate.id?candidate:{...candidate,id};
  });
}

function abortIfNeeded(...signals) {
  if (signals.some(signal => signal?.aborted)) throw new DOMException('Discovery cancelled', 'AbortError');
}

function termsFor(intent) {
  const phrases = unique([...(intent?.queries ?? []), ...(intent?.capabilities ?? [])].map(value => String(value).toLowerCase().normalize('NFKC').trim()).filter(Boolean));
  const terms = new Set();
  for (const phrase of phrases) {
    for (const term of phrase.match(/[a-z0-9][a-z0-9._-]{1,}/g) ?? []) if (!['plugin', 'plugins', 'dsh', 'the', 'and', 'with'].includes(term)) terms.add(term);
    for (const segment of phrase.match(/[\p{Script=Han}]+/gu) ?? []) {
      if (segment.length>=2&&segment.length <= 8&&!GENERIC_TERMS.has(segment)) terms.add(segment);
      for (let i = 0; i < segment.length - 1; i++) if (!GENERIC_TERMS.has(segment.slice(i, i + 2))) terms.add(segment.slice(i, i + 2));
    }
  }
  return [...terms].slice(0, 70);
}

function rankEntry(entry, terms, secondaryTerms=[], queryGroups=[]) {
  const name = String(entry.name ?? '').toLowerCase();
  const description = typeof entry.description === 'string' ? entry.description : Object.values(entry.description ?? {}).join(' ');
  const haystack = [name, localized(entry.title), description, ...(entry.metadata?.keywords ?? [])].join(' ').toLowerCase();
  const primary=terms.reduce((score,term)=>score+(name.includes(term)?8:haystack.includes(term)?3:0),0);
  const secondary=Math.min(6,secondaryTerms.reduce((score,term)=>score+(name.includes(term)?2:haystack.includes(term)?1:0),0));
  // Reward coverage across the user's distinct queries, not just keyword-rich names.
  // The bounded bonus is a retrieval clue, never capability or execution proof.
  const coverage=queryGroups.length?queryGroups.reduce((sum,group)=>sum+group.filter(term=>haystack.includes(term)).length/group.length,0)/queryGroups.length:0;
  return primary?primary*4+secondary+Math.round(coverage*80):terms.length?Math.min(secondary,1):secondary;
}

function versionOf(entry, hostVersion) {
  const versions = (entry.versions ?? []).filter(version => typeof version.version === 'string' && version.source && assessCompatibility({ compatibility: { dsh: version.engines?.dsh } }, hostVersion).status !== 'incompatible');
  const stable = versions.filter(version => !version.version.includes('-'));
  const pool = stable.length ? stable : versions;
  return pool.find(version => version.version === entry.defaultVersion) ?? pool.sort((a, b) => b.version.localeCompare(a.version, 'en', { numeric: true }))[0];
}

function dshRange(manifest) {
  if (typeof manifest.engines?.dsh === 'string') return manifest.engines.dsh;
  const peers = Object.entries(manifest.peerDependencies ?? {}).filter(([name]) => name === '@deepseek-ai/dsh' || name.startsWith('@deepseek-ai/dsh-')).map(([, range]) => range).filter(range => !['*', 'workspace:*', 'workspace:^', 'workspace:~'].includes(range));
  return peers.length ? unique(peers) : null;
}

function keyRequirement(documentation) {
  const text = String(documentation);
  // "Cannot run without a key" is a requirement, not a keyless declaration.
  // Give explicit prohibitions on keyless use precedence over a nearby free
  // phrase; optional higher-limit features are handled separately below.
  const noKeyless = /(?:cannot|can't|can’t|can not|will not|won't|unable to)[^.\n]{0,40}(?:run|work|operate|function|start|be used)[^.\n]{0,30}without[^.\n]{0,20}api[ -]?key|\bno\s+keyless\s+(?:mode|access|support)\b|(?:没有|不提供|不支持)[^。\n]{0,10}(?:免\s*key|无密钥)[^。\n]{0,10}(?:模式|访问)|没有[^。\n]{0,15}(?:api\s*key|密钥)[^。\n]{0,12}(?:无法|不能)(?:运行|使用)/i.test(text);
  if (noKeyless) return 'required';
  const free = /no\s+(?:(?:additional|extra|separate)\s+)?api[ -]?keys?\s+(?:is\s+|are\s+)?required|without\s+(?:an?\s+)?(?:extra\s+)?api[ -]?key|无需[^。\n]{0,20}(?:api\s*key|密钥)|免\s*key/i.test(text);
  const optional = /(?:api[ -]?key[^\n。]{0,40}(?:optional|可选)|(?:optional|可选)[^\n。]{0,40}api[ -]?key)/i.test(text);
  const required = /(?:requires?|需要|必填|必须)[^\n。]{0,25}(?:api[ -]?key|密钥)|api[ -]?key[^\n。]{0,30}(?:is required|必填)/i.test(text);
  // Only an explicit default local path establishes this narrower capability.
  // Unknown documentation, a DSH mention, or optional local mode alone do not.
  const localDefault=/(?:默认|default)[^\n。]{0,55}(?:词法|lexical|本地|local)[^\n。]{0,55}(?:不调模型|零模型调用|no model calls?)[^\n。]{0,30}(?:不联网|no network|offline)/i.test(text);
  const hostAccount=/(?:existing DSH model channel|复用[^\n。]{0,15}DSH[^\n。]{0,15}(?:模型|账号|账户))/i.test(text)&&/(?:no separate model credentials (?:are )?(?:needed|required)|无需[^\n。]{0,15}(?:额外|独立)[^\n。]{0,10}(?:密钥|key))/i.test(text);
  const localRetrieval=/(?:retrieval and indexing|检索[、和与]索引)[^\n。]{0,55}(?:100%\s+locally|完全本地|全部本地|本地运行)/i.test(text);
  const reusedHostRoute=/(?:model channel you already configured in DSH|model calls? reuse[^\n。]{0,30}host[^\n。]{0,15}ctx\.llm|(?:沿用|复用)[^\n。]{0,25}(?:DSH|宿主)[^\n。]{0,25}(?:模型通道|ctx\.llm))/i.test(text);
  if(localDefault||hostAccount||localRetrieval&&reusedHostRoute)return required?'required':optional?'optional':'not-required';
  return free ? optional || required ? 'optional' : 'not-required' : optional ? 'optional' : required ? 'required' : 'unknown';
}

export function createDiscovery({ market, fetchImpl = fetch, now = () => new Date(), signal: externalLifetimeSignal,searchTimeoutMs=45000,authorTimeoutMs=8000,sourceTimeoutMs=25000,onFullCatalog,readLocalCatalog } = {}) {
  const ownLifetime = new AbortController();
  const lifetimeSignal = AbortSignal.any([ownLifetime.signal, externalLifetimeSignal].filter(Boolean));
  const cache = new Map();
  const readmeCache = new Map();
  const README_TTL = 30 * 60 * 1000;
  const milliseconds = () => { const value = now(); return value instanceof Date ? value.getTime() : Number(value); };
  const iso = () => new Date(milliseconds()).toISOString();

  async function waitForHost(promise, signal) {
    abortIfNeeded(signal, lifetimeSignal);
    const signals = [signal, lifetimeSignal].filter(Boolean);
    if (!signals.length) return promise;
    const combined = AbortSignal.any(signals);
    return new Promise((resolve, reject) => {
      const abort = () => { combined.removeEventListener('abort', abort); reject(new DOMException('Discovery cancelled', 'AbortError')); };
      combined.addEventListener('abort', abort, { once: true });
      Promise.resolve(promise).then(value => { combined.removeEventListener('abort', abort); resolve(value); }, error => { combined.removeEventListener('abort', abort); reject(error); });
    });
  }

  const validRetryAfter = value => {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text) return false;
    if (/^\d+$/.test(text)) return Number(text) > 0;
    const time = Date.parse(text);
    return Number.isFinite(time) && time > Date.now();
  };

  async function read(url, { signal, maxBytes = 512 * 1024, method = 'GET' } = {}) {
    abortIfNeeded(signal, lifetimeSignal);
    const target = new URL(url);
    if (target.protocol !== 'https:' || target.username || target.password || target.port || !ALLOWED_HOSTS.has(target.hostname)) throw new Error('Source URL outside the read-only HTTPS allowlist');
    const signals = [signal, lifetimeSignal, AbortSignal.timeout(Math.max(15000, sourceTimeoutMs))].filter(Boolean);
    const response = await waitForHost(fetchImpl(target.href, { method, redirect: 'error', signal: AbortSignal.any(signals), headers: { 'User-Agent': 'dsh-plugin-finder/0.2 live-discovery', Accept: 'application/json, text/plain;q=0.8' } }), signal);
    abortIfNeeded(signal, lifetimeSignal);
    if (method === 'HEAD' && response.status === 404) return null;
    if (!response.ok) {
      // Only authoritative signals are trusted: GitHub 429, an exhausted
      // x-ratelimit-remaining, or a valid Retry-After. A tiny JSON body check was
      // removed so a large or hostile body cannot be read, held or leave an open
      // stream, and a phrase like "not a rate limit" can never match.
      const status = response.status;
      const host = target.hostname;
      const github = host === 'api.github.com';
      const error = new Error(`HTTP ${status} from ${host}`);
      error.status = status; error.sourceHost = host;
      if (status === 429) {
        if (github) error.rateLimited = true;
        else error.sourceRateLimited = true;
      } else if (status === 403 && github) {
        const remaining = response.headers.get('x-ratelimit-remaining');
        const retryAfter = response.headers.get('retry-after');
        error.rateLimited = remaining === '0' || validRetryAfter(retryAfter);
      }
      throw error;
    }
    if (method === 'HEAD') return '';
    if (Number(response.headers.get('content-length')) > maxBytes) throw new Error('Source exceeds response size limit');
    const chunks = []; let bytes = 0;
    for await (const chunk of response.body ?? []) {
      abortIfNeeded(signal, lifetimeSignal); bytes += chunk.byteLength;
      if (bytes > maxBytes) throw new Error('Source exceeds response size limit');
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks).toString('utf8');
  }

  async function json(url, { signal, maxBytes } = {}) {
    const previous = cache.get(url);
    if (previous && milliseconds() - previous.at < TTL) return { value: previous.value, status: 'cached', fetchedAt: previous.fetchedAt };
    try {
      const value = JSON.parse(await read(url, { signal, maxBytes }));
      const record = { value, at: milliseconds(), fetchedAt: iso() }; cache.set(url, record);
      return { value, status: 'live', fetchedAt: record.fetchedAt };
    } catch (error) {
      abortIfNeeded(signal, lifetimeSignal);
      if (previous) return { value: previous.value, status: 'stale', fetchedAt: previous.fetchedAt, error: String(error.message).slice(0, 250) };
      throw error;
    }
  }

  async function resolveRepository(repo,signal,pinnedCommit){
    let commit=pinnedCommit;
    if(repo.treeSegments){
      const refs=repo.treeSegments.slice(0,-1).map((_,index)=>repo.treeSegments.slice(0,index+1).join('/')).reverse().slice(0,6);
      let resolved=false;
      for(const ref of refs){
        try{const sha=(await json(`https://api.github.com/repos/${repo.name}/commits/${encodeURIComponent(ref)}`,{signal})).value.sha;
          if(!/^[a-f0-9]{40}$/.test(sha??''))throw new Error('Author commit missing');
          commit??=sha;repo={...repo,directory:repo.treeSegments.slice(ref.split('/').length).join('/')};resolved=true;break;
        }catch(error){abortIfNeeded(signal,lifetimeSignal);if(!/^HTTP (?:404|422)\b/.test(String(error.message)))throw error;}
      }
      if(!resolved)throw new Error('Author ref unresolved');
    }else if(!/^[a-f0-9]{40}$/.test(commit??''))commit=(await json(`https://api.github.com/repos/${repo.name}/commits/${encodeURIComponent(repo.ref??'HEAD')}`,{signal})).value.sha;
    if(!/^[a-f0-9]{40}$/.test(commit??''))throw new Error('Author commit missing');
    return{repo,commit};
  }

  async function authorDetails(row, context) {
    const { signal, hostVersion, nodeVersion, platform, warnings } = context;
    const entry = row.entry; const chosen = versionOf(entry, hostVersion);
    if (entry.versions?.length && !chosen) throw new Error(`${entry.name}: no compatible index version`);
    let manifest; let manifestUrl; let commit; let repo; let directory = ''; let spec; let sourceType; let registry;let skipDocumentation=false;let authorVersionWarning='';
    if (chosen?.source.type === 'npm') {
      registry = chosen.source.registry ?? 'https://registry.npmjs.org/';
      if (new URL(registry).origin !== 'https://registry.npmjs.org') throw new Error(`${entry.name}: custom registry requires host confirmation`);
      manifestUrl = `https://registry.npmjs.org/${encodeURIComponent(entry.name).replace('%40', '@')}/${encodeURIComponent(chosen.version)}`;
      // npm's scoped-package path uses a literal slash in the conventional URL.
      manifestUrl = manifestUrl.replace(/%2F/gi, '/');
      manifest = (await json(manifestUrl, { signal })).value;
      if (manifest.name !== entry.name || manifest.version !== chosen.version) throw new Error(`${entry.name}: registry package identity mismatch`);
      spec = `${manifest.name}@${manifest.version}`; sourceType = 'npm';
      repo = repositoryOf(manifest.repository) ?? repositoryOf(entry.repository);
      const catalogRepository=repositoryOf(entry.repository);
      if(context.communityEntryId){
        const declared=repositoryOf(manifest.repository);
        if(!declared||declared.url.toLowerCase()!==catalogRepository?.url.toLowerCase())throw new Error('Selected author repository does not match the npm manifest');
        if(declared.directory&&declared.directory!==catalogRepository?.directory)throw new Error('Selected package directory does not match the npm manifest');
        repo=catalogRepository;
      }
      if(repo&&!repo.directory&&catalogRepository?.url===repo.url&&catalogRepository.directory)repo=catalogRepository;
      commit = /^[a-f0-9]{40}$/.test(manifest.gitHead ?? '') ? manifest.gitHead : undefined;
      if(repo?.treeSegments){try{({repo,commit}=await resolveRepository(repo,signal,commit));}catch{abortIfNeeded(signal,lifetimeSignal);skipDocumentation=true;warnings.push(`${manifest.name}: README directory unresolved; npm manifest retained without guessed repository documentation`);}}
      directory = repo?.directory ?? '';
      if(context.communityEntryId){
        if(skipDocumentation||!repo)throw new Error('Selected package directory could not be resolved');
        if(!/^[a-f0-9]{40}$/.test(commit??''))({repo,commit}=await resolveRepository(repo,signal,commit));directory=repo.directory??'';
        const authorManifest=(await json(`https://raw.githubusercontent.com/${repo.name}/${commit}/${directory?directory+'/':''}package.json`,{signal})).value;
        if(authorManifest.name!==manifest.name)throw new Error('Selected author package name does not match the npm package');
        if(authorManifest.version!==manifest.version){authorVersionWarning=`作者资料提交中的版本 ${authorManifest.version??'未知'} 与 npm 发布版 ${manifest.version} 不同；已核对包名与作者目录，未证明资料提交与发布包字节等价。`;warnings.push(authorVersionWarning);}
      }
    } else {
      repo = repositoryOf(chosen?.source?.url ?? entry.repository);
      if (!repo) throw new Error(`${entry.name}: no supported author repository`);
      commit = chosen?.source?.commit;
      ({repo,commit}=await resolveRepository(repo,signal,commit));
      if (!/^[a-f0-9]{40}$/.test(commit ?? '')) throw new Error(`${entry.name}: author commit missing`);
      directory = chosen?.source?.path ? safePath(chosen.source.path) : repo.directory;
      manifestUrl = `https://raw.githubusercontent.com/${repo.name}/${commit}/${directory ? directory + '/' : ''}package.json`;
      manifest = (await json(manifestUrl, { signal })).value;
      if (chosen && (manifest.name !== entry.name || manifest.version !== chosen.version)) throw new Error(`${entry.name}: author package identity mismatch`);
      if(entry.expectedPackageName&&manifest.name!==entry.expectedPackageName)throw new Error(`${entry.name}: author package identity mismatch`);
      if (!manifest.name || !/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(manifest.version ?? '')) throw new Error(`${entry.name}: invalid author manifest`);
      spec = `git+${repo.url}.git#${commit}${directory ? '&path:/' + directory : ''}`; sourceType = 'git';
    }
    const patch = manifest.dsh?.bundle?.patch;
    const patches = typeof patch === 'string' ? [patch] : Array.isArray(patch) ? patch : [];
    if (!patches.length || patches.length > 8) throw new Error(`${manifest.name}: author manifest does not declare dsh.bundle.patch`);
    patches.forEach(safePath);
    const compatibility = { dsh: dshRange(manifest), node: manifest.engines?.node ?? null, basis: manifest.engines?.dsh ? 'engines.dsh' : 'author-peer-dependencies' };
    const hostCompatibility = assessCompatibility({ compatibility }, hostVersion);
    const nodeCompatibility = assessCompatibility({ compatibility: { dsh: compatibility.node, basis: 'engines.node' } }, nodeVersion ?? process.versions.node);
    if (hostCompatibility.status === 'incompatible' || nodeCompatibility.status === 'incompatible') throw new Error(`${manifest.name}: author-declared runtime incompatibility`);
    if (platform && Array.isArray(manifest.os) && (manifest.os.includes('!'+platform) || manifest.os.length && !manifest.os.includes(platform) && manifest.os.some(value => !value.startsWith('!')))) throw new Error(`${manifest.name}: author-declared platform incompatibility`);
    const limitations = ['来自动态来源与作者资料的候选线索；尚未安装、运行或验证组合。',...(authorVersionWarning?[authorVersionWarning]:[])];
    let readiness = 'metadata-only'; const entrypoints = [];
    if (sourceType === 'git') {
      const base = `https://raw.githubusercontent.com/${repo.name}/${commit}/${directory ? directory + '/' : ''}`;
      for (const path of patches) await read(base + safePath(path), { signal, maxBytes: 128 * 1024 });
      const runtimeEntry = typeof manifest.main === 'string' ? manifest.main : typeof manifest.exports?.['.'] === 'string' ? manifest.exports['.'] : manifest.exports?.['.']?.default;
      if (typeof runtimeEntry === 'string') {
        const url = base + safePath(runtimeEntry);
        const exists = await read(url, { signal, method: 'HEAD' });
        entrypoints.push({ path: runtimeEntry, url, status: exists === null ? 'missing' : 'present' });
        if (exists === null) {
          if (!manifest.scripts?.prepare) throw new Error(`${manifest.name}: fixed Git source misses runtime entry and has no prepare build`);
          readiness = 'source-build-required'; limitations.push('固定 Git 源缺少生成入口，需宿主安装授权和 prepare 构建；本插件未执行构建。');
        }
      }
    } else limitations.push('已核对精确 npm 版本的 bundle 清单，未下载或执行安装包；实际安装仍由宿主确认。');
    let documentation = { url: null, text: '', readAt: null, truncated: false };
    if (repo&&!skipDocumentation) {
      const ref = commit ?? 'HEAD';
      const paths = context.communityEntryId ? unique([directory ? `${directory}/README.md` : 'README.md',directory ? `${directory}/README.zh.md` : 'README.zh.md']) : unique([directory ? `${directory}/README.md` : 'README.md', 'README.md', 'README.zh.md']);
      for (const path of paths) {
        const url = `https://raw.githubusercontent.com/${repo.name}/${ref}/${path}`;
        const cachedReadme = readmeCache.get(url);
        if (cachedReadme && (/^[a-f0-9]{40}$/.test(ref) || milliseconds() - cachedReadme.at < README_TTL)) {
          documentation = { url, text: cachedReadme.text, readAt: cachedReadme.readAt, truncated: cachedReadme.truncated };
          if (!commit) limitations.push('README 读取的是作者当前分支，可能与所列 npm 版本不同；需核对版本差异。');
          break;
        }
        try {
          const text = await read(url, { signal });
          const sliced = text.slice(0, 6000), readAt = iso(), truncated = text.length > 6000;
          if (readmeCache.size >= 96) readmeCache.delete(readmeCache.keys().next().value);
          readmeCache.set(url, { text: sliced, readAt, truncated, at: milliseconds() });
          documentation = { url, text: sliced, readAt, truncated };
          if (!commit) limitations.push('README 读取的是作者当前分支，可能与所列 npm 版本不同；需核对版本差异。');
          break;
        } catch { abortIfNeeded(signal, lifetimeSignal); }
      }
    }
    if (!documentation.text) { const warning = `${manifest.name}: README unavailable; only manifest and index evidence read`; warnings.push(warning); limitations.push('本轮未能读取作者 README，输入输出与首次使用方式仍待确认。'); }
    const description = String(manifest.description ?? localized(entry.description) ?? '').trim();
    const sourceDescription = String(localized(entry.description) ?? '').trim();
    const keywords = unique([...(Array.isArray(manifest.keywords) ? manifest.keywords : []), ...(Array.isArray(entry.metadata?.keywords) ? entry.metadata.keywords : [])].filter(word => typeof word === 'string').map(word => word.trim()).filter(Boolean)).slice(0, 20);
    const capabilities = unique([description.slice(0, 140).trim(), sourceDescription.slice(0, 140).trim(), ...keywords.slice(0, 4), ...inferCapabilities(description + ' ' + sourceDescription)].filter(Boolean)).slice(0, 12);
    if (!capabilities.length) capabilities.push(String(manifest.name).slice(0, 140));
    const extraApiKey = keyRequirement(description + '\n' + documentation.text);
    return {
      id: manifest.name, name: manifest.name, title: localized(entry.title) || manifest.name,
      summary: description.slice(0, 700), authorDescription: description.slice(0, 700), author: typeof manifest.author === 'string' ? manifest.author.replace(/\s*<[^>]*>/g, '').slice(0, 120) : manifest.author?.name ?? repo?.name.split('/')[0] ?? '',
      repository: repo?.url ?? null, homepage: typeof manifest.homepage === 'string' && manifest.homepage.startsWith('https://') ? manifest.homepage : repo?.url ?? null,
      capabilities, keywords, inputs: [], outputs: [], firstUse: '', requirements: { extraApiKey, platforms: Array.isArray(manifest.os) ? manifest.os.filter(value => !value.startsWith('!')) : [], notes: ['账号、输入输出和首次使用前提来自作者资料；未知条件需在会话确认。'] }, limitations,
      compatibility, hostCompatibility, nodeCompatibility,
      install: { type: sourceType, packageName:manifest.name, spec, version: manifest.version, ...(commit ? { commit } : {}), ...(registry ? { registry } : {}), readiness, entrypoints, lifecycleScripts: ['preinstall', 'install', 'postinstall', 'prepare'].filter(key => manifest.scripts?.[key]) },
      sourceTags: [row.origin], documentation, match: { score: row.score, terms: row.terms ?? [], capabilities: [] },
      ...(context.communityEntryId?{communityEntryId:context.communityEntryId,communitySourceUrl:context.communitySourceUrl}:{}),
      evidence: { metadata: 'manifest-checked', installation: 'not-tested', task: 'not-tested', combination: 'not-tested', capabilityBasis: 'author-description/index-keywords as quoted functionality clues; README supplied for model interpretation; not execution proof', fetchedAt: iso(), sources: [
        { kind: row.origin.id === 'github-topic' ? 'github-topic' : 'market-index', url: row.origin.url, query: row.query, fetchedAt: row.origin.fetchedAt },
        { kind: sourceType === 'npm' ? 'registry-manifest' : 'manifest', url: manifestUrl },
        ...(documentation.url ? [{ kind: 'author-documentation', url: documentation.url, fetchedAt: documentation.readAt, sha256: sha256(documentation.text) }] : []),
      ] },
    };
  }

  return {
    close() { ownLifetime.abort(); cache.clear(); readmeCache.clear(); },
    async searchSelected({communityEntryId,hostVersion,nodeVersion,platform,signal}={}){
      const selected=getCommunityEntry(communityEntryId);
      if(!selected)throw new Error('Selected community entry is unavailable');
      abortIfNeeded(signal,lifetimeSignal);
      const warnings=[],source={id:'community-selected-author',title:'所选插件的作者资料',url:selected.sourceUrl,status:'failed',fetchedAt:iso()};
      const selectedContext={entryId:selected.id,name:selected.name,sourceUrl:selected.sourceUrl,status:'unresolved',reason:''};
      const inspectVersion=async version=>{
        const entry=fullCatalog({name:'awesome-dsh-plugin',plugins:[{name:selected.name,url:selected.sourceUrl,npm:selected.npmName,version,description:{zh:selected.summary},category:selected.sourceCategory}]}).entries[0];
        if(!entry)throw new Error('Selected entry metadata is incomplete');
        return authorDetails({entry,origin:source,score:1,terms:[]},{signal:boundedSignal,hostVersion,nodeVersion,platform,warnings,communityEntryId:selected.id,communitySourceUrl:selected.sourceUrl});
      };
      let boundedSignal;
      try{
        boundedSignal=AbortSignal.any([signal,lifetimeSignal,AbortSignal.timeout(searchTimeoutMs)].filter(Boolean));
        const repo=repositoryOf(selected.sourceUrl);if(!repo)throw new Error('Selected author URL is unsupported');
        const repositoryResult=await json(`https://api.github.com/repos/${repo.name}`,{signal:boundedSignal}),repository=repositoryResult.value;
        if(repositoryResult.status==='stale')throw new Error('Selected author ownership response is stale and could not be refreshed');
        if(String(repository.full_name??'').toLowerCase()!==repo.name.toLowerCase())throw new Error('Selected author repository ownership could not be confirmed');
        let candidate;
        try{
          candidate=await inspectVersion(selected.version);
        }catch(firstError){
          abortIfNeeded(signal,lifetimeSignal);
          const firstDetail=String(firstError?.message??'');
          const canCheckNewerNpm=Boolean(selected.npmName&&selected.version&&(/incompatib|no compatible index version|HTTP 404/i.test(firstDetail))&&!/platform|operating system/i.test(firstDetail));
          if(!canCheckNewerNpm)throw firstError;
          // 快照记录的旧 npm 版本可能早于当前宿主版本；在不更换包名与作者仓库归属的前提下，
          // 安全核对 npm 上同作者发布的最新兼容版，避免新版本宿主下误判「装不了」。
          try{
            const encodedPkg=encodeURIComponent(selected.npmName).replace('%40','@').replace(/%2F/gi,'/');
            const packument=(await json(`https://registry.npmjs.org/${encodedPkg}`,{signal:boundedSignal,maxBytes:4*1024*1024})).value;
            const allVersions=Object.values(packument?.versions??{}).filter(v=>v&&v.name===selected.npmName&&typeof v.version==='string'&&v.version!==selected.version);
            const compatibleVersions=allVersions.filter(v=>{
              const declaredRepo=repositoryOf(v.repository);
              if(!declaredRepo||declaredRepo.url.toLowerCase()!==repo.url.toLowerCase())return false;
              const range=dshRange(v);
              if(range&&assessCompatibility({compatibility:{dsh:range}},hostVersion).status==='incompatible')return false;
              if(v.engines?.node&&assessCompatibility({compatibility:{dsh:v.engines.node}},nodeVersion??process.versions.node).status==='incompatible')return false;
              if(Array.isArray(v.os)&&v.os.length&&platform){
                const blocked=v.os.filter(x=>typeof x==='string'&&x.startsWith('!')).map(x=>x.slice(1));
                const allowed=v.os.filter(x=>typeof x==='string'&&!x.startsWith('!'));
                if(blocked.includes(platform)||(allowed.length&&!allowed.includes(platform)))return false;
              }
              return true;
            });
            const stable=compatibleVersions.filter(v=>!v.version.includes('-'));
            const pool=stable.length?stable:compatibleVersions;
            const latestTag=packument?.['dist-tags']?.latest;
            const picked=pool.find(v=>v.version===latestTag)??pool.sort((a,b)=>b.version.localeCompare(a.version,'en',{numeric:true}))[0];
            if(!picked)throw firstError;
            candidate=await inspectVersion(picked.version);
            candidate.upgradedFromVersion=selected.version;
            const upgradeNote=`目录快照记录为 ${selected.version}（与当前宿主不兼容），已为你核对同作者在 npm 发布的最新兼容版 ${candidate.install.version}。`;
            candidate.limitations=[upgradeNote,...(candidate.limitations??[])];
            warnings.push(upgradeNote);
          }catch(upgradeError){
            abortIfNeeded(signal,lifetimeSignal);
            throw firstError;
          }
        }
        source.status=repositoryResult.status;source.fetchedAt=repositoryResult.fetchedAt;selectedContext.status='checked';
        return{candidates:[candidate],sources:[source],warnings,searchedAt:iso(),selected:selectedContext,coverage:{scope:'selected-entry',inspected:1,resolved:1}};
      }catch(error){
        abortIfNeeded(signal,lifetimeSignal);
        const detail=String(error?.message??'Unknown author source failure').slice(0,240);
        const incompatible=/incompatib|no compatible index version/i.test(detail);
        selectedContext.status=incompatible?'incompatible':'unresolved';
        selectedContext.reason=incompatible?'所选插件的版本或运行环境声明与当前环境不兼容。':'尚未核对清楚所选插件的作者来源、包版本或所选目录，不能确认这条使用方案。';
        warnings.push(selectedContext.reason+' 核对信息：'+detail);
        return{candidates:[],sources:[source],warnings,searchedAt:iso(),selected:selectedContext,coverage:{scope:'selected-entry',inspected:1,resolved:0}};
      }
    },
    async search({ intent, hostVersion, nodeVersion, platform, requiresNoApiKey=false, seedCandidates=[], excludedPackages=[], signal } = {}) {
      abortIfNeeded(signal, lifetimeSignal);
      const deadline=Date.now()+searchTimeoutMs;
      const excludedSet=new Set((Array.isArray(excludedPackages)?excludedPackages:[]).filter(x=>typeof x==='string'&&x.trim()).flatMap(x=>{const s=x.trim().toLowerCase();return[s,s.split('/').pop()];}));
      const isExcludedName=name=>{if(typeof name!=='string'||!name)return false;const lower=name.toLowerCase();return excludedSet.has(lower)||excludedSet.has(lower.split('/').pop());};
      const verifiedSeeds=new Map();
      for(const seed of Array.isArray(seedCandidates)?seedCandidates:[]){
        if(!seed||seed.evidence?.metadata!=='manifest-checked'||!seed.install?.packageName||isExcludedName(seed.name)||isExcludedName(seed.install.packageName))continue;
        if(hostVersion&&assessCompatibility(seed,hostVersion).status==='incompatible')continue;
        if(seed.compatibility?.node&&assessCompatibility({compatibility:{dsh:seed.compatibility.node,basis:'engines.node'}},nodeVersion??process.versions.node).status==='incompatible')continue;
        verifiedSeeds.set(`${seed.install.packageName}\n${seed.install.version??''}`,structuredClone(seed));
        if(!verifiedSeeds.has(seed.install.packageName))verifiedSeeds.set(seed.install.packageName,structuredClone(seed));
      }
      const queryGroups=unique((intent?.queries??[]).map(value=>termsFor({queries:[value]}).sort().join('\n'))).slice(0,8).map(value=>value.split('\n'));
      const primaryTerms=termsFor({queries:intent?.queries??[]});const secondaryTerms=termsFor({capabilities:intent?.capabilities??[]});const terms=unique([...primaryTerms,...secondaryTerms]); const query = String((intent?.queries ?? []).find(value => /[a-z]/i.test(value)) ?? intent?.queries?.[0] ?? intent?.goal ?? '').slice(0, 80);
      const rows = []; const sources = []; const warnings = [];const sourceCounts=new Map();
      // 绑定发起这次搜索时的进度代数：旧请求的迟到事件不会写进新一代。
      const progressId = currentProgressId();
      sources.push = function (item) { try { const count = Number(item?.total) || 0; if (item?.status !== 'unconfigured') recordProgress({ text: `${item?.title || '来源'}：${item?.status === 'failed' ? '读取失败' : `读到 ${count} 条`}` }, progressId); } catch {} return Array.prototype.push.call(this, item); };
      const counts=source=>{if(!sourceCounts.has(source))sourceCounts.set(source,{matched:0,inspected:0,resolved:0,excluded:0});return sourceCounts.get(source);};
      const addRows = (entries, origin, forced = false) => {
        for (const entry of entries) {
          if (isExcludedName(entry?.name) || isExcludedName(entry?.expectedPackageName)) continue;
          const score = rankEntry(entry, primaryTerms, secondaryTerms, queryGroups);
          if (score || forced) {rows.push({ entry, origin, score: score || 1, query, terms });counts(origin).matched++;}
        }
      };
      const localCatalogSnapshot = typeof readLocalCatalog === 'function' ? (() => { try { return readLocalCatalog(); } catch { return null; } })() : null;
      const sourceSignal=AbortSignal.any([signal,lifetimeSignal,AbortSignal.timeout(Math.min(sourceTimeoutMs,searchTimeoutMs))].filter(Boolean));
      const sourceJson=(url,options)=>json(url,{...options,signal:sourceSignal});
      await Promise.all([
        (async()=>{
          if(localCatalogSnapshot&&Array.isArray(localCatalogSnapshot.entries)&&localCatalogSnapshot.entries.length>0&&!cache.has(FULL_URL)){
            const localEntries=[];let npmTotal=0,githubOnlyTotal=0;
            for(const row of localCatalogSnapshot.entries){
              const repository=repositoryOf(row.sourceUrl||row.repositoryUrl);if(!repository)continue;
              const npm=typeof row.npmName==='string'&&row.npmName?row.npmName:null;
              if(npm)npmTotal++;else githubOnlyTotal++;
              localEntries.push({name:npm||row.name,title:`${repository.name}${repository.directory?'#'+repository.directory:''}`,description:row.summary||'',repository,...(npm?{expectedPackageName:npm}:{}),metadata:{category:row.sourceCategory,keywords:[]},...(npm&&row.version?{versions:[{version:row.version,source:{type:'npm'}}]}:{}),supplyKind:npm?'npm':'github-only'});
            }
            if(localEntries.length>0){
              const source={id:'awesome-full',title:'Awesome DSH 完整社区目录',url:FULL_URL,status:'cached',fetchedAt:localCatalogSnapshot.fetchedAt||iso(),total:localCatalogSnapshot.sourceTotal||localEntries.length,npmTotal,githubOnlyTotal,rejectedRows:localCatalogSnapshot.rejectedTotal||0,catalogUpdatedAt:localCatalogSnapshot.sourceUpdatedAt||null};
              sources.push(source);addRows(localEntries,source);
              return;
            }
          }
          try{
            const result=await sourceJson(FULL_URL,{maxBytes:64*1024*1024});
            const catalog=fullCatalog(result.value);
            if(result.status==='live'&&typeof onFullCatalog==='function')try{onFullCatalog(result.value,result.fetchedAt);}catch{}
            const source={id:'awesome-full',title:'Awesome DSH 完整社区目录',url:FULL_URL,status:result.status,fetchedAt:result.fetchedAt,total:catalog.total,npmTotal:catalog.npmTotal,githubOnlyTotal:catalog.githubOnlyTotal,rejectedRows:catalog.rejectedRows,catalogUpdatedAt:catalog.updated,...(result.error?{error:result.error}:{})};
            sources.push(source);addRows(catalog.entries,source);
            if(catalog.rejectedRows)warnings.push(`完整社区目录有 ${catalog.rejectedRows} 条无法安全解析的仓库地址，未纳入检索。`);
            if(result.error)warnings.push(`完整社区目录使用过期缓存：${result.error}`);
          }catch(error){abortIfNeeded(signal,lifetimeSignal);sources.push({id:'awesome-full',title:'Awesome DSH 完整社区目录',url:FULL_URL,status:'failed',fetchedAt:null,total:0,error:String(error.message).slice(0,250)});warnings.push('完整社区目录本轮读取失败，GitHub-only 供给覆盖不完整。');}
        })(),
        (async () => {
          try {
            const result = await sourceJson(INDEX_URL, { maxBytes: 24 * 1024 * 1024 });
            if (result.value.format !== 1 || !Array.isArray(result.value.plugins)) throw new Error('Unsupported format-1 market index');
            const source = { id: 'awesome', title: localized(result.value.title) || 'Awesome DSH Plugin', url: INDEX_URL, status: result.status, fetchedAt: result.fetchedAt, total: result.value.plugins.length, ...(result.error ? { error: result.error } : {}) };
            sources.push(source); addRows(result.value.plugins, source);
            if (result.error) warnings.push(`Awesome source is stale: ${result.error}`);
          } catch (error) { abortIfNeeded(signal, lifetimeSignal); sources.push({ id: 'awesome', title: 'Awesome DSH Plugin', url: INDEX_URL, status: 'failed', fetchedAt: null, total: 0, error: String(error.message).slice(0, 250) }); warnings.push('Awesome 插件来源本轮读取失败。'); }
        })(),
        (async () => {
          const searchUrl = `https://api.github.com/search/repositories?${new URLSearchParams({ q: `topic:dsh-plugin ${query}`, per_page: '12' })}`;
          try {
            const result = await sourceJson(searchUrl, { maxBytes: 2 * 1024 * 1024 });
            if (!Array.isArray(result.value.items)) throw new Error('Invalid GitHub topic search result');
            const source = { id: 'github-topic', title: 'GitHub dsh-plugin topic', url: TOPIC_URL, queryUrl: searchUrl, status: result.status, fetchedAt: result.fetchedAt, total: result.value.total_count ?? result.value.items.length, totalKind: 'matches', ...(result.error ? { error: result.error } : {}) };
            sources.push(source);
            addRows(result.value.items.filter(item => repositoryOf(item.html_url)).map(item => ({ name: item.name ?? item.full_name.split('/').pop(), title: item.full_name, description: item.description ?? '', repository: { url: item.html_url } })), source, true);
            if (result.error) warnings.push(`GitHub topic source is stale: ${result.error}`);
          } catch (error) { abortIfNeeded(signal, lifetimeSignal); sources.push({ id: 'github-topic', title: 'GitHub dsh-plugin topic', url: TOPIC_URL, status: 'failed', fetchedAt: null, total: 0, error: String(error.message).slice(0, 250) }); warnings.push('GitHub topic 补充检索本轮读取失败。'); }
        })(),
        (async () => {
          let host;
          try { host = typeof market === 'function' ? await waitForHost(market(), sourceSignal) : market; }
          catch (error) { sources.push({ id: 'host-market', title: 'DSH 已配置市场', url: '', status: 'failed', fetchedAt: null, total: 0, error: String(error.message).slice(0, 250) }); warnings.push('DSH 已配置市场不可读取。'); return; }
          if (!host?.listIndexes || !host?.search) { sources.push({ id: 'host-market', title: 'DSH 已配置市场', url: '', status: 'unconfigured', fetchedAt: null, total: 0 }); return; }
          try {
            const rawIndexes = await waitForHost(host.listIndexes(), sourceSignal);
            const list = Array.isArray(rawIndexes) ? rawIndexes : Array.isArray(rawIndexes?.items) ? rawIndexes.items : Array.isArray(rawIndexes?.indexes) ? rawIndexes.indexes : [];
            const indexes = list.filter(item => item && typeof item.url === 'string' && item.url.trim());
            if (!indexes.length) { sources.push({ id: 'host-market', title: 'DSH 已配置市场', url: '', status: 'unconfigured', fetchedAt: null, total: 0 }); return; }
            if (indexes.length > 8) warnings.push('本轮仅读取前 8 个已配置市场，其余来源尚未搜索。');
            for (const index of indexes.slice(0, 8)) {
              abortIfNeeded(signal, lifetimeSignal);
              const source = { id: `host-market:${sha256(index.url).slice(0, 10)}`, title: localized(index.title) || 'DSH 已配置市场', url: index.url, status: 'live', fetchedAt: null, total: 0, totalKind: 'matches' };
              try {
                if (index.error) throw new Error(index.error);
                const result = await waitForHost(host.search(index.url, { text: query, sort: { kind: 'relevance' }, offset: 0, limit: 12 }), sourceSignal);
                source.total = result.total ?? result.entries?.length ?? 0; source.fetchedAt = result.fetchedAt ? new Date(result.fetchedAt).toISOString() : iso();
                if (result.fetchedAt && milliseconds() - result.fetchedAt > 1000) source.status = 'cached';
                addRows(result.entries ?? [], source, true);
              } catch (error) { source.status = 'failed'; source.error = String(error.message).slice(0, 250); warnings.push(`已配置市场读取失败：${source.title}`); }
              sources.push(source);
            }
          } catch (error) { abortIfNeeded(signal, lifetimeSignal); sources.push({ id: 'host-market', title: 'DSH 已配置市场', url: '', status: 'failed', fetchedAt: null, total: 0, error: String(error.message).slice(0, 250) }); warnings.push('DSH 市场源列表不可读取。'); }
        })(),
      ]);
      abortIfNeeded(signal, lifetimeSignal);
      if (!sources.some(source => ['live', 'cached'].includes(source.status))) {
        const error = new Error('插件来源暂时不可读取，当前无法确认搜索结果，请重试。'); error.code = 'DISCOVERY_UNAVAILABLE'; error.sources = sources; error.warnings = warnings; throw error;
      }
      const ranked = rows.sort((a, b) => b.score - a.score || Number(b.origin.id==='awesome-full')-Number(a.origin.id==='awesome-full'));
      const distinct = []; const identities = new Map();
      for (const row of ranked) {
        const version = versionOf(row.entry, hostVersion);
        const repo=repositoryOf(row.entry.repository);
        const key = `${row.entry.name}\n${repo?.url ?? ''}\n${repo?.directory??''}\n${repo?.ref??''}\n${version?.version ?? ''}\n${JSON.stringify(version?.source ?? {})}`;
        const existing = identities.get(key);
        if (existing) { existing.origins=unique([...(existing.origins??[existing.origin]),row.origin]); continue; }
        identities.set(key, row); distinct.push(row);
      }
      for(const source of sources)counts(source).matched=0;
      for(const row of distinct)for(const source of row.origins??[row.origin])counts(source).matched++;
      const candidates = []; let inspected = 0,resolved=0,excluded=0;const excludedReasons={};const inspectionBudget=24;
      for (let index = 0; index < Math.min(distinct.length, inspectionBudget) && candidates.length < 6; index += 3) {
        if(Date.now()>=deadline){warnings.push('本轮作者资料读取达到时间预算，保留已读候选，其余匹配项尚未检查。');break;}
        const group = distinct.slice(index, Math.min(index + 3, inspectionBudget)); inspected += group.length;
        try { const names = group.map(row => String(row.entry?.name ?? '').split('#').pop()).filter(Boolean).slice(0, 3); if (names.length) recordProgress({ text: `正在核对候选插件：${names.join('、')}` }, progressId); } catch {}
        const results = await Promise.all(group.map(async row => {
          const origins=row.origins??[row.origin];for(const origin of origins)counts(origin).inspected++;
          const chosenVer=versionOf(row.entry,hostVersion)?.version??'';
          const pkgKey=row.entry?.expectedPackageName||row.entry?.name||'';
          const reused=pkgKey?(verifiedSeeds.get(`${pkgKey}\n${chosenVer}`)??(!chosenVer?verifiedSeeds.get(pkgKey):null)):null;
          if(reused){
            resolved++;for(const origin of origins)counts(origin).resolved++;
            if(requiresNoApiKey&&!['not-required','optional'].includes(reused.requirements?.extraApiKey)){excluded++;for(const origin of origins)counts(origin).excluded++;const reason=reused.requirements?.extraApiKey==='required'?'extra-key-required':'extra-key-unknown';excludedReasons[reason]=(excludedReasons[reason]??0)+1;return null;}
            const clone=structuredClone(reused);
            clone.sourceTags=unique([...(row.origins??[row.origin]),...(Array.isArray(clone.sourceTags)?clone.sourceTags:[])]);
            clone.match={score:row.score,terms:row.terms??[],capabilities:[]};
            return clone;
          }
          const authorSignal=AbortSignal.any([signal,lifetimeSignal,AbortSignal.timeout(Math.max(1,Math.min(authorTimeoutMs,deadline-Date.now())))].filter(Boolean));
          try { const entry = await authorDetails(row, { signal:authorSignal, hostVersion, nodeVersion, platform, warnings });resolved++;
            for(const origin of origins)counts(origin).resolved++;
            if(requiresNoApiKey&&!['not-required','optional'].includes(entry.requirements.extraApiKey)){excluded++;for(const origin of origins)counts(origin).excluded++;const reason=entry.requirements.extraApiKey==='required'?'extra-key-required':'extra-key-unknown';excludedReasons[reason]=(excludedReasons[reason]??0)+1;return null;}
            entry.sourceTags = unique(row.origins ?? [row.origin]); return entry; }
          catch (error) { abortIfNeeded(signal, lifetimeSignal);excluded++;for(const origin of origins)counts(origin).excluded++;
            // Wrong HTTP status is not the same as "this plugin does not exist": keep the
            // reason so the page can say whether GitHub limited us or the author is gone.
            const detail=String(error?.message??'');
            // Use the typed status/rate-limit signal from read(); a bare 403 is
            // usually a permission denial, not throttling (npm answers 403 too).
            const reason=authorSignal.aborted?'author-read-timeout'
              :error?.rateLimited?'author-rate-limited'
              :error?.sourceRateLimited?'author-source-limited'
              :error?.status===404?'author-missing'
              :error?.status===401?'author-unauthorized'
              :error?.status===403?'author-forbidden'
              :/incompatib|no compatible index version/iu.test(detail)?'author-incompatible'
              :'author-unresolved';
            excludedReasons[reason]=(excludedReasons[reason]??0)+1;
            if(reason==='author-unresolved')warnings.push(String(detail).slice(0, 300));
            else if(reason==='author-read-timeout')warnings.push(`${row.entry.name}: 作者资料读取超时，保留其他已读候选。`);
            return null; }
        }));
        for (const result of results.filter(Boolean)) {
          const sameSource=candidates.find(entry=>sourceIdentity(entry)===sourceIdentity(result));
          if(sameSource){sameSource.sourceTags.push(...result.sourceTags.filter(tag=>!sameSource.sourceTags.some(old=>old.id===tag.id)));continue;}
          for(const existing of candidates.filter(entry=>entry.name===result.name&&entry.install.version===result.install.version)){
            const conflict=`${result.name}@${result.install.version} 存在安装来源冲突：分别保留候选，不合并作者证据或信任。来源 1：${existing.install.spec}；来源 2：${result.install.spec}。安装前需核对所选作者与精确来源。`;
            warnings.push(conflict);existing.limitations.push(conflict);result.limitations.push(conflict);
            for(const [own,other]of [[existing,result],[result,existing]]){
              own.evidence.sourceConflicts??=[];
              own.evidence.sourceConflicts.push({retainedSpec:own.install.spec,otherSpec:other.install.spec,otherRepository:other.repository,otherCommit:other.install.commit??null,sources:other.evidence.sources});
            }
          }
          candidates.push(result);
        }
      }
      if (distinct.length > inspected) warnings.push(`本轮从来源匹配 ${distinct.length} 条候选，按相关性读取前 ${inspected} 条作者资料；尚未逐条核验全部候选。`);
      const returnedCount=Math.min(candidates.length,6);
      const returnedClause=returnedCount>0?'已返回的候选仍可用。':'这轮没有已返回的候选，也不能据此推断供给不存在。';
      if(requiresNoApiKey&&excludedReasons['extra-key-unknown'])warnings.push(`${excludedReasons['extra-key-unknown']} 个候选的免额外 Key 前提未确认，未直接推荐；不代表这些插件一定需要 Key。`);
      if(excludedReasons['author-rate-limited'])warnings.push(`GitHub 这次限制了 ${excludedReasons['author-rate-limited']} 个候选的作者资料核对（请求过快），这些没有算进结果；${returnedClause}`);
      if(excludedReasons['author-source-limited'])warnings.push(`${excludedReasons['author-source-limited']} 个候选的来源这次返回限流（HTTP 429），这些没有算进结果；${returnedClause}`);
      if(excludedReasons['author-unauthorized'])warnings.push(`${excludedReasons['author-unauthorized']} 个候选的来源这次需要授权（HTTP 401），这些没有算进结果；${returnedClause}`);
      if(excludedReasons['author-forbidden'])warnings.push(`${excludedReasons['author-forbidden']} 个候选的来源这次拒绝访问（HTTP 403），这些没有算进结果；${returnedClause}`);
      if(excludedReasons['author-missing'])warnings.push(`${excludedReasons['author-missing']} 个候选的作者资料这次打不开（HTTP 404），这些没有算进结果；${returnedClause}`);
      if(excludedReasons['author-incompatible'])warnings.push(`${excludedReasons['author-incompatible']} 个候选已判为与当前宿主不兼容，没有列进结果；它们当前不能装。`);
      const sourceCoverage=sources.map(source=>{const own=counts(source);return{sourceId:source.id,url:source.url,status:source.status,fetchedAt:source.fetchedAt,total:source.total,...('npmTotal'in source?{npmTotal:source.npmTotal,githubOnlyTotal:source.githubOnlyTotal,rejectedRows:source.rejectedRows}:{}),...own,uninspected:Math.max(0,own.matched-own.inspected),inspectionBudget};});
      return { candidates: distinctCandidateIds(candidates).slice(0, 6), sources, warnings: unique(warnings), searchedAt: iso(),coverage:{matched:distinct.length,inspected,resolved,excluded,excludedReasons,uninspected:distinct.length-inspected,returned:Math.min(candidates.length,6),inspectionBudget},sourceCoverage };
    },
  };
}
