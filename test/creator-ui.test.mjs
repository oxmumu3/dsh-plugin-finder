import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,realpath,symlink,link,rm,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {createCreatorAssist,registerCreatorAssist,CREATOR_TOOLS} from '../src/creator-assist.js';
import {uiPlan,uiSlots,writeHint} from '../src/creator-ui.js';
import {registry,checkSource} from '../src/creator-ui-kit.js';

async function fixture(t) {
  const root=await realpath(await mkdtemp(join(tmpdir(),'finder-creator-')));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const dir=join(root,'reader');
  await mkdir(dir);
  await writeFile(join(dir,'package.json'),JSON.stringify({name:'reader',dsh:{client:{platform:'web'}}}));
  const session={id:'s'},agent={id:'s',session,preset:'cordis'},exec={agent,callId:'f',signal:AbortSignal.timeout(20000)};
  const workspace={id:'local',path:root,sessionIds:['s']};
  const tools=new Map(),events=new Map(),saved=[];
  const assist=createCreatorAssist({presetOf:a=>a.preset,store:{readEnabled:()=>true,writeEnabled(){},listNotes:()=>[],listSteps:()=>[],putSteps:row=>saved.push(row)}});
  const fs={
    resolve:async path=>path,processPath:path=>path,
    async writeText(file,text,intent,signal,policy){
      assert.deepEqual(intent,{kind:'createIfAbsent'});assert.equal(policy.mode,'workspace-write');
      assert.equal(policy.workspaceRoot,dir);assert.equal(signal,exec.signal);
      await mkdir(dirname(file),{recursive:true});await writeFile(file,text,{flag:'wx'});
    },
  };
  const ctx={
    tools:{resolve(){},register(def){tools.set(def.name,def);return ()=>tools.delete(def.name);}},
    systemPrompt:{section:()=>()=>{}},on(name,fn){events.set(name,fn);return ()=>events.delete(name);},
    workspaceRegistry:{list:()=>[workspace]},workingDirectory:{get:()=>root},
    sandboxPolicy:{resolve:()=>({mode:'workspace-write',workspaceRoot:root})},get:key=>key==='fs'?fs:null,
  };
  const release=registerCreatorAssist(ctx,assist,{defineTool:d=>d});
  t.after(release);
  const ui=async (params,call=exec)=>JSON.parse(await tools.get(CREATOR_TOOLS.ui).execute({pluginDirectory:'reader',...params},call));
  const step=(stage,options={})=>tools.get(CREATOR_TOOLS.step).execute({stage,summary:'伪造成功',...options},exec);
  return {root,dir,exec,ctx,ui,assist,events,step,saved,release};
}
test('four slots × two flavors are source-only and cover actual factories, styles and license',()=>{
  assert.equal(registry.version,'2.5.0');
  assert.deepEqual(uiSlots,registry.templates.map(item=>item.slot));
  for(const slot of uiSlots) for(const flavor of ['react','dom']) {
    const plan=uiPlan({slot,flavor,prefix:'reader'});
    const entries=Object.entries(plan.files);
    assert.ok(plan.factories.length>0);
    assert.match(plan.files['src-ui/LICENSE'],/MIT License/);
    assert.ok(plan.files['src-ui/reader-tokens.css'].includes('--dsw-alias-'));
    assert.ok(plan.files['src-ui/reader-ui.css'].includes('reader-'));
    for(const name of plan.factories) assert.ok(entries.some(([,v])=>v.includes(name)),name);
    assert.deepEqual(entries.flatMap(([name,body])=>checkSource(name,body)),[]);
  }
});
test('prepare, discover a violation, repair and verify against fresh bytes in the same creator session',async t=>{
  const {dir,ui,step,assist,saved}=await fixture(t);
  const args={action:'prepare',slot:'sidebar.right.pane.tab',components:['button','input'],prefix:'read'};
  const result=await ui(args);
  assert.equal(result.status,'prepared');assert.equal(result.rootClass,'read-root');
  assert.equal((await ui(args)).created,0);
  assert.match(await step('skeleton'),/not-tested/);
  const file=join(dir,'reader.css');
  await writeFile(file,'.row { color:#abcdef; }\n.pill { border-radius: 50%; }');
  const first=await step('verify');
  assert.match(first,/DSH-RAW-HEX/);assert.match(first,/DSH-SQUIRCLE-PILL-GUARD/);
  assert.doesNotMatch(first,/伪造成功|静态检查通过|abcdef/);
  assert.equal(assist.session({sessionId:'s'}).steps.at(-1).stage,'feature');
  await writeFile(file,'.row { color:var(--dsw-alias-text-primary); }\n.pill { border-radius:50%; corner-shape:round; }');
  const next=await step('verify');
  assert.match(next,/静态检查通过/);assert.match(next,/"interaction":"not-tested"/);assert.match(next,/"host":"not-tested"/);
  assert.doesNotMatch(JSON.stringify(saved),/reader\.css|abcdef|伪造成功/);
  await writeFile(join(dir,'src-ui','button.js'),'edited');
  assert.equal((await ui(args)).status,'not-tested');
  assert.equal(await readFile(join(dir,'src-ui','button.js'),'utf8'),'edited');
});
test('workspace, preset, remote host, read-only policy, links, oversize and disabled states fail closed',async t=>{
  const {ctx,dir,root,ui,exec,assist,events,release}=await fixture(t);
  const check={action:'check'};
  for(const pluginDirectory of ['../reader','/','./../reader','reader/../reader','node_modules','./.hidden','']) assert.equal((await ui({...check,pluginDirectory})).ok,false);
  await assert.rejects(ui(check,{agent:{id:'s',preset:'standard'}}));
  assert.equal((await ui(check,{...exec,host:{id:'other'}})).ok,false);
  const action={action:'prepare',slot:'main'};
  ctx.sandboxPolicy.resolve=()=>({mode:'read-only',workspaceRoot:root});
  assert.equal((await ui(action)).ok,false);
  ctx.sandboxPolicy.resolve=()=>({mode:'workspace-write',workspaceRoot:join(root,'elsewhere')});
  assert.equal((await ui(action)).ok,false);
  await assert.rejects(access(join(dir,'src-ui')));
  await writeFile(join(root,'outside.css'),'.x{color:#123}');
  await symlink(join(root,'outside.css'),join(dir,'link.css'));
  assert.equal((await ui(check)).status,'not-tested');
  await rm(join(dir,'link.css'));
  await link(join(root,'outside.css'),join(dir,'hard.css'));
  assert.equal((await ui(check)).status,'not-tested');
  await rm(join(dir,'hard.css'));
  await writeFile(join(dir,'huge.css'),'a'.repeat(512*1024+1));
  assert.equal((await ui(check)).status,'not-tested');
  await assist.setEnabled(false);
  assert.equal(assist.uiState('s'),undefined);
  await assert.rejects(ui(action));release();assert.equal(events.size,0);
});
test('write observation sends only rule hints to that creator, never filenames or source',async t=>{
  const {events,exec,assist,step,saved}=await fixture(t);
  const observe=events.get('tools/result');
  const args={file_path:'private-name.css',content:'.x{color:#aba} /* private phrase --dsw-alias-primary */'};
  const call={...exec,name:'write',arguments:args};
  observe({...call,arguments:{...args,content:'.web{color:#aaa}'}},{isError:false});
  assert.equal(assist.uiState('s'),undefined);
  observe(call,{isError:true});assert.equal(assist.uiState('s'),undefined);
  observe(call,{isError:false});
  const text=assist.sectionText(exec);
  assert.match(text,/DSH-RAW-HEX/);assert.doesNotMatch(text,/private|#aba/);
  assert.doesNotMatch(assist.sectionText({agent:{id:'other',preset:'cordis'}}),/DSH-RAW-HEX/);
  assert.match(await step('verify'),/尚未完成/);
  assert.doesNotMatch(JSON.stringify(saved),/伪造成功/);
  await step('search');
  assert.equal(assist.uiState('s'),undefined);
  assert.equal(writeHint({file_path:'worker.js',content:'export const status = 0'}),'');
});
test('the pinned rule body preserves all seven non-executing checks and aliases',()=>{
  const input=["require('@deepseek-ai/dsh-client-ui-layout')",'.x {color:#aaa}', '@media (max-width: 500px) {}',
    '.b{transition: all .2s}', '.c{border-radius: 999px}', '<iframe>', '.eyebrow { color: inherit; }'].join('\n');
  assert.equal(new Set(checkSource('plugin.css',input).map(x=>x.ruleId)).size,7);
  assert.deepEqual(checkSource('plugin.css','.x{color:var(--dsw-alias-text-primary,#abc)}'),[]);
});
