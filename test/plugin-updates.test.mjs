import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';

import { createPluginUpdateManager } from '../src/plugin-updates.js';
import { createUpdatesView, isAttentionItem, hasActionableUpdate } from '../src/updates-view.js';
import { createHomeView } from '../src/v8-home-view.js';
import { renderPluginDetailView } from '../src/plugin-detail-view.js';

const React = {
  Fragment: Symbol.for('react.fragment'),
  createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
  useState: init => [typeof init === 'function' ? init() : init, () => {}],
  useEffect: () => {},
  useRef: init => ({ current: init }),
};
const nodes = node => Array.isArray(node) ? node.flatMap(nodes) : node && typeof node === 'object' ? [node, ...nodes(node.children)] : [];
const text = node => node == null ? '' : typeof node !== 'object' ? String(node) : Array.isArray(node) ? node.map(text).join(' ') : text(node.children);

function createMemoryStore() {
  let value = 'null';
  return {
    read: async () => JSON.parse(value),
    write: async next => { value = JSON.stringify(next); },
  };
}

function createFakeCtx({ profileDir, bundles, plugins = [], managerOverrides = {} }) {
  const bus = new EventEmitter();
  const state = { bundles: structuredClone(bundles), plugins: structuredClone(plugins) };
  const calls = [];
  const manager = {
    listBundles: async () => structuredClone(state.bundles),
    listPlugins: async () => structuredClone(state.plugins),
    updateBundle: async (name, version) => {
      calls.push({ op: 'updateBundle', name, version });
      const b = state.bundles.find(x => x.name === name);
      if (b) { b.version = version; b.source = `${name}@${version}`; }
      return { result: { application: 'applied' } };
    },
    removeBundle: async name => {
      calls.push({ op: 'removeBundle', name });
      const b = state.bundles.find(x => x.name === name);
      if (b) b.installed = false;
      return { application: 'applied' };
    },
    installBundle: async (spec) => {
      calls.push({ op: 'installBundle', spec });
      const m = /^(?:npm:)?((?:@[a-z0-9._-]+\/)?[a-z0-9._-]+)@([0-9]+\.[0-9]+\.[0-9]+.*)$/.exec(spec);
      if (m) {
        let b = state.bundles.find(x => x.name === m[1]);
        if (!b) { b = { name: m[1], installed: true, enabled: true, availability: 'profile', official: false }; state.bundles.push(b); }
        b.installed = true; b.version = m[2]; b.source = `${m[1]}@${m[2]}`; b.update = 'registry';
      } else if (spec.startsWith('file:')) {
        const b = state.bundles.find(x => spec.includes('family') ? x.name === '@oxmumu3/dsh-family-assistant' : x.installed === false);
        if (b) { b.installed = true; b.source = spec; b.version = '0.2.9'; b.update = undefined; }
      }
      return { application: 'applied' };
    },
    ...managerOverrides,
  };
  return {
    ctx: {
      get: name => name === 'pluginManager' ? manager : name === 'profileContext' ? { dir: profileDir } : undefined,
      on: (evt, fn) => { bus.on(evt, fn); return () => bus.off(evt, fn); },
    },
    bus,
    state,
    calls,
  };
}

test('classifies npm, file (.tgz with npm update), private .tgz, link, official, selfUpdate, startupCritical, and incompatible latest', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'finder-upd-cls-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(path.join(dir, 'node_modules/dsh-project-kanban'), { recursive: true });
  await writeFile(path.join(dir, 'node_modules/dsh-project-kanban/package.json'), JSON.stringify({
    name: 'dsh-project-kanban', version: '0.8.3', dsh: { client: { immediately: true } },
  }));
  await mkdir(path.join(dir, 'node_modules/dsh-consumer'), { recursive: true });
  await writeFile(path.join(dir, 'node_modules/dsh-consumer/package.json'), JSON.stringify({
    name: 'dsh-consumer', version: '1.0.0', dsh: { client: { inject: ['dsh-shared-dep'] } },
  }));

  const bundles = [
    { name: '@oxmumu3/dsh-project-companion', installed: true, enabled: true, version: '0.44.1', source: '@oxmumu3/dsh-project-companion@0.44.1', update: 'registry' },
    { name: '@oxmumu3/dsh-family-assistant', installed: true, enabled: true, version: '0.2.9', source: 'file:/tmp/family-0.2.9.tgz' },
    { name: '@private/internal-tool', installed: true, enabled: true, version: '0.1.0', source: 'file:/tmp/internal.tgz' },
    { name: '@local/dev-plugin', installed: true, enabled: true, version: '0.1.0', source: 'link:/tmp/dev' },
    { name: '@deepseek-ai/dsh-subagent-codex', installed: true, enabled: true, official: true, version: '0.2.3-alpha.2', source: 'installation' },
    { name: '@oxmumu3/dsh-plugin-finder', installed: true, enabled: true, version: '0.14.0', source: '@oxmumu3/dsh-plugin-finder@0.14.0', update: 'registry' },
    { name: 'dsh-project-kanban', installed: true, enabled: true, version: '0.8.3', source: 'dsh-project-kanban@0.8.3', update: 'registry' },
    { name: 'dsh-shared-dep', installed: true, enabled: true, version: '1.0.0', source: 'dsh-shared-dep@1.0.0', update: 'registry' },
    { name: 'dsh-consumer', installed: true, enabled: true, version: '1.0.0', source: 'dsh-consumer@1.0.0', update: 'registry' },
    { name: 'dsh-obsidian-board', installed: true, enabled: true, version: '0.2.4', source: 'dsh-obsidian-board@0.2.4', update: 'registry' },
  ];

  const { ctx } = createFakeCtx({
    profileDir: dir,
    bundles,
    managerOverrides: {
      listVersions: async name => {
        if (name === '@oxmumu3/dsh-project-companion') {
          return { status: 'listed', versions: [{ version: '0.44.2', prerelease: false, bundle: true }] };
        }
        if (name === 'dsh-obsidian-board') {
          return {
            status: 'listed',
            versions: [
              { version: '0.4.0', prerelease: false, bundle: true, incompatible: { requirements: { 'engines.dsh': '>=0.3.0-0' } } },
              { version: '0.2.6', prerelease: false, bundle: true },
            ],
          };
        }
        if (name === '@oxmumu3/dsh-plugin-finder') {
          return { status: 'listed', versions: [{ version: '0.15.0', prerelease: false, bundle: true }] };
        }
        return { status: 'listed', versions: [] };
      },
    },
  });

  const fetchImpl = async url => {
    const u = String(url);
    if (u.includes('dsh-family-assistant')) {
      return Response.json({
        'dist-tags': { latest: '0.2.12' },
        versions: {
          '0.2.12': { name: '@oxmumu3/dsh-family-assistant', version: '0.2.12', description: 'Family assistant update', engines: { dsh: '0.2.3-alpha.2' }, dsh: { bundle: { patch: './cordis.patch.yml' } } },
        },
      });
    }
    return new Response('Not Found', { status: 404 });
  };

  const mgr = createPluginUpdateManager({ ctx, store: createMemoryStore(), hostVersion: '0.2.3-alpha.2', fetchImpl, allowNetworkInTests: true });
  t.after(() => mgr.close());

  const status = await mgr.scan({ force: true });
  const byId = new Map(status.items.map(i => [i.id, i]));
  assert.equal(byId.get('@oxmumu3/dsh-project-companion').bestCompatibleVersion, '0.44.2');
  assert.equal(byId.get('@oxmumu3/dsh-family-assistant').sourceKind, 'file');
  assert.equal(byId.get('@oxmumu3/dsh-family-assistant').canSwitchToNpm, true);
  assert.equal(byId.get('@oxmumu3/dsh-family-assistant').bestCompatibleVersion, '0.2.12');
  assert.equal(byId.get('@private/internal-tool').sourceKind, 'file-private');
  assert.equal(byId.get('@local/dev-plugin').sourceKind, 'link');
  assert.equal(byId.get('@deepseek-ai/dsh-subagent-codex').sourceKind, 'official');
  assert.equal(byId.get('@oxmumu3/dsh-plugin-finder').selfUpdate, true);
  assert.equal(byId.get('dsh-project-kanban').startupCritical, true);
  assert.equal(byId.get('dsh-shared-dep').startupCritical, true);
  assert.equal(byId.get('dsh-obsidian-board').latestVersion, '0.4.0');
  assert.equal(byId.get('dsh-obsidian-board').bestCompatibleVersion, '0.2.6');
  assert.match(byId.get('dsh-obsidian-board').incompatibleReason, /0\.3\.0/);
});

test('respects CI non-loopback network gate and emits zero fetch calls', async t => {
  let fetches = 0;
  const prev = globalThis.__dshCiNetwork;
  globalThis.__dshCiNetwork = { nonLoopbackAllowed: false };
  t.after(() => { globalThis.__dshCiNetwork = prev; });

  const { ctx } = createFakeCtx({
    profileDir: null,
    bundles: [{ name: 'dsh-md-studio', installed: true, enabled: true, version: '1.2.0', source: 'dsh-md-studio@1.2.0', update: 'registry' }],
  });
  const mgr = createPluginUpdateManager({
    ctx, store: createMemoryStore(), hostVersion: '0.2.3-alpha.2',
    fetchImpl: async () => { fetches += 1; return new Response('{}'); },
    allowNetworkInTests: false,
  });
  t.after(() => mgr.close());

  const res = await mgr.scan({ force: true });
  assert.equal(res.available, true);
  assert.equal(fetches, 0);
});

test('performs serial batch update via updateBundle, fallback remove+install, tracks pendingRestartCount and rollback', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'finder-upd-batch-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(path.join(dir, 'node_modules/dsh-alpha'), { recursive: true });
  await writeFile(path.join(dir, 'node_modules/dsh-alpha/package.json'), JSON.stringify({ name: 'dsh-alpha', version: '1.0.0', dsh: { client: { platform: 'web' } } }));

  const bundles = [
    { name: 'dsh-alpha', installed: true, enabled: true, version: '1.0.0', source: 'dsh-alpha@1.0.0', update: 'registry' },
    { name: 'dsh-beta', installed: true, enabled: true, version: '2.0.0', source: 'dsh-beta@2.0.0', update: 'registry' },
  ];
  // Omit updateBundle to also test fallback path
  const { ctx, calls } = createFakeCtx({
    profileDir: dir,
    bundles,
    managerOverrides: {
      updateBundle: undefined,
      listVersions: async name => ({
        status: 'listed',
        versions: [{ version: name === 'dsh-alpha' ? '1.0.1' : '2.1.0', prerelease: false, bundle: true }],
      }),
    },
  });
  const mgr = createPluginUpdateManager({ ctx, store: createMemoryStore(), hostVersion: '0.2.3-alpha.2', fetchImpl: async () => new Response('', { status: 404 }), allowNetworkInTests: true });
  t.after(() => mgr.close());

  await mgr.scan({ force: true });
  const batch = await mgr.applyUpdates({ items: [{ packageName: 'dsh-alpha' }, { packageName: 'dsh-beta' }] });
  assert.equal(batch.started, true);
  assert.equal(batch.status.pendingRestartCount, 1);
  assert.equal(batch.status.history.length, 2);
  assert.ok(calls.some(c => c.op === 'removeBundle' && c.name === 'dsh-alpha'));
  assert.ok(calls.some(c => c.op === 'installBundle' && c.spec === 'dsh-alpha@1.0.1'));

  const alphaRecord = batch.status.history.find(h => h.pluginId === 'dsh-alpha');
  const afterRollback = await mgr.rollback({ historyId: alphaRecord.id });
  assert.equal(afterRollback.items.find(i => i.id === 'dsh-alpha').installed, '1.0.0');
  assert.equal(afterRollback.history.find(h => h.id === alphaRecord.id).rolledBack, true);
});

test('file: .tgz switch requires confirmSwitch and rolls back to original .tgz on install failure', async t => {
  const { ctx, state, calls } = createFakeCtx({
    profileDir: null,
    bundles: [{ name: '@oxmumu3/dsh-family-assistant', installed: true, enabled: true, version: '0.2.9', source: 'file:/tmp/family-0.2.9.tgz' }],
    managerOverrides: {
      installBundle: async spec => {
        calls.push({ op: 'installBundle', spec });
        if (spec.startsWith('@oxmumu3/dsh-family-assistant@')) return { application: 'failed', error: { diagnostic: 'network err' } };
        const b = state.bundles.find(x => x.name === '@oxmumu3/dsh-family-assistant');
        if (b) { b.installed = true; b.source = spec; b.version = '0.2.9'; }
        return { application: 'applied' };
      },
    },
  });
  const fetchImpl = async () => Response.json({
    'dist-tags': { latest: '0.2.12' },
    versions: { '0.2.12': { name: '@oxmumu3/dsh-family-assistant', version: '0.2.12', engines: { dsh: '0.2.3-alpha.2' }, dsh: { bundle: { patch: './cordis.patch.yml' } } } },
  });
  const mgr = createPluginUpdateManager({ ctx, store: createMemoryStore(), hostVersion: '0.2.3-alpha.2', fetchImpl, allowNetworkInTests: true });
  t.after(() => mgr.close());

  await mgr.scan({ force: true });
  await assert.rejects(() => mgr.applyUpdates({ items: [{ packageName: '@oxmumu3/dsh-family-assistant' }] }), { code: 'INVALID_INPUT' });

  const res = await mgr.applyUpdates({ items: [{ packageName: '@oxmumu3/dsh-family-assistant' }], confirmSwitch: true });
  assert.equal(res.status.activeRun.failedCount, 1);
  assert.ok(calls.some(c => c.op === 'installBundle' && c.spec === 'file:/tmp/family-0.2.9.tgz'));
  assert.equal(state.bundles[0].installed, true);
  assert.equal(state.bundles[0].source, 'file:/tmp/family-0.2.9.tgz');
});

test('self-update must run alone and requires confirmSelf', async t => {
  const { ctx } = createFakeCtx({
    profileDir: null,
    bundles: [
      { name: '@oxmumu3/dsh-plugin-finder', installed: true, enabled: true, version: '0.14.0', source: '@oxmumu3/dsh-plugin-finder@0.14.0', update: 'registry' },
      { name: 'dsh-alpha', installed: true, enabled: true, version: '1.0.0', source: 'dsh-alpha@1.0.0', update: 'registry' },
    ],
    managerOverrides: {
      listVersions: async name => ({
        status: 'listed',
        versions: [{ version: name === '@oxmumu3/dsh-plugin-finder' ? '0.15.0' : '1.0.1', prerelease: false, bundle: true }],
      }),
    },
  });
  const mgr = createPluginUpdateManager({ ctx, store: createMemoryStore(), hostVersion: '0.2.3-alpha.2', fetchImpl: async () => new Response('', { status: 404 }), allowNetworkInTests: true });
  t.after(() => mgr.close());

  await mgr.scan({ force: true });
  await assert.rejects(() => mgr.applyUpdates({ items: [{ packageName: '@oxmumu3/dsh-plugin-finder' }, { packageName: 'dsh-alpha' }], confirmSelf: true }), { code: 'INVALID_INPUT' });
  await assert.rejects(() => mgr.applyUpdates({ items: [{ packageName: '@oxmumu3/dsh-plugin-finder' }] }), { code: 'INVALID_INPUT' });

  const ok = await mgr.applyUpdates({ items: [{ packageName: '@oxmumu3/dsh-plugin-finder' }], confirmSelf: true });
  assert.equal(ok.status.pendingRestartCount, 1);
  assert.equal(ok.status.items.find(i => i.id === '@oxmumu3/dsh-plugin-finder').installed, '0.15.0');
});

test('queues updates during running session and drains after idleQuietMs when session returns idle', async t => {
  const { ctx, bus } = createFakeCtx({
    profileDir: null,
    bundles: [{ name: 'dsh-alpha', installed: true, enabled: true, version: '1.0.0', source: 'dsh-alpha@1.0.0', update: 'registry' }],
    managerOverrides: {
      listVersions: async () => ({ status: 'listed', versions: [{ version: '1.0.1', prerelease: false, bundle: true }] }),
    },
  });
  const mgr = createPluginUpdateManager({ ctx, store: createMemoryStore(), hostVersion: '0.2.3-alpha.2', fetchImpl: async () => new Response('', { status: 404 }), allowNetworkInTests: true, idleQuietMs: 15 });
  t.after(() => mgr.close());

  bus.emit('agent/status', { agent: { id: 'sess-1' }, status: 'running' });
  await mgr.scan({ force: true });
  const queued = await mgr.applyUpdates({ items: [{ packageName: 'dsh-alpha' }] });
  assert.equal(queued.queued, true);
  assert.deepEqual(queued.queuedIds, ['dsh-alpha']);

  bus.emit('agent/status', { agent: { id: 'sess-1' }, status: 'idle' });
  await new Promise(r => setTimeout(r, 45));
  await mgr.waitForIdleWork();
  const after = await mgr.status();
  assert.equal(after.items.find(i => i.id === 'dsh-alpha').installed, '1.0.1');
  assert.equal(after.queuedIds.length, 0);
});

test('opt-in idle auto-update enforces trusted scope, minor/patch guard, and skips file/startupCritical/selfUpdate', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'finder-upd-auto-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(path.join(dir, 'node_modules/dsh-critical'), { recursive: true });
  await writeFile(path.join(dir, 'node_modules/dsh-critical/package.json'), JSON.stringify({ name: 'dsh-critical', version: '1.0.0', dsh: { client: { immediately: true } } }));

  const bundles = [
    { name: '@oxmumu3/dsh-project-companion', installed: true, enabled: true, version: '0.44.1', source: '@oxmumu3/dsh-project-companion@0.44.1', update: 'registry' },
    { name: '@oxmumu3/dsh-superagent', installed: true, enabled: true, version: '0.3.0', source: '@oxmumu3/dsh-superagent@0.3.0', update: 'registry' },
    { name: '@oxmumu3/dsh-family-assistant', installed: true, enabled: true, version: '0.2.9', source: 'file:/tmp/family.tgz' },
    { name: 'dsh-critical', installed: true, enabled: true, version: '1.0.0', source: 'dsh-critical@1.0.0', update: 'registry' },
    { name: 'dsh-untrusted', installed: true, enabled: true, version: '1.0.0', source: 'dsh-untrusted@1.0.0', update: 'registry' },
    { name: '@oxmumu3/dsh-plugin-finder', installed: true, enabled: true, version: '0.14.0', source: '@oxmumu3/dsh-plugin-finder@0.14.0', update: 'registry' },
  ];
  const { ctx } = createFakeCtx({
    profileDir: dir,
    bundles,
    managerOverrides: {
      listVersions: async name => ({
        status: 'listed',
        versions: [{
          version: name === '@oxmumu3/dsh-project-companion' ? '0.44.2'
            : name === '@oxmumu3/dsh-superagent' ? '1.0.0' // major bump blocked!
              : '1.0.1',
          prerelease: false, bundle: true,
        }],
      }),
    },
  });
  const mgr = createPluginUpdateManager({ ctx, store: createMemoryStore(), hostVersion: '0.2.3-alpha.2', fetchImpl: async () => new Response('', { status: 404 }), allowNetworkInTests: true, idleQuietMs: 15 });
  t.after(() => mgr.close());

  await mgr.scan({ force: true });
  await mgr.updateSettings({ mode: 'auto', scope: 'trusted', minorPatchOnly: true });
  await new Promise(r => setTimeout(r, 45));
  await mgr.waitForIdleWork();

  const s = await mgr.status();
  assert.equal(s.items.find(i => i.id === '@oxmumu3/dsh-project-companion').installed, '0.44.2');
  assert.equal(s.items.find(i => i.id === '@oxmumu3/dsh-superagent').installed, '0.3.0');
  assert.equal(s.items.find(i => i.id === '@oxmumu3/dsh-family-assistant').installed, '0.2.9');
  assert.equal(s.items.find(i => i.id === 'dsh-critical').installed, '1.0.0');
  assert.equal(s.items.find(i => i.id === 'dsh-untrusted').installed, '1.0.0');
  assert.equal(s.items.find(i => i.id === '@oxmumu3/dsh-plugin-finder').installed, '0.14.0');
  assert.equal(s.lastAutoRunSummary.count, 1);
  assert.equal(s.lastAutoRunSummary.items[0].pluginId, '@oxmumu3/dsh-project-companion');
});

test('AI brief calls model only on-demand and caches subsequent requests', async t => {
  let modelCalls = 0;
  const { ctx } = createFakeCtx({
    profileDir: null,
    bundles: [{ name: 'dsh-md-studio', installed: true, enabled: true, version: '1.2.0', source: 'dsh-md-studio@1.2.0', update: 'registry' }],
    managerOverrides: {
      listVersions: async () => ({ status: 'listed', versions: [{ version: '1.3.7', prerelease: false, bundle: true }] }),
    },
  });
  const mgr = createPluginUpdateManager({
    ctx, store: createMemoryStore(), hostVersion: '0.2.3-alpha.2',
    model: { call: async () => { modelCalls += 1; return { text: '渲染提速 40%，放心升级。' }; } },
    fetchImpl: async () => new Response('', { status: 404 }),
    allowNetworkInTests: true,
  });
  t.after(() => mgr.close());

  await mgr.scan({ force: true });
  assert.equal(modelCalls, 0);
  const first = await mgr.summarizeBrief({ packageName: 'dsh-md-studio' });
  assert.equal(modelCalls, 1);
  assert.equal(first.cached, false);
  assert.match(first.brief, /提速/);

  const second = await mgr.summarizeBrief({ packageName: 'dsh-md-studio' });
  assert.equal(modelCalls, 1);
  assert.equal(second.cached, true);
});

test('UI components: UpdatesView, HomeView live bricks, and PluginDetailView in-place upgrade work cleanly', () => {
  const UpdatesView = createUpdatesView(React);
  const tree = UpdatesView({
    state: {
      updatesTab: 'updatable',
      updatesData: {
        hostVersion: '0.2.3-alpha.2',
        updatableCount: 2,
        pendingRestartCount: 1,
        settings: { mode: 'manual', scope: 'trusted', minorPatchOnly: true, trustedPackages: ['@oxmumu3/dsh-project-companion'] },
        items: [
          { id: '@oxmumu3/dsh-project-companion', title: 'DSH Dot', sourceKind: 'npm', installed: '0.44.1', latestVersion: '0.44.2', bestCompatibleVersion: '0.44.2', behindCount: 1, trusted: true },
          { id: '@oxmumu3/dsh-family-assistant', title: '乐乐', sourceKind: 'file', installed: '0.2.9', latestVersion: '0.2.12', bestCompatibleVersion: '0.2.12', behindCount: 3 },
        ],
        history: [],
      },
    },
    controller: { showUpdates: () => {}, closeUpdates: () => {}, setUpdatesTab: () => {}, requestUpdateBrief: () => {} },
  });
  assert.match(text(tree), /我的插件与更新/);
  assert.match(text(tree), /一键更新已选/);
  assert.match(text(tree), /切回 npm 并升级/);

  const HomeView = createHomeView(React);
  const opened = [];
  const homeTree = HomeView({
    state: {
      homeRequest: '', history: [], installedPlugins: ['@oxmumu3/dsh-project-companion'],
      updatesSummary: {
        totalCount: 1, updatableCount: 1,
        lastAutoRunSummary: { count: 1, dismissed: false, items: [{ title: 'DSH Dot', from: '0.44.1', to: '0.44.2' }] },
        items: [{ id: '@oxmumu3/dsh-project-companion', title: 'DSH Dot', installed: '0.44.1', targetVersion: '0.44.2', sourceKind: 'npm', hasUpdate: true }],
      },
    },
    controller: { showUpdates: (tab, id) => opened.push({ tab, id }), showHistory: () => {}, showFind: () => {} },
    overview: { total: 100, categories: [] },
  });
  assert.match(text(homeTree), /查看更新与一键升级/);
  assert.match(text(homeTree), /空闲自动更新已完成/);

  const upgraded = [];
  const detailTree = renderPluginDetailView({
    h: React.createElement,
    state: {
      catalogSelection: { collection: 'featured', entryId: 'dsh-dot' },
      catalogDetail: {
        detailId: 'd', collection: 'featured', entryId: 'dsh-dot', name: '@oxmumu3/dsh-project-companion',
        title: 'DSH Dot', summary: 'Companion', version: '0.44.2', requirements: [], limitations: [], installable: true,
        installation: { status: 'conflict', installed: true, enabled: true, active: true, version: '0.44.1', packageName: '@oxmumu3/dsh-project-companion' },
      },
    },
    controller: {
      closeCatalogPlugin: () => {}, refreshCatalogPlugin: () => {},
      upgradeCatalogPlugin: args => upgraded.push(args),
      showUpdates: () => {},
    },
  });
  const upgradeBtn = nodes(detailTree).find(n => n.type === 'button' && text(n).includes('从 0.44.1 升级到 0.44.2'));
  assert.ok(upgradeBtn, 'Detail view should offer in-place upgrade when upgradeCatalogPlugin is available');
  upgradeBtn.props.onClick();
  assert.deepEqual(upgraded, [{ packageName: '@oxmumu3/dsh-project-companion', currentVersion: '0.44.1', targetVersion: '0.44.2' }]);
});

test('sorts/filters manager.listVersions accurately and avoids false update on latest', async t => {
  const { ctx } = createFakeCtx({
    profileDir: null,
    bundles: [
      { name: 'dsh-sorted', installed: true, enabled: true, version: '1.1.0', source: 'dsh-sorted@1.1.0', update: 'registry' },
      { name: 'dsh-current', installed: true, enabled: true, version: '2.0.0', source: 'dsh-current@2.0.0', update: 'registry' },
    ],
    managerOverrides: {
      listVersions: async name => name === 'dsh-sorted'
        ? {
          status: 'listed',
          versions: [
            { version: '1.0.0', prerelease: false, bundle: true },
            { version: '1.1.0', prerelease: false, bundle: true },
            { version: '1.2.0', prerelease: false, bundle: true },
            { version: '1.3.0-beta.1', prerelease: true, bundle: true },
            { version: '1.3.5', prerelease: false, bundle: true },
            { version: '1.1.5', prerelease: false, bundle: true },
          ],
        }
        : {
          status: 'listed',
          versions: [
            { version: '2.0.0', prerelease: false, bundle: true },
            { version: '1.9.0', prerelease: false, bundle: true },
          ],
        },
    },
  });
  const mgr = createPluginUpdateManager({ ctx, store: createMemoryStore(), hostVersion: '0.2.3-alpha.2', fetchImpl: async () => new Response('', { status: 404 }), allowNetworkInTests: true });
  t.after(() => mgr.close());

  const res = await mgr.scan({ force: true });
  const sorted = res.items.find(i => i.id === 'dsh-sorted');
  const current = res.items.find(i => i.id === 'dsh-current');
  assert.equal(sorted.latestVersion, '1.3.5');
  assert.equal(sorted.bestCompatibleVersion, '1.3.5');
  assert.equal(sorted.behindCount, 3);
  assert.equal(current.latestVersion, '2.0.0');
  assert.equal(current.behindCount, 0);
  assert.equal(current.hasUpdate, false);
  assert.equal(res.updatableCount, 1);
});

test('blocks incompatible latest without compatible fallback and renders non-clickable host-upgrade state', async t => {
  const { ctx } = createFakeCtx({
    profileDir: null,
    bundles: [{ name: 'dsh-future-only', installed: true, enabled: true, version: '0.5.0', source: 'dsh-future-only@0.5.0', update: 'registry' }],
    managerOverrides: {
      listVersions: async () => ({
        status: 'listed',
        versions: [{ version: '0.9.0', prerelease: false, bundle: true, incompatible: { requirements: { 'engines.dsh': '>=0.4.0-0' } } }],
      }),
    },
  });
  const mgr = createPluginUpdateManager({ ctx, store: createMemoryStore(), hostVersion: '0.2.3-alpha.3', fetchImpl: async () => new Response('', { status: 404 }), allowNetworkInTests: true });
  t.after(() => mgr.close());

  const status = await mgr.scan({ force: true });
  assert.equal(status.updatableCount, 0);
  const item = status.items[0];
  assert.equal(item.bestCompatibleVersion, null);
  assert.equal(item.targetVersion, null);
  assert.equal(item.hasUpdate, false);

  await assert.rejects(
    () => mgr.applyUpdates({ items: [{ packageName: 'dsh-future-only', targetVersion: '0.9.0' }] }),
    { code: 'PLUGIN_INCOMPATIBLE', status: 409 },
  );

  const UpdatesView = createUpdatesView(React);
  const tree = UpdatesView({
    state: { updatesTab: 'attention', updatesData: status },
    controller: { showUpdates: () => {}, closeUpdates: () => {}, setUpdatesTab: () => {} },
  });
  const buttons = nodes(tree).filter(n => n.type === 'button');
  const hostBtn = buttons.find(b => text(b).includes('需升级 DSH 宿主'));
  assert.ok(hostBtn, 'Should show disabled host upgrade button');
  assert.equal(hostBtn.props.disabled, true);
  assert.equal(buttons.some(b => /升至兼容版|更新到/.test(text(b))), false);
});

test('places up-to-date selfUpdate package in 已是最新 rather than 需留意', () => {
  const selfUpToDate = {
    id: '@oxmumu3/dsh-plugin-finder',
    title: '发现好插件',
    sourceKind: 'npm',
    installed: '0.15.0',
    latestVersion: '0.15.0',
    bestCompatibleVersion: '0.15.0',
    behindCount: 0,
    selfUpdate: true,
    incompatibleReason: null,
  };
  assert.equal(hasActionableUpdate(selfUpToDate), false);
  assert.equal(isAttentionItem(selfUpToDate), false);

  const UpdatesView = createUpdatesView(React);
  const attnTree = UpdatesView({
    state: { updatesTab: 'attention', updatesData: { hostVersion: '0.2.3-alpha.3', updatableCount: 0, items: [selfUpToDate], history: [], settings: {} } },
    controller: { showUpdates: () => {}, closeUpdates: () => {}, setUpdatesTab: () => {} },
  });
  assert.match(text(attnTree), /当前没有需要特别留意的插件/);

  const upToDateTree = UpdatesView({
    state: { updatesTab: 'uptodate', updatesData: { hostVersion: '0.2.3-alpha.3', updatableCount: 0, items: [selfUpToDate], history: [], settings: {} } },
    controller: { showUpdates: () => {}, closeUpdates: () => {}, setUpdatesTab: () => {} },
  });
  assert.match(text(upToDateTree), /发现好插件/);
});

test('queued file: .tgz switch preserves confirmSwitch across idle drain', async t => {
  const { ctx, bus, state } = createFakeCtx({
    profileDir: null,
    bundles: [{ name: '@oxmumu3/dsh-family-assistant', installed: true, enabled: true, version: '0.2.9', source: 'file:/tmp/family-0.2.9.tgz' }],
  });
  const fetchImpl = async () => Response.json({
    'dist-tags': { latest: '0.2.12' },
    versions: { '0.2.12': { name: '@oxmumu3/dsh-family-assistant', version: '0.2.12', engines: { dsh: '0.2.3-alpha.2' }, dsh: { bundle: { patch: './cordis.patch.yml' } } } },
  });
  const mgr = createPluginUpdateManager({ ctx, store: createMemoryStore(), hostVersion: '0.2.3-alpha.2', fetchImpl, allowNetworkInTests: true, idleQuietMs: 15 });
  t.after(() => mgr.close());

  bus.emit('agent/status', { agent: { id: 'busy-1' }, status: 'running' });
  await mgr.scan({ force: true });
  const queued = await mgr.applyUpdates({ items: [{ packageName: '@oxmumu3/dsh-family-assistant' }], confirmSwitch: true });
  assert.equal(queued.queued, true);

  bus.emit('agent/status', { agent: { id: 'busy-1' }, status: 'idle' });
  await new Promise(r => setTimeout(r, 50));
  await mgr.waitForIdleWork();

  const after = await mgr.status();
  assert.equal(state.bundles[0].version, '0.2.12');
  assert.equal(after.items.find(i => i.id === '@oxmumu3/dsh-family-assistant').sourceKind, 'npm');
  assert.equal(after.queuedIds.length, 0);
});
