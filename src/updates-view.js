import { createLego } from './v8-lego.js';
import { isNewerVersion } from './featured.js';

const text = value => (typeof value === 'string' ? value : '');
const items = value => (Array.isArray(value) ? value : []);

const STEP_LABELS = [
  ['checking', '核对版本与兼容'],
  ['backing-up', '备份旧状态'],
  ['removing', '移除旧版'],
  ['installing', '安装新版'],
  ['verifying', '校验加载'],
  ['done', '完成'],
];

export function targetVersionOf(item) {
  if (item?.incompatibleReason) return text(item.bestCompatibleVersion);
  return text(item?.bestCompatibleVersion) || text(item?.latestVersion);
}

export function isItemIgnored(item) {
  const key = targetVersionOf(item) || text(item?.latestVersion);
  return Boolean(item?.ignoredVersion && key && item.ignoredVersion === key);
}

export function hasActionableUpdate(item) {
  if (!item || ['official', 'link', 'file-private'].includes(item.sourceKind)) return false;
  const target = targetVersionOf(item);
  if (!target || !item.installed || !isNewerVersion(target, item.installed)) return false;
  return !isItemIgnored(item);
}

export function isAttentionItem(item) {
  if (!item || ['official', 'link', 'file-private'].includes(item.sourceKind)) return false;
  return Boolean(item.unchecked || (item.selfUpdate && hasActionableUpdate(item)) || item.incompatibleReason || isItemIgnored(item));
}

export function isRegularUpdatableItem(item) {
  return hasActionableUpdate(item) && !item.selfUpdate && !item.incompatibleReason;
}

export function createUpdatesView(React) {
  const h = React.createElement;
  const Lego = createLego(React);

  function AutoUpdateSettingsDialog({ open, settings, plugins, busy, onClose, onSave }) {
    const dlgRef = React.useRef(null);
    const [draft, setDraft] = React.useState(() => ({
      mode: settings?.mode === 'auto' ? 'auto' : 'manual',
      scope: settings?.scope === 'all' ? 'all' : 'trusted',
      minorPatchOnly: settings?.minorPatchOnly !== false,
      trustedPackages: new Set(items(settings?.trustedPackages)),
    }));

    React.useEffect(() => {
      if (open) {
        setDraft({
          mode: settings?.mode === 'auto' ? 'auto' : 'manual',
          scope: settings?.scope === 'all' ? 'all' : 'trusted',
          minorPatchOnly: settings?.minorPatchOnly !== false,
          trustedPackages: new Set(items(settings?.trustedPackages)),
        });
      }
    }, [open, settings]);

    React.useEffect(() => {
      const node = dlgRef.current;
      if (!node || typeof node.showModal !== 'function') return;
      if (open && !node.open) {
        try { node.showModal(); } catch {}
      } else if (!open && node.open) {
        try { node.close(); } catch {}
      }
    }, [open]);

    if (!open) return null;

    const trustCandidates = items(plugins).filter(p => !['official', 'link', 'file-private'].includes(p.sourceKind) && !p.selfUpdate && !p.startupCritical);
    const toggleTrust = id => {
      setDraft(prev => {
        const next = new Set(prev.trustedPackages);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return { ...prev, trustedPackages: next };
      });
    };

    return h('dialog', {
      ref: dlgRef,
      className: 'pf_modal pf8_dialog',
      closedby: 'any',
      'aria-labelledby': 'pf8_auto_dlg_title',
      onCancel: event => { event.preventDefault(); onClose?.(); },
      onClick: event => { if (event.target === dlgRef.current) onClose?.(); },
    },
    h('div', { className: 'pf8_dlg_head' },
      h('h2', { id: 'pf8_auto_dlg_title' }, '自动更新与安全护栏设置'),
      h('button', { type: 'button', className: 'pf8_btn pf8_sm', onClick: () => onClose?.() }, '关闭')),
    h('div', { className: 'pf8_dlg_body' },
      h('label', { className: `pf8_dlg_opt${draft.mode === 'manual' ? ' is_selected' : ''}` },
        h('input', {
          type: 'radio', name: 'pf8_auto_mode', value: 'manual',
          checked: draft.mode === 'manual',
          onChange: () => setDraft(prev => ({ ...prev, mode: 'manual' })),
        }),
        h('div', null,
          h('b', null, '仅后台主动检查，由我手动一键更新（默认）'),
          h('small', null, '定时静默检查新版并在首页亮出提示，绝不擅自改动已装插件。'))),
      h('label', { className: `pf8_dlg_opt${draft.mode === 'auto' ? ' is_selected' : ''}` },
        h('input', {
          type: 'radio', name: 'pf8_auto_mode', value: 'auto',
          checked: draft.mode === 'auto',
          onChange: () => setDraft(prev => ({ ...prev, mode: 'auto' })),
        }),
        h('div', null,
          h('b', null, '开启空闲自动静默更新'),
          h('small', null, '等待运行中的对话结束，按下方选择更新兼容版本。'))),
      draft.mode === 'auto' ? h('div', { style: { display: 'grid', gap: '10px', paddingLeft: '6px' } },
        h('div', { style: { fontSize: '12.5px', color: 'var(--ink2)', fontWeight: 500 } }, '1. 自动更新范围'),
        h('label', { className: `pf8_dlg_opt${draft.scope === 'trusted' ? ' is_selected' : ''}` },
          h('input', {
            type: 'radio', name: 'pf8_auto_scope', value: 'trusted',
            checked: draft.scope === 'trusted',
            onChange: () => setDraft(prev => ({ ...prev, scope: 'trusted' })),
          }),
          h('div', { style: { width: '100%' } },
            h('b', null, '仅我信任的插件（推荐）'),
            h('small', null, '点选下方插件加入或移出信任名单：'),
            h('div', { className: 'pf8_trust_pills' },
              ...trustCandidates.map(p => {
                const on = draft.trustedPackages.has(p.id);
                return h('button', {
                  key: p.id, type: 'button', className: 'pf8_trust_pill',
                  'aria-pressed': on, onClick: () => toggleTrust(p.id),
                }, `${on ? '✓ ' : ''}${text(p.title) || p.id}`);
              })))),
        h('label', { className: `pf8_dlg_opt${draft.scope === 'all' ? ' is_selected' : ''}` },
          h('input', {
            type: 'radio', name: 'pf8_auto_scope', value: 'all',
            checked: draft.scope === 'all',
            onChange: () => setDraft(prev => ({ ...prev, scope: 'all' })),
          }),
          h('div', null,
            h('b', null, '全部兼容的 npm 插件'),
            h('small', null, '仍严格遵守下方不可逾越的安全护栏。'))),
        h('label', { style: { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer', padding: '4px 2px' } },
          h('input', {
            type: 'checkbox', checked: draft.minorPatchOnly,
            onChange: event => setDraft(prev => ({ ...prev, minorPatchOnly: event.target.checked })),
          }),
          h('span', null, '仅自动升 Patch / Minor 小版本，大版本 Major 留给我确认'))) : null,
      h('div', { className: 'pf8_guardrails' },
        h('strong', null, '始终生效的安全限制'),
        h('span', null, '1. 仅在无活跃会话且后台任务静默 10 秒后才执行；'),
        h('span', null, '2. 自动跳过不兼容版、随启动加载的关键组件与本插件自身；'),
        h('span', null, '3. 更新前核对版本和来源，失败后核对原版是否已恢复；'),
        h('span', null, '4. 绝不擅自强杀或重启 DeepSeek Harness，仅留轻记录与一键回退。'))),
    h('div', { className: 'pf8_dlg_foot' },
      h('button', { type: 'button', className: 'pf8_btn', disabled: busy, onClick: () => onClose?.() }, '取消'),
      h('button', {
        type: 'button', className: 'pf8_btn pf8_ink', disabled: busy,
        onClick: () => onSave?.({
          mode: draft.mode,
          scope: draft.scope,
          minorPatchOnly: draft.minorPatchOnly,
          trustedPackages: [...draft.trustedPackages],
        }),
      }, '保存设置')));
  }

  return function UpdatesView({ state, controller, busy = false, more = null, onRequestConfirm = null }) {
    const data = state.updatesData || {};
    const allItems = items(data.items);
    const history = items(data.history);
    const regularUpdatable = allItems.filter(isRegularUpdatableItem);
    const attentionList = allItems.filter(isAttentionItem);
    const uptodateList = allItems.filter(p => !p.unchecked && !hasActionableUpdate(p) && !isAttentionItem(p) && !['official', 'link', 'file-private'].includes(p.sourceKind));
    const localList = allItems.filter(p => ['official', 'link', 'file-private'].includes(p.sourceKind));

    const tab = state.updatesTab || 'updatable';
    const [selectedIds, setSelectedIds] = React.useState(() => new Set(regularUpdatable.filter(p => !p.startupCritical).map(p => p.id)));
    const [settingsOpen, setSettingsOpen] = React.useState(false);
    const [briefLoadingId, setBriefLoadingId] = React.useState('');

    // Keep selection synced to current regularUpdatable items when list updates.
    const regularIdsKey = regularUpdatable.map(p => p.id).join('\0');
    React.useEffect(() => {
      setSelectedIds(prev => {
        const valid = new Set(regularUpdatable.map(p => p.id));
        const next = new Set([...prev].filter(id => valid.has(id)));
        if (!prev.size && regularUpdatable.length) {
          for (const p of regularUpdatable) if (!p.startupCritical) next.add(p.id);
        }
        return next;
      });
    }, [regularIdsKey]);

    const activeRun = data.activeRun && !data.activeRun.done ? data.activeRun : data.activeRun?.done ? data.activeRun : null;
    const running = Boolean(data.activeRun && !data.activeRun.done) || state.updatesBusy === 'apply' || state.updatesBusy === 'rollback';
    const checking = Boolean(data.checking) || state.updatesBusy === 'check';
    const selectedValid = regularUpdatable.filter(p => selectedIds.has(p.id));
    const updatableCount = allItems.filter(hasActionableUpdate).length;

    const confirmOrRun = (spec, fn) => {
      if (typeof onRequestConfirm === 'function') onRequestConfirm({ ...spec, onConfirm: fn });
      else fn();
    };

    const requestSingleUpdate = p => {
      const target = targetVersionOf(p);
      if (p.sourceKind === 'file') {
        confirmOrRun({
          title: p.selfUpdate ? '单独更新「发现好插件」并切回 npm' : `切回 npm 并升级「${text(p.title) || p.id}」`,
          body: `确认后将用 npm 官方源的 ${p.id}@${target} 替换本地包。先核对原包是否可用，失败后检查恢复结果。${p.selfUpdate ? '本插件需单独更新，请手动重启宿主使其生效。' : ''}`,
          facts: [
            { label: '插件', value: p.id },
            { label: '原来源', value: text(p.source) || 'file:.tgz' },
            { label: '目标版本', value: `npm:${p.id}@${target}` },
          ],
          confirmLabel: `切回 npm 并升级到 ${target}`,
          cancelLabel: '取消',
        }, () => controller.applyUpdates?.({ items: [{ packageName: p.id, targetVersion: target }], confirmSwitch: true, confirmSelf: Boolean(p.selfUpdate) }));
        return;
      }
      if (p.selfUpdate) {
        confirmOrRun({
          title: '单独更新「发现好插件」自身',
          body: `为避免批量更新途中卸载正在运行的代码，本插件必须单独更新（${p.installed} → ${target}）。更新完成后需手动重启一次 DeepSeek Harness 生效。`,
          facts: [
            { label: '插件', value: p.id },
            { label: '版本变更', value: `${p.installed} → ${target}` },
          ],
          confirmLabel: `立即更新到 ${target}`,
          cancelLabel: '取消',
        }, () => controller.applyUpdates?.({ items: [{ packageName: p.id, targetVersion: target }], confirmSelf: true }));
        return;
      }
      void controller.applyUpdates?.({ items: [{ packageName: p.id, targetVersion: target }] });
    };

    const requestBatchUpdate = () => {
      if (!selectedValid.length || running) return;
      const hasFile = selectedValid.some(p => p.sourceKind === 'file');
      const runBatch = () => controller.applyUpdates?.({
        items: selectedValid.map(p => ({ packageName: p.id, targetVersion: targetVersionOf(p) })),
        confirmSwitch: hasFile,
      });
      if (hasFile) {
        confirmOrRun({
          title: '批量更新含本地 .tgz 插件',
          body: '本地 .tgz 插件将改用 npm 官方源。先核对原包，再替换，逐项报告更新及恢复结果。',
          facts: selectedValid.map(p => ({ label: text(p.title) || p.id, value: `${p.sourceKind === 'file' ? '本地 .tgz → npm · ' : ''}${p.installed} → ${targetVersionOf(p)}` })),
          confirmLabel: `开始更新 (${selectedValid.length})`,
          cancelLabel: '取消',
        }, runBatch);
      } else {
        void runBatch();
      }
    };

    const requestRollback = row => {
      confirmOrRun({
        title: `回退「${text(row.title) || row.pluginId}」到 ${row.from}`,
        body: `将尝试恢复 ${row.from}（${row.fromSource === 'file' ? '原本地 .tgz 包' : 'npm 版本'}），保留启用选择，并忽略刚退回的 ${row.to}。`,
        facts: [
          { label: '插件', value: row.pluginId },
          { label: '回退版本', value: `${row.to} → ${row.from}` },
        ],
        confirmLabel: `回退到 ${row.from}`,
        cancelLabel: '取消',
      }, () => controller.rollbackUpdate?.(row.id));
    };

    const askBrief = async p => {
      setBriefLoadingId(p.id);
      try { await controller.requestUpdateBrief?.(p.id); }
      finally { setBriefLoadingId(cur => (cur === p.id ? '' : cur)); }
    };

    const settings = data.settings || {};
    const trustedCount = allItems.filter(p => items(settings.trustedPackages).includes(p.id)).length;
    const autoChipText = settings.mode === 'auto'
      ? `空闲自动更新：${settings.scope === 'trusted' ? `仅信任 (${trustedCount} 个)` : '全部兼容 npm'}`
      : '当前：仅手动（后台只提醒）';
    const lastCheckedLabel = data.lastCheckedAt ? new Date(data.lastCheckedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '尚未扫描';

    const renderRow = p => {
      const target = targetVersionOf(p);
      const ignored = isItemIgnored(p);
      const batchable = isRegularUpdatableItem(p);
      const checked = selectedIds.has(p.id);
      const highlighted = state.updatesHighlightId === p.id;
      const actionable = hasActionableUpdate(p);
      const tags = [];
      if (p.justUpdated) tags.push(h('span', { key: 'just', className: 'pf8_tag is_ok' }, '刚刚更新'));
      if (p.trusted && !['official', 'link', 'file-private'].includes(p.sourceKind)) tags.push(h('span', { key: 'trust', className: 'pf8_tag is_ok' }, '信任插件'));
      if (p.sourceKind === 'file') tags.push(h('span', { key: 'file', className: actionable ? 'pf8_tag is_build' : 'pf8_tag' }, actionable ? '本地 .tgz · 可切 npm' : '本地 .tgz'));
      if (p.startupCritical) tags.push(h('span', { key: 'crit', className: actionable ? 'pf8_tag is_build' : 'pf8_tag' }, actionable ? '启动关键组件 · 默认不勾选' : '启动关键组件'));
      if (p.selfUpdate) tags.push(h('span', { key: 'self', className: actionable ? 'pf8_tag is_build' : 'pf8_tag' }, actionable ? '本插件自身 · 需单独更新' : '本插件'));
      if (p.incompatibleReason) tags.push(h('span', { key: 'inc', className: 'pf8_tag is_err' }, `最新 ${text(p.latestVersion)} 暂不兼容`));
      if (ignored) tags.push(h('span', { key: 'ign', className: 'pf8_tag' }, `已忽略 ${target || text(p.latestVersion)}`));
      if (p.sourceKind === 'link') tags.push(h('span', { key: 'lnk', className: 'pf8_tag' }, '本地开发链接 · 跳过检测'));
      if (p.sourceKind === 'file-private') tags.push(h('span', { key: 'priv', className: 'pf8_tag' }, '私有或来源未确认，跳过联网核对'));
      if (p.unchecked) tags.push(h('span', { key: 'unread', className: 'pf8_tag is_build' }, '未能核对，请重新检查'));
      if (p.sourceKind === 'official') tags.push(h('span', { key: 'off', className: 'pf8_tag' }, '官方随宿主包'));

      let verLine;
      if (['official', 'link', 'file-private'].includes(p.sourceKind)) {
        verLine = h('div', { className: 'pf8_ver_line' },
          h('span', { className: 'pf8_ver_mono' }, text(p.installed) || '未声明'),
          text(p.source) ? h('span', null, `· ${p.source}`) : null);
      } else if (p.incompatibleReason && !actionable && !ignored) {
        verLine = h('div', { className: 'pf8_ver_line' },
          h('span', { className: 'pf8_ver_mono' }, `${text(p.installed)} → 最新 ${text(p.latestVersion)}（暂不兼容）`),
          h('span', null, `· ${p.incompatibleReason}`));
      } else if (!actionable && !ignored) {
        verLine = h('div', { className: 'pf8_ver_line' },
          h('span', { className: 'pf8_ver_mono' }, text(p.installed)),
          h('span', null, `· 来源：${p.sourceKind === 'file' ? '本地 .tgz' : 'npm 官方源'}`));
      } else {
        verLine = h('div', { className: 'pf8_ver_line' },
          h('span', { className: 'pf8_ver_mono' }, `${text(p.installed)} → ${target || text(p.latestVersion)}`),
          p.behindCount > 1 ? h('span', null, `· 落后 ${p.behindCount} 个版本`) : h('span', null, '· 最新可用版本'),
          p.incompatibleReason ? h('span', null, `· ${p.incompatibleReason}`) : null);
      }

      const showNotes = (actionable || ignored || Boolean(p.incompatibleReason)) && (p.releaseNotes || p.description || p.aiBrief);
      const notesBox = showNotes ? h('div', { className: 'pf8_notes_box' },
        h('div', { className: 'pf8_notes_head' },
          h('span', null, '更新说明'),
          !p.aiBrief && typeof controller.requestUpdateBrief === 'function' ? h('button', {
            type: 'button', className: 'pf8_lk',
            disabled: briefLoadingId === p.id,
            onClick: () => void askBrief(p),
          }, briefLoadingId === p.id ? '正在提炼…' : '帮我划重点') : null),
        h('div', null, text(p.releaseNotes) || text(p.description) || '作者暂未附带公开更新日志。'),
        p.aiBrief ? h('div', { className: 'pf8_ai_brief' },
          h('strong', null, 'AI 划重点：'), p.aiBrief,
          h('small', null, '按需调用当前宿主模型生成（默认不自动消耗 Token）')) : null) : null;

      let actions = null;
      if (ignored) {
        actions = h('button', { type: 'button', className: 'pf8_btn pf8_sm', disabled: running, onClick: () => controller.ignorePluginUpdate?.(p.id, null) }, '恢复提醒');
      } else if (p.incompatibleReason && !actionable) {
        actions = text(p.latestVersion)
          ? h('button', { key: 'i', type: 'button', className: 'pf8_btn pf8_sm', disabled: running, onClick: () => controller.ignorePluginUpdate?.(p.id, text(p.latestVersion)) }, '忽略提醒')
          : null;
      } else if (p.selfUpdate && actionable) {
        actions = [
          h('button', { key: 'u', type: 'button', className: 'pf8_btn pf8_sm pf8_ink', disabled: running, onClick: () => requestSingleUpdate(p) }, '单独更新自身'),
          h('button', { key: 'i', type: 'button', className: 'pf8_btn pf8_sm', disabled: running, onClick: () => controller.ignorePluginUpdate?.(p.id, target) }, '忽略此版'),
        ];
      } else if (p.sourceKind === 'file' && actionable) {
        actions = [
          h('button', { key: 'u', type: 'button', className: 'pf8_btn pf8_sm pf8_ink', disabled: running, onClick: () => requestSingleUpdate(p) }, '切回 npm 并升级'),
          h('button', { key: 'i', type: 'button', className: 'pf8_btn pf8_sm', disabled: running, onClick: () => controller.ignorePluginUpdate?.(p.id, target) }, '忽略此版'),
        ];
      } else if (p.incompatibleReason && actionable) {
        actions = [
          h('button', { key: 'u', type: 'button', className: 'pf8_btn pf8_sm pf8_ink', disabled: running, onClick: () => requestSingleUpdate(p) }, `升至兼容版 ${target}`),
          h('button', { key: 'i', type: 'button', className: 'pf8_btn pf8_sm', disabled: running, onClick: () => controller.ignorePluginUpdate?.(p.id, target) }, '忽略提醒'),
        ];
      } else if (actionable) {
        actions = [
          h('button', { key: 'u', type: 'button', className: 'pf8_btn pf8_sm pf8_ink', disabled: running, onClick: () => requestSingleUpdate(p) }, data.sessionBusy ? '排队更新' : `更新到 ${target}`),
          h('button', { key: 'i', type: 'button', className: 'pf8_btn pf8_sm', disabled: running, onClick: () => controller.ignorePluginUpdate?.(p.id, target) }, '忽略此版'),
        ];
      }

      return h('div', { key: p.id, className: `pf8_upd_row${highlighted ? ' is_highlighted' : ''}` },
        h('div', { className: 'pf8_upd_check' },
          batchable
            ? h('input', {
              type: 'checkbox', checked, disabled: running, 'aria-label': `勾选更新 ${text(p.title) || p.id}`,
              onChange: event => setSelectedIds(prev => {
                const next = new Set(prev);
                if (event.target.checked) next.add(p.id);
                else next.delete(p.id);
                return next;
              }),
            })
            : h('input', { type: 'checkbox', disabled: true, 'aria-label': `不可批量勾选 ${text(p.title) || p.id}` })),
        h('div', { className: 'pf8_upd_main' },
          h('div', { className: 'pf8_upd_title' },
            h('b', null, text(p.title) || p.id),
            h('code', null, p.id),
            ...tags),
          verLine,
          notesBox),
        h('div', { className: 'pf8_upd_actions' }, actions));
    };

    const currentList = tab === 'updatable' ? regularUpdatable
      : tab === 'attention' ? attentionList
      : tab === 'uptodate' ? uptodateList
      : localList;

    const listBody = tab === 'history'
      ? (history.length ? history.map(row => h('div', { key: row.id, className: 'pf8_upd_row' },
        h('div', { className: 'pf8_upd_check' }, h(Lego, { kinds: [row.rolledBack ? 'seen' : 'done'] })),
        h('div', { className: 'pf8_upd_main' },
          h('div', { className: 'pf8_upd_title' },
            h('b', null, text(row.title) || row.pluginId),
            h('code', null, row.pluginId),
            h('span', { className: `pf8_tag${row.rolledBack ? '' : ' is_ok'}` }, row.rolledBack ? '已回退' : row.recoveryPending ? '待恢复' : text(row.mode) || '已更新')),
          h('div', { className: 'pf8_ver_line' },
            h('span', { className: 'pf8_ver_mono' }, `${row.from} → ${row.to}`),
            h('span', null, `· ${row.updatedAt ? new Date(row.updatedAt).toLocaleString('zh-CN') : '刚刚'}`),
            row.fromSource === 'file' ? h('span', null, '· 本地 .tgz 切换 npm') : null),
          row.error ? h('p', { role: 'alert' }, [row.error, row.restoreError].filter(Boolean).join(' ')) : null),
        h('div', { className: 'pf8_upd_actions' },
          row.rolledBack
            ? h('span', { className: 'pf8_tag' }, `已恢复 ${row.from}`)
            : h('button', { type: 'button', className: 'pf8_btn pf8_sm', disabled: running || Boolean(data.sessionBusy), onClick: () => requestRollback(row) }, row.recoveryPending ? `恢复 ${row.from}` : `回退到 ${row.from}`))))
        : h('div', { className: 'pf8_empty' }, '暂无更新记录。完成一次更新后，可在这里随时一键回退旧版本。'))
      : (currentList.length ? currentList.map(renderRow) : h('div', { className: 'pf8_empty' },
        tab === 'updatable' ? (checking ? '正在核对可用版本…' : data.checkError ? '核对失败，请重试。' : !data.lastCheckedAt ? '尚未核对版本。' : data.uncheckedCount ? '有插件未能核对，请查看“需留意”。' : '暂无可直接更新的常规插件。')
          : tab === 'attention' ? '当前没有需要特别留意的插件。'
            : tab === 'uptodate' ? '暂无已对齐最新版的插件。'
              : '暂无本地开发或官方随宿主包。'));

    const stepIndex = activeRun ? Math.max(0, STEP_LABELS.findIndex(([k]) => k === activeRun.step)) : 0;
    const totalRun = activeRun?.items?.length || 1;
    const pct = activeRun?.done ? 100 : Math.min(96, Math.round((((activeRun?.currentIndex || 0) + stepIndex / STEP_LABELS.length) / totalRun) * 100));

    return h('div', { className: 'pf_v8 pf8_updates_page' },
      h('div', { className: 'pf8_wrap' },
        h('div', { className: 'pf8_top' },
          h('button', { type: 'button', className: 'pf8_top_brand', onClick: () => controller.closeUpdates?.() },
            h(Lego, { kinds: ['mark'], className: 'pf8_brand', label: '发现好插件' }),
            h('strong', null, '发现好插件')),
          h('nav', null,
            h('button', { type: 'button', className: 'pf8_lk', onClick: () => { controller.closeUpdates?.(); (controller.showHistory || controller.showFind)?.(); } }, '我交代过的事'),
            h('button', { type: 'button', className: 'pf8_lk', 'aria-current': 'page', onClick: () => controller.showUpdates?.() },
              '已装与更新',
              updatableCount > 0 ? h('span', { className: 'pf8_nav_count' }, String(updatableCount)) : null),
            h('button', { type: 'button', className: 'pf8_lk', onClick: () => { controller.closeUpdates?.(); controller.showCommunity?.({ categoryId: '' }); } }, '插件商店'),
            more || null)),

        h('button', { type: 'button', className: 'pf8_lk', onClick: () => controller.closeUpdates?.() }, '← 回到首页'),
        h('div', { className: 'pf8_upd_head' },
          h('div', null,
            h('h1', null, '我的插件与更新'),
            h('div', { className: 'pf8_upd_meta' },
              h('span', null, `上次核对：${lastCheckedLabel}`),
              data.hostVersion ? h('span', null, '· 运行宿主 ', h('code', null, data.hostVersion)) : null,
              h('span', null, `· 共 ${allItems.length} 个已装，${updatableCount} 个可处理`))),
          h('button', {
            type: 'button', className: 'pf8_btn', disabled: checking || running,
            onClick: () => void controller.refreshUpdates?.(),
          }, checking ? '正在核对…' : '重新检查')),

        state.updatesError || data.checkError ? h('div', { className: 'pf_banner pf_error', role: 'alert', style: { marginTop: '14px' } }, state.updatesError || data.checkError) : null,

        data.sessionBusy || data.queuedIds?.length ? h('div', { className: 'pf8_banner_row', role: 'status' },
          h('div', null, data.sessionBusy ? '有运行中的会话。更新会排队，回退请等会话结束。' : '等待会话静默 10 秒再继续更新。'),
          items(data.queuedIds).length ? h('div', { className: 'pf8_banner_actions' },
            h('span', { className: 'pf8_tag is_build' }, `已排队 ${data.queuedIds.length} 项`),
            h('button', { type: 'button', className: 'pf8_btn pf8_sm', onClick: () => void controller.cancelUpdates?.() }, '取消排队')) : null) : null,

        data.pendingRestartCount > 0 ? h('div', { className: 'pf8_banner_row', role: 'status' },
          h('div', null, h('strong', null, '待重启生效：'), `已完成 ${data.pendingRestartCount} 个含前端界面的插件更新，重启 DeepSeek Harness 后完整生效（不会自动强制重启）。`),
          h('div', { className: 'pf8_banner_actions' },
            h('button', { type: 'button', className: 'pf8_btn pf8_sm', onClick: () => controller.setUpdatesTab?.('history') }, '查看更新记录'))) : null,

        h('div', { className: 'pf8_toolbar' },
          h('div', { className: 'pf8_toolbar_left' },
            h('button', {
              type: 'button', className: 'pf8_btn pf8_ink',
              disabled: !selectedValid.length || running,
              onClick: requestBatchUpdate,
            }, running ? '更新执行中…' : data.sessionBusy ? `任务结束后自动更新 (${selectedValid.length})` : `一键更新已选 (${selectedValid.length})`),
            h('button', {
              type: 'button', className: 'pf8_btn pf8_sm',
              disabled: !regularUpdatable.length || running,
              onClick: () => setSelectedIds(new Set(regularUpdatable.filter(p => !p.startupCritical && p.sourceKind === 'npm').map(p => p.id))),
            }, '仅选安全项'),
            h('button', {
              type: 'button', className: 'pf8_btn pf8_sm',
              disabled: !selectedValid.length || running,
              onClick: () => setSelectedIds(new Set()),
            }, '清空勾选')),
          h('div', { className: 'pf8_toolbar_right' },
            h('button', { type: 'button', className: 'pf8_auto_pill', onClick: () => setSettingsOpen(true) },
              h('span', { className: `pf8_auto_dot${settings.mode === 'auto' ? ' is_on' : ''}` }),
              h('span', null, autoChipText),
              h('span', { 'aria-hidden': 'true' }, '›')))),

        activeRun ? h('div', { className: 'pf8_progress_box', role: 'region', 'aria-label': '更新进度' },
          h('div', { className: 'pf8_progress_top' },
            h('div', null, activeRun.done
              ? h('strong', null, `${activeRun.cancelled ? '已取消剩余更新' : activeRun.deferred ? '剩余更新已暂停' : '本批更新结束'}，成功 ${activeRun.completedCount} 个，失败 ${activeRun.failedCount} 个`)
              : h('strong', null, `正在更新（${(activeRun.currentIndex || 0) + 1}/${totalRun}）：${text(activeRun.items?.[activeRun.currentIndex]?.title)} → ${text(activeRun.items?.[activeRun.currentIndex]?.target)}`)),
            !activeRun.done ? h('button', { type: 'button', className: 'pf8_btn pf8_sm', onClick: () => void controller.cancelUpdates?.() }, '取消剩余') : null),
          activeRun.error ? h('p', { role: 'alert' }, activeRun.error) : null,
          ...items(activeRun.results).filter(r => !r.ok).map(r => h('div', { key: r.id, role: 'alert' },
            h('p', null, r.id, ' · ', r.error, r.originalVerified ? ' 原版本、来源与启用状态已核实。' : ' ', r.restoreError),
            r.recoveryPending ? h('button', { type: 'button', className: 'pf8_btn pf8_sm', onClick: () => controller.setUpdatesTab?.('history') }, '查看恢复选项') : null)),
          h('div', { className: 'pf8_progress_track' }, h('div', { className: 'pf8_progress_fill', style: { width: `${pct}%` } })),
          !activeRun.done ? h('div', { className: 'pf8_progress_steps' },
            ...STEP_LABELS.map(([key, label], idx) => h('span', {
              key,
              className: `pf8_progress_step${idx < stepIndex ? ' is_done' : idx === stepIndex ? ' is_active' : ''}`,
            }, `${idx < stepIndex ? '✓ ' : ''}${label}`))) : null) : null,

        h('div', { className: 'pf8_tabs', role: 'tablist', 'aria-label': '插件分类' },
          ...[
            ['updatable', '可更新', regularUpdatable.length],
            ['attention', '需留意', attentionList.length],
            ['uptodate', '已是最新', uptodateList.length],
            ['local', '本地与宿主', localList.length],
            ['history', '更新记录与回退', history.length],
          ].map(([key, label, count]) => h('button', {
            key, type: 'button', className: 'pf8_tab', role: 'tab',
            'aria-selected': tab === key,
            onClick: () => controller.setUpdatesTab?.(key),
          }, label, ' ', h('span', { className: 'pf8_tab_n' }, String(count))))),

        h('div', { className: 'pf8_upd_list' }, listBody)),
      h(AutoUpdateSettingsDialog, {
        open: settingsOpen,
        settings,
        plugins: allItems,
        busy: state.updatesBusy === 'settings',
        onClose: () => setSettingsOpen(false),
        onSave: async next => {
          const ok = await controller.saveUpdateSettings?.(next);
          if (ok !== false) setSettingsOpen(false);
        },
      }));
  };
}
