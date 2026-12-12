// Exercise one mounted tree, including the renders between screenshots.
import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { createExperienceView } from '../src/experience-view.js';

test('real React keeps the Finder panel mounted through store, updates, direct search, task and return', async t => {
  const dom = new JSDOM('<main></main>', { url: 'https://example.invalid/' });
  const { window } = dom;
  const { document } = window;
  Object.assign(globalThis, { window, document, HTMLElement: window.HTMLElement, HTMLInputElement: window.HTMLInputElement });
  const React = (await import('react')).default;
  const { createRoot } = await import('react-dom/client');
  const { flushSync } = await import('react-dom');
  const errors = [];
  const root = createRoot(document.querySelector('main'), { onUncaughtError: err => errors.push(err) });
  t.after(() => { root.unmount(); dom.window.close(); });
  const View = createExperienceView(React);
  const home = { view: 'home', bootstrapLoaded: true, homeRequest: '做一份简报', history: [], communityOverview: { categories: [], total: 11979 } };
  let state = { ...home };
  const controller = {
    showCommunity(intent) { state = { ...home, communityOpen: true, communityIntent: intent }; render(); },
    showUpdates() { state = { ...home, updatesOpen: true }; render(); },
    searchHome() { state = { ...home, view: 'find', searching: true, busy: 'analyze' }; render(); },
    showHome() { state = { ...home }; render(); },
    closeCommunity() { controller.showHome(); },
    closeUpdates() { controller.showHome(); },
    setHomeRequest(value) { state = { ...state, homeRequest: value }; render(); },
    browseCommunity: async () => ({ entries: [], total: 0, page: 1, pages: 1 }),
  };
  function render() {
    root.render(React.createElement(View, { state, controller, modelReady: true }));
  }
  function check() {
    if (errors.length) throw errors[0];
    assert.ok(document.querySelector('main').textContent.trim(), 'Finder panel disappeared');
  }
  function click(label) {
    const el = [...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === label || b.textContent.trim() === label);
    assert.ok(el && !el.disabled, label);
    flushSync(() => el.click());
    check();
  }
  flushSync(render);
  for (const label of ['插件商店', '已装与更新', '搜索商店', '帮我找方案', '插件商店']) {
    check();
    assert.equal(document.querySelector('#pfv_home_input').value, home.homeRequest);
    if (label === '搜索商店') {
      click('直接搜 11,979 个插件');
      const field = document.querySelector('#pfv_home_input');
      assert.equal(field.value, '', 'keep the task draft out of direct search');
      const set = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
      set.call(field, 'dsh-memory');
      flushSync(() => field.dispatchEvent(new window.Event('input', { bubbles: true })));
    }
    click(label);
    assert.equal(document.querySelector('#pfv_home_input'), null);
    if (label === '搜索商店') assert.equal(state.communityIntent.query, 'dsh-memory');
    if (label === '插件商店' || label === '搜索商店') assert.ok(document.querySelector('.pf8_storepage'));
    if (label === '已装与更新') assert.match(document.body.textContent, /我的插件与更新/);
    if (label === '帮我找方案') assert.equal(state.searching, true);
    flushSync(controller.showHome);
  }
  check();
});
