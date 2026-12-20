// v8 首页装配：绿标 1×2 两扣纯立体乐高 + 单一双模式输入条 + 三色首屏图例 + 商店入口 A（6 张白卡直跳完整商店）。
// 数据全部来自现有 state 与社区目录快照；拿不到的一律不显示，不编。
// 保留既有测试依赖的钩子：textarea#pfv_home_input、#pfv_home_title、
// role=group[aria-labelledby=pfv_expert_title]、pf8_row、以及「已选插件」行为。

import { createLego, createIsoStack } from './v8-lego.js';
import { HOME_EXAMPLES, renderExamples, renderLegend, renderMine } from './v8-home.js';
import { formatWanTokens } from './token-savings.js';

const text = value => (typeof value === 'string' ? value : '');
const items = value => (Array.isArray(value) ? value : []);
const countText = value => (Number.isSafeInteger(value) && value >= 0 ? value.toLocaleString('en-US') : '0');
const short = (value, limit = 42) => {
  const line = text(value).replace(/\s+/g, ' ').trim();
  return line.length > limit ? `${line.slice(0, limit)}…` : line;
};

const STORE_CATEGORY_PLAIN_DESC = {
  office: '待办看板、文献检索与 PDF 发票汇表',
  content: 'Markdown 周报、流程图、表格与语音听写',
  knowledge: '跨项目经验记忆、提示词与复盘小帮手',
  experience: '专注模式、番茄钟提醒与清爽阅读排版',
  ui: '专注模式、番茄钟提醒与清爽阅读排版',
  dev: '手机安全连电脑桥、代码改动对照查看',
  model: '模型费率统计、对话导入与用量控制',
};

// 一条保存的方案对到一种状态点与状态文案。
const PLAN_STATES = {
  native: { lego: 'ghost', dot: 'is-native', say: '给了解法：不用装' },
  single: { lego: 'have', dot: 'is-have', say: '给了解法：装一个' },
  combo: { lego: 'have', dot: 'is-have', say: '给了解法：拼几个' },
  hybrid: { lego: 'build', dot: 'is-build', say: '给了解法：复用并补缺' },
  gap: { lego: 'build', dot: 'is-build', say: '给了解法：要自己做' },
};
export const historyState = record => {
  const feedback = record?.lastFeedback;
  if (feedback?.type === 'result') {
    if (feedback.outcome === 'complete') return { lego: 'done', dot: 'is-ok', say: '已经做成了' };
    if (feedback.outcome === 'partial') return { lego: 'build', dot: 'is-build', say: '做到一半，还能接着做' };
    if (feedback.outcome === 'blocked') return { lego: 'slot', dot: 'is-native', say: '上次没做成' };
  }
  const effectiveKind = text(record?.latestPlanKind) || text(record?.planKind);
  const plan = PLAN_STATES[effectiveKind];
  if (plan) return plan;
  if (text(record?.stage) === 'understand') return { lego: 'slot', dot: 'is-native', say: '还没给方案' };
  return { lego: 'slot', dot: 'is-native', say: '还没查完' };
};

const searchTime = value => {
  const milliseconds = Date.parse(value);
  if (!Number.isFinite(milliseconds)) return '';
  const date = new Date(milliseconds), pad = number => String(number).padStart(2, '0');
  return `${date.getMonth() + 1}月${date.getDate()}日 ${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

const dateOnly = value => {
  const milliseconds = Date.parse(value);
  if (!Number.isFinite(milliseconds)) return '';
  const date = new Date(milliseconds), pad = number => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export function createHomeView(React) {
  const h = React.createElement;
  const Lego = createLego(React);
  const IsoStack = createIsoStack(React);

  return function HomeView({
    state, controller, busy, modelReady, locked, homeInput, shortcut, resumeView,
    opportunityCard, opportunitySettings, fallbackIdea, featured, onFeatured, featuredSettings,
    featuredWarning, onCommunity, onOpenUpdates = null, overview, homeCommunityName, more, tokenSavings = null, onOpenLedger = null,
  }) {
    const [searchMode, setSearchMode] = React.useState('ask');
    const [query, setQuery] = React.useState('');
    const history = items(state.history).filter(record => record && typeof record === 'object');
    const used = history.length > 0 || Boolean(state.plan) || Boolean(state.taskId);
    const isDirectSearch = searchMode === 'search';
    const request = isDirectSearch ? query : text(state.homeRequest);
    const openCommunity = intent => onCommunity?.(intent);
    const submit = () => {
      if (busy || locked) return;
      if (isDirectSearch) {
        openCommunity({ categoryId: '', query: request.trim() });
        return;
      }
      if (modelReady && request.trim()) void controller.searchHome();
    };
    const pickExample = value => {
      if (typeof controller.prepareHomeExample === 'function') controller.prepareHomeExample(value);
      else if (!text(state.homeRequest).trim()) controller.setHomeRequest(value);
    };
    const total = Number.isSafeInteger(overview?.total) && overview.total >= 0 ? overview.total : 0;
    const snapshotDate = dateOnly(overview?.fetchedAt);
    const categories = items(overview?.categories)
      .filter(item => text(item?.label) && Number.isSafeInteger(item?.count))
      .sort((left, right) => right.count - left.count)
      .slice(0, 6);
    const installed = items(state.installedPlugins);
    const updatesSummary = state.updatesSummary && typeof state.updatesSummary === 'object' ? state.updatesSummary : null;
    const updatableCount = Number.isSafeInteger(updatesSummary?.updatableCount) ? updatesSummary.updatableCount : 0;
    const autoRecap = updatesSummary?.lastAutoRunSummary && !updatesSummary.lastAutoRunSummary.dismissed && updatesSummary.lastAutoRunSummary.count > 0
      ? updatesSummary.lastAutoRunSummary
      : null;
    const stories = history.length
      ? Number.isSafeInteger(state.historyTotal) && state.historyTotal >= history.length ? state.historyTotal : history.length
      : used ? 1 : 0;

    const result = items(state.feedback).findLast(entry => entry.type === 'result' && entry.revisionId === state.revisionId);
    const accepted = result?.outcome === 'complete';
    const hasSession = items(state.executions).some(item => item.provenance === 'local' && item.revisionId === state.revisionId && item.taskId === state.taskId && item.sessionId);
    const review = accepted || state.execution?.phase === 'completed';
    const pending = !state.searching && state.plan && (review || state.execution?.phase !== 'cancelled')
      ? { title: text(state.plan.title) || text(state.intent?.goal), action: typeof controller.showFind === 'function' ? () => controller.showFind() : null }
      : null;
    const meta = used ? `你交代过 ${stories} 件事` : '能直接做就不用装。缺什么，我再帮你找。';
    const savedTotal = Number.isSafeInteger(tokenSavings?.totalTokens) && tokenSavings.totalTokens > 0 ? tokenSavings.totalTokens : 0;
    const eyebrowLedger = savedTotal > 0
      ? h('button', {
        type: 'button',
        className: 'pf8_eyebrow_ledger',
        onClick: () => onOpenLedger?.(),
        'aria-label': `查看累计已省约 ${formatWanTokens(savedTotal)} Token 详情`,
      },
      h(Lego, { kinds: ['done'], label: '' }),
      h('span', null, '累计已省约 ', h('b', null, formatWanTokens(savedTotal)), ' Token'),
      h('span', { className: 'pf8_eyebrow_more', 'aria-hidden': 'true' }, '›'))
      : null;
    const pendingBrickKind = accepted
      ? 'done'
      : ['single', 'combo'].includes(text(state.plan?.kind))
        ? 'have'
        : text(state.plan?.kind) === 'native'
          ? 'ghost'
          : 'build';
    const hero = pending
      ? h('h1', { className: 'pf8_line', id: 'pfv_home_title' },
        h(Lego, { kinds: [pendingBrickKind], label: accepted ? '已经做成了' : '上次的任务' }),
        short(text(pending.title).replace(/[。.!！?？]+$/, ''), 60),
        accepted ? ' 已经做成了。' : review ? ' 本次运行已结束。' : hasSession ? '。' : ' 还没做完。',
        pending.action ? h('button', { type: 'button', className: 'pf8_lk', onClick: pending.action }, review ? (hasSession ? '查看成果' : '回看方案') : state.creation && !hasSession ? '继续上次方案' : '接着做') : null)
      : h('h1', { className: 'pf8_line', id: 'pfv_home_title' }, '想让 DSH 帮你做成什么？');

    // 你交代过的事：无冗余积木，状态语义圆点 + 标题 + 副标题 + 回看箭头
    const historyRows = history.slice(0, 4).map((record, index) => {
      const kind = historyState(record);
      const when = searchTime(record.updatedAt || record.createdAt);
      const label = text(record.latestPlanTitle) || text(record.title) || text(record.request) || '这件事';
      const taskId = text(record.taskId);
      const revisionId = text(record.latestPlanRevisionId) || text(record.latestRevisionId) || text(record.revisionId);
      const canOpen = Boolean(taskId && typeof controller.openTask === 'function');
      const rowBody = [
        h('div', { key: 'main', className: 'pf8_row_main' },
          h('b', null, h('i', { className: `pf8_dot_tag ${kind.dot}`, 'aria-hidden': 'true' }), short(label, 40)),
          h('small', null, when ? `${kind.say}，${when}` : kind.say)),
        canOpen ? h('span', { key: 'act', className: 'pf8_row_ver', 'aria-hidden': 'true' }, '回看 ›') : null,
      ];
      return h('li', { key: taskId || text(record.id) || index },
        canOpen
          ? h('button', {
            type: 'button',
            className: 'pf8_row',
            disabled: busy || locked,
            'aria-label': `回看「${short(label, 40)}」`,
            onClick: () => controller.openTask(taskId, revisionId || undefined),
          }, ...rowBody)
          : h('div', { className: 'pf8_row' }, ...rowBody));
    });

    // 精选：干净无左图标行，宋体标题 + 副标题 + 右侧版本号
    const featuredList = items(featured).length ? h('ul', { className: 'pf8_feat' }, ...items(featured).map(entry => h('li', { key: text(entry.id) },
      h('button', {
        type: 'button', className: 'pf8_row', disabled: locked,
        onClick: () => onFeatured?.(text(entry.id)),
        'aria-label': `查看精选：${text(entry.title)}`,
      },
      h('span', { className: 'pf8_row_main' },
        h('b', null, text(entry.title)),
        text(entry.subtitle) ? h('small', null, text(entry.subtitle)) : null),
      text(entry.version) ? h('span', { className: 'pf8_row_ver mono' }, text(entry.version)) : null)))) : null;

    const historyBlock = historyRows.length
      ? h('ul', { className: 'pf8_past' }, ...historyRows)
      : used ? h('p', { className: 'pf8_fine' }, '这次还没有留下可以回看的记录。')
        : h('div', { className: 'pf8_solution' },
          h('p', { className: 'pf8_solution_quote' }, '比如有人说：「每周五把项目进展整理成简报，带上看板任务和一张关系图。」'),
          h('p', { className: 'pf8_solution_line' },
            h(Lego, { kinds: ['have', 'have'], label: '两块现成的' }), '两块现成的拼起来，',
            h(Lego, { kinds: ['build'], label: '再补一块' }), '再补一块。'),
          h('div', { className: 'pf8_solution_parts' },
            h('span', { className: 'pf8_part' }, h('code', null, 'dsh-taskboard'), h('small', null, '整理看板里的任务')),
            h('span', { className: 'pf8_part' }, h('code', null, 'dsh-md-studio'), h('small', null, '把简报和关系图渲染出来')),
            h('span', { className: 'pf8_part pf8_new' }, h('code', null, '每周五自动汇总'), h('small', null, '若还缺定时汇总，就补这一块'))));

    const ideaLabel = fallbackIdea?.suggested ? '猜你喜欢' : '试试这个';
    const ideaCard = !opportunityCard && fallbackIdea ? h('div', { className: 'pfv_home_scenario', 'aria-label': ideaLabel },
      h('article', { className: 'pf8_idea' },
        h('div', { className: 'pf8_g_iso' }, h(IsoStack, { planKind: 'gap', compact: true, loop: false })),
        h('h3', null, text(fallbackIdea.title)),
        h('p', { className: 'pf8_idea_benefit' }, text(fallbackIdea.benefit)),
        h('p', { className: 'pf8_fine' }, `${text(fallbackIdea.basis)}${text(fallbackIdea.reason) ? `，${text(fallbackIdea.reason)}` : ''}`),
        h('button', {
          type: 'button', className: 'pf8_btn', disabled: busy || locked || !modelReady,
          onClick: () => controller.startFeatured?.(text(fallbackIdea.id)),
        }, '试试'))) : null;
    const guess = opportunityCard || ideaCard;
    const clueBased = Boolean(items(state.opportunity?.opportunities).length) || Boolean(fallbackIdea?.suggested);

    return h('div', { className: 'pf_v8' },
      h('div', { className: 'pf8_wrap' },
        h('div', { className: 'pf8_top' },
          h(Lego, { kinds: ['mark'], className: 'pf8_brand', label: '发现好插件' }),
          h('strong', null, '发现好插件'),
          eyebrowLedger,
          h('nav', null,
            h('button', { type: 'button', className: 'pf8_lk', onClick: () => (controller.showHistory || controller.showFind)?.() }, '我交代过的事'),
            typeof controller.showUpdates === 'function' ? h('button', {
              type: 'button', className: 'pf8_lk', onClick: () => (onOpenUpdates ? onOpenUpdates() : controller.showUpdates()),
            }, '已装与更新', updatableCount > 0 ? h('span', { className: 'pf8_nav_count' }, String(updatableCount)) : null) : null,
            h('button', { type: 'button', className: 'pf8_lk', 'data-pf-return-key': 'home-store-nav', onClick: () => openCommunity({ categoryId: '' }) }, '插件商店'),
            more || null)),

        h('section', { role: 'group', 'aria-labelledby': 'pfv_expert_title', 'aria-describedby': 'pf8_lead' },
          h('div', { className: 'pf8_hero' },
            h('div', null,
              h('p', { className: 'pf8_meta' }, meta),
              hero,
              autoRecap ? h('div', { className: 'pf8_auto_notice', role: 'status' },
                h('div', null,
                  h('strong', null, '空闲自动更新已完成：'),
                  `最近已为你更新 ${autoRecap.count} 个插件（${items(autoRecap.items).map(x => `${text(x.title) || text(x.pluginId)} ${text(x.from)}→${text(x.to)}`).join('、')}）· 重启 DSH 后完整生效`),
                h('div', { className: 'pf8_auto_notice_actions' },
                  h('button', { type: 'button', className: 'pf8_lk', onClick: () => controller.showUpdates?.('history') }, '查看明细与回退'),
                  h('button', { type: 'button', className: 'pf8_btn pf8_sm', onClick: () => controller.dismissAutoUpdateNotice?.() }, '知道了'))) : null,
              h('span', { className: 'pf8_sr', id: 'pfv_expert_title' }, '插件专家'),
              h('p', { className: 'pf8_sr', id: 'pf8_lead' }, '先用已有能力，缺什么再找，必要时只补缺的部分。'),
              pending ? null : resumeView,
              state.homeCommunityEntryId ? h('p', { className: 'pf8_sel', 'aria-label': '已选插件' },
                `已选插件：${text(homeCommunityName) || '当前目录未收录'}`,
                h('button', {
                  type: 'button', className: 'pf8_lk', disabled: busy || locked,
                  onClick: () => { if (!busy && !locked) controller.clearHomeCommunitySelection?.(); },
                }, '取消指定')) : null,
              h('div', { className: 'pf8_mode_row', role: 'group', 'aria-label': '输入模式' },
                h('button', {
                  type: 'button',
                  className: `pf8_mode_pill${!isDirectSearch ? ' active' : ''}`,
                  'aria-pressed': !isDirectSearch, disabled: locked,
                  onClick: () => { setSearchMode('ask'); homeInput.current?.focus?.(); },
                }, '按任务找方案'),
                h('button', {
                  type: 'button',
                  className: `pf8_mode_pill${isDirectSearch ? ' active' : ''}`,
                  'data-pf-return-key': 'home-store-mode-search',
                  'aria-pressed': isDirectSearch, disabled: locked,
                  onClick: () => { setSearchMode('search'); homeInput.current?.focus?.(); },
                }, total ? `直接搜 ${countText(total)} 个插件` : '直接搜插件商店')),
              h('form', { className: 'pf8_ask', onSubmit: event => { event.preventDefault(); submit(); } },
                h('label', { className: 'pf8_sr', htmlFor: 'pfv_home_input' }, '任务描述'),
                h('textarea', {
                  ref: homeInput, id: 'pfv_home_input', 'aria-label': isDirectSearch ? '搜索插件' : '任务描述', rows: 1,
                  value: request, maxLength: 6000, disabled: busy || locked,
                  placeholder: isDirectSearch ? '输入包名、作者或关键词直搜商店…' : (used ? '下一件想做成的事' : '说一件你想做成的事'),
                  onChange: event => isDirectSearch ? setQuery(event.target.value) : controller.setHomeRequest(event.target.value), onKeyDown: shortcut,
                }),
                h('button', {
                  type: 'submit', className: 'pf8_send',
                  disabled: busy || locked || (!isDirectSearch && (!modelReady || !request.trim())),
                  'aria-label': isDirectSearch ? '搜索商店' : '帮我找方案',
                }, isDirectSearch
                  ? h('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' },
                    h('circle', { cx: 7, cy: 7, r: 4.5, fill: 'none', stroke: 'currentColor', strokeWidth: 1.8 }),
                    h('path', { d: 'm10.5 10.5 3 3', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' }))
                  : h('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, h('path', { d: 'M8 13V3M3.5 7.5 8 3l4.5 4.5' })))),
              !isDirectSearch && used ? h('div', { className: 'pf8_tries' },
                h('span', null, '试试'),
                ...HOME_EXAMPLES.map(say => h('button', {
                  key: say, type: 'button', className: 'pf8_pill', disabled: busy || locked,
                  onClick: () => { pickExample(say); homeInput.current?.focus?.(); },
                }, say))) : null,
              used || isDirectSearch
                ? null
                : renderExamples({
                  h, Lego, disabled: busy || locked,
                  onStore: () => openCommunity({ categoryId: '' }),
                  onPick: value => { pickExample(value); homeInput.current?.focus?.(); },
                }),
              renderLegend({ h, Lego }),
              state.homeWarning ? h('p', { className: 'pf8_meta', role: 'status' }, text(state.homeWarning)) : null,
              state.bootstrapLoaded && !modelReady && !isDirectSearch ? h('div', { className: 'pf8_meta' },
                '按任务找方案需要在 DSH 设置中配置默认模型。你也可以直接搜插件。',
                h('button', { type: 'button', className: 'pf8_lk', disabled: busy, onClick: () => controller.bootstrap?.() }, '重新读取配置')) : null),
            renderMine({ h, installed, updatesSummary, onOpenUpdates: onOpenUpdates || (typeof controller.showUpdates === 'function' ? id => controller.showUpdates(undefined, id) : null) })),

          guess ? h('section', { className: 'pf8_sec', 'aria-label': '猜你需要' },
            h('header', null, h('h2', null, '猜你需要'),
              h('span', null, clueBased ? '按你在这里留下的线索挑的' : '还不认识你，先给一个通用想法')),
            guess) : null,
          opportunitySettings),

        h('div', { className: featuredList ? 'pf8_two' : 'pf8_two pf8_single' },
          h('section', { className: 'pf8_sec', 'aria-labelledby': 'pf8_past_title' },
            h('header', null,
              h('h2', { id: 'pf8_past_title' }, used ? '你交代过的事' : '每件事我都会还你这样一张'),
              historyRows.length
                ? h('button', { type: 'button', className: 'pf8_lk', onClick: () => (controller.showHistory || controller.showFind)?.() }, `全部 ${stories} 件`)
                : used ? null : h('span', { className: 'pf8_tag' }, '示例')),
            historyBlock),
          featuredList ? h('section', { className: 'pf8_sec', 'aria-labelledby': 'pf8_feat_title' },
            h('header', null, h('h2', { id: 'pf8_feat_title' }, '精选'), h('span', null, '作者亲手做、亲手验过')),
            featuredList,
            h('p', { className: 'pf8_fine' }, '这是作者按使用场景挑的，不代表官方审核。'),
            featuredSettings ? h('details', { className: 'pf8_disclosure' },
              h('summary', { className: 'pf8_lk' }, text(featuredWarning) ? '调整精选（草稿没读出来）' : '调整精选'),
              h('div', { className: 'pf8_disclosure_body' }, featuredSettings)) : null) : null),

        h('section', { className: 'pf8_sec', id: 'pfv_store' },
          h('header', null,
            h('h2', null, '逛插件商店'),
            total ? h('span', null, `共 ${countText(total)} 个社区插件，按分类浏览`) : null,
            h('button', { type: 'button', className: 'pf8_lk', 'data-pf-return-key': 'home-store-browse', onClick: () => openCommunity({ categoryId: '' }) }, '打开完整商店 ›')),
          categories.length ? h('div', { className: 'pf8_cats_grid' }, ...categories.map(category => {
            const catId = text(category.id);
            const desc = STORE_CATEGORY_PLAIN_DESC[catId] || text(category.description) || '进入浏览该分类完整清单';
            return h('button', {
              key: catId || text(category.label),
              type: 'button',
              className: 'pf8_cat_card',
              disabled: busy,
              'data-pf-return-key': `home-store-category-${catId || text(category.label)}`,
              onClick: () => openCommunity({ categoryId: catId }),
              'aria-label': `查看全部${text(category.label)}插件，共 ${countText(category.count)} 个`,
            },
            h('div', { className: 'pf8_cat_top' },
              h('b', null, text(category.label)),
              h('span', { className: 'tnum' }, `${countText(category.count)} ›`)),
            h('div', { className: 'pf8_cat_desc' }, desc));
          }))
            : h('p', { className: 'pf8_fine' }, '社区目录这次没读到，稍后可以再打开看看。')),

        h('footer', { className: 'pf8_foot pf8_colophon', 'data-testid': 'pf8-colophon' },
          h('span', null,
            snapshotDate ? `社区目录来自 ${snapshotDate} 的快照。` : '社区目录来自社区索引快照。',
            '插件介绍是作者自己写的，装之前我会再核对一遍。'),
          h('nav', { className: 'pf8_colophon_links', 'aria-label': '开源项目链接' },
            h('a', { href: 'https://github.com/oxmumu3/dsh-plugin-finder', target: '_blank', rel: 'noopener noreferrer' }, 'GitHub 开源页'),
            h('a', { href: 'https://github.com/oxmumu3/dsh-plugin-finder/releases', target: '_blank', rel: 'noopener noreferrer' }, '更新日志'),
            h('a', { href: 'https://github.com/oxmumu3/dsh-plugin-finder/issues', target: '_blank', rel: 'noopener noreferrer' }, '问题反馈')))));
  };
}
