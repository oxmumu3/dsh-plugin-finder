import {FinderError} from './contracts.js';
import {beginProgress,endProgress,progressSnapshot} from './progress.js';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=(data,status=200)=>Response.json(data,{status,headers});
export function registerFinderRoutes(ctx,service){
  let closed=false;const disposers=[];
  const connection=ctx.get('connection');
  // The desktop's buffered fetch bridge does not always forward a renderer
  // abort. Cancel outside the mutation queue, scoped to this route instance.
  const running=new Map(),recent=new Map();
  const validTurn=id=>typeof id==='string'&&/^[0-9a-f]{32}$/.test(id);
  const remember=(id,stopped)=>{
    recent.set(id,{stopped,until:Date.now()+60000});
    if(recent.size>128)recent.delete(recent.keys().next().value);
  };
  const cancelTurn=({turnId})=>{
    if(!validTurn(turnId))throw new FinderError('INVALID_INPUT');
    const owner=running.get(turnId);
    if(owner){
      owner.abort();
      // A pointer write already in progress cannot be undone. Drain it before read-back.
      if(owner.openDone)return owner.openDone.promise;
      return{stopped:true};
    }
    const prior=recent.get(turnId);
    if(prior&&prior.until>Date.now())return{stopped:prior.stopped};
    // Stop can arrive first. Never let a delayed request start in that case.
    remember(turnId,true);
    return{stopped:false};
  };
  for(const [endpoint,method,action] of [['cancel-turn','POST',cancelTurn],['search-progress','GET',()=>progressSnapshot()],['community-snapshot','GET',()=>service.communitySnapshot()],['community-browse','POST',body=>service.communityBrowse(body)],['creator-settings','GET',()=>service.creatorSettings()],['creator-configure','POST',body=>service.creatorConfigure(body)],['creator-note-delete','POST',body=>service.creatorNoteDelete(body)],['creator-session','POST',body=>service.creatorSession(body)],['expert-attach','POST',body=>service.expertAttach(body)],['expert-state','POST',body=>service.expertState(body)],['expert-verify','POST',body=>service.expertVerify(body)],['search-history','GET',()=>service.searchHistory()],['catalog-detail','POST',body=>service.catalogDetail(body)],['catalog-install','POST',body=>service.catalogInstall(body)],['catalog-status','POST',body=>service.catalogStatus(body)],['updates-status','GET',()=>service.updatesStatus()],['updates-check','POST',body=>service.updatesCheck(body)],['updates-apply','POST',body=>service.updatesApply(body)],['updates-cancel','POST',()=>service.updatesCancel()],['updates-rollback','POST',body=>service.updatesRollback(body)],['updates-brief','POST',body=>service.updatesBrief(body)],['updates-settings','POST',body=>service.updatesSettings(body)],['updates-ignore','POST',body=>service.updatesIgnore(body)],['updates-dismiss-notice','POST',()=>service.updatesDismissAutoNotice()],['opportunity-status','GET',()=>service.opportunityStatus()],['opportunity-grant','POST',body=>service.opportunityGrant(body)],['opportunity-discover','POST',body=>service.opportunityDiscover(body)],['opportunity-feedback','POST',body=>service.opportunityFeedback(body)],['opportunity-context','POST',body=>service.opportunityContext(body)],['opportunity-adopt','POST',body=>service.opportunityAdopt(body)],['bootstrap','GET',()=>service.bootstrap()],['telemetry-status','GET',()=>service.telemetryStatus()],['telemetry-consent','POST',body=>service.telemetryConsent(body)],['telemetry-delete','POST',()=>service.telemetryDelete()],['select-plan','POST',body=>service.selectPlan(body)],['analyze','POST',body=>service.analyze(body)],['recommend','POST',body=>service.recommend(body)],['feedback','POST',body=>service.feedback(body)],['reset','POST',body=>service.reset(body)],['history','POST',body=>service.history(body)],['open','POST',body=>service.open(body)],['refine','POST',body=>service.refine(body)],['creation-start','POST',body=>service.creationStart(body)],['creation-refine','POST',body=>service.creationRefine(body)],['creation-update','POST',body=>service.creationUpdate(body)],['creator-claim','POST',body=>service.creatorClaim(body)],['creator-record','POST',body=>service.creatorRecord(body)],['execution-claim','POST',body=>service.executionClaim(body)],['execution-prepare','POST',body=>service.executionPrepare(body)],['execution-submit-claim','POST',body=>service.executionSubmitClaim(body)],['execution-cancel-claim','POST',body=>service.executionCancelClaim(body)],['execution-record','POST',body=>service.executionRecord(body)],['handoff','POST',body=>service.handoff(body)],['import','POST',body=>service.importBackup(body)],['export','POST',body=>service.exportTask(body)]]){
    const off=connection.fetch.register({path:`/api/plugin_finder/${endpoint}`,methods:[method],requestBody:'buffered',async fetch(request){
      if(closed)return reply({error:{code:'CLOSED',message:'插件已关闭，请重新打开。'}},503);
      if(request.method!==method)return reply({error:{code:'METHOD_NOT_ALLOWED',message:'请求方法不支持。'}},405);
      if(new URL(request.url).search)return reply({error:{code:'INVALID_INPUT',message:'不支持查询参数。'}},400);
      let body={};
      if(method==='POST'){
        const bodyLimit=endpoint==='import'?8100000:['creation-update','creation-refine'].includes(endpoint)?262144:endpoint==='recommend'?98304:32768;
        if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return reply({error:{code:'CONTENT_TYPE',message:'请发送 JSON 请求。'}},415);
        if(Number(request.headers.get('content-length'))>bodyLimit)return reply({error:{code:'BODY_TOO_LARGE',message: endpoint==='import'?'备份文件过大，请分任务导入。':'请求过长，请缩短。'}},413);
        const bytes=await request.arrayBuffer();if(bytes.byteLength>bodyLimit)return reply({error:{code:'BODY_TOO_LARGE',message:endpoint==='import'?'备份文件过大，请分任务导入。':'请求过长，请缩短。'}},413);
        try{body=JSON.parse(new TextDecoder().decode(bytes));if(!body||typeof body!=='object'||Array.isArray(body))throw Error();}catch{return reply({error:{code:'INVALID_INPUT',message:'请求不是有效 JSON 对象。'}},400);}
      }
      const progressPhase=endpoint==='analyze'?'理解目标与约束'
        :endpoint==='recommend'?'查找来源并整理方案'
        :endpoint==='creation-start'?'根据缺口整理补齐蓝图'
        :endpoint==='creation-refine'?'按你的意见调整补齐蓝图'
        :endpoint==='creation-update'&&Boolean(body?.confirm||body?.regenerate)?'核对插件供应与工作区前提'
        :endpoint==='execution-prepare'?'准备现成插件与工作区环境'
        :'';
      const tracked=Boolean(progressPhase);
      const cancellable=tracked||['refine','creation-update','execution-claim','open'].includes(endpoint);
      const turnId=cancellable?request.headers.get('X-Finder-Turn'):null;
      let owner,signal=request.signal;
      if(turnId!==null){
        if(!validTurn(turnId))return reply({error:{code:'INVALID_INPUT',message:'无效的请求标识。'}},400);
        if(running.has(turnId)||recent.get(turnId)?.until>Date.now())
          return reply({error:{code:'MODEL_ABORTED',message:'这次请求已停止或结束。'}},409);
        owner=new AbortController();
        if(endpoint==='open')owner.openDone=Promise.withResolvers();
        running.set(turnId,owner);
        signal=AbortSignal.any([request.signal,owner.signal]);
      }
      const progressId=tracked?beginProgress(progressPhase):0;
      let outcome='done';
      try{return reply(await action({...body,signal}));}catch(error){outcome=signal?.aborted?'stopped':'failed';const safe=error instanceof FinderError?error:new FinderError('MODEL_REQUEST_FAILED');return reply({error:{code:safe.code,message:safe.message,...(safe.details?{details:safe.details}:{})}},safe.status);}finally{
        if(owner){
          const stopped=owner.openDone?outcome==='stopped':signal.aborted;
          running.delete(turnId);remember(turnId,stopped);owner.openDone?.resolve({stopped});
        }
        if(tracked)endProgress(progressId,outcome);
      }
    }});disposers.push(off);
  }
  const stop=()=>{if(closed)return;closed=true;for(const owner of running.values())owner.abort();running.clear();recent.clear();for(const off of disposers)off();};
  ctx.effect(()=>stop);return stop;
}
