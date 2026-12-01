# Antigravity TokenPanel — Cyberpunk Token Analytics HUD

[简体中文](README.md) | **English**

> Repository: `antigravity-tokenpanel` · Internal Plugin ID: `cyber-token-analytics`

[![License: MIT](https://img.shields.io/badge/License-MIT-00f0ff.svg)](LICENSE)
[![CI](https://github.com/zhanglitai007-lang/antigravity-tokenpanel/actions/workflows/ci.yml/badge.svg)](https://github.com/zhanglitai007-lang/antigravity-tokenpanel/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.4-34d399.svg)](https://nodejs.org/)
[![Antigravity MCP App](https://img.shields.io/badge/Antigravity-MCP%20App-ff2e93.svg)](https://github.com/zhanglitai007-lang/antigravity-tokenpanel)
[![Zero Dependency](https://img.shields.io/badge/Install-Zero%20Dependency-f59e0b.svg)](#30-second-zero-dependency-install)
[![M8ven Score](https://m8ven.ai/badge/mcp/zhanglitai007-lang-antigravity-tokenpanel-ga8t6h?v=d3ee34ee49f3a6148a6d6a02a6fb8b3a)](https://m8ven.ai/mcp/zhanglitai007-lang-antigravity-tokenpanel-ga8t6h?s=readme)

A cyberpunk-styled, **bilingual (`中文 / EN`)** native **MCP App** plugin for **Antigravity**. Using incremental, strictly read-only SQLite + Protobuf parsing, it turns your local desktop conversation logs into an interactive telemetry HUD—**without touching `app.asar`** and **without requiring `npm install`**.

---

## Live Preview

> Dark Neon HUD screenshots: real-time auto-polling, turn-by-turn cache-cliff diagnostics, 7×24 activity matrix, and 8-dimensional pivot analytics.

![HUD Overview, Period Comparison, and Turn-by-Turn Session Drilldown](assets/preview-overview.jpg)

![API Cost Estimation, 26-Week Heatmap, 7x24 Hourly Matrix, and Pivot Table](assets/preview-analytics.jpg)

---

## Key Features (`v1.1.0`)

- **Bilingual Switch (`中文 / EN`)**: Instant UI language switching persisted across sessions (`uiPrefs.lang`).
- **Cache Cliff & Anomaly Turn Diagnostics**:
  - Automatically detects **Cache Cliffs** (sudden drops in cache hit rate causing costly context rebuilds), **High-Cost Turns**, and **Slow Latency Turns** inside any session.
  - Highlights anomaly markers directly on the SVG turn chart and lets you filter or jump to offending turns in one click.
- **One-Click Cyber Coding Poster (`PNG`)**:
  - Renders a privacy-safe **3:4 (`1080×1440`)** cyberpunk telemetry card (KPIs, cache savings, top 3 models, 24h rhythm, scenario mix—zero local paths or titles leaked) ready for saving locally, downloading, or sharing.
- **Custom Date Range & Daily Budget Alerts**:
  - Pick any `From ~ To` date window in addition to presets (`Today / 7D / 30D / 90D / All`).
  - Set a daily USD budget cap to trigger neon amber (80%+) or magenta (100%+) top-banner alerts.
- **Cyberpunk HUD Experience**:
  - **Dark Neon / Daylight Cyber** themes, toggleable 30fps ambient pixel rain, and silent `30s / 60s` auto-refresh (skips re-rendering while typing in inputs).
- **5 Telemetry KPIs & Period Comparison**:
  - Weighted Tokens (clearly marked as heuristic estimate), Total/Net/Calls (`Measured`), Cache Hit Rate (`Measured`), Reference API Cost + Cache Savings, Peak Day, Scope, plus `Today vs Yesterday` & `7D vs Prev 7D` comparisons.
- **Time, Model & 8-Dim Pivot Analytics + Multi-Format Export**:
  - 26-week heatmap & 14-day trend, `7×24` matrix & 24h bars, Model / Quota Pool (`Gemini`, `Claude & GPT`, `Other`) & Scenario breakdowns, sortable/searchable 8-dimension pivot table, and `.md` / `.csv` (UTF-8 BOM) / `.json` / `.png` export.

---

## 30-Second Zero-Dependency Install

Pre-built single-file bundles (`dist/dashboard.html` and zero-dependency `dist/server.mjs`) are committed to the repo. Only **Node.js `>= 22.4`** (built-in `node:sqlite`) is required—**no `npm install` needed**.

### macOS / Linux

```bash
git clone https://github.com/zhanglitai007-lang/antigravity-tokenpanel.git ~/.gemini/config/plugins/antigravity-tokenpanel
```

### Windows (PowerShell)

```powershell
git clone https://github.com/zhanglitai007-lang/antigravity-tokenpanel.git "$env:USERPROFILE\.gemini\config\plugins\antigravity-tokenpanel"
```

### Without Git (Download & Extract ZIP)

1. Download `antigravity-tokenpanel-v1.1.0.zip` (or latest `.zip`) from [Latest Releases](https://github.com/zhanglitai007-lang/antigravity-tokenpanel/releases/latest).
2. Extract the `antigravity-tokenpanel` folder into your Antigravity plugins directory:
   - **Windows**: `%USERPROFILE%\.gemini\config\plugins\antigravity-tokenpanel`
   - **macOS / Linux**: `~/.gemini/config/plugins/antigravity-tokenpanel`
3. Refresh Customizations in Antigravity and enable **TOKEN 消耗查询** (or restart Antigravity).

- **Enable**: Refresh Plugins/Customizations in Antigravity and toggle on **TOKEN 消耗查询** (or restart Antigravity).
- **Open**: Click **TOKEN 消耗查询** in the left sidebar, the `+` menu in the right auxiliary pane, or ask the agent to open the Token Analytics dashboard.

---

## Privacy, Data Sources & Scope

1. **100% Local Read-Only, Zero Outbound Telemetry**: Reads only local desktop `conversations/*.db` (`gen_metadata`, `steps`) and `conversation_summaries.db`. Never modifies databases, never accesses credentials or account ledgers, and never uploads data anywhere.
2. **Local Persistence**: Custom pricing, FX rate, currency, language, daily budget, and auto-refresh preferences are stored under `~/.gemini/antigravity/plugin_data/cyber-token-analytics/pricing.json`; exports go to `.../reports/`.
3. **Why Official Cloud 5H / Weekly Quota `%` Is Excluded**: Server-side 5h/weekly quota percentages depend on private per-model billing weights and cross-device/CLI usage unavailable in local SQLite logs. This plugin intentionally focuses strictly on verifiable local telemetry and transparent estimates.

---

## MCP Resources & Tools

| Type | Name / URI | Visibility | Description |
| :--- | :--- | :--- | :--- |
| UI Resource | `ui://cyber-token-analytics/dashboard.html` | App | Interactive Cyberpunk MCP App dashboard |
| Tool | `open_token_analytics` | Model + App | Opens HUD and returns summary telemetry |
| Tool | `refresh_token_analytics` | App only | Scans local SQLite DBs on manual/auto refresh |
| Tool | `save_pricing_config` | App only | Persists pricing, FX, budget, `lang`, & refresh prefs |
| Tool | `get_session_turns` | App only | Fetches turn-by-turn tokens, TTFT, duration & tools |
| Tool | `export_token_report` | App only | Saves `.md` / `.csv` / `.json` / `.png` to `reports/` |

---

## Development, Build & Tests

```bash
git clone https://github.com/zhanglitai007-lang/antigravity-tokenpanel.git
cd antigravity-tokenpanel
npm install          # Use npm.cmd install on Windows PowerShell
node scripts/build.mjs
npm test
node scripts/verify.mjs
```

---

## License

MIT License — see [LICENSE](LICENSE).
