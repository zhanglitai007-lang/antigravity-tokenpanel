export type Lang = 'zh' | 'en';
export type MetricKey = 'weighted' | 'total' | 'net' | 'calls';
export type RangeKey = 'today' | '7d' | '30d' | '90d' | 'all' | 'custom';
export type PivotDimKey = 'day' | 'model' | 'pool' | 'scenario' | 'project' | 'conversation' | 'day_model' | 'model_scenario';

const DICT: Record<string, { zh: string; en: string }> = {
  appTitle: { zh: 'TOKEN 消耗查询', en: 'TOKEN ANALYTICS' },
  neonTelemetry: { zh: '神经遥测', en: 'TELEMETRY' },
  neonCost: { zh: '费用精算', en: 'COSTING' },
  neonPivot: { zh: '多维透视', en: 'PIVOT HUD' },
  syncing: { zh: '同步中...', en: 'Syncing...' },
  exportBtn: { zh: '⬇ 导出报告 ▾', en: '⬇ Export ▾' },
  exportMdTitle: { zh: 'Markdown 深度分析报告', en: 'Markdown Analysis Report' },
  exportMdDesc: { zh: '含核心指标、API 费用账单、模型/场景与多维透视表', en: 'KPIs, API cost breakdown, models/scenarios & pivot table' },
  exportCsvTitle: { zh: 'Excel 兼容多维明细表', en: 'Excel-Compatible Pivot Table' },
  exportCsvDesc: { zh: '导出当前多维透视表全部行（UTF-8 BOM 无乱码）', en: 'Export all pivot rows with UTF-8 BOM' },
  exportJsonTitle: { zh: 'JSON 结构化归因快照', en: 'Structured JSON Snapshot' },
  exportJsonDesc: { zh: '完整聚合指标与单价配置，便于脚本二次分析', en: 'Full aggregated telemetry & pricing config' },
  posterBtn: { zh: '📸 战报图', en: '📸 Poster' },
  motionOn: { zh: '✦ 动效: 开', en: '✦ Motion: On' },
  motionOff: { zh: '✦ 动效: 关', en: '✦ Motion: Off' },
  themeLight: { zh: '◐ 极昼赛博', en: '◐ Daylight' },
  themeDark: { zh: '◑ 霓虹暗夜', en: '◑ Dark Neon' },
  autoOff: { zh: '⟳ 自动刷新: 关', en: '⟳ Auto: Off' },
  refreshBtn: { zh: '刷新扫描 ▸', en: 'Scan ▸' },
  subtitlePrefix: {
    zh: '基于本机桌面端 <code>conversations/*.db</code> 与 <code>conversation_summaries.db</code> 增量归因（不含 CLI 及其他设备）· 费用与加权为估算参考',
    en: 'Incremental read-only attribution from local <code>conversations/*.db</code> &amp; <code>conversation_summaries.db</code> (desktop only) · Cost &amp; weights are estimates'
  },
  formulaBadge: {
    zh: '经验加权估算: 新入×1.0 · 缓读×0.1 · 缓写×1.25 · 输出×5.0（非官方计费口径）',
    en: 'Weighted Est: Input×1.0 · CacheRead×0.1 · CacheWrite×1.25 · Output×5.0'
  },
  customRangeFrom: { zh: '起始日期', en: 'From' },
  customRangeTo: { zh: '结束日期', en: 'To' },
  customRangeApply: { zh: '应用区间', en: 'Apply' },
  customRangeReset: { zh: '重置全部', en: 'Reset' },
  emptyConnecting: { zh: '正在建立神经遥测连接并扫描本机 Antigravity 会话库...', en: 'Establishing telemetry link and scanning local Antigravity DBs...' },
  telSummary: { zh: '{parsed}/{total} 会话库 · {calls} 次调用 · {ms}ms', en: '{parsed}/{total} DBs · {calls} calls · {ms}ms' },
  badgeEst: { zh: '经验估算', en: 'Weighted Est.' },
  badgeExact: { zh: '实测', en: 'Measured' },
  badgeRefEst: { zh: '参考估算', en: 'Est. Cost' },
  kpiTokenSub: { zh: '新入 {in} · 缓读 {cr} · 出 {out}', en: 'In {in} · Cache {cr} · Out {out}' },
  kpiCacheTitle: { zh: '平均缓存命中率', en: 'Cache Hit Rate' },
  kpiCacheSub: { zh: '总输入 {tot} · 思考 {think}', en: 'Total In {tot} · Think {think}' },
  kpiCostTitle: { zh: 'API 预估费用', en: 'Est. API Cost' },
  kpiCostSub: { zh: '缓存约省 {saved} · 约 ${usd}', en: 'Cache saved {saved} · ~${usd}' },
  kpiPeakTitle: { zh: '活跃天数 & 峰值', en: 'Active Days & Peak' },
  kpiDaysUnit: { zh: '/ {span}天', en: '/ {span}d' },
  kpiPeakSub: { zh: '峰值 {day}（{val}） · 均耗时 {sec}s', en: 'Peak {day} ({val}) · Avg {sec}s' },
  kpiScopeTitle: { zh: '归因覆盖范围', en: 'Attribution Scope' },
  kpiMainSessUnit: { zh: '主会话', en: 'Sessions' },
  kpiScopeSub: { zh: '覆盖 {proj} 项目 · 含 {sub} 子 Agent', en: '{proj} projects · {sub} subagents' },
  budgetOverMsg: {
    zh: '🔥 今日预算告警：今日已消耗 {today}（达每日上限 {limit} 的 {pct}%），建议检查下方异常烧币轮次或高耗模型',
    en: '🔥 Daily Budget Exceeded: Today {today} reached {pct}% of your {limit} daily cap. Check anomaly turns or model usage below'
  },
  budgetWarnMsg: {
    zh: '⚠️ 今日预算预警：今日已消耗 {today}（达每日上限 {limit} 的 {pct}%），请注意控制上下文重建频率',
    en: '⚠️ Daily Budget Warning: Today {today} reached {pct}% of your {limit} daily cap'
  },
  budgetOkMsg: {
    zh: '今日预算监控：已消耗 {today} / {limit}（{pct}%）',
    en: 'Daily Budget Monitor: {today} / {limit} ({pct}%)'
  },
  budgetEditBtn: { zh: '调整日限额', en: 'Edit Budget' },
  compareTitle: { zh: '周期环比对比（今日 vs 昨日 · 近 7 天 vs 前 7 天）', en: 'Period Comparison (Today vs Yesterday · 7D vs Prev 7D)' },
  compareExact: { zh: '本地实测', en: 'Measured' },
  compareDesc: { zh: '基于本机桌面端真实调用日志对比用量、调用频次、缓存命中率变化与参考费用（随模型/场景过滤联动）', en: 'Measured local call logs comparing volume, frequency, cache rate delta & cost (filtered by model/scenario)' },
  todayVsYesterday: { zh: '今日 vs 昨日', en: 'Today vs Yesterday' },
  last7VsPrev7: { zh: '近 7 天 vs 前 7 天', en: 'Last 7D vs Prev 7D' },
  todayLbl: { zh: '今日', en: 'Today' },
  yesterdayLbl: { zh: '昨日', en: 'Yesterday' },
  last7Lbl: { zh: '近7天', en: 'Last 7D' },
  prev7Lbl: { zh: '前7天', en: 'Prev 7D' },
  callsCount: { zh: '调用次数', en: 'Calls' },
  callsUnit: { zh: ' 次', en: '' },
  cacheHitLabel: { zh: '缓存命中率', en: 'Cache Hit' },
  estCostLabel: { zh: '参考费用', en: 'Est. Cost' },
  flat: { zh: '持平', en: 'Flat' },
  newAdd: { zh: '▲ 新增', en: '▲ New' },
  sessionTitle: { zh: '单会话逐轮明细下钻（Token & 耗时轨迹）', en: 'Session Turn-by-Turn Drilldown & Anomaly Diagnostics' },
  sessionExact: { zh: '100% 实测', en: '100% Measured' },
  sessionDesc: {
    zh: '直接读取本地会话库的每一轮模型响应：自动诊断缓存断崖与异常烧币轮次（也可在底部透视表切到「按会话」点击跳转）',
    en: 'Inspect every turn with auto-detected cache cliffs & cost/latency spikes (or click any row in Pivot → By Session)'
  },
  noSessions: { zh: '暂无本地会话记录', en: 'No local sessions found' },
  loadingTurns: { zh: '正在读取本机 SQLite 会话逐轮轨迹...', en: 'Loading turn-by-turn SQLite telemetry...' },
  selectSessionHint: { zh: '请选择一个包含模型调用的会话以查看逐轮明细', en: 'Select a session with model calls to inspect turn details' },
  turnCallsKpi: { zh: '调用轮次', en: 'Turns' },
  turnUnit: { zh: ' 轮', en: ' turns' },
  turnTotalKpi: { zh: '会话总消耗', en: 'Session Tokens' },
  turnCacheKpi: { zh: '平均缓存命中率', en: 'Avg Cache Hit' },
  turnDurKpi: { zh: '均耗时 / 均首字', en: 'Avg Dur / TTFT' },
  turnCostKpi: { zh: 'API 参考费用', en: 'Est. Cost' },
  estBadgeShort: { zh: '估算', en: 'Est.' },
  legendCache: { zh: '缓读 Cache Read', en: 'Cache Read' },
  legendNew: { zh: '新入 + 缓写', en: 'Input + CacheWrite' },
  legendOut: { zh: '输出 Output', en: 'Output' },
  legendDur: { zh: '单轮耗时趋势（折线）', en: 'Duration (Line)' },
  legendCliff: { zh: '缓存断崖警示', en: 'Cache Cliff' },
  hoverBarHint: { zh: '悬停柱条查看逐轮详情', en: 'Hover bar for turn details' },
  diagHealthy: { zh: '✅ 本会话缓存平稳，未检测到缓存断崖或极端烧币轮次', en: '✅ Healthy cache profile — no cache cliffs or extreme cost spikes detected' },
  diagSummary: { zh: '异常诊断：发现 {cliff} 次缓存断崖 · {cost} 次高费峰值 · {slow} 次慢响应（估算因断崖多耗 {waste}）', en: 'Diagnostics: {cliff} cache cliffs · {cost} cost spikes · {slow} slow turns (est. extra cost {waste})' },
  diagAll: { zh: '全部 ({n})', en: 'All ({n})' },
  diagCliff: { zh: '⚡ 缓存断崖 ({n})', en: '⚡ Cache Cliff ({n})' },
  diagCost: { zh: '🔥 高费轮次 ({n})', en: '🔥 Cost Spike ({n})' },
  diagSlow: { zh: '⏱ 慢响应 ({n})', en: '⏱ Slow Turn ({n})' },
  diagTagCliff: { zh: '断崖 {pct}%', en: 'Cliff {pct}%' },
  diagTagCost: { zh: '高费', en: 'High Cost' },
  diagTagSlow: { zh: '慢响应', en: 'Slow' },
  diagCardCliffHint: { zh: '缓存跌至 {hit}%，新入 {in}（估多耗 {waste}）', en: 'Cache dropped to {hit}%, new in {in} (+{waste})' },
  diagCardCostHint: { zh: '单轮消耗 {cost} · 新入 {in}', en: 'Turn cost {cost} · new in {in}' },
  diagCardSlowHint: { zh: '总耗时 {dur}s · 首字 {ttft}', en: 'Duration {dur}s · TTFT {ttft}' },
  colTurn: { zh: '轮次', en: 'Turn' },
  colTime: { zh: '时间', en: 'Time' },
  colModel: { zh: '模型', en: 'Model' },
  colTools: { zh: '触发工具 / 场景', en: 'Tools / Scenario' },
  colIn: { zh: '新入', en: 'Input' },
  colCache: { zh: '缓读', en: 'CacheRead' },
  colOutThink: { zh: '输出(思考)', en: 'Output(Think)' },
  colHit: { zh: '命中率', en: 'Hit%' },
  colDurTtft: { zh: '耗时 / 首字', en: 'Dur / TTFT' },
  colCost: { zh: '费用(参考)', en: 'Cost(Est.)' },
  emptyDiagFilter: { zh: '当前异常筛选下无匹配轮次', en: 'No turns match this diagnostic filter' },
  costTitle: { zh: 'API 费用精算与订阅杠杆', en: 'API Cost & Subscription Leverage' },
  costBadge: { zh: '参考估算 · 非官方账单', en: 'Est. Only · Not Official Bill' },
  costDesc: { zh: '按参考百万 Token 单价估算（非实际订阅扣费，可点击右侧按钮自定义单价、汇率与日预算上限）', en: 'Calculated from $/1M token rates (click right button to customize pricing, FX & daily budget)' },
  cfgClose: { zh: '收起单价配置', en: 'Hide Config' },
  cfgOpen: { zh: '自定义单价与预算', en: 'Pricing & Budget' },
  costIn: { zh: '新入输入费用', en: 'Uncached Input Cost' },
  costCr: { zh: '缓存读取费用', en: 'Cache Read Cost' },
  costCrSub: { zh: '{tok} Tokens · 已省 {saved}', en: '{tok} Tokens · Saved {saved}' },
  costOut: { zh: '输出与思考费用', en: 'Output & Thinking Cost' },
  costOutSub: { zh: '{tok} Tokens（含思考 {think}）', en: '{tok} Tokens (Think {think})' },
  costNoCache: { zh: '无缓存原价对比', en: 'No-Cache Baseline' },
  costNoCacheSub: { zh: '缓存降本 {pct}%', en: 'Cache savings {pct}%' },
  subLeverage: { zh: '订阅回本分析：', en: 'Subscription ROI:' },
  subCompareText: { zh: '当前筛选窗口 API 等值 <strong>{total}</strong>', en: 'Filtered window API value <strong>{total}</strong>' },
  subCompareRatio: { zh: ' · 相对月订阅 {sub}（${subUsd}/月）已达 <strong style="color:var(--cyan);">{pct}%</strong>（{x}x）', en: ' · vs ${subUsd}/mo plan: <strong style="color:var(--cyan);">{pct}%</strong> ({x}x)' },
  cfgFx: { zh: 'USD → CNY 汇率', en: 'USD → CNY FX' },
  cfgSub: { zh: '月订阅参考价 (USD)', en: 'Monthly Sub (USD)' },
  cfgBudget: { zh: '每日预算告警 (USD, 0=关闭)', en: 'Daily Budget Alert (USD, 0=Off)' },
  cfgSave: { zh: '保存配置', en: 'Save' },
  cfgHide: { zh: '收起', en: 'Collapse' },
  cfgThModel: { zh: '模型名称（单位：USD / 1M Tokens）', en: 'Model (USD / 1M Tokens)' },
  cfgThIn: { zh: '新入 Input', en: 'Input' },
  cfgThCr: { zh: '缓读 Cache Read', en: 'Cache Read' },
  cfgThCw: { zh: '缓写 Cache Write', en: 'Cache Write' },
  cfgThOut: { zh: '输出 Output', en: 'Output' },
  dailyTitle: { zh: '按日消耗记录', en: 'Daily Activity' },
  dailyDesc: { zh: '悬停查看单日详情与费用，点击任意日期格子或柱条可联动过滤全局视图与多维透视表', en: 'Hover for daily details; click any day cell or bar to cross-filter the dashboard' },
  viewHeatmap: { zh: '贡献网格', en: 'Heatmap' },
  viewTrend: { zh: '近14天趋势', en: '14D Trend' },
  less: { zh: '少', en: 'Less' },
  more: { zh: '多', en: 'More' },
  streakText: { zh: '当前连续活跃：<span class="foot-strong">{days} 天</span> &nbsp;·&nbsp; 窗口内活跃日均：<span class="foot-strong">{avg} / 日</span>', en: 'Active streak: <span class="foot-strong">{days}d</span> &nbsp;·&nbsp; Active daily avg: <span class="foot-strong">{avg}/d</span>' },
  weeksShown: { zh: '展示近 26 周（高亮当前时间窗）', en: 'Last 26 weeks (active window highlighted)' },
  hourlyTitle: { zh: '时段分布分析（按小时）', en: 'Hourly Activity Distribution' },
  hourlyDesc: { zh: '洞察星期 × 24 小时高频开发时段（随时间窗与过滤条件联动，悬停查看该时段调用与缓存命中率）', en: 'Weekday × 24h peak coding hours (synced with filters; hover for call count & cache hit)' },
  viewMatrix: { zh: '7×24 星期热力矩阵', en: '7×24 Matrix' },
  viewBars: { zh: '24 小时柱状分布', en: '24H Bars' },
  peakHourFoot: { zh: '高峰时段：<span class="foot-strong">{h1}:00–{h2}:59（{val}）</span>', en: 'Peak hour: <span class="foot-strong">{h1}:00–{h2}:59 ({val})</span>' },
  dayNightFoot: { zh: '白天(09–18时)占比：<span class="foot-strong">{day}%</span> &nbsp;·&nbsp; 夜间(22–06时)占比：<span class="foot-strong">{night}%</span>', en: 'Daytime (09–18h): <span class="foot-strong">{day}%</span> &nbsp;·&nbsp; Night (22–06h): <span class="foot-strong">{night}%</span>' },
  modelTitle: { zh: '按模型统计', en: 'By Model & Pool' },
  modelDesc: { zh: '点击模型或配额池行联动过滤', en: 'Click any row to cross-filter' },
  viewModel: { zh: '具体模型', en: 'Models' },
  viewPool: { zh: '配额池', en: 'Pools' },
  noModelData: { zh: '当前过滤条件下暂无模型调用记录', en: 'No model calls match current filters' },
  scenarioTitle: { zh: '按场景统计', en: 'By Scenario' },
  scenarioBadge: { zh: '规则推断', en: 'Heuristic' },
  scenarioDesc: { zh: '工具执行 / 纯对话 / 子 Agent / 规划与调度 / 记忆压缩', en: 'Tool / Chat / Subagent / Planning / Compression' },
  scenarioTag: { zh: '本地规则推断', en: 'LOCAL HEURISTIC' },
  noScenarioData: { zh: '当前过滤条件下暂无场景轨迹记录', en: 'No scenario records match current filters' },
  pivotTitle: { zh: '多维数据透视表', en: 'Multi-Dimensional Pivot Table' },
  pivotDesc: { zh: '支持单维/双维交叉透视、全列点击排序、实时搜索，且可直接通过顶部「导出报告 → CSV」导出全表', en: 'Single/cross-dim pivot, sortable columns, live search, and one-click CSV export' },
  pivotRowsTag: { zh: 'MULTI-DIM PIVOT · {n} 行', en: 'MULTI-DIM PIVOT · {n} ROWS' },
  pivotSearchPh: { zh: '搜索日期 / 模型 / 项目 / 会话...', en: 'Search day / model / project / session...' },
  allBtn: { zh: '全部', en: 'All' },
  pivotShareCol: { zh: '占比', en: 'Share' },
  pivotEmpty: { zh: '当前条件或关键词下无匹配记录', en: 'No matching rows' },
  pivotSum: { zh: '合计（共 {n} 项）', en: 'Total ({n} items)' },
  pivotClickConv: { zh: '点击跳转到单会话逐轮明细', en: 'Click to inspect turn-by-turn drilldown' },
  filterLabel: { zh: '⚡ 联动过滤', en: '⚡ Filters' },
  clearAll: { zh: '清除全部', en: 'Clear All' },
  filterDay: { zh: '日期: {v} ×', en: 'Day: {v} ×' },
  filterModel: { zh: '模型: {v} ×', en: 'Model: {v} ×' },
  filterPool: { zh: '配额池: {v} ×', en: 'Pool: {v} ×' },
  filterScenario: { zh: '场景: {v} ×', en: 'Scenario: {v} ×' },
  posterModalTitle: { zh: '⚡ 赛博 AI 编程战报（3:4 高清分享图）', en: '⚡ Cyber AI Coding Report (3:4 Share Poster)' },
  posterModalDesc: { zh: '已自动脱敏：仅包含聚合数据，不含本机路径或会话标题，可直接保存分享至小红书 / X / 朋友圈', en: 'Privacy-safe: contains aggregated metrics only, no local paths or session titles' },
  posterSaveLocal: { zh: '💾 保存 PNG 到本机', en: '💾 Save PNG Locally' },
  posterDownload: { zh: '⬇ 浏览器下载 PNG', en: '⬇ Download PNG' },
  posterCopy: { zh: '📋 复制图片', en: '📋 Copy Image' },
  posterCopied: { zh: '✓ 已复制图片', en: '✓ Copied Image' },
  posterCopyFail: { zh: '当前容器不支持直接写图片剪贴板，请点「保存 PNG 到本机」', en: 'Clipboard image blocked here; use "Save PNG Locally"' },
  posterClose: { zh: '关闭', en: 'Close' },
  toastCfgSaved: { zh: '配置已持久化保存', en: 'Configuration saved' },
  toastCfgDetail: { zh: '1 USD = {fx} CNY · 月订阅 ${sub} · 日预算 ${budget}', en: '1 USD = {fx} CNY · Sub ${sub} · Daily Budget ${budget}' },
  toastExportTitle: { zh: '已导出（{kb} KB）', en: 'Exported ({kb} KB)' },
  toastExportPath: { zh: '保存路径：{path}', en: 'Saved to: {path}' },
  toastExportBrowser: { zh: '已生成报告', en: 'Report generated' },
  toastExportBrowserDesc: { zh: '可点击下方按钮复制全文或另存到本地', en: 'Copy content or save via browser below' },
  toastPngSaved: { zh: '战报图已保存到本机（{kb} KB）', en: 'Poster PNG saved ({kb} KB)' }
};

export function t(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  const entry = DICT[key];
  let s = entry ? (lang === 'en' ? entry.en : entry.zh) : key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      s = s.replaceAll(`{${k}}`, String(v));
    }
  }
  return s;
}

export function getScenarioMeta(lang: Lang): Record<string, { label: string; desc: string; color: string; grad: string }> {
  return {
    tool: {
      label: lang === 'en' ? 'Tool Execution' : '工具执行轮次',
      desc: lang === 'en' ? 'Reasoning turns invoking read/write/shell/search tools' : '触发读/写/终端/检索工具的推理轮次',
      color: '#00f0ff',
      grad: 'linear-gradient(90deg, #00f0ff, #38bdf8)'
    },
    chat: {
      label: lang === 'en' ? 'Direct Chat' : '纯对话与回复',
      desc: lang === 'en' ? 'Conversational Q&A and summary turns without tools' : '直接生成回答与分析总结的对话轮次',
      color: '#00f5a0',
      grad: 'linear-gradient(90deg, #00f5a0, #2dd4bf)'
    },
    subagent: {
      label: lang === 'en' ? 'Subagent Delegation' : '子 Agent 协同',
      desc: lang === 'en' ? 'Nested subagent and multi-agent delegation calls' : '嵌套子智能体与多智能体任务委派轨迹',
      color: '#ff2e93',
      grad: 'linear-gradient(90deg, #ff2e93, #f472b6)'
    },
    planning: {
      label: lang === 'en' ? 'Planning & Steps' : '规划与调度',
      desc: lang === 'en' ? 'Task decomposition, planning & status updates' : '任务拆解、步骤规划与状态编排轮次',
      color: '#b16dff',
      grad: 'linear-gradient(90deg, #b16dff, #c084fc)'
    },
    compression: {
      label: lang === 'en' ? 'Context Compression' : '记忆压缩与归档',
      desc: lang === 'en' ? 'Background context compaction & checkpoint turns' : '后台上下文摘要、压缩与检查点轮次',
      color: '#ffd23f',
      grad: 'linear-gradient(90deg, #ffd23f, #fb923c)'
    }
  };
}

export function getMetricLabels(lang: Lang): Record<MetricKey, { short: string; cardTitle: string }> {
  return lang === 'en'
    ? {
        weighted: { short: 'Weighted', cardTitle: 'Weighted Tokens' },
        total: { short: 'Total Tokens', cardTitle: 'Total Tokens' },
        net: { short: 'Net New', cardTitle: 'Net New Tokens' },
        calls: { short: 'Calls', cardTitle: 'Total Calls' }
      }
    : {
        weighted: { short: '加权等效', cardTitle: '加权等效 Tokens' },
        total: { short: '总 Tokens', cardTitle: '总消耗 Tokens' },
        net: { short: '净新消耗', cardTitle: '净新消耗 Tokens' },
        calls: { short: '调用次数', cardTitle: '总调用次数' }
      };
}

export function getRangeLabels(lang: Lang): Record<RangeKey, string> {
  return lang === 'en'
    ? { today: 'Today', '7d': '7 Days', '30d': '30 Days', '90d': '90 Days', all: 'All Time', custom: 'Custom' }
    : { today: '今日', '7d': '近 7 天', '30d': '近 30 天', '90d': '近 90 天', all: '全部时间', custom: '自定义' };
}

export function getPivotDimLabels(lang: Lang): Record<PivotDimKey, string> {
  return lang === 'en'
    ? {
        day: 'By Day',
        model: 'By Model',
        pool: 'By Pool',
        scenario: 'By Scenario',
        project: 'By Project',
        conversation: 'By Session',
        day_model: 'Day × Model',
        model_scenario: 'Model × Scenario'
      }
    : {
        day: '按日期',
        model: '按模型',
        pool: '按配额池',
        scenario: '按场景',
        project: '按项目',
        conversation: '按会话',
        day_model: '日期 × 模型',
        model_scenario: '模型 × 场景'
      };
}

export function getWeekdayLabels(lang: Lang): string[] {
  return lang === 'en'
    ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    : ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
}

export function getMonthLabel(lang: Lang, m1to12: number): string {
  const en = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return lang === 'en' ? (en[m1to12 - 1] || `${m1to12}`) : `${m1to12}月`;
}
