// v8 样式层。类名统一前缀 pf8_，颜色只引用 v8-tokens 里的变量。
// 数值取自 finder-v8.html 的 CSS（SPEC 第 1 节要求直接照抄）。

export const v8Css = `
/* —— 底座 —— */
.pf_v8 { font: 15px/1.6 var(--sans); color: var(--ink); background: transparent; -webkit-font-smoothing: antialiased; }
:where(.pf_v8 :is(div, section, article, header, footer, main, nav, aside, form, fieldset, details, summary, dialog, ul, ol, li, dl, dt, dd, h1, h2, h3, h4, p, span, b, strong, i, em, a, code, pre, button, input, textarea, select, label, svg)) { box-sizing: border-box; }
.pf_v8 h1, .pf_v8 h2, .pf_v8 h3, .pf_v8 p, .pf_v8 ul, .pf_v8 ol { margin: 0; padding: 0; }
.pf_v8 ul, .pf_v8 ol { list-style: none; }
.pf_v8 button { font: inherit; color: inherit; cursor: pointer; background: none; border: 0; padding: 0; }
.pf_v8 :focus-visible { outline: 2px solid var(--have); outline-offset: 2px; border-radius: 6px; }
.pf_v8 .pf8_wrap { max-width: 1080px; margin: 0 auto; padding: 40px 40px 96px; }
@container finder (max-width: 700px) { .pf_v8 .pf8_wrap { padding: 24px 16px 72px; } }

/* —— 积木 —— */
.pf_v8 .pf8_pc { --h: 1em; height: var(--h); width: auto; flex: none; vertical-align: -.19em; margin: 0 .02em 0 -.1em; overflow: visible; }
.pf_v8 .pf8_iso_svg { display: inline-block; flex: none; vertical-align: -.22em; overflow: visible; }
.pf_v8 .pf8_pc path { stroke-linejoin: round; }

/* —— 顶行 —— */
.pf_v8 .pf8_top { display: flex; align-items: center; gap: 10px; margin-bottom: 44px; font-size: 14px; flex-wrap: wrap; }
.pf_v8 .pf8_top .pf8_pc { --h: 21px; margin: 0; }
.pf_v8 .pf8_top strong { font-weight: 600; }
.pf_v8 .pf8_top nav { margin-left: auto; display: flex; align-items: baseline; gap: 20px; }
/* 「更多」收在 v8 顶栏最右边：三个原动作都在这里，外观仍是文字链接。
   类名避开首页「也可以逛逛插件商店」那句的 .pf8_more。 */
.pf_v8 .pf8_topmore { position: relative; display: inline-flex; align-self: baseline; }
.pf_v8 .pf8_topmore > summary { list-style: none; cursor: pointer; min-height: 0; height: auto; padding: 0; line-height: 1.5; }
.pf_v8 .pf8_topmore > summary::-webkit-details-marker { display: none; }
.pf_v8 .pf8_topmore_menu { position: absolute; right: 0; top: calc(100% + 10px); z-index: 30; display: grid; gap: 2px; min-width: 176px; padding: 6px; border: 1px solid var(--line2); border-radius: 14px; background: var(--card); box-shadow: 0 12px 30px color-mix(in srgb, var(--ink) 14%, transparent); }
.pf_v8 .pf8_topmore_item { text-align: left; padding: 8px 10px; border-radius: 9px; color: var(--ink2); font-size: 13px; white-space: nowrap; }
.pf_v8 .pf8_topmore_item:hover:not(:disabled) { background: var(--hover); color: var(--ink); }
.pf_v8 .pf8_topmore_item:disabled { opacity: .4; cursor: default; }
.pf_v8 .pf8_lk { color: var(--ink3); font-size: 13px; border-bottom: 1px solid var(--line2); line-height: 1.5; }
.pf_v8 .pf8_lk:hover { color: var(--ink); }
@container finder (max-width: 700px) { .pf_v8 .pf8_top { margin-bottom: 32px; } }

/* —— 首页开头 —— */
.pf_v8 .pf8_hero { display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: 56px; align-items: start; }
/* 右边没有已装清单时整块不显示：首页开头变成单栏（SPEC 5.1）。 */
.pf_v8 .pf8_hero:not(:has(.pf8_mine)) { grid-template-columns: minmax(0, 1fr); gap: 0; }
.pf_v8 .pf8_meta { font-size: 13px; color: var(--ink3); margin-bottom: 10px; }
.pf_v8 .pf8_line { font: 400 clamp(23px, 3.3cqw, 31px)/1.5 var(--serif); letter-spacing: .01em; text-wrap: balance; }
.pf_v8 .pf8_line .pf8_lk { font: 14px/1.5 var(--sans); letter-spacing: 0; vertical-align: .3em; white-space: nowrap; color: var(--ink2); }
.pf_v8 .pf8_ask { display: flex; align-items: center; gap: 8px; margin-top: 22px; border: 1px solid var(--line2); border-radius: 32px; background: var(--card); padding: 8px 8px 8px 24px; max-width: 720px; }
.pf_v8 .pf8_ask:focus-within { border-color: var(--ink3); }
.pf_v8 .pf8_ask input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; color: var(--ink); font: 16px var(--sans); height: 40px; }
.pf_v8 .pf8_ask input::placeholder { color: var(--ink3); }
.pf_v8 .pf8_send { display: flex; align-items: center; justify-content: center; flex: none; width: 40px; height: 40px; border-radius: 50%; background: var(--primary); color: var(--on-primary); }
.pf_v8 .pf8_send[disabled] { opacity: .3; cursor: default; }
.pf_v8 .pf8_send svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.pf_v8 .pf8_key { display: flex; flex-wrap: wrap; gap: 8px 26px; margin-top: 36px; font-size: 12.5px; color: var(--ink3); }
.pf_v8 .pf8_key span { display: inline-flex; align-items: center; white-space: nowrap; }
.pf_v8 .pf8_key .pf8_pc { --h: 19px; margin: 0 7px 0 0; }
.pf_v8 .pf8_tries { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 14px; align-items: center; font-size: 13px; color: var(--ink3); }
.pf_v8 .pf8_pill { display: inline-flex; align-items: center; height: 30px; padding: 0 12px; border-radius: 15px; border: 1px solid var(--line); color: var(--ink2); font-size: 13px; white-space: nowrap; }
.pf_v8 .pf8_pill:hover:not(:disabled) { background: var(--hover); }
.pf_v8 .pf8_eglead { margin-top: 26px; font-size: 13px; color: var(--ink3); }
.pf_v8 .pf8_eglead .pf8_lk { font-size: 13px; }
/* 示例区：例句是可点的胶囊，只示范「可以这样说」，不和结果配对。
   三种办法是纯说明，不进 Tab 顺序。版式照 finder-v8-examples.html 的
   .says / .waylead / .ways / .way。 */
.pf_v8 .pf8_says { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; max-width: 748px; }
.pf_v8 .pf8_says .pf8_pill { height: 32px; border-radius: 16px; padding: 0 14px; border-color: var(--line2); }
.pf_v8 .pf8_waylead { margin-top: 30px; font-size: 13px; color: var(--ink3); }
.pf_v8 .pf8_ways { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; margin-top: 8px; max-width: 748px; }
.pf_v8 .pf8_way { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; }
.pf_v8 .pf8_way .pf8_wayres { font: 400 18px/1.45 var(--serif); color: var(--ink); }
.pf_v8 .pf8_way .pf8_waygot { display: flex; flex-direction: column; gap: 4px; margin-top: 10px; font-size: 12.5px; line-height: 1.5; color: var(--ink2); }
.pf_v8 .pf8_way .pf8_wayrow { display: inline-flex; align-items: center; white-space: nowrap; }
.pf_v8 .pf8_way .pf8_waylego { --h: 21px; margin: 0 7px 0 -2px; }
@container finder (max-width: 700px) {
  .pf_v8 .pf8_says .pf8_pill { height: auto; min-height: 32px; padding: 5px 14px; white-space: normal; text-align: left; }
  .pf_v8 .pf8_waylead, .pf_v8 .pf8_ways { display: none; }
  .pf_v8 .pf8_way { padding: 12px 0; border-top: 1px solid var(--line); }
  .pf_v8 .pf8_way .pf8_wayres { font-size: 16px; }
  .pf_v8 .pf8_way .pf8_waygot { margin-top: 6px; flex-direction: row; flex-wrap: wrap; gap: 4px 16px; }
}
.pf_v8 .pf8_mine { padding-top: 30px; }
.pf_v8 .pf8_mine .pf8_rows { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 8px; }
.pf_v8 .pf8_mine .pf8_pc { width: calc(100% + 12px); height: auto; margin: -6px; display: block; }
.pf_v8 .pf8_mine p { margin-top: 16px; font-size: 13px; line-height: 1.7; color: var(--ink3); }
.pf_v8 .pf8_mine p b { font-weight: 500; color: var(--ink2); }
@container finder (max-width: 900px) {
  .pf_v8 .pf8_hero { grid-template-columns: minmax(0, 1fr); gap: 32px; }
  .pf_v8 .pf8_mine { padding-top: 0; }
  .pf_v8 .pf8_mine .pf8_pc { width: auto; height: 34px; margin: -5px; }
  .pf_v8 .pf8_mine .pf8_rows { grid-template-columns: repeat(7, auto); justify-content: start; gap: 6px; }
}

/* —— 分区 —— */
.pf_v8 .pf8_sec { margin-top: 40px; padding-top: 32px; border-top: 1px solid var(--line); }
.pf_v8 .pf8_sec > header { display: flex; align-items: baseline; gap: 10px; margin-bottom: 8px; flex-wrap: wrap; }
.pf_v8 .pf8_sec h2 { font-size: 14px; font-weight: 600; }
.pf_v8 .pf8_sec header span { font-size: 13px; color: var(--ink3); }
.pf_v8 .pf8_sec header .pf8_lk { margin-left: auto; }
.pf_v8 .pf8_two { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(0, 1fr); gap: 56px; }
/* 精选整块不出现时，剩下的那一栏占满，不留一条空列。 */
.pf_v8 .pf8_two.pf8_single { grid-template-columns: minmax(0, 1fr); }
.pf_v8 .pf8_two .pf8_sec { margin-top: 48px; }
@container finder (max-width: 900px) { .pf_v8 .pf8_two { grid-template-columns: minmax(0, 1fr); gap: 0; } }

/* —— 猜你需要 —— */
.pf_v8 .pf8_guess { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; margin-top: 14px; }
.pf_v8 .pf8_guess li { display: flex; flex-direction: column; background: var(--card); border: 1px solid var(--line); border-radius: 20px; padding: 22px 22px 18px; min-width: 0; }
.pf_v8 .pf8_guess .pf8_g { display: block; height: 40px; }
.pf_v8 .pf8_guess .pf8_g .pf8_pc { --h: 44px; margin: -4px 0 0 -6px; vertical-align: top; }
.pf_v8 .pf8_guess b { display: block; margin-top: 14px; font: 400 19px/1.5 var(--serif); }
.pf_v8 .pf8_guess small { display: block; font-size: 13px; line-height: 1.6; color: var(--ink3); margin-top: 6px; }
/* 宿主里的「猜你需要」：保留 opportunity-view 的条件与动作，只把表现层套成 v8 卡片。 */
.pf_v8 .pf8_oppcard { display: block; width: 100%; max-width: calc((100% - 32px) / 3); min-width: 0; margin-top: 14px; background: var(--card); border: 1px solid var(--line); border-radius: 20px; padding: 22px 22px 18px; }
.pf_v8 .pf8_oppcard > h2, .pf_v8 .pf8_oppcard > .pfv_home_lead { display: none; }
.pf_v8 .pf8_oppcard .pfv_home_card { display: block; padding: 0; border: 0; background: transparent; box-shadow: none; }
.pf_v8 .pf8_oppcard .pfv_home_card h3 { font: 400 19px/1.5 var(--serif); }
.pf_v8 .pf8_oppcard .pfv_prose { margin-top: 4px; font-size: 13.5px; line-height: 1.7; color: var(--ink2); }
.pf_v8 .pf8_oppcard .pfv_scenario_reason { display: block; margin-top: 6px; font-size: 12px; color: var(--ink3); }
.pf_v8 .pf8_oppcard .pfv_composer_bottom { margin-top: 14px; }
.pf_v8 .pf8_oppcard .pfv_button { display: inline-flex; align-items: center; height: 36px; padding: 0 16px; border: 1px solid var(--line2); border-radius: 18px; background: transparent; color: var(--ink); font-size: 13.5px; }
.pf_v8 .pf8_oppcard .pfv_scenario_start { background: var(--primary); border-color: var(--primary); color: var(--on-primary); }
.pf_v8 .pf8_oppcard .pfv_opportunity_evidence { margin-top: 12px; }
.pf_v8 .pf8_oppcard .pfv_opportunity_evidence > summary, .pf_v8 .pf8_oppcard .pfv_opportunity_controls summary { cursor: pointer; color: var(--ink3); font-size: 12.5px; }
.pf_v8 .pf8_oppcard .pfv_opportunity_controls { display: flex; flex-wrap: wrap; gap: 10px 16px; margin-top: 14px; }
.pf_v8 .pf8_oppcard .pfv_warning { margin-top: 10px; color: var(--build); font-size: 12.5px; }
.pf_v8 .pf8_oppcard .pfv_hint { width: 100%; font-size: 12px; color: var(--ink3); }
.pf_v8 .pf8_oppcard .pf8_pc { --h: 24px; margin: 2px 0 8px -2px; }
.pf_v8 .pf8_guess .pf8_do { display: flex; gap: 8px; align-items: center; margin-top: auto; padding-top: 18px; }
.pf_v8 .pf8_sec .pfv_home_scenario:not(.pf8_oppcard) { border-top: 0; padding-top: 0; margin-top: 0; }
.pf_v8 .pf8_idea { display: block; margin-top: 14px; padding: 22px 22px 18px; background: var(--card); border: 1px solid var(--line); border-radius: 20px; max-width: calc((100% - 32px) / 3); }
.pf_v8 .pf8_idea .pf8_pc { --h: 44px; margin: -4px 0 12px -6px; vertical-align: top; }
.pf_v8 .pf8_idea h3 { margin: 0; font: 400 19px/1.5 var(--serif); }
.pf_v8 .pf8_idea_benefit { margin-top: 6px; font-size: 13px; line-height: 1.6; color: var(--ink2); }
.pf_v8 .pf8_idea .pf8_btn { margin-top: 14px; }
.pf_v8 .pf8_solution { margin-top: 14px; padding: 20px 22px; border: 1px solid var(--line); border-radius: 20px; background: var(--card); }
.pf_v8 .pf8_solution_quote { font-size: 13.5px; line-height: 1.7; color: var(--ink2); }
.pf_v8 .pf8_solution_line { display: flex; flex-wrap: wrap; align-items: center; gap: 2px; margin-top: 12px; font: 400 18px/1.5 var(--serif); }
.pf_v8 .pf8_solution_line .pf8_pc { --h: 22px; margin: 0 6px 0 0; }
.pf_v8 .pf8_solution_parts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-top: 14px; }
.pf_v8 .pf8_part { border: 1px solid var(--line); border-radius: 14px; padding: 10px 12px; background: var(--bg); }
.pf_v8 .pf8_part.pf8_new { border-color: color-mix(in srgb, var(--build) 45%, var(--line)); background: color-mix(in srgb, var(--build) 8%, var(--card)); }
.pf_v8 .pf8_part code { display: block; font: 500 12.5px var(--mono); overflow-wrap: anywhere; }
.pf_v8 .pf8_part small { display: block; margin-top: 4px; font-size: 12px; line-height: 1.55; color: var(--ink3); }
@container finder (max-width: 700px) { .pf_v8 .pf8_solution_parts { grid-template-columns: minmax(0, 1fr); } }
@container finder (max-width: 900px) {
  .pf_v8 .pf8_guess { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .pf_v8 .pf8_guess li { padding: 18px 18px 16px; }
  .pf_v8 .pf8_idea { max-width: none; }
}

/* —— 按钮 —— */
.pf_v8 .pf8_btn { display: inline-flex; align-items: center; height: 36px; padding: 0 16px; border-radius: 18px; font-size: 13.5px; white-space: nowrap; border: 1px solid var(--line2); color: var(--ink); }
.pf_v8 .pf8_btn:hover:not(:disabled) { background: var(--hover); }
.pf_v8 .pf8_btn.pf8_ink { background: var(--primary); border-color: var(--primary); color: var(--on-primary); }
.pf_v8 .pf8_btn.pf8_ink:hover { opacity: .88; background: var(--primary); }
.pf_v8 .pf8_btn.pf8_big { height: 42px; border-radius: 21px; padding: 0 20px; font-size: 14.5px; }
.pf_v8 .pf8_btn[disabled] { opacity: .4; cursor: default; }
.pf_v8 .pf8_quiet { font-size: 13px; color: var(--ink3); padding: 0 6px; }
.pf_v8 .pf8_quiet:hover { color: var(--ink); }

/* —— 你交代过的事（无左积木，状态点语义） —— */
.pf_v8 .pf8_past li { border-bottom: 1px solid var(--line); }
.pf_v8 .pf8_past li:last-child { border-bottom: 0; }
.pf_v8 .pf8_past .pf8_row { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; width: 100%; text-align: left; padding: 12px 8px; margin-inline: -8px; border-radius: 12px; }
.pf_v8 .pf8_past b { display: block; font-weight: 500; font-size: 14.5px; color: var(--ink); }
.pf_v8 .pf8_past small { display: block; font-size: 13px; color: var(--ink3); margin-top: 2px; }

/* —— 精选（无重复左积木，干净排版） —— */
.pf_v8 .pf8_feat li { border-bottom: 1px solid var(--line); }
.pf_v8 .pf8_feat li:last-child { border-bottom: 0; }
.pf_v8 .pf8_feat .pf8_row { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; width: 100%; text-align: left; padding: 12px 8px; margin-inline: -8px; border-radius: 12px; }
.pf_v8 .pf8_feat b { display: block; font: 400 16.5px/1.45 var(--serif); color: var(--ink); }
.pf_v8 .pf8_feat small { display: block; font-size: 13px; color: var(--ink3); margin-top: 2px; }
.pf_v8 .pf8_row_main { min-width: 0; flex: 1 1 0; }
.pf_v8 .pf8_row_ver { font-size: 12px; color: var(--ink3); white-space: nowrap; flex: none; font-variant-numeric: tabular-nums; }
.pf_v8 .pf8_feat .pf8_row:hover:not(:disabled) { background: var(--hover); }
.pf_v8 .pf8_dot_tag { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 7px; vertical-align: 1px; }
.pf_v8 .pf8_dot_tag.is-build { border: 1.5px dashed var(--build); background: transparent; width: 8px; height: 8px; }
.pf_v8 .pf8_dot_tag.is-ok { background: var(--ok); }
.pf_v8 .pf8_dot_tag.is-have { background: var(--have); }
.pf_v8 .pf8_dot_tag.is-native { border: 1.5px solid var(--ink3); background: transparent; }
.pf_v8 .pf8_fine { margin-top: 10px; font-size: 12px; line-height: 1.6; color: var(--ink3); }
.pf_v8 .pf8_feat .pf8_row:hover b, .pf_v8 .pf8_cat .pf8_ch:hover b, .pf_v8 .pf8_cat li button:hover code, .pf_v8 .pf8_plist li button:hover code { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 4px; }

/* —— 插件商店（首页里的块） —— */
.pf_v8 .pf8_ask.pf8_sm { margin-top: 14px; max-width: 520px; padding: 4px 4px 4px 20px; }
.pf_v8 .pf8_ask.pf8_sm input { height: 36px; font-size: 14.5px; }
.pf_v8 .pf8_ask.pf8_sm .pf8_send { width: 36px; height: 36px; }
.pf_v8 .pf8_send.pf8_ghostbtn { background: none; color: var(--ink3); }
.pf_v8 .pf8_send.pf8_ghostbtn:hover { color: var(--ink); }
.pf_v8 .pf8_cats { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 36px 48px; margin-top: 30px; }
.pf_v8 .pf8_cat .pf8_ch { display: block; width: 100%; text-align: left; padding-bottom: 10px; border-bottom: 1px solid var(--line2); }
.pf_v8 .pf8_cat .pf8_ch b { font-weight: 600; font-size: 15px; }
.pf_v8 .pf8_cat .pf8_ch i { font-style: normal; color: var(--ink3); margin-left: 8px; font-size: 13px; font-variant-numeric: tabular-nums; }
.pf_v8 .pf8_cat .pf8_ch small { display: block; font-size: 12.5px; color: var(--ink3); margin-top: 1px; }
.pf_v8 .pf8_cat li button { display: block; width: 100%; text-align: left; padding: 10px 0; border-bottom: 1px solid var(--line); }
.pf_v8 .pf8_cat li:last-child button { border-bottom: 0; }
.pf_v8 .pf8_cat code { display: block; font: 500 13px/1.5 var(--mono); color: var(--ink); overflow-wrap: anywhere; }
.pf_v8 .pf8_cat li span { display: block; font-size: 13px; color: var(--ink2); }
.pf_v8 .pf8_foot { margin-top: 56px; font-size: 12px; color: var(--ink3); }
.pf_v8 .pf8_foot.pf8_colophon { padding-top: 14px; border-top: 1px solid var(--line); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; }
.pf_v8 .pf8_colophon_links { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.pf_v8 .pf8_colophon_links a { color: inherit; text-decoration: underline; text-decoration-color: var(--line2); text-underline-offset: 3px; }
.pf_v8 .pf8_colophon_links a:hover { color: var(--ink); }
@container finder (max-width: 900px) { .pf_v8 .pf8_cats { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 28px 32px; } }
@container finder (max-width: 560px) { .pf_v8 .pf8_cats { grid-template-columns: minmax(0, 1fr); } }

/* —— 商店页 —— */
.pf_v8 .pf8_shopw { max-width: 920px; margin: 0 auto; }
.pf_v8 .pf8_store_back { margin-bottom: 12px; }
.pf_v8 .pf8_store { padding-bottom: 8px; }
.pf_v8 .pf8_store_title h1 { font: 400 clamp(26px, 4.6cqw, 37px)/1.5 var(--serif); letter-spacing: .01em; }
.pf_v8 .pf8_store_title p { margin-top: 12px; max-width: 36em; color: var(--ink2); font-size: 15.5px; line-height: 1.75; }
.pf_v8 .pf8_store_search { display: flex; align-items: center; margin-top: 22px; padding: 8px 24px; border: 1px solid var(--line2); border-radius: 32px; background: var(--card); max-width: 720px; }
.pf_v8 .pf8_store_search input { flex: 1; min-width: 0; height: 40px; border: 0; outline: 0; background: transparent; color: var(--ink); font: 16px var(--sans); }
.pf_v8 .pf8_store_search input::placeholder { color: var(--ink3); }
.pf_v8 .pf8_store_filters { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.pf_v8 .pf8_store_filters button { display: inline-flex; align-items: center; gap: 6px; min-height: 30px; padding: 3px 12px; border: 1px solid var(--line); border-radius: 999px; color: var(--ink2); font-size: 12.5px; }
.pf_v8 .pf8_store_filters button small { color: var(--ink3); font-size: 11px; }
.pf_v8 .pf8_store_filters button[aria-pressed="true"] { background: var(--ink); border-color: var(--ink); color: var(--bg); }
.pf_v8 .pf8_store_filters button[aria-pressed="true"] small { color: var(--bg); opacity: .7; }
.pf_v8 .pf8_store_count { margin-top: 20px; color: var(--ink3); font-size: 12.5px; }
.pf_v8 .pf8_store_list { margin-top: 6px; border-top: 1px solid var(--line); }
.pf_v8 .pf8_store_list .pfv_community_entry { display: block; padding: 0; border-bottom: 1px solid var(--line); }
.pf_v8 .pf8_store_list .pfv_community_entry:last-child { border-bottom: 0; }
.pf_v8 .pf8_store_row { display: grid; grid-template-columns: minmax(0, 230px) minmax(0, 1fr) auto; gap: 6px 26px; align-items: baseline; width: 100%; text-align: left; padding: 15px 0; }
.pf_v8 .pf8_store_who { min-width: 0; }
.pf_v8 .pf8_store_who code { display: block; font: 500 13.5px/1.55 var(--mono); overflow-wrap: anywhere; }
.pf_v8 .pf8_store_who small { display: block; margin-top: 1px; font-size: 12px; line-height: 1.55; color: var(--ink3); overflow-wrap: anywhere; }
.pf_v8 .pf8_store_use { min-width: 0; }
.pf_v8 .pf8_store_use b { display: block; font-weight: 400; font-size: 14.5px; line-height: 1.6; overflow-wrap: anywhere; }
.pf_v8 .pf8_store_use small { display: block; margin-top: 1px; font-size: 12.5px; line-height: 1.6; color: var(--ink3); overflow-wrap: anywhere; }
.pf_v8 .pf8_store_v { color: var(--ink3); font-size: 12.5px; line-height: 1.6; font-variant-numeric: tabular-nums; white-space: nowrap; }
.pf_v8 .pf8_store_row:hover .pf8_store_who code { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 4px; }
.pf_v8 .pf8_count { margin-top: 22px; font-size: 13.5px; color: var(--ink2); }
.pf_v8 .pf8_count b { font-weight: 500; color: var(--ink2); font-variant-numeric: tabular-nums; }
@container finder (max-width: 700px) {
  .pf_v8 .pf8_store_row { grid-template-columns: minmax(0, 1fr) auto; }
  .pf_v8 .pf8_store_use { grid-column: 1 / -1; grid-row: 2; }
}
/* v8 首页补的那些小块：只引用 v8-tokens 里的变量。 */
.pf_v8 .pf8_sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.pf_v8 .pf8_ask textarea { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; color: var(--ink); font: 16px/1.5 var(--sans); height: 40px; max-height: 160px; padding: 9px 0; resize: none; overflow-y: auto; }
.pf_v8 .pf8_ask textarea::placeholder { color: var(--ink3); }
.pf_v8 .pf8_sel { margin-top: 12px; font-size: 13px; color: var(--ink3); display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.pf_v8 .pf8_sel code { font: 500 13px var(--mono); color: var(--ink); }.pf_v8 .pf8_tag { font-size: 11.5px; color: var(--ink3); border: 1px solid var(--line2); border-radius: 10px; padding: 0 7px; }
.pf_v8 .pfv_resume { margin-top: 18px; max-width: 720px; background: var(--card); border: 1px solid var(--line); color: var(--ink); }
.pf_v8 .pfv_resume .pfv_hint { color: var(--ink3); }
.pf_v8 .pfv_resume .pfv_button { display: inline-flex; align-items: center; height: 36px; padding: 0 16px; border: 1px solid var(--line2); border-radius: 18px; color: var(--ink); background: transparent; }
.pf_v8 .pf8_guess_wrap { margin-top: 14px; }
.pf_v8 .pf8_empty_example { padding: 16px 0 4px; }
.pf_v8 .pf8_empty_example .pf8_btn { margin-top: 12px; }
.pf_v8 .pf8_disclosure { margin-top: 14px; }
.pf_v8 .pf8_disclosure > summary { display: inline-block; cursor: pointer; list-style: none; }
.pf_v8 .pf8_disclosure > summary.pf8_lk { border-bottom: 0; }
.pf_v8 .pf8_disclosure > summary::-webkit-details-marker { display: none; }
/* 精选设置仍沿用 v3 的类名，但在 v8 里只呈现墨色链接和橙色提示。 */
.pf_v8 .pf_banner { border-left: 1px solid var(--build); background: color-mix(in srgb, var(--build) 6%, var(--card)); color: var(--ink); }
.pf_v8 .pf_btn.pf_text { min-height: 0; padding: 0; border: 0; border-bottom: 1px solid var(--line2); border-radius: 0; color: var(--ink); background: none; font-size: 13px; }
.pf_v8 .pf_btn.pf_text:hover:not(:disabled) { color: var(--ink); border-bottom-color: var(--ink); background: none; }
.pf_v8 .pf8_disclosure_body { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--line); }
.pf_v8 .pf8_brand .pf8_pc { --h: 26px; }

/* —— 插件商店 —— */
.pf_v8 .pf8_store_empty { padding: 30px 0; border-top: 1px solid var(--line); }
.pf_v8 .pf8_store_empty p { font-size: 14px; line-height: 1.75; color: var(--ink2); max-width: 44em; }
.pf_v8 .pf8_store_empty_acts { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; margin-top: 18px; }
.pf_v8 .pf8_store_clear { color: var(--ink); font-size: 13px; border-bottom: 1px solid var(--line2); }
.pf_v8 .pf8_store_pages { display: flex; align-items: center; gap: 14px; margin-top: 22px; color: var(--ink3); font-size: 13px; }
.pf_v8 .pf8_store_page { display: inline-flex; align-items: center; height: 36px; padding: 0 16px; border: 1px solid var(--line2); border-radius: 18px; color: var(--ink); font-size: 13.5px; white-space: nowrap; }
.pf_v8 .pf8_store_page:hover:not(:disabled) { background: var(--hover); }
.pf_v8 .pf8_store_page:disabled { opacity: .4; cursor: default; }
/* —— 外壳剩下的东西（SPEC 5.13）：一个底色、提示条、页底两个折叠入口。 —— */
.pf_root.pf_v2, .pf_root.pf_v2:has(.pfv_home), .pf_root.pf_v2:has(.pf8_hero) { background: var(--dsw-alias-bg-base, #f8f8f6); }
.pf_root.pf_v2 > .pf_inner { max-width: none; padding: 16px 0 0; }
/* 外壳提示条：不依赖 .pf_v8 内部的变量，直接引用宿主 token 并带浅色回退；
   宽度等于各页正文的版心宽度（首页 1080-80、方案 860-80、商店/历史 920-80），
   left 与页内文字对齐；窄屏和版心用同一侧内缩。 */
.pf_root.pf_v2 .pf_banner { width: calc(100% - 80px); max-width: 1000px; margin: 0 auto 16px; padding: 10px 16px; border: 1px solid var(--dsw-alias-border-l2, #e7e7e2); border-left: 2px solid var(--dsw-alias-border-l4, #d0d0c9); border-radius: 0 12px 12px 0; background: color-mix(in srgb, var(--dsw-alias-border-l2, #e7e7e2) 16%, transparent); color: var(--dsw-alias-label-primary, #191b1f); font-size: 13px; line-height: 1.7; }
.pf_root.pf_v2:has(.pf8_narrow) .pf_banner { max-width: 780px; }
.pf_root.pf_v2:has(.pf8_shopw) .pf_banner, .pf_root.pf_v2:has(.pf8_histwrap) .pf_banner { max-width: 840px; }
.pf_root.pf_v2 .pf_banner.pf_error { border-left-color: var(--dsw-alias-state-warn-primary, #dd8500); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary, #dd8500) 9%, transparent); }
.pf_root.pf_v2 .pf_banner .pf_btn { color: var(--dsw-alias-label-primary, #191b1f); border-color: var(--dsw-alias-border-l4, #d0d0c9); }
@container finder (max-width: 700px) { .pf_root.pf_v2 .pf_banner { width: calc(100% - 32px); max-width: none; margin-inline: auto; } }
/* 回传设置：这个 details 自身带 pf_v8，用复合选择器而不是后代选择器。 */
.pf_v8.pf_telemetry { max-width: 1000px; margin: 24px auto 0; padding: 14px 18px; border: 1px solid var(--line); border-radius: 16px; background: var(--card); color: var(--ink); }
.pf_v8.pf_telemetry > summary { cursor: pointer; font-size: 13px; color: var(--ink2); }
.pf_v8.pf_telemetry > p { margin-top: 10px; color: var(--ink2); font-size: 13px; line-height: 1.7; }
.pf_v8.pf_telemetry .pf_telemetry_state { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--line); }
.pf_v8.pf_telemetry .pf_btn { display: inline-flex; align-items: center; min-height: 36px; padding: 0 16px; border: 1px solid var(--line2); border-radius: 18px; color: var(--ink); background: transparent; font-size: 13.5px; }
.pf_v8.pf_telemetry .pf_btn.pf_text { min-height: 0; padding: 0; border: 0; border-bottom: 1px solid var(--line2); border-radius: 0; font-size: 13px; }
.pf_v8.pf_telemetry .pf_small { color: var(--ink3); }
/* 历史页里的编辑草稿：本地时间、胶囊「恢复草稿」、文字链接「移除这份输入」。 */
.pf_v8 .pf8_drafts { margin-top: 40px; }
.pf_v8 .pf8_drafts .pf_featured_draft_list { list-style: none; margin: 16px 0 0; padding: 0; }
.pf_v8 .pf8_drafts .pf_featured_draft { display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; padding: 13px 0; border-top: 0; border-bottom: 1px solid var(--line); }
.pf_v8 .pf8_drafts .pf_featured_draft:last-child { border-bottom: 0; }
.pf_v8 .pf8_drafts .pf_featured_draft_title { font-size: 14.5px; color: var(--ink); overflow-wrap: anywhere; }
.pf_v8 .pf8_drafts .pf_featured_draft_actions { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
.pf_v8 .pf8_drafts .pf8_btn { display: inline-flex; align-items: center; height: 36px; padding: 0 16px; border: 1px solid var(--line2); border-radius: 18px; color: var(--ink); background: transparent; font-size: 13.5px; }
.pf_v8 .pf8_drafts .pf8_lk { padding: 0; border: 0; border-bottom: 1px solid var(--line2); border-radius: 0; color: var(--ink2); background: none; font-size: 13px; }
.pf_root.pf_v2 .pf_footer { max-width: 1080px; margin: 0 auto; padding: 0 40px 56px; border-top: 0; }
.pf_root.pf_v2:has(.pf8_narrow) .pf_footer { max-width: 860px; }
.pf_root.pf_v2:has(.pf8_shopw) .pf_footer, .pf_root.pf_v2:has(.pf8_histwrap) .pf_footer { max-width: 920px; }
.pf_root.pf_v2 .pf_footer .pf_details { border-top: 0; }
.pf_root.pf_v2 .pf_footer .pf_details > summary { min-height: 26px; padding-block: 2px; font-size: 13px; color: var(--ink3); list-style: none; cursor: pointer; }
.pf_root.pf_v2 .pf_footer .pf_details > summary::-webkit-details-marker { display: none; }
.pf_root.pf_v2 .pf_footer .pf_details > summary::before { content: ""; display: inline-block; width: 0; height: 0; margin-right: 7px; vertical-align: 1px; border-left: 5px solid currentColor; border-top: 4px solid transparent; border-bottom: 4px solid transparent; }
.pf_root.pf_v2 .pf_footer .pf_details[open] > summary::before { vertical-align: 0; border-left: 0; border-top: 5px solid currentColor; border-right: 4px solid transparent; border-bottom: 0; border-left: 4px solid transparent; }
.pf_root.pf_v2:has(.pfv_result_grid) > .pf_inner { padding-top: 10px; }
.pf_v8.pf8_findpage:has(.pfv_result_grid) .pf8_wrap { padding-top: 12px; padding-bottom: 14px; }
.pf_v8.pf8_findpage:has(.pfv_result_grid) .pf8_top { margin-bottom: 16px; }
/* The collapsed desktop sidebar puts its window controls over the first 44px.
   Wide result pages are centered clear of the controls. */
@container finder (max-width: 1120px) {
  .pf_v8.pf8_findpage:has(.pfv_result_grid) .pf8_wrap { padding-top: 40px; }
}
.pf_v8.pf8_findpage .pf8_top nav { min-width: 0; max-width: 100%; }
.pf_v8.pf8_findpage .pf8_top nav > :not(.pf8_topmeta) { flex-shrink: 0; }
.pf_v8.pf8_findpage:has(.pfv_result_grid) .pf8_folds { margin-top: 12px; }
.pf_root.pf_v2:has(.pfv_result_grid) .pf_footer { margin-top: 8px; padding-bottom: 18px; }
.pf_v8.pf8_flowback { width: calc(100% - 80px); max-width: 840px; margin: 0 auto 12px; }
@container finder (max-width: 700px) { .pf_v8.pf8_flowback { width: calc(100% - 32px); } }
@container finder (max-width: 700px) { .pf_v8 .pf8_oppcard { max-width: none; } }
/* 历史页草稿小标题：和首页区块标题同档，数量紧随、三级墨色。 */
.pf_v8 .pf8_drafts .pf8_draft_head { display: flex; flex-flow: row wrap; justify-content: flex-start; align-items: baseline; gap: 8px; margin-bottom: 8px; }
.pf_v8 .pf8_drafts .pf8_draft_head h2 { font-size: 14px; font-weight: 600; }
.pf_v8 .pf8_drafts .pf8_draft_head .pf_small { margin: 0; font-size: 13px; color: var(--ink3); }
@container finder (max-width: 700px) { .pf_root.pf_v2 .pf_footer { padding-inline: 16px; } }

/* —— 我交代过的事整页（SPEC 5.12） —— */
.pf_v8 .pf8_histpage { min-height: 100%; }
.pf_v8 .pf8_histwrap { max-width: 920px; }
.pf_v8 .pf8_histhead { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; }
.pf_v8 .pf8_histtitle { font: 400 clamp(26px, 4.6cqw, 37px)/1.5 var(--serif); letter-spacing: .01em; }
.pf_v8 .pf8_histlede { margin-top: 12px; max-width: 36em; color: var(--ink2); font-size: 15.5px; line-height: 1.75; }
.pf_v8 .pf8_histlist { margin-top: 26px; border-top: 1px solid var(--line); }
.pf_v8 .pf8_histlist li { border-bottom: 1px solid var(--line); }
.pf_v8 .pf8_histlist li:last-child { border-bottom: 0; }
.pf_v8 .pf8_histrow { display: grid; grid-template-columns: 56px minmax(0, 1fr); gap: 12px; width: 100%; text-align: left; padding: 13px 0; align-items: baseline; }
.pf_v8 .pf8_histlego { display: inline-flex; }
.pf_v8 .pf8_histrow b { display: block; font-weight: 500; font-size: 14.5px; overflow-wrap: anywhere; }
.pf_v8 .pf8_histrow small { display: block; margin-top: 2px; font-size: 13px; color: var(--ink3); }
.pf_v8 .pf8_histrow:hover b { text-decoration: underline; text-underline-offset: 4px; }
.pf_v8 .pf8_histempty { padding: 30px 0; border-top: 1px solid var(--line); }
.pf_v8 .pf8_histempty p { max-width: 44em; font-size: 14px; line-height: 1.75; color: var(--ink2); }
.pf_v8 .pf8_histempty .pf8_btn { margin-top: 16px; }

.pf_v8 .pf8_store_foot { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 18px; margin-top: 30px; padding-top: 16px; border-top: 1px solid var(--line); color: var(--ink3); font-size: 12px; }
.pf_v8 .pf8_store_foot a { color: var(--ink3); text-decoration: underline; text-underline-offset: 2px; }

/* —— 插件详情 —— */
.pf_v8 .pf8_detail_wrap { max-width: 900px; padding-top: 32px; }
.pf_v8 .pf8_detail_back { display: inline-block; margin-bottom: 14px; }
.pf_v8 .pf8_detail_card { padding: 34px 38px 30px; border: 1px solid var(--line2); border-radius: 24px; background: var(--card); }
.pf_v8 .pf8_detail_kicker { margin-bottom: 10px; color: var(--ink3); font-size: 12.5px; }
.pf_v8 .pf8_detail_head h1 { font: 400 clamp(26px, 4cqw, 38px)/1.35 var(--serif); letter-spacing: .01em; }
.pf_v8 .pf8_detail_head h1.pf8_detail_long { font: 400 clamp(21px, 3.2cqw, 26px)/1.5 var(--serif); }
.pf_v8 .pf8_detail_lead { margin-top: 12px; max-width: 720px; color: var(--ink2); font-size: 15px; line-height: 1.75; }
.pf_v8 .pf8_detail_block { margin-top: 22px; padding: 16px 20px; border: 0; border-left: 2.5px solid var(--have); border-radius: 0 12px 12px 0; background: color-mix(in srgb, var(--have) 7%, var(--card)); }
.pf_v8 .pf8_detail_block code { font: 15px/1.6 var(--mono); overflow-wrap: anywhere; }
.pf_v8 .pf8_detail_block p { margin-top: 5px; color: var(--ink2); font-size: 12.5px; }
.pf_v8 .pf8_detail_install { margin-top: 26px; }
.pf_v8 .pf8_detail_actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.pf_v8 .pf8_detail_source { margin-left: auto; color: var(--ink3); font-size: 13px; border-bottom: 1px solid var(--line2); line-height: 1.8; }
.pf_v8 .pf8_detail_source:hover { color: var(--ink); }
.pf_v8 .pf8_detail_note { margin-top: 10px; color: var(--ink3); font-size: 12.5px; line-height: 1.7; }
.pf_v8 .pf8_detail_section { margin-top: 28px; padding-top: 22px; border-top: 1px solid var(--line); }
.pf_v8 .pf8_detail_section h2 { margin-bottom: 6px; font-size: 13px; font-weight: 600; }
.pf_v8 .pf8_detail_facts { display: block; }
.pf_v8 .pf8_factlist { margin: 4px 0 0; }
.pf_v8 .pf8_fact { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 18px; padding: 12px 0; border-top: 1px solid var(--line); }
.pf_v8 .pf8_fact:first-child { border-top: 0; padding-top: 0; }
.pf_v8 .pf8_fact dt { color: var(--ink3); font-size: 12.5px; line-height: 1.75; }
.pf_v8 .pf8_fact dd { margin: 0; min-width: 0; color: var(--ink2); font-size: 14px; line-height: 1.75; overflow-wrap: anywhere; }
.pf_v8 .pf8_detail_list { padding-left: 18px; list-style: disc; }
.pf_v8 .pf8_detail_list li { margin-top: 3px; }
@container finder (max-width: 700px) {
  .pf_v8 .pf8_detail_card { padding: 22px 18px 20px; border-radius: 20px; }
  .pf_v8 .pf8_detail_fact { gap: 0; }
  .pf_v8 .pf8_fact { grid-template-columns: minmax(0, 1fr); gap: 3px; }
  .pf_v8 .pf8_detail_source { margin-left: 0; }
  .pf_v8 .pf8_detail_lead { font-size: 14px; }
}

/* —— 解法卡（SPEC 5.8） —— */
.pf_v8 .pf8_findpage { min-height: 100%; }
.pf_v8 .pf8_narrow { max-width: 860px; }
.pf_v8 .pf8_topmeta { min-width: 0; overflow: hidden; text-overflow: ellipsis; margin-left: 4px; font-size: 12px; color: var(--ink3); white-space: nowrap; }
.pf_v8 .pf8_prev { display: flex; align-items: baseline; gap: 10px; margin-bottom: 14px; font-size: 13px; color: var(--ink3); }
.pf_v8 .pf8_body { min-width: 0; }
.pf_v8 .pf8_card { background: var(--card); border: 1px solid var(--line2); border-radius: 24px; padding: 36px 40px 28px; }
.pf_v8 .pf8_card.pf8_warn { border-color: var(--build); }
.pf_v8 .pf8_card.pf8_clarify { border-radius: 20px; padding: 26px 28px 22px; margin-top: 22px; }
.pf_v8 .pf8_q { margin-bottom: 14px; font-size: 13.5px; line-height: 1.7; color: var(--ink3); }
.pf_v8 .pf8_q b { font-weight: 400; color: var(--ink2); }
.pf_v8 .pf8_under { margin-top: -6px; }
.pf_v8 .pf8_verdict { display: block; font: 400 clamp(26px, 4.6cqw, 37px)/1.5 var(--serif); letter-spacing: .01em; text-wrap: pretty; }
.pf_v8 .pf8_verdict .pf8_pc { --h: .82em; margin: 0 .1em 0 -.02em; }
.pf_v8 .pf8_verdict_sm { font: 400 clamp(21px, 3cqw, 25px)/1.5 var(--serif); text-wrap: balance; }
.pf_v8 .pf8_why { margin-top: 12px; max-width: 36em; font-size: 15.5px; line-height: 1.75; color: var(--ink2); }
.pf_v8 .pf8_card_mini { border-radius: 20px; padding: 24px; }
.pf_v8 .pf8_card_mini .pf8_verdict { font-size: clamp(21px, 3.2cqw, 26px); }
.pf_v8 .pf8_card_mini .pf8_fit { margin-top: 18px; }

/* 拼出来的那一排：整行包在 @container bricks 内，全宽 code 在状态徽标下一行完整展示，不断词。 */
.pf_v8 .pf8_fit_wrap { margin-top: 28px; container-type: inline-size; container-name: bricks; }
.pf_v8 .pf8_card_mini .pf8_fit_wrap, .pf_v8 .pf8_tentative .pf8_fit_wrap { margin-top: 18px; }
.pf_v8 .pf8_fit { display: flex; align-items: stretch; gap: 0; margin-top: 0; }
.pf_v8 .pf8_blk { position: relative; flex: 1 1 0; min-width: 0; padding: 14px 18px; border-radius: 16px; border: 1.3px solid transparent; display: flex; flex-direction: column; gap: 4px; }
.pf_v8 .pf8_blk_top { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 4px; }
.pf_v8 .pf8_blk_studs { display: inline-flex; gap: 5px; align-items: center; flex: none; }
.pf_v8 .pf8_blk_studs i { display: block; width: 9px; height: 4px; border-radius: 2px 2px 0 0; }
.pf_v8 .pf8_blk.have .pf8_blk_studs i { background: var(--have); opacity: .75; }
.pf_v8 .pf8_blk.build .pf8_blk_studs i { border: 1px dashed var(--build); background: transparent; height: 5px; }
.pf_v8 .pf8_blk.native .pf8_blk_studs i { background: var(--line2); }
.pf_v8 .pf8_bstat { font-size: 11px; line-height: 1.3; font-weight: 500; white-space: nowrap; color: var(--ink3); }
.pf_v8 .pf8_blk.have .pf8_bstat { color: color-mix(in srgb, var(--have) 88%, var(--ink)); }
.pf_v8 .pf8_blk.build .pf8_bstat { color: color-mix(in srgb, var(--build) 78%, var(--ink)); }
.pf_v8 .pf8_blk code { display: block; width: 100%; font: 600 13.5px/1.45 var(--mono); word-break: keep-all; overflow-wrap: break-word; }
.pf_v8 .pf8_blk code .pf8_pc { --h: 19px; margin: -3px 5px -3px -3px; vertical-align: -3px; }
.pf_v8 .pf8_blk span { display: block; margin-top: 2px; font-size: 13px; line-height: 1.5; color: var(--ink2); }
.pf_v8 .pf8_blk .pf8_blk_ver { color: var(--ink3); font-size: 12px; font-variant-numeric: tabular-nums; }
.pf_v8 .pf8_blk em { display: block; margin-top: auto; padding-top: 4px; font-style: normal; font-size: 11.5px; color: var(--ink2); }
.pf_v8 .pf8_conn { display: flex; align-items: center; justify-content: center; flex: none; width: 22px; font: 600 15px/1 var(--sans); color: var(--ink4); user-select: none; }
.pf_v8 .pf8_blk.have { background: color-mix(in srgb, var(--have) 9%, transparent); border-color: color-mix(in srgb, var(--have) 55%, transparent); }
.pf_v8 .pf8_blk.build { background: color-mix(in srgb, var(--build) 8%, transparent); border: 1.3px dashed var(--build); }
.pf_v8 .pf8_blk.build code { font-family: var(--sans); color: color-mix(in srgb, var(--build) 78%, var(--ink)); }
.pf_v8 .pf8_blk.native { border-color: var(--line2); }

.pf_v8 .pf8_rejected { margin-top: 16px; }
.pf_v8 .pf8_rej span { overflow-wrap: anywhere; }
.pf_v8 .pf8_rej li { display: grid; grid-template-columns: 22px minmax(0, 170px) minmax(0, 1fr); gap: 10px; align-items: baseline; padding: 10px 0; border-bottom: 1px solid var(--line); font-size: 14px; }
.pf_v8 .pf8_rej li:last-child { border-bottom: 0; }
.pf_v8 .pf8_rej .pf8_pc { --h: 20px; margin: -3px; }
.pf_v8 .pf8_rej code { font: 13px var(--mono); color: var(--ink2); overflow-wrap: anywhere; }
.pf_v8 .pf8_rej span { color: var(--ink3); }
.pf_v8 .pf8_turn { margin: 22px 0 0; min-width: 0; }
.pf_v8 .pf8_inline_error { margin: 8px 0; font-size: 14px; line-height: 1.6; color: var(--dsw-alias-state-warn-primary, var(--ink)); }
.pf_v8 .pf8_turn_field { display: flex; min-width: 0; align-items: center; gap: 10px; padding: 8px 10px 8px 14px; border: 1px solid var(--line); border-radius: 12px; background: var(--subtle); }
.pf_root.pf_v2:has(.pf8_turn .pf8_inline_error[role="alert"], .pf8_dock_error[role="alert"]) > .pf_inner > .pf_banner.pf_error { display: none; }
.pf_v8 .pf8_turn_field[hidden] { display: none; }
.pf_v8 .pf8_turn_status, .pf_v8 .pf8_diff { display: flex; gap: 6px 16px; align-items: baseline; flex-wrap: wrap; padding: 12px 15px; background: var(--subtle); border-left: 3px solid var(--have); font-size: 14px; line-height: 1.65; overflow-wrap: anywhere; }
.pf_v8 .pf8_turn_status { align-items: center; flex-wrap: nowrap; }
.pf_v8 .pf8_turn_status > div { flex: 1 1 auto; min-width: 0; }
.pf_v8 .pf8_turn_status p { color: var(--ink2); }
.pf_v8 .pf8_turn_status button { flex: none; }
.pf_v8 .pf8_diff { margin-bottom: 8px; }
.pf_v8 .pf8_compare { display: grid; gap: 4px; flex: 1 0 100%; min-width: 0; }
.pf_v8 .pf8_compare > span { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 12px; }
.pf_v8 .pf8_compare > span:first-child { color: var(--ink3); }
.pf_v8 .pf8_compare b { font-weight: 500; }
.pf_v8 .pf8_plan_parts { margin-top: 6px; color: var(--ink2); font-size: 14px; line-height: 1.65; overflow-wrap: anywhere; }
.pf_v8 .pf8_card .pf8_plan_reason { margin: 22px 0 0; max-width: none; }
.pf_v8 .pf8_turn .pf8_stop_note { color: var(--ink2); font-size: 14px; margin: 0 0 8px; }
/* Zero-Jump Dock: typing or inline errors never unmount the action footer; active wait mutes it in place. */
.pf_v8 .pf8_turn:has(.pf8_turn_status) ~ .pf8_dock_footer { opacity: .45; pointer-events: none; }
.pf_v8 .pf8_turn_field:focus-within { border-color: var(--ink3); }
.pf_v8 .pf8_turn_field textarea { flex: 1 1 0; width: 0; min-width: 0; min-height: 26px; max-height: 168px; height: auto; field-sizing: content; resize: vertical; padding: 2px 0; border: 0; outline: 0; border-radius: 0; background: transparent; color: var(--ink); font: 14px/1.6 var(--sans); }
.pf_v8 .pf8_turn_field textarea:focus { box-shadow: none; }
.pf_v8 .pf8_turn_field button { flex: none; }
.pf_v8 .pf8_change { display: flex; align-items: baseline; gap: 6px 16px; flex-wrap: wrap; font-size: 14px; line-height: 1.6; margin-bottom: 8px; }
.pf_v8 .pf8_change span { flex: 1 1 200px; min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.pf_v8 .pf8_card:has(.pf8_turn) .pf8_verdict { text-wrap: balance; }
.pf_v8 .pf8_answer:has(.pf8_fine) { padding: 10px 14px; background: var(--subtle); border-left: 3px solid var(--ink3); }
.pf_v8 .pf8_answer { overflow-wrap: anywhere; white-space: pre-wrap; font-size: 14px; margin: 10px 0; line-height: 1.6; }
.pf_v8 .pf8_answer p { margin: 4px 0; }
.pf_v8 .pf8_turn + .pf8_acts { margin-top: 16px; }
.pf_v8 .pf8_acts { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 26px; }
.pf_v8 .pf8_card .pf8_acts .pf8_btn { text-decoration: none; }
.pf_v8 .pf8_next { margin-top: 10px; font-size: 13px; color: var(--ink3); }
.pf_v8 .pf8_prev_note { margin-top: 18px; }
.pf_v8 .pf8_sign { display: flex; align-items: center; gap: 8px; margin-top: 24px; padding-top: 16px; border-top: 1px solid var(--line); font-size: 12.5px; color: var(--ink3); }
.pf_v8 .pf8_sign .pf8_pc { --h: 20px; margin: -3px; }

/* 卡片下面三块 */
.pf_v8 .pf8_after { margin-top: 40px; }
.pf_v8 .pf8_after h2 { margin-bottom: 10px; font-size: 14px; font-weight: 600; }
.pf_v8 .pf8_steps { counter-reset: pf8s; }
.pf_v8 .pf8_steps li { counter-increment: pf8s; display: grid; grid-template-columns: 26px minmax(0, 1fr); gap: 12px; padding: 7px 0; font-size: 15px; line-height: 1.7; }
.pf_v8 .pf8_steps li::before { content: counter(pf8s); width: 24px; height: 24px; margin-top: 2px; border: 1px solid var(--line2); border-radius: 50%; display: grid; place-items: center; font-size: 12px; color: var(--ink3); }
.pf_v8 .pf8_steps b { font-weight: 500; }
.pf_v8 .pf8_steps small { display: block; font-size: 12.5px; line-height: 1.6; color: var(--ink3); }
.pf_v8 .pf8_step_say { color: var(--ink2); }
.pf_v8 .pf8_know { border-left: 2px solid var(--build); padding: 2px 0 2px 16px; font-size: 14.5px; line-height: 1.7; color: var(--ink2); }
.pf_v8 .pf8_know p + p { margin-top: 4px; }
.pf_v8 .pf8_caps { margin-top: 22px; }
.pf_v8 .pf8_folds { display: flex; gap: 20px; flex-wrap: wrap; margin-top: 30px; }
.pf_v8 .pf8_folds .pfv_disclosure { margin-top: 0; border-top: 0; }
.pf_v8 .pf8_folds .pfv_disclosure > summary { padding: 0; min-height: 0; font-size: 13px; color: var(--ink3); }
.pf_v8 .pf8_folds .pfv_disclosure > summary:hover { color: var(--ink); }
.pf_v8 .pf8_folds .pfv_disclosure > .pfv_disclosure_body { padding: 10px 0 0; }

/* 正在找 / 没查完 */
.pf_v8 .pf8_find .pf8_log { margin-top: 22px; }
.pf_v8 .pf8_log li { display: grid; grid-template-columns: 22px minmax(0, 1fr); gap: 10px; align-items: baseline; padding: 8px 0; border-bottom: 1px solid var(--line); font-size: 14.5px; line-height: 1.65; color: var(--ink2); }
.pf_v8 .pf8_log li:last-child { border-bottom: 0; }
.pf_v8 .pf8_log .pf8_pc { --h: 20px; margin: -3px; }
.pf_v8 .pf8_log .pf8_dot { display: block; width: 7px; height: 7px; margin: 7px 0 0 6px; border-radius: 50%; background: var(--build); }
.pf_v8 .pf8_log .pf8_dot_done { background: var(--line2); }
.pf_v8 .pf8_log .pf8_cur { color: var(--ink); }
/* 折叠入口：和 v3 的折叠区一样带一个可见的展开标记，不靠颜色。 */
.pf_v8 .pf8_disclosure > summary { display: block; cursor: pointer; list-style: none; font-size: 13px; color: var(--ink3); border-bottom: 0; }
.pf_v8 .pf8_disclosure > summary::-webkit-details-marker { display: none; }
.pf_v8 .pf8_disclosure > summary::before { content: ""; display: inline-block; width: 0; height: 0; margin-right: 7px; vertical-align: 1px; border-left: 5px solid currentColor; border-top: 4px solid transparent; border-bottom: 4px solid transparent; }
.pf_v8 .pf8_disclosure[open] > summary::before { vertical-align: 0; border-left: 0; border-top: 5px solid currentColor; border-right: 4px solid transparent; border-bottom: 0; border-left: 4px solid transparent; }
.pf_v8 .pf8_folds .pfv_disclosure > summary { list-style: none; }
.pf_v8 .pf8_folds .pfv_disclosure > summary::-webkit-details-marker { display: none; }
.pf_v8 .pf8_folds .pfv_disclosure > summary::before { content: ""; display: inline-block; width: 0; height: 0; margin-right: 7px; vertical-align: 1px; border-left: 5px solid currentColor; border-top: 4px solid transparent; border-bottom: 4px solid transparent; }
.pf_v8 .pf8_folds .pfv_disclosure[open] > summary::before { vertical-align: 0; border-left: 0; border-top: 5px solid currentColor; border-right: 4px solid transparent; border-bottom: 0; border-left: 4px solid transparent; }
/* 商店是整页，不继承首页那一块的上边线和外边距。 */
.pf8_store.pfv_community { margin-top: 0; padding-top: 0; border-top: 0; }
.pf_v8 .pf8_disclosure > summary:hover { color: var(--ink); }
.pf_v8 .pf8_warn_note { margin-bottom: 16px; padding: 13px 16px; border-left: 2px solid var(--build); background: color-mix(in srgb, var(--build) 6%, var(--card)); border-radius: 0 12px 12px 0; }
.pf_v8 .pf8_warn_note p { font-size: 13px; line-height: 1.7; color: var(--ink2); }
.pf_v8 .pf8_warn_note .pf8_fine { margin-top: 4px; color: var(--ink3); }
.pf_v8 .pf8_src { margin-top: 6px; }
.pf_v8 .pf8_src li { display: grid; grid-template-columns: 22px minmax(0, 200px) minmax(0, 1fr); gap: 10px; align-items: baseline; padding: 10px 0; border-bottom: 1px solid var(--line); font-size: 14px; }
.pf_v8 .pf8_src li:last-child { border-bottom: 0; }
.pf_v8 .pf8_src .pf8_pc { --h: 20px; margin: -3px; }
.pf_v8 .pf8_src code { font: 13px var(--mono); color: var(--ink2); overflow-wrap: anywhere; }
.pf_v8 .pf8_src span { color: var(--ink2); }
.pf_v8 .pf8_src .pf8_near span { color: var(--ink2); }
.pf_v8 .pf8_pills { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }
.pf_v8 .pf8_pills .pf8_pill { height: 34px; padding: 0 16px; border-radius: 17px; border-color: var(--line2); font-size: 13.5px; }
.pf_v8 .pf8_pills .pf8_pill[aria-pressed="true"] { background: var(--primary); border-color: var(--primary); color: var(--on-primary); }
.pf_v8 .pfv_creation_summary dd, .pf_v8 .pf8_card .pf8_why { overflow-wrap: anywhere; }

@container finder (max-width: 700px) {
  .pf_v8 .pf8_card { padding: 24px 20px 20px; border-radius: 20px; }
  .pf_v8 .pf8_fit_wrap { margin-top: 22px; }
  .pf_v8 .pf8_rej li { grid-template-columns: 22px minmax(0, 1fr); }
  .pf_v8 .pf8_rej span { grid-column: 2; }
  .pf_v8 .pf8_src li { grid-template-columns: 22px minmax(0, 1fr); }
  .pf_v8 .pf8_src span { grid-column: 2; }
  .pf_v8 .pf8_folds { gap: 14px; }
}
@container finder (max-width: 560px) {
  .pf_v8 .pf8_top { flex-wrap: wrap; gap: 8px 10px; }
  .pf_v8 .pf8_top nav { margin-left: 0; }
  .pf_v8 .pf8_verdict { font-size: clamp(23px, 7cqw, 30px); }
  .pf_v8 .pf8_acts .pf8_btn { width: 100%; justify-content: center; }
  .pf_v8 .pf8_bp_row { grid-template-columns: minmax(0, 1fr); gap: 2px; }
}
@container bricks (max-width: 520px) {
  .pf_v8 .pf8_fit { flex-direction: column; gap: 6px; }
  .pf_v8 .pf8_conn { width: auto; height: 14px; font-size: 13px; }
  .pf_v8 .pf8_blk { flex: none; min-width: 0; }
}

/* —— v9.2 统一视觉牵引：漏斗、演化卡、商店占比、详情快速核对、扁平单层、原生弹窗 —— */
.pf_v8 .pf8_tentative { margin-top: 14px; padding: 14px 16px; border: 0; border-left: 2px solid var(--line2); border-radius: 0 12px 12px 0; background: var(--subtle); }
.pf_v8 .pf8_tentative .pf8_verdict { font-size: clamp(19px, 3cqw, 23px); }
.pf_v8 .pf8_funnel { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin-top: 20px; padding: 10px 14px; border-radius: 12px; background: var(--subtle); font-size: 12.5px; color: var(--ink2); }
.pf_v8 .pf8_fstep { display: inline-flex; align-items: baseline; gap: 5px; white-space: nowrap; }
.pf_v8 .pf8_fstep b { font: 600 12.5px/1.2 var(--sans); font-variant-numeric: tabular-nums; color: var(--ink); }
.pf_v8 .pf8_fstep[data-kind="selected"] b { color: color-mix(in srgb, var(--have) 88%, var(--ink)); }
.pf_v8 .pf8_fstep[data-kind="warn"] b { color: color-mix(in srgb, var(--build) 78%, var(--ink)); }
.pf_v8 .pf8_fsep { color: var(--ink4); font-size: 12px; }
.pf_v8 .pf8_blueprint { margin-top: 12px; padding: 14px 16px; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); display: grid; gap: 8px; }
.pf_v8 .pf8_bp_row { display: grid; grid-template-columns: 76px minmax(0, 1fr); gap: 12px; align-items: baseline; font-size: 13px; line-height: 1.65; }
.pf_v8 .pf8_bp_row dt { color: var(--ink3); font-size: 12px; }
.pf_v8 .pf8_bp_row dd { margin: 0; color: var(--ink); overflow-wrap: anywhere; }
.pf_v8 .pf8_store_shares { margin-top: 18px; display: grid; gap: 7px; max-width: 520px; }
.pf_v8 .pf8_store_srow { display: grid; grid-template-columns: minmax(76px, auto) minmax(0, 1fr) auto; align-items: center; gap: 10px; font-size: 12px; color: var(--ink3); }
.pf_v8 .pf8_store_sbar { height: 6px; border-radius: 999px; background: var(--line); overflow: hidden; }
.pf_v8 .pf8_store_sfill { display: block; height: 100%; border-radius: inherit; background: color-mix(in srgb, var(--have) 62%, transparent); }
.pf_v8 .pf8_store_scnt { font-variant-numeric: tabular-nums; white-space: nowrap; }
.pf_v8 .pf8_fit_inline { margin-top: 16px; border-top: 1px solid var(--line); padding-top: 12px; }
.pf_v8 .pf8_fit_inline > summary { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; cursor: pointer; list-style: none; font-size: 13px; color: var(--ink2); }
.pf_v8 .pf8_fit_inline > summary::-webkit-details-marker { display: none; }
.pf_v8 .pf8_fit_inline > summary::before { content: ""; display: inline-block; width: 0; height: 0; border-left: 5px solid currentColor; border-top: 4px solid transparent; border-bottom: 4px solid transparent; }
.pf_v8 .pf8_fit_inline[open] > summary::before { vertical-align: 0; border-left: 4px solid transparent; border-right: 4px solid transparent; border-top: 5px solid currentColor; border-bottom: 0; }
.pf_v8 .pf8_fit_badge { display: inline-flex; align-items: center; height: 22px; padding: 0 9px; border-radius: 999px; font-size: 11.5px; font-weight: 500; background: var(--subtle); color: var(--ink2); }
.pf_v8 .pf8_fit_badge[data-tone="ok"] { color: var(--ok); background: color-mix(in srgb, var(--ok) 12%, transparent); }
.pf_v8 .pf8_fit_badge[data-tone="warn"] { color: color-mix(in srgb, var(--build) 78%, var(--ink)); background: color-mix(in srgb, var(--build) 12%, transparent); }
.pf_v8 .pf8_fit_grid { margin-top: 12px; }
.pf_v8 .pfv_plugin_error { margin-top: 18px; padding: 12px 16px; border: 0; border-left: 2.5px solid var(--err); border-radius: 0 12px 12px 0; background: color-mix(in srgb, var(--err) 7%, var(--card)); font-size: 13.5px; }
.pf_v8 .pf8_folds :is(.pf_coverage, .pf_task_history, .pf_candidate, .pf_install) { border: 0; border-top: 1px solid var(--line); border-radius: 0; padding: 14px 0; margin: 10px 0 0; background: transparent; box-shadow: none; }
.pf_modal_head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.pf_modal_head h2 { margin: 0; font: 400 22px/1.4 var(--serif); color: var(--ink); }
.pf_modal_x { width: 30px; height: 30px; border-radius: 50%; border: 1px solid var(--line); color: var(--ink2); display: inline-flex; align-items: center; justify-content: center; flex: none; }
.pf_modal_x:hover:not(:disabled) { background: var(--hover); color: var(--ink); }
.pf_modal_body { margin-top: 10px; font-size: 14px; line-height: 1.7; color: var(--ink2); }
.pf_modal_facts { margin: 14px 0 0; padding: 12px 14px; border-radius: 12px; background: var(--subtle); display: grid; gap: 6px; font-size: 13px; }
.pf_modal_facts > div { display: grid; grid-template-columns: 72px minmax(0, 1fr); gap: 10px; }
.pf_modal_facts dt { color: var(--ink3); }
.pf_modal_facts dd { margin: 0; color: var(--ink); overflow-wrap: anywhere; }
.pf_modal_ws { margin-top: 14px; display: grid; gap: 6px; font-size: 13px; color: var(--ink2); }
.pf_modal_ws select { width: 100%; height: 38px; padding: 0 12px; border: 1px solid var(--line2); border-radius: 10px; background: var(--bg); color: var(--ink); font: inherit; }
.pf_modal_acts { margin-top: 20px; display: flex; justify-content: flex-end; gap: 10px; flex-wrap: wrap; }
.pf_v8 .pf8_exec_bar { display: flex; align-items: safe center; justify-content: space-between; gap: 10px 16px; flex-wrap: wrap; min-inline-size: 0; }
.pf_v8 .pf8_exec_plan_main { display: flex; align-items: baseline; gap: 8px 10px; flex-wrap: wrap; flex: 1 1 260px; min-inline-size: 0; }
.pf_v8 .pf8_exec_kicker { font-size: 12px; color: var(--ink3); white-space: nowrap; }
.pf_v8 .pf8_exec_title { font: 500 15px/1.45 var(--serif); color: var(--ink); overflow-wrap: anywhere; }
.pf_v8 .pf8_exec_chips { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; min-inline-size: 0; }
.pf_v8 .pf8_exec_chip { display: inline-flex; align-items: center; height: 22px; padding: 0 8px; border-radius: 999px; font-size: 11.5px; background: var(--subtle); color: var(--ink2); max-inline-size: 100%; }
.pf_v8 .pf8_exec_chip.have { background: color-mix(in srgb, var(--have) 11%, transparent); color: color-mix(in srgb, var(--have) 88%, var(--ink)); }
.pf_v8 .pf8_exec_chip.build { background: color-mix(in srgb, var(--build) 12%, transparent); color: color-mix(in srgb, var(--build) 80%, var(--ink)); }
.pf_v8 .pf8_exec_chip code { font: 500 11.5px/1 var(--mono); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-inline-size: 220px; }
.pf_v8 .pf8_exec_acts { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-inline-start: auto; }
.pf_v8 .pf8_exec_recovery { margin-top: 10px; display: grid; gap: 8px; }
.pf_v8 .pf8_exec_details { margin-top: 8px; }
.pf_v8 .pf8_exec_details > summary { min-height: 24px; padding-block: 2px; line-height: 1.5; }

/* —— v0.13.5 首页眉栏省 Token 微签（方案 A）与解法/蓝图卡左竖线收益条 —— */
.pf_v8 .pf8_meta_row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; margin-bottom: 10px; }
.pf_v8 .pf8_meta_row .pf8_meta { margin-bottom: 0; }
.pf_v8 .pf8_eyebrow_ledger { display: inline-flex; align-items: center; gap: 6px; min-height: 25px; padding: 2px 10px; border: 0; border-radius: 999px; background: color-mix(in srgb, var(--ok) 10%, var(--subtle)); font-size: 12px; line-height: 1.35; color: var(--ink2); cursor: pointer; }
.pf_v8 .pf8_eyebrow_ledger:hover:not(:disabled) { background: color-mix(in srgb, var(--ok) 17%, var(--subtle)); color: var(--ink); }
.pf_v8 .pf8_eyebrow_ledger .pf8_pc { --h: 15px; margin: 0; }
.pf_v8 .pf8_eyebrow_ledger b { font-weight: 600; font-variant-numeric: tabular-nums; color: color-mix(in srgb, var(--ok) 78%, var(--ink)); }
.pf_v8 .pf8_eyebrow_more { color: var(--ink3); font-size: 13px; line-height: 1; margin-left: -1px; }
.pf_v8 .pf8_eyebrow_ledger:hover:not(:disabled) .pf8_eyebrow_more { color: var(--ink); }

.pf_v8 .pf8_save_strip { margin-top: 22px; padding: 13px 16px; border: 0; border-left: 2.5px solid var(--ok); border-radius: 0 12px 12px 0; background: color-mix(in srgb, var(--ok) 7%, var(--card)); }
.pf_v8 .pf8_save_strip.is_create { border-left-color: var(--build); background: color-mix(in srgb, var(--build) 7%, var(--card)); }
.pf_v8 .pf8_save_top { display: flex; align-items: center; justify-content: space-between; gap: 8px 12px; flex-wrap: wrap; }
.pf_v8 .pf8_save_headline { display: inline-flex; align-items: flex-start; gap: 8px; font: 600 15px/1.4 var(--sans); color: var(--ink); font-variant-numeric: tabular-nums; }
.pf_v8 .pf8_save_headline .pf8_pc { --h: 19px; margin: 1.5px 0 0; }
.pf_v8 .pf8_save_badge { display: inline-flex; align-items: center; height: 22px; padding: 0 9px; border-radius: 999px; font-size: 11.5px; font-weight: 500; color: color-mix(in srgb, var(--ok) 82%, var(--ink)); background: color-mix(in srgb, var(--ok) 14%, transparent); white-space: nowrap; }
.pf_v8 .pf8_save_strip.is_create .pf8_save_badge { color: color-mix(in srgb, var(--build) 82%, var(--ink)); background: color-mix(in srgb, var(--build) 14%, transparent); }
.pf_v8 .pf8_save_desc { margin-top: 5px; font-size: 13px; line-height: 1.6; color: var(--ink2); }
.pf_v8 .pf8_save_details { margin-top: 8px; }
.pf_v8 .pf8_save_details > summary { cursor: pointer; font-size: 12px; color: var(--ink3); list-style: none; display: inline-flex; align-items: center; gap: 5px; }
.pf_v8 .pf8_save_details > summary::-webkit-details-marker { display: none; }
.pf_v8 .pf8_save_details > summary::before { content: ""; display: inline-block; width: 0; height: 0; border-left: 4.5px solid currentColor; border-top: 3.5px solid transparent; border-bottom: 3.5px solid transparent; }
.pf_v8 .pf8_save_details[open] > summary::before { border-left: 3.5px solid transparent; border-right: 3.5px solid transparent; border-top: 4.5px solid currentColor; border-bottom: 0; }
.pf_v8 .pf8_save_math { margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--line); font-size: 12px; line-height: 1.65; color: var(--ink2); }
.pf_v8 .pf8_save_math ul { margin: 4px 0 0; padding-left: 16px; list-style: disc; }

dialog.pf_modal.pf_modal_ledger { width: min(540px, calc(100vw - 32px)); }
.pf_v8 .pf8_ledger_rows { margin: 14px 0 0; border-top: 1px solid var(--line); }
.pf_v8 .pf8_ledger_row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 14px; padding: 11px 0; border-bottom: 1px solid var(--line); align-items: center; }
.pf_v8 .pf8_ledger_row:last-child { border-bottom: 0; }
.pf_v8 .pf8_ledger_row b { display: block; font-size: 13.5px; font-weight: 500; color: var(--ink); overflow-wrap: anywhere; }
.pf_v8 .pf8_ledger_row small { display: block; margin-top: 2px; font-size: 12px; color: var(--ink3); overflow-wrap: anywhere; }
.pf_v8 .pf8_ledger_amt { font: 600 13.5px/1.2 var(--sans); font-variant-numeric: tabular-nums; color: color-mix(in srgb, var(--ok) 84%, var(--ink)); white-space: nowrap; }
.pf_v8 .pf8_ledger_amt.is_create { color: color-mix(in srgb, var(--build) 82%, var(--ink)); }

/* —— v0.14.0 首页可点历史行、渐进找方案理解预览、已装积木标识与商店排序筛选条 —— */
.pf_v8 .pf8_past button.pf8_row { padding: 4px 8px; margin: -4px -8px; border-radius: 10px; }
.pf_v8 .pf8_past button.pf8_row:hover:not(:disabled) { background: var(--hover); }
.pf_v8 .pf8_past button.pf8_row:disabled { opacity: .55; cursor: default; }

.pf_v8 .pf8_blk.pf8_blk_installed { border-color: color-mix(in srgb, var(--ok) 46%, var(--line)); background: color-mix(in srgb, var(--ok) 6%, var(--card)); }
.pf_v8 .pf8_blk.pf8_blk_installed .pf8_bstat { color: color-mix(in srgb, var(--ok) 84%, var(--ink)); }

.pf_v8 .pf8_find_intent { margin-top: 18px; padding: 13px 16px; border: 1px solid var(--line); border-radius: 14px; background: var(--subtle); }
.pf_v8 .pf8_find_goal { font-size: 13.5px; line-height: 1.65; color: var(--ink2); }
.pf_v8 .pf8_find_goal b { color: var(--ink); font-weight: 500; }
.pf_v8 .pf8_find_caps { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.pf_v8 .pf8_find_cap { display: inline-flex; align-items: center; height: 24px; padding: 0 10px; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--have) 28%, var(--line)); background: color-mix(in srgb, var(--have) 8%, var(--card)); font-size: 12px; color: var(--ink2); }

.pf_v8 .pf8_store_bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; margin-top: 12px; }
.pf_v8 .pf8_store_seg { display: flex; flex-wrap: wrap; gap: 6px; }
.pf_v8 .pf8_store_seg button { display: inline-flex; align-items: center; height: 28px; padding: 0 11px; border-radius: 999px; border: 1px solid var(--line); background: transparent; font-size: 12.5px; color: var(--ink2); }
.pf_v8 .pf8_store_seg button:hover:not(:disabled) { background: var(--hover); color: var(--ink); }
.pf_v8 .pf8_store_seg button[aria-pressed="true"] { border-color: var(--ink); background: var(--primary); color: var(--on-primary); }

.pf_v8 .pf8_store_v { display: flex; align-items: center; justify-content: flex-end; gap: 6px; flex-wrap: wrap; }
@container finder (max-width: 600px) {
  .pf_v8 .pf8_store_row { grid-template-columns: minmax(0, 1fr); gap: 6px; }
  .pf_v8 .pf8_store_v { grid-column: 1 / -1; justify-content: flex-start; }
}
.pf_v8 .pf8_store_star { font-size: 12px; font-variant-numeric: tabular-nums; color: var(--ink3); white-space: nowrap; }
.pf_v8 .pf8_store_badge { display: inline-flex; align-items: center; height: 20px; padding: 0 7px; border-radius: 999px; border: 1px solid var(--line); background: var(--subtle); font-size: 11px; color: var(--ink2); white-space: nowrap; }
.pf_v8 .pf8_store_badge.is_ok { border-color: color-mix(in srgb, var(--ok) 36%, var(--line)); background: color-mix(in srgb, var(--ok) 11%, transparent); color: color-mix(in srgb, var(--ok) 84%, var(--ink)); font-weight: 500; }
.pf_v8 .pf8_store_ver { font-size: 12px; font-variant-numeric: tabular-nums; color: var(--ink3); white-space: nowrap; }
.pf_v8 .pf8_store_foot_links { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }

/* —— v0.15.0 已装插件与智能更新 —— */
.pf_v8 .pf8_nav_count { display: inline-flex; align-items: center; justify-content: center; min-width: 18px; height: 18px; padding: 0 5px; margin-left: 5px; border-radius: 999px; background: color-mix(in srgb, var(--have) 14%, var(--card)); border: 1px solid color-mix(in srgb, var(--have) 42%, var(--line)); color: var(--have); font-size: 11px; font-weight: 600; font-variant-numeric: tabular-nums; line-height: 1; vertical-align: 1px; }
.pf_v8 .pf8_auto_notice { margin-top: 16px; padding: 12px 16px; border-radius: 14px; border: 1px solid color-mix(in srgb, var(--ok) 36%, var(--line)); background: color-mix(in srgb, var(--ok) 7%, var(--card)); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 16px; font-size: 13px; color: var(--ink2); }
.pf_v8 .pf8_auto_notice strong { color: var(--ink); font-weight: 500; }
.pf_v8 .pf8_auto_notice_actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.pf_v8 .pf8_brick_btn { position: relative; display: flex; align-items: center; justify-content: center; border-radius: 6px; padding: 2px; transition: transform .15s var(--ease); }
.pf_v8 .pf8_brick_btn:hover { transform: translateY(-2px); }
.pf_v8 .pf8_mine_cta { margin-top: 12px; display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 14px; border-radius: 17px; border: 1px solid color-mix(in srgb, var(--have) 45%, var(--line2)); background: color-mix(in srgb, var(--have) 8%, var(--card)); color: var(--ink); font-size: 13px; font-weight: 500; }
.pf_v8 .pf8_mine_cta:hover:not(:disabled) { background: color-mix(in srgb, var(--have) 14%, var(--card)); }
.pf_v8 .pf8_mine_cta.is_calm { border-color: var(--line2); background: var(--card); color: var(--ink2); font-weight: 400; }
.pf_v8 .pf8_btn.pf8_sm { height: 30px; padding: 0 12px; border-radius: 15px; font-size: 12.5px; }
.pf_v8 .pf8_upd_head { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 14px 20px; margin-top: 10px; }
.pf_v8 .pf8_upd_head h1 { font: 400 clamp(24px, 3.6cqw, 34px)/1.35 var(--serif); }
.pf_v8 .pf8_upd_meta { margin-top: 6px; font-size: 13px; color: var(--ink3); display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; }
.pf_v8 .pf8_upd_meta code { font: 500 12px var(--mono); color: var(--ink2); }
.pf_v8 .pf8_banner_row { margin-top: 18px; padding: 12px 16px; border-radius: 14px; border: 1px solid color-mix(in srgb, var(--build) 42%, var(--line)); background: color-mix(in srgb, var(--build) 7%, var(--card)); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 16px; font-size: 13px; color: var(--ink2); }
.pf_v8 .pf8_banner_row strong { color: var(--ink); font-weight: 500; }
.pf_v8 .pf8_banner_actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.pf_v8 .pf8_toolbar { margin-top: 20px; padding: 14px 0; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 16px; }
.pf_v8 .pf8_toolbar_left, .pf_v8 .pf8_toolbar_right { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.pf_v8 .pf8_auto_pill { display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; border-radius: 999px; border: 1px solid var(--line2); background: var(--card); font-size: 12.5px; color: var(--ink2); }
.pf_v8 .pf8_auto_pill:hover { background: var(--hover); color: var(--ink); }
.pf_v8 .pf8_auto_dot { width: 7px; height: 7px; border-radius: 50%; background: var(--ink4); }
.pf_v8 .pf8_auto_dot.is_on { background: var(--ok); }
.pf_v8 .pf8_progress_box { margin-top: 18px; padding: 16px 18px; border-radius: 16px; border: 1px solid var(--line2); background: var(--card); }
.pf_v8 .pf8_progress_top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 16px; font-size: 13.5px; }
.pf_v8 .pf8_progress_track { margin-top: 10px; height: 6px; border-radius: 999px; background: var(--subtle); overflow: hidden; }
.pf_v8 .pf8_progress_fill { height: 100%; background: var(--have); transition: width .25s var(--ease); }
.pf_v8 .pf8_progress_steps { display: flex; flex-wrap: wrap; gap: 6px 12px; margin-top: 10px; font-size: 12px; color: var(--ink3); }
.pf_v8 .pf8_progress_step.is_active { color: var(--have); font-weight: 500; }
.pf_v8 .pf8_progress_step.is_done { color: var(--ok); }
.pf_v8 .pf8_tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 20px; }
.pf_v8 .pf8_tab { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 13px; border-radius: 999px; border: 1px solid var(--line); color: var(--ink2); font-size: 13px; }
.pf_v8 .pf8_tab:hover { background: var(--hover); color: var(--ink); }
.pf_v8 .pf8_tab[aria-selected="true"] { background: var(--ink); border-color: var(--ink); color: var(--on-primary); }
.pf_v8 .pf8_tab_n { font-size: 11.5px; opacity: .78; font-variant-numeric: tabular-nums; }
.pf_v8 .pf8_upd_list { margin-top: 12px; border-top: 1px solid var(--line); }
.pf_v8 .pf8_upd_row { padding: 18px 0; border-bottom: 1px solid var(--line); display: grid; grid-template-columns: 24px minmax(0, 1fr) auto; gap: 10px 16px; align-items: start; }
.pf_v8 .pf8_upd_row.is_highlighted { background: color-mix(in srgb, var(--have) 6%, transparent); padding-left: 10px; padding-right: 10px; border-radius: 12px; }
.pf_v8 .pf8_upd_check { padding-top: 3px; }
.pf_v8 .pf8_upd_check input[type="checkbox"] { width: 16px; height: 16px; accent-color: var(--have); cursor: pointer; }
.pf_v8 .pf8_upd_check input[disabled] { cursor: not-allowed; opacity: .45; }
.pf_v8 .pf8_upd_main { min-width: 0; }
.pf_v8 .pf8_upd_title { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; }
.pf_v8 .pf8_upd_title b { font-size: 15px; font-weight: 600; }
.pf_v8 .pf8_upd_title code { font: 500 12.5px var(--mono); color: var(--ink3); overflow-wrap: anywhere; }
.pf_v8 .pf8_ver_line { margin-top: 4px; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; font-size: 13px; color: var(--ink2); font-variant-numeric: tabular-nums; }
.pf_v8 .pf8_ver_mono { font: 500 12.5px var(--mono); color: var(--ink); }
.pf_v8 .pf8_notes_box { margin-top: 10px; padding: 10px 13px; border-radius: 12px; background: var(--subtle); border: 1px solid var(--line); font-size: 13px; line-height: 1.65; color: var(--ink2); }
.pf_v8 .pf8_notes_head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 4px; font-size: 12px; color: var(--ink3); }
.pf_v8 .pf8_ai_brief { margin-top: 8px; padding: 9px 12px; border-radius: 10px; border-left: 2px solid var(--have); background: color-mix(in srgb, var(--have) 7%, var(--card)); font-size: 13px; color: var(--ink); }
.pf_v8 .pf8_ai_brief small { display: block; margin-top: 3px; font-size: 11.5px; color: var(--ink3); }
.pf_v8 .pf8_upd_actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; }
.pf_v8 .pf8_tag.is_have { border-color: color-mix(in srgb, var(--have) 42%, var(--line)); background: color-mix(in srgb, var(--have) 10%, var(--card)); color: var(--have); }
.pf_v8 .pf8_tag.is_build { border-color: color-mix(in srgb, var(--build) 42%, var(--line)); background: color-mix(in srgb, var(--build) 10%, var(--card)); color: var(--build); }
.pf_v8 .pf8_tag.is_ok { border-color: color-mix(in srgb, var(--ok) 42%, var(--line)); background: color-mix(in srgb, var(--ok) 10%, var(--card)); color: var(--ok); }
.pf_v8 .pf8_tag.is_err { border-color: color-mix(in srgb, var(--err) 42%, var(--line)); background: color-mix(in srgb, var(--err) 10%, var(--card)); color: var(--err); }
.pf_v8 .pf8_empty { padding: 36px 16px; text-align: center; color: var(--ink3); font-size: 14px; }
@container finder (max-width: 700px) {
  .pf_v8 .pf8_upd_row { grid-template-columns: 24px minmax(0, 1fr); }
  .pf_v8 .pf8_upd_actions { grid-column: 2; justify-content: flex-start; margin-top: 4px; }
}
dialog.pf8_dialog { margin: auto; border: 1px solid var(--line2); border-radius: 20px; background: var(--card); color: var(--ink); box-shadow: var(--f-modal-shadow); padding: 0; width: min(560px, calc(100vw - 24px)); max-height: min(86vh, 760px); overflow: auto; }
dialog.pf8_dialog::backdrop { background: rgba(15, 17, 21, .42); }
.pf8_dlg_head { padding: 20px 22px 14px; border-bottom: 1px solid var(--line); display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.pf8_dlg_head h2 { font: 400 20px/1.35 var(--serif); margin: 0; }
.pf8_dlg_body { padding: 18px 22px; display: grid; gap: 16px; font-size: 13.5px; }
.pf8_dlg_opt { display: flex; align-items: flex-start; gap: 10px; padding: 12px 14px; border-radius: 14px; border: 1px solid var(--line2); cursor: pointer; }
.pf8_dlg_opt.is_selected { border-color: var(--have); background: color-mix(in srgb, var(--have) 6%, var(--card)); }
.pf8_dlg_opt input { margin-top: 3px; accent-color: var(--have); }
.pf8_dlg_opt b { display: block; font-weight: 600; font-size: 14px; }
.pf8_dlg_opt small { display: block; margin-top: 2px; color: var(--ink3); font-size: 12.5px; line-height: 1.55; }
.pf8_trust_pills { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.pf8_trust_pill { display: inline-flex; align-items: center; gap: 5px; height: 28px; padding: 0 11px; border-radius: 999px; border: 1px solid var(--line2); font-size: 12px; color: var(--ink2); background: var(--bg); }
.pf8_trust_pill[aria-pressed="true"] { border-color: color-mix(in srgb, var(--ok) 50%, var(--line)); background: color-mix(in srgb, var(--ok) 12%, var(--card)); color: var(--ink); }
.pf8_guardrails { padding: 12px 14px; border-radius: 14px; background: var(--subtle); border: 1px solid var(--line); font-size: 12.5px; color: var(--ink2); display: grid; gap: 6px; }
.pf8_guardrails strong { color: var(--ink); font-size: 12.5px; }
.pf8_dlg_foot { padding: 14px 22px 18px; border-top: 1px solid var(--line); display: flex; justify-content: flex-end; gap: 8px; }

/* —— v0.16.0 绿标 1×2 两扣纯立体乐高 + 双模式输入条 + 三色首屏图例 + 点名更新卡 + 商店 A 六张白卡 + 循环合拢动效 —— */
.pf_v8 .pf8_mode_row { display: inline-flex; align-items: center; gap: 4px; margin-top: 18px; padding: 3px; border-radius: 999px; background: var(--subtle); border: 1px solid var(--line); }
.pf_v8 .pf8_mode_row + .pf8_ask { margin-top: 10px; }
.pf_v8 .pf8_mode_pill { height: 24px; padding: 0 11px; border-radius: 999px; font-size: 12px; color: var(--ink2); white-space: nowrap; }
.pf_v8 .pf8_mode_pill:hover { color: var(--ink); }
.pf_v8 .pf8_mode_pill.active { background: var(--card); color: var(--ink); font-weight: 600; box-shadow: 0 1px 2px rgba(0,0,0,.06); }

.pf_v8 .pf8_color_legend { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 18px; margin-top: 12px; font-size: 12px; line-height: 1.5; color: var(--ink3); }
.pf_v8 .pf8_legend_item { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
.pf_v8 .pf8_legend_item .pf8_pc { --h: 17px; margin: 0; vertical-align: middle; }

.pf_v8 .pf8_upd_card { background: var(--card); border: 1px solid var(--line); border-radius: 20px; padding: 16px 18px 14px; box-shadow: var(--f-shadow); }
.pf_v8 .pf8_upd_card_hd { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 9px; }
.pf_v8 .pf8_upd_card_hd b { font-size: 13.5px; font-weight: 600; color: var(--ink); }
.pf_v8 .pf8_upd_card_hd span { font-size: 12px; color: var(--have); font-weight: 550; }
.pf_v8 .pf8_upd_card_hd span.is_calm { color: var(--ink3); font-weight: 400; }
.pf_v8 .pf8_meter { display: flex; gap: 3px; height: 6px; border-radius: 999px; overflow: hidden; background: var(--subtle); margin-bottom: 11px; }
.pf_v8 .pf8_meter span { height: 100%; border-radius: 999px; }
.pf_v8 .pf8_meter .m-ok { background: var(--ok); }
.pf_v8 .pf8_meter .m-have { background: var(--have); }
.pf_v8 .pf8_meter .m-build { background: var(--build); }
.pf_v8 .pf8_upd_mini_list { display: grid; gap: 6px; margin-bottom: 10px; }
.pf_v8 .pf8_upd_mini_row { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; font-size: 12.5px; color: var(--ink2); padding: 2px 4px; margin-inline: -4px; border-radius: 8px; text-align: left; }
.pf_v8 .pf8_upd_mini_row:hover { background: var(--hover); color: var(--ink); }
.pf_v8 .pf8_upd_mini_name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pf_v8 .pf8_upd_mini_row .dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; margin-right: 6px; background: var(--have); flex: none; vertical-align: 1px; }
.pf_v8 .pf8_upd_mini_row .dot.build { background: var(--build); }
.pf_v8 .pf8_upd_mini_row .ver { font-size: 11.5px; color: var(--have); white-space: nowrap; flex: none; }
.pf_v8 .pf8_upd_calm_note { margin: 0 0 10px; font-size: 12px; line-height: 1.55; color: var(--ink3); }

.pf_v8 .pf8_g_iso { height: 76px; display: flex; align-items: flex-end; justify-content: flex-start; margin-bottom: 4px; }
.pf_v8 .pf8_idea .pf8_g_iso .pf8_pc { margin: 0; }
.pf_v8 .pf8_cats_grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 14px; }
@container finder (max-width: 600px) { .pf_v8 .pf8_cats_grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.pf_v8 .pf8_cat_card { padding: 15px 17px; border-radius: 16px; border: 1px solid var(--line); background: var(--card); display: flex; flex-direction: column; gap: 5px; text-align: left; width: 100%; transition: border-color .15s var(--ease), transform .15s var(--ease); }
.pf_v8 .pf8_cat_card:hover:not(:disabled) { border-color: var(--ink3); transform: translateY(-1px); }
.pf_v8 .pf8_cat_top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.pf_v8 .pf8_cat_top b { font-size: 14px; font-weight: 600; color: var(--ink); }
.pf_v8 .pf8_cat_top span { font-size: 12px; color: var(--ink3); white-space: nowrap; }
.pf_v8 .pf8_cat_desc { font-size: 12.5px; color: var(--ink2); line-height: 1.45; }

.pf_v8 .pf8_plan_hero { display: flex; align-items: center; justify-content: space-between; gap: 20px; }
.pf_v8 .pf8_plan_hero_l { flex: 1 1 0; min-width: 0; }
.pf_v8 .pf8_plan_iso_box { flex: none; display: flex; align-items: center; justify-content: center; padding: 12px 16px; border-radius: 18px; background: var(--subtle); border: 1px solid var(--line); }
.pf_v8 .pf8_plan_iso_box .pf8_iso_stack { width: auto; height: auto; margin: 0; }
@container finder (max-width: 600px) { .pf_v8 .pf8_plan_hero { flex-direction: column; align-items: flex-start; } .pf_v8 .pf8_card:has(.pf8_turn) .pf8_plan_iso_box { display: none; } }
.pf_v8 .pf8_blk_top .pf8_blk_iso { --h: 20px; margin: 0; }
.pf_v8 .pf8_rej_sym { color: var(--ink3); font-size: 13px; text-align: center; }
/* Override client-style .pf_root textarea { min-height: 94px } so the merged home bar stays sleek */
.pf_v8 .pf8_ask textarea { min-height: 40px; height: 40px; }
.pf_v8 .pf8_sec > .pf8_oppcard { max-width: 100%; }

@keyframes pf8IsoSnapTop {
  0%, 14% { transform: translateY(0); }
  42%, 64% { transform: translateY(var(--snap-dy, 14px)); }
  90%, 100% { transform: translateY(0); }
}
@keyframes pf8IsoSnapMid {
  0%, 14% { transform: translateY(0); }
  42%, 64% { transform: translateY(var(--snap-mid-dy, 4px)); }
  90%, 100% { transform: translateY(0); }
}
@keyframes pf8IsoShadow {
  0%, 14% { transform: scale(0.95); opacity: 0.72; }
  42%, 64% { transform: scale(1.06); opacity: 1; }
  90%, 100% { transform: scale(0.95); opacity: 0.72; }
}
.pf_v8 .iso-loop-top { animation: pf8IsoSnapTop 4.6s cubic-bezier(0.45, 0.05, 0.25, 1) infinite; }
.pf_v8 .iso-loop-mid { animation: pf8IsoSnapMid 4.6s cubic-bezier(0.45, 0.05, 0.25, 1) infinite; }
.pf_v8 .iso-loop-shadow { transform-origin: center; transform-box: fill-box; animation: pf8IsoShadow 4.6s cubic-bezier(0.45, 0.05, 0.25, 1) infinite; }
@media (prefers-reduced-motion: reduce) {
  .pf_v8 .iso-loop-top, .pf_v8 .iso-loop-mid, .pf_v8 .iso-loop-shadow { animation: none; }
}

/* —— v0.18.0 单主角一屏决策卡、四维结构化变更条、三拍诚实等待态与窄窗安全区 —— */
.pf_root.pf_v2:has(.pf8_planwrap) > .pf_inner { padding-top: 8px; }
.pf_v8.pf8_findpage:has(.pf8_planwrap) .pf8_wrap { padding-top: 10px; padding-bottom: 20px; }
.pf_v8.pf8_findpage:has(.pf8_planwrap) .pf8_folds { margin-top: 12px; }

@container finder (max-width: 1120px) {
  .pf_root.pf_v2:not(:has(.pfv_result_grid)) > .pf_inner { padding-top: 46px; }
  .pf_root.pf_v2:not(:has(.pfv_result_grid)) .pf_v8 .pf8_wrap { padding-top: 6px; }
  .pf_root.pf_v2:has(.pfv_result_grid):has(> .pf_inner > :is(.pf_banner, .pf8_flowback)) > .pf_inner { padding-top: 46px; }
  .pf_root.pf_v2:has(.pfv_result_grid):has(> .pf_inner > :is(.pf_banner, .pf8_flowback)) .pf_v8.pf8_findpage .pf8_wrap { padding-top: 10px; }
}

.pf_v8.pf8_findpage:has(.pfv_result_grid) .pf8_top,
.pf_v8.pf8_findpage:has(.pf8_planwrap) .pf8_top { margin-bottom: 8px; }
.pf_v8 .pf8_card:has(.pf8_protagonist) { padding: 14px 22px 12px; border-radius: 20px; }
@container finder (max-width: 1080px) and (min-width: 701px) {
  .pf_v8.pf8_findpage:has(.pf8_planwrap) .pf8_wrap { padding-inline: 24px; }
}
@container finder (max-width: 700px) {
  .pf_v8 .pf8_card:has(.pf8_protagonist) { padding: 14px 15px 12px; border-radius: 18px; }
}

.pf_v8 .pf8_protagonist { position: relative; transition: opacity .18s var(--ease); }
.pf_v8 .pf8_protagonist.is_stale_preview,
.pf_v8 .pf8_protagonist.is-stale-preview { opacity: .56; }
.pf_v8 .pf8_stale_pill { display: inline-flex; align-items: center; gap: 6px; margin-bottom: 8px; padding: 2px 9px; border-radius: 999px; border: 1px solid color-mix(in srgb, var(--have) 42%, var(--line2)); background: color-mix(in srgb, var(--have) 10%, var(--card)); color: var(--ink); font-size: 11.5px; font-weight: 500; }

/* Zone [A]: 目标、生效约束与顺序版本号切换器 */
.pf_v8 .pf8_goal_bar { display: flex; align-items: flex-start; justify-content: space-between; gap: 6px 12px; padding-bottom: 8px; margin-bottom: 9px; border-bottom: 1px solid var(--line); flex-wrap: wrap; }
.pf_v8 .pf8_goal_main { flex: 1 1 320px; min-width: 0; display: grid; gap: 3px; }
.pf_v8 .pf8_goal_bar .pf8_q { margin: 0; font-size: 12px; line-height: 1.45; color: var(--ink3); }
.pf_v8 .pf8_goal_origin { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pf_v8 .pf8_goal_active { color: var(--ink2); font-size: 12.5px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.pf_v8 .pf8_goal_active b { color: var(--ink); font-weight: 500; }
.pf_v8 .pf8_goal_kicker { display: inline-block; margin-right: 6px; padding: 1px 6px; border-radius: 5px; background: var(--subtle); color: var(--ink3); font-size: 11px; font-weight: 500; vertical-align: baseline; }
.pf_v8 .pf8_goal_chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 1px; }
.pf_v8 .pf8_cchip { display: inline-flex; align-items: center; min-height: 19px; padding: 0 7px; border-radius: 999px; border: 1px solid var(--line2); background: var(--subtle); color: var(--ink2); font-size: 11px; line-height: 1.3; }
.pf_v8 .pf8_goal_ver { flex: none; display: flex; align-items: center; }
.pf_v8 .pf8_ver_select_wrap { display: inline-flex; align-items: center; }
.pf_v8 .pf8_ver_select { height: 24px; padding: 0 9px; border-radius: 999px; border: 1px solid var(--line2); background: var(--subtle); color: var(--ink2); font: 500 11.5px/1 var(--sans); cursor: pointer; width: auto; max-width: 210px; }
.pf_v8 .pf8_ver_select:hover:not(:disabled) { border-color: var(--ink3); color: var(--ink); }
.pf_v8 .pf8_ver_pill { display: inline-flex; align-items: center; height: 22px; padding: 0 8px; border-radius: 999px; border: 1px solid var(--line); background: var(--subtle); color: var(--ink3); font: 500 11px/1 var(--sans); font-variant-numeric: tabular-nums; }

/* Zone [B]: 均衡排版主结论、单次静止立体乐高与四维结构化变更条 */
.pf_v8 .pf8_card:has(.pf8_protagonist) .pf8_plan_hero { gap: 14px; align-items: center; }
.pf_v8 .pf8_card:has(.pf8_protagonist) .pf8_verdict { font: 400 clamp(20px, 2.35cqw, 24px)/1.32 var(--serif); letter-spacing: .01em; text-wrap: balance; line-break: strict; word-break: normal; overflow-wrap: break-word; }
.pf_v8 .pf8_card:has(.pf8_protagonist) .pf8_why,
.pf_v8 .pf8_card:has(.pf8_protagonist) .pf8_plan_parts { margin-top: 2px; font-size: 12.5px; line-height: 1.42; color: var(--ink2); max-width: 52em; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.pf_v8 .pf8_card:has(.pf8_protagonist) .pf8_plan_iso_box { padding: 5px 9px; border-radius: 12px; }
.pf_v8 .pf8_card:has(.pf8_protagonist) .pf8_plan_iso_box .pf8_iso_stack { max-height: 50px; width: auto; }

.pf_v8 .pf8_protagonist .pf8_diff { display: grid; gap: 4px; margin: 8px 0 0; padding: 7px 11px; border-radius: 0 10px 10px 0; border-left: 3px solid var(--have); background: color-mix(in srgb, var(--have) 6%, var(--subtle)); font-size: 12px; line-height: 1.45; }
.pf_v8 .pf8_protagonist .pf8_diff.is_pending_verify { border-left-color: var(--build); background: color-mix(in srgb, var(--build) 8%, var(--subtle)); }
.pf_v8 .pf8_diff_head { display: flex; align-items: baseline; justify-content: space-between; gap: 4px 12px; flex-wrap: wrap; }
.pf_v8 .pf8_diff_title_wrap { display: flex; align-items: baseline; gap: 6px 8px; flex-wrap: wrap; min-width: 0; }
.pf_v8 .pf8_diff_head strong { font-size: 12.5px; font-weight: 600; color: var(--ink); }
.pf_v8 .pf8_diff_trigger { font-size: 11.5px; color: var(--ink2); }
.pf_v8 .pf8_diff_undo { flex: none; font-size: 11.5px; }
.pf_v8 .pf8_diff_chips { display: flex; flex-wrap: wrap; gap: 4px; }
.pf_v8 .pf8_dchip { display: inline-flex; align-items: center; min-height: 19px; padding: 0 7px; border-radius: 999px; font-size: 11px; line-height: 1.3; border: 1px solid var(--line2); background: var(--card); color: var(--ink2); }
.pf_v8 .pf8_dchip.is_kept { border-color: color-mix(in srgb, var(--ok) 42%, var(--line)); background: color-mix(in srgb, var(--ok) 9%, var(--card)); color: color-mix(in srgb, var(--ok) 86%, var(--ink)); }
.pf_v8 .pf8_dchip.is_added,
.pf_v8 .pf8_dchip.is_cap_add { border-color: color-mix(in srgb, var(--have) 46%, var(--line)); background: color-mix(in srgb, var(--have) 10%, var(--card)); color: color-mix(in srgb, var(--have) 88%, var(--ink)); }
.pf_v8 .pf8_dchip.is_gap_add { border-color: color-mix(in srgb, var(--build) 62%, var(--line)); background: color-mix(in srgb, var(--build) 11%, var(--card)); color: color-mix(in srgb, var(--build) 84%, var(--ink)); }
.pf_v8 .pf8_dchip.is_removed,
.pf_v8 .pf8_dchip.is_gap_rem,
.pf_v8 .pf8_dchip.is_cap_rem { border-style: dashed; color: var(--ink3); background: var(--subtle); }
.pf_v8 .pf8_protagonist .pf8_compare { display: flex; flex-wrap: wrap; gap: 2px 16px; font-size: 12px; line-height: 1.42; }
.pf_v8 .pf8_protagonist .pf8_compare > span { display: inline-flex; align-items: baseline; gap: 6px; min-width: 0; }
.pf_v8 .pf8_compare b,
.pf_v8 .pf8_protagonist .pf8_compare > span > b { white-space: nowrap; flex-shrink: 0; }
.pf_v8 .pf8_diff_constraints { display: flex; flex-wrap: wrap; gap: 2px 10px; font-size: 11.5px; color: var(--ink2); }
.pf_v8 .pf8_dc_rem { color: color-mix(in srgb, var(--build) 82%, var(--ink)); font-weight: 500; }
.pf_v8 .pf8_dc_add { color: color-mix(in srgb, var(--have) 86%, var(--ink)); font-weight: 500; }
.pf_v8 .pf8_dc_kept { color: var(--ink3); }
.pf_v8 .pf8_diff_mixed_reply { padding-top: 3px; border-top: 1px dashed var(--line2); font-size: 12px; color: var(--ink); }

.pf_v8 .pf8_restore_bar { display: flex; align-items: baseline; justify-content: space-between; gap: 6px 14px; flex-wrap: wrap; margin: 8px 0 0; padding: 6px 11px; border-radius: 0 10px 10px 0; border-left: 2.5px solid var(--ink3); background: var(--subtle); font-size: 12px; color: var(--ink2); }
.pf_v8 .pf8_restore_main { display: flex; align-items: baseline; gap: 6px 8px; flex-wrap: wrap; min-width: 0; }
.pf_v8 .pf8_restore_main strong { color: var(--ink); font-weight: 600; }
.pf_v8 .pf8_restore_main small { color: var(--ink3); font-size: 11.5px; }
.pf_v8 .pf8_restore_acts { display: flex; align-items: center; gap: 10px; flex: none; }

/* Zone [C]: 积木组成（亮色高对比虚线琥珀框）、3-4 步怎么做与真实前提 */
.pf_v8 .pf8_card:has(.pf8_protagonist) .pf8_fit_wrap { margin-top: 8px; }
.pf_v8 .pf8_card:has(.pf8_protagonist) .pf8_blk { padding: 7px 11px; border-radius: 12px; gap: 1px; }
.pf_v8 .pf8_blk.build { background: color-mix(in srgb, var(--build) 9%, var(--card)); border: 1.5px dashed color-mix(in srgb, var(--build) 82%, var(--ink)); }
.pf_v8 .pf8_blk.build .pf8_bstat,
.pf_v8 .pf8_blk.build code { color: color-mix(in srgb, var(--build) 82%, var(--ink)); }
.pf_v8 .pf8_blk_alias { display: block; font-size: 11.5px; font-weight: 500; color: var(--ink); }
.pf_v8 .pf8_card:has(.pf8_protagonist) .pf8_blk code { font-size: 13px; line-height: 1.32; }
.pf_v8 .pf8_card:has(.pf8_protagonist) .pf8_blk span { font-size: 12px; line-height: 1.36; }
.pf_v8 .pf8_card:has(.pf8_protagonist) .pf8_blk_note { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.pf_v8 .pf8_card:has(.pf8_protagonist) .pf8_blk .pf8_blk_ver { font-size: 11px; }

.pf_v8 .pf8_how_box { margin-top: 7px; padding: 5px 10px; border-radius: 10px; border: 1px solid var(--line); background: var(--subtle); display: grid; gap: 2px; }
.pf_v8 .pf8_sec_kicker { font-size: 11px; font-weight: 600; color: var(--ink3); line-height: 1.25; }
.pf_v8 .pf8_how_list { counter-reset: pf8how; display: grid; gap: 2px; }
.pf_v8 .pf8_how_list li { counter-increment: pf8how; display: grid; grid-template-columns: max-content minmax(0, 1fr); align-items: baseline; column-gap: 6px; font-size: 12px; line-height: 1.4; color: var(--ink); }
.pf_v8 .pf8_how_list li::before { content: counter(pf8how) "."; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--ink3); }
.pf_v8 .pf8_how_main { min-width: 0; }
.pf_v8 .pf8_how_owner { display: inline-block; margin-left: 6px; vertical-align: baseline; font-style: normal; font-size: 10.5px; line-height: 1.35; padding: 0 6px; border-radius: 999px; border: 1px solid var(--line2); color: var(--ink3); background: var(--card); white-space: nowrap; }
.pf_v8 .pf8_how_owner.is_have { border-color: color-mix(in srgb, var(--have) 42%, var(--line)); color: color-mix(in srgb, var(--have) 86%, var(--ink)); }
.pf_v8 .pf8_how_owner.is_build { border-color: color-mix(in srgb, var(--build) 55%, var(--line)); color: color-mix(in srgb, var(--build) 82%, var(--ink)); }

.pf_v8 .pf8_caveat_box { margin-top: 6px; padding: 4px 10px; border-left: 2px solid var(--build); background: color-mix(in srgb, var(--build) 6%, var(--card)); border-radius: 0 8px 8px 0; display: flex; align-items: baseline; gap: 6px 8px; flex-wrap: wrap; }
.pf_v8 .pf8_caveat_box .pf8_sec_kicker { color: color-mix(in srgb, var(--build) 82%, var(--ink)); flex: none; }
.pf_v8 .pf8_caveat_list { display: grid; gap: 1px; flex: 1 1 260px; min-width: 0; font-size: 12px; line-height: 1.42; color: var(--ink2); }

/* Zone [D]: 就地解答气泡、零跳动输入条、三拍诚实等待态与执行确认坞 */
.pf_v8 .pf8_card:has(.pf8_protagonist) .pf8_answer { margin: 8px 0 0; padding: 7px 11px; border-radius: 0 10px 10px 0; border-left: 3px solid var(--ink3); background: var(--subtle); font-size: 12.5px; line-height: 1.48; white-space: pre-wrap; }
.pf_v8 .pf8_answer_head { display: flex; align-items: center; justify-content: space-between; gap: 4px 10px; flex-wrap: wrap; margin-bottom: 2px; }
.pf_v8 .pf8_answer_badge { display: inline-flex; align-items: center; height: 18px; padding: 0 7px; border-radius: 999px; background: var(--card); border: 1px solid var(--line2); font-size: 11px; font-weight: 500; color: var(--ink2); }
.pf_v8 .pf8_answer_head .pf8_fine { margin: 0; }
.pf_v8 .pf8_answer_body { margin: 0; color: var(--ink); }
.pf_v8 .pf8_qa_history { margin-top: 4px; padding-top: 4px; border-top: 1px dashed var(--line2); font-size: 11.5px; }
.pf_v8 .pf8_qa_history > summary { cursor: pointer; color: var(--ink3); font-size: 11.5px; }
.pf_v8 .pf8_qa_history_list { margin-top: 4px; display: grid; gap: 4px; }
.pf_v8 .pf8_qa_history_item { padding-left: 8px; border-left: 2px solid var(--line2); }
.pf_v8 .pf8_qa_history_item .pf8_fine { margin: 0 0 1px; }

.pf_v8 .pf8_card:has(.pf8_protagonist) .pf8_turn { margin-top: 8px; }
.pf_v8 .pf8_card:has(.pf8_protagonist) .pf8_turn_field { padding: 5px 7px 5px 12px; border-radius: 11px; border-color: var(--line2); background: var(--subtle); }
.pf_v8 .pf8_card:has(.pf8_protagonist) .pf8_turn_field textarea { font-size: 13.5px; line-height: 1.5; min-height: 24px; }
.pf_v8 .pf8_turn_submit { height: 28px; padding: 0 12px; border-radius: 14px; font-weight: 500; }
.pf_v8 .pf8_turn_submit:not(:disabled) { background: var(--primary); border-color: var(--primary); color: var(--on-primary); }

@keyframes pf8PulseDot {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: .38; transform: scale(.86); }
}
.pf_v8 .pf8_turn_status { border-radius: 0 10px 10px 0; padding: 8px 12px; align-items: flex-start; gap: 10px; }
.pf_v8 .pf8_turn_status_main { display: grid; gap: 3px; flex: 1 1 auto; min-width: 0; }
.pf_v8 .pf8_turn_status_line { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; font-size: 13px; }
.pf_v8 .pf8_pulse_dot { width: 8px; height: 8px; border-radius: 50%; background: var(--have); flex: none; animation: pf8PulseDot 1.35s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .pf_v8 .pf8_pulse_dot { animation: none; } }
.pf_v8 .pf8_beat1_receipt { display: grid; gap: 1px; padding: 4px 8px; border-radius: 7px; background: var(--card); border: 1px solid var(--line); font-size: 12px; color: var(--ink2); }
.pf_v8 .pf8_beat1_receipt b { color: var(--ink); font-weight: 500; }
.pf_v8 .pf8_beat1_receipt small { color: var(--ink3); font-size: 11px; }
.pf_v8 .pf8_beat1_events { display: flex; flex-wrap: wrap; gap: 3px 10px; font-size: 11.5px; color: var(--ink3); }
.pf_v8 .pf8_beat1_events li::before { content: "· "; }
.pf_v8 .pf8_turn_quote { font-size: 11.5px; color: var(--ink3); }

.pf_v8 .pf8_dock_footer { margin-top: 8px; display: grid; gap: 6px; }
.pf_v8 .pf8_dock_status { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; padding: 8px 12px; border-radius: 0 10px 10px 0; border-left: 3px solid var(--build); background: color-mix(in srgb, var(--build) 8%, var(--subtle)); font-size: 12.5px; line-height: 1.48; }
.pf_v8 .pf8_dock_status_main { display: grid; gap: 3px; flex: 1 1 auto; min-width: 0; }
.pf_v8 .pf8_dock_status .pf8_pulse_dot { background: var(--build); }
.pf_v8 .pf8_dock_stop,
.pf_v8 .pf8_dock_retry { flex: none; background: var(--card); }
.pf_v8 .pf8_dock_error { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 8px 12px; border-radius: 0 10px 10px 0; border-left: 3px solid var(--err); background: color-mix(in srgb, var(--err) 7%, var(--card)); font-size: 12.5px; line-height: 1.5; color: var(--ink); }
.pf_v8 .pf8_dock_error_msg { flex: 1 1 240px; min-width: 0; overflow-wrap: anywhere; }
.pf_v8 .pf8_dock_notice { margin: 0; padding: 5px 10px; border-radius: 0 8px 8px 0; border-left: 2.5px solid var(--ink3); background: var(--subtle); color: var(--ink2); }
.pf_v8 .pf8_acts_row { display: flex; align-items: center; justify-content: space-between; gap: 6px 12px; flex-wrap: wrap; }
.pf_v8 .pf8_dock_footer .pf8_acts { margin-top: 0; gap: 8px; }
.pf_v8 .pf8_dock_footer .pf8_btn.pf8_big { height: 35px; border-radius: 18px; padding: 0 17px; font-size: 13.5px; }
.pf_v8 .pf8_act_quiet { font-size: 12px; color: var(--ink3); }
.pf_v8 .pf8_dock_footer .pf8_next { margin-top: 0; font-size: 12px; line-height: 1.45; }
.pf_v8 .pf8_save_strip.is_compact { margin-top: 0; padding: 4px 9px; border-left-width: 2px; border-radius: 0 8px 8px 0; font-size: 11.5px; flex: 0 1 auto; }
.pf_v8 .pf8_save_strip.is_compact .pf8_save_headline { font-size: 12px; font-weight: 500; gap: 5px; }
.pf_v8 .pf8_save_strip.is_compact .pf8_save_headline .pf8_pc { --h: 15px; margin: 1px 0 0; }
.pf_v8 .pf8_save_strip.is_compact .pf8_save_badge { height: 18px; font-size: 10.5px; padding: 0 6px; }

/* 单一出处与候选折叠区 + 紧致署名行 */
.pf_v8 .pf8_prov_fold { margin-top: 8px; padding-top: 7px; border-top: 1px solid var(--line); }
.pf_v8 .pf8_prov_fold > summary { font-size: 12px; color: var(--ink3); min-height: 22px; }
.pf_v8 .pf8_prov_body { display: grid; gap: 8px; }
.pf_v8 .pf8_prov_body .pf8_plan_reason { margin: 0; font-size: 13px; line-height: 1.6; }
.pf_v8 .pf8_prov_body .pf8_funnel { margin-top: 0; }
.pf_v8 .pf8_rej_block > .pf8_fine { margin: 0 0 4px; }
.pf_v8 .pf8_prov_extras { display: grid; gap: 8px; padding-top: 8px; border-top: 1px dashed var(--line); }
.pf_v8 .pf8_prov_extras :is(.pf_coverage, .pf_task_history, .pf_candidate, .pf_install, .pf_section) { border: 0; border-top: 1px solid var(--line); border-radius: 0; padding: 10px 0 0; margin: 6px 0 0; background: transparent; box-shadow: none; }
.pf_v8 .pf8_folded_health { margin: 0; color: var(--ink3); }
.pf_v8 .pf8_card:has(.pf8_protagonist) .pf8_sign { margin-top: 7px; padding-top: 7px; font-size: 11.5px; }

/* 执行确认弹窗：人类可读摘要 + 技术来源折叠 */
dialog.pf_modal:not(.pf_modal_ledger) { width: min(500px, calc(100vw - 32px)); }
.pf_modal_fact_summary { font-size: 13px; color: var(--ink); line-height: 1.55; }
.pf_modal_fact_more { margin-top: 3px; font-size: 12px; }
.pf_modal_fact_more > summary { cursor: pointer; color: var(--ink3); font-size: 11.5px; list-style: none; display: inline-flex; align-items: center; gap: 4px; min-height: 20px; }
.pf_modal_fact_more > summary::-webkit-details-marker { display: none; }
.pf_modal_fact_more > summary::before { content: ""; display: inline-block; width: 0; height: 0; border-left: 4px solid currentColor; border-top: 3px solid transparent; border-bottom: 3px solid transparent; }
.pf_modal_fact_more[open] > summary::before { border-left: 3px solid transparent; border-right: 3px solid transparent; border-top: 4px solid currentColor; border-bottom: 0; }
.pf_modal_fact_code { margin: 4px 0 0; padding: 6px 9px; border-radius: 8px; border: 1px solid var(--line); background: var(--card); font: 11.5px/1.55 var(--mono); color: var(--ink2); white-space: pre-wrap; overflow-wrap: anywhere; }


`;
