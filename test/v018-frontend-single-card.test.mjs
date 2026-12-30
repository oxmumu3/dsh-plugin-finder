import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import React from 'react';
import { createExperienceView } from '../src/experience-view.js';
import { createPlanSurface, sanitizeOwnerProse } from '../src/v8-plan-view.js';
import { createHomeView } from '../src/v8-home-view.js';
import { createConfirmDialog } from '../src/v8-menu.js';
import { createFinderController } from '../src/client.js';
import { formatConfirmationPlugin } from '../src/execution-preparation.js';
import { v8Css } from '../src/v8-style.js';

const h = React.createElement;
const reactMock = {
  createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
  Fragment: Symbol.for('react.fragment'),
  useState: initial => [typeof initial === 'function' ? initial() : initial, () => {}],
  useEffect: () => {},
  useRef: value => ({ current: value }),
  useMemo: compute => compute(),
};

const flatten = node => {
  if (node == null || typeof node === 'boolean') return [];
  if (typeof node === 'string' || typeof node === 'number') return [node];
  if (Array.isArray(node)) return node.flatMap(flatten);
  if (typeof node.type === 'function') return flatten(node.type({ ...node.props, children: node.children }));
  return [node, ...(node.children || []).flatMap(flatten)];
};
const textContent = node => flatten(node).filter(x => typeof x === 'string' || typeof x === 'number').join('');
const hasClass = (node, cls) => typeof node?.props?.className === 'string' && node.props.className.split(/\s+/).includes(cls);
const findNode = (root, predicate) => flatten(root).find(node => typeof node === 'object' && predicate(node));
const findNodes = (root, predicate) => flatten(root).filter(node => typeof node === 'object' && predicate(node));

function makeSamePluginCsvState(overrides = {}) {
  const candidates = [
    {
      id: 'cand-bookkeeping',
      name: 'dsh-bookkeeping',
      title: '记账核心',
      summary: '支持多人分账与分类账本记录',
      version: '1.4.2',
      capabilities: ['多成员账本记录', '月度分类统计'],
      install: {
        type: 'git',
        packageName: 'dsh-bookkeeping',
        version: '1.4.2',
        commit: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
        spec: 'git+https://github.com/example/dsh-bookkeeping.git#a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
      },
    },
    {
      id: 'cand-rejected',
      name: 'dsh-budget-lite',
      summary: '仅支持单人预算提醒',
      capabilities: ['单人预算'],
    },
  ];
  return {
    view: 'find',
    stage: 'plan',
    taskId: 'task-book',
    revisionId: 'rev-plan-3',
    revisionNumber: 5,
    planVersion: 3,
    lastValidPlanRevisionId: 'rev-plan-3',
    request: '我想记账，每天花钱随手记一下，月底看花了多少。',
    intent: {
      goal: '三人各自导出本地 CSV，电脑离线合并并输出月度分类统计',
      input: '三份本地 CSV 流水文件',
      output: '合并后的月度分类汇总表',
      constraints: ['不连微信', '电脑本地离线合并', '保留月度分类统计'],
      capabilities: ['多成员账本记录', '本地 CSV 离线导入合并', '月度分类统计'],
      queries: ['bookkeeping csv'],
    },
    plan: {
      kind: 'hybrid',
      title: '复用 dsh-bookkeeping，并补齐本地 CSV 离线合并与去重能力',
      rationale: '现成插件已覆盖分账账本与分类统计，离线 CSV 合并交由 create 集成补齐。',
      pluginIds: ['cand-bookkeeping'],
      gaps: [
        { capability: '本地 CSV 离线合并', reason: '现成插件尚未内置多文件离线合并入口' },
        { capability: '轻量级重复流水检查', reason: '需要按日期+金额+备注提示疑似重复行' },
      ],
      steps: [
        { capability: '本地 CSV 离线合并', owner: 'create', action: '读取三份本地 CSV 并检查疑似重复记录', input: '3 份 CSV', output: '标准流水' },
        { capability: '多成员账本记录', owner: 'cand-bookkeeping', action: '写入三人账本并归类', input: '标准流水', output: '分类账目' },
        { capability: '月度分类统计', owner: 'cand-bookkeeping', action: '按月输出每人与总计分类汇总', input: '分类账目', output: '月度报表' },
      ],
      limits: [
        '建议方案需在工作区实际核验，安装前请阅读来源说明。',
        '三人导出的 CSV 表头列名需在首次导入时对齐一次。',
      ],
    },
    candidates,
    discovery: {
      status: 'ok',
      searchedAt: '2026-12-19T12:00:00.000Z',
      sources: [{ id: 'community-catalog', title: '社区插件目录', status: 'live', total: 11979, used: 2 }],
      coverage: { matched: 14, inspected: 6, resolved: 6, excluded: 1, returned: 2, uninspected: 8, excludedReasons: { 'author-incompatible': 1 } },
    },
    revisions: [
      { revisionId: 'rev-plan-1', revisionNumber: 1, stage: 'plan', title: '个人随手记账' },
      { revisionId: 'rev-u-2', revisionNumber: 2, parentRevisionId: 'rev-plan-1', stage: 'understand', title: '需求理解' },
      { revisionId: 'rev-plan-2', revisionNumber: 3, parentRevisionId: 'rev-u-2', stage: 'plan', title: '三人微信随手记账与月度汇总' },
      { revisionId: 'rev-u-4', revisionNumber: 4, parentRevisionId: 'rev-plan-2', stage: 'understand', title: '需求理解' },
      { revisionId: 'rev-plan-3', revisionNumber: 5, parentRevisionId: 'rev-u-4', stage: 'plan', title: '复用 dsh-bookkeeping，并补齐本地 CSV 离线合并与去重能力' },
    ],
    planRevisions: [
      { revisionId: 'rev-plan-1', planVersion: 1, revisionNumber: 1, parentRevisionId: null, title: '个人随手记账' },
      { revisionId: 'rev-plan-2', planVersion: 2, revisionNumber: 3, parentRevisionId: 'rev-u-2', title: '三人微信随手记账与月度汇总' },
      { revisionId: 'rev-plan-3', planVersion: 3, revisionNumber: 5, parentRevisionId: 'rev-u-4', title: '复用 dsh-bookkeeping，并补齐本地 CSV 离线合并与去重能力' },
    ],
    transitionKind: 'updated',
    planChange: {
      fromRevisionId: 'rev-plan-2',
      fromPlanVersion: 2,
      toPlanVersion: 3,
      triggerNote: '改成不连微信，三人各自导出 CSV 在电脑上离线合并，并加轻量重复检查',
      fromTitle: '三人微信随手记账与月度汇总',
      before: '三人通过微信随手记账并按月分类汇总',
      after: '三人各自导出本地 CSV，电脑离线合并并输出月度分类统计',
      kept: ['dsh-bookkeeping'],
      added: [],
      removed: [],
      gapsAdded: ['本地 CSV 离线合并', '轻量级重复流水检查'],
      gapsRemoved: ['微信多端同步入口'],
      capabilitiesAdded: ['本地 CSV 离线导入合并'],
      capabilitiesRemoved: ['微信消息录入'],
      constraintsAdded: ['不连微信', '电脑本地离线合并'],
      constraintsRemoved: ['支持微信随手记'],
      constraintsKept: ['保留月度分类统计'],
    },
    conversation: [
      { id: 'rev-plan-1:request', revisionId: 'rev-plan-1', role: 'user', text: '我想记账，每天花钱随手记一下，月底看花了多少。' },
      { id: 'rev-plan-3:feedback', revisionId: 'rev-plan-3', role: 'user', text: '改成不连微信，三人各自导出 CSV 在电脑上离线合并，并加轻量重复检查' },
    ],
    tokenSavings: {
      lastPlan: {
        kind: 'reuse',
        headline: '复用现成插件预计省下 ~18,400 Tokens',
        badge: '复用 1 块',
        desc: '现成能力直接复用，最后补最后一块薄能力即可。',
        mathTitle: '怎么算的？',
        mathItems: ['复用 1 个现成插件包'],
      },
    },
    workspaceId: 'ws-1',
    workspaces: [{ workspaceId: 'ws-1', title: '家庭账本工作区' }],
    workspacePhase: 'ready',
    bootstrapLoaded: true,
    followupText: '',
    followupPending: false,
    busy: null,
    error: '',
    notice: '',
    ...overrides,
  };
}

const noopController = (overrides = {}) => ({
  openTask: () => Promise.resolve(true),
  showHome: () => Promise.resolve(true),
  showCommunity: () => true,
  showHistory: () => Promise.resolve(true),
  setFollowup: () => {},
  submitFollowup: () => Promise.resolve(true),
  completeHybridPlan: () => Promise.resolve(true),
  runCurrentPlan: () => Promise.resolve(true),
  startCreation: () => Promise.resolve(true),
  cancel: () => {},
  ...overrides,
});

test('1-screen single-protagonist card places goal, hero, 4-dim diff, Lego blocks, workflow and caveats above dock and folds provenance', () => {
  const ExperienceView = createExperienceView(reactMock);
  const state = makeSamePluginCsvState({
    planQaHistory: [
      { action: 'answer', question: 'dsh-bookkeeping 收费吗？', reply: '开源免费，无需额外订阅。' },
      { action: 'answer', question: 'CSV 编码有要求吗？', reply: '推荐 UTF-8 编码，GBK 可在导入步骤转换。' },
    ],
    planExchange: { action: 'answer', question: 'CSV 编码有要求吗？', reply: '推荐 UTF-8 编码，GBK 可在导入步骤转换。' },
  });
  const tree = ExperienceView({
    state,
    controller: noopController(),
    busy: false,
    modelReady: true,
    copyText: () => {},
    sections: { searchEvidence: { type: 'div', props: { className: 'pf_search_details' }, children: ['搜索证据'] } },
  });

  const all = flatten(tree);
  const idx = predicate => all.findIndex(node => typeof node === 'object' && predicate(node));

  const goalIdx = idx(n => hasClass(n, 'pf8_goal_bar'));
  const heroIdx = idx(n => hasClass(n, 'pf8_plan_hero'));
  const diffIdx = idx(n => hasClass(n, 'pf8_diff'));
  const fitIdx = idx(n => hasClass(n, 'pf8_fit_wrap'));
  const howIdx = idx(n => hasClass(n, 'pf8_how_box'));
  const caveatIdx = idx(n => hasClass(n, 'pf8_caveat_box'));
  const qaIdx = idx(n => hasClass(n, 'pf8_answer'));
  const turnIdx = idx(n => hasClass(n, 'pf8_turn'));
  const actsIdx = idx(n => hasClass(n, 'pf8_dock_footer'));
  const foldIdx = idx(n => hasClass(n, 'pf8_prov_fold'));
  const signIdx = idx(n => hasClass(n, 'pf8_sign'));

  assert.ok(goalIdx > -1 && heroIdx > goalIdx);
  assert.ok(diffIdx > heroIdx && fitIdx > diffIdx, '4-dim diff sits directly between verdict hero and Lego composition');
  assert.ok(howIdx > fitIdx && caveatIdx > howIdx);
  assert.ok(qaIdx > caveatIdx && turnIdx > qaIdx && actsIdx > turnIdx);
  assert.ok(foldIdx > actsIdx && signIdx > foldIdx, 'Unified provenance fold sits below primary decision dock');

  // Sequential human version switcher hides internal understand jumps (rev 5 -> 第 3 版 / 共 3 版)
  const verSelect = findNode(tree, n => hasClass(n, 'pf8_ver_select'));
  assert.ok(verSelect, 'Sequential version selector is rendered');
  const optionTexts = findNodes(verSelect, n => n.type === 'option').map(textContent);
  assert.deepEqual(optionTexts.map(s => s.startsWith('第 ')), [true, true, true]);
  assert.equal(verSelect.props.value, 'rev-plan-3');
  assert.match(optionTexts[2], /^第 3 版 · 复用 dsh-bookkeeping/);
  assert.doesNotMatch(optionTexts.join(' '), /版本 5|需求理解/);

  // 4-dim diff surfaces same-plugin workflow shift + multi-Q&A coexists without evicting diff!
  const diffNode = all[diffIdx];
  const diffText = textContent(diffNode);
  assert.match(diffText, /继续复用 dsh-bookkeeping/);
  assert.match(diffText, /\+ 待补缺口：本地 CSV 离线合并、轻量级重复流水检查/);
  assert.match(diffText, /− 去掉缺口：微信多端同步入口/);
  assert.match(diffText, /已取消限制：支持微信随手记/);
  assert.match(diffText, /保留条件：保留月度分类统计/);

  const qaText = textContent(all[qaIdx]);
  assert.match(qaText, /就地解答 · 方案未改动/);
  assert.match(qaText, /推荐 UTF-8 编码/);
  assert.match(qaText, /查看本版早先问答（1 条）/);
  assert.match(qaText, /开源免费/);

  // Plural gap copy & stripped boilerplate caveat & sanitized owner prose
  const fullText = textContent(tree);
  assert.doesNotMatch(fullText, /交由 create 集成/);
  assert.doesNotMatch(fullText, /建议方案需在工作区实际核验/);
  assert.match(textContent(all[caveatIdx]), /CSV 表头列名/);
  assert.doesNotMatch(fullText, /补最后一块薄能力/);
  assert.match(fullText, /只补缺失的 2 块能力|复用现成插件，再补齐 2 项缺失能力/);

  // Benign author-incompatible note is folded inside provenance, NEVER rendered as a top warning banner!
  assert.equal(findNode(tree, n => hasClass(n, 'pf8_warn_note')), undefined);
  assert.match(textContent(all[foldIdx]), /另有 1 个候选已判为和当前宿主不兼容/);

  // Calm 3D stack on plan card: zero infinite loop classes
  assert.equal(findNode(tree, n => typeof n.props?.className === 'string' && n.props.className.includes('iso-loop-')), undefined);
});

test('undone, restored and switched views render calm restore bar instead of replaying old "方案已更新" diff', () => {
  const ExperienceView = createExperienceView(reactMock);
  for (const kind of ['undone', 'restored', 'switched']) {
    const tree = ExperienceView({
      state: makeSamePluginCsvState({
        revisionId: 'rev-plan-2',
        planVersion: 2,
        transitionKind: kind,
        transitionMeta: { fromRevisionId: 'rev-plan-3', reply: '已按要求去掉重复检查，回到第 2 版。' },
      }),
      controller: noopController(),
      busy: false,
      modelReady: true,
      copyText: () => {},
    });
    assert.equal(findNode(tree, n => hasClass(n, 'pf8_diff')), undefined);
    const restoreBar = findNode(tree, n => hasClass(n, 'pf8_restore_bar'));
    assert.ok(restoreBar, `Expected calm restore bar for transitionKind=${kind}`);
    assert.match(textContent(restoreBar), /↩ 已回到第 2 版方案/);
    assert.ok(findNode(restoreBar, n => n.type === 'button' && textContent(n) === '撤销恢复'));
  }
});

test('zero-jump typing keeps diff, Q&A bubble and action dock mounted and Enter/Shift+Enter/IME behave accurately', () => {
  let submitted = 0;
  const ExperienceView = createExperienceView(reactMock);
  const renderTree = followupText => ExperienceView({
    state: makeSamePluginCsvState({
      followupText,
      planQaHistory: [{ action: 'answer', question: '免费吗？', reply: '免费。' }],
    }),
    controller: noopController({
      submitFollowup: () => { submitted += 1; return Promise.resolve(true); },
    }),
    busy: false,
    modelReady: true,
    copyText: () => {},
  });

  const idleTree = renderTree('');
  assert.ok(findNode(idleTree, n => hasClass(n, 'pf8_diff')));
  assert.ok(findNode(idleTree, n => hasClass(n, 'pf8_answer')));
  const idlePrimary = findNode(idleTree, n => hasClass(n, 'pfv_primary'));
  assert.ok(idlePrimary);
  assert.equal(Boolean(idlePrimary.props.disabled), false);

  // Type draft -> .pf8_diff, .pf8_answer, and .pf8_dock_footer ALL stay mounted (0 unmount jump), primary button disabled
  const typingTree = renderTree('把分类统计改成按周');
  assert.ok(findNode(typingTree, n => hasClass(n, 'pf8_diff')), '.pf8_diff must remain mounted while typing');
  assert.ok(findNode(typingTree, n => hasClass(n, 'pf8_answer')), '.pf8_answer must remain mounted while typing');
  const typingPrimary = findNode(typingTree, n => hasClass(n, 'pfv_primary'));
  assert.ok(typingPrimary, 'action dock must remain mounted while typing');
  assert.equal(typingPrimary.props.disabled, true);
  assert.doesNotMatch(v8Css, /pf8_turn\[data-editing\]\s*~\s*\.pf8_acts/);

  const textarea = findNode(typingTree, n => n.type === 'textarea' && n.props.id === 'pfv_followup_input');
  const fireKey = extra => {
    let prevented = false;
    textarea.props.onKeyDown({
      key: 'Enter',
      shiftKey: false,
      altKey: false,
      isComposing: false,
      nativeEvent: { isComposing: false },
      preventDefault: () => { prevented = true; },
      currentTarget: { form: { requestSubmit: () => { submitted += 1; } } },
      ...extra,
    });
    return prevented;
  };

  // Shift+Enter inserts newline without submitting
  assert.equal(fireKey({ shiftKey: true }), false);
  assert.equal(submitted, 0);

  // IME composing Enter does NOT submit
  assert.equal(fireKey({ isComposing: true }), false);
  assert.equal(fireKey({ nativeEvent: { isComposing: true } }), false);
  assert.equal(submitted, 0);

  // Plain Enter DOES submit directly
  assert.equal(fireKey({}), true);
  assert.equal(submitted, 1);
});

test('3-beat stageOnly controller flow handles answer, confirm, fast restore, revise+receipt, late-stop resync and Undo execution guard', async () => {
  const calls = [];
  let refineResponder = null;
  let recommendResponder = null;
  let cancelTurnPayload = { stopped: true };
  let openWorkflow = null;

  const baseWorkflow = {
    stage: 'plan',
    taskId: 'task-1',
    revisionId: 'rev-2',
    revisionNumber: 2,
    planVersion: 2,
    request: '三人记账',
    intent: {
      goal: '三人记账与月度分类汇总',
      input: '日常流水',
      output: '月度报表',
      constraints: ['三人分账'],
      capabilities: ['记账'],
      queries: ['bookkeeping'],
    },
    candidates: [{ id: 'c1', name: 'dsh-bookkeeping', capabilities: ['记账'] }],
    plan: {
      kind: 'single',
      title: '用 dsh-bookkeeping 记录三人账本',
      rationale: '现成插件即可满足',
      pluginIds: ['c1'],
      steps: [{ capability: '记账', owner: 'c1', action: '记账', input: '流水', output: '报表' }],
      limits: [],
    },
    revisions: [
      { revisionId: 'rev-1', revisionNumber: 1, stage: 'plan', title: '初版方案' },
      { revisionId: 'rev-2', revisionNumber: 2, parentRevisionId: 'rev-1', stage: 'plan', title: '用 dsh-bookkeeping 记录三人账本' },
    ],
    executions: [
      { attemptId: 'att-1', requestId: 'req-1', taskId: 'task-1', revisionId: 'rev-1', workspaceId: 'ws-1', sessionId: 'sess-1', kind: 'use', provenance: 'local', status: 'submitted' },
    ],
  };
  openWorkflow = baseWorkflow;

  let executeCount = 0;
  const ctx = {
    workspaces: { list: { getSnapshot: () => ({ phase: 'ready', items: [{ workspaceId: 'ws-1', title: '默认工作区' }] }), subscribe: () => () => {} } },
    sessions: { list: { subscribe: () => () => {} } },
    uiSession: { sessionStatus: { getSnapshot: () => ({}) } },
  };

  const mockFetch = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ url, body });
    if (url.endsWith('/bootstrap')) {
      return { ok: true, json: async () => ({ model: { configured: true, label: 'DeepSeek' }, hostVersion: '0.2.0', workflow: baseWorkflow, history: [], historyTotal: 1 }) };
    }
    if (url.endsWith('/refine')) return refineResponder(body, init);
    if (url.endsWith('/recommend')) return recommendResponder(body, init);
    if (url.endsWith('/cancel-turn')) return { ok: true, json: async () => cancelTurnPayload };
    if (url.endsWith('/history')) return { ok: true, json: async () => ({ workflow: openWorkflow, history: [], historyTotal: 1 }) };
    if (url.endsWith('/open')) {
      const targetRev = body.revisionId || openWorkflow.revisionId;
      return { ok: true, json: async () => ({ workflow: { ...openWorkflow, revisionId: targetRev }, history: [], historyTotal: 1 }) };
    }
    throw new Error('Unexpected URL: ' + url);
  };

  const storageMap = new Map();
  const draftStorage = {
    getItem: k => storageMap.get(k) ?? null,
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: k => storageMap.delete(k),
  };

  const controller = createFinderController(ctx, {
    fetch: mockFetch,
    draftStorage,
    executeInWorkspace: async () => { executeCount += 1; return { dispose() {}, cancel: async () => true }; },
  });
  await controller.bootstrap();

  // 1) Multi-Q&A appends to planQaHistory with stageOnly: true and 0 /recommend calls
  refineResponder = async body => {
    assert.equal(body.stageOnly, true);
    assert.equal(body.inline, true);
    return {
      ok: true,
      json: async () => ({
        workflow: baseWorkflow,
        history: [],
        historyTotal: 1,
        exchange: { action: 'answer', question: body.feedback, reply: '支持导出 CSV。' },
      }),
    };
  };
  controller.setFollowup('支持导出吗？');
  assert.equal(await controller.submitFollowup(), true);
  assert.equal(controller.getSnapshot().followupText, '');
  assert.equal(controller.getSnapshot().planQaHistory.length, 1);

  refineResponder = async body => ({
    ok: true,
    json: async () => ({
      workflow: baseWorkflow,
      history: [],
      historyTotal: 1,
      exchange: { action: 'answer', question: body.feedback, reply: '完全离线保存。' },
    }),
  });
  controller.setFollowup('数据存哪？');
  assert.equal(await controller.submitFollowup(), true);
  assert.equal(controller.getSnapshot().planQaHistory.length, 2);
  assert.equal(calls.filter(c => c.url.endsWith('/recommend')).length, 0);

  // 2) Natural-language 'confirm' increments pendingConfirmRequest with 0 /recommend calls
  const beforeConfirm = controller.getSnapshot().pendingConfirmRequest;
  refineResponder = async body => ({
    ok: true,
    json: async () => ({
      workflow: baseWorkflow,
      history: [],
      historyTotal: 1,
      exchange: { action: 'confirm', question: body.feedback, reply: '好的，请确认执行。' },
    }),
  });
  controller.setFollowup('可以，就按这个方案来。');
  assert.equal(await controller.submitFollowup(), true);
  assert.equal(controller.getSnapshot().followupText, '');
  assert.equal(controller.getSnapshot().pendingConfirmRequest, beforeConfirm + 1);

  // 3) Fast 'restore' (needsRecommend: false) switches revision in 1 hop with transitionKind: 'restored' and 0 /recommend calls
  refineResponder = async body => ({
    ok: true,
    json: async () => ({
      workflow: { ...baseWorkflow, revisionId: 'rev-1', revisionNumber: 1, planVersion: 1 },
      history: [],
      historyTotal: 1,
      exchange: { action: 'restore', needsRecommend: false, fromRevisionId: 'rev-2', targetRevisionId: 'rev-1', restoredPlanVersion: 1, question: body.feedback, reply: '已回到第 1 版。' },
    }),
  });
  controller.setFollowup('还是回到第一版吧');
  assert.equal(await controller.submitFollowup(), true);
  await new Promise(r => setTimeout(r, 15));
  assert.equal(controller.getSnapshot().revisionId, 'rev-1');
  assert.equal(controller.getSnapshot().transitionKind, 'restored');
  assert.equal(executeCount, 0, 'stayOnPlanCard must prevent resumeSavedExecution from hijacking restore/Undo!');

  // 4) Staged 'restore' + delta (needsRecommend: true) publishes Beat 1 turnReceipt and passes baseRevisionId + stagedIntent + excludedPackages to /recommend
  const stagedIntent = {
    goal: '恢复三人记账并保留月度分类统计',
    input: '流水',
    output: '月度分类统计',
    constraints: ['保留月度分类统计'],
    capabilities: ['记账', '分类统计'],
    queries: ['bookkeeping'],
  };
  let observedReceiptDuringRecommend = null;
  refineResponder = async () => ({
    ok: true,
    json: async () => ({
      workflow: { ...baseWorkflow, revisionId: 'rev-1', planVersion: 1 },
      history: [],
      historyTotal: 1,
      exchange: {
        action: 'restore',
        needsRecommend: true,
        baseRevisionId: 'rev-2',
        basePlanVersion: 2,
        basePlanTitle: '用 dsh-bookkeeping 记录三人账本',
        stagedIntent,
        excludedPackages: ['bad-pkg'],
        reply: '已从第 2 版恢复并保留月度统计。',
      },
    }),
  });
  recommendResponder = async body => {
    observedReceiptDuringRecommend = controller.getSnapshot().turnReceipt;
    assert.equal(body.revisionId, 'rev-2');
    assert.equal(body.feedbackText, '恢复第二版但排除 bad-pkg');
    assert.deepEqual(body.excludedPackages, ['bad-pkg']);
    assert.equal(body.intent.goal, stagedIntent.goal);
    return {
      ok: true,
      json: async () => ({
        workflow: { ...baseWorkflow, revisionId: 'rev-3', revisionNumber: 3, planVersion: 3, intent: stagedIntent },
        history: [],
        historyTotal: 1,
      }),
    };
  };
  controller.setFollowup('恢复第二版但排除 bad-pkg');
  assert.equal(await controller.submitFollowup(), true);
  assert.equal(observedReceiptDuringRecommend?.goal, stagedIntent.goal);
  assert.equal(observedReceiptDuringRecommend?.basePlanVersion, 2);
  assert.equal(controller.getSnapshot().revisionId, 'rev-3');
  assert.equal(controller.getSnapshot().transitionKind, 'updated');
  assert.equal(controller.getSnapshot().turnReceipt, null);

  // 5) Late Stop race ({ stopped: false }) reads the active revision via /history so client never gets stuck on stale revisionId
  cancelTurnPayload = { stopped: false };
  openWorkflow = { ...baseWorkflow, revisionId: 'rev-4', revisionNumber: 4, planVersion: 4 };
  let releaseRecommend;
  refineResponder = async () => ({
    ok: true,
    json: async () => ({
      workflow: { ...baseWorkflow, revisionId: 'rev-3', planVersion: 3 },
      history: [],
      historyTotal: 1,
      exchange: { action: 'revise', needsRecommend: true, baseRevisionId: 'rev-3', stagedIntent, reply: '正在更新' },
    }),
  });
  recommendResponder = () => new Promise(resolve => { releaseRecommend = resolve; });
  controller.setFollowup('再加一个导出步骤');
  const pendingTurn = controller.submitFollowup();
  await new Promise(r => setTimeout(r, 15));

  // Verify Beat 0/1 UI dims old plan with .is_stale_preview while waiting
  const ExperienceView = createExperienceView(reactMock);
  const waitTree = ExperienceView({ state: controller.getSnapshot(), controller, busy: true, modelReady: true, copyText: () => {} });
  assert.ok(findNode(waitTree, n => hasClass(n, 'is_stale_preview')));
  assert.ok(findNode(waitTree, n => hasClass(n, 'pf8_beat1_receipt')));

  controller.cancel();
  releaseRecommend?.({ ok: true, json: async () => ({}) });
  await pendingTurn;
  await new Promise(r => setTimeout(r, 25));
  assert.equal(controller.getSnapshot().revisionId, 'rev-4', 'Late stop ({ stopped: false }) auto-resynced to committed rev-4');
  assert.ok(calls.at(-1).url.endsWith('/history'));
  assert.match(controller.getSnapshot().notice, /已同步当前保存的方案/);

  controller.close();
});

test('ConfirmDialog formats plugins in human language and folds 40-char commit SHA & repo URL into disclosure', () => {
  const formatted = formatConfirmationPlugin({
    name: 'dsh-bookkeeping',
    title: '记账核心',
    install: {
      type: 'git',
      packageName: '@oxmumu3/dsh-bookkeeping',
      version: '1.4.2',
      commit: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
      spec: 'git+https://github.com/example/dsh-bookkeeping.git#a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
    },
    repository: 'https://github.com/example/dsh-bookkeeping',
  }, '待安装');
  assert.equal(formatted.summary, '记账核心 (@oxmumu3/dsh-bookkeeping) · v1.4.2 · 待安装');
  assert.doesNotMatch(formatted.summary, /a1b2c3d4e5f6a1b2c3d4e5f6/);
  assert.match(formatted.detail, /a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2/);

  const ConfirmDialog = createConfirmDialog(reactMock);
  const dlg = ConfirmDialog({
    modal: {
      title: '准备补齐并使用方案',
      body: '请确认执行范围：',
      facts: [
        { label: '复用插件 1', value: formatted.summary, detail: formatted.detail },
        { label: '待补缺口', value: '本地 CSV 离线合并 · 轻量级重复流水检查' },
      ],
      confirmLabel: '确认并开始',
      onConfirm: () => {},
    },
    workspaceId: 'ws-1',
    workspaces: [{ workspaceId: 'ws-1', title: '家庭账本工作区' }],
    onSelectWorkspace: () => {},
    onDismiss: () => {},
  });
  const detailFold = findNode(dlg, n => n.type === 'details' && hasClass(n, 'pf_modal_fact_more'));
  assert.ok(detailFold && !detailFold.props.open, '40-char SHA & repo URL stay folded by default in ConfirmDialog');
  assert.ok(findNode(dlg, n => n.type === 'button' && textContent(n) === '先不执行'));
});

test('HomeView renders Cobalt Blue brick for single/combo plans and protects history rows from trailing understand revisions', () => {
  const HomeView = createHomeView(reactMock);
  const tree = HomeView({
    state: {
      plan: { kind: 'combo', title: '两块现成插件组合', pluginIds: ['a', 'b'], steps: [], limits: [] },
      taskId: 't-combo',
      request: '合并报表',
      homeRequest: '',
      installedPlugins: [],
      history: [
        {
          taskId: 't-hist',
          request: '多人记账',
          stage: 'understand',
          planKind: null,
          latestPlanKind: 'hybrid',
          latestPlanTitle: '复用记账核心并补齐 CSV 导入',
          latestPlanRevisionId: 'rev-good-plan',
          latestRevisionId: 'rev-trailing-understand',
        },
      ],
      historyTotal: 1,
    },
    controller: noopController(),
    busy: false,
    modelReady: true,
    locked: false,
    homeInput: { current: null },
    shortcut: () => {},
    featured: [],
  });
  const txt = textContent(tree);
  assert.doesNotMatch(txt, /还没给方案/, 'History row with latestPlanKind must never degrade to 还没给方案');
  assert.match(txt, /复用记账核心并补齐 CSV 导入/);
  assert.match(txt, /给了解法：复用并补缺/);

  assert.equal(sanitizeOwnerProse('其余部分交由 create 集成处理'), '其余部分由创造模式补齐处理');
});

test('DESIGN.md design-guard static check passes across all owned frontend source files', async () => {
  const files = [
    'src/v8-plan-view.js',
    'src/v8-home-view.js',
    'src/v8-history-view.js',
    'src/v8-style.js',
    'src/v8-lego.js',
    'src/v8-menu.js',
    'src/experience-view.js',
    'src/execution-preparation.js',
  ];
  for (const rel of files) {
    const src = await fs.readFile(new URL(`../${rel}`, import.meta.url), 'utf8');
    assert.doesNotMatch(src, /text-transform\s*:\s*uppercase/i, `Forbidden uppercase in ${rel}`);
    assert.doesNotMatch(src, /账本与算法/, `Forbidden internal metaphor leak in ${rel}`);
    if (rel !== 'src/v8-style.js') {
      assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b/, `Forbidden raw hex color in ${rel}`);
    } else {
      // Only legacy host-alias fallbacks (--dsw-alias-*, #...) exist around lines 272-281; zero new raw hex allowed
      const stripped = src.replace(/var\(--dsw-alias-[^)]+\)/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      assert.doesNotMatch(stripped, /#[0-9a-fA-F]{3,8}\b/, 'Forbidden raw hex color outside host alias fallbacks in src/v8-style.js');
    }
  }
});

test('clicking 补齐并使用 -> Confirm renders inline dock progress + timer + live milestones + 停止, cancels cleanly via X-Finder-Turn, and surfaces inline error + 重试 on failure', async () => {
  let creationStartGate = null;
  let creationUpdateGate = null;
  const seenTurns = [];
  const cancelledTurns = [];
  let failCreationStart = false;
  let completeAttempts = 0;

  const hybridWorkflow = {
    stage: 'plan',
    taskId: 'task-hyb',
    revisionId: 'rev-h1',
    revisionNumber: 1,
    planVersion: 1,
    request: '一家人微信记账并区分记账人',
    intent: {
      goal: '三人家庭账本记录并区分记账人',
      input: '日常消费消息',
      output: '按成员区分的家庭月报',
      constraints: ['区分记账人'],
      capabilities: ['记账核心', '家庭成员消息接待', '区分记账人'],
      queries: ['family bookkeeping'],
    },
    candidates: [
      { id: 'c-book', name: 'dsh-bookkeeping', capabilities: ['记账核心'], install: { spec: 'dsh-bookkeeping@1.4.2', version: '1.4.2' } },
      { id: 'c-fam', name: '@oxmumu3/dsh-family-assistant', capabilities: ['家庭成员消息接待'], install: { spec: '@oxmumu3/dsh-family-assistant@0.5.0', version: '0.5.0' } },
    ],
    plan: {
      kind: 'hybrid',
      title: '复用现成插件，再补齐 1 项缺失能力',
      rationale: '现成记账与家庭助手可用，只补区分记账人。',
      pluginIds: ['c-book', 'c-fam'],
      gaps: [{ capability: '区分记账人', reason: '需按发送者身份写入成员标签' }],
      steps: [
        { capability: '家庭成员消息接待', owner: 'c-fam', sourceCapability: '家庭成员消息接待', action: '接收消息', input: '消息', output: '文本' },
        { capability: '区分记账人', owner: 'create', sourceCapability: null, action: '绑定成员标签', input: '文本', output: '带成员流水' },
        { capability: '记账核心', owner: 'c-book', sourceCapability: '记账核心', action: '写入账本', input: '带成员流水', output: '家庭月报' },
      ],
      limits: [],
    },
    revisions: [{ revisionId: 'rev-h1', revisionNumber: 1, stage: 'plan', title: '复用现成插件，再补齐 1 项缺失能力' }],
  };

  const blueprint = Object.fromEntries(
    ['name', 'purpose', 'workflow', 'inputs', 'outputs', 'ui', 'data', 'tools', 'runtime', 'scope', 'acceptance']
      .map(k => [k, '补齐区分记账人']),
  );

  const ctx = {
    workspaces: {
      list: {
        getSnapshot: () => ({ phase: 'ready', items: [{ workspaceId: 'ws-fam', title: '家庭工作区', sessionIds: ['s0'] }] }),
        subscribe: () => () => {},
      },
    },
    sessions: {
      list: {
        getSnapshot: () => ({ phase: 'ready', ids: ['s0'], byId: { s0: { id: 's0', retainedBy: { mainView: 1 } } } }),
        subscribe: () => () => {},
      },
    },
    uiSession: { sessionStatus: { getSnapshot: () => ({}) } },
  };

  let currentWf = hybridWorkflow;
  let execStarted = 0;
  const mockFetch = async (url, init = {}) => {
    const endpointName = url.split('/').at(-1);
    const turnHeader = init.headers?.['X-Finder-Turn'] || '';
    if (endpointName === 'bootstrap') {
      return { ok: true, json: async () => ({ model: { configured: true, label: 'DeepSeek' }, hostVersion: '0.3.0-rc.4', workflow: currentWf, history: [], historyTotal: 1 }) };
    }
    if (endpointName === 'cancel-turn') {
      const body = JSON.parse(init.body);
      cancelledTurns.push(body.turnId);
      return { ok: true, json: async () => ({ stopped: true }) };
    }
    if (endpointName === 'creation-start') {
      completeAttempts += 1;
      seenTurns.push({ endpointName, turnHeader });
      if (failCreationStart) {
        return { ok: false, json: async () => ({ error: { code: 'MODEL_TIMEOUT', message: '补齐蓝图生成超时，未改动任何插件，可直接重试。' } }) };
      }
      if (creationStartGate) await creationStartGate.promise;
      currentWf = {
        ...currentWf,
        revisionId: 'rev-h2',
        creation: { status: 'draft', contentHash: 'h-bp', trigger: { kind: 'hybrid-completion', reason: '保留现成能力' }, blueprint, questions: [], answers: [], assumptions: [], supply: { status: 'current' } },
      };
      return { ok: true, json: async () => ({ workflow: currentWf, history: [], historyTotal: 1 }) };
    }
    if (endpointName === 'creation-update') {
      seenTurns.push({ endpointName, turnHeader });
      if (creationUpdateGate) await creationUpdateGate.promise;
      currentWf = {
        ...currentWf,
        revisionId: 'rev-h3',
        creation: { ...currentWf.creation, status: 'ready', supply: { status: 'current' } },
      };
      return { ok: true, json: async () => ({ workflow: currentWf, history: [], historyTotal: 1 }) };
    }
    if (endpointName === 'execution-claim') {
      const body = JSON.parse(init.body);
      return {
        ok: true,
        json: async () => ({
          claim: 'acquired',
          attempt: { ...body, attemptId: 'att-h1', requestId: 'req-h1', status: 'claimed', provenance: 'local', sessionId: null, prompt: '补齐并执行' },
          workflow: currentWf,
        }),
      };
    }
    throw new Error('Unexpected fetch: ' + url);
  };

  const progressFetch = async () => ({
    ok: true,
    json: async () => ({ events: [{ seq: 1, text: '正在根据缺口整理补齐蓝图…' }] }),
  });

  const controller = createFinderController(ctx, {
    fetch: mockFetch,
    progressFetch,
    waitForExecutionUI: async () => {},
    executeInWorkspace: async () => { execStarted += 1; return { dispose() {}, cancel: async () => true, completion: new Promise(() => {}) }; },
  });
  await controller.bootstrap();
  controller.showFind();

  const ExperienceView = createExperienceView(reactMock);
  let capturedConfirmSpec = null;
  const renderDock = () => {
    const snap = controller.getSnapshot();
    const busy = snap.busy !== null || snap.searching === true || snap.followupPending === true || Boolean(snap.actionPending);
    return ExperienceView({
      state: snap,
      controller,
      busy,
      modelReady: true,
      copyText: () => {},
      onRequestConfirm: spec => { capturedConfirmSpec = spec; },
    });
  };

  // (a) Click 补齐并使用 -> opens ConfirmDialog -> click Confirm -> immediately renders inline dock progress + timer + [停止]!
  const initialTree = renderDock();
  const primaryBtn = findNode(initialTree, n => n.type === 'button' && textContent(n) === '补齐并使用');
  assert.ok(primaryBtn && !primaryBtn.props.disabled);
  primaryBtn.props.onClick();
  assert.ok(capturedConfirmSpec, 'ConfirmDialog spec requested');

  let resolveStart;
  creationStartGate = { promise: new Promise(r => { resolveStart = r; }) };
  const inFlightPromise = capturedConfirmSpec.onConfirm();
  await new Promise(r => setTimeout(r, 15));

  assert.equal(controller.getSnapshot().busy, 'creation-start');
  assert.equal(controller.getSnapshot().view, 'find', 'Stays on Single-Protagonist Plan Card during Step 1/2 instead of stranding status off-screen');
  assert.ok(seenTurns[0]?.turnHeader.length >= 16, 'creation-start sends X-Finder-Turn header for backend cancellation');

  const waitingDockTree = renderDock();
  const dockFooter = findNode(waitingDockTree, n => hasClass(n, 'pf8_dock_footer'));
  assert.ok(dockFooter, 'Bottom Action Dock is mounted');
  const dockStatus = findNode(dockFooter, n => hasClass(n, 'pf8_dock_status'));
  assert.ok(dockStatus, 'Inline progress card renders directly inside .pf8_dock_footer');
  assert.match(textContent(dockStatus), /正在整理待补缺口的创建蓝图（第 1\/2 步）/);
  assert.match(textContent(dockStatus), /已等待 \d+ 秒/);
  const stopBtn = findNode(dockStatus, n => n.type === 'button' && textContent(n) === '停止');
  assert.ok(stopBtn, 'Real [停止] button is rendered right inside .pf8_dock_status');
  assert.equal(findNode(waitingDockTree, n => hasClass(n, 'pfv_progress')), undefined, 'No duplicate off-screen top statusLine');

  // (b) Clicking [停止] inside the dock sends /cancel-turn, aborts cleanly, and immediately re-enables [补齐并使用]!
  stopBtn.props.onClick();
  resolveStart();
  assert.equal(await inFlightPromise, false);
  await new Promise(r => setTimeout(r, 20));

  assert.deepEqual(cancelledTurns, [seenTurns[0].turnHeader], 'Stop sent exact turnId to /cancel-turn');
  assert.equal(controller.getSnapshot().busy, null);
  assert.equal(controller.getSnapshot().actionPending, '');
  const afterStopTree = renderDock();
  const reenabledBtn = findNode(afterStopTree, n => n.type === 'button' && textContent(n) === '补齐并使用');
  assert.ok(reenabledBtn && !reenabledBtn.props.disabled, '[补齐并使用] immediately re-enables after Stop');
  const dockNotice = findNode(afterStopTree, n => hasClass(n, 'pf8_dock_notice'));
  assert.ok(dockNotice && /已停止准备/.test(textContent(dockNotice)));
  assert.equal(findNode(afterStopTree, n => hasClass(n, 'pf8_stop_note')), undefined, 'Post-stop dock notice renders only once inside .pf8_dock_footer');

  // (c) Simulated failure renders plain-Chinese error + [重试] right inside .pf8_dock_footer with zero stuck disabled button!
  creationStartGate = null;
  failCreationStart = true;
  assert.equal(await controller.completeHybridPlan(), false);
  const failedTree = renderDock();
  const failedFooter = findNode(failedTree, n => hasClass(n, 'pf8_dock_footer'));
  const dockErr = findNode(failedFooter, n => hasClass(n, 'pf8_dock_error'));
  assert.ok(dockErr, 'Failure renders .pf8_dock_error directly inside .pf8_dock_footer');
  assert.match(textContent(dockErr), /补齐蓝图生成超时/);
  const retryBtn = findNode(dockErr, n => n.type === 'button' && textContent(n) === '重试');
  assert.ok(retryBtn && !retryBtn.props.disabled, 'Inline [重试] button is enabled inside the dock');
  const btnAfterFail = findNode(failedFooter, n => n.type === 'button' && textContent(n) === '补齐并使用');
  assert.ok(btnAfterFail && !btnAfterFail.props.disabled, '[补齐并使用] is never stuck grey/disabled after failure');

  // Clicking [重试] recovers through Step 1 -> Step 2 (with X-Finder-Turn) -> startExecution!
  failCreationStart = false;
  let resolveUpdate;
  creationUpdateGate = { promise: new Promise(r => { resolveUpdate = r; }) };
  const retryPromise = retryBtn.props.onClick();
  await new Promise(r => setTimeout(r, 20));
  assert.equal(controller.getSnapshot().busy, 'creation-update');
  const step2Dock = findNode(renderDock(), n => hasClass(n, 'pf8_dock_status'));
  assert.match(textContent(step2Dock), /正在核对现成插件与补齐范围（第 2\/2 步）/);
  assert.ok(seenTurns.find(t => t.endpointName === 'creation-update')?.turnHeader.length >= 16);

  resolveUpdate();
  assert.equal(await retryPromise, true);
  assert.equal(execStarted, 1);

  controller.close();
});

test('single-candidate HTTP 404 demotes into provenance fold on valid plans, ConfirmDialog focuses 先不执行, and CSS prevents 1. / 之前 vertical wrap', () => {
  const ExperienceView = createExperienceView(reactMock);

  // 1. Single candidate HTTP 404 on a valid matched plan -> no top .pf8_warn_note, tucked into .pf8_prov_fold
  const validWith404 = ExperienceView({
    state: makeSamePluginCsvState({
      discovery: {
        searchedAt: '2026-12-20T05:00:00Z',
        sources: [{ id: 'market', title: '社区目录', status: 'live', total: 42 }],
        coverage: { total: 42, matched: 5, inspected: 4, returned: 4, uninspected: 0, excludedReasons: { 'author-missing': 1 } },
        sourceCoverage: [{ id: 'market', status: 'live', total: 42, matched: 5, inspected: 4, returned: 4, uninspected: 0 }],
      },
    }),
    controller: noopController(),
    busy: false,
    modelReady: true,
    sections: {},
  });
  assert.equal(findNode(validWith404, n => hasClass(n, 'pf8_warn_note')), undefined, 'Single-candidate HTTP 404 must not show top amber banner above valid plan');
  const fold404 = findNode(validWith404, n => n.type === 'details' && hasClass(n, 'pf8_prov_fold'));
  assert.ok(fold404);
  assert.match(textContent(fold404), /HTTP 404/);

  // 2. When the plan is an uncertain gap (0 matched plan), HTTP 404 MUST remain a visible top warning!
  const gapWith404 = ExperienceView({
    state: makeSamePluginCsvState({
      plan: { kind: 'gap', title: '暂未找到现成插件', rationale: '候选资料无法读取', pluginIds: [], steps: [], limits: [] },
      candidates: [],
      discovery: {
        searchedAt: '2026-12-20T05:00:00Z',
        sources: [{ id: 'market', title: '社区目录', status: 'live', total: 42 }],
        coverage: { total: 42, matched: 1, inspected: 0, returned: 0, uninspected: 0, excludedReasons: { 'author-missing': 1 } },
      },
    }),
    controller: noopController(),
    busy: false,
    modelReady: true,
    sections: {},
  });
  const gapText = textContent(gapWith404);
  assert.match(gapText, /这次没查完，先不给你结论/, 'Gap plan with HTTP 404 renders incomplete card rather than burying failure');
  assert.match(gapText, /HTTP 404/);
  assert.ok(findNode(gapWith404, n => n.type === 'button' && textContent(n) === '重试查找'));

  // 2b. Genuine index-source failure on a valid plan still keeps top .pf8_warn_note visible
  const sourceFailedValid = ExperienceView({
    state: makeSamePluginCsvState({
      discovery: {
        searchedAt: '2026-12-20T05:00:00Z',
        sources: [{ id: 'market', title: '社区目录', status: 'failed', error: 'timeout' }],
      },
    }),
    controller: noopController(),
    busy: false,
    modelReady: true,
    sections: {},
  });
  const topWarnFailed = findNode(sourceFailedValid, n => hasClass(n, 'pf8_warn_note'));
  assert.ok(topWarnFailed, 'Genuine index-source failure keeps visible top .pf8_warn_note');
  assert.match(textContent(topWarnFailed), /部分来源尚未查完/);

  // 3. ConfirmDialog sets autofocus attribute and focuses [先不执行] right after showModal()
  const effects = [];
  const refs = [];
  const effectMock = {
    ...reactMock,
    useRef: val => { const r = { current: val }; refs.push(r); return r; },
    useEffect: fn => { effects.push(fn); },
  };
  const ConfirmDialog = createConfirmDialog(effectMock);
  const dlg = ConfirmDialog({
    modal: { title: '确认执行', confirmLabel: '确认继续', onConfirm: () => {} },
    workspaceId: 'ws-1',
    workspaces: [{ workspaceId: 'ws-1', title: '工作区' }],
    onDismiss: () => {},
  });
  let modalOpened = false;
  let focusedCancel = false;
  const attrs = {};
  refs[0].current = {
    open: false,
    setAttribute: () => {},
    showModal() { this.open = true; modalOpened = true; },
    close() { this.open = false; },
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  refs[1].current = {
    setAttribute: (k, v) => { attrs[k] = v; },
    focus: () => { focusedCancel = modalOpened; },
  };
  const cancelNode = findNode(dlg, n => n.type === 'button' && textContent(n) === '先不执行');
  assert.equal(cancelNode.props.ref, refs[1]);
  effects[0]();
  assert.equal(attrs.autofocus, '');
  assert.equal(focusedCancel, true, 'ConfirmDialog focuses [先不执行] after showModal()');

  // 4. .pf8_how_owner sits inside .pf8_how_main & CSS enforces 2-col grid + nowrap on 之前/现在
  const howStep = findNode(validWith404, n => n.type === 'span' && hasClass(n, 'pf8_how_main'));
  assert.ok(howStep && findNode(howStep, n => n.type === 'em' && hasClass(n, 'pf8_how_owner')), 'Owner badge flows inline inside .pf8_how_main');
  const css = v8Css;
  assert.match(css, /\.pf_v8 \.pf8_how_list li\s*\{[^}]*display:\s*grid;\s*grid-template-columns:\s*max-content minmax\(0,\s*1fr\)/);
  assert.match(css, /\.pf_v8 \.pf8_compare b[\s\S]*?\{[^}]*white-space:\s*nowrap;\s*flex-shrink:\s*0/);

  // 5. planSourceRows omits unconfigured optional host-market rows alongside configured sources and never labels unconfigured as 这次没读到
  const planSurface = createPlanSurface(reactMock);
  const mixedRows = planSurface.planSourceRows({
    sources: [
      { id: 'community', title: '社区目录', status: 'live', total: 48, used: 2 },
      { id: 'host-market', title: 'DSH 已配置市场', status: 'unconfigured', total: 0 },
    ],
  });
  assert.equal(mixedRows.length, 1);
  assert.equal(mixedRows[0].title, '社区目录');
  const onlyUnconfiguredRows = planSurface.planSourceRows({
    sources: [{ id: 'host-market', title: 'DSH 已配置市场', status: 'unconfigured', total: 0 }],
  });
  assert.equal(onlyUnconfiguredRows[0].say, '未配置自定义插件市场。');
});


