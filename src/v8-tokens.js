// v8 颜色与字体变量。全部指向宿主变量，回退值只在宿主没有该变量时生效（SPEC 第 2 节）。
// 界面里不再写任何色值，只引用这里的变量。

export const v8TokensCss = `
:where(.pf_root, .pf_v8) {
  color-scheme: light dark;
  --ink: var(--dsw-alias-label-primary, #191b1f);
  --ink2: var(--dsw-alias-label-secondary, #4b5058);
  --ink3: var(--dsw-alias-label-tertiary, #868c95);
  --ink4: var(--dsw-alias-label-caption, #b9bdc3);
  --bg: var(--dsw-alias-bg-base, #f8f8f6);
  --subtle: var(--dsw-alias-bg-layer-1, #f3f3f0);
  --card: var(--dsw-alias-bg-layer-2, #ffffff);
  --line: var(--dsw-alias-border-l2, #e7e7e2);
  --line2: var(--dsw-alias-border-l4, #d0d0c9);
  --hover: var(--dsw-alias-interactive-bg-hover, rgba(25, 27, 31, .05));
  --primary: var(--dsw-alias-button-primary-fill, #191b1f);
  --on-primary: var(--dsw-alias-label-primary-inverted, #ffffff);
  --have: var(--dsw-alias-link, #4d6bfe);
  --build: var(--dsw-alias-state-warn-primary, #dd8500);
  --ok: var(--dsw-alias-state-success-primary, #2fa36b);
  --err: var(--dsw-alias-state-error-primary, #c43c3c);
  --f-shadow: 0 2px 10px rgba(25, 27, 31, .06);
  --f-modal-shadow: 0 24px 60px rgba(25, 27, 31, .16);
  --serif: "Songti SC", "STSong", "Noto Serif SC", "Source Han Serif SC", Georgia, serif;
  --sans: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", sans-serif);
  --mono: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  --ease: cubic-bezier(.2, .8, .2, 1);
  --pfv-hero-mark-start: #7c93ff;
  --pfv-hero-mark-end: #3b56e0;
  --pfv-hero-top: #22378a;
  --pfv-hero-mid: #16255a;
  --pfv-hero-deep: #0e1838;
  --pfv-hero-ink: #eef1ff;
  --pfv-hero-text: #c7d0f6;
  --pfv-hero-muted: #9eacde;
  --pfv-hero-link: #9fb0ff;
}
`;

// 深色回退：宿主没给变量时（离线渲染、测试环境、系统深色）用这一套。
export const v8DarkFallbackCss = `
:where(.pf_root, .pf_v8)[data-theme="dark"], .dark :where(.pf_root, .pf_v8) {
  --ink: var(--dsw-alias-label-primary, #eceded);
  --ink2: var(--dsw-alias-label-secondary, #b5b9bf);
  --ink3: var(--dsw-alias-label-tertiary, #7e848d);
  --ink4: var(--dsw-alias-label-caption, #4f545b);
  --bg: var(--dsw-alias-bg-base, #141517);
  --subtle: var(--dsw-alias-bg-layer-1, #1a1b1e);
  --card: var(--dsw-alias-bg-layer-2, #1d1f22);
  --line: var(--dsw-alias-border-l2, #2a2c30);
  --line2: var(--dsw-alias-border-l4, #3b3e43);
  --hover: var(--dsw-alias-interactive-bg-hover, rgba(236, 237, 237, .07));
  --primary: var(--dsw-alias-button-primary-fill, #eceded);
  --on-primary: var(--dsw-alias-label-primary-inverted, #141517);
  --have: var(--dsw-alias-link, #8198ff);
  --build: var(--dsw-alias-state-warn-primary, #f0a530);
  --ok: var(--dsw-alias-state-success-primary, #4cc38a);
  --err: var(--dsw-alias-state-error-primary, #f27878);
  --f-shadow: 0 2px 10px rgba(0, 0, 0, .28);
  --f-modal-shadow: 0 24px 60px rgba(0, 0, 0, .55);
}
@media (prefers-color-scheme: dark) {
  :where(.pf_root, .pf_v8):not([data-theme="light"]) {
    --ink: var(--dsw-alias-label-primary, #eceded);
    --ink2: var(--dsw-alias-label-secondary, #b5b9bf);
    --ink3: var(--dsw-alias-label-tertiary, #7e848d);
    --ink4: var(--dsw-alias-label-caption, #4f545b);
    --bg: var(--dsw-alias-bg-base, #141517);
    --subtle: var(--dsw-alias-bg-layer-1, #1a1b1e);
    --card: var(--dsw-alias-bg-layer-2, #1d1f22);
    --line: var(--dsw-alias-border-l2, #2a2c30);
    --line2: var(--dsw-alias-border-l4, #3b3e43);
    --hover: var(--dsw-alias-interactive-bg-hover, rgba(236, 237, 237, .07));
    --primary: var(--dsw-alias-button-primary-fill, #eceded);
    --on-primary: var(--dsw-alias-label-primary-inverted, #141517);
    --have: var(--dsw-alias-link, #8198ff);
    --build: var(--dsw-alias-state-warn-primary, #f0a530);
    --ok: var(--dsw-alias-state-success-primary, #4cc38a);
    --err: var(--dsw-alias-state-error-primary, #f27878);
    --f-shadow: 0 2px 10px rgba(0, 0, 0, .28);
    --f-modal-shadow: 0 24px 60px rgba(0, 0, 0, .55);
  }
}
`;

// 只在离线渲染时用：真宿主在深色下会给同名变量，这里把 SPEC 第 2 节的深色回退
// 直接挂到宿主变量名上，让不依赖宿主的渲染页也能出深色截图。不进打包的样式。
export const v8HostDarkCss = `
.dark {
  --dsw-alias-label-primary: #eceded;
  --dsw-alias-label-secondary: #b5b9bf;
  --dsw-alias-label-tertiary: #7e848d;
  --dsw-alias-label-caption: #4f545b;
  --dsw-alias-bg-base: #141517;
  --dsw-alias-bg-layer-1: #1a1b1e;
  --dsw-alias-bg-layer-2: #1d1f22;
  --dsw-alias-border-l2: #2a2c30;
  --dsw-alias-border-l3: #33363b;
  --dsw-alias-border-l4: #3b3e43;
  --dsw-alias-interactive-bg-hover: rgba(236, 237, 237, .07);
  --dsw-alias-button-primary-fill: #eceded;
  --dsw-alias-label-primary-inverted: #141517;
  --dsw-alias-link: #8198ff;
  --dsw-alias-state-warn-primary: #f0a530;
  --dsw-alias-state-success-primary: #4cc38a;
  --dsw-alias-state-business-primary: #8198ff;
}
`;
