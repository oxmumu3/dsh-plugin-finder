import test from 'node:test';
import assert from 'node:assert/strict';
import { extractEligibility, extractPluginExclusions } from '../src/eligibility.js';
import { experienceSourceHealth, needsSearchRetry } from '../src/source-health.js';
import {
  FinderError,
  parseAnalyzedIntent,
  parsePlan,
  normalizeModelPlanDraft,
  describePlanValidationIssue,
  sanitizeOwnerProse,
} from '../src/contracts.js';
import { createDiscovery } from '../src/discovery.js';
import { createFinderService } from '../src/service.js';
import { projectWorkflow } from '../src/history.js';
import { registerFinderRoutes } from '../src/routes.js';

const copy = value => structuredClone(value);

function createMemoryHistory() {
  const rows = new Map();
  let pointer = { activeTaskId: null, activeRevisionId: null };
  return {
    rows,
    pointer: () => copy(pointer),
    historyStore: {
      read: async id => copy(rows.get(id)),
      write: async row => { rows.set(row.id, copy(row)); },
      list: async () => copy([...rows.values()]),
      readPointer: async () => copy(pointer),
      writePointer: async value => { pointer = copy(value); },
    },
  };
}

const BOOKKEEPING_CANDIDATE = {
  id: 'dsh-bookkeeping',
  name: 'dsh-bookkeeping',
  title: 'dsh-bookkeeping',
  summary: '本地账本记录、分类统计与月度汇总',
  capabilities: ['记录家庭收支账目', '按月统计各分类合计'],
  requirements: { extraApiKey: 'not-required' },
  limitations: ['尚未实测运行'],
  compatibility: { dsh: '0.3.0-rc.4', node: '>=20', basis: 'engines.dsh' },
  install: { type: 'npm', packageName: 'dsh-bookkeeping', spec: 'dsh-bookkeeping@1.0.0', version: '1.0.0', readiness: 'metadata-only' },
  documentation: {
    url: 'https://raw.githubusercontent.com/example/bookkeeping/main/README.md',
    text: '# dsh-bookkeeping\n支持本地 SQLite 账本、收支分类与月度汇总查询，完全离线运行，但默认不包含自动查重规则与多微信机器人接入。',
    readAt: '2026-12-19T00:00:00.000Z',
    truncated: false,
  },
  evidence: { metadata: 'manifest-checked', installation: 'not-tested', task: 'not-tested', sources: [] },
};

const FAMILY_ASSISTANT_CANDIDATE = {
  id: '@oxmumu3/dsh-family-assistant',
  name: '@oxmumu3/dsh-family-assistant',
  title: '乐乐家庭助手',
  summary: '家庭微信消息入口与日常助手',
  capabilities: ['家人微信消息接入'],
  requirements: { extraApiKey: 'not-required' },
  limitations: ['尚未实测多账号并发绑定'],
  compatibility: { dsh: '0.3.0-rc.4', node: '>=20', basis: 'engines.dsh' },
  install: { type: 'npm', packageName: '@oxmumu3/dsh-family-assistant', spec: '@oxmumu3/dsh-family-assistant@0.4.0', version: '0.4.0', readiness: 'metadata-only' },
  documentation: {
    url: 'https://raw.githubusercontent.com/oxmumu3/dsh-family-assistant/main/README.md',
    text: '# 乐乐家庭助手\n连接单个宿主微信通道接收家人消息，不直接支持三套独立微信号同时免共享登录同一实例。',
    readAt: '2026-12-19T00:00:00.000Z',
    truncated: false,
  },
  evidence: { metadata: 'manifest-checked', installation: 'not-tested', task: 'not-tested', sources: [] },
};

test('eligibility distinguishes hypothetical questions and single-plugin exclusions from global native-only refusals', () => {
  for (const hypothetical of [
    '那如果不装这个插件呢？',
    '要是不装这个插件会怎样？',
    '假如不用任何插件能做吗？',
    '如果不用插件呢',
  ]) {
    assert.equal(extractEligibility([hypothetical]).nativeOnly, false, `hypothetical must not lock nativeOnly: ${hypothetical}`);
  }

  const workflow = {
    candidates: [BOOKKEEPING_CANDIDATE, FAMILY_ASSISTANT_CANDIDATE],
    plan: { pluginIds: ['dsh-bookkeeping', '@oxmumu3/dsh-family-assistant'] },
  };
  for (const singleExclusion of [
    '不要装这个插件，换另一个记账插件',
    '不用 dsh-bookkeeping，换别的插件试试',
    '先不装 @oxmumu3/dsh-family-assistant，保留记账插件',
  ]) {
    assert.equal(extractEligibility([singleExclusion]).nativeOnly, false, `single-plugin exclusion must not trigger nativeOnly: ${singleExclusion}`);
  }
  assert.deepEqual(extractPluginExclusions('不用 dsh-bookkeeping，换别的插件', workflow), ['dsh-bookkeeping']);
  assert.deepEqual(extractPluginExclusions('不装 @oxmumu3/dsh-family-assistant', workflow), ['@oxmumu3/dsh-family-assistant']);
  assert.deepEqual(
    extractPluginExclusions('不要装这个插件，换别的', { candidates: [BOOKKEEPING_CANDIDATE], plan: { pluginIds: ['dsh-bookkeeping'] } }),
    ['dsh-bookkeeping'],
  );

  for (const globalBan of [
    '不要安装任何插件，只用原生能力',
    '不装第三方插件，直接用内置功能完成',
  ]) {
    assert.equal(extractEligibility([globalBan]).nativeOnly, true, `explicit global ban must stay nativeOnly: ${globalBan}`);
  }
});

test('source-health treats verified incompatibility and top-6 candidate cap as complete while preserving genuine incomplete guards', () => {
  const incompatibleOnly = {
    sources: [{ id: 'awesome-full', status: 'live', total: 16552 }],
    coverage: { matched: 4, inspected: 4, resolved: 2, excluded: 2, uninspected: 0, returned: 2, excludedReasons: { 'author-incompatible': 2 } },
  };
  const healthIncompat = experienceSourceHealth(incompatibleOnly);
  assert.equal(healthIncompat.incomplete, false);
  assert.equal(needsSearchRetry({ kind: 'gap' }, incompatibleOnly), false);

  const topCapReached = {
    sources: [{ id: 'awesome-full', status: 'cached', total: 16552 }],
    coverage: { matched: 38, inspected: 9, resolved: 6, excluded: 3, uninspected: 29, returned: 6, excludedReasons: { 'author-incompatible': 3 } },
    sourceCoverage: [{ sourceId: 'awesome-full', status: 'cached', total: 16552, matched: 38, inspected: 9, uninspected: 29 }],
  };
  assert.equal(experienceSourceHealth(topCapReached)?.incomplete, false);
  assert.equal(needsSearchRetry({ kind: 'gap' }, topCapReached), false);

  const topCapWithSingle404 = {
    sources: [{ id: 'awesome-full', status: 'cached', total: 16552 }, { id: 'host-market', status: 'unconfigured', total: 0 }],
    coverage: { matched: 6310, inspected: 9, resolved: 8, excluded: 1, uninspected: 6301, returned: 6, excludedReasons: { 'author-missing': 1 } },
  };
  assert.equal(experienceSourceHealth(topCapWithSingle404)?.incomplete, false);
  assert.equal(needsSearchRetry({ kind: 'gap' }, topCapWithSingle404), false);

  const sparseWith404 = {
    sources: [{ id: 'awesome-full', status: 'live', total: 16552 }],
    coverage: { matched: 3, inspected: 3, resolved: 2, excluded: 1, uninspected: 0, returned: 2, excludedReasons: { 'author-missing': 1 } },
  };
  assert.equal(experienceSourceHealth(sparseWith404)?.incomplete, true);
  assert.equal(needsSearchRetry({ kind: 'gap' }, sparseWith404), true);

  const timedOut = {
    sources: [{ id: 'awesome-full', status: 'live', total: 16552 }],
    coverage: { matched: 38, inspected: 9, resolved: 6, excluded: 3, uninspected: 29, returned: 6, excludedReasons: { 'author-read-timeout': 1 } },
  };
  assert.equal(experienceSourceHealth(timedOut)?.incomplete, true);
  assert.equal(needsSearchRetry({ kind: 'gap' }, timedOut), true);
});

test('contracts deterministically normalize minor model draft drift, allow companion steps on hybrid gaps, and describe failures in plain Chinese', () => {
  const trailingSpaceCandidate = {
    ...BOOKKEEPING_CANDIDATE,
    capabilities: ['个人日常记账', '按月统计各分类合计'],
  };
  const intent = {
    goal: '离线 CSV 记账并月度汇总',
    input: '三份家人 CSV',
    output: '月度分类合计表',
    constraints: ['不共享账号密码'],
    capabilities: ['读取并合并家人 CSV', '记录家庭收支账目', '按月统计各分类合计'],
    queries: ['csv bookkeeping', '家庭记账'],
  };

  // Relaxed contraction matching in parseAnalyzedIntent keeps "不共享账号密码" from "不要共享账号密码"
  const analyzed = parseAnalyzedIntent(
    JSON.stringify({ ...intent, constraints: ['不共享账号密码', '模型凭空编造的未提及限制'] }),
    '三个人各自记账，不要共享账号密码，月底看分类合计',
  );
  assert.deepEqual(analyzed.intent.constraints, ['不共享账号密码']);
  assert.ok(analyzed.analysisWarning);

  // Prose-wrapped fenced JSON + trailing commas + bare package name + trailing space in sourceCapability + companion dsh step on gap capability
  const fencedRaw = [
    '下面是整理好的方案：',
    '```json',
    '{',
    '  "kind": "hybrid",',
    '  "title": "CSV 汇总 + 本地账本",',
    '  "rationale": "复用记账插件，缺失的 CSV 合并层交由 create 集成，汇总前由 dsh 核对路径。",',
    '  "pluginIds": ["dsh-bookkeeping", "dsh-bookkeeping"],',
    '  "gaps": [{ "capability": "读取并合并家人 CSV ", "reason": "现成候选没有多人 CSV 合并入口，需由 create 实现" }],',
    '  "steps": [',
    '    { "capability": "读取并合并家人 CSV", "owner": "dsh", "sourceCapability": "ignored", "action": "核对三份 CSV 路径与表头", "input": "三份家人 CSV", "output": "已确认的表头口径" },',
    '    { "capability": "读取并合并家人 CSV", "owner": "create", "sourceCapability": "", "action": "交由 create 构建 CSV 合并导入薄层", "input": "已确认的表头口径", "output": "标准账目流水" },',
    '    { "capability": "记录家庭收支账目", "owner": "dsh-bookkeeping", "sourceCapability": "个人日常记账 ", "action": "写入本地账本", "input": "标准账目流水", "output": "账本记录" },',
    '    { "capability": "按月统计各分类合计", "owner": "dsh-bookkeeping", "sourceCapability": "按月统计各分类合计", "action": "输出月度分类合计", "input": "账本记录", "output": "月度分类合计表", },',
    '  ],',
    '  "limits": ["CSV 列名待确认",],',
    '}',
    '```',
  ].join('\n');

  const normalized = normalizeModelPlanDraft(fencedRaw, [trailingSpaceCandidate, FAMILY_ASSISTANT_CANDIDATE], intent);
  const parsed = parsePlan(normalized, [trailingSpaceCandidate, FAMILY_ASSISTANT_CANDIDATE], intent);
  assert.equal(parsed.kind, 'hybrid');
  assert.deepEqual(parsed.pluginIds, ['dsh-bookkeeping']);
  assert.equal(parsed.steps[0].owner, 'dsh');
  assert.equal(parsed.steps[0].sourceCapability, null);
  assert.equal(parsed.steps[1].owner, 'create');
  assert.equal(parsed.steps[2].sourceCapability, '个人日常记账');

  // sanitizeOwnerProse removes raw internal `create` token from Chinese prose while keeping owner enum intact
  assert.equal(sanitizeOwnerProse(parsed.rationale).includes('create'), false);
  assert.match(sanitizeOwnerProse(parsed.rationale), /创造模式/);
  assert.equal(parsed.steps[1].owner, 'create');

  // Non-hybrid with `"gaps": null` normalizes cleanly
  const singleDraft = normalizeModelPlanDraft(JSON.stringify({
    kind: 'single',
    title: '单插件记账',
    rationale: '匹配',
    pluginIds: ['dsh-family-assistant'],
    gaps: null,
    steps: [{ capability: '家人微信消息接入', owner: 'dsh-family-assistant', sourceCapability: '家人微信消息接入', action: '接入', input: '消息', output: '记录' }],
    limits: ['待核验'],
  }), [FAMILY_ASSISTANT_CANDIDATE], { ...intent, capabilities: ['家人微信消息接入'] });
  const parsedSingle = parsePlan(singleDraft, [FAMILY_ASSISTANT_CANDIDATE], { ...intent, capabilities: ['家人微信消息接入'] });
  assert.deepEqual(parsedSingle.pluginIds, ['@oxmumu3/dsh-family-assistant']);

  // Gap capability WITHOUT any owner='create' step is still strictly rejected
  assert.throws(
    () => parsePlan({
      ...normalized,
      steps: parsed.steps.filter(step => step.owner !== 'create'),
    }, [trailingSpaceCandidate], intent),
    error => {
      assert.equal(error.details?.type, 'gap-owner');
      const msg = describePlanValidationIssue(error.details);
      assert.match(msg, /待补齐缺口的分工不一致/);
      assert.match(msg, /原理解与上一版方案已保留；未安装或执行任何插件。/);
      return true;
    },
  );
});

test('discovery trims 140-char capabilities, reuses local 24h catalog + verified seedCandidates without re-fetching, and ignores empty host-market shapes', async () => {
  const paddedDescription = `${'记'.repeat(139)} 后续说明文字`;
  assert.equal(paddedDescription.slice(0, 140).endsWith(' '), true);
  let npmFetches = 0;
  let fullCatalogFetches = 0;
  const commit = 'a'.repeat(40);
  const discovery = createDiscovery({
    market: { listIndexes: async () => ({ items: [null, { title: 'Empty' }] }), search: async () => ({ total: 0, entries: [] }) },
    readLocalCatalog: () => ({
      fetchedAt: '2026-12-19T01:00:00.000Z',
      sourceTotal: 2,
      entries: [
        {
          id: 'pkg-a',
          name: 'pkg-a',
          npmName: 'pkg-a',
          version: '1.0.0',
          summary: '离线 CSV 记账工具',
          sourceUrl: 'https://github.com/example/pkg-a',
          sourceCategory: 'productivity',
        },
        {
          id: 'pkg-excluded',
          name: 'pkg-excluded',
          npmName: 'pkg-excluded',
          version: '1.0.0',
          summary: '离线 CSV 记账备份工具',
          sourceUrl: 'https://github.com/example/pkg-excluded',
          sourceCategory: 'productivity',
        },
      ],
    }),
    fetchImpl: async url => {
      const href = String(url);
      if (href.includes('awesome-dsh-plugin.com/plugins.json')) {
        fullCatalogFetches++;
        throw new Error('should use local 24h catalog snapshot instead of remote 64MB fetch');
      }
      if (href.includes('awesome-dsh-plugin.com/index.json')) {
        return new Response(JSON.stringify({ format: 1, plugins: [] }), { status: 200 });
      }
      if (href.includes('api.github.com/search/repositories')) {
        return new Response(JSON.stringify({ total_count: 0, items: [] }), { status: 200 });
      }
      if (href.includes('registry.npmjs.org/pkg-a/1.0.0')) {
        npmFetches++;
        return new Response(JSON.stringify({
          name: 'pkg-a',
          version: '1.0.0',
          description: paddedDescription,
          gitHead: commit,
          repository: { url: 'https://github.com/example/pkg-a' },
          dsh: { bundle: { patch: 'bundle.js' } },
          engines: { dsh: '0.3.0-rc.4' },
        }), { status: 200 });
      }
      if (href.includes('raw.githubusercontent.com/example/pkg-a/')) {
        return new Response('# pkg-a\n离线记账说明', { status: 200 });
      }
      throw new Error(`unexpected fetch: ${href}`);
    },
  });

  const searchIntent = {
    goal: '离线 CSV 记账',
    input: 'CSV',
    output: '账本',
    constraints: [],
    capabilities: ['离线 CSV 记账'],
    queries: ['csv 记账'],
  };

  const first = await discovery.search({
    intent: searchIntent,
    hostVersion: '0.3.0-rc.4',
    excludedPackages: ['pkg-excluded'],
  });
  assert.equal(fullCatalogFetches, 0);
  assert.equal(npmFetches, 1);
  assert.equal(first.candidates.length, 1);
  assert.equal(first.candidates[0].id, 'pkg-a');
  assert.ok(first.candidates[0].capabilities.every(cap => cap === cap.trim()), 'no capability may retain trailing whitespace');
  assert.equal(first.sources.find(s => s.id === 'host-market')?.status, 'unconfigured');

  // Second search passing verified seedCandidates skips authorDetails network fetches completely
  const second = await discovery.search({
    intent: searchIntent,
    hostVersion: '0.3.0-rc.4',
    seedCandidates: first.candidates,
    excludedPackages: ['pkg-excluded'],
  });
  assert.equal(npmFetches, 1, 'manifest-checked seedCandidate must be reused without re-fetching npm');
  assert.equal(second.candidates.length, 1);
  assert.equal(second.candidates[0].id, 'pkg-a');
});

test('9-turn conversational journey: stageOnly atomic staging, 5-way PLAN_TURN routing, mid-search stop immunity, branch restore+delta, and 4D planChange', async () => {
  const mem = createMemoryHistory();
  const modelCalls = [];
  const discoveryCalls = [];

  const initialRequest = '我想和家人一起记账，每个人发微信就能记，月底看汇总。';
  const v1Intent = {
    goal: '家庭共享账本与家人微信记账汇总',
    input: '家人微信日常收支消息',
    output: '共享账本与月度汇总',
    constraints: [],
    capabilities: ['家人微信消息接入', '记录家庭收支账目', '按月统计各分类合计'],
    queries: ['family wechat bookkeeping', '家庭记账'],
  };
  const v1Plan = {
    kind: 'combo',
    title: '家庭共享账本 + 家人各自微信入口',
    rationale: '组合记账账本与家庭微信助手，实际多账号效果待核验。',
    pluginIds: ['dsh-bookkeeping', '@oxmumu3/dsh-family-assistant'],
    steps: [
      { capability: '家人微信消息接入', owner: '@oxmumu3/dsh-family-assistant', sourceCapability: '家人微信消息接入', action: '接收家人微信记账消息', input: '家人微信日常收支消息', output: '结构化收支条目' },
      { capability: '记录家庭收支账目', owner: 'dsh-bookkeeping', sourceCapability: '记录家庭收支账目', action: '写入共享账本', input: '结构化收支条目', output: '账本记录' },
      { capability: '按月统计各分类合计', owner: 'dsh-bookkeeping', sourceCapability: '按月统计各分类合计', action: '汇总月度各分类支出', input: '账本记录', output: '月度分类汇总' },
    ],
    limits: ['需在工作区确认微信绑定方式'],
  };

  let nextPlanResponder = () => v1Plan;
  let nextTurnResponder = () => ({ action: 'answer', reply: '默认回答' });

  const service = createFinderService({
    historyStore: mem.historyStore,
    hostVersion: '0.3.0-rc.4',
    discovery: {
      search: async arg => {
        discoveryCalls.push(arg);
        const all = [BOOKKEEPING_CANDIDATE, FAMILY_ASSISTANT_CANDIDATE].filter(
          c => !(arg.excludedPackages || []).includes(c.install.packageName),
        );
        return {
          candidates: copy(all),
          sources: [{ id: 'awesome-full', title: 'Awesome DSH 完整社区目录', status: 'cached', total: 16552 }],
          coverage: { matched: 30, inspected: 9, resolved: 6, excluded: 2, uninspected: 21, returned: 6, excludedReasons: { 'author-incompatible': 2 } },
          warnings: [],
          searchedAt: '2026-12-19T02:00:00.000Z',
        };
      },
    },
    model: {
      status: () => ({ configured: true, label: 'deepseek-chat' }),
      call: async arg => {
        modelCalls.push(arg);
        if (arg.system.includes('"action":"answer"')) {
          return { text: JSON.stringify(nextTurnResponder(arg)), model: { label: 'deepseek-chat' } };
        }
        if (arg.system.includes('仅允许 {"kind"')) {
          return { text: JSON.stringify(nextPlanResponder(arg)), model: { label: 'deepseek-chat' } };
        }
        return { text: JSON.stringify(v1Intent), model: { label: 'deepseek-chat' } };
      },
    },
  });

  // Turn 1: Initial analyze + recommend -> Plan Version 1 (combo)
  const analyzed = await service.analyze({ request: initialRequest });
  assert.equal(analyzed.workflow.planVersion, null);
  const turn1 = await service.recommend({
    taskId: analyzed.workflow.taskId,
    revisionId: analyzed.workflow.revisionId,
    intent: analyzed.intent,
  });
  const taskId = turn1.workflow.taskId;
  const v1RevId = turn1.workflow.revisionId;
  assert.equal(turn1.workflow.planVersion, 1);
  assert.equal(turn1.workflow.planRevisions.length, 1);
  assert.equal(turn1.history[0].latestPlanKind, 'combo');
  assert.equal(turn1.history[0].latestPlanTitle, v1Plan.title);
  assert.equal(turn1.history[0].planRevisionCount, 1);

  // Turn 2: Pure question -> grounded in currentCandidates README excerpt, 0 new revisions
  nextTurnResponder = arg => {
    assert.ok(Array.isArray(arg.data.currentCandidates), 'PLAN_TURN must receive currentCandidates');
    const lele = arg.data.currentCandidates.find(c => c.id === '@oxmumu3/dsh-family-assistant');
    assert.match(lele.documentationExcerpt, /不直接支持三套独立微信号/);
    return { action: 'answer', reply: '乐乐家庭助手作者说明仅连接单个宿主微信通道，未声明支持多个微信号独立免共享绑定。' };
  };
  const turn2 = await service.refine({
    taskId,
    revisionId: v1RevId,
    note: '哎，但是不同的家人怎么复用同一个 DSH 实例呢？是可以绑定多个微信吗？还是怎么样呀？',
    inline: true,
    stageOnly: true,
  });
  assert.equal(turn2.exchange.action, 'answer');
  assert.equal(turn2.workflow.revisionId, v1RevId);
  assert.equal(turn2.workflow.revisions.length, 2);

  // Turn 3: Revise to 3 separate WeChats (stageOnly: true writes ZERO intermediate understand revision!)
  const v2Intent = {
    goal: '三人各自用独立微信记账并按月看分类合计',
    input: '三位家人各自独立微信发来的收支消息',
    output: '按月各分类合计金额',
    constraints: ['不要共享账号密码'],
    capabilities: ['三位家人独立微信入口接入', '记录家庭收支账目', '按月统计各分类合计'],
    queries: ['multi wechat bookkeeping', '家庭记账 分类合计'],
  };
  nextTurnResponder = () => ({
    action: 'revise',
    reply: '已理解：改为三位家人各自用独立微信接入同一账本，不共享账号密码，月底看各分类合计。',
    intent: v2Intent,
  });
  const turn3Staged = await service.refine({
    taskId,
    revisionId: v1RevId,
    note: '那改成三个人分别用自己的微信记账，不要共享账号密码，月底我只需要看各个分类的合计。',
    inline: true,
    stageOnly: true,
  });
  assert.equal(turn3Staged.exchange.action, 'revise');
  assert.equal(turn3Staged.exchange.needsRecommend, true);
  assert.equal(turn3Staged.exchange.baseRevisionId, v1RevId);
  assert.equal(turn3Staged.workflow.revisions.length, 2, 'stageOnly refine must NOT write an orphan understand revision');

  nextPlanResponder = arg => {
    assert.equal(arg.maxTokens, 12000);
    // Selected prior plugin gets 3500-char README budget
    assert.ok(arg.data.candidates.length >= 2);
    return {
      kind: 'hybrid',
      title: 'dsh-bookkeeping 账本 + 三人独立微信接入层',
      rationale: '保留 dsh-bookkeeping 记账与汇总，独立多微信接入缺口交由 create 集成。',
      pluginIds: ['dsh-bookkeeping'],
      gaps: [{ capability: '三位家人独立微信入口接入', reason: '现成助手不支持三套独立微信免共享接入' }],
      steps: [
        { capability: '三位家人独立微信入口接入', owner: 'create', sourceCapability: null, action: '交由 create 补齐三人独立微信消息接入', input: '三位家人各自独立微信发来的收支消息', output: '标准账目记录' },
        { capability: '记录家庭收支账目', owner: 'dsh-bookkeeping', sourceCapability: '记录家庭收支账目', action: '写入同一本地账本', input: '标准账目记录', output: '账本数据' },
        { capability: '按月统计各分类合计', owner: 'dsh-bookkeeping', sourceCapability: '按月统计各分类合计', action: '生成月底各分类合计', input: '账本数据', output: '按月各分类合计金额' },
      ],
      limits: ['独立微信通道接入方式需在工作区确认'],
    };
  };
  const turn3 = await service.recommend({
    taskId,
    revisionId: turn3Staged.exchange.baseRevisionId,
    intent: turn3Staged.exchange.stagedIntent,
    feedbackText: turn3Staged.exchange.feedbackText,
    excludedPackages: turn3Staged.exchange.excludedPackages,
  });
  const v2RevId = turn3.workflow.revisionId;
  assert.equal(turn3.workflow.planVersion, 2);
  assert.equal(turn3.workflow.revisions.length, 3, 'atomic recommend appends exactly 1 plan revision');
  assert.equal(turn3.workflow.plan.rationale.includes('create'), false, 'leaked internal create token sanitized');
  assert.deepEqual(turn3.workflow.planChange.kept, ['dsh-bookkeeping']);
  assert.deepEqual(turn3.workflow.planChange.removed, ['乐乐家庭助手']);
  assert.deepEqual(turn3.workflow.planChange.gapsAdded, ['三位家人独立微信入口接入']);
  assert.deepEqual(turn3.workflow.planChange.constraintsAdded, ['不要共享账号密码']);
  assert.equal(turn3.workflow.planChange.fromPlanVersion, 1);
  assert.equal(turn3.workflow.planChange.toPlanVersion, 2);

  // Turn 4: Radical workflow shift to Offline CSV while keeping same plugin dsh-bookkeeping -> Plan Version 3
  const v3Intent = {
    goal: '三人各自填 CSV 后在一台电脑离线汇总看月度分类合计',
    input: '三个人各自在电脑上填写的 CSV 文件',
    output: '离线汇总后的月度各分类合计',
    constraints: ['不要共享账号密码', '不需要微信了'],
    capabilities: ['读取并合并三人 CSV 文件', '记录家庭收支账目', '按月统计各分类合计'],
    queries: ['offline csv merge bookkeeping', '离线 CSV 记账汇总'],
  };
  nextTurnResponder = () => ({
    action: 'revise',
    reply: '已理解：取消微信接入，改为三人填 CSV 后单机离线合并汇总。',
    intent: v3Intent,
  });
  const turn4Staged = await service.refine({
    taskId,
    revisionId: v2RevId,
    note: '等等，我想了一下，不需要微信了。三个人各自在电脑上填 CSV，然后在一台电脑上离线汇总，月底看分类合计就行。',
    inline: true,
    stageOnly: true,
  });
  nextPlanResponder = () => ({
    kind: 'hybrid',
    title: 'CSV 离线合并层 + dsh-bookkeeping 账本',
    rationale: '保留 dsh-bookkeeping 负责账本与分类合计，新增多人 CSV 离线导入层。',
    pluginIds: ['dsh-bookkeeping'],
    gaps: [{ capability: '读取并合并三人 CSV 文件', reason: '现成账本插件未自带多人 CSV 批量导入合并器' }],
    steps: [
      { capability: '读取并合并三人 CSV 文件', owner: 'create', sourceCapability: null, action: '补齐多人 CSV 读取与合并', input: '三个人各自在电脑上填写的 CSV 文件', output: '合并流水' },
      { capability: '记录家庭收支账目', owner: 'dsh-bookkeeping', sourceCapability: '记录家庭收支账目', action: '导入离线账本', input: '合并流水', output: '离线账本记录' },
      { capability: '按月统计各分类合计', owner: 'dsh-bookkeeping', sourceCapability: '按月统计各分类合计', action: '按月统计分类合计', input: '离线账本记录', output: '离线汇总后的月度各分类合计' },
    ],
    limits: ['三份 CSV 表头字段需统一'],
  });
  const turn4 = await service.recommend({
    taskId,
    revisionId: turn4Staged.exchange.baseRevisionId,
    intent: turn4Staged.exchange.stagedIntent,
    feedbackText: turn4Staged.exchange.feedbackText,
  });
  const v3RevId = turn4.workflow.revisionId;
  assert.equal(turn4.workflow.planVersion, 3);
  assert.deepEqual(turn4.workflow.planChange.kept, ['dsh-bookkeeping']);
  assert.equal(turn4.workflow.planChange.inputChanged, true);
  assert.deepEqual(turn4.workflow.planChange.gapsAdded, ['读取并合并三人 CSV 文件']);
  assert.deepEqual(turn4.workflow.planChange.gapsRemoved, ['三位家人独立微信入口接入']);

  // Stress Check C1: Mid-search Stop after stageOnly refine leaves ZERO poisoned constraints!
  nextTurnResponder = () => ({
    action: 'revise',
    reply: '暂存未提交修改',
    intent: {
      ...v3Intent,
      goal: '五个人同时微信记账并每晚八点推送日报',
      constraints: ['五个人同时用微信记账', '每天晚上八点自动推送日报'],
    },
  });
  const abortedStage = await service.refine({
    taskId,
    revisionId: v3RevId,
    note: '改成五个人同时用微信记账，每天晚上八点自动推送日报。',
    inline: true,
    stageOnly: true,
  });
  assert.equal(abortedStage.exchange.needsRecommend, true);
  const abortController = new AbortController();
  abortController.abort();
  await assert.rejects(
    service.recommend({
      taskId,
      revisionId: abortedStage.exchange.baseRevisionId,
      intent: abortedStage.exchange.stagedIntent,
      feedbackText: abortedStage.exchange.feedbackText,
      signal: abortController.signal,
    }),
    err => err.code === 'MODEL_ABORTED',
  );
  const afterAbort = await service.bootstrap();
  assert.equal(afterAbort.workflow.revisionId, v3RevId, 'active plan stays v3 after aborted recommend');
  assert.deepEqual(afterAbort.workflow.intent.constraints, ['不要共享账号密码', '不需要微信了'], 'zero constraint poisoning from aborted turn');

  // Turn 5: Hypothetical question "那如果不装这个插件呢？" stays answer, nativeOnly not triggered
  nextTurnResponder = () => ({
    action: 'answer',
    reply: '如果不装 dsh-bookkeeping，也可以完全用脚本读写 CSV 并汇总，只是少了现成的本地账本管理能力。',
  });
  const turn5 = await service.refine({
    taskId,
    revisionId: v3RevId,
    note: '那如果不装这个插件呢？',
    inline: true,
    stageOnly: true,
  });
  assert.equal(turn5.exchange.action, 'answer');
  assert.equal(turn5.workflow.revisionId, v3RevId);

  // Turn 6: Add simple duplicate check -> Plan Version 4
  const v4Intent = {
    ...v3Intent,
    goal: '三人填 CSV 离线汇总并检查重复记录',
    capabilities: ['读取并合并三人 CSV 文件', '检查重复记账记录', '记录家庭收支账目', '按月统计各分类合计'],
  };
  nextTurnResponder = () => ({
    action: 'revise',
    reply: '已理解：在离线 CSV 合并时增加简单的重复记录检查。',
    intent: v4Intent,
  });
  const turn6Staged = await service.refine({
    taskId,
    revisionId: v3RevId,
    note: '如果不能的话，帮我加上重复记录检查，但是不要做太复杂。',
    inline: true,
    stageOnly: true,
  });
  nextPlanResponder = () => ({
    kind: 'hybrid',
    title: 'CSV 离线合并查重 + dsh-bookkeeping 账本',
    rationale: '保留 dsh-bookkeeping，新增 CSV 合并与简单查重。',
    pluginIds: ['dsh-bookkeeping'],
    gaps: [
      { capability: '读取并合并三人 CSV 文件', reason: '需合并三份 CSV' },
      { capability: '检查重复记账记录', reason: '需按日期金额摘要做轻量重复提示' },
    ],
    steps: [
      { capability: '读取并合并三人 CSV 文件', owner: 'create', sourceCapability: null, action: '读取三份 CSV', input: v4Intent.input, output: '合并流水' },
      { capability: '检查重复记账记录', owner: 'create', sourceCapability: null, action: '按日期与金额提示疑似重复行', input: '合并流水', output: '去重后流水' },
      { capability: '记录家庭收支账目', owner: 'dsh-bookkeeping', sourceCapability: '记录家庭收支账目', action: '写入本地账本', input: '去重后流水', output: '账本记录' },
      { capability: '按月统计各分类合计', owner: 'dsh-bookkeeping', sourceCapability: '按月统计各分类合计', action: '统计月度分类合计', input: '账本记录', output: v4Intent.output },
    ],
    limits: ['重复判定口径待确认'],
  });
  const turn6 = await service.recommend({
    taskId,
    revisionId: turn6Staged.exchange.baseRevisionId,
    intent: turn6Staged.exchange.stagedIntent,
    feedbackText: turn6Staged.exchange.feedbackText,
  });
  const v4RevId = turn6.workflow.revisionId;
  assert.equal(turn6.workflow.planVersion, 4);
  assert.deepEqual(turn6.workflow.planChange.gapsAdded, ['检查重复记账记录']);
  assert.deepEqual(turn6.workflow.planChange.gapsKept, ['读取并合并三人 CSV 文件']);

  // Turn 7: Natural-language pure undo ("还是之前那个简单的版本好，先把重复检查去掉。") -> instant restore to v3, 0 recommend calls!
  const searchesBeforeTurn7 = discoveryCalls.length;
  nextTurnResponder = arg => {
    assert.equal(arg.data.revisionCatalog.length, 4, 'revisionCatalog lists all 4 valid plan versions');
    // Even if model passes version shorthand "v3" instead of full UUID, backend resolves v3 deterministically
    return {
      action: 'restore',
      targetRevisionId: 'v3',
      reply: '已回到第 3 版不含重复检查的离线 CSV 汇总方案。',
    };
  };
  const turn7 = await service.refine({
    taskId,
    revisionId: v4RevId,
    note: '还是之前那个简单的版本好，先把重复检查去掉。',
    inline: true,
    stageOnly: true,
  });
  assert.equal(discoveryCalls.length, searchesBeforeTurn7, 'pure restore must make 0 discovery searches');
  assert.equal(turn7.exchange.action, 'restore');
  assert.equal(turn7.exchange.needsRecommend, false);
  assert.equal(turn7.exchange.fromRevisionId, v4RevId);
  assert.equal(turn7.exchange.targetRevisionId, v3RevId);
  assert.equal(turn7.exchange.restoredPlanVersion, 3);
  assert.equal(turn7.workflow.revisionId, v3RevId);
  assert.equal(turn7.workflow.planVersion, 3);

  // Turn 8: Historical branch restore + delta ("算了，恢复到三个人用微信记账的那个方案，但保留月度分类统计。")
  // Restores from v2 (even though active is v3 and v4 exists!) and retracts Turn 4's "不需要微信了"
  nextTurnResponder = arg => {
    const wechatRev = arg.data.revisionCatalog.find(item => item.planVersion === 2);
    assert.ok(wechatRev);
    return {
      action: 'restore',
      targetRevisionId: wechatRev.revisionId,
      reply: '已基于第 2 版三人独立微信记账方案恢复，并保留月度分类统计与明细导出。',
      droppedConstraints: ['不需要微信了'],
      intent: {
        goal: '恢复三人各自独立微信记账并保留月度分类统计与汇总表',
        input: '三位家人各自独立微信发来的收支消息',
        output: '按月各分类统计合计表',
        constraints: ['不要共享账号密码'],
        capabilities: ['三位家人独立微信入口接入', '记录家庭收支账目', '按月统计各分类合计'],
        queries: ['multi wechat monthly category bookkeeping', '微信记账 月度分类统计'],
      },
    };
  };
  const turn8Staged = await service.refine({
    taskId,
    revisionId: v3RevId,
    note: '算了，恢复到三个人用微信记账的那个方案，但保留月度分类统计。',
    inline: true,
    stageOnly: true,
  });
  assert.equal(turn8Staged.exchange.action, 'restore');
  assert.equal(turn8Staged.exchange.needsRecommend, true);
  assert.equal(turn8Staged.exchange.baseRevisionId, v2RevId);
  assert.equal(turn8Staged.exchange.basePlanVersion, 2);
  assert.equal(turn8Staged.exchange.stagedIntent.constraints.includes('不需要微信了'), false, 'retracted CSV-era constraint must not bleed into restored WeChat branch');
  assert.deepEqual(turn8Staged.exchange.stagedIntent.constraints, ['不要共享账号密码']);

  nextPlanResponder = () => ({
    kind: 'hybrid',
    title: '三人独立微信记账 + 月度分类统计账本',
    rationale: '基于第 2 版恢复三人实时微信记账入口，并由 dsh-bookkeeping 输出月度分类统计。',
    pluginIds: ['dsh-bookkeeping'],
    gaps: [{ capability: '三位家人独立微信入口接入', reason: '需三人独立微信消息接入同一账本' }],
    steps: [
      { capability: '三位家人独立微信入口接入', owner: 'create', sourceCapability: null, action: '补齐三人独立微信消息接入', input: '三位家人各自独立微信发来的收支消息', output: '标准收支记录' },
      { capability: '记录家庭收支账目', owner: 'dsh-bookkeeping', sourceCapability: '记录家庭收支账目', action: '记录收支明细', input: '标准收支记录', output: '账本数据' },
      { capability: '按月统计各分类合计', owner: 'dsh-bookkeeping', sourceCapability: '按月统计各分类合计', action: '输出月度分类统计合计表', input: '账本数据', output: '按月各分类统计合计表' },
    ],
    limits: ['独立微信接入需在工作区配置'],
  });
  const turn8 = await service.recommend({
    taskId,
    revisionId: turn8Staged.exchange.baseRevisionId,
    intent: turn8Staged.exchange.stagedIntent,
    feedbackText: turn8Staged.exchange.feedbackText,
  });
  const v5RevId = turn8.workflow.revisionId;
  assert.equal(turn8.workflow.planVersion, 5);
  assert.equal(turn8.workflow.planChange.fromRevisionId, v2RevId);
  assert.equal(turn8.workflow.planChange.fromPlanVersion, 2);
  assert.equal(turn8.workflow.planChange.toPlanVersion, 5);
  assert.equal(turn8.workflow.planChange.branchedFromHistorical, true);

  // Verify exported task backup roundtrips cleanly through strict validateTask even with constraint retractions
  const exported = await service.exportTask({ taskId });
  const otherService = createFinderService({
    historyStore: createMemoryHistory().historyStore,
    discovery: { search: async () => ({ candidates: [], sources: [{ id: 'live', status: 'live' }], warnings: [] }) },
    model: { status: () => ({ configured: true }), call: async () => ({ text: '{}' }) },
  });
  const imported = await otherService.importBackup({ workflow: exported, origin: 'v018-roundtrip' });
  assert.equal(imported.imported, true);

  // Turn 9: Natural-language execution confirmation ("可以，就按这个方案来。") -> deterministic fast-path with 0 LLM calls!
  const callsBeforeTurn9 = modelCalls.length;
  const turn9 = await service.refine({
    taskId,
    revisionId: v5RevId,
    note: '可以，就按这个方案来。',
    inline: true,
    stageOnly: true,
  });
  assert.equal(modelCalls.length, callsBeforeTurn9, 'deterministic confirmation pre-check must make 0 LLM calls');
  assert.equal(turn9.exchange.action, 'confirm');
  assert.equal(turn9.workflow.revisionId, v5RevId);

  // Contradictory refusal ("可以，但不要装任何插件") is NEVER fast-confirmed
  nextTurnResponder = () => ({ action: 'confirm', reply: '误判确认' });
  const blockedConfirm = await service.refine({
    taskId,
    revisionId: v5RevId,
    note: '可以，但不要安装任何插件。',
    inline: true,
    stageOnly: true,
  });
  assert.equal(blockedConfirm.exchange.action, 'clarify');
});

test('guided PLAN_CORRECTION hint preserves untrusted boundary and routes surface actionable Chinese validation messages + 98KB recommend payload', async () => {
  const mem = createMemoryHistory();
  const calls = [];
  const intent = {
    goal: '离线记账并月度分类汇总',
    input: '本地流水',
    output: '月度汇总',
    constraints: [],
    capabilities: ['记录家庭收支账目', '按月统计各分类合计'],
    queries: ['bookkeeping'],
  };
  let failBothAttempts = false;
  const service = createFinderService({
    historyStore: mem.historyStore,
    discovery: {
      search: async () => ({
        candidates: [copy(BOOKKEEPING_CANDIDATE)],
        sources: [{ id: 'live', status: 'live', total: 10 }],
        warnings: [],
        searchedAt: '2026-12-19T03:00:00.000Z',
      }),
    },
    model: {
      status: () => ({ configured: true }),
      call: async arg => {
        calls.push(arg);
        if (!arg.system.includes('仅允许 {"kind"')) return { text: JSON.stringify(intent) };
        if (!arg.data.planCorrection || failBothAttempts) {
          // Missing second capability '按月统计各分类合计' -> triggers plan.steps coverage error
          return {
            text: JSON.stringify({
              kind: 'single',
              title: '漏掉一步的方案',
              rationale: '测试漏步',
              pluginIds: ['dsh-bookkeeping'],
              steps: [{ capability: '记录家庭收支账目', owner: 'dsh-bookkeeping', sourceCapability: '记录家庭收支账目', action: '记账', input: '流水', output: '账本' }],
              limits: ['待核验'],
            }),
          };
        }
        return {
          text: JSON.stringify({
            kind: 'single',
            title: '修复完整覆盖后的方案',
            rationale: '补齐两项能力覆盖',
            pluginIds: ['dsh-bookkeeping'],
            steps: [
              { capability: '记录家庭收支账目', owner: 'dsh-bookkeeping', sourceCapability: '记录家庭收支账目', action: '记账', input: '流水', output: '账本' },
              { capability: '按月统计各分类合计', owner: 'dsh-bookkeeping', sourceCapability: '按月统计各分类合计', action: '汇总', input: '账本', output: '月度汇总' },
            ],
            limits: ['待核验'],
          }),
        };
      },
    },
  });

  const handlers = new Map();
  registerFinderRoutes(
    { get: () => ({ fetch: { register: r => { handlers.set(r.path, r.fetch); return () => {}; } } }), effect: () => {} },
    service,
  );

  const a = await service.analyze({ request: '本地记账并按月分类汇总' });
  const repaired = await service.recommend({ taskId: a.workflow.taskId, revisionId: a.workflow.revisionId, intent: a.intent });
  assert.equal(repaired.workflow.plan.title, '修复完整覆盖后的方案');
  const recommendCalls = calls.filter(c => c.system.includes('仅允许 {"kind"'));
  assert.equal(recommendCalls.length, 2);
  const { planCorrection, ...same } = recommendCalls[1].data;
  assert.deepEqual(same, recommendCalls[0].data);
  assert.match(planCorrection.hint, /按月统计各分类合计/);

  // Verify HTTP /recommend accepts payloads > 64KB (up to 98,304 bytes) and surfaces plain-Chinese failure message if repair also fails
  failBothAttempts = true;
  const paddedFeedback = '补充背景说明：' + '家'.repeat(16000);
  assert.ok(Buffer.byteLength(JSON.stringify({
    taskId: repaired.workflow.taskId,
    revisionId: repaired.workflow.revisionId,
    intent: { ...intent, goal: '记'.repeat(5500) + paddedFeedback.slice(0, 400) },
    feedbackText: '调整月度口径',
    excludedPackages: ['pkg-1', 'pkg-2'],
  }), 'utf8') > 16000);

  // Also test a 70KB valid JSON envelope on /recommend route directly to confirm 98304-byte bodyLimit (not 413!)
  const bigBody = JSON.stringify({
    taskId: repaired.workflow.taskId,
    revisionId: repaired.workflow.revisionId,
    intent,
    feedbackText: '调整月度口径',
    excludedPackages: [],
    extraPadding: 'x'.repeat(70000),
  });
  assert.ok(Buffer.byteLength(bigBody, 'utf8') > 70000 && Buffer.byteLength(bigBody, 'utf8') < 98304);
  const res = await handlers.get('/api/plugin_finder/recommend')(
    new Request('http://local/api/plugin_finder/recommend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: bigBody,
    }),
  );
  assert.notEqual(res.status, 413, '/recommend must accept payloads up to 98304 bytes');
  const payload = await res.json();
  assert.equal(payload.error.code, 'MODEL_INVALID_OUTPUT');
  assert.match(payload.error.message, /漏掉了部分已确认的目标能力/);
  assert.match(payload.error.message, /原理解与上一版方案已保留/);

  // Summary preserves latestPlan* even when a task has a trailing understand revision
  await service.refine({ taskId: repaired.workflow.taskId, revisionId: repaired.workflow.revisionId, feedback: 'legacy trailing understand' });
  const listed = await service.history();
  assert.equal(listed.history[0].stage, 'understand');
  assert.equal(listed.history[0].latestPlanKind, 'single');
  assert.equal(listed.history[0].latestPlanTitle, '修复完整覆盖后的方案');
  assert.equal(listed.history[0].latestPlanRevisionId, repaired.workflow.revisionId);
});

test('hybrid creation-start and creation-update support X-Finder-Turn cancellation, zero late writes, live search-progress, compact tiered READMEs, and Chinese error reasons', async t => {
  const mem = createMemoryHistory();
  const modelCalls = [];
  const discoveryCalls = [];
  const longSelectedCandidate = {
    ...BOOKKEEPING_CANDIDATE,
    documentation: { ...BOOKKEEPING_CANDIDATE.documentation, text: '记'.repeat(6000) },
  };
  const longUnselectedA = {
    ...FAMILY_ASSISTANT_CANDIDATE,
    id: 'extra-cand-a',
    name: 'extra-cand-a',
    install: { ...FAMILY_ASSISTANT_CANDIDATE.install, packageName: 'extra-cand-a', spec: 'extra-cand-a@1.0.0' },
    documentation: { ...FAMILY_ASSISTANT_CANDIDATE.documentation, text: '甲'.repeat(6000) },
  };
  const longUnselectedB = {
    ...FAMILY_ASSISTANT_CANDIDATE,
    id: 'extra-cand-b',
    name: 'extra-cand-b',
    install: { ...FAMILY_ASSISTANT_CANDIDATE.install, packageName: 'extra-cand-b', spec: 'extra-cand-b@1.0.0' },
    documentation: { ...FAMILY_ASSISTANT_CANDIDATE.documentation, text: '乙'.repeat(6000) },
  };

  const hybridIntent = {
    goal: '家庭账本与区分记账人',
    input: '家人记账消息',
    output: '带记账人标签的月度汇总',
    constraints: ['不要共享账号密码'],
    capabilities: ['区分不同家人记账身份', '记录家庭收支账目', '按月统计各分类合计'],
    queries: ['family bookkeeping member tag'],
  };
  const hybridPlan = {
    kind: 'hybrid',
    title: 'dsh-bookkeeping + 区分记账人补件',
    rationale: '复用账本插件，只补记账人区分',
    pluginIds: ['dsh-bookkeeping'],
    gaps: [{ capability: '区分不同家人记账身份', reason: '现成插件无多人身份标签字段' }],
    steps: [
      { capability: '区分不同家人记账身份', owner: 'create', sourceCapability: null, action: '补齐家人身份标记', input: '家人记账消息', output: '带成员标记流水' },
      { capability: '记录家庭收支账目', owner: 'dsh-bookkeeping', sourceCapability: '记录家庭收支账目', action: '写入账本', input: '带成员标记流水', output: '账本记录' },
      { capability: '按月统计各分类合计', owner: 'dsh-bookkeeping', sourceCapability: '按月统计各分类合计', action: '输出月度汇总', input: '账本记录', output: '带记账人标签的月度汇总' },
    ],
    limits: ['待核验'],
  };
  const validBlueprint = {
    name: '家庭记账人区分补件',
    purpose: '在不共享账号前提下区分三位家人记账记录并汇总',
    workflow: '按家人入口标记记账人后写入共享账本并查看月度汇总',
    inputs: '家人记账消息',
    outputs: '带记账人标签的月度汇总',
    ui: '无需额外复杂界面，在会话与账本摘要展示',
    data: '仅在当前工作区保存成员标签映射',
    tools: '衔接 dsh-bookkeeping 现成记账接口',
    runtime: '当前宿主工作区与官方 Creator 会话',
    scope: '不要共享账号密码；不重写 dsh-bookkeeping',
    acceptance: '三位家人的记录可区分成员并正确计入月度分类合计',
  };
  const validCreation = {
    strategy: 'extend',
    reuseAssessment: '保留 dsh-bookkeeping@1.0.0，仅补齐区分记账人薄层。',
    candidateDecisions: [{ pluginId: 'dsh-bookkeeping', decision: 'reuse', reason: '负责账本与分类合计' }],
    questions: [],
    assumptions: ['在当前工作区核对插件启用状态'],
    blueprint: validBlueprint,
  };

  let holdCreationStart = null;
  let holdCreationConfirm = null;
  let returnMalformedBlueprint = false;

  const service = createFinderService({
    historyStore: mem.historyStore,
    hostVersion: '0.3.0-rc.4',
    discovery: {
      search: async arg => {
        discoveryCalls.push(arg);
        return {
          candidates: [copy(longSelectedCandidate), copy(longUnselectedA), copy(longUnselectedB)],
          sources: [{ id: 'awesome-full', status: 'cached', total: 16552 }],
          warnings: [],
          searchedAt: '2026-12-20T04:00:00.000Z',
        };
      },
    },
    model: {
      status: () => ({ configured: true }),
      call: async arg => {
        modelCalls.push(arg);
        if (arg.system.includes('CREATION_CONFIRM_SCHEMA')) {
          if (holdCreationConfirm) await holdCreationConfirm(arg.signal);
          return { text: '```json\n' + JSON.stringify({ intent: hybridIntent, blueprint: arg.data.creation.blueprint }) + '\n```' };
        }
        if (arg.system.includes('CREATION_SCHEMA')) {
          if (holdCreationStart) await holdCreationStart(arg.signal);
          if (returnMalformedBlueprint) return { text: '{"strategy":"extend","blueprint":{}' };
          // Return fenced JSON with trailing comma to verify normalizeModelCreationDraft
          return { text: '好的，蓝图如下：\n```json\n' + JSON.stringify(validCreation).replace(/\}$/, ',}') + '\n```' };
        }
        if (arg.system.includes('仅允许 {"kind"')) {
          return { text: JSON.stringify(hybridPlan) };
        }
        return { text: JSON.stringify(hybridIntent) };
      },
    },
  });

  const handlers = new Map();
  const dispose = registerFinderRoutes(
    { get: () => ({ fetch: { register: r => { handlers.set(r.path, r.fetch); return () => {}; } } }), effect: () => {} },
    service,
  );
  t.after(dispose);

  const post = (endpoint, body, turnId) => handlers.get('/api/plugin_finder/' + endpoint)(
    new Request('http://local/api/plugin_finder/' + endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(turnId ? { 'X-Finder-Turn': turnId } : {}) },
      body: JSON.stringify(body),
    }),
  );
  const getProgress = async () => (await handlers.get('/api/plugin_finder/search-progress')(
    new Request('http://local/api/plugin_finder/search-progress'),
  )).json();

  const analyzed = await service.analyze({ request: '和家人记账，区分记账人，不要共享账号密码' });
  const planned = await service.recommend({
    taskId: analyzed.workflow.taskId,
    revisionId: analyzed.workflow.revisionId,
    intent: analyzed.intent,
  });
  const baseIds = { taskId: planned.workflow.taskId, revisionId: planned.workflow.revisionId };

  // 1) Start creation-start with X-Finder-Turn, verify live search-progress & compact READMEs, then cancel mid-flight!
  let releaseLateStart;
  let startEntered;
  const enteredPromise = new Promise(resolve => { startEntered = resolve; });
  holdCreationStart = signal => new Promise(resolve => {
    releaseLateStart = resolve;
    signal?.addEventListener('abort', () => resolve(), { once: true });
    startEntered();
  });

  const turnStartCancel = '1'.repeat(32);
  const pendingStart = post('creation-start', { ...baseIds, trigger: 'hybrid-completion', reason: '补齐区分记账人' }, turnStartCancel);
  await enteredPromise;

  const progDuringStart = await getProgress();
  assert.equal(progDuringStart.running, true);
  assert.equal(progDuringStart.events[0]?.text, '根据缺口整理补齐蓝图');
  assert.match(progDuringStart.events.at(-1)?.text ?? '', /创建蓝图/);

  // Check compact tiered READMEs & 12000 reasoning headroom maxTokens on CREATION_SYSTEM call
  const creationCall = modelCalls.at(-1);
  assert.equal(creationCall.maxTokens, 12000);
  assert.equal(creationCall.data.candidates[0].documentation.text.length, 2800);
  assert.equal(creationCall.data.candidates[2].documentation.text.length, 600);

  const cancelStartRes = await (await post('cancel-turn', { turnId: turnStartCancel })).json();
  assert.equal(cancelStartRes.stopped, true);
  releaseLateStart?.();
  const abortedStartHttp = await pendingStart;
  assert.equal(abortedStartHttp.status, 499);
  assert.equal((await abortedStartHttp.json()).error.code, 'MODEL_ABORTED');
  assert.equal((await getProgress()).outcome, 'stopped');
  assert.equal((await service.bootstrap()).workflow.revisionId, planned.workflow.revisionId, 'cancelled creation-start must write 0 revisions');

  // 2) Plain-Chinese actionable error when model returns malformed blueprint JSON
  holdCreationStart = null;
  returnMalformedBlueprint = true;
  const badStartHttp = await post('creation-start', { ...baseIds, trigger: 'hybrid-completion', reason: '补齐区分记账人' });
  assert.equal(badStartHttp.status, 502);
  const badStartBody = await badStartHttp.json();
  assert.equal(badStartBody.error.code, 'MODEL_INVALID_OUTPUT');
  assert.match(badStartBody.error.message, /补齐蓝图格式未通过校验/);
  assert.match(badStartBody.error.message, /原方案已完整保留/);
  returnMalformedBlueprint = false;

  // 3) Succeed on creation-start, then test X-Finder-Turn cancellation & zero late write on creation-update (confirm: true)
  const okStartHttp = await post('creation-start', { ...baseIds, trigger: 'hybrid-completion', reason: '补齐区分记账人' }, '2'.repeat(32));
  assert.equal(okStartHttp.status, 200);
  const draftWorkflow = (await okStartHttp.json()).workflow;
  assert.equal(draftWorkflow.creation.status, 'draft');

  let confirmEntered;
  const confirmEnteredPromise = new Promise(resolve => { confirmEntered = resolve; });
  holdCreationConfirm = signal => new Promise(resolve => {
    signal?.addEventListener('abort', () => resolve(), { once: true });
    confirmEntered();
  });

  const turnConfirmCancel = '3'.repeat(32);
  const pendingConfirm = post('creation-update', {
    taskId: draftWorkflow.taskId,
    revisionId: draftWorkflow.revisionId,
    confirm: true,
  }, turnConfirmCancel);
  await confirmEnteredPromise;

  const progDuringConfirm = await getProgress();
  assert.equal(progDuringConfirm.running, true);
  assert.equal(progDuringConfirm.events[0]?.text, '核对插件供应与工作区前提');
  assert.match(progDuringConfirm.events.at(-1)?.text ?? '', /确认补齐蓝图范围/);

  const cancelConfirmRes = await (await post('cancel-turn', { turnId: turnConfirmCancel })).json();
  assert.equal(cancelConfirmRes.stopped, true);
  const abortedConfirmHttp = await pendingConfirm;
  assert.equal(abortedConfirmHttp.status, 499);
  assert.equal((await service.bootstrap()).workflow.revisionId, draftWorkflow.revisionId, 'cancelled creation-update must write 0 revisions');

  // 4) Succeed on creation-update (confirm: true) with seedCandidates reuse
  holdCreationConfirm = null;
  const okConfirmHttp = await post('creation-update', {
    taskId: draftWorkflow.taskId,
    revisionId: draftWorkflow.revisionId,
    confirm: true,
  }, '4'.repeat(32));
  assert.equal(okConfirmHttp.status, 200);
  const readyWorkflow = (await okConfirmHttp.json()).workflow;
  assert.equal(readyWorkflow.creation.status, 'ready');
  assert.equal(readyWorkflow.creation.supply.status, 'current');
  assert.ok(discoveryCalls.at(-1).seedCandidates.some(c => c.id === 'dsh-bookkeeping'), 'confirm search must reuse verified seedCandidates');
});

test('service.recommend pins baseRevision selected plugins ahead of 6 tangential lexical matches while respecting excludedPackages and nativeOnly', async () => {
  const mem = createMemoryHistory();
  const distractors = Array.from({ length: 6 }, (_, i) => ({
    id: `distractor-${i}`,
    name: `distractor-${i}`,
    summary: '无关候选插件',
    capabilities: ['无关能力'],
    requirements: { extraApiKey: 'not-required' },
    install: { type: 'npm', packageName: `distractor-${i}`, spec: `distractor-${i}@1.0.0`, version: '1.0.0' },
    evidence: { metadata: 'manifest-checked', installation: 'not-tested', task: 'not-tested', sources: [] },
  }));

  let turnCount = 0;
  let seenRecommendArgs = null;
  const baseIntent = {
    goal: '家庭共享账本与微信记账',
    input: '微信消息',
    output: '月度汇总',
    constraints: [],
    capabilities: ['家人微信消息接入', '记录家庭收支账目', '按月统计各分类合计'],
    queries: ['family bookkeeping'],
  };
  const comboPlan = {
    kind: 'combo',
    title: '家庭账本 + 乐乐助手',
    rationale: '组合复用',
    pluginIds: ['dsh-bookkeeping', '@oxmumu3/dsh-family-assistant'],
    steps: [
      { capability: '家人微信消息接入', owner: '@oxmumu3/dsh-family-assistant', sourceCapability: '家人微信消息接入', action: '接收微信', input: '微信消息', output: '条目' },
      { capability: '记录家庭收支账目', owner: 'dsh-bookkeeping', sourceCapability: '记录家庭收支账目', action: '记账', input: '条目', output: '账本' },
      { capability: '按月统计各分类合计', owner: 'dsh-bookkeeping', sourceCapability: '按月统计各分类合计', action: '汇总', input: '账本', output: '月度汇总' },
    ],
    limits: ['待核验'],
  };

  const service = createFinderService({
    historyStore: mem.historyStore,
    hostVersion: '0.3.0-rc.4',
    discovery: {
      search: async () => {
        turnCount++;
        // Turn 1 returns real bookkeeping + family assistant; Turn 2+ lexical search misses both and returns 6 tangential distractors!
        return {
          candidates: turnCount === 1 ? [copy(BOOKKEEPING_CANDIDATE), copy(FAMILY_ASSISTANT_CANDIDATE)] : copy(distractors),
          sources: [{ id: 'awesome-full', status: 'cached', total: 16552 }],
          warnings: [],
          searchedAt: '2026-12-20T05:00:00.000Z',
        };
      },
    },
    model: {
      status: () => ({ configured: true }),
      call: async arg => {
        if (arg.system.includes('仅允许 {"kind"')) {
          seenRecommendArgs = arg;
          if (turnCount === 1) return { text: JSON.stringify(comboPlan) };
          return {
            text: JSON.stringify({
              kind: 'hybrid',
              title: '保留 dsh-bookkeeping + 离线 CSV 汇总',
              rationale: '继续复用 dsh-bookkeeping',
              pluginIds: ['dsh-bookkeeping'],
              gaps: [{ capability: '家人微信消息接入', reason: '改为离线 CSV 导入层' }],
              steps: [
                { capability: '家人微信消息接入', owner: 'create', sourceCapability: null, action: '补齐 CSV 导入', input: 'CSV', output: '条目' },
                { capability: '记录家庭收支账目', owner: 'dsh-bookkeeping', sourceCapability: '记录家庭收支账目', action: '记账', input: '条目', output: '账本' },
                { capability: '按月统计各分类合计', owner: 'dsh-bookkeeping', sourceCapability: '按月统计各分类合计', action: '汇总', input: '账本', output: '月度汇总' },
              ],
              limits: ['待核验'],
            }),
          };
        }
        return { text: JSON.stringify(baseIntent) };
      },
    },
  });

  const a = await service.analyze({ request: '家庭微信记账' });
  const t1 = await service.recommend({ taskId: a.workflow.taskId, revisionId: a.workflow.revisionId, intent: a.intent });
  assert.deepEqual(t1.workflow.plan.pluginIds, ['dsh-bookkeeping', '@oxmumu3/dsh-family-assistant']);

  // Turn 2: lexical search returns 6 distractors, and user explicitly excludes @oxmumu3/dsh-family-assistant while keeping dsh-bookkeeping
  const t2 = await service.recommend({
    taskId: t1.workflow.taskId,
    revisionId: t1.workflow.revisionId,
    intent: { ...baseIntent, goal: '改为离线 CSV 记账并保留账本汇总' },
    feedbackText: '不要用乐乐家庭助手了，改成离线 CSV 汇总',
    excludedPackages: ['@oxmumu3/dsh-family-assistant'],
  });
  assert.equal(seenRecommendArgs.maxTokens, 12000);
  assert.equal(seenRecommendArgs.data.candidates[0].id, 'dsh-bookkeeping', 'non-excluded baseRevision plugin must stay pinned at slot 0');
  assert.equal(seenRecommendArgs.data.candidates[0].previouslySelected, true);
  assert.equal(seenRecommendArgs.data.candidates.some(c => c.id === '@oxmumu3/dsh-family-assistant'), false, 'excludedPackages must still filter out rejected baseRevision plugin');
  assert.deepEqual(t2.workflow.plan.pluginIds, ['dsh-bookkeeping']);
});
