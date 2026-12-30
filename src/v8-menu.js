import { formatWanTokens } from './token-savings.js';

// v8 顶栏最右边的「更多」：面板原来的三个动作都收在这里，外观仍是文字链接。
// 面板和渲染脚本共用这一份，避免截图里的顶部和真实顶部长得不一样。
// 类名用 pf8_topmore，不和首页「也可以逛逛插件商店」那句的 pf8_more 撞。
export function createMoreMenu(React) {
  const h = React.createElement;
  return function MoreMenu({ controller, busy = false, onTelemetry, onImport }) {
    const node = React.useRef(null);
    // 选完一项就收起，焦点回到「更多」，Esc 同样收起。
    const close = () => {
      const menu = node?.current;
      if (!menu) return;
      menu.open = false;
      menu.querySelector?.('summary')?.focus?.();
    };
    const pick = action => () => { action?.(); close(); };
    return h('details', {
      className: 'pf8_topmore', ref: node,
      onKeyDown: event => { if (event.key === 'Escape') { event.stopPropagation(); close(); } },
    },
    h('summary', { className: 'pf8_lk' }, '更多'),
    h('div', { className: 'pf8_topmore_menu' },
      h('button', { type: 'button', className: 'pf8_topmore_item', onClick: pick(() => controller?.bootstrap?.()), disabled: busy }, '重新读取配置'),
      h('button', { type: 'button', className: 'pf8_topmore_item', onClick: pick(onTelemetry) }, '回传设置'),
      h('button', { type: 'button', className: 'pf8_topmore_item', onClick: pick(onImport), disabled: busy }, '导入本机备份')));
  };
}

/** Light-dismiss fallback only when <dialog closedby="any"> is unsupported natively. */
export function attachDialogLightDismiss(dialog, onDismiss) {
  if (!dialog || (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype)) {
    return () => {};
  }
  const outside = event => {
    const r = dialog.getBoundingClientRect?.();
    if (!r) return false;
    return event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom;
  };
  let pressedOutside = false;
  const onDown = event => { pressedOutside = outside(event); };
  const onUp = event => {
    if (pressedOutside && outside(event)) {
      pressedOutside = false;
      if (typeof dialog.close === 'function' && dialog.open) dialog.close();
      onDismiss?.();
    }
  };
  dialog.addEventListener?.('pointerdown', onDown);
  dialog.addEventListener?.('pointerup', onUp);
  return () => {
    dialog.removeEventListener?.('pointerdown', onDown);
    dialog.removeEventListener?.('pointerup', onUp);
  };
}

/** 原生 <dialog closedby="any"> 确认框：复用宿主顶部栈与 Esc/点外关闭，不自造遮罩或 focus trap。 */
export function createConfirmDialog(React) {
  const h = React.createElement;
  return function ConfirmDialog({ modal, workspaceId = '', workspaces = [], onSelectWorkspace, onDismiss, checkTarget, available }) {
    const dialogRef = React.useRef(null);
    const cancelBtnRef = React.useRef(null);
    const closedByAction = React.useRef('');

    React.useEffect(() => {
      const dialog = dialogRef.current;
      if (!modal || !dialog) return undefined;
      closedByAction.current = '';
      dialog.setAttribute?.('closedby', 'any');
      cancelBtnRef.current?.setAttribute?.('autofocus', '');
      if (!dialog.open && typeof dialog.showModal === 'function') dialog.showModal();
      cancelBtnRef.current?.focus?.({ preventScroll: true });
      const detach = attachDialogLightDismiss(dialog, () => {
        if (closedByAction.current === 'confirm') return;
        onDismiss?.();
      });
      return () => {
        detach?.();
        if (dialog.open && typeof dialog.close === 'function') dialog.close();
      };
    }, [modal]);

    if (!modal) return null;
    const facts = Array.isArray(modal.facts) ? modal.facts.filter(item => item && item.label && item.value) : [];
    const hasWorkspaces = Array.isArray(workspaces) && workspaces.length > 0;
    const needWorkspace = Boolean(modal.requireWorkspace) && (!hasWorkspaces || !workspaceId);

    const finishCancel = () => {
      closedByAction.current = 'cancel';
      const dialog = dialogRef.current;
      if (dialog) dialog.returnValue = '';
      if (dialog?.open && typeof dialog.close === 'function') dialog.close('cancel');
      onDismiss?.();
    };

    const finishConfirm = () => {
      if (needWorkspace) return;
      if (modal.requireWorkspace && checkTarget && !checkTarget(workspaceId)) {
        onSelectWorkspace?.('');
        return;
      }
      closedByAction.current = 'confirm';
      const dialog = dialogRef.current;
      if (dialog) dialog.returnValue = '';
      if (dialog?.open && typeof dialog.close === 'function') dialog.close('confirm');
      onDismiss?.();
      if (modal.requireWorkspace) modal.onConfirm?.(workspaceId);
      else modal.onConfirm?.();
    };

    return h('dialog', {
      ref: dialogRef,
      className: 'pf_modal pf_v8',
      closedby: 'any',
      'aria-labelledby': 'pf_modal_title',
      onClose: event => {
        const dialog = event?.currentTarget || dialogRef.current;
        const rv = dialog?.returnValue || '';
        if (dialog) dialog.returnValue = '';
        if (closedByAction.current === 'confirm' || rv === 'confirm') return;
        onDismiss?.();
      },
    },
    h('div', { className: 'pf_modal_head' },
      h('h2', { id: 'pf_modal_title' }, modal.title || '确认继续'),
      h('button', { type: 'button', className: 'pf_modal_x', 'aria-label': '关闭对话框', onClick: finishCancel }, '×')),
    modal.body ? h('p', { className: 'pf_modal_body' }, modal.body) : null,
    facts.length ? h('dl', { className: 'pf_modal_facts' },
      ...facts.map(item => h('div', { key: item.label },
        h('dt', null, item.label),
        h('dd', null,
          h('span', { className: 'pf_modal_fact_val' }, item.value),
          item.detail ? h('details', { className: 'pf_modal_fact_more' },
            h('summary', null, item.detailLabel || '查看来源与校验明细'),
            h('div', { className: 'pf_modal_fact_code' }, item.detail)) : null)))) : null,
    modal.showWorkspacePicker && hasWorkspaces ? h('label', { className: 'pf_modal_ws' },
      '在哪个工作区执行',
      h('select', {
        'aria-label': '确认弹窗中的工作区选择',
        value: workspaceId || '',
        onChange: event => onSelectWorkspace?.(event.target.value),
      },
      h('option', { value: '' }, '选择目标工作区'),
      ...workspaces.map(item => {
        const disabled = available && !available(item.workspaceId);
        return h('option', { key: item.workspaceId, value: item.workspaceId, disabled },
          disabled ? item.title + '（无法确定唯一目录）' : item.title);
      })))
      : modal.showWorkspacePicker && modal.requireWorkspace && !hasWorkspaces
        ? h('p', { className: 'pf_modal_ws pf8_fine', role: 'status' }, '当前 DSH 尚未打开任何工作区，请先在左侧添加或打开工作区后再执行。')
        : null,
    h('div', { className: 'pf_modal_acts' },
      h('button', { ref: cancelBtnRef, type: 'button', className: 'pf8_btn', autoFocus: true, onClick: finishCancel }, modal.cancelLabel || '先不执行'),
      h('button', { type: 'button', className: 'pf8_btn pf8_ink', disabled: needWorkspace, onClick: finishConfirm }, modal.confirmLabel || '确认继续')));
  };
}

/** 原生 <dialog closedby="any"> 省 Token 账本与计算逻辑弹窗。 */
export function createTokenLedgerDialog(React) {
  const h = React.createElement;
  return function TokenLedgerDialog({ open = false, tokenSavings = null, onDismiss }) {
    const dialogRef = React.useRef(null);
    const closedByButton = React.useRef(false);
    const active = Boolean(open && tokenSavings && tokenSavings.totalTokens > 0);

    React.useEffect(() => {
      const dialog = dialogRef.current;
      if (!active || !dialog) return undefined;
      closedByButton.current = false;
      dialog.setAttribute?.('closedby', 'any');
      if (!dialog.open && typeof dialog.showModal === 'function') dialog.showModal();
      const detach = attachDialogLightDismiss(dialog, () => {
        if (closedByButton.current) return;
        onDismiss?.();
      });
      return () => {
        detach?.();
        if (dialog.open && typeof dialog.close === 'function') dialog.close();
      };
    }, [active, tokenSavings]);

    if (!active) return null;
    const rows = Array.isArray(tokenSavings.items) ? tokenSavings.items : [];
    const finishClose = () => {
      closedByButton.current = true;
      const dialog = dialogRef.current;
      if (dialog?.open && typeof dialog.close === 'function') dialog.close('close');
      onDismiss?.();
    };

    return h('dialog', {
      ref: dialogRef,
      className: 'pf_modal pf_modal_ledger pf_v8',
      closedby: 'any',
      'aria-labelledby': 'pf_ledger_title',
      onClose: () => {
        if (closedByButton.current) { closedByButton.current = false; return; }
        onDismiss?.();
      },
    },
    h('div', { className: 'pf_modal_head' },
      h('h2', { id: 'pf_ledger_title' }, `累计省去的开发量估算约 ${formatWanTokens(tokenSavings.totalTokens)} Token`),
      h('button', { type: 'button', className: 'pf_modal_x', 'aria-label': '关闭省 Token 详情', onClick: finishClose }, '×')),
    h('p', { className: 'pf_modal_body' },
      `本机已核实安装或复用 ${tokenSavings.reuseCount || 0} 款、带经验自建 ${tokenSavings.createCount || 0} 次。你反馈已完成的任务共 ${tokenSavings.acceptedTaskCount || 0} 项。插件就绪和任务完成分开记录。`),
    rows.length
      ? h('ul', { className: 'pf8_ledger_rows', 'aria-label': '已累计省 Token 事项清单' },
        ...rows.map((item, index) => h('li', { key: `${item.kind}-${item.name}-${index}`, className: 'pf8_ledger_row' },
          h('div', null,
            h('b', null, item.name),
            h('small', null, `${item.badge}${item.detail ? ` · ${item.detail}` : ''}`)),
          h('span', { className: `pf8_ledger_amt${item.kind === 'create' ? ' is_create' : ''}` }, `约省 ${formatWanTokens(item.tokens)}`))))
      : null,
    h('dl', { className: 'pf_modal_facts' },
      h('div', null, h('dt', null, '复用插件'), h('dd', null, '普通插件 90 万、工作台 180 万。组合每多一块加 60 万，最多 300 万。同插件只计一次。')),
      h('div', null, h('dt', null, '带经验自建'), h('dd', null, '核实自建进展后计 45 万。混合方案复用部分从 65 万或 115 万起，每多一块加 30 万，最多 185 万。')),
      h('div', null, h('dt', null, '口径说明'), h('dd', null, '按避免重复开发的工作量估算。这里没有测量实际用量或账单差额。'))),
    h('div', { className: 'pf_modal_acts' },
      h('button', { type: 'button', className: 'pf8_btn pf8_ink', autoFocus: true, onClick: finishClose }, '知道了')));
  };
}
