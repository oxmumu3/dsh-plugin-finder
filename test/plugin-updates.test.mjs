import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { createFinderController } from '../src/client.js';

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function localArchive(t, name = '@oxmumu3/dsh-family-assistant', version = '0.2.9') {
  const root = await mkdtemp(path.join(os.tmpdir(), 'finder-upd-tar-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const archive = path.join(root, 'family.tgz');
  const member = (file, body) => {
    const header = Buffer.alloc(512);
    header.write('package/' + file);
    header.write(Buffer.byteLength(body).toString(8).padStart(11, '0'), 124);
    header.fill(32, 148, 156);
    header[156] = 48;
    header.write(header.reduce((a, b) => a + b, 0).toString(8).padStart(6, '0') + '\0 ', 148);
    return Buffer.concat([header, Buffer.from(body), Buffer.alloc((512 - Buffer.byteLength(body) % 512) % 512)]);
  };
  const manifest = JSON.stringify({ name, version, dsh: { bundle: { patch: './cordis.patch.yml' } } });
  await writeFile(archive, gzipSync(Buffer.concat([member('package.json', manifest), member('cordis.patch.yml', '[]\n'), Buffer.alloc(1024)])));
  return pathToFileURL(archive).href;
}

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
  const source = await localArchive(t);
  const { ctx, state, calls } = createFakeCtx({
    profileDir: null,
    bundles: [{ name: '@oxmumu3/dsh-family-assistant', installed: true, enabled: true, version: '0.2.9', source }],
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
  assert.ok(calls.some(c => c.op === 'installBundle' && c.spec === source));
  assert.equal(state.bundles[0].installed, true);
  assert.equal(state.bundles[0].source, source);
  assert.equal(res.status.activeRun.results[0].originalVerified, true);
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
  assert.equal(buttons.some(b => text(b).includes('需升级 DSH 宿主')), false, 'Should not show disabled host upgrade button');
  assert.match(text(tree), /暂不兼容/);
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
  const source = await localArchive(t);
  const { ctx, bus, state } = createFakeCtx({
    profileDir: null,
    bundles: [{ name: '@oxmumu3/dsh-family-assistant', installed: true, enabled: true, version: '0.2.9', source }],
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

const demoBundle = (name = 'dsh-demo', enabled = true) => ({ name, source: name + '@1.0.0', enabled, installed: true, version: '1.0.0', update: 'registry' });
function offline(t, options = {}) {
  const { bundles = [demoBundle()], managerOverrides, ...overrides } = options;
  const fake = createFakeCtx({ profileDir: null, bundles, managerOverrides: {
    listVersions: async () => ({ status: 'listed', versions: [{ version: '1.0.1', bundle: true }] }), ...managerOverrides,
  } });
  const mgr = createPluginUpdateManager({ ctx: fake.ctx, store: createMemoryStore(), idleQuietMs: 5,
    hostVersion: '0.2.3-alpha.2', allowNetworkInTests: true, fetchImpl: async () => ({ ok: false }), ...overrides });
  t.after(() => mgr.close());
  return { ...fake, mgr };
}
const auto = { mode: 'auto', scope: 'trusted', trustedPackages: ['dsh-demo', 'dsh-second'] };

test('never queries a private manifest or an unspecified local source, even on manual refresh', async t => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'finder-source-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const name = '@oxmumu3/dsh-family-assistant';
  const folder = path.join(dir, 'node_modules', name);
  await mkdir(folder, {recursive:true});
  await writeFile(path.join(folder, 'package.json'), JSON.stringify({name, version:'1.0.0', private:true}));
  const calls = [];
  const { ctx } = createFakeCtx({ profileDir:dir, bundles:[
    { ...demoBundle(name), source: 'file:/tmp/local.tgz' },
    { ...demoBundle('local-sample'), source: 'file:/tmp/sample.tgz' },
    { ...demoBundle('other-sample'), update: undefined, source: '' },
    { ...demoBundle('git-sample'), update:'git', source:'github:demo/sample' },
  ], managerOverrides:{listVersions: async name => { calls.push(name); }} });
  const {mgr}=offline(t,{ctx,fetchImpl:async url=>{calls.push(url);return {ok:false}}});
  await mgr.summary({triggerBackground:true});
  const result=await mgr.scan({force:true});
  assert.equal(result.items.length,4);
  assert.ok(result.items.every(p=>p.sourceKind==='file-private'));
  assert.deepEqual(calls,[]);
  await assert.rejects(mgr.applyUpdates({items:[{packageName:name,targetVersion:'1.0.1'}]}),{code:'PLUGIN_INSTALL_CONFLICT'});
});

test('missing archive aborts before removal, double failure preserves both errors and supports verified recovery', async t => {
  const name = '@oxmumu3/dsh-family-assistant';
  const source = await localArchive(t, name, '1.0.0');
  let recovering = false;
  const {mgr, state, calls} = offline(t, {
    bundles: [{ ...demoBundle(name, false), source: source + '.missing.tgz', update: undefined }],
    fetchImpl: async () => Response.json({versions:{'1.0.1':{name,version:'1.0.1',dsh:{bundle:{patch:'./cordis.patch.yml'}}}}}),
    managerOverrides: { installBundle: async (spec, opts) => {
      if (!recovering) return { application:'failed', error:{diagnostic:spec === source ? 'restore failed' : 'registry failed'} };
      assert.equal(spec,source);
      Object.assign(state.bundles[0], {installed:true,enabled:opts.enabled,source});
      return {application:'applied'};
    } },
  });
  const run = async () => { await mgr.scan({force:true}); return mgr.applyUpdates({items:[name],confirmSwitch:true}); };
  assert.equal((await run()).status.activeRun.failedCount,1);
  assert.equal(calls.length,0);
  state.bundles[0].source=source;
  const {status} = await run();
  assert.equal(state.bundles[0].installed,false);
  assert.equal(status.history[0].recoveryPending,true);
  const view=createUpdatesView(React)({state:{updatesData:status},controller:{}});
  assert.match(text(view),/registry failed/);
  assert.match(text(view),/restore failed/);
  assert.doesNotMatch(text(view),/已回滚|已恢复/);
  recovering=true;
  await mgr.rollback({historyId:status.history[0].id});
  assert.equal(state.bundles[0].installed,true);
  assert.equal(state.bundles[0].enabled,false);
});

test('explicit rollback retains disabled state and stops automatic reinstallation of that version', async t => {
  const {mgr,state,calls,ctx}=offline(t,{bundles:[demoBundle('dsh-demo', false)]});
  const manager=ctx.get('pluginManager'),install=manager.installBundle;
  manager.installBundle=async (spec,opts)=>{assert.equal(opts.enabled,false);return install(spec)};
  await mgr.scan();
  await mgr.updateSettings(auto);
  await pause(30);
  await mgr.waitForIdleWork();
  const row=(await mgr.status()).history[0];
  await mgr.rollback({historyId:row.id});
  await pause(30);
  assert.equal(state.bundles[0].enabled,false);
  assert.equal(state.bundles[0].version,'1.0.0');
  assert.equal(calls.filter(c=>c.op==='updateBundle').length,1);
  assert.equal((await mgr.status()).items[0].ignoredVersion,'1.0.1');
});

test('pause between packages when a session starts and resume only after quiet', async t=>{
  const {mgr,ctx,bus,calls}=offline(t,{bundles:[demoBundle(),demoBundle('dsh-second')]});
  const host=ctx.get('pluginManager'),update=host.updateBundle;
  host.updateBundle=async (name,v)=>{
    if(name==='dsh-demo')bus.emit('agent/status',{sessionId:'active',status:'running'});
    return update(name,v);
  };
  await mgr.scan();
  await mgr.updateSettings(auto);
  await pause(25);await mgr.waitForIdleWork();
  assert.equal(calls.length,1);
  assert.equal((await mgr.status()).sessionBusy,true);
  bus.emit('agent/status',{sessionId:'active',status:'idle'});
  await pause(25);await mgr.waitForIdleWork();
  assert.equal(calls.length,2);
});

test('host throws and host refuses both reach a terminal state without auto-retry loops', async t=>{
  for(const throws of [true,false]){
    let count=0;
    const {mgr}=offline(t,{managerOverrides:{updateBundle:async()=>{count++;if(throws)throw Error('interrupted');return {result:{application:'failed'}};}}});
    await mgr.scan();
    await mgr.updateSettings(auto);
    await pause(35);await mgr.waitForIdleWork();
    assert.equal(count,1);
    assert.equal((await mgr.status()).activeRun.done,true);
    const manual=await mgr.applyUpdates({items:['dsh-demo']});
    assert.equal(manual.status.activeRun.failedCount,1);
    assert.equal(count,2);
  }
});

test('home marks initial scan pending, refreshes after TTL and clears the manual checking flag', async t=>{
  let now=100000000,version='1.0.1',checks=0;
  const {mgr}=offline(t,{now:()=>now,managerOverrides:{listVersions:async()=>{checks++;return {status:'listed',versions:[{version,bundle:true}]};}}});
  const initial=await mgr.summary({triggerBackground:true});
  assert.equal(initial.checking,true);
  await mgr.scan();
  assert.equal((await mgr.status()).updatableCount,1);
  now+=3600*1000;version='1.0.2';
  await mgr.summary({triggerBackground:true});
  await mgr.scan();
  assert.equal((await mgr.status()).items[0].targetVersion,version);
  assert.equal(checks,2);
  const checked=await mgr.scan({force:true});
  assert.equal(checked.checking,false);
  const tree=createUpdatesView(React)({state:{updatesData:checked},controller:{}});
  assert.equal(nodes(tree).find(n=>n.type==='button'&&text(n)==='重新检查').props.disabled,false);
});

test('detail page does not manufacture source or self approvals, and file-based self-update obtains both', async t=>{
  const payloads=[];
  const c=createFinderController({}, {fetch:async (url,opts)=>{payloads.push(JSON.parse(opts.body));return Response.json({started:false})}});
  t.after(()=>c.close());
  await c.upgradeCatalogPlugin({packageName:'dsh-demo',targetVersion:'1.0.1'});
  assert.equal(payloads.length,1);
  assert.ok(!payloads[0].confirmSelf && !payloads[0].confirmSwitch);
  let confirm,request;
  const item={...demoBundle(),id:'@oxmumu3/dsh-plugin-finder',source:'file:/example.tgz',sourceKind:'file',selfUpdate:true,installed:'1.0.0',latestVersion:'1.0.1'};
  const view=createUpdatesView(React)({state:{updatesTab:'attention',updatesData:{items:[item]}},controller:{applyUpdates:r=>{request=r}},onRequestConfirm:spec=>{confirm=spec}});
  nodes(view).find(n=>n.type==='button'&&text(n)==='单独更新自身').props.onClick();
  assert.ok(!request);
  assert.match(confirm.title,/单独更新.*npm/);
  confirm.onConfirm();
  assert.equal(request.confirmSelf,true);
  assert.equal(request.confirmSwitch,true);
});

test('successful foreground update refreshes the open detail and clears its busy state', async t => {
  const calls = [];
  const c = createFinderController({}, { fetch: async url => {
    const path = url.split('/').at(-1);
    calls.push(path);
    if (path === 'updates-apply') return Response.json({
      started: true, status: { activeRun: { done: true, completedCount: 1, failedCount: 0 } },
    });
    return Response.json({
      collection: 'featured', entryId: 'agent-twin', detailId: 'example',
      requirements: [], limitations: [], installable: true,
      installation: { status: 'ready', installed: true, enabled: true, active: true,
        packageName: 'dsh-demo', version: path === 'catalog-status' ? '1.0.1' : '1.0.0' },
    });
  } });
  t.after(() => c.close());
  assert.equal(await c.showCatalogPlugin('featured', 'agent-twin'), true);
  assert.equal(await c.upgradeCatalogPlugin({ packageName: 'dsh-demo', targetVersion: '1.0.1' }), true);
  assert.deepEqual(calls, ['catalog-detail', 'updates-apply', 'catalog-status']);
  assert.equal(c.getSnapshot().catalogBusy, '');
  assert.equal(c.getSnapshot().catalogDetail.installation.version, '1.0.1');
});

test('queued detail update is not confused with an earlier failed run or a different detail', async t => {
  let release;
  const c = createFinderController({}, { fetch: async (url, opts) => {
    if (url.endsWith('/updates-apply')) return new Promise(resolve => {
      release = () => resolve(Response.json({ queued: true,
        status: { activeRun: { done: true, failedCount: 1 }, queuedIds: ['dsh-demo'] } }));
    });
    return Response.json({
      ...JSON.parse(opts.body), detailId: 'example', requirements: [], limitations: [], installable: true,
      installation: { status: 'ready', installed: true, enabled: true, active: true },
    });
  } });
  t.after(() => c.close());
  assert.equal(await c.showCatalogPlugin('featured', 'agent-twin'), true);
  const action = () => c.upgradeCatalogPlugin({ packageName: 'dsh-demo', targetVersion: '1.0.1' });
  const first = action();
  release();
  assert.equal(await first, true);
  assert.match(c.getSnapshot().catalogError, /空闲队列/);
  const second = action();
  assert.equal(await action(), false);
  assert.equal(await c.showCatalogPlugin('featured', 'family-assistant'), true);
  release();
  assert.equal(await second, false);
  assert.equal(c.getSnapshot().catalogError, '');
  assert.equal(c.getSnapshot().catalogDetail.entryId, 'family-assistant');
});

test('updates clear previously reported installation facts when the host can no longer verify them', async t => {
  const c = createFinderController({}, {fetch: async url => Response.json(url.endsWith('/updates-apply')
    ? {started: true, status: {items: []}, installedPlugins: null}
    : {items: [], installedPlugins: ['dsh-demo']})});
  t.after(() => c.close());
  await c.showUpdates();
  assert.equal(c.getSnapshot().installedPlugins.length, 1);
  await c.applyUpdates({items: ['dsh-demo']});
  assert.deepEqual(c.getSnapshot().installedPlugins, []);
});
