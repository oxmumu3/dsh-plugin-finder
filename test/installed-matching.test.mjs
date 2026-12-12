import test from 'node:test';
import assert from 'node:assert/strict';
import { createInstalledPluginsReader } from '../src/runtime-context.js';
import { getActiveCommunityCatalog, browseCommunity } from '../src/community-catalog.js';
import { createPlanSurface, planBlocks } from '../src/v8-plan-view.js';
import { createAgentModelAdapter } from '../src/agent-model.js';
import { createFinderService } from '../src/service.js';
import { createFinderController } from '../src/client.js';

const name = '@demo/scale';
const candidate = { id: 'scale', name: 'scale', summary: '单位换算', capabilities: ['换算'], requirements: {},
  install: { type: 'npm', spec: name + '@2.0.0', version: '2.0.0' }, evidence: { metadata: 'manifest-checked' } };
const bundle = { name, version: '2.0.0', source: name + '@2.0.0', installed: true, enabled: true,
  availability: 'profile', rows: [{ entryId: 'a', moduleName: 'a' }, { entryId: 'b', moduleName: 'b' }] };
const active = bundle.rows.map(row => ({ ...row, enabled: true, fiberPhase: 'active' }));
const read = (list, entries = active) => createInstalledPluginsReader({
  get: () => ({ listBundles: () => list, listPlugins: () => entries }),
})();
const plan = { kind: 'single', title: '换算长度', pluginIds: [candidate.id], steps: [] };
const makePlan = list => ({ plan, installedPlugins: list, candidates: [candidate] });
const block = list => planBlocks(makePlan(list))[0];
const surface = createPlanSurface({ createElement: (type, props, ...children) => ({ type, props, children }) });

test('installed filter is the exact package intersection for every scoped package in this snapshot', () => {
  const byName = new Map();
  for (const row of getActiveCommunityCatalog().entries) {
    if (!row.npmName?.startsWith('@')) continue;
    if (!byName.has(row.npmName)) byName.set(row.npmName, new Set());
    byName.get(row.npmName).add(row.id);
  }
  assert.ok(byName.size > 1000);
  for (const [name, ids] of byName) {
    const matched = new Set();
    for (let page = 1; ; page++) {
      const result = browseCommunity({ filter: 'installed', installedPlugins: [name], page, pageSize: 60 });
      result.entries.forEach(entry => matched.add(entry.id));
      if (page >= result.pages) break;
    }
    assert.deepEqual(matched, ids, name);
  }
});

test('activation needs a single matching bundle, exact version/source and all declared entries active', async () => {
  const one = await read([bundle]);
  assert.deepEqual(one, [{ name, version: '2.0.0', enabled: true, active: true, exactSource: true }]);
  assert.equal(block(one).installed, true);
  for (const [list, label] of [
    [[name], '版本待核'],
    [await read([bundle, bundle]), '版本待核'],
    [await read([{ ...bundle, version: '1.0.0' }]), '版本不同'],
    [await read([{ ...bundle, enabled: false }]), '未启用'],
    [await read([{ ...bundle, source: 'file:/private/example.tgz' }]), '来源待核'],
    [await read([bundle], active.slice(1)), '未激活'],
    [await read([bundle], [active[0], ...active]), '未激活'],
    [await read([bundle], null), '激活待核'],
    [await read([{ ...bundle, rows: [] }]), '激活待核'],
  ]) {
    const item = block(list);
    assert.equal(item.installed, false, label);
    assert.ok(item.local.label.includes(label), label);
    const tree = JSON.stringify(surface.solution({ ...makePlan(list), request: '尺寸', actions: [] }));
    assert.doesNotMatch(tree, /已装好，能直接用|pf8_blk_installed|现在是 |private\/example/);
    assert.match(tree, /方案 2\.0\.0/);
    if (label === '版本不同') assert.match(tree, /本机 1\.0\.0/);
  }
  assert.equal(block(['scale', '@other/scale']).local, null);
  assert.equal(block(await read([{ ...bundle, installed: false }])).local, null);
});

test('only eligible exact active candidates carry a boolean reuse hint, no local inventory reaches the model', async () => {
  const inventory = await read([bundle, { ...bundle, name: '@demo/other' }]);
  for (const adapt of [model => model, createAgentModelAdapter]) for (const [native, candidates, local, hint] of [
    [true, [candidate], inventory, false],
    [false, [], inventory, false],
    [false, [candidate], inventory, true],
    [false, [candidate], [name, '@demo/other'], false],
    [false, [candidate], [{ ...inventory[0], active: false }], false],
  ]) {
    let reads = 0, data;
    const service = createFinderService({
      readInstalledPlugins: async () => { reads++; return local; },
      discovery: { search: async () => ({ candidates, sources: [{ id: 'sample', status: 'live' }] }) },
      search: ({plugins}) => plugins,
      model: adapt({ status: () => ({configured: true}), call: async call => {
        data = call.data;
        return { text: JSON.stringify({ kind: 'gap', title: '待核实', rationale: '缺少材料', pluginIds: [], steps: [], limits: ['未验证'] }) };
      } }),
    });
    try {
      await service.recommend({ intent: { goal: '换算长度', input: '5 米', output: '厘米', capabilities: ['换算'], queries: ['scale'], constraints: native ? ['只用 DSH 原生能力'] : [] } });
      assert.equal(reads, native || candidates.length === 0 ? 0 : 1);
      assert.equal(data.candidates[0]?.activeHere, hint || undefined);
      assert.doesNotMatch(JSON.stringify(data), /installedPlugins|@demo\/other|@demo\/scale|exactSource/);
    } finally { service.close(); }
  }
});

test('community service reports HTTP and malformed responses as failures, preserving genuine empty pages', async () => {
  let reply;
  const controller = createFinderController({}, { fetch: async () => reply, draftStorage: {} });
  try {
    for (const value of [new Response('', {status: 503}), Response.json({ entries: [] }), Response.json({ entries: [], page: 1, pageSize: 24, total: 1, pages: 1 })]) {
      reply = value;
      await assert.rejects(controller.browseCommunity(), /插件目录/);
    }
    const empty = { entries: [], page: 1, pageSize: 24, total: 0, pages: 0 };
    reply = Response.json(empty);
    assert.deepEqual(await controller.browseCommunity(), empty);
  } finally { controller.close(); }
});
