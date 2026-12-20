// 纯立体 1×2 两扣等轴乐高积木图形：严守绿/蓝/橙三色守恒（品牌标与已装好共用翠绿，现成用钴蓝，共创补齐用暖琥珀虚线）。
// 零黑色积木、零 SVG/HTML 字符串拼接，全部通过 React.createElement 生成。

export const BRICK_PATH = 'M3 7H3.4V5.3a1.1 1.1 0 0 1 1.1-1.1h3a1.1 1.1 0 0 1 1.1 1.1V7h2.8V5.3a1.1 1.1 0 0 1 1.1-1.1h3a1.1 1.1 0 0 1 1.1 1.1V7H17a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3Z';

/** 每种状态的中文说明。颜色之外必须有文字，屏幕阅读器读这里。 */
export const LEGO_LABELS = Object.freeze({
  have: '现成的，使用前核对',
  build: '还没有，要一起做',
  done: '已经做成了',
  seen: '装着的，或看过没选的',
  ghost: '不用装，或还没轮到',
  slot: '空着的位置，或没读到',
  mark: '发现好插件',
});

const STEP = 21.6;
const KINDS = new Set(Object.keys(LEGO_LABELS));

export function normaliseKinds(input) {
  const list = Array.isArray(input) ? input : [input];
  const kinds = list.filter(kind => KINDS.has(kind));
  return kinds.length ? kinds : ['have'];
}

export function legoGeometry(count = 1) {
  const width = (count - 1) * STEP + 20;
  return { step: STEP, width, viewBox: `-3 0.6 ${width + 6} 22.6` };
}

const GREEN_PALETTE = Object.freeze({
  s: 'var(--ok)',
  top: 'color-mix(in srgb, var(--ok) 24%, var(--card))',
  left: 'color-mix(in srgb, var(--ok) 40%, var(--card))',
  right: 'color-mix(in srgb, var(--ok) 28%, var(--card))',
});

const ISO_PALETTE = Object.freeze({
  ok: GREEN_PALETTE,
  done: GREEN_PALETTE,
  mark: GREEN_PALETTE,
  have: {
    s: 'var(--have)',
    top: 'color-mix(in srgb, var(--have) 22%, var(--card))',
    left: 'color-mix(in srgb, var(--have) 38%, var(--card))',
    right: 'color-mix(in srgb, var(--have) 26%, var(--card))',
  },
  build: {
    s: 'color-mix(in srgb, var(--build) 86%, var(--ink))',
    top: 'color-mix(in srgb, var(--build) 20%, var(--card))',
    left: 'color-mix(in srgb, var(--build) 34%, var(--card))',
    right: 'color-mix(in srgb, var(--build) 24%, var(--card))',
    dashed: true,
  },
  slot: {
    s: 'var(--line2)',
    top: 'var(--subtle)',
    left: 'var(--line)',
    right: 'var(--line)',
    dashed: true,
  },
  ghost: {
    s: 'var(--line2)',
    top: 'var(--subtle)',
    left: 'var(--line)',
    right: 'var(--line)',
    dashed: true,
  },
  seen: {
    s: 'var(--ink3)',
    top: 'var(--subtle)',
    left: 'var(--line)',
    right: 'var(--line2)',
  },
});

const f = n => Number(n.toFixed(2));

export function getRectBrickMetrics(a, lhOverride = null) {
  const ux = a * 1.24;
  const uy = a * 0.68;
  const vx = a * 0.66;
  const vy = a * 0.37;
  const lh = lhOverride != null ? lhOverride : Math.round(a * 0.45 * 10) / 10;
  return {
    ux,
    uy,
    vx,
    vy,
    lh,
    studs: [[0.27, 0.5], [0.73, 0.5]],
    rx: a * 0.145,
    ry: a * 0.145 * 0.56,
    sh: Math.max(1.4, a * 0.095),
  };
}

function renderIsoBrickLayer(h, { key, cx, y, a, kind, flatBase = false, animRole = '', snapDy = 0 }) {
  const p = ISO_PALETTE[kind] || ISO_PALETTE.have;
  const m = getRectBrickMetrics(a, flatBase ? Math.round(a * 0.45 * 0.45 * 10) / 10 : null);
  const { ux, uy, vx, vy, lh, studs, rx, ry, sh } = m;
  const x0 = cx - (ux - vx) / 2;
  const p00 = [x0, y];
  const p10 = [x0 + ux, y + uy];
  const p11 = [x0 + ux - vx, y + uy + vy];
  const p01 = [x0 - vx, y + vy];

  const sw = a < 18 ? 1.15 : 1.25;
  const studSw = Number((sw * 0.72).toFixed(2));
  const prismDash = p.dashed ? '3.4 2.3' : undefined;
  const studOpacity = p.dashed ? 0.9 : 1;

  const groupProps = {
    key,
    'data-kind': kind,
    opacity: p.dashed ? 0.94 : 1,
    ...(flatBase ? { 'data-flat-base': '1' } : { 'data-brick-layer': '1' }),
    ...(animRole === 'top' ? { className: 'iso-loop-top', style: { '--snap-dy': `${snapDy}px` } } : {}),
    ...(animRole === 'mid' ? { className: 'iso-loop-mid', style: { '--snap-mid-dy': `${snapDy}px` } } : {}),
  };

  const children = [
    h('path', {
      key: 'left',
      d: `M${f(p01[0])} ${f(p01[1])}L${f(p11[0])} ${f(p11[1])}V${f(p11[1] + lh)}L${f(p01[0])} ${f(p01[1] + lh)}Z`,
      fill: p.left,
      stroke: p.s,
      strokeWidth: sw,
      strokeLinejoin: 'round',
      ...(prismDash ? { strokeDasharray: prismDash } : {}),
    }),
    h('path', {
      key: 'right',
      d: `M${f(p10[0])} ${f(p10[1])}L${f(p11[0])} ${f(p11[1])}V${f(p11[1] + lh)}L${f(p10[0])} ${f(p10[1] + lh)}Z`,
      fill: p.right,
      stroke: p.s,
      strokeWidth: sw,
      strokeLinejoin: 'round',
      ...(prismDash ? { strokeDasharray: prismDash } : {}),
    }),
    h('path', {
      key: 'top',
      d: `M${f(p00[0])} ${f(p00[1])}L${f(p10[0])} ${f(p10[1])}L${f(p11[0])} ${f(p11[1])}L${f(p01[0])} ${f(p01[1])}Z`,
      fill: p.top,
      stroke: p.s,
      strokeWidth: sw,
      strokeLinejoin: 'round',
      ...(prismDash ? { strokeDasharray: prismDash } : {}),
    }),
  ];

  if (!flatBase) {
    studs.forEach(([u, v], idx) => {
      const sx = x0 + u * ux - v * vx;
      const sy = y + u * uy + v * vy;
      children.push(
        h('path', {
          key: `stud-body-${idx}`,
          opacity: studOpacity,
          d: `M${f(sx - rx)} ${f(sy - sh)}V${f(sy)}A${f(rx)} ${f(ry)} 0 0 0 ${f(sx + rx)} ${f(sy)}V${f(sy - sh)}`,
          fill: p.left,
          stroke: p.s,
          strokeWidth: studSw,
          strokeLinejoin: 'round',
        }),
        h('ellipse', {
          key: `stud-cap-${idx}`,
          className: 'iso-stud-cap',
          opacity: studOpacity,
          cx: f(sx),
          cy: f(sy - sh),
          rx: f(rx),
          ry: f(ry),
          fill: p.top,
          stroke: p.s,
          strokeWidth: studSw,
        }),
      );
    });
  }

  return h('g', groupProps, ...children);
}

function buildLayersFromKinds(list, { compact = true, loop = false } = {}) {
  const dy = compact ? 13 : 17;
  if (list.length === 1) {
    const k = list[0];
    if (loop) {
      return [
        { kind: 'slot', yOffset: 0, flatBase: true },
        { kind: k, yOffset: compact ? 8 : 10, hoverGap: 11, animRole: 'top', snapDy: 11 },
      ];
    }
    return [{ kind: k, yOffset: 0 }];
  }
  const capped = list.slice(0, 3);
  return capped.map((kind, idx) => {
    const isTop = idx === capped.length - 1;
    const isMid = capped.length >= 3 && idx === 1;
    const shouldHover = isTop && (kind === 'build' || loop);
    return {
      kind,
      yOffset: idx * dy,
      hoverGap: shouldHover ? (compact ? 9 : 14) : 0,
      animRole: loop ? (isTop ? 'top' : isMid ? 'mid' : '') : '',
      snapDy: loop ? (isTop ? (capped.length === 2 ? 12 : 14) : isMid ? 4 : 0) : 0,
    };
  });
}

function renderIsoStackSvg(h, { layers, a, totalCount = 0, compact = false, loop = false, className = '', role, ariaLabel }) {
  const m = getRectBrickMetrics(a);
  const halfW = (m.ux + m.vx) / 2;
  const diamondH = m.uy + m.vy;
  const totalSpan = Math.max(0, ...layers.map(l => (l.yOffset || 0) + (l.hoverGap || 0)));
  const padTop = compact ? 7 : 14;
  const cx = Math.ceil(halfW + (compact ? 6 : 14));
  const baseBottomY = padTop + totalSpan + diamondH + m.lh;
  const W = cx * 2;
  const showCountPill = totalCount >= 4 && !compact;
  const H = Math.ceil(baseBottomY + (showCountPill ? 22 : compact ? 6 : 10));

  const children = [
    h('ellipse', {
      key: 'shadow',
      className: loop ? 'iso-loop-shadow' : undefined,
      cx,
      cy: f(baseBottomY + 2),
      rx: f(halfW * 0.84),
      ry: f(diamondH * 0.26),
      fill: 'var(--ink)',
      fillOpacity: 0.06,
    }),
    ...layers.map((layer, idx) => {
      const lh = layer.flatBase ? Math.round(m.lh * 0.45 * 10) / 10 : m.lh;
      const y = baseBottomY - ((layer.yOffset || 0) + (layer.hoverGap || 0)) - diamondH - lh;
      return renderIsoBrickLayer(h, {
        key: `layer-${idx}`,
        cx,
        y,
        a,
        kind: layer.kind,
        flatBase: Boolean(layer.flatBase),
        animRole: layer.animRole || '',
        snapDy: layer.snapDy || 0,
      });
    }),
  ];

  if (showCountPill) {
    children.push(
      h('rect', {
        key: 'count-bg',
        x: cx - 24,
        y: H - 18,
        width: 48,
        height: 16,
        rx: 8,
        fill: 'var(--card)',
        stroke: 'var(--line2)',
        strokeWidth: 1,
      }),
      h('text', {
        key: 'count-txt',
        x: cx,
        y: H - 7,
        textAnchor: 'middle',
        fontSize: 10.5,
        fontWeight: 600,
        fill: 'var(--ink2)',
      }, `共 ${totalCount} 块`),
    );
  }

  return h('svg', {
    className: `pf8_pc pf8_iso_svg ${className}`.trim(),
    viewBox: `0 0 ${W} ${H}`,
    ...(layers.length > 1 || !compact ? { width: W, height: H } : {}),
    ...(role ? { role } : {}),
    ...(ariaLabel ? { 'aria-label': ariaLabel } : { 'aria-hidden': 'true' }),
  }, ...children);
}

export function createLego(React) {
  const h = React.createElement;
  return function Lego({ kinds = ['have'], className = '', label }) {
    const list = normaliseKinds(kinds);
    const text = label !== undefined ? label : [...new Set(list.map(kind => LEGO_LABELS[kind]))].join('，');
    const ariaProps = text ? { role: 'img', ariaLabel: text } : { role: 'img', ariaLabel: undefined };
    if (list.length === 1) {
      const a = 14.2;
      const m = getRectBrickMetrics(a);
      const halfW = (m.ux + m.vx) / 2;
      const cx = Math.ceil(halfW + 6);
      const padTop = Math.ceil(m.sh + 5.5);
      const baseBottom = padTop + m.uy + m.vy + m.lh;
      const W = cx * 2;
      const H = Math.ceil(baseBottom + 4.5);
      return h('svg', {
        className: `pf8_pc pf8_iso_svg ${className}`.trim(),
        viewBox: `0 0 ${W} ${H}`,
        role: 'img',
        'aria-label': text || LEGO_LABELS[list[0]] || '积木',
      },
      h('ellipse', {
        key: 'shadow',
        cx,
        cy: f(baseBottom + 1.8),
        rx: f(halfW * 0.82),
        ry: f((m.uy + m.vy) * 0.25),
        fill: 'var(--ink)',
        fillOpacity: 0.06,
      }),
      renderIsoBrickLayer(h, { key: 'single', cx, y: padTop, a, kind: list[0] }));
    }

    const layers = buildLayersFromKinds(list, { compact: true, loop: false });
    return renderIsoStackSvg(h, {
      layers,
      a: 16.5,
      totalCount: list.length,
      compact: true,
      loop: false,
      className: `pf8_iso_stack ${className}`.trim(),
      role: 'img',
      ariaLabel: ariaProps.ariaLabel || LEGO_LABELS[list[0]] || '拼装积木',
    });
  };
}

export function createIsoStack(React) {
  const h = React.createElement;
  return function IsoStack({ blocks = [], planKind = '', compact = false, loop = true, className = '' }) {
    if (planKind === 'native') {
      const w = compact ? 56 : 112;
      const ht = compact ? 48 : 88;
      return h('svg', {
        className: `pf8_iso_native ${className}`.trim(),
        width: w,
        height: ht,
        viewBox: '0 0 112 88',
        fill: 'none',
        'aria-hidden': 'true',
      },
      h('circle', { cx: 56, cy: 40, r: 24, stroke: 'var(--line2)', strokeWidth: 2, fill: 'var(--card)' }),
      h('circle', { cx: 56, cy: 40, r: 11, stroke: 'var(--ink2)', strokeWidth: 2, fill: 'var(--subtle)' }),
      h('text', { x: 56, y: 79, textAnchor: 'middle', fontSize: 11, fill: 'var(--ink3)' }, '宿主自带 · 免装插件'));
    }

    const mappedKinds = (Array.isArray(blocks) ? blocks : [])
      .filter(b => b && b.kind !== 'native')
      .map(b => (b.kind === 'have' && b.installed ? 'done' : KINDS.has(b.kind) ? b.kind : 'have'));
    const fallbackKinds = planKind === 'gap'
      ? ['build']
      : planKind === 'combo'
        ? ['have', 'have']
        : planKind === 'hybrid'
          ? ['done', 'have', 'build']
          : ['have'];
    const list = mappedKinds.length ? mappedKinds : fallbackKinds;
    const layers = buildLayersFromKinds(list, { compact, loop });

    return renderIsoStackSvg(h, {
      layers,
      a: compact ? 17 : 32,
      totalCount: list.length,
      compact,
      loop,
      className: `pf8_iso_stack ${className}`.trim(),
    });
  };
}
