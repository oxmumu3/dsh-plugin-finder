import { experienceSourceHealth, needsSearchRetry } from './source-health.js';
export { experienceSourceHealth };
import { renderOpportunityCard, renderOpportunitySettings } from './opportunity-view.js';
import { renderFeaturedView } from './featured-view.js';
import { featuredCatalog } from './featured-catalog.js';
import { rankFeatured, visibleFeatured } from './featured.js';
import { createCommunityView } from './community-view.js';
import { getCommunityEntry, getCommunityOverview, installedPluginMap, candidateInstallation } from './community-catalog.js';
import { createHomeView } from './v8-home-view.js';
import { createUpdatesView } from './updates-view.js';
import { createPlanSurface, hybridInstallCopy, sanitizeOwnerProse } from './v8-plan-view.js';
import { createLego } from './v8-lego.js';
import { pendingExpertRevision, pendingExpertMessage } from './expert-session.js';
import { extractEligibility } from './eligibility.js';
import { prefersExisting, formatConfirmationPlugin } from './execution-preparation.js';
import { estimatePlanSavings } from './token-savings.js';

const text = value => typeof value === 'string' ? value : '';
const items = value => Array.isArray(value) ? value : [];
const strings = value => items(value).filter(item => typeof item === 'string' && item.trim());
const records = value => items(value).filter(item => item && typeof item === 'object');
const unique = values => [...new Set(values.filter(Boolean))];

const DEFENSIVE_LIMIT_RE = /候选来自本次来源搜索及作者资料|收录、清单核对均不代表已安装|组合的输入输出衔接尚未实跑验证|账号、输入输出和首次使用前提来自作者资料|只读检索结果来自作者自述|建议方案需在工作区(?:实际)?核验/u;
const MIXED_QUESTION_RE = /[?？]|(?:怎么|如何|为什么|为何|能不能|可以吗|是否|区别|收费|价格|多少钱|哪个好)/u;

const blueprintGroups = [
  { title: '首版要完成什么', fields: [['name', '名称'], ['purpose', '目标'], ['scope', '首版范围']] },
  { title: '怎样使用，得到什么', fields: [['workflow', '使用过程'], ['inputs', '输入材料'], ['outputs', '产出结果'], ['ui', '界面与交互']] },
  { title: '数据与权限', fields: [['data', '数据与保存'], ['tools', '工具与权限'], ['runtime', '运行方式']] },
  { title: '怎样算完成', fields: [['acceptance', '验收条件']] },
];

const scenarioTitles = {
  'agent-twin': '把项目资料整理成知识库',
  'family-assistant': '准备家人的日常小助手',
  'dsh-dot': '从手机了解项目进展',
  superagent: '把多条任务放进同一块看板并发派工',
  'dot-harness': '让助手读到另一端的项目资料',
  'incidental-learn': '在日常协作里顺手攒经验',
  'dot-memory': '让多个 AI 工具共享同一份本机记忆',
};
const scenarioBenefits = {
  'agent-twin': '保留出处，之后随时提问、回看。',
  'family-assistant': '让家人分别拥有聊天、提醒和日常资讯的小助手。',
  'dsh-dot': '把项目进展、卡点和下一步整理成一份手机上能看的简报。',
  superagent: '一句话拆单并在独立工作树并行推进，验收证据后再结案。',
  'dot-harness': '让已有助手查到另一端的项目资料，少来回复制和补背景。',
  'incidental-learn': '不打断当前对话，把关键取舍存进个人技能库。',
  'dot-memory': '用本机明文 Markdown 同步偏好与项目脉络，切工具不再失忆。',
};

function prerequisites(plan, candidates) {
  const selected = new Set(items(plan?.pluginIds));
  const values = [...strings(plan?.limits)];
  for (const candidate of records(candidates).filter(item => selected.has(item.id))) {
    const requirements = candidate.requirements;
    if (Array.isArray(requirements)) values.push(...requirements.map(item => typeof item === 'string' ? item : text(item?.label) || text(item?.message)));
    else if (typeof requirements === 'string') values.push(requirements);
    else if (requirements && typeof requirements === 'object') {
      if (requirements.extraApiKey === 'required') values.push(`${text(candidate.name) || candidate.id}需要额外服务 Key，使用前请核对来源文档。`);
      values.push(...strings(requirements.notes));
    }
  }
  return unique(values);
}

function realTaskCaveats(plan, candidates) {
  return prerequisites(plan, candidates)
    .map(item => sanitizeOwnerProse(item).trim())
    .filter(item => item && !DEFENSIVE_LIMIT_RE.test(item));
}

export function inlineStopNotice(state) {
  if (!['find', 'create'].includes(state.view)) return false;
  if (/^(已停止准备，当前方案未执行|已取消准备)/.test(text(state.notice))) return true;
  if (state.notice === '正在停止…' && !text(state.followupText).trim()) return true;
  return state.view === 'find' && Boolean(text(state.followupText).trim()) &&
    /^(正在停止…|已停止，输入已保留。|输入已保留。未确认停止|修改在停止前已完成)/u.test(state.notice);
}

export function createExperienceView(React) {
  const h = React.createElement;
  const CommunityView = createCommunityView(React);
  const UpdatesView = createUpdatesView(React);
  const HomeView = createHomeView(React);
  const Lego = createLego(React);
  const planSurface = createPlanSurface(React);
  const button = (label, onClick, attrs = {}) => h('button', { type: 'button', className: 'pfv_button', onClick, ...attrs }, label);
  const primary = (label, onClick, attrs = {}) => button(label, onClick, { ...attrs, className: 'pfv_button pfv_primary' });
  const disclosure = (label, content, attrs = {}) => content ? h('details', { className: 'pfv_disclosure', ...attrs }, h('summary', null, label), h('div', { className: 'pfv_disclosure_body' }, content)) : null;
  const paragraph = (value, attrs = {}) => text(value) ? h('p', { className: 'pfv_prose', ...attrs }, text(value)) : null;
  const list = values => values.length ? h('ul', { className: 'pfv_list' }, ...values.map((value, index) => h('li', { key: index }, value))) : null;
  const short = (value, limit = 210) => text(value).length > limit ? `${text(value).slice(0, limit).trim()}…` : text(value);

  // Keep timer updates local to the label, never re-render the whole catalog.
  const WaitTime = ({ since, minSeconds = 2 }) => {
    const [elapsed, setElapsed] = React.useState(() => Math.max(0, Math.floor((Date.now() - since) / 1000)));
    React.useEffect(() => {
      const timer = setInterval(() => setElapsed(Math.max(0, Math.floor((Date.now() - since) / 1000))), 1000);
      return () => clearInterval(timer);
    }, [since]);
    return elapsed >= minSeconds ? h('span', { className: 'pf8_fine pf8_wait_sec' }, ` · 已等待 ${elapsed} 秒`) : null;
  };

  // Enter sends directly (!shiftKey && !isComposing); Shift+Enter inserts newline; Cmd/Ctrl+Enter also sends.
  const shortcut = event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.altKey && !event.nativeEvent?.isComposing && !event.isComposing) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  };

  return function ExperienceView({ state, controller, busy = false, modelReady = false, copyText, sections = {}, more = null, onRequestConfirm, onOpenLedger = null }) {
    const homeInput = React.useRef(null);
    const turnRef = React.useRef(null);
    const followupInputRef = React.useRef(null);
    const primaryActionRef = React.useRef(null);
    const handledConfirmRef = React.useRef(state.pendingConfirmRequest || 0);
    const userScrolledDuringWaitRef = React.useRef(false);
    const prevTurnIdentityRef = React.useRef('');
    const prevOutcomeRevIdRef = React.useRef('');

    const startingNew = Boolean(state.searching);
    const isCreating = !startingNew && ['create', 'creation-guide'].includes(state.view);
    const previousOutcome = !startingNew && !state.plan && Boolean(state.pendingOutcome?.plan);
    const outcome = startingNew ? { plan: null, candidates: [], revisionNumber: null, planVersion: null } : previousOutcome ? state.pendingOutcome : state;
    const plan = outcome.plan;
    const creation = startingNew ? null : state.creation;
    const form = state.creationForm;
    const blueprint = form?.blueprint || creation?.blueprint || {};
    const discovery = startingNew ? null : previousOutcome ? outcome.discovery : state.discovery;
    const health = experienceSourceHealth(discovery);
    const hasSourceTrouble = ['failed', 'partial', 'incomplete'].includes(text(discovery?.status)) ||
      [...records(discovery?.sources), ...records(discovery?.sourceCoverage)].some(s => ['failed', 'stale', 'partial'].includes(text(s.status)));
    const isBenignCandidateExclusionOnly = Boolean(health &&
      /^(?:另有 \d+ 个候选已判为和当前宿主不兼容|有 \d+ 个候选的作者资料这次打不开（HTTP 404）)/u.test(text(health.message)) &&
      !hasSourceTrouble);
    const effectiveHealth = health && isBenignCandidateExclusionOnly && (!plan || !needsSearchRetry(plan, discovery, health))
      ? { ...health, incomplete: false }
      : health;
    const uncertainGap = needsSearchRetry(plan, discovery, effectiveHealth);

    // Sequential human plan versions (1..N), falling back cleanly when running against legacy workflows.
    const planRevisions = (() => {
      const explicit = records(state.planRevisions);
      if (explicit.length) return explicit;
      let seq = 0;
      return records(state.revisions)
        .filter(item => item.stage === 'plan')
        .map(item => ({
          revisionId: item.revisionId,
          planVersion: ++seq,
          revisionNumber: item.revisionNumber,
          parentRevisionId: item.parentRevisionId ?? null,
          title: text(item.title) || '推荐方案',
          needsSearchRetry: Boolean(item.needsSearchRetry),
          createdAt: text(item.createdAt),
        }));
    })();
    const activeOutcomeRevId = previousOutcome ? (text(outcome.revisionId) || text(state.lastValidPlanRevisionId)) : text(state.revisionId);
    const matchedPlanRev = planRevisions.find(item => item.revisionId === activeOutcomeRevId);
    const planVersion = Number.isInteger(outcome.planVersion) ? outcome.planVersion : (matchedPlanRev?.planVersion ?? null);
    const revision = isCreating ? state.revisionNumber : outcome.revisionNumber;
    const humanVersionLabel = Number.isInteger(planVersion)
      ? `第 ${planVersion} 版`
      : Number.isInteger(revision) ? `版本 ${revision}` : '当前版本';
    const staleVersionBadge = `当前显示：${humanVersionLabel}（新请求处理中…）`;

    const execution = !startingNew ? state.execution : null;
    const executionActive = ['preparing', 'running'].includes(execution?.phase) || execution?.phase === 'waiting' && ['waiting-user', 'cancelling'].includes(execution?.rawPhase);
    const locked = busy || executionActive;
    const followupBusy = locked || state.followupPending;
    const updating = !isCreating && Boolean(state.followupPending || ((previousOutcome || uncertainGap) && state.busy === 'recommend'));

    // Track manual user wheel/touch scroll during wait so Beat 1 -> Beat 2 never yanks a reading user.
    React.useEffect?.(() => {
      const root = turnRef.current?.closest?.('.pf_root');
      if (!root) return undefined;
      if (updating) {
        userScrolledDuringWaitRef.current = false;
        const onUserScroll = () => { userScrolledDuringWaitRef.current = true; };
        root.addEventListener?.('wheel', onUserScroll, { passive: true });
        root.addEventListener?.('touchmove', onUserScroll, { passive: true });
        return () => {
          root.removeEventListener?.('wheel', onUserScroll);
          root.removeEventListener?.('touchmove', onUserScroll);
        };
      }
      const saveScroll = () => {
        if (state.view === 'find' && state.taskId) {
          controller.rememberPlanScroll?.(state.taskId, state.revisionId, root.scrollTop);
        }
      };
      root.addEventListener?.('scroll', saveScroll, { passive: true });
      return () => root.removeEventListener?.('scroll', saveScroll);
    }, [updating, state.view, state.taskId, state.revisionId]);

    // Smart viewport framing: always frame top (scrollTop = 0) when a new/restored plan revision arrives,
    // never hijack mid-wait stage changes, and restore exact scrollTop when returning to the same revision.
    React.useLayoutEffect?.(() => {
      const form = turnRef.current;
      const root = form?.closest?.('.pf_root');
      if (!root?.clientHeight || isCreating || execution || state.view !== 'find') return;
      const currentRevKey = previousOutcome ? activeOutcomeRevId : (state.revisionId || '');
      const turnIdentity = `${state.taskId || ''}:${currentRevKey}:${updating ? 'wait' : 'idle'}:${state.planExchange?.question || ''}:${state.transitionKind || ''}:${state.error || ''}:${state.notice || ''}`;
      const sameTurnRemount = prevTurnIdentityRef.current === '' && !updating;
      if (sameTurnRemount && typeof controller.readPlanScroll === 'function') {
        const savedTop = controller.readPlanScroll(state.taskId, state.revisionId);
        if (typeof savedTop === 'number' && savedTop >= 0) {
          root.scrollTop = savedTop;
          prevTurnIdentityRef.current = turnIdentity;
          prevOutcomeRevIdRef.current = currentRevKey;
          return;
        }
      }
      if (prevTurnIdentityRef.current === turnIdentity) return;
      const wasWaiting = prevTurnIdentityRef.current.includes(':wait:');
      const revisionChanged = currentRevKey !== prevOutcomeRevIdRef.current;
      prevTurnIdentityRef.current = turnIdentity;
      if (updating && wasWaiting) return; // Never jump mid-wait on Beat 0 -> Beat 1 transition!
      if (!updating && wasWaiting && userScrolledDuringWaitRef.current) {
        userScrolledDuringWaitRef.current = false;
        prevOutcomeRevIdRef.current = currentRevKey;
        return;
      }

      const frame = root.getBoundingClientRect();
      const card = form.closest('article');
      if (!updating && card) {
        prevOutcomeRevIdRef.current = currentRevKey;
        const stoppedNotice = /已停止|已取消|未确认停止/u.test(text(state.notice));
        const hasActiveQaOnThisRevision = Boolean(
          !revisionChanged &&
          state.planExchange &&
          ['answer', 'clarify'].includes(state.planExchange.action) &&
          (!state.planExchange.revisionId || state.planExchange.revisionId === state.revisionId),
        );
        if (!state.error && !stoppedNotice && !hasActiveQaOnThisRevision) {
          root.scrollTop = 0;
          return;
        }
      }
      const target = form.querySelector('.pf8_turn_status, .pf8_inline_error, .pf8_stop_note') ||
        card?.querySelector('.pf8_answer') || form;
      const top = target.getBoundingClientRect().top;
      const bottom = form.getBoundingClientRect().bottom + (updating ? 16 : 68);
      const safeTop = frame.top + (frame.width <= 1120 ? 48 : 12);
      if (top >= safeTop && bottom <= frame.bottom - 8) return;
      if (bottom - top <= frame.height - 60) {
        root.scrollTop = Math.max(0, root.scrollTop + bottom - frame.bottom + 20);
      } else {
        root.scrollTop = Math.max(0, root.scrollTop + top - safeTop);
      }
    }, [state.view, state.taskId, state.revisionId, state.planExchange, state.transitionKind, updating, state.error, state.notice, state.catalogOpen]);

    // Restore keyboard focus to #pfv_followup_input after Q&A reply, Stop, or Error.
    React.useEffect?.(() => {
      if (!state.focusFollowupNonce || updating || isCreating || execution || state.view !== 'find') return;
      followupInputRef.current?.focus?.({ preventScroll: true });
    }, [state.focusFollowupNonce, updating, isCreating, execution, state.view]);

    // Natural-language confirmation ("可以，就按这个方案来。") directly triggers the execution confirmation dialog.
    React.useEffect?.(() => {
      const nonce = state.pendingConfirmRequest || 0;
      if (nonce <= handledConfirmRef.current) return;
      handledConfirmRef.current = nonce;
      const act = primaryActionRef.current;
      if (act && !act.disabled && typeof act.onClick === 'function') {
        act.onClick();
      }
    }, [state.pendingConfirmRequest]);

    const savedAnswers = records(creation?.answers);
    const question = records(creation?.questions).find(item => !savedAnswers.some(answer => answer.id === item.id && text(answer.answer).trim()));
    const currentAnswer = question ? records(form?.answers).find(answer => answer.id === question.id) : null;
    const request = state.searching ? text(state.homeRequest) || text(state.request) : text(state.request) || text(state.homeRequest);
    const conversation = startingNew ? [] : records(state.conversation).filter(item => ['user', 'assistant'].includes(item.role) && text(item.text));
    const messages = conversation.length ? conversation : request ? [{ id: 'original-request', role: 'user', text: request }] : [];
    const progress = {
      analyze: '正在理解你的目标和约束',
      refine: '已收到，正在理解是解答疑问还是调整方案…',
      recommend: '正在查找来源并整理方案',
      'creation-start': '正在整理要创建的插件',
      'creation-update': '正在更新插件方案',
      'creation-refine': '正在根据你的补充修改方案',
      'open-sync': '正在核对已保存的方案版本',
      reset: '正在保留原任务并开始新需求',
    }[state.busy] || (state.searching ? '正在查找可行路径' : state.followupPending ? '正在更新这份方案' : '正在处理');
    const waited = state.searchingSince && state.clock ? Math.max(0, Math.round((state.clock - state.searchingSince) / 1000)) : 0;
    const liveEvents = (busy || state.followupPending) && Array.isArray(state.searchProgress?.events)
      ? state.searchProgress.events.filter(item => item && typeof item.text === 'string' && item.text).slice(-3)
      : [];
    const expertOpening = state.expertPhase === 'opening';
    const submitFollowup = event => {
      event.preventDefault();
      if (followupBusy || expertOpening || !modelReady || !text(state.followupText).trim()) return;
      return controller.submitFollowup();
    };
    const statusLine = followupBusy && !execution ? h('div', { className: 'pfv_progress', role: 'status' },
      h('span', { className: 'pfv_progress_dot', 'aria-hidden': true }), h('span', null, progress),
      state.busy === 'open-sync' ? null : button('停止', () => controller.cancel(), { className: 'pfv_button pfv_quiet', 'aria-label': '停止当前操作并保留内容' })) : null;

    const hostVersion = typeof state.bootstrap?.hostVersion === 'string' ? state.bootstrap.hostVersion : '';
    const catalogue = visibleFeatured(featuredCatalog, hostVersion);
    const suggested = rankFeatured(catalogue, { history: Array.isArray(state.featuredHistory) ? state.featuredHistory : state.history, preferences: state.featuredPreferences })[0];
    const scenario = suggested?.entry || catalogue.find(entry => !items(state.featuredPreferences?.dismissed).includes(entry.id)) || catalogue[0] || null;
    const homeCommunityEntry = getCommunityEntry(state.homeCommunityEntryId);
    const resumeView = state.taskId || state.request ? h('div', { className: 'pfv_resume' }, h('div', null, h('span', { className: 'pfv_hint' }, '上次进行到这里'), paragraph(text(state.creation?.blueprint?.name) || text(state.plan?.title) || text(state.intent?.goal) || text(state.request))), button('继续上次方案', () => state.creation ? controller.showCreation() : controller.showFind(), { disabled: busy })) : null;

    const catalog = state.communityOverview || (() => { try { return getCommunityOverview(); } catch { return null; } })();

    const home = () => h(HomeView, {
      state, controller, busy, modelReady, locked,
      homeInput, shortcut, resumeView,
      overview: catalog,
      more,
      tokenSavings: state.tokenSavings,
      onOpenLedger,
      homeCommunityName: homeCommunityEntry?.name,
      suggested,
      opportunityCard: state.opportunity
        ? renderOpportunityCard({ h, state, controller, disabled: locked, modelReady, Lego,
          fallback: scenario ? { id: scenario.id, title: scenarioTitles[scenario.id], benefit: scenarioBenefits[scenario.id], basis: suggested ? '本机线索' : '通用想法', reason: suggested?.reason || '' } : null })
        : null,
      opportunitySettings: renderOpportunitySettings({ h, state, controller, modelReady }),
      fallbackIdea: scenario ? {
        id: scenario.id, title: scenarioTitles[scenario.id], benefit: scenarioBenefits[scenario.id],
        basis: suggested ? '本机线索' : '通用想法', reason: suggested?.reason || '', suggested: Boolean(suggested),
      } : null,
      featured: catalogue,
      onFeatured: id => (typeof controller.showFeatured === 'function' ? controller.showFeatured(id) : controller.startFeatured?.(id)),
      featuredSettings: renderFeaturedView({ h, state, controller, copyText, busy, mode: 'settings' }),
      featuredWarning: state.featuredWarning,
      onCommunity: intent => controller.showCommunity?.(intent),
      onOpenUpdates: id => controller.showUpdates?.(undefined, id),
    });

    if (state.updatesOpen && !state.searching && state.view === 'home') {
      return h(UpdatesView, { state, controller, busy: locked, more, onRequestConfirm });
    }
    if (state.communityOpen && !state.searching && state.view === 'home') {
      return h('div', { className: 'pf_v8 pf8_storepage' }, h(CommunityView, {
        controller, busy: locked, modelReady, intent: state.communityIntent,
        overview: catalog, installedPlugins: state.installedPlugins, copyText,
      }));
    }
    if (state.view === 'home' && !state.searching) return home();
    if (state.view === 'find' && state.stage === 'describe' && !busy && !state.request && !plan) return home();

    const revisiting = state.expert?.taskId === state.taskId && state.reviewedProposal &&
      pendingExpertRevision(state.expert, state.expertAdoption) && !pendingExpertRevision(state.expert, state.reviewedProposal) &&
      !pendingExpertMessage(state.expertMessage, state.reviewedProposal);
    const expertHold = !revisiting && Boolean(state.expert?.taskId === state.taskId && (pendingExpertRevision(state.expert, state.expertAdoption) || pendingExpertMessage(state.expertMessage, state.expertAdoption)));
    const executionTitle = execution ? ({
      preparing: '正在准备', running: execution.kind === 'create' ? '正在创建' : '正在使用方案', waiting: '等待继续',
      completed: '本次运行已结束', failed: '这次没有完成', cancelled: '已停止',
    }[execution.phase] || '当前状态') : '';
    const rawExecSummary = execution ? text(execution.summary).trim() : '';
    const executionSummary = rawExecSummary && rawExecSummary !== executionTitle && !(execution?.phase === 'completed' && rawExecSummary === '执行已结束')
      ? execution.summary
      : '';
    const executionView = execution ? h('section', { className: `pfv_execution pfv_execution_${execution.phase}`, role: execution.phase === 'failed' ? 'alert' : 'status', 'aria-label': '当前执行状态' },
      h('div', { className: 'pfv_execution_head_band' },
        h('div', { className: 'pfv_execution_heading' }, h('h3', null, executionTitle), executionActive ? button('停止', () => controller.cancelExecution(), { className: 'pfv_button pfv_quiet', 'aria-label': '停止当前执行' }) : null),
        paragraph(executionSummary),
        text(execution.details) ? paragraph(execution.details, { className: 'pfv_hint pfv_execution_details' }) : list(strings(execution.details)),
        execution.canContinue && !expertHold ? primary('继续执行', () => controller.continueExecution(), { disabled: busy }) : null),
      sections.executionConversation) : null;

    const clarification = isCreating && question ? planSurface.clarification({
      question, options: question.options, current: currentAnswer?.answer,
      disabled: locked, onPick: option => controller.answerCreation(question.id, option),
    }) : null;

    // Walk the current branch to find the immediate ancestor valid plan revision.
    const revisions = new Map(records(state.revisions).map(item => [item.revisionId, item]));
    let prior = revisions.get(state.revisionId);
    for (let i = 0; prior && i < revisions.size; i++) {
      prior = revisions.get(prior.parentRevisionId);
      if (prior?.stage === 'plan' && !prior.needsSearchRetry) break;
    }
    const previousPlan = prior?.stage === 'plan' && !prior.needsSearchRetry && prior.revisionId !== state.revisionId ? prior : null;
    const change = messages.findLast(item => item.role === 'user' && text(item.id).endsWith(':feedback'));
    const latestChange = text(change?.text) || text(state.expertAdoption?.note);
    const exchange = !isCreating && state.planExchange;
    const inputDisabled = followupBusy || expertOpening || !state.taskId;
    const retrying = !updating && state.followupRetry?.note === text(state.followupText).trim();
    const hasDraft = Boolean(text(state.followupText).trim());
    const pendingLookup = previousOutcome || (!state.plan && Boolean(state.followupRetry));
    const editingPlan = hasDraft && !pendingLookup && !isCreating;
    const activeAnswer = Boolean(exchange && ['answer', 'clarify'].includes(exchange.action));
    const qaList = !isCreating ? records(state.planQaHistory) : [];
    const transitionKind = !isCreating ? text(state.transitionKind) : '';
    const isRestoredView = ['undone', 'restored', 'switched'].includes(transitionKind);

    // Zero-Jump Contract: .pf8_diff and .pf8_answer stay mounted while typing and never evict each other!
    const delta = !previousOutcome && !isCreating && !isRestoredView && state.planChange;
    const showUndo = Boolean(previousPlan && !updating && !editingPlan);

    const overlapsPhrase = (candidateText, existingList) => existingList.some(item =>
      item === candidateText || (candidateText.length >= 4 && item.includes(candidateText.slice(0, 5))) || (item.length >= 4 && candidateText.includes(item.slice(0, 5))));
    const added = strings(delta?.added), removed = strings(delta?.removed), kept = strings(delta?.kept);
    const gapsAdded = strings(delta?.gapsAdded), gapsRemoved = strings(delta?.gapsRemoved);
    const capsAdded = strings(delta?.capabilitiesAdded).filter(c => !overlapsPhrase(c, gapsAdded));
    const capsRemoved = strings(delta?.capabilitiesRemoved).filter(c => !overlapsPhrase(c, gapsRemoved));
    const constraintsAdded = strings(delta?.constraintsAdded);
    const constraintsRemoved = strings(delta?.constraintsRemoved);
    const constraintsKept = strings(delta?.constraintsKept);

    const before = Array.from(text(delta?.before)), after = Array.from(text(delta?.after));
    let prefix = 0;
    while (prefix < before.length && before[prefix] === after[prefix]) prefix++;
    const offset = Math.max(0, prefix - 35);
    const excerpt = words => words.length <= 110 ? words.join('') :
      (offset ? '…' : '') + words.slice(offset, offset + 110).join('') + (words.length > offset + 110 ? '…' : '');

    const triggerUndo = targetRevId => controller.openTask(state.taskId, targetRevId, {
      transitionKind: 'undone',
      stayOnPlanCard: true,
      transitionMeta: { fromRevisionId: state.revisionId },
    });

    const mixedQuestionReply = exchange && exchange.action === 'revise' && MIXED_QUESTION_RE.test(text(exchange.question)) && text(exchange.reply)
      ? sanitizeOwnerProse(exchange.reply)
      : '';

    const changeBanner = (() => {
      if (updating) return null;
      if (isRestoredView && plan) {
        const fromRevId = text(state.transitionMeta?.fromRevisionId);
        return h('div', { className: 'pf8_restore_bar', role: 'status' },
          h('div', { className: 'pf8_restore_main' },
            h('strong', null, `↩ 已回到${humanVersionLabel}方案`),
            text(plan?.title) ? h('span', null, `「${text(plan.title)}」`) : null,
            text(state.transitionMeta?.reply) ? h('small', null, sanitizeOwnerProse(state.transitionMeta.reply)) : null),
          h('div', { className: 'pf8_restore_acts' },
            fromRevId && fromRevId !== state.revisionId
              ? button('撤销恢复', () => controller.openTask(state.taskId, fromRevId, { transitionKind: 'switched', stayOnPlanCard: true }), { className: 'pf8_lk', disabled: followupBusy })
              : showUndo
                ? button('撤回上一版', () => triggerUndo(previousPlan.revisionId), { className: 'pf8_lk', disabled: followupBusy })
                : null));
      }
      if (uncertainGap && !previousOutcome && (latestChange || delta)) {
        return h('div', { className: 'pf8_diff is_pending_verify', role: 'status' },
          h('div', { className: 'pf8_diff_head' },
            h('strong', null, '需求已更新，方案待核对'),
            latestChange ? h('span', { className: 'pf8_diff_trigger' }, `${editingPlan ? '上次调整' : '本次调整'} · ${short(latestChange, 100)}`) : null,
            showUndo ? button('回到上一版', () => triggerUndo(previousPlan.revisionId), { className: 'pf8_lk', disabled: followupBusy }) : null));
      }
      if (delta && !uncertainGap) {
        const triggerText = text(delta.triggerNote) || latestChange;
        const hasChips = Boolean(kept.length || added.length || removed.length || gapsAdded.length || gapsRemoved.length || capsAdded.length || capsRemoved.length);
        const hasConstraintLine = Boolean(constraintsRemoved.length || constraintsAdded.length || constraintsKept.length);
        return h('div', { className: 'pf8_diff', role: 'status' },
          h('div', { className: 'pf8_diff_head' },
            h('div', { className: 'pf8_diff_title_wrap' },
              h('strong', null, delta.branchedFromHistorical && Number.isInteger(delta.fromPlanVersion)
                ? `方案已更新（基于第 ${delta.fromPlanVersion} 版调整）`
                : '方案已更新'),
              triggerText ? h('span', { className: 'pf8_diff_trigger' }, `${editingPlan ? '上次调整' : '按你的修改'}：「${short(triggerText, 64)}」`) : null),
            showUndo ? button('撤回这次修改', () => triggerUndo(previousPlan.revisionId), {
              className: 'pf8_lk pf8_diff_undo', disabled: followupBusy, title: '恢复上一个方案，保留历史。不会撤销已经执行的操作。',
            }) : null),
          hasChips ? h('div', { className: 'pf8_diff_chips' },
            kept.length ? h('span', { className: 'pf8_dchip is_kept' }, `✓ 继续复用 ${kept.join('、')}`) : null,
            added.length ? h('span', { className: 'pf8_dchip is_added' }, '新增 ', added.join('、')) : null,
            removed.length ? h('span', { className: 'pf8_dchip is_removed' }, '移除 ', removed.join('、')) : null,
            gapsAdded.length ? h('span', { className: 'pf8_dchip is_gap_add' }, `+ 待补缺口：${gapsAdded.join('、')}`) : null,
            gapsRemoved.length ? h('span', { className: 'pf8_dchip is_gap_rem' }, `− 去掉缺口：${gapsRemoved.join('、')}`) : null,
            capsAdded.length ? h('span', { className: 'pf8_dchip is_cap_add' }, `+ 新增：${capsAdded.join('、')}`) : null,
            capsRemoved.length ? h('span', { className: 'pf8_dchip is_cap_rem' }, `− 去掉：${capsRemoved.join('、')}`) : null)
            : (!delta.after ? h('span', { className: 'pf8_fine' }, '沿用原来的插件选择') : null),
          delta.before && delta.after && delta.before !== delta.after
            ? h('div', { className: 'pf8_compare' },
              h('span', null, h('b', null, '之前'), excerpt(before)),
              h('span', null, h('b', null, '现在'), excerpt(after)))
            : null,
          hasConstraintLine ? h('p', { className: 'pf8_diff_constraints' },
            constraintsRemoved.length ? h('span', { className: 'pf8_dc_rem' }, `已取消限制：${constraintsRemoved.join(' · ')}`) : null,
            constraintsAdded.length ? h('span', { className: 'pf8_dc_add' }, `新增条件：${constraintsAdded.join(' · ')}`) : null,
            constraintsKept.length ? h('span', { className: 'pf8_dc_kept' }, `保留条件：${constraintsKept.slice(0, 4).join(' · ')}`) : null)
            : null,
          mixedQuestionReply ? h('p', { className: 'pf8_diff_mixed_reply' }, `附答：${mixedQuestionReply}`) : null);
      }
      if (previousPlan || (editingPlan && latestChange)) {
        return h('div', { className: 'pf8_change' },
          editingPlan
            ? h('span', null, latestChange ? `上次调整 · ${short(latestChange, 110)}` : '正在输入补充（清空输入后可撤回上一版）')
            : null,
          showUndo ? button(pendingLookup || uncertainGap ? '回到上一版' : '撤回这次修改',
            () => triggerUndo(previousPlan.revisionId), {
              className: 'pf8_lk', disabled: followupBusy, title: '恢复上一个方案，保留历史。不会撤销已经执行的操作。',
            }) : null);
      }
      return null;
    })();

    const isActionStopNotice = !hasDraft && (
      /^(已停止准备，当前方案未执行|已取消准备)/u.test(text(state.notice)) ||
      state.notice === '正在停止…'
    );
    const stoppedHere = !updating && inlineStopNotice(state) && !isActionStopNotice;
    const activeQaEntries = activeAnswer
      ? (qaList.length ? qaList : [{ action: exchange.action, question: exchange.question, reply: exchange.reply }])
      : qaList;
    const latestQa = activeQaEntries.at(-1) || null;
    const earlierQa = activeQaEntries.length > 1 ? activeQaEntries.slice(0, -1) : [];

    const qaBubble = !updating && !stoppedHere && latestQa
      ? h('div', { className: 'pf8_answer', role: 'status' },
        h('div', { className: 'pf8_answer_head' },
          h('span', { className: 'pf8_answer_badge' }, latestQa.action === 'clarify' ? '待补充确认 · 方案未改动' : '就地解答 · 方案未改动'),
          h('span', { className: 'pf8_fine', title: latestQa.question }, `问：「${short(latestQa.question, 96)}」`)),
        h('p', { className: 'pf8_answer_body' }, sanitizeOwnerProse(latestQa.reply)),
        earlierQa.length ? h('details', { className: 'pf8_qa_history' },
          h('summary', null, `查看本版早先问答（${earlierQa.length} 条）`),
          h('div', { className: 'pf8_qa_history_list' },
            ...earlierQa.map((item, idx) => h('div', { key: idx, className: 'pf8_qa_history_item' },
              h('p', { className: 'pf8_fine' }, `问：「${short(item.question, 90)}」`),
              h('p', null, sanitizeOwnerProse(item.reply)))))) : null)
      : null;

    const receipt = updating && state.busy === 'recommend' && state.turnReceipt ? state.turnReceipt : null;
    const waiting = updating ? h('div', { className: 'pf8_turn_status' },
      h('div', { className: 'pf8_turn_status_main' },
        h('div', { className: 'pf8_turn_status_line' },
          h('i', { className: 'pf8_pulse_dot', 'aria-hidden': 'true' }),
          h('strong', { role: 'status' }, progress),
          state.turnStartedAt ? h(WaitTime, { key: state.turnStartedAt, since: state.turnStartedAt }) : null),
        receipt?.goal ? h('div', { className: 'pf8_beat1_receipt' },
          h('span', null, '已理解新目标：', h('b', null, short(receipt.goal, 110))),
          receipt.action === 'restore' && Number.isInteger(receipt.basePlanVersion)
            ? h('small', null, `基底：从第 ${receipt.basePlanVersion} 版${receipt.basePlanTitle ? `「${short(receipt.basePlanTitle, 32)}」` : ''}恢复并调整`)
            : null) : null,
        liveEvents.length ? h('ul', { className: 'pf8_beat1_events' },
          ...liveEvents.map((ev, idx) => h('li', { key: text(ev.seq) || idx }, text(ev.text)))) : null,
        h('p', { className: 'pf8_turn_quote' }, `本次输入：「${short(state.followupText, 100)}」`)),
      button('停止', () => controller.cancel(), { className: 'pf8_btn pf8_sm' })) : null;

    const retryHint = stoppedHere
      ? h('p', { className: 'pf8_stop_note pf8_fine', role: 'status' }, state.notice,
        pendingLookup ? ' 可继续查找或回到上一版。' : '')
      : pendingLookup && !updating && !inputDisabled
        ? h('p', { className: 'pf8_inline_error', role: state.error ? 'alert' : 'status' },
          state.error?.startsWith('本次插件来源搜索未完成') ? '没能查完，请检查网络后重试。' : state.error || '上次查找未完成，修改已保存。',
          previousOutcome ? ' 当前仍是上一版。' : '') : null;

    const followup = !state.taskId || execution || expertHold ? null : h('form', {
      className: 'pf8_turn', 'data-editing': editingPlan || undefined, onSubmit: submitFollowup, ref: turnRef, 'aria-label': '调整当前方案',
    },
      (!plan || uncertainGap) ? changeBanner : null,
      waiting,
      editingPlan && !inputDisabled && state.error
        ? h('p', { className: 'pf8_inline_error', role: 'alert' },
          '本次补充没有生效。', state.error, ' 原方案未变，可以修改后再发。') : retryHint,
      h('div', { className: 'pf8_turn_field', hidden: updating },
        h('textarea', {
          ref: followupInputRef,
          id: 'pfv_followup_input', 'aria-label': '补充需求', value: text(state.followupText),
          maxLength: 1500, rows: 1, disabled: inputDisabled,
          placeholder: isCreating ? '补充或调整这份创建方案（Enter 发送，Shift+Enter 换行）' : '有疑问直接问，不满意直接提修改（Enter 发送，Shift+Enter 换行）',
          onChange: event => controller.setFollowup(event.target.value), onKeyDown: shortcut,
        }),
        hasDraft && !inputDisabled ? button('清空', () => controller.setFollowup(''), {
          className: 'pf8_lk', 'aria-label': '清空这次输入',
        }) : null,
        !hasDraft && pendingLookup && state.followupRetry?.note
          ? button('恢复补充', () => controller.setFollowup(state.followupRetry.note), { className: 'pf8_lk' })
          : h('button', {
            type: 'submit', className: 'pf8_btn pf8_sm pf8_turn_submit',
            disabled: inputDisabled || !modelReady || !hasDraft,
          }, retrying ? (state.error ? '重试查找' : '继续查找') : isCreating ? '更新方案' : '发送')),
      !modelReady && state.bootstrapLoaded ? h('p', { className: 'pfv_hint' }, '模型尚未配置，已有记录仍可查看。') : null);

    const expert = state.expert?.taskId === state.taskId ? state.expert : null;
    const proposed = pendingExpertRevision(expert, state.expertAdoption);
    const reviewExpert = expertHold;
    const expertPlan = proposed ? expert.plan : {};
    const nativeOnly = extractEligibility(strings(state.intent?.constraints)).nativeOnly;
    const expertPlanCard = reviewExpert ? h('section', { className: 'pfv_expert_plan', 'aria-label': '专家会话里的最新方案' },
      h('div', { className: 'pfv_expert_plan_heading' }, h('span', { className: 'pfv_kind' }, '专家会话里的最新方案'),
        Number.isInteger(state.expert.planVersion) ? h('span', { className: 'pfv_hint' }, `第 ${state.expert.planVersion} 次更新`) : null),
      h('h3', null, text(expertPlan.title) || '有新的补充'), paragraph(expertPlan.summary),
      state.expertMessage?.editing || state.expertMessage?.note?.length > 1500
        ? h('label', { className: 'pfv_field' }, '本次要保留的补充（最多 1500 字）',
          h('textarea', { value: state.expertMessage.note, disabled: followupBusy, onChange: event => controller.editExpertMessage(event.target.value) }))
        : state.expertMessage?.note && state.expertMessage.note !== expertPlan.summary ? paragraph('你的补充：' + state.expertMessage.note) : null,
      records(expertPlan.plugins).length ? h('ul', { className: 'pfv_expert_plugins' }, ...records(expertPlan.plugins).map((item, index) => h('li', { key: index }, h('strong', null, text(item.name)), text(item.reason) ? h('span', null, ` — ${text(item.reason)}`) : null))) : null,
      strings(expertPlan.steps).length ? h('ol', { className: 'pfv_expert_steps' }, ...strings(expertPlan.steps).map((step, index) => h('li', { key: index }, step))) : null,
      strings(expertPlan.limits).length ? disclosure('限制与待核实', list(strings(expertPlan.limits))) : null,
      h('p', { className: 'pfv_hint' }, '原方案已暂停。专家建议不代表插件已安装或已验证。更新方案不会安装或执行。'),
      h('div', { className: 'pf8_acts' }, primary('按补充更新方案', () => controller.adoptExpert(), {
        disabled: followupBusy || expertOpening || !modelReady || !controller.adoptExpert,
      }))) : null;

    const history = h('div', { className: 'pfv_messages', 'aria-label': '当前需求的对话记录' }, ...messages.map((message, index) => h('article', { key: message.id || index, className: `pfv_message pfv_message_${message.role}` },
      h('div', { className: 'pfv_message_meta' }, h('span', null, message.role === 'user' ? '你' : '插件专家'), Number.isInteger(message.revisionNumber) ? h('span', null, `版本 ${message.revisionNumber}`) : null), paragraph(message.text))));

    // Only genuine incomplete source failures show a top warning banner; compatibility filters live inside the provenance fold.
    const showTopSourceNotice = Boolean(effectiveHealth && (isCreating || effectiveHealth.incomplete));
    const sourceNotice = showTopSourceNotice
      ? h('aside', { className: 'pf8_warn_note', role: 'status' },
        h('p', null, effectiveHealth.message),
        effectiveHealth.incomplete && isCreating ? h('p', { className: 'pf8_fine' }, '开始创建时会重新核对；你的补充会保留。') : null)
      : null;
    const quietFoldedHealthNote = effectiveHealth && !showTopSourceNotice
      ? h('p', { className: 'pf8_fine pf8_folded_health' }, effectiveHealth.message)
      : null;

    const workspacePicker = sections.workspacePicker ? h('div', { className: 'pfv_workspace_picker' }, sections.workspacePicker) : null;
    const canAct = !followupBusy && !previousOutcome && !hasDraft && Boolean(state.taskId) && modelReady;
    const workspacePending = state.workspacePhase != null && state.workspacePhase !== 'ready';
    const workspaceStatus = workspacePending ? h('p', { className: 'pfv_hint', role: 'status' }, '正在读取工作区，准备好后即可开始。') : null;
    const completed = records(state.feedback).findLast(entry => entry.type === 'result' && entry.revisionId === state.revisionId)?.outcome === 'complete';
    const showActions = !completed && !reviewExpert && !expertOpening && !executionActive && !execution?.canContinue && execution?.phase !== 'completed';

    const capabilityMap = () => {
      if (!plan) return null;
      const selected = records(outcome.candidates).filter(candidate => items(plan.pluginIds).includes(candidate.id));
      const gaps = plan.kind === 'hybrid' ? records(plan.gaps).filter(gap => text(gap.capability)) : [];
      if (!selected.length && !gaps.length && plan.kind !== 'native') return null;
      return h('section', { className: 'pfv_capabilities', 'aria-label': '方案中的能力' },
        h('div', { className: 'pfv_capabilities_heading' }, h('h3', null, '方案中的能力'), h('span', { className: 'pfv_hint' }, gaps.length ? '保留现成能力，只补真正的缺口' : '按这次目标安排')),
        h('div', { className: `pfv_capability_map${gaps.length ? ' pfv_capability_map_hybrid' : ''}` },
          selected.length ? h('section', { className: 'pfv_capability_item pfv_capability_reuse', 'data-capability-kind': 'reuse' },
            h('span', { className: 'pfv_capability_kind' }, '计划复用'),
            h('ul', { className: 'pfv_reuse_list' }, ...selected.map(candidate => {
              const responsibilities = unique(records(plan.steps).filter(step => step.owner === candidate.id).map(step => text(step.capability)));
              return h('li', { key: candidate.id },
                h('strong', null, text(candidate.name) || candidate.id),
                text(candidate.install?.version || candidate.version) ? h('span', { className: 'pfv_capability_version' }, text(candidate.install?.version || candidate.version)) : null,
                responsibilities.length ? paragraph(short(responsibilities.join('、'), 160), { className: 'pfv_capability_purpose' }) : null);
            }))) : null,
          gaps.length ? h('section', { className: 'pfv_capability_item pfv_capability_gap', 'data-capability-kind': 'gap' },
            h('span', { className: 'pfv_capability_kind' }, '待补齐'), h('strong', null, '只创建缺失部分'),
            h('ul', { className: 'pfv_gap_list' }, ...gaps.slice(0, execution ? 2 : gaps.length).map((gap, index) => h('li', { key: index }, sanitizeOwnerProse(text(gap.capability))))),
            disclosure(execution && gaps.length > 2 ? `查看全部 ${gaps.length} 项缺口与依据` : '查看缺口依据', h('dl', { className: 'pfv_gap_evidence' }, ...gaps.map((gap, index) => h('div', { key: index }, h('dt', null, sanitizeOwnerProse(text(gap.capability))), h('dd', null, sanitizeOwnerProse(text(gap.reason)))))))) : null,
          plan.kind === 'native' ? h('section', { className: 'pfv_capability_item', 'data-capability-kind': 'native' }, h('span', { className: 'pfv_capability_kind' }, '现有能力'), h('strong', null, 'Harness 当前能力'), paragraph('无需额外安装插件。', { className: 'pfv_capability_purpose' })) : null));
    };

    const searchedAt = text(discovery?.searchedAt) || text(outcome?.searchedAt);
    const understanding = !startingNew && !execution ? text(outcome.intent?.goal) : '';
    const activeConstraints = !startingNew && !execution ? strings(outcome.intent?.constraints) : [];
    const showFindCard = startingNew || (!plan && Boolean(busy) && !updating);
    const needsCreation = plan?.kind === 'gap' || plan?.kind === 'hybrid';

    const v8Action = action => h('button', {
      key: action.label, type: 'button',
      className: action.primary ? 'pf8_btn pf8_ink pf8_big pfv_primary' : 'pf8_btn pf8_big',
      disabled: Boolean(action.disabled), onClick: action.onClick,
    }, action.label);

    const actionNote = label => {
      if (label === '使用这个方案') return plan?.kind === 'native'
        ? '会在对话里跑一遍，不安装插件，也不改文件。'
        : '点击后先核对作者版本与目标工作区，确认后再安装并试跑。';
      if (label === '补齐并使用') return hybridInstallCopy(items(plan?.pluginIds).length);
      if (label === '创建自己的插件') return '会在发现好插件里先整理首版方案，你确认后再开始做。';
      if (label === '重试查找') return '会重新读一遍来源，再给一次结论。';
      return '';
    };
    const retryAction = () => ({
      label: '重试查找', primary: true, disabled: !modelReady || locked,
      onClick: state.intent
        ? () => controller.recommend()
        : () => { controller.setHomeRequest(request); void controller.searchHome(); },
    });
    const confirmOrRun = (spec, run) => {
      if (typeof onRequestConfirm === 'function') return onRequestConfirm({ ...spec, requireWorkspace: true, onConfirm: target => {
        const latest = controller.getSnapshot?.();
        if (latest && (latest.taskId !== state.taskId || latest.revisionId !== state.revisionId)) {
          controller.reportError?.('当前方案版本已变化，请核对最新卡片后再确认执行。');
          return false;
        }
        if (latest && text(latest.followupText).trim()) {
          controller.reportError?.('输入框还有未发送的补充，请先发送或清空后再开始执行。');
          return false;
        }
        if (target) {
          if (!latest?.workspaces?.some(w => w.workspaceId === target) || latest.workspacePhase !== 'ready') {
            controller.reportError?.('目标工作区已变化，请重新选择。');
            return false;
          }
          controller.selectWorkspace(target);
        }
        return run();
      } });
      return run();
    };
    const selectedPluginFacts = () => {
      const selected = new Set(items(plan?.pluginIds));
      const chosen = records(outcome?.candidates).filter(c => selected.has(c.id));
      const installedKeys = installedPluginMap(state.installedPlugins);
      const formattedPlugins = chosen.map(c => {
        const local = candidateInstallation(c, installedKeys);
        const statusText = local?.ready ? `本机已激活${local.version ? ` (${local.version})` : ''}` : local ? (local.label || '本机已装待核') : '待安装';
        return formatConfirmationPlugin(c, statusText);
      });
      const access = unique(chosen.flatMap(c => [
        ...strings(c.permissions), ...strings(c.requirements?.permissions), ...strings(c.install?.permissions),
        ...strings(c.requirements?.notes),
        ...(c.requirements?.extraApiKey === true || c.requirements?.extraApiKey === 'required' ? ['需要额外 API Key'] : []),
        ...(c.install?.lifecycleScripts?.length ? ['安装脚本 ' + c.install.lifecycleScripts.join('、')] : []),
      ])).filter(item => !DEFENSIVE_LIMIT_RE.test(item));
      const facts = [];
      const activeGoal = text(outcome?.intent?.goal) || text(request);
      if (activeGoal) facts.push({ label: '确认目标', value: short(activeGoal, 140) });
      if (activeConstraints.length) facts.push({ label: '生效约束', value: activeConstraints.join(' · ') });
      if (formattedPlugins.length) {
        facts.push({
          label: '用到插件',
          value: formattedPlugins.map(item => item.summary).join('；'),
          detail: formattedPlugins.map(item => item.detail).filter(Boolean).join('\n'),
          detailLabel: '查看精确安装来源与校验哈希',
        });
      }
      if (access.length) facts.push({ label: '使用前提', value: access.join('；') });
      if (state.creation?.answers?.length) facts.push({ label: '已补充', value: state.creation.answers.map(answer => text(answer.answer)).join('；') });
      if (latestChange) facts.push({ label: '这次补充', value: latestChange });
      return facts;
    };
    const planSavings = !uncertainGap && plan ? estimatePlanSavings({ plan, candidates: outcome.candidates, mode: 'plan' }) : null;
    const primaryAction = () => {
      if (uncertainGap) return retryAction();
      if (plan.kind === 'hybrid') return {
        label: '补齐并使用', primary: true, disabled: !canAct || workspacePending,
        onClick: () => !workspacePending && confirmOrRun({
          title: '先装现成插件，再补齐缺失部分？',
          body: hybridInstallCopy(items(plan?.pluginIds).length),
          facts: [
            ...selectedPluginFacts(),
            records(plan?.gaps).length ? { label: '待补缺口', value: records(plan.gaps).map(g => sanitizeOwnerProse(text(g.capability))).filter(Boolean).join('、') } : null,
            planSavings?.confirmFact ? { label: '预计节省', value: planSavings.confirmFact } : null,
          ].filter(Boolean),
          showWorkspacePicker: true,
          confirmLabel: '确认补齐并开始',
          cancelLabel: '先不执行',
        }, () => (typeof controller.completeHybridPlan === 'function' ? controller.completeHybridPlan() : controller.startCreation())),
      };
      if (needsCreation) return { label: '创建自己的插件', primary: true, disabled: !canAct, onClick: () => controller.startCreation() };
      return {
        label: '使用这个方案', primary: true, disabled: !canAct || workspacePending,
        onClick: () => !workspacePending && confirmOrRun({
          title: plan?.kind === 'native' ? '在工作区试跑这个方案？' : '确认使用这个方案？',
          body: actionNote('使用这个方案'),
          facts: [
            ...selectedPluginFacts(),
            plan?.kind !== 'native' && planSavings?.confirmFact ? { label: '预计节省', value: planSavings.confirmFact } : null,
          ].filter(Boolean),
          showWorkspacePicker: true,
          confirmLabel: plan?.kind === 'native' ? '确认执行' : '确认安装并使用',
          cancelLabel: '先不执行',
        }, () => controller.runCurrentPlan()),
      };
    };

    const ownerInfo = owner => {
      if (owner === 'dsh') return { label: 'DSH 自带', tone: 'neutral' };
      if (owner === 'create' || owner === 'gap') return { label: '创造模式补齐', tone: 'build' };
      if (owner === 'human') return { label: '你来确认', tone: 'neutral' };
      const cand = records(outcome.candidates).find(item => item.id === owner);
      return { label: text(cand?.name) || text(owner), tone: 'have' };
    };

    const versionControl = !isCreating && planRevisions.length > 0
      ? (planRevisions.length > 1
        ? h('label', { className: 'pf8_ver_switcher' },
          h('span', { className: 'pf8_sr' }, '切换方案版本'),
          h('select', {
            className: 'pf8_ver_select',
            'aria-label': '切换方案版本',
            disabled: followupBusy,
            value: activeOutcomeRevId || '',
            onChange: event => controller.openTask?.(state.taskId, event.target.value, { transitionKind: 'switched', stayOnPlanCard: true }),
          },
          ...planRevisions.map(rev => h('option', { key: rev.revisionId, value: rev.revisionId },
            `第 ${rev.planVersion} 版 · ${short(rev.title, 20)}`))))
        : h('span', { className: 'pf8_ver_pill' }, humanVersionLabel))
      : null;

    const solutionCard = () => {
      const primaryChoice = revisiting ? {
        label: '按原需求重新查找', primary: true, disabled: !canAct,
        onClick: () => {
          controller.setFollowup('沿用当前这一版的需求，重新查找方案。');
          return controller.submitFollowup();
        },
      } : primaryAction();
      primaryActionRef.current = primaryChoice;

      const secondary = !revisiting && !nativeOnly && (!needsCreation || uncertainGap)
        ? { label: '创建自己的插件', onClick: () => controller.startCreation(), disabled: !canAct }
        : null;
      const hasSavedExecution = !execution && records(state.executions).some(item => item.provenance === 'local' && item.sessionId && item.revisionId === state.revisionId);
      const resumeExecAction = hasSavedExecution && typeof controller.resumeExecution === 'function'
        ? { label: '查看该版执行记录 ›', quiet: true, onClick: () => controller.resumeExecution(), disabled: followupBusy }
        : null;
      const actions = showActions && (!nativeOnly || plan.kind === 'native')
        ? [primaryChoice, secondary, resumeExecAction].filter(Boolean)
        : (resumeExecAction ? [resumeExecAction] : []);

      const steps = records(plan?.steps);
      const workflowSteps = steps.slice(0, 4).map(step => {
        const cap = sanitizeOwnerProse(text(step.capability));
        const act = sanitizeOwnerProse(text(step.action));
        const info = ownerInfo(step.owner);
        const line = act && act !== cap ? `${cap}：${short(act, 72)}` : (cap || short(act, 72));
        return { text: line, ownerLabel: info.label, ownerTone: info.tone };
      }).filter(s => s.text);

      const caveats = realTaskCaveats(plan, outcome.candidates);
      const allLimits = prerequisites(plan, outcome.candidates).map(sanitizeOwnerProse);
      const capabilities = capabilityMap();

      const provenanceExtras = h(React.Fragment, null,
        quietFoldedHealthNote,
        capabilities,
        steps.length ? disclosure('完整方案和每一步的输入产出', h(React.Fragment, null,
          paragraph(plan.title), paragraph(sanitizeOwnerProse(plan.rationale)),
          ...steps.map((step, index) => h('section', { key: index },
            h('h4', null, sanitizeOwnerProse(text(step.capability))),
            paragraph(sanitizeOwnerProse(step.action)),
            h('dl', { className: 'pfv_io' },
              h('dt', null, '输入'), h('dd', null, text(step.input)),
              h('dt', null, '产出'), h('dd', null, text(step.output))))))) : null,
        allLimits.length > 2 ? disclosure(`全部前提与注意事项（${allLimits.length} 条）`, list(allLimits)) : null,
        sections.candidateView,
        sections.searchEvidence,
        sections.selectedInstallGuide);

      const actionDockBusy = !updating && !execution && (['creation-start', 'creation-update', 'execution', 'handoff', 'creator'].includes(state.busy) || Boolean(state.actionPending));
      const actionStepLabel = (() => {
        const isHybridFlow = state.actionPending === 'hybrid' || plan?.kind === 'hybrid';
        if (state.busy === 'creation-start') return isHybridFlow ? '正在整理待补缺口的创建蓝图（第 1/2 步）…' : '正在整理插件创建蓝图…';
        if (state.busy === 'creation-update') return isHybridFlow ? '正在核对现成插件与补齐范围（第 2/2 步）…' : '正在保存并核对插件创建蓝图…';
        if (state.busy === 'execution') return '正在准备执行会话与工作区…';
        if (state.busy === 'handoff') return '正在连接工作区并准备会话草稿…';
        if (state.busy === 'creator') return '正在连接官方创造模式会话…';
        return isHybridFlow ? '正在准备补齐并使用当前方案…' : '正在准备当前方案…';
      })();
      const stopDockAction = () => (typeof controller.stopAction === 'function' ? controller.stopAction() : controller.cancel?.());
      const retryFailedAction = () => {
        if (state.lastFailedAction === 'hybrid' && typeof controller.completeHybridPlan === 'function') return controller.completeHybridPlan();
        if (state.lastFailedAction === 'create' && typeof controller.startCreation === 'function') return controller.startCreation();
        if (state.lastFailedAction === 'creation-workspace' && typeof controller.createInWorkspace === 'function') return controller.createInWorkspace();
        if (state.lastFailedAction === 'use' && typeof controller.runCurrentPlan === 'function') return controller.runCurrentPlan();
        return primaryChoice?.onClick?.();
      };
      const dockActionStopped = !actionDockBusy && !updating && !hasDraft && /^(正在停止…|已停止准备，当前方案未执行|已取消准备)/u.test(text(state.notice));
      const dockActionError = !actionDockBusy && !updating && !editingPlan && !pendingLookup && Boolean(text(state.error));
      const dockStatus = actionDockBusy
        ? h('div', { className: 'pf8_dock_status', role: 'status', 'aria-live': 'polite' },
          h('div', { className: 'pf8_dock_status_main' },
            h('div', { className: 'pf8_turn_status_line' },
              h('i', { className: 'pf8_pulse_dot', 'aria-hidden': 'true' }),
              h('strong', null, actionStepLabel),
              state.turnStartedAt ? h(WaitTime, { key: state.turnStartedAt, since: state.turnStartedAt, minSeconds: 0 }) : null),
            liveEvents.length
              ? h('ul', { className: 'pf8_beat1_events' },
                ...liveEvents.map((ev, idx) => h('li', { key: text(ev.seq) || idx }, text(ev.text))))
              : h('p', { className: 'pf8_turn_quote' }, '正在调用模型准备，通常需 15–30 秒；也可随时点右侧停止。')),
          h('button', { type: 'button', className: 'pf8_btn pf8_sm pf8_dock_stop', onClick: stopDockAction }, '停止'))
        : dockActionError
          ? h('div', { className: 'pf8_dock_error', role: 'alert' },
            h('span', { className: 'pf8_dock_error_msg' }, text(state.error)),
            h('button', {
              type: 'button', className: 'pf8_btn pf8_sm pf8_dock_retry',
              disabled: !modelReady || workspacePending,
              onClick: retryFailedAction,
            }, '重试'))
          : dockActionStopped
            ? h('p', { className: 'pf8_dock_notice pf8_fine', role: 'status' }, text(state.notice))
            : null;

      const dockNote = revisiting && actions.length
        ? '已回到旧方案。可以继续提问或修改，使用前需重新查找。'
        : workspacePending && actions.length
          ? '正在读取工作区列表，就绪后即可点击执行…'
          : hasDraft && !updating && !pendingLookup
            ? '输入框中有未发送的内容，发送或清空后可执行当前方案。'
            : actions.length && actionNote(primaryChoice.label)
              ? `开始后会这样：${actionNote(primaryChoice.label)}`
              : '';

      return planSurface.solution({
        request,
        understanding,
        constraints: activeConstraints,
        versionControl,
        changeBanner,
        qaBubble,
        dockStatus,
        stalePreview: updating,
        staleLabel: previousOutcome ? '' : staleVersionBadge,
        workflowSteps,
        caveats,
        provenanceExtras,
        plan,
        candidates: outcome.candidates,
        discovery,
        searchedAt,
        actions,
        installedPlugins: state.installedPlugins,
        followup,
        savings: showActions ? planSavings : null,
        note: dockNote,
      });
    };

    const searchingCard = () => planSurface.searching({
      request, intent: startingNew ? null : state.intent, progress, waited, events: liveEvents,
      actions: [{ label: '停止', onClick: () => controller.cancel(), disabled: false }],
    });

    const emptyCard = () => {
      const actions = !state.followupRetry && (state.intent || request) ? [retryAction()] : [];
      return h('article', { className: 'pf8_card' },
        text(request) ? h('p', { className: 'pf8_q' }, '你说：', h('b', null, `「${short(request, 120)}」`)) : null,
        h('h1', { className: 'pf8_verdict' }, '继续查找方案'),
        !state.followupRetry ? h('p', { className: 'pf8_why' }, '上次查找还没走完，需求已经留着，可以在这里接着来。') : null,
        followup,
        actions.length ? h('div', { className: 'pf8_acts' }, ...actions.map(v8Action)) : null);
    };

    const incompleteCard = () => planSurface.incomplete({
      request, health: effectiveHealth, discovery, followup,
      actions: updating || previousOutcome || hasDraft ? [] : [
        retryAction(),
        plan && !nativeOnly ? { label: '创建自己的插件', onClick: () => controller.startCreation(), disabled: !canAct } : null,
      ].filter(Boolean),
      tentative: plan ? planSurface.solution({
        request, understanding: '', plan, candidates: outcome.candidates, discovery, searchedAt,
        actions: [], note: '', showSignature: false, compact: true, embedded: true,
      }) : null,
    });

    const planCardArea = () => {
      if (uncertainGap) return incompleteCard();
      if (plan) return h(React.Fragment, null,
        showActions ? workspacePicker : null,
        showActions ? workspaceStatus : null,
        solutionCard());
      if (showFindCard) return searchingCard();
      return emptyCard();
    };

    const evidenceFolds = h('div', { className: 'pf8_folds' },
      !plan || execution || isCreating || uncertainGap
        ? disclosure('依据和来源', h(React.Fragment, null, sections.candidateView, sections.searchEvidence, sections.selectedInstallGuide))
        : null,
      disclosure('需求与修改记录', h(React.Fragment, null, history, sections.taskHistory)),
      disclosure('记录使用结果', sections.feedback));

    const creationSummaryRows = () => [
      ['首版做什么', blueprint.scope], ['怎样使用', blueprint.workflow], ['得到什么', blueprint.outputs],
      ['数据与权限', unique([text(blueprint.data), text(blueprint.tools)]).join('；')], ['完成标准', blueprint.acceptance],
    ].filter(([, value]) => text(value));

    const createSavings = creation ? estimatePlanSavings({ plan, candidates: state.candidates, creation, mode: 'create' }) : null;

    const maintainReuse = prefersExisting(creation);
    const reuseReady = maintainReuse && creation.status === 'ready' && !state.creationDirty && ['single', 'combo', 'native'].includes(plan?.kind);
    const startBlueprintAction = () => ({
      label: reuseReady ? '使用这个方案' : maintainReuse ? '补齐并使用' : '开始创建', primary: true,
      onClick: () => !workspacePending && confirmOrRun({
        title: reuseReady ? '使用复查后的方案？' : maintainReuse ? '按最新要求补齐并使用？' : '开始在工作区创建这个插件？',
        body: reuseReady ? actionNote('使用这个方案') : maintainReuse ? '先核对现成能力。能直接完成就使用现成方案，只创建仍然缺少的部分。' : '会先把当前方案存成草稿并交给执行对话，按五步陪做节奏推进。',
        facts: [
          state.scopeChange ? { label: '本次变化', value: state.scopeChange } : null,
          ...selectedPluginFacts(),
          text(blueprint?.name) ? { label: '插件草稿', value: text(blueprint.name) } : null,
          text(blueprint?.purpose) ? { label: '目标', value: short(blueprint.purpose, 80) } : null,
          createSavings?.confirmFact ? { label: '预计节省', value: createSavings.confirmFact } : null,
        ].filter(Boolean),
        showWorkspacePicker: true,
        confirmLabel: reuseReady ? '确认使用' : maintainReuse ? '确认补齐并开始' : '确认开始创建',
        cancelLabel: '先不执行',
      }, () => controller.createInWorkspace()),
      disabled: !canAct || workspacePending || Boolean(question),
    });

    const blueprintEditorDisclosure = () => disclosure('查看与编辑详细方案', h(React.Fragment, null,
      ...blueprintGroups.map((group, index) => h('section', { className: 'pfv_blueprint_block', key: group.title },
        h('h3', null, group.title), h('dl', { className: 'pfv_blueprint_values' }, ...group.fields.map(([key, label]) => h('div', { key }, h('dt', null, label), h('dd', null, text(blueprint[key]) || '待补充')))),
        disclosure(`编辑${group.title}`, h('div', { className: 'pfv_block_editor' }, ...group.fields.map(([key, label]) => h('label', { key, className: 'pfv_field', htmlFor: `pfv_field_${key}` }, label, h('textarea', { id: `pfv_field_${key}`, 'aria-label': label, value: text(blueprint[key]), maxLength: 4000, disabled: locked, onChange: event => controller.editCreation({ blueprint: { [key]: event.target.value } }) })))), { key: `edit-${index}`, className: 'pfv_disclosure pfv_edit_block' }))),
      paragraph(creation.reuseAssessment), list(records(creation.candidateDecisions).map(item => `${records(state.candidates).find(candidate => candidate.id === item.pluginId)?.name || item.pluginId}：${text(item.reason)}`)),
      h('label', { className: 'pfv_field', htmlFor: 'pfv_assumptions' }, '假设，每行一项', h('textarea', { id: 'pfv_assumptions', value: items(form?.assumptions || creation.assumptions).filter(item => typeof item === 'string').join('\n'), maxLength: 6000, disabled: locked, onChange: event => controller.editCreation({ assumptions: event.target.value.split('\n') }) })),
      state.creationDirty ? button('保存草稿', () => controller.updateCreation(), { disabled: locked }) : null));

    const blueprintView = () => {
      if (!creation) return h('article', { className: 'pf8_card' },
        h('h1', { className: 'pf8_verdict' }, busy ? '正在整理插件方案' : '创建自己的插件'),
        h('p', { className: 'pf8_why' }, '根据这次需求，整理首版要做什么。'),
        !busy ? h('div', { className: 'pf8_acts' }, v8Action({ label: '创建自己的插件', primary: true, onClick: () => controller.startCreation(), disabled: !modelReady || !state.plan })) : null);
      const summaryRows = creationSummaryRows();
      const capabilities = capabilityMap();
      const bpBusy = !execution && (['creation-start', 'creation-update', 'execution', 'creator'].includes(state.busy) || Boolean(state.actionPending));
      const bpStepLabel = state.busy === 'creation-update'
        ? (maintainReuse ? '正在核对现成插件与补齐范围（第 2/2 步）…' : '正在保存并核对插件创建蓝图…')
        : state.busy === 'execution'
          ? '正在准备执行会话与工作区…'
          : '正在整理插件创建蓝图…';
      const bpDockStatus = bpBusy
        ? h('div', { className: 'pf8_dock_status', role: 'status', 'aria-live': 'polite' },
          h('div', { className: 'pf8_dock_status_main' },
            h('div', { className: 'pf8_turn_status_line' },
              h('i', { className: 'pf8_pulse_dot', 'aria-hidden': 'true' }),
              h('strong', null, bpStepLabel),
              state.turnStartedAt ? h(WaitTime, { key: state.turnStartedAt, since: state.turnStartedAt, minSeconds: 0 }) : null),
            liveEvents.length
              ? h('ul', { className: 'pf8_beat1_events' }, ...liveEvents.map((ev, idx) => h('li', { key: text(ev.seq) || idx }, text(ev.text))))
              : null),
          h('button', { type: 'button', className: 'pf8_btn pf8_sm pf8_dock_stop', onClick: () => (typeof controller.stopAction === 'function' ? controller.stopAction() : controller.cancel?.()) }, '停止'))
        : (!updating && !editingPlan && Boolean(text(state.error)))
          ? h('div', { className: 'pf8_dock_error', role: 'alert' },
            h('span', { className: 'pf8_dock_error_msg' }, text(state.error)),
            h('button', { type: 'button', className: 'pf8_btn pf8_sm pf8_dock_retry', disabled: !modelReady || workspacePending || Boolean(question), onClick: () => controller.createInWorkspace() }, '重试'))
          : null;
      return h('article', { className: 'pf8_card', 'aria-label': '插件方案' },
        h('p', { className: 'pf8_q' }, reuseReady ? '已有现成方案' : maintainReuse ? '先复用，再补齐' : '创建自己的插件'),
        h('h1', { className: 'pf8_verdict' }, text(blueprint.name) || '我的插件'),
        !execution && text(blueprint.purpose) ? h('p', { className: 'pf8_why' }, short(blueprint.purpose, 260)) : null,
        !execution && summaryRows.length ? h('dl', { className: 'pfv_creation_summary' }, ...summaryRows.map(([label, value]) => h('div', { key: label }, h('dt', null, label), h('dd', null, short(value, 200))))) : null,
        capabilities ? h('details', { className: 'pf8_disclosure pf8_caps' },
          h('summary', { className: 'pf8_lk' }, '方案里的插件和版本'),
          h('div', { className: 'pf8_disclosure_body' }, capabilities)) : null,
        clarification, followup,
        showActions ? h(React.Fragment, null,
          createSavings ? planSurface.savingsStrip(createSavings) : null,
          workspacePicker, workspaceStatus,
          bpDockStatus,
          h('div', { className: 'pf8_acts' },
            v8Action(startBlueprintAction()),
            v8Action({ label: '回看方案', onClick: () => controller.showFind(), disabled: locked })),
          h('p', { className: 'pf8_next' }, reuseReady ? '现成方案已覆盖你的要求，无需再创建。' : maintainReuse ? '能直接完成就用现成方案，只补缺少的部分。' : '会先在发现好插件里存一份草稿，再从第一步开始；随时可以回来改。')) : null,
        state.creationDirty ? h('p', { className: 'pf8_fine', role: 'status' }, '修改已保留，开始创建时会一并使用。') : null,
        blueprintEditorDisclosure());
    };

    const execActionBtn = action => h('button', {
      key: action.label, type: 'button',
      className: action.primary ? 'pf8_btn pf8_ink pfv_primary' : 'pf8_btn',
      disabled: Boolean(action.disabled), onClick: action.onClick,
    }, action.label);

    const execBar = ({ kicker, title, chips = [], actions = [] }) => h('div', { className: 'pf8_exec_bar' },
      h('div', { className: 'pf8_exec_plan_main' },
        h('span', { className: 'pf8_exec_kicker' }, kicker),
        h('strong', { className: 'pf8_exec_title' }, title),
        chips.length ? h('span', { className: 'pf8_exec_chips' }, ...chips.map((block, index) => h('span', { key: `${block.kind}-${index}`, className: `pf8_exec_chip ${block.kind}` }, h('code', null, text(block.name))))) : null),
      actions.length ? h('div', { className: 'pf8_exec_acts' }, ...actions.map(execActionBtn)) : null);

    const execDetailsFold = content => content ? h('details', { className: 'pf8_disclosure pf8_exec_details' },
      h('summary', { className: 'pf8_lk' }, '查看本次方案详情'),
      h('div', { className: 'pf8_disclosure_body' }, content)) : null;

    const completedCreationAction = !nativeOnly && !reviewExpert && execution?.phase === 'completed' && execution.kind === 'use'
      ? { label: '创建自己的插件', onClick: () => controller.startCreation(), disabled: locked || !modelReady }
      : null;

    const executionOverview = () => {
      if (isCreating) {
        if (!creation) {
          return execBar({
            kicker: '插件方案',
            title: busy ? '正在整理插件方案' : '创建自己的插件',
            actions: !busy ? [{ label: '创建自己的插件', primary: true, onClick: () => controller.startCreation(), disabled: !modelReady || !state.plan }] : [],
          });
        }
        const summaryRows = creationSummaryRows();
        const capabilities = capabilityMap();
        const actions = showActions ? [startBlueprintAction(), { label: '回看方案', onClick: () => controller.showFind(), disabled: locked }] : [];
        return h(React.Fragment, null,
          execBar({ kicker: '插件方案', title: text(blueprint.name) || '我的插件', actions }),
          clarification,
          showActions && (workspacePicker || workspaceStatus) ? h('div', { className: 'pf8_exec_recovery' }, workspacePicker, workspaceStatus) : null,
          state.creationDirty ? h('p', { className: 'pf8_fine', role: 'status' }, '修改已保留，开始创建时会一并使用。') : null,
          execDetailsFold(h(React.Fragment, null,
            text(blueprint.purpose) ? h('p', { className: 'pf8_why' }, short(blueprint.purpose, 260)) : null,
            summaryRows.length ? h('dl', { className: 'pfv_creation_summary' }, ...summaryRows.map(([label, value]) => h('div', { key: label }, h('dt', null, label), h('dd', null, short(value, 200))))) : null,
            capabilities,
            blueprintEditorDisclosure())));
      }
      if (uncertainGap) {
        const actions = showActions
          ? [retryAction(), plan ? { label: '创建自己的插件', onClick: () => controller.startCreation(), disabled: !canAct } : null].filter(Boolean)
          : (completedCreationAction ? [completedCreationAction] : []);
        return h(React.Fragment, null,
          execBar({ kicker: '来源待核对', title: '这次没查完，先不给你结论', actions }),
          execDetailsFold(h(React.Fragment, null,
            h('p', { className: 'pf8_why' }, text(effectiveHealth?.message) || '部分来源没有读回来，只凭已经读到的内容下结论，容易让你装错。'),
            plan ? planSurface.solution({ request, understanding: '', plan, candidates: outcome.candidates, discovery, searchedAt, actions: [], note: '', showSignature: false, compact: true, embedded: true }) : null)));
      }
      if (plan) {
        const execBlocks = planSurface.planBlocks({ plan, candidates: outcome.candidates, request });
        const secondary = !nativeOnly && (!needsCreation || uncertainGap)
          ? { label: '创建自己的插件', onClick: () => controller.startCreation(), disabled: !canAct }
          : null;
        const execActions = showActions
          ? [primaryAction(), secondary].filter(Boolean)
          : (completedCreationAction ? [completedCreationAction] : []);
        return h(React.Fragment, null,
          execBar({ kicker: '本次方案', title: text(plan.title) || '当前方案', chips: execBlocks, actions: execActions }),
          showActions && (workspacePicker || workspaceStatus) ? h('div', { className: 'pf8_exec_recovery' }, workspacePicker, workspaceStatus) : null,
          execDetailsFold(planSurface.solution({
            request, understanding: '', plan, candidates: outcome.candidates, discovery, searchedAt,
            actions: [], note: '', showSignature: true, compact: true, embedded: true,
          })));
      }
      const fallbackActions = !showFindCard && showActions && (state.intent || request) ? [retryAction()] : [];
      return execBar({
        kicker: '本次方案',
        title: showFindCard ? '正在替你找' : '继续查找方案',
        actions: fallbackActions,
      });
    };

    const body = startingNew
      ? searchingCard()
      : execution
        ? h('div', { className: 'pfv_result_grid' },
          h('div', { className: 'pfv_result_primary' }, !executionActive && !completed ? expertPlanCard : null, executionView),
          h('aside', { className: 'pfv_solution_overview', 'aria-label': '本次能力方案' }, executionOverview()))
        : reviewExpert
          ? h('section', { className: 'pf8_planwrap', 'aria-label': '待核对的调整' }, expertPlanCard,
            plan ? disclosure('查看上次的方案', solutionCard()) : null)
          : isCreating
            ? blueprintView()
            : h('section', { className: 'pf8_planwrap', 'aria-label': '当前方案' },
              planCardArea());

    const showPrevBanner = Boolean(previousOutcome && !startingNew && !execution && !isCreating && plan);

    return h('div', { className: 'pf_v8 pf8_findpage' },
      h('div', { className: 'pf8_wrap pf8_narrow' },
        h('div', { className: 'pf8_top' },
          h(Lego, { kinds: ['mark'], className: 'pf8_brand', label: '发现好插件' }),
          h('strong', null, '发现好插件'),
          h('nav', { 'aria-label': '当前任务导航' },
            h('button', { type: 'button', className: 'pf8_lk', disabled: locked, onClick: () => controller.showHome() }, '返回首页'),
            h('span', { className: 'pf8_topmeta', title: text(state.executionWorkspaceLabel) || '当前工作区' }, text(state.executionWorkspaceLabel) || '当前工作区'),
            more || null)),
        showPrevBanner ? h('p', { className: 'pf8_prev' },
          '当前显示：上一版方案',
          h('span', { className: 'pf8_tag' }, humanVersionLabel),
          Number.isInteger(planVersion) && Number.isInteger(revision) && planVersion !== revision
            ? h('span', { className: 'pf8_sr' }, `版本 ${revision}`)
            : null) : null,
        !startingNew && !execution && !showFindCard && !(updating && followup) && !((plan || creation) && ['creation-start', 'creation-update', 'execution', 'handoff', 'creator'].includes(state.busy)) ? statusLine : null,
        !execution && !showFindCard && (isCreating || !uncertainGap) ? sourceNotice : null,
        h('div', { className: 'pf8_body', 'aria-busy': Boolean(followupBusy) }, body),
        startingNew ? null : evidenceFolds));
  };
}
