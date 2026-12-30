import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {creatorOwnership,hostPresetReader,createCreatorAssist,registerCreatorAssist,CREATOR_TOOLS} from '../src/creator-assist.js';
import {supportsCreatorHost} from '../src/creator-handoff.js';
import {planSdk,assertSdkNodeVersion} from '../scripts/ci-sdk.mjs';
const alpha='0.4.1-alpha.1', rc1='0.4.0-rc.1', rc2='0.4.0-rc.2';
const targets=[rc1,rc2,alpha];

test('both pinned 0.4 RCs enable creation and resolve their exact file SDK',async()=>{
  for(const sdk of [rc1,rc2]) {
    assert.equal(supportsCreatorHost(sdk),true);
    const {dependencies}=await planSdk(['--sdk',sdk,'--plan']);
    assert.equal(dependencies['@deepseek-ai/dsh-util-file-operations'],sdk);
    assert.equal(dependencies['@deepseek-ai/cordis'],'4.3.0');
    assert.throws(()=>assertSdkNodeVersion(sdk,'24.22.2'));
    assert.equal(assertSdkNodeVersion(sdk,'24.22.3'),'24.22.3');
  }
  await assert.rejects(planSdk(['--sdk',alpha,'--plan']), /absent from the tested matrix/);
  for(const sdk of ['0.4.0','0.4.0-rc.3','0.4.1','0.4.1-alpha.2','0.5.0'])assert.equal(supportsCreatorHost(sdk),false);
});

function scoped(ctx,hostVersion,readTasks) {
  const scope=creatorOwnership(ctx,hostVersion,readTasks);
  const presetOf=hostPresetReader(ctx,{hostVersion,ownsSession:scope.owns});
  const assist=createCreatorAssist({presetOf,store:{readEnabled:()=>true,listNotes:()=>[],listSteps:()=>[]}});
  return {scope,assist};
}
test('default PTC never grants creator tools without one live local Finder creation in the same workspace',()=>{
  const session={id:'s',preset:'ptc'},agent={id:'s',session};
  const workspaces=[{id:'w',sessionIds:['s']}];
  const ctx={get:()=>({presetForSession:s=>s.preset}),workspaceRegistry:{list:()=>workspaces}};
  const row={sessionId:'s',taskId:'t',workspaceId:'w',provenance:'local',status:'submitted',kind:'create'};
  let tasks=[{id:'t',executions:[row]}];
  const {scope,assist}=scoped(ctx,alpha,()=>tasks);
  assert.equal(assist.isCreator(agent),true);
  assert.equal(scoped(ctx,rc2,()=>tasks).assist.isCreator(agent),false);
  for(const preset of ['standard',null]) assert.equal(assist.isCreator({id:'s',session:{...session,preset}}),false);
  assert.equal(assist.isCreator({...agent,id:'other'}),false);
  workspaces.push({id:'other',sessionIds:['s']});assert.equal(assist.isCreator(agent),false);workspaces.pop();
  for(const override of [{kind:'use'},{taskId:'missing'},{provenance:'imported'},{workspaceId:'other'},{status:'failed'},{status:'cancelled'},{status:'claimed'}]){
    tasks=[{id:'t',executions:[{...row,...override}]}];scope.invalidate();
    assert.equal(assist.sectionText({agent}),'');
  }
  tasks=[{id:'t',creatorAttempts:[{...row,purpose:'creator',status:'applied'}]}];scope.invalidate();
  assert.equal(assist.isCreator(agent),true);
  tasks=[];scope.invalidate();assert.equal(assist.isCreator(agent),false);
});

const version=process.env.DSH_TEST_SDK_VERSION;
if(targets.includes(version)) {
  const {fileOperation,fileOperations}=await import('@deepseek-ai/dsh-util-file-operations');
  for(const scenario of ['normal','race','relocated','ambiguous'])test(version+' real Host file operations via registered tool on v3 workspace / '+scenario,async t=>{
    const cwd=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'finder-v3-')));
    t.after(()=>fs.rm(cwd,{recursive:true,force:true}));
    await fs.writeFile(path.join(cwd,'package.json'),JSON.stringify({name:'sample',dsh:{client:{}}}));
    const writes=[],env={id:'env',updatedAt:'initial',resources:[{kind:'dir',path:cwd}]};
    if(scenario==='ambiguous')env.resources.push({kind:'dir',path:cwd});
    const files=fileOperations(async(request,signal)=>fileOperation(request,{fs,path,platform:process.platform,cwd,signal}),
      {keyOf:value=>value,pathOf:target=>target.targetKey,cwd,basisMaxBytes:10000});
    const facade={
      async resolve(...args){const value=await files.resolve(...args);if(scenario==='relocated')env.updatedAt='moved';return value;},
      processPath:target=>files.processPath(target),
      async writeText(target,body,guard,...args){
        const file=files.processPath(target);writes.push({file,guard});
        if(scenario==='race'&&writes.length===1){await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,'mine');}
        try{return await files.writeText(target,body,guard,...args);}catch(error){writes.at(-1).error=error.code;throw error;}
      },
    };
    const defs=new Map(),ctx={
      get:key=>key==='fs'?facade:key==='agentPresets'?{presetForSession:()=>version===alpha?'ptc':'cordis'}:null,
      tools:{resolve(){},register:def=>{defs.set(def.name,def);return()=>defs.delete(def.name);}},
      systemPrompt:{section:()=>()=>{}},workingDirectory:{get:()=>cwd},
      workspaceRegistry:{list:()=>[{id:'w',sessionIds:['s'],defaultEnvironmentId:'env'}],environments:{get:()=>env,mainDirectory:()=>cwd}},
      sandboxPolicy:{resolve:()=>({mode:'workspace-write',workspaceRoot:cwd})},
    };
    const {assist}=scoped(ctx,version,()=>[{id:'t',executions:[{sessionId:'s',taskId:'t',workspaceId:'w',provenance:'local',status:'submitted',kind:'create'}]}]);
    t.after(registerCreatorAssist(ctx,assist,{defineTool:d=>d,hostVersion:version}));
    const exec={agent:{id:'s',session:{id:'s'}},signal:AbortSignal.timeout(10000)};
    const prepare=async()=>JSON.parse(await defs.get(CREATOR_TOOLS.ui).execute({
      action:'prepare',pluginDirectory:'.',slot:'main',prefix:'example',hostVersion:version===alpha?rc2:alpha},exec));
    const value=await prepare();
    if(scenario==='relocated'||scenario==='ambiguous'){assert.notEqual(value.status,'prepared');assert.equal(writes.length,0);return;}
    if(scenario==='race'){
      assert.notEqual(value.status,'prepared');assert.equal(writes.length,1);assert.equal(writes[0].error,'FS_NOT_OBSERVED');
      assert.equal(await fs.readFile(writes[0].file,'utf8'),'mine');return;
    }
    assert.equal(value.created,9);assert.equal(writes.length,9);
    for(const write of writes){
      const expected={kind:'createIfAbsent'};
      assert.deepEqual(write.guard,version===alpha?{createMode:0o600,expected}:expected);
      if(version===alpha)assert.equal((await fs.stat(write.file)).mode&0o777,0o600);
    }
    assert.equal((await prepare()).created,0);
    await fs.writeFile(writes[0].file,'mine');
    assert.notEqual((await prepare()).status,'prepared');assert.equal(writes.length,9);
    assert.equal(await fs.readFile(writes[0].file,'utf8'),'mine');
  });
}
