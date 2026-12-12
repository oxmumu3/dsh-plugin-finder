import {communityCatalog} from './community-catalog-data.js';

export const COMMUNITY_CATEGORIES=Object.freeze([
  Object.freeze({id:'work',label:'办公与工具',description:'处理文件、整理任务，让重复工作少一点。',sourceCategories:Object.freeze(['tools','workflow','notify'])}),
  Object.freeze({id:'content',label:'内容与输入',description:'读文档、看图表，用图片和语音表达。',sourceCategories:Object.freeze(['docs','vision','voice'])}),
  Object.freeze({id:'knowledge',label:'知识与助手',description:'留下有用记忆，找到适合自己的助手。',sourceCategories:Object.freeze(['memory','skill','identity','agi'])}),
  Object.freeze({id:'experience',label:'界面与趣味',description:'让日常使用更舒服，也添一点乐趣。',sourceCategories:Object.freeze(['ui','theme','fun'])}),
  Object.freeze({id:'develop',label:'开发与连接',description:'查看代码、操作网页，从其他设备接着做。',sourceCategories:Object.freeze(['dev','git','browser','remote','wsl'])}),
  Object.freeze({id:'manage',label:'模型与管理',description:'管理模型、会话、费用和权限。',sourceCategories:Object.freeze(['model','session','usage','security','market'])}),
]);

const normalize=value=>String(value??'').normalize('NFKC').toLowerCase().trim();
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const integer=(value,fallback,min,max)=>{const n=Number(value);return Number.isFinite(n)?Math.min(max,Math.max(min,Math.floor(n))):fallback;};
const shorten=value=>{const clean=String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/gu,' ').trim(),chars=[...clean];return chars.length>240?chars.slice(0,239).join('')+'…':clean;};
const completeness=entry=>(entry.npmName&&entry.version?4:0)+(entry.summary.length>=30?2:0)+(entry.owner?1:0);
export const isMonorepoSubpath=entry=>typeof entry?.name==='string'&&entry.name.includes('#');
const displayLeaf=name=>{const value=String(name??'');const hash=value.lastIndexOf('#');return hash>=0?value.slice(hash+1):value;};

/**
 * Balanced quality signal for browsing & search tie-breaking:
 * rewards real standalone repo stars and npm installability while dampening
 * monorepo subpaths (#subpath) that inherit giant parent repository stars.
 */
export function communityQualityScore(entry){
  const base=completeness(entry)*10;
  const stars=Number.isFinite(entry?.stars)&&entry.stars>0?entry.stars:0;
  const starBoost=stars>0
    ?(isMonorepoSubpath(entry)?Math.min(22,Math.round(Math.log10(stars+1)*5.5)):Math.min(48,Math.round(Math.log10(stars+1)*18)))
    :0;
  return base+starBoost;
}

function queryRelevance(row,tokens){
  if(!tokens.length)return 0;
  let score=0;
  for(const token of tokens){
    if(row.leaf===token||row.npm===token)score+=120;
    else if(row.leaf.startsWith(token)||row.npm.startsWith(token))score+=60;
    else if(row.leaf.includes(token)||row.npm.includes(token))score+=36;
    else if(row.owner===token)score+=30;
    else if(row.owner.includes(token))score+=16;
    else score+=8;
  }
  return score;
}

// Compare exact package identities. Display names, repository leaves, aliases and
// normalized search text must never stand in for a package-manager identity.
const packagePattern=/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;
const validPackage=name=>typeof name==='string'&&name.length<=214&&packagePattern.test(name);
const exactVersion=value=>typeof value==='string'&&value.length<=120&&/^[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(value);

export function installedPluginMap(list){
  const result=new Map();
  for(const row of Array.isArray(list)||list instanceof Set?list:[]){
    const name=typeof row==='string'?row:row?.name;
    if(!validPackage(name)||row?.installed===false)continue;
    // Older Hosts supplied names only. Keep the installed label, not readiness.
    if(result.has(name)){result.set(name,{name});continue;}
    result.set(name,{name,version:exactVersion(row.version)?row.version:'',
      enabled:typeof row.enabled==='boolean'?row.enabled:null,
      active:typeof row.active==='boolean'?row.active:null,exactSource:row.exactSource===true});
  }
  return result;
}

export function isCommunityEntryInstalled(entry,installedKeys){
  return validPackage(entry?.npmName)&&installedKeys?.has(entry.npmName)===true;
}

export function installationStatus(local,version,sourceMatches=true){
  if(!local)return null;
  const reason=local.enabled===false?'未启用'
    :local.active===false?'未激活'
    :!local.version||!exactVersion(version)?'版本待核'
    :local.version!==version?'版本不同'
    :local.enabled!==true||local.active!==true?'激活待核'
    :!local.exactSource||!sourceMatches?'来源待核':'';
  return {version:local.version||'',ready:!reason,label:reason?'已安装，'+reason:'本机已激活'};
}

export function candidateInstallation(candidate,installed){
  const install=candidate?.install;
  if(!install)return null;
  const npm=install.type==='npm'||!install.type;
  const match=npm&&typeof install.spec==='string'?/^(?:npm:)?((?:@[^/]+\/)?[^@/]+)@([^@]+)$/.exec(install.spec):null;
  const name=match?.[1]??install.packageName;
  if(!validPackage(name)||install.packageName&&install.packageName!==name)return null;
  const same=npm&&match?.[2]===install.version&&candidate.evidence?.metadata==='manifest-checked'
    &&(!install.registry||/^https:\/\/registry\.npmjs\.org\/?$/.test(install.registry));
  return installationStatus(installed.get(name),install.version,same);
}

export function canonicalCommunityId(value){
  const u=new URL(value);
  if(u.protocol!=='https:'||u.hostname!=='github.com'||u.username||u.password||u.port||u.search||u.hash)throw Error('Catalog author source must be a plain HTTPS GitHub URL');
  const parts=u.pathname.replace(/\/+$/,'').split('/').filter(Boolean);
  if(parts.length<2||parts.some(p=>p==='.'||p==='..'||/%(?:2e|2f|5c)/i.test(p)))throw Error('Invalid GitHub catalog source');
  parts[0]=parts[0].toLowerCase();parts[1]=parts[1].replace(/\.git$/i,'').toLowerCase();
  return 'https://github.com/'+parts.join('/');
}

const freezeCatalog=catalog=>{
  if(!catalog||typeof catalog!=='object')return catalog;
  for(const entry of catalog.entries??[])if(entry&&typeof entry==='object')Object.freeze(entry);
  if(Array.isArray(catalog.entries))Object.freeze(catalog.entries);
  for(const cat of catalog.categories??[]){if(Array.isArray(cat?.sourceCategories))Object.freeze(cat.sourceCategories);if(cat&&typeof cat==='object')Object.freeze(cat);}
  if(Array.isArray(catalog.categories))Object.freeze(catalog.categories);
  return Object.freeze(catalog);
};

export function normalizeLiveCommunityCatalog(rawFull,{fetchedAt,baseCatalog=communityCatalog}={}){
  if(!rawFull||rawFull.name!=='awesome-dsh-plugin'||!Array.isArray(rawFull.plugins)||!rawFull.plugins.length||rawFull.plugins.length>50000){
    throw Error('Unsupported upstream catalog payload');
  }
  const categories=Array.isArray(baseCatalog?.categories)&&baseCatalog.categories.length?baseCatalog.categories:COMMUNITY_CATEGORIES;
  const categoryOf=new Map(categories.flatMap(category=>category.sourceCategories.map(source=>[source,category.id])));
  const previewMeta=new Map();
  let previewIndex=0;
  for(const entry of baseCatalog?.entries??[])if(entry?.preview)previewMeta.set(entry.id,{categoryId:entry.categoryId,summary:entry.summary,index:previewIndex++});

  const entries=[],seenIds=new Set();
  let excludedTotal=0,rejectedTotal=0;
  for(const row of rawFull.plugins){
    if(!row||typeof row!=='object'||typeof row.url!=='string'){rejectedTotal++;continue;}
    let id;
    try{id=canonicalCommunityId(row.url);}catch{rejectedTotal++;continue;}
    if(id.startsWith('https://github.com/piggy00544/')||/piggy00544/i.test(String(row.owner??''))||/piggy00544/i.test(String(row.npm??''))){
      excludedTotal++;continue;
    }
    if(seenIds.has(id))continue;
    seenIds.add(id);
    const categoryId=categoryOf.get(row.category)??'work';
    const chosen=previewMeta.get(id);
    const preview=Boolean(chosen&&chosen.categoryId===categoryId);
    const summaryText=preview?chosen.summary:typeof row.description==='string'?row.description:row.description?.zh??row.description?.en??'';
    entries.push(Object.freeze({
      id,
      name:shorten(row.name),
      owner:shorten(row.owner),
      summary:shorten(summaryText),
      sourceCategory:typeof row.category==='string'&&row.category?shorten(row.category):'tools',
      categoryId,
      repositoryUrl:row.url,
      npmName:typeof row.npm==='string'&&row.npm?row.npm:null,
      version:typeof row.version==='string'&&row.version?row.version:null,
      stars:Number.isFinite(row.stars)&&row.stars>=0?Math.floor(row.stars):null,
      sourceUrl:row.url,
      preview,
    }));
  }
  const minRequired=Math.floor((baseCatalog?.total??0)*0.5);
  if(!entries.length||entries.length<minRequired)throw Error('Incomplete upstream catalog snapshot');
  entries.sort((a,b)=>Number(b.preview)-Number(a.preview)||(a.preview&&b.preview?previewMeta.get(a.id).index-previewMeta.get(b.id).index:0)||completeness(b)-completeness(a)||cmp(a.name.toLowerCase(),b.name.toLowerCase())||cmp(a.id,b.id));
  const safeFetchedAt=typeof fetchedAt==='string'&&Number.isFinite(Date.parse(fetchedAt))?fetchedAt:new Date().toISOString();
  return freezeCatalog({
    schemaVersion:1,
    sourceUrl:baseCatalog.sourceUrl,
    sourceRepository:typeof rawFull.source==='string'?shorten(rawFull.source):baseCatalog.sourceRepository,
    sourceLicense:'CC0-1.0',
    fetchedAt:safeFetchedAt,
    sourceUpdatedAt:typeof rawFull.updated==='string'?rawFull.updated.slice(0,40):baseCatalog.sourceUpdatedAt,
    sourceTotal:rawFull.plugins.length,
    total:entries.length,
    excludedTotal,
    rejectedTotal,
    marketIndexTotal:baseCatalog.marketIndexTotal,
    categories,
    entries,
  });
}

let activeCatalog=communityCatalog;
let activeIndex=null;
let remoteOverview=null;
let overviewCache=null;
const rememberedEntries=new Map();

function buildIndex(catalog){
  const labels=new Map(catalog.categories.map(category=>[category.id,category.label]));
  const byId=new Map(catalog.entries.map(entry=>[entry.id,entry]));
  const categoryIds=new Set(catalog.categories.map(category=>category.id));
  const searchable=catalog.entries.map((entry,order)=>({
    entry,
    order,
    leaf:normalize(displayLeaf(entry.name)),
    npm:normalize(entry.npmName),
    owner:normalize(entry.owner),
    quality:communityQualityScore(entry),
    stars:Number.isFinite(entry.stars)&&entry.stars>0?entry.stars:0,
    text:normalize([entry.name,entry.owner,entry.summary,entry.npmName,entry.sourceCategory,labels.get(entry.categoryId)].filter(Boolean).join(' ')),
  }));
  const byPackage=new Map();
  for(const row of searchable){
    const name=row.entry.npmName;
    if(!validPackage(name))continue;
    if(!byPackage.has(name))byPackage.set(name,[]);
    byPackage.get(name).push(row);
  }
  return {catalog,byId,byPackage,categoryIds,searchable};
}
const getIndex=()=>{if(!activeIndex||activeIndex.catalog!==activeCatalog)activeIndex=buildIndex(activeCatalog);return activeIndex;};

export function getActiveCommunityCatalog(){return activeCatalog;}
export function setActiveCommunityCatalog(nextCatalog){
  if(!nextCatalog||typeof nextCatalog!=='object'||!Array.isArray(nextCatalog.entries)||!nextCatalog.entries.length||!Array.isArray(nextCatalog.categories)||!nextCatalog.categories.length){
    throw Error('Invalid community catalog');
  }
  activeCatalog=freezeCatalog(nextCatalog);
  activeIndex=null;
  overviewCache=null;
  remoteOverview=null;
  return activeCatalog;
}
export function resetActiveCommunityCatalog(){
  activeCatalog=communityCatalog;
  activeIndex=null;
  overviewCache=null;
  remoteOverview=null;
  rememberedEntries.clear();
  return activeCatalog;
}

/** Browser client stores lightweight overview & paged entries received from Host without bundling 6.9 MiB JSON. */
export function setCommunityOverview(overview){
  if(!overview||typeof overview!=='object'||!Array.isArray(overview.categories))return;
  remoteOverview=overview;
  for(const cat of overview.categories)for(const entry of cat?.previews??[])if(entry&&typeof entry.id==='string')rememberedEntries.set(entry.id,entry);
}
export function rememberCommunityEntries(entries){
  if(!Array.isArray(entries))return;
  for(const entry of entries){
    if(!entry||typeof entry.id!=='string')continue;
    if(rememberedEntries.size>800){
      const first=rememberedEntries.keys().next().value;
      if(first)rememberedEntries.delete(first);
    }
    rememberedEntries.set(entry.id,entry);
  }
}

export function getCommunityOverview(){
  if(activeCatalog.entries.length===0&&remoteOverview){
    return {
      ...remoteOverview,
      categories:remoteOverview.categories.map(category=>({...category,sourceCategories:[...(category.sourceCategories??[])],previews:[...(category.previews??[])]})),
    };
  }
  // A frozen catalog may be reused for thousands of requests. Count once per
  // snapshot and return fresh arrays so callers cannot change subsequent pages.
  if(overviewCache?.catalog!==activeCatalog){
    const {entries,categories,...meta}=activeCatalog;
    const grouped=new Map(categories.map(category=>[category.id,{...category,count:0,previews:[]}]));
    for(const entry of entries){
      const group=grouped.get(entry.categoryId);
      if(group){group.count++;if(entry.preview)group.previews.push(entry);}
    }
    overviewCache={catalog:activeCatalog,meta,categories:[...grouped.values()]};
  }
  return {...overviewCache.meta,categories:overviewCache.categories.map(c=>({...c,sourceCategories:[...c.sourceCategories],previews:[...c.previews]}))};
}

function orderedRows(index,category,tokens,sort,filter,installedPlugins){
  const installed=filter==='installed'?installedPluginMap(installedPlugins):null;
  const key=JSON.stringify([category,tokens,sort,filter,installed?[...installed.keys()]:null]);
  if(index.last?.key===key)return index.last.rows;
  const pool=installed?[...installed.keys()].flatMap(name=>index.byPackage.get(name)??[]):index.searchable;
  const matched=pool.filter(row=>
    (!category||row.entry.categoryId===category)&&(filter!=='npm'||row.entry.npmName)
    &&tokens.every(token=>row.text.includes(token)));
  const tie=(a,b)=>(b.quality-a.quality)||(a.order-b.order);
  let rows;
  if(sort==='stars')rows=matched.sort((a,b)=>(b.stars-a.stars)||tie(a,b));
  else if(tokens.length){
    // Computing this inside the comparator used to re-score broad matches O(n log n) times.
    rows=matched.map(row=>({row,score:queryRelevance(row,tokens)}))
      .sort((a,b)=>(b.score-a.score)||tie(a.row,b.row)).map(item=>item.row);
  }else rows=matched.sort((a,b)=>(Number(b.entry.preview)-Number(a.entry.preview))||(a.entry.preview&&b.entry.preview?a.order-b.order:0)||tie(a,b));
  // Keep only the current ranking, not a history of user input or local inventories.
  index.last={key,rows};
  return rows;
}

export function browseCommunity({categoryId='',query='',sort='default',filter='all',installedPlugins=null,page=1,pageSize=24}={}){
  const index=getIndex();
  const size=integer(pageSize,24,1,60),tokens=normalize(String(query).slice(0,300)).split(/\s+/u).filter(Boolean).slice(0,12),category=typeof categoryId==='string'?categoryId:'';
  const safeSort=sort==='stars'?'stars':'default';
  const safeFilter=filter==='npm'||filter==='installed'?filter:'all';
  const rows=category&&!index.categoryIds.has(category)?[]:orderedRows(index,category,tokens,safeSort,safeFilter,installedPlugins);
  const total=rows.length,pages=Math.ceil(total/size),current=integer(page,1,1,Math.max(1,pages));
  return{entries:rows.slice((current-1)*size,current*size).map(row=>row.entry),total,page:current,pageSize:size,pages};
}

export function getCommunityEntry(id){
  if(typeof id!=='string')return null;
  return getIndex().byId.get(id)??rememberedEntries.get(id)??null;
}
