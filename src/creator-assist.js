// 创造模式经验包：装了「发现好插件」后，官方创造模式（cordis）会话自动按省 Token 的顺序干活。
//
// Host 只做三件事：
//   1. 给创造模式会话加一段简短、文字固定的经验提示（其他会话拿到空文本，段落自动消失）；
//   2. 给创造模式会话挂四个工具：读完整经验、准备和检查界面、记入插件经验、记录当前阶段（when 条件按每一步判断）；
//   3. 保存开关、用户经验和每个会话的阶段记录，供面板和输入框上方的进度条读取。
// 不改官方创造模式本身，不加审批、不拦截工具；用户可随时在面板或进度条上关闭。
import {creatorPresetForHost} from './creator-handoff.js';
import {runCreatorUi, uiSlots, writeHint} from './creator-ui.js';
import {FinderError} from './contracts.js';
import {supportsScopedTools, registerScopedTools} from './expert-session.js';

export const CREATOR_PRESET = 'cordis';
export const CREATOR_SECTION = 'finder:creator-assist';
export const CREATOR_MARKER = '【发现好插件 · 创造经验】';
export const CREATOR_TOOLS = Object.freeze({guide: 'finder_creator_guide', ui: 'finder_creator_ui', note: 'finder_creator_note', step: 'finder_creator_step'});
export const CREATOR_STAGES = Object.freeze(['search', 'design', 'skeleton', 'feature', 'verify', 'blocked']);
const STAGE_LABEL = {search: '查现成', design: '定设计', skeleton: '空架子', feature: '加功能', verify: '验证', blocked: '卡住了'};
const ID = /^[A-Za-z0-9_.:-]{1,200}$/u;
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/gu;
const MAX_NOTES = 100, MAX_NOTE = 500, MAX_STEPS = 20, MAX_SUMMARY = 300;

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const clean = (value, max) => typeof value === 'string' ? value.replace(CONTROL, '').trim().slice(0, max) : '';
const fail = code => { throw new FinderError(code); };

/** 创造模式固定前缀。界面提示按会话追加，不包含文件名或源码。 */
export function renderCreatorPrompt(noteCount = 0, {tools = true} = {}) {
  if (!tools) return [
    `${CREATOR_MARKER}这是创造模式会话，用户装了「发现好插件」并开启了创造经验。只在用户要做或改 DSH 插件、界面、工具时按下面的顺序做；普通问答、学习和其他任务照常处理，不受这段约束：`,
    '1. 先查现成：用户说出要做的功能后，先用 finder_search 查社区现成插件。有合适的先推荐给用户选；用户说要自己做，再继续。',
    '2. 先对齐设计：写代码前，用三五句大白话说清准备挂在哪个位置、分几个文件、数据存在哪，等用户确认。',
    '3. 先查再写：用 cordis_inspect 查清展位和接口，找一个最接近的现成插件照着改，不凭记忆猜接口名。',
    '有界面时优先按 dsh-ui 2.5.0 选原语，共享宿主 React 或纯 DOM，带两份 CSS。能用本地 CLI 时跑 dsh-ui check <插件目录>，静态、交互、宿主验收分开报告。未执行就写未验证。',
    '4. 先跑空架子：第一版只做能点开、不白屏的最小入口；之后每轮只加一个功能。',
    '5. 说清怎么看效果：只改了界面，告诉用户按 Cmd+R 刷新；加了工具、改了后台或重装同名插件，告诉用户彻底退出再打开 DSH。',
    '6. 卡住就止损：同一个问题连续改 3 轮还没好，停下来总结试过什么、卡在哪里，建议用户带着总结开新窗口继续。',
    '这些是建议做法，用户的明确要求优先。',
  ].join('\n');
  return [
    `${CREATOR_MARKER}这是创造模式会话，用户装了「发现好插件」并开启了创造经验。只在用户要做或改 DSH 插件、界面、工具时按下面的顺序做；普通问答、学习和其他任务照常处理，不受这段约束：`,
    '1. 先查现成：用户说出要做的功能后，先用 finder_search 查社区现成插件。有合适的先推荐给用户选；用户说要自己做，再继续。',
    '2. 先对齐设计：写代码前，用三五句大白话说清准备挂在哪个位置、分几个文件、数据存在哪，等用户确认。',
    `3. 开工前读经验：调用 ${CREATOR_TOOLS.guide} 读取避坑清单${noteCount > 0 ? `和用户以前记下的 ${noteCount} 条经验` : ''}。`,
    `4. 先跑空架子，再逐个加功能。仅带界面的插件默认用 dsh-ui 2.5.0。写好 package.json 后主动调 ${CREATOR_TOOLS.ui}，新界面 prepare 后接入返回的工厂和样式，已有界面先 check。纯后台跳过。`,
    `5. 每阶段调 ${CREATOR_TOOLS.step} 更新进度。界面任务带 pluginDirectory 自动复查，按行修复并复跑。静态、交互和宿主分开报告，没跑就说未验证。只改开发目录前端可 Cmd+R，换包或改后台需彻底退出重开。`,
    `6. 同一问题 3 轮未好，带总结开新窗口接着做。用户要求记录、纠正做法、遇到宿主或 CI 意外约束或多轮才解决时，用 ${CREATOR_TOOLS.note} 记下什么情况下该怎么做。用户的明确要求优先。`,
  ].join('\n');
}

/** 按需读取的完整经验：来自作者连做多个插件与人工核对的经验库条目（dsh-plugin-lessons），不随每次请求发送。 */
export const CREATOR_GUIDE = [
  '## 动手前',
  '- 先调 cordis_inspect 查清当前宿主的展位（slot）、服务签名和主题变量，不凭记忆猜接口名。',
  '- 找一个结构最接近的内置插件或本机已有插件照着改：目录结构、注册方式、样式变量都抄现成的。',
  '- 先给用户三五句话的设计（挂哪、几个文件、数据存哪），确认后再写。',
  '',
  '## 写的时候（含 0.2.2 / 0.2.3 双兼容硬坑）',
  '- 第一版只做能点开、不白屏的空架子，再一轮加一个功能。',
  '- 不要在独立面板（main）里自己画聊天输入框：main 没有 inputActions，也没有多轮记忆。对话优先挂到 conversation.view，或嵌入原生会话组件；新页面只负责展示和整理。',
  '- main 根容器用 flex: 1 1 0; height: 100%; min-height: 0 且自己承担滚动口（overflow-y: auto; container-type: inline-size）；不要用 position: absolute; inset: 0，否则会盖住左侧栏；窄分屏（~680px）用 @container 而非 @media。',
  '- 颜色只用宿主的 --dsw-alias-* 变量（深浅色双检），不引用宿主内部 UI 包，不用 iframe 嵌整页；弹窗优先用原生 <dialog closedby="any">；按钮内边距用两级选择器防被 reset 吞掉。',
  '- 0.2.3 双兼容红线：dsh.client.inject 不写 0.2.2 不存在的新服务包；嵌入会话视图时 sessions.retain 必带 facets: { conversation: true }；读待确认交互优先 uiSession.pendingInteractions 并平滑回退 sessionStatus；engines.dsh 与 @deepseek-ai/dsh-* peer 同步声明。',
  '- connection.fetch.register 要在 inject 里声明 connection，路径以 /api/ 开头，写明 requestBody: \'buffered\'，所有注册包进 ctx.effect() 便于停用清理；工具可选参数直接省略 required，不要写 required: false。',
  '',
  '## 仅当插件有界面时 · dsh-ui 2.5.0',
  '- 先用宿主当前 inspect 查槽位。main 独立滚动，sidebar.right.pane.tab 核对分派和 300–480px，actionCards 核对授权和回执，settings.section 核对保存后读回。其他槽位按公开契约适配，不假造入口。',
  '- 新界面用 finder_creator_ui prepare，选 slot 和工作区相对 pluginDirectory，可按需选 components 和 react/dom。已有自定义实现先 check，保留本地修改。禁止修改宿主、自动装依赖或打包第二份 React。',
  '- 读 src-ui/index.js 实际工厂。Host 模块在 window.__ModuleLoader__.load 内 require("react")，DOM 直接传参数。加载令牌和组件 CSS，挂前缀根类。跟随 body[data-ds-dark-theme]、字号、留白；胶囊加 corner-shape: round。',
  '- 交付前复跑 check 并实走主操作和失败恢复。静态无命中不能证明交互或宿主通过。仅用户信任、已审阅的本地样例可另跑 audit case.json --trust，从不自动执行。',
  '- 经验库 dsh-plugin-lessons/entries 下的 dsh-ui-source-copy-primitives.md、dsh-ui-check-evidence.md 分别解释接入和验收。',
  '',
  '## 看效果和排错',
  '- 仅在创造模式工作区直接改前端源码：按 Cmd+R（Windows 按 Ctrl+R）看效果；但打包版桌面端重装 .tgz / npm 包、改了后台 index.js 或加了工具时，Cmd+R 不是整页重载，必须彻底退出（Cmd+Q）再打开 DSH。',
  '- 新建或改过的 Agent 预设/模式需要新开会话才生效，旧会话不会热切。',
  '- 同一个错误连续改 3 轮没好：停下总结「试过什么、卡在哪」，开新窗口带着总结继续，别在越来越长的上下文里硬磨。',
].join('\n');

function stageInput(value) {
  if (!record(value) || Object.keys(value).some(key => !['stage', 'summary'].includes(key))) fail('INVALID_INPUT');
  if (!CREATOR_STAGES.includes(value.stage)) fail('INVALID_INPUT');
  const summary = clean(value.summary, MAX_SUMMARY);
  if (!summary) fail('INVALID_INPUT');
  return {stage: value.stage, summary};
}

/**
 * store: {
 *   readEnabled(): boolean|undefined, writeEnabled(boolean),
 *   listNotes(): rows, putNote(row), deleteNote(id),
 *   listSteps(): rows, putSteps(row)
 * }  row = { id, serialized }
 * presetOf(agent): 当前会话的 Agent preset id，读不到返回 null。
 */
export function createCreatorAssist({store, presetOf, now = () => new Date(), newId = () => `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`} = {}) {
  if (!store || typeof presetOf !== 'function') throw new TypeError('creator assist store required');
  let enabled = store.readEnabled() !== false;
  const notes = new Map(), steps = new Map();
  for (const row of store.listNotes() ?? []) {
    try { const value = JSON.parse(row.serialized); if (record(value) && typeof value.text === 'string' && ID.test(value.id)) notes.set(value.id, value); } catch { /* 跳过损坏记录 */ }
  }
  for (const row of store.listSteps() ?? []) {
    try { const value = JSON.parse(row.serialized); if (record(value) && ID.test(value.sessionId) && Array.isArray(value.steps)) steps.set(value.sessionId, value); } catch { /* 跳过损坏记录 */ }
  }
  // Bind only within a live session. Never persist file paths, source or diagnostics.
  const uiSessions=new Map();
  const rememberUi=(id,value)=>{
    uiSessions.delete(id);
    if(value && enabled) uiSessions.set(id,value);
    if(uiSessions.size>100) uiSessions.delete(uiSessions.keys().next().value);
  };
  let prompt = renderCreatorPrompt(notes.size);
  const plainPrompt = renderCreatorPrompt(0, {tools: false});
  const refreshPrompt = () => { prompt = renderCreatorPrompt(notes.size); };
  const isCreator = agent => {
    if (!enabled || typeof agent?.id !== 'string') return false;
    try { return presetOf(agent) === CREATOR_PRESET; } catch { return false; }
  };
  const noteList = () => [...notes.values()].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  const sessionView = sessionId => {
    const value = steps.get(sessionId);
    return {sessionId, steps: value ? value.steps.map(item => ({...item, label: STAGE_LABEL[item.stage]})) : []};
  };

  return Object.freeze({
    isEnabled: () => enabled,
    isCreator,
    rememberUi,
    uiState:id=>uiSessions.get(id),
    sectionText(context, {tools = true} = {}) {
      const agent = context?.agent ?? context?.scope;
      if (!isCreator(agent)) return '';
      const hint=uiSessions.get(agent.id)?.hint;
      return tools ? prompt + (hint ? '\n'+hint : '') : plainPrompt;
    },
    guideText() {
      const saved = noteList();
      return saved.length ? `${CREATOR_GUIDE}\n\n## 你以前记下的经验\n${saved.map(item => `- ${item.text}`).join('\n')}` : CREATOR_GUIDE;
    },
    async setEnabled(value) {
      if (typeof value !== 'boolean') fail('INVALID_INPUT');
      await store.writeEnabled(value);
      enabled = value;
      if (!enabled) uiSessions.clear();
      return {enabled};
    },
    async addNote(text) {
      const value = clean(text, MAX_NOTE);
      if (!value) fail('INVALID_INPUT');
      const duplicate = [...notes.values()].find(item => item.text === value);
      if (duplicate) return {note: duplicate, count: notes.size, duplicate: true};
      if (notes.size >= MAX_NOTES) fail('INVALID_INPUT');
      const note = {id: newId(), text: value, createdAt: now().toISOString()};
      await store.putNote({id: note.id, serialized: JSON.stringify(note)});
      notes.set(note.id, note);
      refreshPrompt();
      return {note, count: notes.size, duplicate: false};
    },
    async deleteNote(id) {
      if (typeof id !== 'string' || !ID.test(id)) fail('INVALID_INPUT');
      if (!notes.has(id)) return {deleted: false, count: notes.size};
      await store.deleteNote(id);
      notes.delete(id);
      refreshPrompt();
      return {deleted: true, count: notes.size};
    },
    async recordStep(sessionId, input) {
      if (typeof sessionId !== 'string' || !ID.test(sessionId)) fail('INVALID_INPUT');
      const step = {...stageInput(input), at: now().toISOString()};
      const previous = steps.get(sessionId)?.steps ?? [];
      const next = {sessionId, steps: [...previous, step].slice(-MAX_STEPS)};
      await store.putSteps({id: sessionId, serialized: JSON.stringify(next)});
      steps.set(sessionId, next);
      return {count: next.steps.length, label: STAGE_LABEL[step.stage]};
    },
    settings: () => ({enabled, notes: noteList()}),
    session(input = {}) {
      if (!record(input) || typeof input.sessionId !== 'string' || !ID.test(input.sessionId)) fail('INVALID_INPUT');
      return {enabled, ...sessionView(input.sessionId)};
    },
  });
}

/** 注册经验提示段与四个创造模式工具；全部只对开启状态下的创造模式会话生效。 */
export function registerCreatorAssist(ctx, assist, {defineTool, hostVersion} = {}) {
  if (typeof defineTool !== 'function' || typeof ctx?.tools?.register !== 'function' || typeof ctx?.systemPrompt?.section !== 'function') throw new TypeError('creator assist host unavailable');
  const disposers = [];
  const release = () => { for (const dispose of disposers.splice(0).reverse()) try { dispose(); } catch { /* 其余注册仍须释放 */ } };
  const when = ({agent} = {}) => assist.isCreator(agent);
  const guard = exec => { if (!assist.isCreator(exec?.agent)) throw new Error('这个工具只在开启了「发现好插件」创造经验的创造模式会话中可用，未执行。'); };
  const text = {schema: {type: 'string'}, render: (_args, value) => [{type: 'text', text: value}]};
  try {
    const scoped = supportsScopedTools(ctx);
    disposers.push(ctx.systemPrompt.section({name: CREATOR_SECTION, order: 5120, interpolate: false, text: context => assist.sectionText(context, {tools: scoped})}));
    // Without per-step conditions or scoped ToolRegistry inclusion, the tools would be visible to every session; keep only the prompt.
    if (!scoped) { ctx.effect?.(() => release); return release; }
    // Observe successful native file writes only. No tool interception or replacement.
    if (typeof ctx.on==='function') {
      const off=ctx.on('tools/result',(exec,result)=>{
        if (exec?.host || result?.isError!==false || exec?.name!=='write' || !assist.isCreator(exec.agent)) return;
        const previous=assist.uiState(exec.agent.id);
        if (!previous && !(typeof exec.arguments?.content==='string' && /__ModuleLoader__|--dsw-alias-|data-ds-dark-theme|@deepseek-ai\/dsh-/.test(exec.arguments.content))) return;
        const hint=writeHint(exec.arguments);
        if (hint) assist.rememberUi(exec.agent.id,{...previous,hint});
      });
      if (typeof off==='function') disposers.push(off);
    }
    const dirParam={type:'string',description:'插件目录相对当前工作区的路径，根目录写 .，须已有 DSH package.json。'};
    disposers.push(registerScopedTools(ctx, [
      defineTool({
        name:CREATOR_TOOLS.ui,
        description:'仅插件界面。prepare 在宿主工作区按槽位新建 dsh-ui 2.5.0 组件源码与样式，保留已有修改。check 只读复查源码，返回问题行和修复建议。不会执行插件或安装依赖。',
        parameters:{
          action:{type:'string',required:true,enum:['prepare','check']},
          pluginDirectory:{...dirParam,required:true},
          slot:{type:'string',enum:uiSlots,description:'prepare 必填，按宿主实际槽位选择。'},
          components:{type:'array',items:{type:'string'},description:'按需组件 ID，例如 button、input。省略则按槽位选。'},
          flavor:{type:'string',enum:['react','dom']},
          prefix:{type:'string',description:'可选，仅小写字母开头，含小写字母、数字、短横线，最多 21 字符。'},
        },
        output:text,
        async execute(args,exec) {
          guard(exec);
          const report=await runCreatorUi(ctx,exec,args,hostVersion);
          guard(exec);
          assist.rememberUi(exec.agent.id,{directory:args.pluginDirectory,hint:report.status==='prepared'?'dsh-ui 源码已备好，接入后调 finder_creator_step 复查。':report.ok?'':'界面检查未通过，请修复后复查。'});
          return JSON.stringify(report);
        },
        presentCall:args=>({card:'generic',title:args?.action==='prepare'?'准备界面组件':'检查界面源码',kind:args?.action==='prepare'?'other':'read'}),
      }),
      defineTool({
        name: CREATOR_TOOLS.guide,
        description: '读取「发现好插件」整理的创造模式完整避坑清单，以及用户以前记下的插件经验。开始写插件前调用一次即可。只读。',
        parameters: {},
        output: text,
        async execute(_args, exec) { guard(exec); return assist.guideText(); },
        presentCall: () => ({card: 'generic', title: '读取创造经验', kind: 'read'}),
      }),
      defineTool({
        name: CREATOR_TOOLS.note,
        description: '把一条插件开发经验存进「发现好插件」，之后所有创造模式会话都能读到。遇到这些情况就主动记，不用等用户提醒：同一问题改了 3 轮以上才解决、宿主或 CI 拒绝了本以为能用的东西、用户纠正了你的做法、发现了不明显的约束。一条只写「什么情况下该怎么做」，不写夸自己的话；不确定是否值得记时，记事实而不下结论。',
        parameters: {text: {type: 'string', required: true, description: '一条经验，一句到三句话，最多500字。写清楚在什么情况下、该怎么做。'}},
        output: text,
        async execute(args, exec) {
          guard(exec);
          const result = await assist.addNote(args.text);
          return result.duplicate ? `这条经验已经存过，现有 ${result.count} 条。` : `已记入插件经验，现有 ${result.count} 条；之后新开的创造模式会话都会读到。`;
        },
        presentCall: args => ({card: 'generic', title: '记入插件经验', kind: 'other', rawInput: args}),
      }),
      defineTool({
        name: CREATOR_TOOLS.step,
        description: '记录这次创造进行到哪一步，更新输入框上方的进度条。进入新阶段时调用：search=查现成插件，design=设计已确认，skeleton=空架子跑通，feature=新增了一个功能，verify=已安装并核对效果，blocked=同一问题卡住。',
        parameters: {
          pluginDirectory:dirParam,
          stage: {type: 'string', required: true, enum: [...CREATOR_STAGES], description: '当前阶段。'},
          summary: {type: 'string', required: true, description: '一句话说明这一步的结果或卡点，最多300字；开新窗口时会作为交接内容。'},
        },
        output: text,
        async execute(args, exec) {
          guard(exec);
          const {pluginDirectory,...step}=args;
          const id=exec.agent.id;
          stageInput(step);
          if(step.stage==='search') assist.rememberUi(id,null);
          const state=assist.uiState(id);
          const directory=pluginDirectory ?? state?.directory;
          if (['skeleton','feature','verify'].includes(step.stage) && (state || directory!==undefined)) {
            const report=await runCreatorUi(ctx,exec,{action:'check',pluginDirectory:directory},hostVersion);
            guard(exec);
            const summary=report.ok ? `界面静态检查通过（${report.filesScanned} 个文件），交互与宿主另验。`
              : report.status==='issues' ? `界面有 ${report.totalFindings} 处待修复，修改后复查。` : '界面尚未完成静态检查。';
            assist.rememberUi(id,{directory,hint:report.ok?'':summary+' 调 finder_creator_ui check 复查。'});
            await assist.recordStep(id,{stage:step.stage==='verify' && !report.ok?'feature':step.stage,
              summary:report.ok && step.stage!=='verify' ? summary+' '+step.summary : summary});
            return summary+'\n'+JSON.stringify(report);
          }
          const result = await assist.recordStep(exec.agent.id, step);
          return `已记录「${result.label}」。`;
        },
        presentCall: args => ({card: 'generic', title: `创造进度：${STAGE_LABEL[args?.stage] ?? '更新'}`, kind: 'other', rawInput: args}),
      }),
    ], agent => assist.isCreator(agent)));
  } catch (cause) { release(); throw cause; }
  ctx.effect?.(() => release);
  return release;
}

/** 从 Host 的 preset 注册表读取会话所属的 Agent preset；读不到时返回 null，不猜测。 */
export function hostPresetReader(ctx, {hostVersion, ownsSession} = {}) {
  return agent => {
    let presets;
    try { presets = ctx.get?.('agentPresets', false); } catch { presets = undefined; }
    if (typeof presets?.presetForSession !== 'function' || !agent?.session) return null;
    const preset = presets.presetForSession(agent.session) ?? null;
    // PTC is also the default chat preset. No shared preset alone grants creator tools.
    if (preset === 'ptc' && creatorPresetForHost(hostVersion) === preset &&
        agent.id === agent.session.id && ownsSession?.(agent.id)) return CREATOR_PRESET;
    return preset;
  };
}

// Only Finder's local creation records can scope PTC. Rebuild on history
// writes, but always recheck the live workspace membership on each use.
export function creatorOwnership(ctx, hostVersion, readTasks) {
  let sessions;
  function owners() {
    const result = new Map();
    const add = (task, row, eligible) => {
      if (!row?.sessionId || row.provenance !== 'local') return;
      const valid = eligible && row.taskId === task.id && !result.has(row.sessionId);
      result.set(row.sessionId, valid ? row.workspaceId : null);
    };
    for (const task of readTasks()) {
      for (const row of task.creatorAttempts ?? []) add(task, row,
        row.purpose === 'creator' && ['applied','preserved'].includes(row.status));
      for (const row of task.executions ?? []) add(task, row,
        row.kind === 'create' && ['submitting','submitted'].includes(row.status));
    }
    return result;
  }
  return {
    invalidate() { sessions = undefined; },
    owns(sessionId) {
      if (creatorPresetForHost(hostVersion) !== 'ptc' || !sessionId) return false;
      try {
        const workspaceId = (sessions ??= owners()).get(sessionId);
        if (!workspaceId) return false;
        const matches = ctx.workspaceRegistry.list().filter(row =>
          Array.isArray(row.sessionIds) && row.sessionIds.includes(sessionId));
        return matches.length === 1 && matches[0].id === workspaceId;
      } catch { return false; }
    },
  };
}
