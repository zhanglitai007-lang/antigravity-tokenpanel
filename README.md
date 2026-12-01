# Antigravity TokenPanel — 赛博风格 TOKEN 消耗查询看板

**简体中文** | [English](README_EN.md)

> 仓库名称：`antigravity-tokenpanel` · 插件内部 ID：`cyber-token-analytics`

[![License: MIT](https://img.shields.io/badge/License-MIT-00f0ff.svg)](LICENSE)
[![CI](https://github.com/zhanglitai007-lang/antigravity-tokenpanel/actions/workflows/ci.yml/badge.svg)](https://github.com/zhanglitai007-lang/antigravity-tokenpanel/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.4-34d399.svg)](https://nodejs.org/)
[![Antigravity MCP App](https://img.shields.io/badge/Antigravity-MCP%20App-ff2e93.svg)](https://github.com/zhanglitai007-lang/antigravity-tokenpanel)
[![Zero Dependency](https://img.shields.io/badge/Install-Zero%20Dependency-f59e0b.svg)](#30-秒零依赖快速安装推荐)
[![M8ven Score](https://m8ven.ai/badge/mcp/zhanglitai007-lang-antigravity-tokenpanel-ga8t6h?v=d3ee34ee49f3a6148a6d6a02a6fb8b3a)](https://m8ven.ai/mcp/zhanglitai007-lang-antigravity-tokenpanel-ga8t6h?s=readme)

面向 **Antigravity** 的赛博朋克风格全中文原生 **MCP App** 插件。基于本机 SQLite 增量只读解析，直接呈现可交互的高质感遥测看板，无需修改客户端 `app.asar`，**克隆即用，无需 `npm install`**。

---

## 界面预览

> 霓虹暗夜主题实机截图：支持 30s/60s 自动静默轮询、单会话逐轮波形轨迹、7×24 时段矩阵与 8 维透视分析。

![HUD 遥测总览、周期环比与单会话逐轮轨迹](assets/preview-overview.jpg)

![API 费用精算、26 周贡献热力图、7×24 时段分布与多维透视表](assets/preview-analytics.jpg)

---

## 核心功能一览

- **中英双语一键切换（`v1.1.0` 新增）**：
  - 支持顶部 **`EN / 中文`** 实时切换全看板 UI 语言并持久化保存，仓库同步提供完整英文文档 [README_EN.md](README_EN.md)。
- **缓存断崖 & 异常烧币诊断（`v1.1.0` 新增）**：
  - 自动扫描单会话逐轮记录，精准揪出 **⚡ 缓存断崖**（上下文命中率骤降引发的高成本重建）、**🔥 高费峰值轮次** 与 **⏱ 慢响应轮次**，并在波形图高亮菱形标记，支持筛选与点击定位。
- **一键生成「赛博 AI 编程战报」PNG 长图（`v1.1.0` 新增）**：
  - 右上角 **`📸 战报图`** 一键渲染 `1080×1440`（3:4）赛博风高颜值总结长图（含核心 KPI、缓存节省、Top 3 模型、24 小时节律与场景分布，自动隐藏本地路径与会话标题），支持直接保存本机 PNG、下载或分享到小红书 / X。
- **自定义日期区间 & 每日预算告警（`v1.1.0` 新增）**：
  - 时间窗新增 **自定义起止日期**；可在配置抽屉设置 **每日预算告警上限 (USD)**，当日开销达 80% / 100% 时顶部自动亮起赛博预警横幅。
- **赛博 HUD 视觉与交互**：
  - Antigravity 渐变霓虹徽标与故障风标题，支持 **霓虹暗夜 / 极昼赛博** 双主题实时切换。
  - 30fps 雨夜像素流背景与顶部扫描光束，支持 **✦ 动效: 开 / 关** 一键切换。
  - 支持 **关 / 30s / 60s** 自动静默轮询刷新（在编辑单价/配置输入框时自动跳过重绘，不打断输入）。
- **5 项核心 KPI 遥测卡**：
  - `TOKEN_01` 主指标卡：支持切换 **加权等效**（明确标注「经验估算」）/ **总 Tokens** / **净新消耗** / **调用次数**（「实测」）。
  - `CACHE_02` 平均缓存命中率（「实测」）：展示总输入与思考（Thinking）Tokens。
  - `COST_03` API 预估费用（「参考估算」）：显示折算金额与缓存节省估算。
  - `PEAK_04` 活跃天数 & 峰值：统计窗口内活跃天数、峰值日期与平均响应耗时。
  - `SCOPE_05` 归因覆盖范围：统计主会话数、覆盖项目数及关联子 Agent 数。
- **周期环比对比（本地实测）**：
  - **今日 vs 昨日**、**近 7 天 vs 前 7 天** 双卡片对比，展示绝对变化与涨跌幅。
- **单会话逐轮明细下钻（100% 实测）**：
  - 支持顶部会话下拉选择器切换，或在多维透视表「按会话」视图中点击任意会话行直接跳转。
  - 提供单会话 5 项摘要（调用次数、总 Tokens、均耗时、平均 TTFT 首字延迟、估算费用）、**逐轮堆叠 Token 柱 + 耗时折线 SVG 组合图**，以及含输入/缓读/缓写/输出/思考、TTFT、总耗时与触发工具列表的逐轮明细表。
- **API 费用精算与订阅杠杆（参考估算）**：
  - 四项明细成本拆解（未缓存输入 / 缓存读取 / 缓存写入 / 输出与思考）、缓存节省金额估算、月订阅参考杠杆倍数对比。
  - 内置可折叠价格编辑器：支持 `¥ CNY` / `$ USD` 切换、自定义汇率、月订阅参考价与各模型百万 Token 单价，配置持久化保存至本机。
- **按日消耗记录与联动过滤**：
  - **26 周贡献热力图** 与 **近 14 天趋势柱图** 切换，点击任意日期可对全看板进行联动过滤。
- **时段分布分析（按小时）**：
  - 支持 **7×24 星期热力矩阵** 与 **24 小时柱状分布** 切换，统计高频时段与日间/夜间消耗特征。
- **按模型 / 配额池与按场景统计**：
  - 按模型或配额池（`Gemini`、`Claude & GPT`、`其他模型`）统计占比，支持点击联动过滤。
  - 按 5 类使用场景（工具执行、纯对话、子 Agent、规划思考、上下文压缩，基于本地规则推断并明确标注）分析消耗构成。
- **多维数据透视表**：
  - 支持 8 种维度切换：`按日期`、`按模型`、`按配额池`、`按场景`、`按项目`、`按会话`、`日期 × 模型`、`模型 × 场景`。
  - 支持 10 列点击排序、实时关键词检索、显示条数切换（Top 15 / Top 30 / 全部）及底部合计行。
- **多格式报告导出**：
  - 一键导出 **Markdown (`.md`)** 深度分析报告、**Excel 兼容 UTF-8 BOM CSV (`.csv`)** 明细表、**JSON (`.json`)** 结构化快照，以及 **3:4 赛博战报图 (`.png`)**，自动保存至本机插件数据目录并支持一键复制。

---

## 30 秒零依赖快速安装（推荐）

仓库内已预置单文件打包产物（`dist/dashboard.html` 与零依赖 `dist/server.mjs`），**无需执行 `npm install`**，仅需本地装有 **Node.js `>= 22.4`**（使用内置 `node:sqlite`）。

### Windows (PowerShell)

```powershell
git clone https://github.com/zhanglitai007-lang/antigravity-tokenpanel.git "$env:USERPROFILE\.gemini\config\plugins\antigravity-tokenpanel"
```

### macOS / Linux

```bash
git clone https://github.com/zhanglitai007-lang/antigravity-tokenpanel.git ~/.gemini/config/plugins/antigravity-tokenpanel
```

### 方式二：未安装 Git 的用户（下载 ZIP 解压即用）

1. 前往 [Releases 最新版本](https://github.com/zhanglitai007-lang/antigravity-tokenpanel/releases/latest) 下载 `antigravity-tokenpanel-v1.1.0.zip`（或最新 `.zip` 压缩包）。
2. 解压得到 `antigravity-tokenpanel` 文件夹，放到 Antigravity 插件目录：
   - **Windows**：`%USERPROFILE%\.gemini\config\plugins\antigravity-tokenpanel`
   - **macOS / Linux**：`~/.gemini/config/plugins/antigravity-tokenpanel`
3. 刷新 Antigravity 插件页启用 **TOKEN 消耗查询**（或重启 Antigravity）即可。

### 启用、更新与卸载

- **启用**：克隆完成后，在 Antigravity 的「插件 / 自定义设置」页面刷新并启用 **TOKEN 消耗查询**（若未立即显示，重启 Antigravity 即可）。
- **更新**：
  - Windows：`git -C "$env:USERPROFILE\.gemini\config\plugins\antigravity-tokenpanel" pull`
  - macOS / Linux：`git -C ~/.gemini/config/plugins/antigravity-tokenpanel pull`
- **卸载**：在插件管理页关闭/卸载，或直接删除上述 `antigravity-tokenpanel` 目录即可。

---

## 打开与使用方式

1. **左侧主边栏入口**：点击全局导航中的 **TOKEN 消耗查询**（`global` 入口）。
2. **右侧辅助栏入口**：点击辅助栏 `+` 菜单中的 **TOKEN 消耗查询**（`aux_pane` 入口）。
3. **对话指令触发**：在对话中直接输入如「打开 Token 消耗分析看板」「分析我最近的缓存命中率」等指令，Agent 将通过配套技能 `token-analytics` 自动调用 `open_token_analytics` 并内嵌渲染看板。

---

## 隐私安全、数据来源与统计边界

1. **100% 本地只读、零网络请求**：
   - 增量只读扫描 `%USERPROFILE%\.gemini\antigravity\conversations\*.db`（macOS / Linux 为 `~/.gemini/antigravity/conversations/*.db`）中的 `gen_metadata` 与 `steps` 表，以及 `conversation_summaries.db`。
   - **绝不**修改原始会话数据库，**绝不**读取账号凭据或账本敏感文件，也**绝不**向任何外部服务器上传数据。
   - 仅统计当前这台设备的桌面端会话数据（不包含独立 CLI 或其他设备上的消费）。
2. **本机持久化路径**：
   - 自定义单价、汇率、币种与自动刷新偏好：`~/.gemini/antigravity/plugin_data/cyber-token-analytics/pricing.json`
   - 导出的分析报告：`~/.gemini/antigravity/plugin_data/cyber-token-analytics/reports/`
3. **实测指标 vs 参考估算**：
   - **实测指标**：未缓存输入、缓存读取、缓存写入、输出、思考 Tokens、缓存命中率、调用次数、TTFT 首字延迟、总耗时、周期环比与逐轮明细均直接解析自本机记录。
   - **参考/规则估算**：加权等效公式（`新入×1.0 + 缓读×0.1 + 缓写×1.25 + 输出×5.0`）、API 折算单价、使用场景归类（工具执行/纯对话/子 Agent/规划思考/上下文压缩）及部分模型枚举映射为本地经验估算或规则推断，不等同于官方账单口径。
4. **为何不包含「官方 5 小时 / 每周剩余额度 %」仪表盘**：
   - Antigravity 设置页中的 5 小时与每周剩余额度百分比由 Google 服务端私有计费权重计算（不同模型在服务端的额度权重差异极大），且合并统计跨设备及 CLI 等全部云端消费，无法仅凭本机 SQLite 日志精确还原。为避免偏差误导，本插件刻意移除猜测性的 5H/7D 额度环，专注于本机可 100% 验证的消耗归因、周期对比、单会话耗时轨迹与费用精算。

---

## 目录结构

```text
antigravity-tokenpanel/
├── plugin.json                     # 插件清单与入口提示词配置
├── mcp_config.json                 # MCP stdio 服务启动配置
├── package.json                    # 依赖与构建脚本声明
├── LICENSE                         # MIT 开源协议
├── README.md                       # 插件说明文档
├── assets/
│   ├── logo.svg                    # 插件渐变霓虹图标
│   ├── preview-overview.jpg        # 看板实机预览图（总览与逐轮轨迹）
│   └── preview-analytics.jpg       # 看板实机预览图（费用与多维分析）
├── skills/
│   └── token-analytics/
│       └── SKILL.md                # 配套触发技能说明
├── src/
│   ├── analytics.mjs               # 本机 SQLite + Protobuf 只读增量解析、单价配置与报告导出
│   ├── server.mjs                  # MCP Server 与 UI 资源/工具注册
│   └── ui/
│       ├── template.html           # 看板 HTML 骨架
│       ├── styles.css              # 赛博 HUD 样式表（暗夜/极昼双主题）
│       ├── i18n.ts                 # 中英双语词典与本地化标签
│       ├── poster.ts               # 3:4 赛博 AI 编程战报 PNG Canvas 渲染器
│       └── app.ts                  # 前端交互、SVG 图表、异常诊断与透视表逻辑
├── scripts/
│   ├── build.mjs                   # 使用 esbuild 打包零依赖 dist/dashboard.html 与 dist/server.mjs
│   └── verify.mjs                  # MCP stdio 协议与真实工具端到端自检脚本
├── test/
│   └── server.test.mjs             # 基于 node:test 的标准 MCP 协议与安全边界单元测试
└── dist/
    ├── dashboard.html              # 预构建产物：内联 JS/CSS 的单文件 MCP App UI
    └── server.mjs                  # 预构建产物：内联第三方依赖的零依赖 MCP Server 入口
```

---

## MCP 资源与工具清单

MCP 服务名：`cyber-token-analytics`（在 Antigravity 中按命名空间挂载为 `cyber-token-analytics_analytics`）。

| 类型 | 名称 / URI | 可见性 | 说明 |
| :--- | :--- | :--- | :--- |
| UI Resource | `ui://cyber-token-analytics/dashboard.html` | App (`text/html;profile=mcp-app`) | 赛博风格全中文交互式看板 |
| Tool | `open_token_analytics` | Model + App | 打开看板并返回汇总文本与聚合数据；支持 `range`（`today`/`7d`/`30d`/`90d`/`all`）、`metric`（`weighted`/`total`/`net`/`calls`）、`forceRefresh` |
| Tool | `refresh_token_analytics` | 仅 App (`visibility: ['app']`) | 看板内手动/自动轮询刷新本地 SQLite 统计 |
| Tool | `save_pricing_config` | 仅 App (`visibility: ['app']`) | 持久化保存币种、汇率、月订阅参考价、日预算、中英偏好、自动刷新及各模型单价 |
| Tool | `get_session_turns` | 仅 App (`visibility: ['app']`) | 按 `conversationId` 读取单会话逐轮 Token 拆分、TTFT、总耗时与工具列表 |
| Tool | `export_token_report` | 仅 App (`visibility: ['app']`) | 将 `.md` / `.csv` / `.json` / `.png` 报告写入本机插件数据目录 |

---

## 二次开发、构建与验证

如需修改源码并重新打包（Windows PowerShell 建议使用 `npm.cmd`，避免 `npm.ps1` 执行策略拦截）：

```powershell
git clone https://github.com/zhanglitai007-lang/antigravity-tokenpanel.git
cd antigravity-tokenpanel
npm.cmd install
node scripts/build.mjs
npm.cmd test
node scripts/verify.mjs
```

---

## 开源协议

本项目基于 [MIT License](LICENSE) 开源，欢迎免费使用、Fork 与提交 Pull Request。
