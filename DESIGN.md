# 发现好插件 (`@oxmumu3/dsh-plugin-finder`) Design Contract (`DESIGN.md`)

> Single source of truth for `@oxmumu3/dsh-plugin-finder` (`src/*`). Read before modifying views, CSS, or Lego SVGs.

## 1. Visual Identity & Mode
- **Surface Mode**: `Operate` (Calm DSH host workbench with pure-3D `1x2` two-stud Lego blocks as the single visual signature).
- **Host Inheritance**: Zero standalone dark/light theme hacks; inherit `--dsw-alias-*` CSS variables through `v8TokensCss` so official Light & Dark themes match 1:1.

## 2. Locked Tokens & 3-Color Semantic Contract (`No Raw Hex Outside v8-tokens.js`)
- **Token Source**: `src/v8-tokens.js` (`v8TokensCss`, `v8DarkFallbackCss`; `v8HostDarkCss` is offline screenshot-only, never bundled).
- **Locked Semantic Variables (`:where(.pf_root, .pf_v8)`)**:
  - **Surfaces**: `--bg` (`--dsw-alias-bg-base`), `--subtle` (`bg-layer-1`), `--card` (`bg-layer-2`), `--line`, `--line2`, `--hover`.
  - **Ink**: `--ink`, `--ink2`, `--ink3`, `--ink4`, `--primary`, `--on-primary`.
  - **Immutable 3-Color Lego Grammar**: `--have` (Cobalt Blue: reuse existing), `--build` (Warm Amber: bridge remaining gap in creator mode), `--ok` (Jade Green: verified delivery / token savings).
- **Rule**: UI styles in `src/v8-style.js` and view builders MUST reference these CSS vars (zero raw hex `#...` in feature views or `v8-style.js`).

## 3. Typography & CJK Floor
- **Fonts**: `--sans` (`--dsw-font-family`, `PingFang SC`) + `tabular-nums` for metrics; `--serif` (`Songti SC` / `STSong`) for editorial title accents; `--mono` **only** for CLI commands/logs (`S4`).
- **CJK Rules**: Body line-height `>= 1.55`; **zero** `text-transform: uppercase` on CJK headings or eyebrows (`S1`), **zero** defensive words like `账本与算法`.

## 4. Existing Component Inventory (`Reuse First — Do Not Reinvent`)
| Surface / Role | Existing Component (`Symbol`) | Source File | Allowed Extension |
| :--- | :--- | :--- | :--- |
| **3D 1x2 Lego Blocks** | `createLego`, `createIsoStack`, `legoGeometry` | `src/v8-lego.js` | `--have` / `--build` / `--ok` only |
| **Home / Plan / History** | `createHomeView`, `createPlanSurface`, `createHistoryView` | `src/v8-{home,plan,history}-view.js` | Single ask box + 6 store cards |
| **Updates & Store** | `createUpdatesView`, `createCommunityView`, `renderPluginDetailView` | `src/{updates,community,plugin-detail}-view.js` | Use `clamp()` / token buttons |
| **Opportunities & Exp** | `renderOpportunityCard`, `createExperienceView` | `src/{opportunity,experience}-view.js` | Minimal status labels |
| **Dialogs & Menus** | `createMoreMenu`, `createConfirmDialog`, `createTokenLedgerDialog` | `src/v8-menu.js` | Native `<dialog closedby="any">` |

## 5. Do / Don't & Guardrails
- **Do**: Keep honest token-savings counters (`累计已省约 XX 万 Token ›`); keep real update availability badges (`canRecheckPluginSource`); preserve `v8-style.js` overrides protecting `.pf8_iso_stack` & `.pf8_ask`.
- **Don't**: Never put decorative colored status dots in static rows (`S3`); never write `"点任一白卡"` when dark mode exists (`S2`); never add instructional disabled buttons (`S7`).

```json design-guard
{
  "version": 1,
  "project": "dsh-plugin-finder",
  "tokenFiles": ["src/v8-tokens.js"],
  "forbidRawHex": {
    "enabled": true,
    "severity": "Medium",
    "excludeFiles": ["dist/**", "test/**", "scripts/**", "catalog/**", "icon.svg", "src/brand-mark.js", "src/v8-lego.js"],
    "allowPatterns": ["transparent", "currentColor"]
  },
  "forbidPatterns": [
    {
      "id": "PF-GUARD-01",
      "smell": "S2",
      "severity": "High",
      "pattern": "账本与算法|白卡|白色卡片",
      "flags": "g",
      "message": "Finder copy invariant: avoid defensive '账本与算法' phrasing and light-only '白卡' copy"
    },
    {
      "id": "PF-GUARD-02",
      "smell": "S1",
      "severity": "High",
      "pattern": "text-transform:\\s*uppercase",
      "flags": "i",
      "message": "Avoid uppercase CSS transform on CJK eyebrows and section labels"
    }
  ]
}
```
