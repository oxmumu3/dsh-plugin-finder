import {z} from 'zod';
import {defineDomain,domainTable} from '@deepseek-ai/dsh-storage-domain';
import {getDshRuntimeVersion} from '@deepseek-ai/dsh-app-boot';
import {createDiscovery} from './src/discovery.js';
import {createHostModel} from './src/model.js';
import {createFinderService} from './src/service.js';
import {createFeedbackStore} from './src/feedback.js';
import {registerFinderRoutes} from './src/routes.js';
import {withOwnedDomains} from './src/lifecycle.js';
import {createTelemetry} from './src/telemetry.js';
import {withTelemetryApi} from './src/telemetry-api.js';
import {COLLECTOR_URL,CLIENT_VERSION} from './src/telemetry-config.js';
import {createRuntimeContextReader,createInstalledPluginsReader} from './src/runtime-context.js';
import {createPluginInstaller,createPluginInventoryReader} from './src/plugin-installation.js';
import {createCatalogDetailResolver,catalogArchiveRoot,catalogEntryRevision} from './src/catalog-detail.js';
import {createCatalogInventoryReader} from './src/catalog-inventory.js';
import {createCatalogInstallService} from './src/catalog-install-service.js';
import {withOpportunityApi} from './src/opportunity-api.js';
import {createOpportunityContextReader} from './src/opportunity-context.js';
import {defineTool} from '@deepseek-ai/dsh-tools';
import {approveEscalation} from '@deepseek-ai/dsh-sandbox';
import {createAgentFinderService} from './src/agent-finder-service.js';
import {registerAgentTools} from './src/agent-tools.js';
import {mergeRecent} from './src/search-history.js';
import {createGeneratedPluginInstaller,createGeneratedArtifactReviewer} from './src/agent-created-installation.js';
import {createAgentModelAdapter} from './src/agent-model.js';
import {safePlanValidationIssue,FinderError} from './src/contracts.js';
import {createExpertSessions,registerExpertSession,verifyExpertSession} from './src/expert-session.js';
import {createCreatorAssist,registerCreatorAssist,hostPresetReader,creatorOwnership} from './src/creator-assist.js';
import {createCommunityRefresher} from './src/community-refresh.js';
import {browseCommunity,getActiveCommunityCatalog,getCommunityOverview} from './src/community-catalog.js';
import {summarizeTokenSavingsLedger} from './src/token-savings.js';
import {createPluginUpdateManager} from './src/plugin-updates.js';
export const name='plugin-finder';
export const inject=['connection','storageDomain','tools','systemPrompt','workspaceRegistry','workingDirectory','sandboxPolicy'];
const feedback=z.object({id:z.string().uuid(),createdAt:z.string().datetime(),outcome:z.enum(['complete','partial','blocked']),pluginIds:z.array(z.string().max(200)).max(4),note:z.string().max(1500),stage:z.string().max(80)}).strict();
const state=z.object({id:z.literal('entries'),rows:z.array(feedback).max(100)}).strict();
const workflow=z.object({id:z.literal('current'),serialized:z.string().max(180000)}).strict();
const domain=defineDomain({name:'plugin_finder',version:1,tables:{feedback:domainTable(state),workflow:domainTable(workflow)}});
const historyRow=z.object({id:z.string().min(1).max(200),serialized:z.string().max(8256000)}).strict();
const historyPointer=z.object({activeTaskId:z.string().min(1).max(200).nullable(),activeRevisionId:z.string().min(1).max(200).nullable()}).strict();
// A separate domain preserves the legacy version-1 medium and its unlinked feedback.
const historyDomain=defineDomain({name:'plugin_finder_history',version:1,global:{schema:historyPointer,initial:{activeTaskId:null,activeRevisionId:null}},tables:{tasks:domainTable(historyRow)}});
const telemetryGlobal=z.object({serialized:z.string().max(2000000)}).strict();
const telemetryDomain=defineDomain({name:'plugin_finder_telemetry',version:1,tables:{},global:{schema:telemetryGlobal,initial:{serialized:'null'}}});
const opportunityDomain=defineDomain({name:'plugin_finder_opportunities',version:1,tables:{},global:{schema:telemetryGlobal,initial:{serialized:'null'}}});
// Agent requests never share the human workbench's active pointer or telemetry consent.
const agentRequestRow=z.object({id:z.string().min(1).max(200),serialized:z.string().max(8000000)}).strict();
const agentRequestDomain=defineDomain({name:'plugin_finder_agent_requests',version:1,tables:{requests:domainTable(agentRequestRow)}});
const catalogInstallRow=z.object({id:z.string().min(1).max(200),serialized:z.string().max(256000)}).strict();
const catalogInstallDomain=defineDomain({name:'plugin_finder_catalog_installs',version:1,tables:{installations:domainTable(catalogInstallRow)}});
const searchSource=z.object({id:z.string().min(1).max(200),title:z.string().max(300),status:z.string().max(40),total:z.number().int().nonnegative(),used:z.number().int().nonnegative()}).strict();
const searchRecord=z.object({id:z.string().min(1).max(200),request:z.string().max(6000),searchedAt:z.string().datetime(),sources:z.array(searchSource).max(16),totals:z.object({read:z.number().int().nonnegative(),used:z.number().int().nonnegative(),failed:z.number().int().nonnegative()}).strict(),planKind:z.enum(['native','single','combo','gap','hybrid']),planTitle:z.string().max(500),recordVersion:z.literal(1)}).strict();
// 检索留痕单独成域：只保存压平后的摘要，不触碰任务历史或遥测指针。
const searchHistoryDomain=defineDomain({name:'plugin_finder_search',version:1,tables:{records:domainTable(searchRecord)}});
// 专家会话关联单独成域：只存「任务 ↔ 原生会话」和方案卡片，不改任务历史。
const expertRow=z.object({id:z.string().min(1).max(200),serialized:z.string().max(64000)}).strict();
const expertDomain=defineDomain({name:'plugin_finder_expert',version:1,tables:{sessions:domainTable(expertRow)}});
// 创造模式经验：开关、用户记下的经验和每个创造会话的阶段记录，独立成域。
const creatorRow=z.object({id:z.string().min(1).max(200),serialized:z.string().max(32000)}).strict();
const creatorGlobal=z.object({enabled:z.boolean()}).strict();
const creatorDomain=defineDomain({name:'plugin_finder_creator',version:1,global:{schema:creatorGlobal,initial:{enabled:true}},tables:{notes:domainTable(creatorRow),steps:domainTable(creatorRow)}});
const updatesDomain=defineDomain({name:'plugin_finder_updates',version:1,tables:{},global:{schema:telemetryGlobal,initial:{serialized:'null'}}});
export async function apply(ctx){
  return withOwnedDomains(ctx,[domain,historyDomain,telemetryDomain,opportunityDomain,agentRequestDomain,catalogInstallDomain,searchHistoryDomain,expertDomain,creatorDomain,updatesDomain],async([store,historyStoreHandle,telemetryHandle,opportunityHandle,agentHandle,catalogHandle,searchHistoryHandle,expertHandle,creatorHandle,updatesHandle])=>{
  const table=store.table('feedback');
  const feedbackStore=createFeedbackStore({read:()=>table.get('entries'),write:row=>table.put('entries',state.parse(row))});
  const lifetime=new AbortController();
  const archiveRoot=catalogArchiveRoot(ctx),archiveHome=archiveRoot?ctx.get('profileContext',false)?.home:undefined;
  const communityRefresher=createCommunityRefresher({cacheHome:archiveHome,signal:lifetime.signal});
  await communityRefresher.init().catch(()=>{});
  const discovery=createDiscovery({
    market:()=>ctx.get('pluginMarket',false),
    signal:lifetime.signal,
    onFullCatalog:(raw,fetchedAt)=>{void communityRefresher.ingestLiveCatalog(raw,fetchedAt).catch(()=>{});},
    readLocalCatalog:()=>{
      const st=communityRefresher.status();
      if(st.source==='refreshed'&&Number.isFinite(Date.parse(st.fetchedAt))&&Date.now()-Date.parse(st.fetchedAt)<24*60*60*1000){
        return getActiveCommunityCatalog();
      }
      return null;
    },
  });
  const workflowTable=store.table('workflow');
  const workflowStore={read:()=>workflowTable.get('current'),write:row=>workflowTable.put('current',workflow.parse(row)),clear:()=>workflowTable.delete('current')};
  const tasks=historyStoreHandle.table('tasks');
  const creatorScope=creatorOwnership(ctx,getDshRuntimeVersion(),()=>readSerializedRows(tasks));
  const historyStore={read:id=>tasks.get(id),write:async row=>{await tasks.put(row.id,historyRow.parse(row));creatorScope.invalidate();},list:()=>[...tasks.entries()].map(([,row])=>row),readPointer:()=>historyStoreHandle.global.get(),writePointer:value=>historyStoreHandle.global.set(historyPointer.parse(value))};
  const searchRecords=searchHistoryHandle.table('records');
  const searchHistoryStore={
    list:()=>[...searchRecords.entries()].map(([,row])=>row),
    async save(record){
      const rows=mergeRecent(searchHistoryStore.list(),record);
      const keep=new Set(rows.map(row=>row.id));
      for(const row of rows)searchRecords.put(row.id,searchRecord.parse(row));
      for(const [id] of [...searchRecords.entries()])if(!keep.has(id))searchRecords.delete(id);
    },
  };
  let core;
  const telemetryStore={read:async()=>JSON.parse((await telemetryHandle.global.get()).serialized),write:value=>telemetryHandle.global.set({serialized:JSON.stringify(value)})};
  const updatesStore={read:async()=>JSON.parse((await updatesHandle.global.get()).serialized),write:value=>updatesHandle.global.set({serialized:JSON.stringify(value)})};
  const telemetry=createTelemetry({store:telemetryStore,endpoint:COLLECTOR_URL,listPending:epoch=>core.pendingTelemetry(epoch),clientVersion:CLIENT_VERSION,hostVersion:getDshRuntimeVersion()});
  const model=createHostModel(ctx);
  const updateManager=createPluginUpdateManager({ctx,store:updatesStore,model,hostVersion:getDshRuntimeVersion(),nodeVersion:process.versions.node,platform:process.platform,signal:lifetime.signal});
  await updateManager.init().catch(()=>{});
  const onPlanValidationIssue=issue=>{const safe=safePlanValidationIssue(issue);if(safe)try{ctx.logger?.info?.('finder.plan_validation_issue '+JSON.stringify(safe));}catch{}};
  const runtimeContext=createRuntimeContextReader(ctx,{signal:lifetime.signal});
  const readInstalledPlugins=createInstalledPluginsReader(ctx,{signal:lifetime.signal});
  const readWorkspaceContext=createOpportunityContextReader(ctx,{signal:lifetime.signal});
  core=createFinderService({workspaceBinding:readWorkspaceContext.binding,readExpert:taskId=>experts.state({taskId}).expert,discovery,model,feedbackStore,workflowStore,historyStore,searchHistoryStore,telemetry,onPlanValidationIssue,hostVersion:getDshRuntimeVersion(),runtimeContext,readInstalledPlugins,preparePlugins:createPluginInstaller(ctx,{signal:lifetime.signal})});
  const opportunityStore={read:async()=>JSON.parse((await opportunityHandle.global.get()).serialized),write:value=>opportunityHandle.global.set({serialized:JSON.stringify(value)})};
  const installations=catalogHandle.table('installations');
  const catalogService=createCatalogInstallService({
    store:{read:id=>installations.get(id),write:row=>installations.put(row.id,catalogInstallRow.parse(row)),list:()=>[...installations.entries()].map(([,row])=>row)},
    resolveDetail:createCatalogDetailResolver({discovery,hostVersion:getDshRuntimeVersion(),nodeVersion:process.versions.node,platform:process.platform,archiveRoot,archiveHome,signal:lifetime.signal}),
    preparePlugins:createPluginInstaller(ctx,{signal:lifetime.signal,archiveRoot}),
    readInstalled:createPluginInventoryReader(ctx,{archiveRoot}),
    readEntryInstalled:createCatalogInventoryReader(ctx),entryRevision:catalogEntryRevision,
  });
  const expertRows=expertHandle.table('sessions');
  const experts=createExpertSessions({
    store:{list:()=>[...expertRows.entries()].map(([,row])=>row),write:row=>expertRows.put(row.id,expertRow.parse(row))},
    readTask:async taskId=>{const row=await tasks.get(taskId);if(!row)throw new FinderError('WORKFLOW_NOT_FOUND');return JSON.parse(row.serialized);},
  });
  const creatorNotes=creatorHandle.table('notes'),creatorSteps=creatorHandle.table('steps');
  let creatorEnabled=true;try{creatorEnabled=(await creatorHandle.global.get())?.enabled!==false;}catch{}
  const creator=createCreatorAssist({
    store:{readEnabled:()=>creatorEnabled,writeEnabled:value=>creatorHandle.global.set(creatorGlobal.parse({enabled:value})),
      listNotes:()=>[...creatorNotes.entries()].map(([,row])=>row),putNote:row=>creatorNotes.put(row.id,creatorRow.parse(row)),deleteNote:id=>creatorNotes.delete(id),
      listSteps:()=>[...creatorSteps.entries()].map(([,row])=>row),putSteps:row=>creatorSteps.put(row.id,creatorRow.parse(row))},
    presetOf:hostPresetReader(ctx,{hostVersion:getDshRuntimeVersion(),ownsSession:creatorScope.owns}),
  });
  const creatorApi={
    creatorSettings:()=>creator.settings(),
    creatorConfigure:body=>creator.setEnabled(body.enabled),
    creatorNoteDelete:body=>creator.deleteNote(body.id),
    creatorSession:body=>({...creator.session({sessionId:body.sessionId}),finderCreator:creatorScope.owns(body.sessionId)}),
  };
  const expertApi={
    expertAttach:async body=>{const result=await experts.attach(body);return{...result,verification:await verifyExpertSession(ctx,experts,result.expert.sessionId,{signal:body.signal})};},
    expertState:body=>experts.state(body),
    expertVerify:async body=>{const {expert}=experts.state(body);if(!expert)throw new FinderError('WORKFLOW_NOT_FOUND');return{expert,verification:await verifyExpertSession(ctx,experts,expert.sessionId,{signal:body.signal})};},
  };
  const requests=agentHandle.table('requests');
  const readSerializedRows=table=>{
    const out=[];
    try{
      for(const [,row] of table.entries()){
        if(typeof row?.serialized!=='string')continue;
        try{out.push(JSON.parse(row.serialized));}catch{}
      }
    }catch{}
    return out;
  };
  const computeTokenSavings=()=>{
    try{
      return summarizeTokenSavingsLedger({
        historyTasks:readSerializedRows(tasks),
        catalogInstalls:readSerializedRows(installations),
        creatorSessions:readSerializedRows(creatorSteps),
        agentRequests:readSerializedRows(requests),
      });
    }catch{
      return {totalTokens:0,reuseCount:0,createCount:0,totalItems:0,items:[]};
    }
  };
  const withTokenSavings=fn=>typeof fn==='function'?async(...args)=>{const value=await fn(...args);return value&&typeof value==='object'&&!Array.isArray(value)?{...value,tokenSavings:computeTokenSavings()}:value;}:undefined;
  const baseService={...creatorApi,...expertApi,...withOpportunityApi(withTelemetryApi(core,telemetry),{model,store:opportunityStore,historyStore,readWorkspaceContext}),
    catalogDetail:body=>catalogService.detail(body),catalogInstall:body=>catalogService.install(body),catalogStatus:body=>catalogService.status(body)};
  const savingsWrapped=Object.fromEntries(['history','open','reset','importBackup','feedback','handoff','creatorClaim','creatorRecord','executionClaim','executionPrepare','executionSubmitClaim','executionCancelClaim','executionRecord','catalogInstall','catalogStatus'].filter(key=>typeof baseService[key]==='function').map(key=>[key,withTokenSavings(baseService[key].bind(baseService))]));
  const withInventory=async(result,signal)=>({...await result,installedPlugins:await readInstalledPlugins(signal)});
  const service={...baseService,...savingsWrapped,
    updatesStatus:body=>withInventory(updateManager.status(body),body?.signal),
    updatesCheck:body=>withInventory(updateManager.scan({force:true,signal:body?.signal}),body?.signal),
    updatesApply:body=>withInventory(updateManager.applyUpdates(body),body?.signal),
    updatesCancel:()=>updateManager.cancelActive(),
    updatesRollback:body=>withInventory(updateManager.rollback(body),body?.signal),
    updatesBrief:body=>updateManager.summarizeBrief(body),
    updatesSettings:body=>updateManager.updateSettings(body),
    updatesIgnore:body=>updateManager.setIgnored(body),
    updatesDismissAutoNotice:()=>updateManager.dismissAutoNotice(),
    async bootstrap(body={}){
      const[state,communitySync,installedPlugins,updatesSummary]=await Promise.all([
        baseService.bootstrap(),
        communityRefresher.maybeRefresh().catch(()=>communityRefresher.status()),
        readInstalledPlugins(body?.signal),
        updateManager.summary({triggerBackground:true}).catch(()=>null),
      ]);
      return{...state,communitySync,communityOverview:getCommunityOverview(),installedPlugins,updatesSummary,tokenSavings:computeTokenSavings()};
    },
    async catalogInstall(body){
      const result=await savingsWrapped.catalogInstall(body);
      return{...result,installedPlugins:await readInstalledPlugins(body?.signal),updatesSummary:await updateManager.summary({triggerBackground:false,refreshLocal:true}).catch(()=>null)};
    },
    async catalogStatus(body){
      const result=await savingsWrapped.catalogStatus(body);
      return{...result,installedPlugins:await readInstalledPlugins(body?.signal),updatesSummary:await updateManager.summary({triggerBackground:false,refreshLocal:true}).catch(()=>null)};
    },
    async communityBrowse(body={}){
      if(!body||typeof body!=='object'||Array.isArray(body))throw new FinderError('INVALID_INPUT');
      await communityRefresher.init().catch(()=>{});
      const installedPlugins=body.filter==='installed'?await readInstalledPlugins(body.signal):null;
      if(body.filter==='installed'&&!installedPlugins)throw new FinderError('PLUGIN_INSTALL_UNAVAILABLE');
      return{
        ...browseCommunity({
          categoryId:typeof body.categoryId==='string'?body.categoryId:'',
          query:typeof body.query==='string'?body.query.slice(0,300):'',
          sort:body.sort==='stars'?'stars':'default',
          filter:body.filter==='npm'||body.filter==='installed'?body.filter:'all',
          installedPlugins,
          page:body.page,
          pageSize:body.pageSize,
        }),
        overview:getCommunityOverview(),
        ...(installedPlugins?{installedPlugins}:{}),
      };
    },
    communitySnapshot:()=>communityRefresher.snapshot()};
  const agentModel=createAgentModelAdapter(model);
  const agentService=createAgentFinderService({
    readInstalled:createPluginInventoryReader(ctx,{archiveRoot}),
    store:{read:id=>requests.get(id),write:row=>requests.put(row.id,agentRequestRow.parse(row))},
    createCore:({historyStore:requestHistory})=>createFinderService({
      historyStore:requestHistory,
      searchHistoryStore,
      model:agentModel,
      readInstalledPlugins,
      onPlanValidationIssue,
      discovery:{search:request=>discovery.search(request),searchSelected:request=>discovery.searchSelected(request)},
      hostVersion:getDshRuntimeVersion(),runtimeContext:createRuntimeContextReader(ctx,{signal:lifetime.signal}),
    }),
    searchOnly:(input,searchOptions)=>core.searchOnly(input,searchOptions),
    preparePlugins:createPluginInstaller(ctx,{signal:lifetime.signal}),
    prepareGeneratedPlugins:createGeneratedPluginInstaller(ctx,{signal:lifetime.signal}),
    reviewGeneratedArtifact:createGeneratedArtifactReviewer(ctx,{signal:lifetime.signal}),
  });
  const stopAgentTools=registerAgentTools(ctx,agentService,{defineTool,approveEscalation,signal:lifetime.signal,hostVersion:getDshRuntimeVersion()});
  const stopExpert=registerExpertSession(ctx,experts,{defineTool});
  const stopCreator=registerCreatorAssist(ctx,creator,{defineTool,hostVersion:getDshRuntimeVersion()});
  telemetry.committed();
  const stopRoutes=registerFinderRoutes(ctx,service);
  return async()=>{
    lifetime.abort();
    updateManager.close();
    communityRefresher.close();
    try{stopRoutes();}finally{
      try{await stopAgentTools();}finally{try{stopExpert();stopCreator();}finally{try{await catalogService.close();}finally{service.close();discovery.close();}}}
    }
  };
  });
}
