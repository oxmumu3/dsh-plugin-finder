import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createIsoStack, createLego } from '../src/v8-lego.js';
import { createHomeView } from '../src/v8-home-view.js';
import { createPlanSurface } from '../src/v8-plan-view.js';
import { v8Css } from '../src/v8-style.js';

const h = (type, props, ...children) => ({ type, props: props ?? {}, children });
const nodes = node => Array.isArray(node)
  ? node.flatMap(nodes)
  : node && typeof node === 'object'
    ? [
      node,
      ...(typeof node.type === 'function' ? nodes(node.type({ ...node.props, children: node.children })) : []),
      ...nodes(node.children),
    ]
    : [];
const hasClass = (node, cls) => String(node?.props?.className || '').split(/\s+/).includes(cls);
const content = node => node == null ? '' : typeof node !== 'object' ? String(node) : Array.isArray(node) ? node.map(content).join(' ') : content(node.children);

const fakeReact = (initialMode = 'ask') => ({
  Fragment: Symbol.for('react.fragment'),
  createElement: h,
  useRef: initial => ({ current: initial }),
  useState: initial => [typeof initial === 'function' ? initial() : initialMode || initial, () => {}],
  useEffect: () => {},
});

test('v0.16.0 renders pure 1x2 two-stud green-mark 3D LEGO bricks without black ink marks', async () => {
  const React = fakeReact();
  const Lego = createLego(React);
  const IsoStack = createIsoStack(React);

  const markTree = Lego({ kinds: ['mark'], label: '发现好插件' });
  const markLayers = nodes(markTree).filter(n => n.type === 'g' && n.props['data-brick-layer'] === '1');
  assert.equal(markLayers.length, 1);
  assert.equal(nodes(markLayers[0]).filter(n => hasClass(n, 'iso-stud-cap')).length, 2, '1x2 brick must have 2 studs');
  assert.equal(JSON.stringify(markLayers[0]).includes('var(--ink)'), false, 'mark brick must use green (--ok), zero var(--ink)');
  assert.ok(JSON.stringify(markLayers[0]).includes('var(--ok)'), 'mark brick must use var(--ok)');

  const planStack = IsoStack({
    blocks: [{ kind: 'have', installed: true }, { kind: 'have', installed: false }, { kind: 'build' }],
    planKind: 'hybrid',
    loop: true,
  });
  const stackNodes = nodes(planStack);
  assert.equal(stackNodes.filter(n => hasClass(n, 'iso-loop-top')).length, 1);
  assert.equal(stackNodes.filter(n => hasClass(n, 'iso-loop-mid')).length, 1);
  assert.equal(stackNodes.filter(n => hasClass(n, 'iso-loop-shadow')).length, 1);
  for (const layer of stackNodes.filter(n => n.type === 'g' && n.props['data-brick-layer'] === '1')) {
    assert.equal(nodes(layer).filter(n => hasClass(n, 'iso-stud-cap')).length, 2);
  }

  const iconSvg = await readFile(new URL('../icon.svg', import.meta.url), 'utf8');
  assert.ok(iconSvg.includes('#3ac482') && iconSvg.includes('ellipse'), 'icon.svg should use green 1x2 3D brick');
  assert.match(v8Css, /@keyframes pf8IsoSnapTop/);
  assert.match(v8Css, /prefers-reduced-motion:\s*reduce/);
});

test('v0.16.0 HomeView merges search inputs, shows 3-color legend, clean lists, and 6-card 1-hop Store Entry A', () => {
  const React = fakeReact('ask');
  const HomeView = createHomeView(React);
  const openCommunityCalls = [];

  const tree = HomeView({
    state: {
      homeRequest: '',
      history: [
        { taskId: 't1', title: '每周五汇总', planKind: 'hybrid', updatedAt: '2026-12-07T08:00:00Z' },
      ],
      historyTotal: 1,
      installedPlugins: ['dsh-taskboard', 'dsh-cost-meter'],
      updatesSummary: {
        updatableCount: 1,
        items: [
          { id: 'dsh-taskboard', title: '多项目看板', installed: '0.3.0', hasUpdate: false },
          { id: 'dsh-cost-meter', title: '费用统计', installed: '1.9.60', targetVersion: '1.9.62', sourceKind: 'npm', hasUpdate: true },
        ],
      },
      tokenSavings: { totalTokens: 4_050_000, reuseCount: 2, createCount: 1 },
    },
    controller: {
      openTask: () => {},
      showHistory: () => {},
      showUpdates: () => {},
      searchHome: () => {},
      setHomeRequest: () => {},
    },
    busy: false,
    modelReady: true,
    locked: false,
    homeInput: { current: null },
    shortcut: () => {},
    featured: [{ id: 'f1', title: '把会话收进看板', subtitle: 'Super Agent', version: '0.3.0' }],
    onFeatured: () => {},
    onCommunity: intent => openCommunityCalls.push(intent),
    overview: {
      total: 11979,
      fetchedAt: '2026-12-07T00:00:00Z',
      categories: [
        { id: 'office', label: '办公与工具', count: 2812 },
        { id: 'content', label: '内容与输入', count: 608 },
      ],
    },
    tokenSavings: { totalTokens: 4_050_000, reuseCount: 2, createCount: 1 },
    onOpenLedger: () => {},
  });

  const all = nodes(tree);
  // Single merged input (no #pfv_store_search)
  assert.equal(all.filter(n => n.type === 'input' || n.type === 'textarea').length, 1);
  assert.equal(all.filter(n => n.props?.id === 'pfv_store_search').length, 0);

  // First-screen 3-color semantic legend inside Hero
  const legend = all.find(n => hasClass(n, 'pf8_color_legend'));
  assert.ok(legend);
  assert.equal(nodes(legend).filter(n => hasClass(n, 'pf8_legend_item')).length, 3);
  assert.match(content(legend), /本机已装好.*社区现成可直装.*还没现成的，陪你一起做/);

  // Named update summary card in right hero
  const updCard = all.find(n => hasClass(n, 'pf8_upd_card'));
  assert.ok(updCard);
  assert.match(content(updCard), /本机已装.*2.*个/);
  assert.match(content(updCard), /费用统计.*1\.9\.60 → 1\.9\.62/);

  // Featured rows are clean (zero SVG bricks inside ul.pf8_feat)
  const featList = all.find(n => hasClass(n, 'pf8_feat'));
  assert.equal(nodes(featList).filter(n => n.type === 'svg').length, 0);

  // Store Entry A 6-card grid 1-hop jump directly into store
  const catCards = all.filter(n => hasClass(n, 'pf8_cat_card'));
  assert.equal(catCards.length, 2);
  catCards[0].props.onClick();
  assert.deepEqual(openCommunityCalls, [{ categoryId: 'office' }]);
});

test('v0.16.0 PlanSurface renders looping IsoStack in header and 3D bricks in pf8_blk_top', () => {
  const React = fakeReact();
  const planSurface = createPlanSurface(React);
  const sol = planSurface.solution({
    request: '每周五汇总进展',
    plan: {
      kind: 'hybrid',
      title: '两块现成的拼起来，再补一块。',
      rationale: '复用现成主干，只补自动汇总导出。',
      pluginIds: ['p1', 'p2'],
      gaps: [{ capability: '每周五自动汇总', reason: '按格式定时触发' }],
      steps: [],
    },
    candidates: [
      { id: 'p1', name: 'dsh-taskboard', summary: '读看板' },
      { id: 'p2', name: 'dsh-md-studio', summary: '出简报' },
    ],
    installedPlugins: ['dsh-taskboard'],
    discovery: { sources: [{ id: 'awesome', title: '社区目录', status: 'live', total: 11979, used: 2 }] },
    actions: [],
  });

  const all = nodes(sol);
  assert.equal(all.filter(n => hasClass(n, 'pf8_plan_iso_box')).length, 1);
  assert.equal(all.filter(n => hasClass(n, 'iso-loop-top')).length, 1);
  assert.equal(all.filter(n => n.type === 'svg' && hasClass(n, 'pf8_blk_iso')).length, 3);
});
