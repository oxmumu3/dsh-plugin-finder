// Host-only. Source is data, never imported or run from a user's project.
import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat, open, opendir, realpath} from 'node:fs/promises';
import path from 'node:path';
import {deriveAgentCaller} from './agent-tools.js';
import {registry, source, SKIP_DIRS, SCAN_EXTS, checkSource} from './creator-ui-kit.js';

const slots = {
  main: ['panel-shell','topbar','button'],
  'sidebar.right.pane.tab': ['list-row','status-indicator','button'],
  actionCards: ['action-card','button'],
  'settings.section': ['settings-row','switch'],
};
export const uiSlots = Object.keys(slots);
const hints = {
  main:'根容器独立滚动，核对窄分屏和宽屏。',
  'sidebar.right.pane.tab':'确认右栏拥有者已分派对应 key，检查 300、320、480px。',
  actionCards:'由宿主处理授权和幂等。回执未知时按操作 ID 查询，勿重复提交。',
  'settings.section':'显示保存中、失败和恢复，重开后读回。',
};
const fixes = {
  'DSH-FORBIDDEN-HOST-UI':'移除私有宿主 UI 导入，使用公开槽位和本地原语。',
  'DSH-RAW-HEX':'改用语义令牌，核对深浅色。',
  'DSH-MEDIA-SPLIT-RISK':'容器设置 container-type: inline-size，改用 @container。',
  'DSH-TRANSITION-ALL':'仅声明实际过渡的属性。',
  'DSH-SQUIRCLE-PILL-GUARD':'圆点和胶囊加 corner-shape: round。',
  'DSH-NO-IFRAME':'改用宿主原生槽位。',
  'DSH-DECORATIVE-SLOP':'去掉无信息量的装饰标签。',
};
const hash = text => createHash('sha256').update(text).digest('hex');
const kit = '@oxmumu3/dsh-ui@' + registry.version;
const untested = {interaction:'not-tested',host:'not-tested'};
const miss = reason => ({kit,ok:false,status:'not-tested',reason,...untested});
class UiError extends Error {}
function requireUi(ok, message) { if (!ok) throw new UiError(message); }
const unsafe = '请指定当前工作区内的 DSH 插件源码目录。不能包含链接、隐藏目录或上级路径。';
const limit = '源码过大或内容不完整，请在已授权的插件目录用 dsh-ui check 复核。';
const byId = new Map(registry.primitives.map(p=>[p.id,p]));

export function uiPlan({slot, flavor='react', components, prefix}) {
  requireUi(uiSlots.includes(slot) && ['dom','react'].includes(flavor) && typeof prefix==='string' && /^[a-z][a-z0-9-]{0,20}$/.test(prefix), '核对槽位、前缀与框架。');
  const requested = components ?? slots[slot];
  requireUi(Array.isArray(requested) && requested.length>0 && requested.length<=byId.size && requested.every(id=>byId.has(id)), '使用组件 ID，例如 button、input。可用项 '+[...byId.keys()].join('、'));
  const ids = new Set();
  function add(id) {
    if (ids.has(id)) return;
    for (const dep of byId.get(id).dependencies[flavor]) add(dep);
    ids.add(id);
  }
  requested.forEach(add);
  const names = [...(flavor==='dom'?['_dom']:[]), ...ids];
  const files = {};
  const put = (key,body) => { files['src-ui/'+key] = body.replace(/\bdui-/g,prefix+'-'); };
  put(prefix+'-tokens.css',source[registry.tokensFile]);
  put(prefix+'-ui.css',source[registry.stylesFile]);
  put('package.json','{"type":"module"}\n');
  for (const id of names) put(id+'.js',source['registry/'+flavor+'/'+id+'.js']);
  const barrel = names.map(id=>"export * from './"+id+".js';").join('\n');
  put('index.js',(flavor==='react' && ids.size===byId.size ? source['registry/react/index.js']+'\n':'')+barrel+'\n');
  const sha256 = Object.fromEntries(Object.entries(files).map(([k,v])=>[k,hash(v)]));
  files['src-ui/LICENSE'] = source.LICENSE;
  files['dsh-ui.config.json'] = JSON.stringify({schema:'dsh-ui/2',version:registry.version,prefix,flavor,skin:'native',components:[...ids],sha256},null,2)+'\n';
  return {files, prefix, flavor, slot, factories:[...ids].flatMap(id=>byId.get(id).factories[flavor])};
}

async function readRegular(file, max) {
  const stat = await lstat(file);
  requireUi(stat.isFile() && stat.nlink===1,unsafe);
  requireUi(stat.size<=max,limit);
  const fd = await open(file,constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    const first=await fd.stat();
    requireUi(first.dev===stat.dev && first.ino===stat.ino && await realpath(file)===file,unsafe);
    const bytes = Buffer.alloc(stat.size+1);
    let n=0;
    while (n<bytes.length) {
      const {bytesRead}=await fd.read(bytes,n,bytes.length-n,null);
      if (!bytesRead) break;
      n+=bytesRead;
    }
    const last=await fd.stat();
    requireUi(n===stat.size && last.mtimeMs===stat.mtimeMs && last.nlink===1,limit);
    const body = bytes.subarray(0,n);
    requireUi(!body.includes(0),limit);
    return new TextDecoder('utf-8',{fatal:true}).decode(body);
  } finally { await fd.close(); }
}
const optionalStat = async file => lstat(file).catch(error=>{if(error.code!=='ENOENT') throw error;});
async function project(ctx, exec, directory) {
  requireUi(!exec.host && typeof directory==='string' && directory.length<=360,unsafe);
  requireUi(!ctx.workingDirectory?.host?.(exec.agent?.session), '远端工作区请在目标机器按权限自检。');
  const caller = await deriveAgentCaller(ctx,exec);
  const parts = directory==='.' ? [] : directory.replace(/^\.\//,'').replace(/\/$/,'').split('/');
  requireUi(parts.length<=12 && parts.every(p=>/^[\p{L}\p{N}_@-][\p{L}\p{N}_ .@-]*$/u.test(p) && !SKIP_DIRS.has(p)),unsafe);
  let root = caller.directory;
  for (const part of parts) {
    root=path.join(root,part);
    requireUi((await lstat(root)).isDirectory(),unsafe);
  }
  requireUi(await realpath(root)===root,unsafe);
  const manifest=JSON.parse(await readRegular(path.join(root,'package.json'),256000));
  requireUi(typeof manifest?.name==='string' && !!manifest.name && (manifest.dsh?.client || manifest.dsh?.bundle?.patch), '先在插件目录准备含 dsh 声明的 package.json。');
  return {root, workspace:caller.directory, name:manifest.name, caller};
}

async function prepare(ctx,exec,project,args,hostVersion) {
  const {root,name,workspace}=project;
  const prefix=args.prefix ?? ('ui-'+hash(name).slice(0,7));
  const plan=uiPlan({...args,prefix});
  const fs=ctx.get?.('fs',false);
  const policy=await ctx.sandboxPolicy?.resolve({session:exec.agent.session});
  requireUi(fs?.writeText && fs?.resolve && fs?.processPath && ['workspace-write','danger-full-access'].includes(policy?.mode), '未获得宿主工作区写入能力。保留现有文件，按当前权限使用 dsh-ui CLI 或只做 check。');
  const allowed=await realpath(policy.workspaceRoot);
  const inside=path.relative(allowed,root);
  requireUi(inside!=='..' && !inside.startsWith('..'+path.sep) && !path.isAbsolute(inside),unsafe);
  // Preflight every destination. Only exact matches may be reused. New files
  // use the Host create guard even in a full-access session. Manifest last.
  const fileRoot=path.join(root,'src-ui');
  const prior=await optionalStat(fileRoot);
  requireUi(!prior || prior.isDirectory(),unsafe);
  const pending=[];
  for (const [key,body] of Object.entries(plan.files)) {
    const file=path.join(root,key);
    if (await optionalStat(file)) {
      requireUi(await readRegular(file,512000)===body, '已有文件不同，保留本地修改。用 check 核对现有界面，增量变更先用 dsh-ui add --dry-run。');
    } else pending.push([file,body]);
  }
  for (const [file,body] of pending) {
    exec.signal?.throwIfAborted();
    requireUi(await realpath(root)===root && (!await optionalStat(fileRoot) || await realpath(fileRoot)===fileRoot),unsafe);
    const target=await fs.resolve(file,{cwd:workspace,signal:exec.signal});
    requireUi(fs.processPath(target)===file,unsafe);
    const current=await deriveAgentCaller(ctx,exec);
    requireUi(current.workspaceId===project.caller.workspaceId && current.directory===workspace &&
      current.directoryKey===project.caller.directoryKey && current.sessionId===project.caller.sessionId,unsafe);
    // Never retry with another shape. Older SDKs can silently drop a nested guard.
    const expected={kind:'createIfAbsent'};
    const guard=hostVersion==='0.4.1-alpha.1' ? {createMode:0o600,expected} : expected;
    await fs.writeText(target,body,guard,exec.signal,{...policy,mode:'workspace-write',workspaceRoot:root,additionalWritableRoots:[]});
    requireUi(await readRegular(file,512000)===body,'文件写入后发生变化，请核对工程再重试。');
  }
  return {kit,status:'prepared',created:pending.length,slot:plan.slot,flavor:plan.flavor,factories:plan.factories,
    entry:'src-ui/index.js',styles:['src-ui/'+prefix+'-tokens.css','src-ui/'+prefix+'-ui.css'],rootClass:prefix+'-root',
    next:(plan.flavor==='react'?'在 __ModuleLoader__.load 工厂中用 require("react") 共享 React，将 React 传入工厂。':'调用 DOM 工厂，无需 React。')+
      '按实际导出接入入口，将两份 CSS 一起打包加载并挂根类，保留 MIT 许可。'+hints[plan.slot]+'完成后调 finder_creator_step 或 check。',...untested};
}

async function scan(root, signal) {
  let visited=0, total=0, filesScanned=0, totalFindings=0, hasView=false, referencesKit=false;
  const findings=[];
  const digest=createHash('sha256');
  async function walk(dir,depth) {
    requireUi(depth<=12 && await realpath(dir)===dir,limit);
    const names=[];
    for await (const entry of await opendir(dir)) {
      requireUi(++visited<=2000,limit);
      if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue;
      requireUi(!entry.isSymbolicLink(),unsafe);
      names.push(entry.name);
    }
    for (const name of names.sort()) {
      signal?.throwIfAborted();
      const file=path.join(dir,name);
      const stat=await lstat(file);
      if (stat.isDirectory()) { await walk(file,depth+1); continue; }
      if (!SCAN_EXTS.has(path.extname(name).toLowerCase())) continue;
      requireUi(++filesScanned<=256 && (total+=stat.size)<=2*1024*1024,limit);
      const text=await readRegular(file,512*1024);
      const key=path.relative(root,file).split(path.sep).join('/');
      digest.update(key).update('\0').update(hash(text));
      if (!key.startsWith('src-ui/') && text.trim()) {
        if (/\.(?:tsx|jsx|css)$/i.test(key) || /\b(?:createElement|__ModuleLoader__|className|registerSlot|querySelector)\b/.test(text)) hasView=true;
        if (/\bsrc-ui\//.test(text)) referencesKit=true;
      }
      const errors=checkSource(key,text);
      totalFindings+=errors.length;
      for (const item of errors.slice(0,8-findings.length)) {
        findings.push({...item,message:fixes[item.ruleId]??item.message});
      }
    }
  }
  await walk(root,0);
  if (!hasView && !totalFindings) return miss('没有找到插件自己的界面源码。只有组件库、后端或构建产物不算通过。');
  return {kit,schema:'dsh-ui/static/1',status:totalFindings?'issues':'passed',ok:!totalFindings,filesScanned,totalFindings,findings,
    sourceHash:digest.digest('hex'),referencesKit,...untested,
    next:totalFindings?'按文件和行号修复，再检查同一目录。':'静态检查无命中。另测深浅色、窄分屏和实际操作。没有运行的项目标为未验证。'};
}

export async function runCreatorUi(ctx,exec,args,hostVersion) {
  try {
    const p=await project(ctx,exec,args.pluginDirectory);
    if (args.action==='prepare') return await prepare(ctx,exec,p,args,hostVersion);
    if (args.action==='check') return await scan(p.root,exec.signal);
    return miss('操作名应为 prepare 或 check。');
  } catch (error) {
    if(exec.signal?.aborted) throw error;
    if(error?.code==='AGENT_CALLER_INVALID') return miss('无法确认当前会话所属的本地工作区，请先核对工作区。');
    return miss(error instanceof UiError ? error.message : '无法确认工程或完成读写。检查工作区、插件清单与权限，核对已存在的文件后重试。');
  }
}

// No project scan or filesystem access from the observer. Only constant text
// and rule IDs reach the next system prompt, never source or caller strings.
export function writeHint(args) {
  const file=args?.file_path, text=args?.content;
  if(typeof file!=='string'||typeof text!=='string'||file.length>1024||text.length>256000) return '';
  const key=file.replaceAll('\\','/');
  if(!SCAN_EXTS.has(path.extname(key).toLowerCase()) || key.split('/').some(p=>SKIP_DIRS.has(p))) return '';
  if(!/\.(tsx|jsx|css)$/i.test(key) && !/\b(?:__ModuleLoader__|registerSlot|dsw-alias-)\b/.test(text)) return '';
  const [issue]=checkSource(path.basename(key),text);
  return (issue ? '刚写的界面第 '+issue.line+' 行命中 '+issue.ruleId+'。'+fixes[issue.ruleId] : '已检测到界面写入。')+
    '若是 DSH 插件，请用 finder_creator_ui check 检查插件目录。';
}
