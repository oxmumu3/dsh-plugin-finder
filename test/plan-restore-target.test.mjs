import { createDiscovery } from '../src/discovery.js';
import { createPluginInstaller } from '../src/plugin-installation.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createFinderController } from '../src/client.js';
import { createExperienceView } from '../src/experience-view.js';
import { registerFinderRoutes } from '../src/routes.js';
import { createFinderService } from '../src/service.js';

const request = '找个插件，把我的阅读笔记整理成清单。';
const formats = ['清单', '表格', '大纲'];
const names = ['sample-list', 'sample-table', 'sample-outline'];
const plugins = names.map((id, i) => ({
  id, name: id, capabilities: ['生成' + formats[i]], requirements: {},
  install: { type: 'npm', spec: id + '@1.0.0', version: '1.0.0', readiness: 'metadata-only' },
  evidence: { metadata: 'manifest-checked' },
}));
const intent = i => ({
  goal: '把阅读笔记整理成' + formats[i], input: '阅读笔记', output: formats[i],
  constraints: [], capabilities: plugins[i].capabilities, queries: ['阅读笔记'],
});
function plan(i) {
  const [capability] = plugins[i].capabilities;
  return {
    kind: 'single', title: formats[i], pluginIds: [names[i]], rationale: '根据输出格式选择', limits: [],
    steps: [{ capability, owner: names[i], sourceCapability: capability, action: capability, input: '笔记', output: formats[i] }],
  };
}

// Only the model, discovery, storage and Host boundaries are synthetic.
function fixture(t, setup = {}) {
  const rows = new Map(), drafts = setup.peer?.drafts ?? new Map(), prepared = [], prompts = [], created = [], calls = [];
  let pointer = null, service, controller, turn, turns = 0;
  const historyStore = {
    read: async id => structuredClone(rows.get(id)), write: async row => rows.set(row.id, structuredClone(row)),
    list: async () => structuredClone([...rows.values()]),
    readPointer: async () => structuredClone(pointer), writePointer: async p => { pointer = structuredClone(p); },
  };
  const options = {
    historyStore, hostVersion: setup.version ?? '0.3.0-rc.4',
    model: {
      status: () => ({ configured: true }),
      call: async ({ data }) => {
        const result = data.revisionCatalog ? await (turn ?? setup.reply)(data, ++turns)
          : data.candidates ? plan(formats.indexOf(data.intent.output)) : intent(0);
        return { text: JSON.stringify(result), model: { label: 'fixture' } };
      },
    },
    discovery: { search: async () => ({ candidates: structuredClone(plugins), sources: [{ id: 'fixture', status: 'live' }] }) },
    preparePlugins: async ({ candidates }) => {
      prepared.push(candidates.map(c => c.id));
      return { status: 'ready', plugins: candidates.map(({ id, install }) => ({
        candidateId: id, packageName: id, spec: install.spec, version: install.version, requestId: 'fixture-prepare',
        status: 'ready', installed: true, enabled: true, active: true, application: 'applied',
      })) };
    },
  };
  const store = value => ({ getSnapshot: () => value, subscribe: () => () => {} });
  const items = ['A', 'B'].map(workspaceId => ({ workspaceId, title: workspaceId, sessionIds: [] }));
  const entries = [], listeners = new Set();
  let submittedId;
  function finish(ownRequest) {
    assert.ok(submittedId);
    const turn = ownRequest ? 2 : 1;
    const append = (type, data) => entries.push({ type: 'event', event: { type, data, seq: entries.length + 1 } });
    append('turn/start', { turn });
    append('user/message', { source: { kind: 'user', rpcId: ownRequest ? submittedId : 'other' } });
    append('assistant/message', { turn, message: { content: [{ type: 'text', text: ownRequest ? '样例结果' : '其他结果' }] } });
    append('turn/end', { turn, reason: { kind: 'completed' } });
    for (const listener of [...listeners]) listener();
  }
  const binding = {
    sessionId: 'exec', eventSource: {
      getSnapshot: () => ({ entries, hasMore: false }),
      subscribe: fn => { listeners.add(fn); return () => listeners.delete(fn); },
    },
    session: {
      ...store({ running: false, openState: 'open', blank: true }),
      projections: { faceOf: key => store(key === 'inbox' ? { 'next-turn': [], 'next-step': [] } : 'standard') },
      prompt: async ([message], _mode, _options, id) => {
        submittedId = id;
        prompts.push(message.text);
        return { ok: true, value: { accepted: true } };
      },
      cancel: async () => assert.fail('unexpected cancel'),
    },
  };
  const ctx = {
    workspaces: { list: store({ phase: 'ready', items }) }, uiSession: { sessionStatus: store(new Map()) },
    sessions: {
      list: store({ phase: 'ready', byId: {} }),
      create: async ({ workspaceId }) => {
        created.push(workspaceId);
        items.find(w => w.workspaceId === workspaceId).sessionIds.push('exec');
        return 'exec';
      },
      retain: () => ({ sessionId: 'exec', binding, ready: Promise.resolve(binding), release() {} }),
      binding: () => binding,
    },
  };
  setup.configure?.(ctx, items);
  const installations = [];
  if (setup.journey) {
    options.discovery = localCatalog();
    options.preparePlugins = localInstaller(installations, setup);
  }
  const close = () => { controller?.close(); if (!setup.peer) service?.close(); };
  t.after(close);
  async function reopen() {
    close();
    service = setup.peer?.service ?? createFinderService(options);
    const routes = new Map();
    registerFinderRoutes({ get: () => ({ fetch: { register: r => routes.set(r.path, r) } }), effect() {} }, service);
    controller = createFinderController(ctx, {
      draftStorage: { getItem: k => drafts.get(k) ?? null, setItem: (k,v) => drafts.set(k,v), removeItem: k => drafts.delete(k) },
      waitForExecutionUI: async () => {},
      fetch: async (url, init) => {
        const req = new Request(new URL(url, 'http://local'), init);
        const path = new URL(req.url).pathname;
        calls.push(path.split('/').at(-1));
        const reply = await routes.get(path).fetch(req);
        if (setup.afterOpen && path.endsWith('/open')) await setup.afterOpen();
        if (setup.afterRefine && path.endsWith('/refine')) await setup.afterRefine();
        return reply;
      },
    });
    await controller.bootstrap();
    controller.showFind();
  }
  const snapshot = () => controller.getSnapshot();
  async function send(note, response) {
    turns = 0;
    turn = typeof response === 'function' ? response : () => response;
    controller.setFollowup(note);
    return controller.submitFollowup();
  }
  async function start() {
    await reopen();
    controller.setHomeRequest(setup.journey ? '我的读书笔记有点乱，帮我理一理。' : request);
    assert.ok(await controller.searchHome(), snapshot().error);
    for (const i of [1, 2]) {
      assert.ok(await send('改成' + formats[i], { action: 'revise', intent: intent(i) }), snapshot().error);
      assert.equal(snapshot().planVersion, i + 1);
    }
    assert.deepEqual(snapshot().planRevisions.map(r => r.title), formats);
  }
  return { start, reopen, send, finish, snapshot, drafts, installations, prepared, prompts, created, calls, items, get turns() { return turns; },
    get controller() { return controller; }, get service() { return service; } };
}

// Drive the real version selector and the plan's confirmation callback without a browser.
function card(f) {
  const react = {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useState: init => [typeof init === 'function' ? init() : init, () => {}],
    useEffect() {}, useRef: current => ({ current }), useMemo: fn => fn(), Fragment: Symbol(),
  };
  let confirmation;
  const tree = createExperienceView(react)({ state: f.snapshot(), controller: f.controller,
    busy: false, modelReady: true, onRequestConfirm: spec => { confirmation = spec; } });
  function nodes(n) {
    if (!n || typeof n !== 'object') return [];
    if (Array.isArray(n)) return n.flatMap(nodes);
    if (typeof n.type === 'function') return nodes(n.type({ ...n.props, children: n.children }));
    return [n, ...n.children.flatMap(nodes)];
  }
  const all = nodes(tree);
  return {
    canContinue: all.some(n => n.type === 'button' && n.children.includes('继续执行') && !n.props.disabled),
    record: () => {
      const button = all.find(n => n.type === 'button' && n.children.some(c => typeof c === 'string' && c.includes('查看该版执行记录')));
      assert.ok(button && !button.props.disabled);
      return button.props.onClick();
    },
    canStart: all.some(n => n.type === 'button' && n.props.className?.includes('pfv_primary') && !n.props.disabled),
    input: all.find(n => n.props.id === 'pfv_followup_input'),
    resume: () => {
      const button = all.find(n => n.type === 'button' && n.children.includes('继续执行'));
      assert.ok(button && !button.props.disabled);
      return button.props.onClick();
    },
    restoreNotice: all.find(n => n.props.className === 'pf8_restore_main')?.children
      .map(n => n?.children?.join('')).join(' '),
    select: version => {
      const menu = all.find(n => n.props['aria-label'] === '切换方案版本');
      assert.ok(menu && !menu.props.disabled);
      return menu.props.onChange({ target: { value: f.snapshot().planRevisions[version - 1].revisionId } });
    },
    confirm: () => {
      const button = all.find(n => n.type === 'button' && n.props.className?.includes('pfv_primary'));
      assert.ok(button && !button.props.disabled);
      button.props.onClick();
      assert.ok(confirmation?.showWorkspacePicker);
      return confirmation;
    },
  };
}

test('restore #1 from #3, reopen, switch workspace and submit exactly the selected plugin', async t => {
  const f = fixture(t);
  await f.start();
  const { controller } = f;
  controller.selectWorkspace('A');
  const stale = card(f).confirm();
  assert.ok(await f.send('恢复到第 1 版', { action: 'restore', targetRevisionId: '#1', reply: '回到清单' }), f.snapshot().error);
  const restored = f.snapshot().planVersion;
  const staleAccepted = stale.onConfirm();
  assert.equal(staleAccepted, false);
  assert.equal(f.created.length, 0);
  await f.reopen();
  const reopened = f.snapshot().planVersion;
  f.controller.selectWorkspace('A');
  assert.ok(await f.send('可以，就按这个方案来。'));
  assert.equal(f.turns, 0);
  assert.equal(f.snapshot().pendingConfirmRequest, 1);
  assert.deepEqual(f.created, []);
  const modal = card(f).confirm();
  f.controller.selectWorkspace('B');
  assert.equal(await modal.onConfirm(), true, f.snapshot().error);
  const accepted = f.snapshot().execution?.rawPhase;
  f.finish(false);
  const unrelated = f.snapshot().execution?.phase;
  f.finish(true);
  const end = f.snapshot().execution?.phase;
  assert.equal(f.snapshot().execution?.result, '样例结果');
  await f.reopen();
  await new Promise(resolve => setImmediate(resolve));
  const sentSpecs = [...new Set(f.prompts.join(' ').match(/sample-(?:list|table|outline)@1\.0\.0/g) ?? [])];
  const actual = { restored, reopened, staleAccepted, created: f.created, prepared: f.prepared, prompts: f.prompts.length, sentSpecs,
    accepted, unrelated, end, resumed: f.snapshot().execution?.phase };
  t.diagnostic(JSON.stringify(actual));
  assert.deepEqual(actual, { restored: 1, reopened: 1, staleAccepted: false, created: ['B'], prepared: [['sample-list']], prompts: 1,
    sentSpecs: ['sample-list@1.0.0'],
    accepted: 'submitted', unrelated: 'running', end: 'completed', resumed: 'completed' });
});

test('select #2 on the card, then restore its exact current id without moving back to #1', async t => {
  const f = fixture(t);
  await f.start();
  assert.ok(await card(f).select(2));
  const id = f.snapshot().revisionId;
  assert.equal(f.snapshot().planVersion, 2);
  assert.ok(await f.send('还是用第 2 版', { action: 'restore', targetRevisionId: id }));
  const snapshot = f.snapshot();
  await f.reopen();
  t.diagnostic(JSON.stringify({ selected: 2, after: snapshot.planVersion, reopened: f.snapshot().planVersion }));
  assert.equal(snapshot.planVersion, 2);
  assert.equal(snapshot.planExchange?.action, 'answer');
  assert.equal(f.snapshot().revisionId, id);
  assert.equal(f.snapshot().planRevisions.length, 3);
  assert.deepEqual(f.created, []);
});

for (const [label, target, note = '恢复到第 1 版'] of [
  ['missing target', {}],
  ['foreign id', { targetRevisionId: 'other-task' }],
  ['unknown version', { targetPlanVersion: 19 }],
  ['exponent', { targetRevisionId: '1e0' }],
  ['inconsistent fields', { targetRevisionId: 'v1', targetPlanVersion: 2 }],
  ['explicit number conflicts with model', { targetRevisionId: 'v2' }],
  ['previous plan conflicts with model', { targetRevisionId: 'v1' }, '回到上一版'],
  ['invalid branch with edits', { targetRevisionId: 'v19', intent: intent(0) }, '恢复到清单版并调整标题'],
  ['missing edits for refused plugin', { targetRevisionId: 'v1' }, '恢复到第 1 版，但不要用 sample-list'],
  ['missing edits for native only', { targetRevisionId: 'v1' }, '恢复到第 1 版，但不安装任何插件'],
]) {
  test('unresolved restore keeps current version and editable input: ' + label, async t => {
    const f = fixture(t);
    await f.start();
    f.controller.selectWorkspace('B');
    const current = f.snapshot().revisionId;
    const before = f.calls.filter(x => x === 'recommend').length;
    await f.send(note, { action: 'restore', reply: '恢复成功', ...target });
    const state = f.snapshot();
    assert.equal(state.planVersion, 3);
    assert.equal(state.planExchange?.action, 'clarify');
    assert.doesNotMatch(state.planExchange.reply, /恢复成功/);
    assert.equal(state.followupText, note);
    assert.equal(f.calls.filter(x => x === 'recommend').length, before);
    assert.equal(await f.controller.runCurrentPlan(), false);
    await f.reopen();
    assert.equal(f.snapshot().revisionId, current);
    assert.equal(f.snapshot().followupText, note);
    assert.equal(f.snapshot().planRevisions.length, 3);
    assert.deepEqual(f.prepared, []);
    assert.deepEqual(f.prompts, []);
  });
}

test('confirm previous cannot open confirmation for the current plan after an incorrect model classification', async t => {
  const f = fixture(t);
  await f.start();
  f.controller.selectWorkspace('A');
  await f.send('确认上一版', { action: 'confirm' });
  t.diagnostic(JSON.stringify({ afterConfirmPrevious: f.snapshot().planVersion, pendingConfirm: f.snapshot().pendingConfirmRequest }));
  assert.equal(f.snapshot().pendingConfirmRequest, 0);
  assert.equal(f.snapshot().followupText, '确认上一版');
  assert.equal(f.snapshot().planExchange.action, 'clarify');
  assert.equal(await f.controller.runCurrentPlan(), false);
  assert.deepEqual(f.created, []);
  assert.ok(await f.send('确认上一版', ({ revisionCatalog }) => ({
    action: 'restore', targetRevisionId: revisionCatalog.find(r => r.isDirectParent).revisionId,
  })));
  assert.equal(f.snapshot().planVersion, 2);
  assert.equal(f.snapshot().pendingConfirmRequest, 0);
  assert.deepEqual(f.created, []);
});

test('a pure restore reports the actual selection without echoing a false completion claim', async t => {
  const f = fixture(t);
  await f.start();
  assert.ok(await f.send('回到上一版', ({ revisionCatalog }) => ({
    action: 'restore', targetRevisionId: revisionCatalog.find(r => r.isDirectParent).revisionId,
    reply: '已安装好清单并完成任务。',
  })));
  assert.equal(f.snapshot().planVersion, 2);
  const { restoreNotice } = card(f);
  t.diagnostic(restoreNotice);
  assert.doesNotMatch(restoreNotice, /已安装|完成任务/);
  assert.match(restoreNotice, /第\s*2\s*版.*表格.*未发起执行/);
  assert.deepEqual(f.created, []);
});

test('a repeated click during a pending restore cannot start a second turn or confirm another plan', async t => {
  const f = fixture(t);
  await f.start();
  const gate = Promise.withResolvers();
  const first = f.send('上一个方案就行', async ({ revisionCatalog }) => {
    await gate.promise;
    return { action: 'restore', targetRevisionId: revisionCatalog.find(r => r.isDirectParent).revisionId };
  });
  f.controller.setFollowup('确认使用');
  assert.equal(await f.controller.submitFollowup(), false);
  assert.equal(await f.controller.runCurrentPlan(), false);
  gate.resolve();
  const resolved = await first;
  t.diagnostic(JSON.stringify({ resolved, version: f.snapshot().planVersion, pending: f.snapshot().followupPending }));
  assert.ok(resolved);
  assert.equal(f.turns, 1);
  assert.equal(f.snapshot().planVersion, 2);
  assert.equal(f.snapshot().followupText, '');
  assert.equal(f.snapshot().pendingConfirmRequest, 0);
  assert.deepEqual(f.created, []);
});

test('branch from #1, then return to its direct parent instead of the chronologically previous plan', async t => {
  const f = fixture(t);
  await f.start();
  const first = f.snapshot().planRevisions[0];
  assert.ok(await f.send('回到清单版，再改为表格', { action: 'restore', targetRevisionId: '#1', intent: intent(1) }));
  assert.equal(f.snapshot().planVersion, 4);
  assert.equal(f.snapshot().planRevisions.at(-1).parentRevisionId, first.revisionId);
  assert.ok(await f.send('回到上一版', ({ revisionCatalog }) => ({
    action: 'restore', targetRevisionId: revisionCatalog.find(r => r.isDirectParent).revisionId,
  })));
  assert.equal(f.snapshot().revisionId, first.revisionId);
  assert.equal(f.snapshot().planVersion, 1);
  assert.deepEqual(f.prepared, []);
});

test('supported card labels and exact ids restore without new searches', async t => {
  const f = fixture(t);
  await f.start();
  const ids = f.snapshot().planRevisions.map(r => r.revisionId);
  for (const [target, expected] of [
    [{ targetRevisionId: 'v1' }, 1], [{ targetRevisionId: '第 2 版' }, 2],
    [{ targetPlanVersion: 1 }, 1], [{ targetRevisionId: 'planVersion: 3' }, 3],
    [{ targetRevisionId: ids[1], targetPlanVersion: '2' }, 2],
  ]) {
    assert.ok(await f.send('恢复历史方案', { action: 'restore', ...target }));
    assert.equal(f.snapshot().revisionId, ids[expected - 1]);
  }
  assert.equal(f.calls.filter(x => x === 'recommend').length, 3);
  assert.equal(f.snapshot().planRevisions.length, 3);
});

// Synthetic catalog responses and manager inventory. The real discovery,
// installer, history repository, controller and route handlers stay in use.
function localCatalog() {
  const entries = names.map((name, i) => ({
    name, title: formats[i], description: { zh: '阅读笔记，生成' + formats[i] },
    metadata: { keywords: plugins[i].capabilities },
    versions: [{ version: '1.0.0', source: { type: 'npm' }, engines: { dsh: '>=0.2.0-rc.2' } }],
  }));
  return createDiscovery({ fetchImpl: async input => {
    const url = new URL(input);
    if (url.pathname === '/index.json') return Response.json({ format: 1, title: { en: 'Sample' }, plugins: entries });
    if (url.pathname === '/search/repositories') return Response.json({ total_count: 0, items: [] });
    const item = entries.find(p => url.pathname === '/' + p.name + '/1.0.0');
    if (item) return Response.json({
      name: item.name, version: '1.0.0', description: item.description.zh, keywords: item.metadata.keywords,
      dsh: { bundle: { patch: './cordis.patch.yml' } }, engines: { dsh: '>=0.2.0-rc.2', node: '>=22' },
    });
    return new Response(null, { status: 404 });
  } });
}

function localInstaller(calls, setup) {
  let active;
  const manager = {
    listBundles: async () => active ? [{
      name: active, version: '1.0.0', source: active + '@1.0.0', installed: true, enabled: true,
      availability: 'profile', rows: [{ rowId: active, moduleName: active, entryId: 'include:' + active }],
    }] : [],
    listPlugins: async () => active ? [{
      entryId: 'include:' + active, moduleName: active, enabled: true, fiberPhase: 'active',
    }] : [],
    inspect: async spec => ({
      status: 'accepted', kind: 'registry', name: spec.split('@')[0], version: '1.0.0', bundle: true,
    }),
    installBundle: async spec => {
      calls.push(spec);
      if (setup.denyFirst && calls.length === 1) return { application: 'cancelled' };
      active = spec.split('@')[0];
      return { application: 'applied', bundle: active, version: '1.0.0', changed: true };
    },
    setBundleEnabled: async () => assert.fail('unexpected enable'),
  };
  return createPluginInstaller({ get: name => name === 'pluginManager' ? manager : undefined });
}

const tick = () => new Promise(resolve => setImmediate(resolve));
test('journey: reselect #2, persist, switch workspace, recover from denied installation, run only #2', async t => {
  const f = fixture(t, { journey: true, denyFirst: true });
  await f.start();
  assert.ok(await card(f).select(2));
  const selected = f.snapshot().revisionId;
  assert.ok(await f.send('还是用第 2 版', { action: 'restore', targetRevisionId: selected }));
  await f.reopen();
  const reopened = f.snapshot().planVersion;
  assert.equal(f.installations.length, 0);
  f.controller.selectWorkspace('A');
  const modal = card(f).confirm();
  f.controller.selectWorkspace('B');
  await modal.onConfirm();
  const refused = f.snapshot().execution;
  t.diagnostic(JSON.stringify({ reopened, created: f.created, refused: refused?.phase,
    attempted: [...f.installations], sent: f.prompts.length, retry: refused?.canContinue }));
  assert.equal(f.prompts.length, 0);
  assert.ok(refused?.canContinue);
  await f.reopen();
  await tick();
  assert.equal(f.installations.length, 1);
  assert.equal(f.prompts.length, 0);
  await card(f).resume();
  await tick();
  t.diagnostic(JSON.stringify({ attempts: f.installations, sessions: f.created, sent: f.prompts.length,
    status: f.snapshot().execution?.rawPhase, details: f.snapshot().execution?.details }));
  assert.equal(f.prompts.length, 1);
  f.finish(false);
  assert.equal(f.snapshot().execution.phase, 'running');
  f.finish(true);
  await f.reopen();
  await tick();
  t.diagnostic(JSON.stringify({ end: f.snapshot().execution?.phase, version: f.snapshot().planVersion }));
  assert.equal(f.snapshot().execution?.phase, 'completed');
  assert.equal(f.snapshot().revisionId, selected);
  assert.deepEqual(f.created, ['B']);
  assert.deepEqual(f.installations, ['sample-table@1.0.0', 'sample-table@1.0.0']);
  assert.equal(f.prompts.length, 1);
  assert.match(f.prompts[0], /sample-table@1\.0\.0/);
  assert.doesNotMatch(f.prompts[0], /sample-(?:list|outline)@1\.0\.0/);
});

for (const editSecond of [false, true]) {
  test('journey: delayed revision from #3 cannot replace another window’s ' + (editSecond ? 'new plan on #2' : '#2 selection'), async t => {
    const ready = Promise.withResolvers(), release = Promise.withResolvers();
    const setup = { journey: true };
    const f = fixture(t, setup);
    await f.start();
    const peer = fixture(t, { peer: f });
    await peer.reopen();
    assert.equal(peer.snapshot().revisionId, f.snapshot().revisionId);
    const note = '请重新做成清单';
    setup.afterRefine = () => { ready.resolve(); return release.promise; };
    // Let the real refine request finish. Only the rendering window receives its reply late.
    const pending = f.send(note, data => ({ action: 'revise', intent: intent(data.feedback === note ? 0 : 2) }));
    await ready.promise;
    assert.ok(await card(peer).select(2));
    if (editSecond) {
      peer.controller.setFollowup('基于表格做一个新大纲');
      assert.ok(await peer.controller.submitFollowup(), peer.snapshot().error);
    }
    const chosen = peer.snapshot();
    release.resolve();
    const completed = await pending;
    const late = f.snapshot();
    const current = (await f.service.bootstrap()).workflow;
    t.diagnostic(JSON.stringify({ peer: chosen.planVersion, afterLate: current.planVersion, count: current.planRevisions.length,
      completed, code: late.lastErrorCode, draft: late.followupText, sent: f.prompts.length }));
    assert.equal(current.revisionId, chosen.revisionId);
    assert.equal(current.planRevisions.length, chosen.planRevisions.length);
    assert.equal(completed, false);
    assert.equal(late.followupText, note);
    assert.equal(late.lastErrorCode, 'STALE_WORKFLOW');
    assert.deepEqual(f.installations, []);
    await f.reopen();
    assert.equal(f.snapshot().revisionId, chosen.revisionId);
    assert.ok(await card(f).select(3));
    assert.equal(f.snapshot().followupText, note);
  });
}

test('journey: a target version keeps its own unsent restriction after a natural-language restore', async t => {
  const f = fixture(t, { journey: true });
  await f.start();
  const note = '先别装表格插件，改成本地处理';
  assert.ok(await card(f).select(2));
  f.controller.setFollowup(note);
  assert.ok(await card(f).select(3));
  assert.equal(f.snapshot().followupText, '');
  assert.ok(await f.send('恢复到第 2 版', { action: 'restore', targetPlanVersion: 2 }));
  const restored = f.snapshot().followupText;
  await f.reopen();
  const reopened = f.snapshot().followupText;
  f.controller.selectWorkspace('A');
  const view = card(f);
  const accepted = view.canStart ? await view.confirm().onConfirm() : false;
  t.diagnostic(JSON.stringify({ restored, reopened, accepted, installs: f.installations, sent: f.prompts.length }));
  assert.equal(restored, note);
  assert.equal(reopened, note);
  assert.equal(accepted, false);
  assert.equal(await f.controller.runCurrentPlan(), false);
  assert.deepEqual(f.installations, []);
  assert.deepEqual(f.created, []);
});

test('journey: a late answer cannot erase another window’s newer unsent edit on the same card', async t => {
  const f = fixture(t, { journey: true });
  await f.start();
  const peer = fixture(t, { peer: f });
  await peer.reopen();
  const ready = Promise.withResolvers(), release = Promise.withResolvers();
  const pending = f.send('能导出吗？', async () => {
    ready.resolve();
    await release.promise;
    return { action: 'answer', reply: '需要核对。' };
  });
  await ready.promise;
  const note = '改成离线整理，不装插件';
  peer.controller.setFollowup(note);
  release.resolve();
  await pending;
  await f.reopen();
  t.diagnostic(JSON.stringify({ peerDraft: peer.snapshot().followupText, reopenedDraft: f.snapshot().followupText }));
  assert.equal(f.snapshot().followupText, note);
});

for (const afterReopen of [false, true]) {
  test('journey: restriction after denial blocks continue when edited ' + (afterReopen ? 'after' : 'before') + ' reopen', async t => {
    const f = fixture(t, { journey: true, denyFirst: true });
    await f.start();
    assert.ok(await card(f).select(2));
    const peer = fixture(t, { peer: f });
    await peer.reopen();
    f.controller.selectWorkspace('B');
    await card(f).confirm().onConfirm();
    assert.equal(f.installations.length, 1);
    assert.equal(f.prompts.length, 0);
    const note = '不要安装这个插件';
    const input = card(peer).input;
    assert.ok(input && !input.props.disabled);
    const edit = () => input.props.onChange({ target: { value: note } });
    if (!afterReopen) edit();
    await f.reopen();
    await tick();
    if (afterReopen) edit();
    const resumeOffered = card(f).canContinue;
    if (resumeOffered) await card(f).resume();
    await tick();
    const restored = card(f);
    t.diagnostic(JSON.stringify({ draftVisible: restored.input?.props.value === note,
      resumeOffered, attempts: f.installations.length, sent: f.prompts.length }));
    assert.equal(f.installations.length, 1);
    assert.equal(f.prompts.length, 0);
    assert.equal(restored.input?.props.value, note);
    restored.input.props.onChange({ target: { value: '' } });
    await card(f).record();
    await tick();
    await card(f).resume();
    await tick();
    assert.equal(f.installations.length, 2);
    assert.equal(f.prompts.length, 1);
    assert.deepEqual(f.created, ['B']);
  });
}

for (const [note, action, targetPlanVersion] of [
  ['第 2 版还是第 3 版更合适？', 'restore', 2],
  ['确认第 3 版还是第 2 版？', 'confirm'],
  ['还是用第二版', 'restore', 1],
  ['请用第２版', 'restore', 1],
  ['确认之前那一版', 'confirm', 2],
]) {
  test('journey: do not silently resolve conflicting version cues: ' + note, async t => {
    const f = fixture(t, { journey: true });
    await f.start();
    await f.send(note, { action, targetPlanVersion });
    const snapshot = f.snapshot();
    t.diagnostic(JSON.stringify({ note, version: snapshot.planVersion, action: snapshot.planExchange?.action,
      draft: snapshot.followupText, requested: snapshot.pendingConfirmRequest }));
    assert.equal(snapshot.planVersion, 3);
    assert.equal(snapshot.followupText, note);
    assert.equal(snapshot.planExchange?.action, 'clarify');
    assert.equal(snapshot.pendingConfirmRequest, 0);
    assert.deepEqual(f.installations, []);
  });
}

for (const action of ['restore', 'answer']) {
  test('journey: stop after ' + action + ' committed reads the active card without moving it to the newest one', async t => {
    const setup = { journey: true };
    const f = fixture(t, setup);
    await f.start();
    if (action === 'answer') assert.ok(await card(f).select(2));
    const ready = Promise.withResolvers(), release = Promise.withResolvers();
    setup.afterRefine = () => { ready.resolve(); return release.promise; };
    const pending = action === 'restore'
      ? f.send('回到第 2 版', { action, targetPlanVersion: 2 })
      : f.send('可以输出哪些格式？', { action, reply: '可输出表格。' });
    await ready.promise;
    const committed = (await f.service.bootstrap()).workflow;
    assert.equal(committed.planVersion, 2);
    f.controller.cancel();
    release.resolve();
    await pending;
    await tick();
    const state = f.snapshot();
    const sync = f.calls.slice(f.calls.lastIndexOf('cancel-turn'));
    await f.reopen();
    t.diagnostic(JSON.stringify({ committed: 2, afterStop: state.planVersion, sync, reopened: f.snapshot().planVersion }));
    assert.equal(state.revisionId, committed.revisionId);
    assert.equal(f.snapshot().revisionId, committed.revisionId);
    assert.ok(sync.includes('cancel-turn'));
    assert.ok(!sync.includes('open'));
    assert.deepEqual(f.created, []);
  });
}

// Mount the existing card and dialog in a blank, in-memory document. No desktop,
// browser, real profile, network connection, or plugin installation is involved.
test('journey: rendered form, version switch, reopen and modal target the selected table in B', async t => {
  const { JSDOM } = await import('jsdom');
  const { createConfirmDialog } = await import('../src/v8-menu.js');
  const dom = new JSDOM('<main></main>', { url: 'https://example.invalid/' });
  const { window } = dom, { document } = window;
  const globals = { window, document, HTMLElement: window.HTMLElement, HTMLInputElement: window.HTMLInputElement };
  const original = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  Object.assign(globalThis, globals);
  t.after(() => {
    window.close();
    for (const [key, desc] of original) {
      if (desc) Object.defineProperty(globalThis, key, desc);
      else delete globalThis[key];
    }
  });
  const React = (await import('react')).default;
  const { createRoot } = await import('react-dom/client');
  const { flushSync } = await import('react-dom');
  const View = createExperienceView(React), Dialog = createConfirmDialog(React);
  const f = fixture(t, { journey: true, reply: ({ feedback }) => {
    if (feedback === '还是用第二版') return { action: 'restore', targetPlanVersion: 2 };
    return { action: 'revise', intent: intent(feedback === '改成表格' ? 1 : 2) };
  } });
  function Panel({ controller }) {
    const state = React.useSyncExternalStore(controller.subscribe, controller.getSnapshot);
    const [modal, setModal] = React.useState(null);
    return React.createElement(React.Fragment, null,
      React.createElement(View, { state, controller, busy: Boolean(state.busy || state.searching || state.followupPending),
        modelReady: true, onRequestConfirm: setModal }),
      React.createElement(Dialog, { modal, workspaceId: state.workspaceId, workspaces: state.workspaces,
        onSelectWorkspace: id => controller.selectWorkspace(id), onDismiss: () => setModal(null) }));
  }
  const errors = [], root = createRoot(document.querySelector('main'), { onUncaughtError: e => errors.push(e) });
  const node = selector => {
    assert.deepEqual(errors, []);
    const element = document.querySelector(selector);
    assert.ok(element && !element.disabled, selector);
    return element;
  };
  const change = (element, value) => {
    const area = element.tagName === 'TEXTAREA';
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value').set.call(element, value);
    flushSync(() => element.dispatchEvent(new window.Event(area ? 'input' : 'change', { bubbles: true })));
  };
  const submit = async (selector, value) => {
    const input = node(selector);
    change(input, value);
    flushSync(() => input.form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })));
    await tick();
    assert.equal(f.snapshot().error, '');
  };
  const mount = () => flushSync(() => root.render(React.createElement(Panel, { controller: f.controller })));
  try {
    await f.reopen();
    f.controller.showHome();
    mount();
    await submit('#pfv_home_input', '我的读书笔记有点乱，帮我理一理。');
    assert.equal(f.snapshot().planVersion, 1);
    await submit('#pfv_followup_input', '改成表格');
    await submit('#pfv_followup_input', '再试试大纲');
    const picker = node('select[aria-label="切换方案版本"]');
    const choices = [...picker.options].map(o => o.textContent);
    assert.equal(choices.length, 3);
    assert.match(choices[1], /表格/);
    change(picker, picker.options[1].value);
    await tick();
    assert.equal(f.snapshot().planVersion, 2);
    await submit('#pfv_followup_input', '还是用第二版');
    flushSync(() => root.render(null));
    await f.reopen();
    mount();
    const shown = node('select[aria-label="切换方案版本"]').selectedOptions[0].textContent;
    assert.equal(f.installations.length, 0);
    assert.equal(f.created.length, 0);
    await submit('#pfv_followup_input', '可以，就按这个方案来。');
    await tick();
    const modal = node('dialog');
    const workspace = node('dialog select');
    change(workspace, 'A');
    change(workspace, 'B');
    assert.equal(f.installations.length, 0);
    const action = node('dialog .pf_modal_acts .pf8_ink');
    flushSync(() => action.click());
    await tick();
    t.diagnostic(JSON.stringify({ choices, shown, button: action.textContent, workspace: f.created,
      gateway: f.installations, prompts: f.prompts.length }));
    assert.equal(shown, choices[1]);
    assert.match(modal.textContent, /sample-table/);
    assert.deepEqual(f.created, ['B']);
    assert.deepEqual(f.installations, ['sample-table@1.0.0']);
    assert.equal(f.prompts.length, 1);
    f.finish(true);
    await tick();
    assert.equal(f.snapshot().execution?.phase, 'completed');
    assert.deepEqual(errors, []);
  } finally {
    root.unmount();
    await tick();
    await tick();
  }
});

test('same-title workspaces are distinguishable by local folder, not list order', t => {
  const items = [
    { workspaceId: 'W1', path: '/hidden/draft/notes', title: '笔记', sessionIds: [] },
    { workspaceId: 'W2', path: '/hidden/release/notes', title: '笔记', sessionIds: [] },
    { workspaceId: 'W3', path: '/hidden/other', title: '其他', sessionIds: [] },
  ];
  const ctx = { workspaces: { list: { getSnapshot: () => ({ phase: 'ready', items }) } } };
  const controller = createFinderController(ctx, { draftStorage: {} });
  t.after(() => controller.close());
  const labels = controller.getSnapshot().workspaces.map(w => w.title);
  assert.deepEqual(labels, ['笔记 · draft/notes', '笔记 · release/notes', '其他']);
  assert.equal(items[0].title, '笔记');
});

test('reopen an interrupted claim on its own revision without granting or resending', async t => {
  const f = fixture(t);
  await f.start();
  assert.ok(await card(f).select(2));
  const { taskId, revisionId } = f.snapshot();
  const claim = await f.service.executionClaim({ taskId, revisionId, workspaceId: 'B', kind: 'use' });
  assert.equal(claim.attempt.status, 'claimed');
  assert.equal(claim.attempt.sessionId, null);
  await f.reopen();
  assert.equal(f.snapshot().workspaceId, 'B');
  assert.equal(f.snapshot().execution, null);
  assert.ok(await card(f).select(3));
  assert.notEqual(f.snapshot().workspaceId, 'B');
  assert.ok(await card(f).select(2));
  assert.equal(f.snapshot().workspaceId, 'B');
  f.controller.selectWorkspace('A');
  assert.equal(f.snapshot().workspaceId, 'A');
  assert.equal(f.calls.filter(p => p.startsWith('execution-')).length, 0);
  assert.equal(f.created.length + f.prompts.length + f.prepared.length, 0);
});

test('same-name replacement of an explicit target does not move the second plan to its new path',async t=>{
  const f=fixture(t);
  await f.start();
  assert.ok(await card(f).select(2));
  const target=f.items.find(w=>w.workspaceId==='B');
  target.path='/sample/original';
  f.controller.selectWorkspace('B');
  target.path='/sample/replacement';
  assert.ok(await card(f).select(3));
  assert.ok(await card(f).select(2));
  assert.equal(f.snapshot().workspaceId,'');
  assert.equal(f.prepared.length+f.prompts.length+f.created.length,0);
  f.controller.selectWorkspace('B');
  assert.equal(f.snapshot().workspaceId,'B');
});

function environmentJourney(t, scenario, version = '0.4.0-rc.1') {
  const checks = [], missing = new Set();
  const f = fixture(t, { version, journey: true, denyFirst: scenario === 'continue', configure(ctx, items) {
    const envs = items.map(item => {
      item.title = '笔记';
      item.path = '/fixture/' + item.workspaceId + '/notes';
      item.defaultEnvironmentId = 'env-' + item.workspaceId;
      return { environmentId: item.defaultEnvironmentId, updatedAt: '2026-12-25T10:00:00Z',
        resources: [{ kind: 'dir', path: item.path }] };
    });
    ctx.workspaces.environments = { getSnapshot: () => envs };
    ctx.workspaces.unavailableDirectories = { getSnapshot: () => missing };
    ctx.workspaces.checkResources = async resources => {
      checks.push(structuredClone(resources));
      await tick();
      if (scenario === 'retry' && checks.length === 1) return false;
      if (scenario === 'continue' && checks.length === 2) return false;
      if (scenario === 'moved') envs[1].updatedAt = '2026-12-25T11:00:00Z';
      if (scenario === 'offline') return false;
      if (scenario === 'missing') missing.add(items[1].path);
      if (scenario === 'reject') throw Error('not connected');
      return true;
    };
    if (scenario === 'no-api') delete ctx.workspaces.checkResources;
    if (scenario === 'no-env') delete items[1].defaultEnvironmentId;
  } });
  return { f, checks };
}

for (const version of ['0.4.0-rc.1','0.4.0-rc.2','0.4.1-alpha.1']) for (const scenario of ['ready', 'missing', 'offline', 'reject', 'moved', 'no-api', 'no-env', 'unknown', 'alpha']) {
  test(version+' selected #2 after reopen: ' + scenario, async t => {
    const { f, checks } = environmentJourney(t, scenario,
      ({ unknown: '0.4.0-rc.3', alpha: '0.4.1-alpha.2' })[scenario] ?? version);
    await f.start();
    assert.ok(await card(f).select(2));
    const selected = f.snapshot().revisionId;
    await f.reopen();
    assert.equal(f.snapshot().revisionId, selected);
    assert.equal(f.snapshot().planVersion, 2);
    f.controller.selectWorkspace('B');
    const confirmation = card(f).confirm();
    await confirmation.onConfirm();
    await tick();
    const claims = () => f.calls.filter(x => x === 'execution-claim').length;
    t.diagnostic(JSON.stringify({ scenario, checks: checks.length, claims: claims(), created: f.created,
      installations: f.installations, prompts: f.prompts.length, error: f.snapshot().error }));
    if (!['unknown','alpha','no-api','no-env'].includes(scenario)) {
      assert.deepEqual(checks, [[{ kind: 'dir', path: '/fixture/B/notes' }]]);
    }
    if (scenario !== 'ready') {
      assert.equal(claims(), 0);
      assert.equal(f.created.length + f.installations.length + f.prompts.length, 0);
      assert.ok(f.snapshot().error);
      assert.equal(f.snapshot().busy, null);
      assert.equal(f.snapshot().revisionId, selected);
      return;
    }
    assert.equal(claims(), 1);
    assert.deepEqual(f.created, ['B']);
    assert.deepEqual(f.installations, ['sample-table@1.0.0']);
    assert.equal(f.prompts.length, 1);
    assert.match(f.prompts[0], /sample-table@1\.0\.0/);
    assert.doesNotMatch(f.prompts[0], /sample-(?:list|outline)@|\/fixture\//);
    f.finish(true);
    await f.reopen();
    await tick();
    assert.equal(f.snapshot().revisionId, selected);
    assert.equal(f.snapshot().execution?.phase, 'completed');
    assert.equal(claims(), 1);
    assert.equal(f.prompts.length, 1);
    assert.equal(checks.length, 1);
  });
}

for (const version of ['0.4.0-rc.1','0.4.0-rc.2','0.4.1-alpha.1']) for (const scenario of ['stop', 'retry', 'continue', 'double']) {
  test(version+' selected #2 after reopen: ' + scenario, async t => {
    const { f, checks } = environmentJourney(t, scenario, version);
    await f.start();
    await card(f).select(2);
    const revision = f.snapshot().revisionId;
    await f.reopen();
    f.controller.selectWorkspace('B');
    const modal = card(f).confirm();
    const first = modal.onConfirm();
    assert.equal(checks.length, 1);
    if (scenario === 'stop') f.controller.stopAction();
    if (scenario === 'double') await modal.onConfirm();
    await first;
    await tick();
    const claims = () => f.calls.filter(x => x === 'execution-claim').length;
    if (scenario === 'stop' || scenario === 'retry') {
      assert.equal(claims() + f.created.length + f.installations.length + f.prompts.length, 0);
      assert.equal(f.snapshot().busy, null);
      assert.equal(f.snapshot().revisionId, revision);
      await card(f).confirm().onConfirm();
    }
    if (scenario === 'continue') {
      assert.ok(f.snapshot().execution.canContinue);
      await f.reopen();
      await tick();
      assert.equal(checks.length, 1);
      await card(f).resume();
      assert.equal(checks.length, 2);
      assert.equal(f.prompts.length, 0);
      assert.equal(f.installations.length, 1);
      await f.reopen();
      await tick();
      assert.equal(checks.length, 2);
      await card(f).resume();
    }
    await tick();
    assert.equal(f.snapshot().revisionId, revision);
    assert.equal(claims(), 1);
    assert.equal(checks.length, scenario === 'continue' ? 3 : scenario === 'double' ? 1 : 2);
    assert.deepEqual(f.created, ['B']);
    assert.equal(f.prompts.length, 1);
    assert.match(f.prompts[0], /sample-table@1\.0\.0/);
    t.diagnostic(JSON.stringify({ scenario, checks: checks.length, claims: claims(),
      created: f.created, installations: f.installations, prompts: f.prompts.length }));
    f.finish(true);
  });
}

test('stopping a saved version switch reconciles the card without moving its draft or replaying open', async t => {
  const setup = { journey: true }, f = fixture(t, setup);
  await f.start();
  await card(f).select(2);
  f.controller.setFollowup('只给表格版的未发送补充');
  const ready = Promise.withResolvers(), release = Promise.withResolvers();
  setup.afterOpen = () => { ready.resolve(); return release.promise; };
  const pending = card(f).select(1);
  await ready.promise;
  const committed = (await f.service.bootstrap()).workflow;
  assert.equal(committed.planVersion, 1);
  f.controller.cancel();
  f.controller.cancel();
  release.resolve();
  await pending;
  await tick();
  assert.equal(f.snapshot().revisionId, committed.revisionId);
  assert.equal(f.snapshot().followupText, '');
  assert.deepEqual(f.calls.slice(f.calls.lastIndexOf('open')), ['open', 'cancel-turn', 'history']);
  await f.reopen();
  assert.equal(f.snapshot().revisionId, committed.revisionId);
  await card(f).select(2);
  assert.equal(f.snapshot().followupText, '只给表格版的未发送补充');
  assert.deepEqual(f.created, []);
  assert.deepEqual(f.installations, []);
});
