import {fail,record,text} from './contracts.js';
import {publicSourceText} from './provenance.js';

const packageSpec=/^(?:npm:)?((?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*)@\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const stamp=value=>typeof value==='string'&&value.length<=40&&Number.isFinite(Date.parse(value));
export function executionCandidates(workflow,kind){return kind==='use'||kind==='create'&&workflow.plan?.kind==='hybrid'?(workflow.candidates??[]).filter(candidate=>workflow.plan?.pluginIds.includes(candidate.id)):[];}
// A hybrid request asks for the missing part only. Old drafts have the exact
// Finder-generated explanation but predate the dedicated trigger.
export const hybridReason = '保留这份需求中已选的现成能力，只补齐明确缺失部分，并在当前工作区完成原任务。';
export const prefersExisting = creation => creation?.trigger?.kind === 'hybrid-completion' ||
  creation?.trigger?.kind === 'user-customization' && creation.trigger.reason === hybridReason;

const stable = value => JSON.stringify(value, (_, item) => record(item)
  ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
const installationScope = workflow => (workflow.candidates || [])
  .filter(item => workflow.plan?.pluginIds?.includes(item.id))
  .map(({id, install, repository, communityEntryId, communitySourceUrl, permissions, requirements, sourceUrl}) =>
    stable({id, install, repository, communityEntryId, communitySourceUrl, permissions, requirements, sourceUrl}))
  .sort();
export const pluginDescription = item => {
  const source = item.install || {};
  const spec = String(source.spec || source.packageName || item.id || '');
  const version = source.version && !spec.endsWith('@' + source.version) ? ' · ' + source.version : '';
  return [...new Set([item.name, spec + version, source.commit, source.registry, item.communitySourceUrl || item.sourceUrl || item.repository].filter(Boolean))].join(' · ');
};
export const formatConfirmationPlugin = (item, installedStatus = '') => {
  const source = item?.install || {};
  const displayName = String(item?.title || item?.name || source.packageName || item?.id || '未命名插件').trim();
  const pkgName = String(source.packageName || item?.name || item?.id || '').trim();
  const version = String(source.version || item?.version || '').trim();
  const titleWithPkg = pkgName && pkgName !== displayName ? `${displayName} (${pkgName})` : displayName;
  const head = [
    titleWithPkg,
    version ? `v${version.replace(/^v/i, '')}` : '版本待核',
    installedStatus || '',
  ].filter(Boolean).join(' · ');
  const spec = String(source.spec || pkgName || item?.id || '').trim();
  const detailParts = [
    spec ? `安装标识：${spec}${version && !spec.endsWith('@' + version) ? '@' + version : ''}` : '',
    source.commit ? `源码提交：${source.commit}` : '',
    source.registry ? `注册表：${source.registry}` : '',
    (item?.communitySourceUrl || item?.sourceUrl || item?.repository) ? `仓库来源：${item.communitySourceUrl || item.sourceUrl || item.repository}` : '',
  ].filter(Boolean);
  return { summary: head, detail: detailParts.join(' · ') };
};
const scopeLabel = workflow => executionCandidates(workflow, 'use').map(pluginDescription).join('、') || '不安装插件';
export function changedInstallation(before, after) {
  if (before.workspaceId !== after.workspaceId) return '工作区发生了变化，请重新选择执行位置。';
  if (stable(installationScope(before)) === stable(installationScope(after))) return '';
  // A native solution removes the need to install anything. Nothing new
  // requires consent. A pure gap instead expands what needs to be built.
  if (after.plan?.kind === 'native') return '';
  const from = scopeLabel(before), to = scopeLabel(after);
  return from === to ? '插件的来源、权限或安装前提发生了变化，请重新核对。'
    : '原方案用「' + from + '」，现在是「' + to + '」。请核对变更后再继续。';
}
export function validatePreparation(value,workflow,kind,code='INVALID_BACKUP'){
 if(!record(value)||!['pending','ready'].includes(value.status)||!stamp(value.updatedAt)||!Array.isArray(value.plugins)||value.plugins.length>4)fail(code);
 const selected=executionCandidates(workflow,kind),seen=new Set();
 const plugins=value.plugins.map(row=>{
  if(!record(row)||!['installing','ready','failed','unknown'].includes(row.status))fail(code);
  const candidateId=text(row.candidateId,200,code),candidate=selected.find(item=>item.id===candidateId);
  const exactSpec=value=>packageSpec.test(value??'')?String(value).replace(/^npm:/,''):value;
  if(!candidate||seen.has(candidateId)||exactSpec(row.spec)!==exactSpec(candidate.install?.spec)||row.version!==candidate.install?.version)fail(code);
  seen.add(candidateId);
  const expectedName=packageSpec.exec(row.spec)?.[1]??candidate.install?.packageName??candidate.id;
  if(row.packageName!==expectedName)fail(code);
  const result={candidateId,spec:text(row.spec,3000,code),packageName:text(row.packageName,214,code),version:text(row.version,200,code),requestId:text(row.requestId,200,code),status:row.status};
  for(const key of ['installed','enabled','active'])if(row[key]!==undefined){if(typeof row[key]!=='boolean')fail(code);result[key]=row[key];}
  if(row.application!==undefined){if(!['applied','restart-required','overridden','failed','cancelled'].includes(row.application))fail(code);result.application=row.application;}
  if(row.code!==undefined){if(!/^[A-Z0-9_-]{1,100}$/i.test(row.code))fail(code);result.code=row.code;}
  if(row.source!==undefined)result.source=publicSourceText(text(row.source,3000,code));
  if(value.status==='ready'&&(row.status!=='ready'||row.installed!==true||row.enabled!==true||row.active!==true||row.application!==undefined&&row.application!=='applied'))fail(code);
  return result;
 });
 if(value.status==='ready'&&plugins.length!==selected.length)fail(code);
 return{status:value.status,plugins,updatedAt:value.updatedAt};
}
export function requirePrepared(attempt,revision){
 if(!executionCandidates(revision.workflow,attempt.kind).length)return;
 if(attempt.preparation?.status!=='ready')fail('EXECUTION_PLUGINS_NOT_READY');
 validatePreparation(attempt.preparation,revision.workflow,attempt.kind,'EXECUTION_PLUGINS_NOT_READY');
}
export function preparedPrompt(attempt){
 if(!attempt.preparation?.plugins.length)return attempt.prompt;
 return attempt.prompt+'\n\n已核实的插件安装回执（当前宿主、发送本次任务前）：\n'+JSON.stringify(attempt.preparation,null,2)+'\n这些所选插件已经由 Finder 通过当前宿主官方管理器安装、启用并核实为 active。请直接完成原用户目标，不重复安装或重新查找安装位置；这些回执更新了前文分析阶段的安装快照，但不代表任务结果已经验证。';
}
