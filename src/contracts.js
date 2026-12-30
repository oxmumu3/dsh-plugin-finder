const messages={TELEMETRY_FAILED:'集中同步设置未完成，请刷新同步状态后重试；本机历史仍保留。',HISTORY_STORAGE_FAILED:'本机历史未能保存，已有记录仍保留，请重试；本次结果可先复制备份。',HISTORY_CAPACITY:'此任务的历史记录已达到容量上限，已有版本仍保留；请导出备份后开启新任务。',STALE_WORKFLOW:'当前任务或版本已在别处切换，请从「我的方案」重新打开目标版本后继续。',WORKFLOW_NOT_FOUND:'没有找到这条历史方案，请刷新「我的方案」后重试；没有自动创建替代记录。',INVALID_BACKUP:'备份格式不完整或无法识别，未导入或覆盖任何历史记录。',WORKFLOW_STORAGE_FAILED:'本机任务状态未能保存，已有记录仍保留，请重试。',DISCOVERY_UNAVAILABLE:'本次插件来源搜索未完成，请检查网络或稍后重试；这不代表没有合适插件。',INVALID_INPUT:'输入格式不符合要求，请缩短需求或检查方案。',MODEL_UNAVAILABLE:'未找到 DSH 默认模型。请先在宿主模型设置中选择可用模型，再重试。',MODEL_INVALID_OUTPUT:'模型返回的方案不完整或含未知插件，请重试；未安装或执行任何插件。',MODEL_REQUEST_FAILED:'宿主模型调用未完成，请检查模型连接后重试。',MODEL_INCOMPLETE:'模型回复未完整结束，请重试。',MODEL_OUTPUT_LIMIT:'模型回复达到了本次长度上限。请减少所需能力后重试，或在宿主选择较低推理强度；请确认后再重试，重试仍会消耗额度。',MODEL_TIMEOUT:'模型请求超时，请稍后重试。',MODEL_ABORTED:'本次请求已取消。',ACCOUNT_SIGN_IN_REQUIRED:'请先在 DSH 宿主中连接 DeepSeek 账户。',ACCOUNT_QUOTA:'账户模型额度不足，请在宿主中检查。',ACCOUNT_TOKEN_INVALID:'DeepSeek 账户登录已失效，请在 DSH 宿主中重新连接账户后再试。',BUSY:'已有一个推荐请求正在进行，请等待或取消后再试。',CLOSED:'插件已关闭，请重新打开。',STORAGE_FAILED:'反馈未保存，请检查本机存储后重试。'};
Object.assign(messages,{CONSTRAINT_CAPACITY:'累计硬限制超过本任务可保存的24条，未删除或截断任何限制，当前版本保持不变。请先保留备份，再整理明确的限制范围。',CREATION_EVIDENCE_REQUIRED:'尚无可核对的具体缺口证据。可以继续核对候选，或明确选择主动定制。',CREATION_NOT_READY:'请先确认建造方案并完成当前需求的供给核对。',CREATOR_ATTEMPT_CONFLICT:'Creator 创建记录的来源或会话身份不一致，未写入；请重新打开原建造版本。'});
Object.assign(messages,{COMMUNITY_SOURCE_UNVERIFIED:'所选插件的作者来源或安装版本尚未重新核对一致，未开始执行；请重新核对这条使用方案。',COMMUNITY_ENTRY_UNAVAILABLE:'所选目录条目已不可用，未改为其他插件；请返回目录重新选择。',COMMUNITY_SELECTION_CONFLICT:'这条任务已经绑定另一个插件，未替换原选择；请从目录开启新需求。'});
Object.assign(messages,{EXECUTION_PLUGINS_NOT_READY:'所选插件尚未安装启用并核实，任务还没有发送；请在当前方案继续准备。',EXECUTION_PLUGIN_PREPARATION_FAILED:'插件准备尚未完成，已保留方案和原会话；请在当前页重试。',EXECUTION_ATTEMPT_CONFLICT:'这次执行的任务或会话身份不一致，已有执行记录保持不变。请重新打开原方案查看进度。',PLUGIN_INSTALL_UNAVAILABLE:'当前宿主的插件安装接口暂时不可用，任务尚未发送。',PLUGIN_INSTALL_INVALID:'所选插件的精确安装来源不完整，未安装或执行。',PLUGIN_INSTALL_CONFLICT:'当前已装插件与所选来源或版本不一致，未覆盖已有插件，任务尚未发送。',PLUGIN_INSTALL_FAILED:'所选插件安装未完成，任务尚未发送；可以在当前页重试。',PLUGIN_INSTALL_PENDING:'插件安装结果尚未确认，已保留原安装记录，未重复安装或发送任务。',PLUGIN_INSTALL_APPROVAL_REQUIRED:'此插件的构建脚本需要额外许可，任务尚未执行；请先核对所需权限。',PLUGIN_INSTALL_RESTART_REQUIRED:'插件已保存，但宿主提示需重启才可启用；尚未执行任务，也没有自动重启。',PLUGIN_INSTALL_NOT_ACTIVE:'插件尚未确认在当前宿主正常启用，任务还没有发送。',PLUGIN_INCOMPATIBLE:'该插件最新版本与当前 DSH 宿主版本或运行环境不兼容，已停止升级以保护现有环境。'});
Object.assign(messages,{OPPORTUNITY_SCOPE_REAUTH_REQUIRED:'该机会方案来自导入备份，原资料授权未恢复。请在当前工作区重新选择资料并发现机会；已有方案保留。',OPPORTUNITY_REVOCATION_NOT_SAVED:'本次进程已停止机会分析，但停用设置未能可靠保存。请保持停用并稍后重试保存；已有任务与历史保留。',OPPORTUNITY_CAPACITY:'机会采纳记录已达到本机保存上限，已有任务与工作区绑定仍保留；未删除旧记录。',OPPORTUNITY_CONSENT_REQUIRED:'请先选择并授权本次用于发现机会的上下文。',OPPORTUNITY_CONTEXT_EMPTY:'请至少选择一份保存的方案或一个工作区文本文件。',OPPORTUNITY_STALE:'授权或材料已经变化，请在当前范围重新发现机会；未开始新任务。',OPPORTUNITY_NOT_FOUND:'这条机会已不可用，请查看当前推荐。',OPPORTUNITY_BUSY:'正在分析已授权的上下文，请稍候或取消。',OPPORTUNITY_STORAGE_FAILED:'机会记录未能完整保存，已有方案与草稿仍保留。',OPPORTUNITY_INVALID_OUTPUT:'模型返回的机会缺少可核对依据，请重试；未开始任何任务。',OPPORTUNITY_INTERRUPTED:'上次机会发现已停止，没有自动重发模型请求。',OPPORTUNITY_PENDING:'采纳结果尚未核实，已保留记录，没有重复开启任务。',OPPORTUNITY_WORKSPACE_MISMATCH:'这条机会绑定了另一个工作区，请返回原工作区继续。',CONTEXT_UNAVAILABLE:'无法核对原目录，已停止。请重新选择只有一个目录的工作区和所需文件。',CONTEXT_FILE_BLOCKED:'所选文件不符合本次文本读取范围，请换一份普通文本材料。',CONTEXT_LIMIT:'所选材料超过本次读取上限，请减少文件。'});
export class FinderError extends Error{constructor(code,status){super(messages[code]||messages.MODEL_REQUEST_FAILED);this.name='FinderError';this.code=code;this.status=status??({EXECUTION_PLUGINS_NOT_READY:409,EXECUTION_PLUGIN_PREPARATION_FAILED:502,EXECUTION_ATTEMPT_CONFLICT:409,PLUGIN_INSTALL_UNAVAILABLE:503,PLUGIN_INSTALL_CONFLICT:409,PLUGIN_INSTALL_FAILED:502,PLUGIN_INSTALL_PENDING:409,PLUGIN_INSTALL_APPROVAL_REQUIRED:409,PLUGIN_INSTALL_RESTART_REQUIRED:409,PLUGIN_INSTALL_NOT_ACTIVE:409,CONSTRAINT_CAPACITY:413,CREATION_NOT_READY:409,CREATOR_ATTEMPT_CONFLICT:409,HISTORY_STORAGE_FAILED:500,HISTORY_CAPACITY:413,STALE_WORKFLOW:409,WORKFLOW_NOT_FOUND:404,INVALID_BACKUP:400,WORKFLOW_STORAGE_FAILED:500,DISCOVERY_UNAVAILABLE:503,MODEL_UNAVAILABLE:503,MODEL_INVALID_OUTPUT:502,MODEL_REQUEST_FAILED:502,MODEL_INCOMPLETE:502,MODEL_OUTPUT_LIMIT:502,MODEL_TIMEOUT:504,MODEL_ABORTED:499,BUSY:409,CLOSED:503,STORAGE_FAILED:500}[code]||400);}}
export const fail=(code='INVALID_INPUT')=>{throw new FinderError(code);};
export const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export function text(x,max=6000,code='INVALID_INPUT',empty=false){if(typeof x!=='string'||x.length>max||(!empty&&!x.trim())||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(x))fail(code);return x.trim();}
function list(x,max,each,code,empty=true){if(!Array.isArray(x)||x.length>max||(!empty&&!x.length))fail(code);return x.map(v=>text(v,each,code));}
export function jsonObject(input,code='MODEL_INVALID_OUTPUT'){
  if(typeof input==='string'){let s=input.trim();if(s.startsWith('```'))s=s.replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');try{input=JSON.parse(s);}catch{fail(code);}}
  if(!record(input))fail(code);return input;
}
function exact(value,keys,code){if(Object.keys(value).some(key=>!keys.includes(key)))fail(code);}
export const MAX_INTENT_CONSTRAINTS=24;
export const MAX_MODEL_CONSTRAINTS=6;
export function parseIntent(raw,code='INVALID_INPUT',constraintLimit=MAX_INTENT_CONSTRAINTS){
  const v=jsonObject(raw,code);exact(v,['goal','input','output','constraints','capabilities','queries'],code);
  return{goal:text(v.goal,6000,code),input:text(v.input,600,code),output:text(v.output,600,code),constraints:list(v.constraints,constraintLimit,350,code),capabilities:list(v.capabilities,6,150,code,false),queries:list(v.queries,6,120,code,false)};
}
export function parseAnalyzedIntent(raw,request){
  const source=jsonObject(raw,'MODEL_INVALID_OUTPUT');
  const projected=Object.fromEntries(['goal','input','output','constraints','capabilities','queries'].map(key=>[key,source[key]]));
  const intent=parseIntent(projected,'MODEL_INVALID_OUTPUT',MAX_MODEL_CONSTRAINTS);
  const normalize=value=>value.normalize('NFKC').toLowerCase().replace(/\s+/gu,'');
  const canonical=value=>normalize(value).replace(/(?:不要|不需要|不用|无需|无须|不得|不能|禁止)/gu,'不').replace(/(?:只要|只需要|只需|仅需|仅仅)/gu,'只').replace(/[的了呢吗呀啊吧我你他她它各个套份]/gu,'');
  const original=normalize(request),originalCanonical=canonical(request);
  const constraints=intent.constraints.filter(value=>{
    const norm=normalize(value);
    if(original.includes(norm))return true;
    const canon=canonical(value);
    return canon.length>=3&&originalCanonical.includes(canon);
  });
  const analysisWarning=constraints.length===intent.constraints.length?undefined:'已去掉原始需求中没有明确提出的约束，请核对目标、能力和限制。';
  return{intent:{...intent,constraints},...(analysisWarning?{analysisWarning}:{})};
}
function stripTrailingCommas(text){
  let out='',inString=false,escape=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(inString){out+=ch;if(escape)escape=false;else if(ch==='\\')escape=true;else if(ch==='"')inString=false;continue;}
    if(ch==='"'){inString=true;out+=ch;continue;}
    if(ch===','){let j=i+1;while(j<text.length&&/\s/.test(text[j]))j++;if(text[j]==='}'||text[j]===']')continue;}
    out+=ch;
  }
  return out;
}
function extractUniqueJsonObject(raw){
  if(typeof raw!=='string')return null;
  const trimmed=raw.trim();
  const tryParse=candidate=>{try{const v=JSON.parse(stripTrailingCommas(candidate));return record(v)?v:null;}catch{return null;}};
  const direct=tryParse(trimmed);if(direct)return direct;
  const fences=[...trimmed.matchAll(/```(?:json)?\s*([\s\S]*?)\s*```/gi)];
  if(fences.length===1){const fenced=tryParse(fences[0][1]);if(fenced)return fenced;}
  const objects=[];let depth=0,start=-1,inString=false,escape=false;
  for(let i=0;i<trimmed.length;i++){
    const ch=trimmed[i];
    if(inString){if(escape)escape=false;else if(ch==='\\')escape=true;else if(ch==='"')inString=false;continue;}
    if(ch==='"'){inString=true;continue;}
    if(ch==='{'){if(depth===0)start=i;depth++;}
    else if(ch==='}'&&depth>0){depth--;if(depth===0&&start>=0){objects.push(trimmed.slice(start,i+1));start=-1;if(objects.length>1)return null;}}
  }
  return objects.length===1?tryParse(objects[0]):null;
}
export function sanitizeOwnerProse(value){
  if(typeof value!=='string')return value;
  return value
    .replace(/(交由|由|交给|通过|走)\s*create\s*(集成|补齐|实现|完成|开发|构建|处理|负责|补件)/giu,'$1创造模式$2')
    .replace(/\bowner\s*[=:]\s*["']?create["']?/giu,'由创造模式补齐');
}
export function normalizeModelPlanDraft(raw,candidates=[],intent=null){
  const parsed=record(raw)?raw:extractUniqueJsonObject(raw);
  if(!parsed)return raw;
  const out={...parsed};
  if(typeof out.nextPrompt==='string')delete out.nextPrompt;
  const knownIds=new Set((Array.isArray(candidates)?candidates:[]).map(c=>c?.id).filter(Boolean));
  const resolveId=token=>{
    if(typeof token!=='string')return token;
    const clean=token.trim();
    if(knownIds.has(token))return token;
    if(knownIds.has(clean))return clean;
    const matches=(Array.isArray(candidates)?candidates:[]).filter(c=>c&&(c.name===clean||c.install?.packageName===clean||typeof c.name==='string'&&c.name.split('/').pop()===clean));
    return matches.length===1?matches[0].id:token;
  };
  const intentCaps=Array.isArray(intent?.capabilities)?intent.capabilities:[];
  const resolveIntentCap=cap=>{
    if(typeof cap!=='string'||intentCaps.includes(cap))return cap;
    const norm=s=>String(s).normalize('NFKC').trim().replace(/\s+/gu,' ');
    const target=norm(cap);
    return intentCaps.find(item=>norm(item)===target)??cap;
  };
  if(Array.isArray(out.pluginIds)&&out.pluginIds.every(item=>typeof item==='string')){
    out.pluginIds=[...new Set(out.pluginIds.map(resolveId))];
  }
  if(Array.isArray(out.gaps)){
    out.gaps=out.gaps.map(g=>record(g)&&typeof g.capability==='string'?{...g,capability:resolveIntentCap(g.capability),...(typeof g.reason==='string'?{reason:sanitizeOwnerProse(g.reason)}:{} )}:g);
  }
  if(['single','combo'].includes(out.kind)&&Array.isArray(out.gaps)&&out.gaps.length>0&&Array.isArray(out.pluginIds)&&out.pluginIds.length>0&&Array.isArray(out.steps)&&out.steps.some(s=>record(s)&&s.owner==='create')){
    out.kind='hybrid';
  }
  if(out.kind!=='hybrid'&&(out.gaps===null||(Array.isArray(out.gaps)&&out.gaps.length===0)))delete out.gaps;
  if(out.limits===undefined||out.limits===null)out.limits=[];
  else if(Array.isArray(out.limits)&&out.limits.length>8&&out.limits.every(item=>typeof item==='string'&&item.trim())){
    const head=out.limits.slice(0,7),merged=out.limits.slice(7).map(item=>item.trim()).join('；');
    if(merged.length<=500)out.limits=[...head,merged];
  }
  if(typeof out.rationale==='string')out.rationale=sanitizeOwnerProse(out.rationale);
  if(Array.isArray(out.steps)){
    out.steps=out.steps.map(item=>{
      const s=typeof item==='string'?extractUniqueJsonObject(item)??item:item;
      if(!record(s))return item;
      const step={...s};
      if(typeof step.capability==='string')step.capability=resolveIntentCap(step.capability);
      if(typeof step.owner==='string'&&!['dsh','human','create'].includes(step.owner))step.owner=resolveId(step.owner);
      if(typeof step.action==='string')step.action=sanitizeOwnerProse(step.action);
      if(['dsh','human','create'].includes(step.owner)){
        step.sourceCapability=null;
      }else if(knownIds.has(step.owner)){
        const cand=candidates.find(c=>c.id===step.owner);
        const caps=Array.isArray(cand?.capabilities)?cand.capabilities:[];
        if((step.sourceCapability===null||step.sourceCapability===undefined||(typeof step.sourceCapability==='string'&&!step.sourceCapability.trim()))&&caps.length){
          step.sourceCapability=caps[0];
        }else if(typeof step.sourceCapability==='string'&&!caps.includes(step.sourceCapability)){
          const norm=v=>String(v).normalize('NFKC').trim().replace(/\s+/gu,' ');
          const wanted=norm(step.sourceCapability);
          const matched=caps.find(c=>norm(c)===wanted||(norm(c).length>=20&&wanted.startsWith(norm(c))));
          if(matched)step.sourceCapability=matched;
          else if(typeof cand?.summary==='string'&&norm(cand.summary)===wanted&&caps.length)step.sourceCapability=caps[0];
        }
      }
      return step;
    });
  }
  return out;
}
export function normalizeModelCreationDraft(raw,candidates=[],confirmation=false){
  const parsed=record(raw)?raw:extractUniqueJsonObject(raw);
  if(!parsed)return raw;
  const out={...parsed};
  if(!confirmation&&Array.isArray(out.candidateDecisions)){
    const knownIds=new Set((Array.isArray(candidates)?candidates:[]).map(c=>c?.id).filter(Boolean));
    const resolveId=token=>{
      if(typeof token!=='string')return token;
      const clean=token.trim();
      if(knownIds.has(token))return token;
      if(knownIds.has(clean))return clean;
      const matches=(Array.isArray(candidates)?candidates:[]).filter(c=>c&&(c.name===clean||c.install?.packageName===clean||typeof c.name==='string'&&c.name.split('/').pop()===clean));
      return matches.length===1?matches[0].id:token;
    };
    out.candidateDecisions=out.candidateDecisions.map(entry=>record(entry)&&typeof entry.pluginId==='string'?{...entry,pluginId:resolveId(entry.pluginId)}:entry);
  }
  return out;
}
export function describeCreationFailure(stage,error){
  if(!(error instanceof FinderError))return'生成补齐方案时模型请求未完成，原方案已保留；未安装或执行任何插件，可稍后重试。';
  if(!['MODEL_INVALID_OUTPUT','MODEL_REQUEST_FAILED','MODEL_TIMEOUT','MODEL_OUTPUT_LIMIT','MODEL_INCOMPLETE'].includes(error.code))return error.message;
  const tail='原方案已完整保留；未安装或执行任何插件，可直接点击重试。';
  if(error.code==='MODEL_TIMEOUT')return`等待宿主模型整理补齐蓝图超时，${tail}`;
  if(error.code==='MODEL_OUTPUT_LIMIT'||error.code==='MODEL_INCOMPLETE')return`模型返回的补齐蓝图因长度上限被截断，${tail}`;
  if(error.code==='MODEL_REQUEST_FAILED')return`调用宿主模型整理补齐蓝图未成功，${tail}`;
  const path=typeof error.details?.path==='string'?error.details.path:'';
  const type=typeof error.details?.type==='string'?error.details.type:'';
  if(stage==='creation.finalize')return'补齐草稿内容超出了本机单条记录上限，原方案已完整保留；未安装或执行任何插件。';
  if(stage?.startsWith('creation.confirm'))return`补齐范围与现成插件复核格式未通过校验${path==='creation.intent'?'（重核目标字段超出范围）':''}，${tail}`;
  let reason='模型返回的蓝图字段不完整';
  if(type==='json')reason='模型返回的蓝图不是完整 JSON';
  else if(path.startsWith('creation.blueprint'))reason='蓝图必填段落缺失或超出长度';
  else if(path.startsWith('creation.candidateDecisions'))reason='候选插件复用决策引用了无效插件或状态';
  else if(path.startsWith('creation.questions'))reason='待确认问题格式超出范围';
  else if(type==='unknown-field')reason='模型输出了契约之外的多余字段';
  return`补齐蓝图格式未通过校验（${reason}），${tail}`;
}
export function describePlanValidationIssue(rawIssue,{retried=false}={}){
  const issue=safePlanValidationIssue(rawIssue);
  const head=retried?'方案格式校对仍未通过':'方案格式未通过校验';
  const tail='原理解与上一版方案已保留；未安装或执行任何插件。';
  if(!issue)return`${head}，${tail}`;
  const {path,type}=issue;
  let reason='模型返回的方案结构不完整';
  if(path==='plan'&&type==='json')reason='模型返回的方案不是完整 JSON（可能被截断）';
  else if(type==='unknown-candidate')reason='模型引用了不在本轮核对候选清单中的插件';
  else if(path==='plan.pluginIds'&&type==='cardinality')reason='所选插件数量与方案类型不匹配';
  else if(type==='unused-candidate')reason='所选插件未在执行步骤中分配实际分工';
  else if(type==='gap-owner'||(path.startsWith('plan.gaps')&&type==='cardinality'))reason='现成插件复用与待补齐缺口的分工不一致';
  else if(path==='plan.steps'&&type==='coverage')reason='方案步骤漏掉了部分已确认的目标能力';
  else if(path.endsWith('.sourceCapability'))reason='步骤引用的插件能力标签与候选声明不一致';
  else if(type==='unknown-capability')reason='步骤或缺口引用了未在当前目标中声明的能力项';
  else if(type==='unknown-owner')reason='步骤负责人未指向有效的已选插件或宿主角色';
  else if(type==='unverified-claim')reason='方案标题含有未经实测的保证性表述';
  else if(type==='length')reason='方案步骤或说明超出了单卡长度限制';
  else if(type==='unknown-field')reason='方案包含了契约之外的未知字段';
  return`${head}（${reason}），${tail}`;
}
const planIssueTypes=new Set(['json','type','required','length','unknown-field','value','duplicate','unknown-candidate','cardinality','unknown-capability','unknown-owner','gap-owner','coverage','unused-candidate','unverified-claim','selection']);
const planIssuePath=/^plan(?:\.(?:kind|title|rationale|pluginIds|steps|limits|gaps))?$|^plan\.pluginIds\[[0-3]\]$|^plan\.steps\[[0-9]\](?:\.(?:capability|owner|sourceCapability|action|input|output))?$|^plan\.gaps\[[0-5]\](?:\.(?:capability|reason))?$|^plan\.limits\[[0-7]\]$/;
/** Only fixed schema coordinates may leave the parser; never values or unknown property names. */
export function safePlanValidationIssue(value){
  try{
    if(!record(value)||value.stage!=='recommend.parse'||typeof value.path!=='string'||value.path.length>80||!planIssuePath.test(value.path)||!planIssueTypes.has(value.type))return undefined;
    return{stage:'recommend.parse',path:value.path,type:value.type};
  }catch{return undefined;}
}
function planFail(path,type){const error=new FinderError('MODEL_INVALID_OUTPUT');error.details={stage:'recommend.parse',path,type};throw error;}
function planObject(raw,path){try{return jsonObject(raw,'MODEL_INVALID_OUTPUT');}catch(error){if(error?.code==='MODEL_INVALID_OUTPUT')planFail(path,typeof raw==='string'?'json':'type');throw error;}}
function planExact(value,keys,path){if(Object.keys(value).some(key=>!keys.includes(key)))planFail(path,'unknown-field');}
function planText(value,max,path){
  try{return text(value,max,'MODEL_INVALID_OUTPUT');}
  catch(error){if(error?.code==='MODEL_INVALID_OUTPUT')planFail(path,value===undefined?'required':typeof value!=='string'?'type':value.length>max?'length':!value.trim()?'required':'value');throw error;}
}
function planList(value,max,each,path){
  if(!Array.isArray(value))planFail(path,value===undefined?'required':'type');
  if(value.length>max)planFail(path,'length');
  return value.map((item,index)=>planText(item,each,path+'['+index+']'));
}
export function parsePlan(raw,candidates,intent){
  const v=planObject(raw,'plan');planExact(v,['kind','title','rationale','pluginIds','steps','limits','gaps'],'plan');
  if(!['native','single','combo','gap','hybrid'].includes(v.kind))planFail('plan.kind',v.kind===undefined?'required':typeof v.kind!=='string'?'type':'value');
  const ids=planList(v.pluginIds,4,200,'plan.pluginIds'),known=new Set(candidates.map(p=>p.id));
  if(new Set(ids).size!==ids.length){const seen=new Set();let duplicate=0;ids.some((id,index)=>{if(seen.has(id)){duplicate=index;return true;}seen.add(id);return false;});planFail('plan.pluginIds['+duplicate+']','duplicate');}
  ids.forEach((id,index)=>{if(!known.has(id))planFail('plan.pluginIds['+index+']','unknown-candidate');});
  if((['native','gap'].includes(v.kind)&&ids.length)||(v.kind==='single'&&ids.length!==1)||(v.kind==='combo'&&ids.length<2)||(v.kind==='hybrid'&&!ids.length))planFail('plan.pluginIds','cardinality');
  if(v.gaps!==undefined&&!Array.isArray(v.gaps))planFail('plan.gaps','type');
  if(v.gaps!==undefined&&v.gaps.length>6)planFail('plan.gaps','length');
  const gaps=(v.gaps??[]).map((value,index)=>{const path='plan.gaps['+index+']';if(!record(value))planFail(path,'type');planExact(value,['capability','reason'],path);return{capability:planText(value.capability,150,path+'.capability'),reason:planText(value.reason,1000,path+'.reason')};});
  const missing=new Set(gaps.map(gap=>gap.capability));
  if(missing.size!==gaps.length){const seen=new Set();let duplicate=0;gaps.some((gap,index)=>{if(seen.has(gap.capability)){duplicate=index;return true;}seen.add(gap.capability);return false;});planFail('plan.gaps['+duplicate+'].capability','duplicate');}
  gaps.forEach((gap,index)=>{if(!intent.capabilities.includes(gap.capability))planFail('plan.gaps['+index+'].capability','unknown-capability');});
  if(v.kind==='hybrid'?!gaps.length:gaps.length)planFail('plan.gaps','cardinality');
  if(!Array.isArray(v.steps))planFail('plan.steps',v.steps===undefined?'required':'type');
  if(v.steps.length>10)planFail('plan.steps','length');
  const createdCapabilities=new Set(v.kind==='hybrid'?v.steps.map(item=>{try{return typeof item==='string'?jsonObject(item):item;}catch{return null;}}).filter(item=>record(item)&&item.owner==='create'&&typeof item.capability==='string').map(item=>item.capability.trim()):[]);
  const steps=v.steps.map((raw,index)=>{
    const path='plan.steps['+index+']',s=planObject(raw,path);planExact(s,['capability','owner','sourceCapability','action','input','output'],path);
    if(!['dsh','human',...(['gap','hybrid'].includes(v.kind)?['create']:[]),...ids].includes(s.owner))planFail(path+'.owner',s.owner===undefined?'required':typeof s.owner!=='string'?'type':'unknown-owner');
    if(!intent.capabilities.includes(s.capability))planFail(path+'.capability',s.capability===undefined?'required':typeof s.capability!=='string'?'type':'unknown-capability');
    if(v.kind==='hybrid'&&((s.owner==='create'&&!missing.has(s.capability))||(s.owner!=='create'&&missing.has(s.capability)&&!createdCapabilities.has(s.capability.trim()))))planFail(path+'.owner','gap-owner');
    if(ids.includes(s.owner)&&!candidates.find(p=>p.id===s.owner)?.capabilities?.includes(s.sourceCapability))planFail(path+'.sourceCapability','unknown-capability');
    if(!ids.includes(s.owner)&&s.sourceCapability!=null)planFail(path+'.sourceCapability','value');
    return{capability:planText(s.capability,150,path+'.capability'),owner:s.owner,sourceCapability:s.sourceCapability??null,action:planText(s.action,600,path+'.action'),input:planText(s.input,400,path+'.input'),output:planText(s.output,400,path+'.output')};
  });
  if(v.kind!=='gap'&&intent.capabilities.some(cap=>!steps.some(step=>step.capability===cap)))planFail('plan.steps','coverage');
  ids.forEach((id,index)=>{if(!steps.some(step=>step.owner===id))planFail('plan.pluginIds['+index+']','unused-candidate');});
  const title=planText(v.title,160,'plan.title'),rationale=planText(v.rationale,1600,'plan.rationale');
  if(/已(?:验证|实测)|已安装(?:成功|可用)|实测通过|保证(?:完成|可用)|完全免费|verified (?:working|installed)|tested successfully/i.test(title))planFail('plan.title','unverified-claim');
  return{kind:v.kind,title,rationale,pluginIds:ids,...(v.kind==='hybrid'?{gaps}:{}),steps,limits:planList(v.limits,8,500,'plan.limits')};
}

/** Stored plans also retain bounded source/eligibility notices appended after model validation. */
export function parseStoredPlan(raw,candidates,intent){
  const code='INVALID_BACKUP';
  if(!record(raw)||!Array.isArray(raw.limits))fail(code);
  const limits=list(raw.limits,100,4000,code);
  let parsed;
  try{parsed=parsePlan({kind:raw.kind,title:raw.title,rationale:raw.rationale,pluginIds:raw.pluginIds,...(raw.gaps!==undefined?{gaps:raw.gaps}:{}),steps:raw.steps,limits:raw.limits.slice(0,8)},candidates,intent);}
  catch{fail(code);}
  return{...parsed,limits};
}
