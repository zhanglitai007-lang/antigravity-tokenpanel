import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables
} from '@modelcontextprotocol/ext-apps';
import {
  type Lang,
  type MetricKey,
  type RangeKey,
  type PivotDimKey,
  t,
  getScenarioMeta,
  getMetricLabels,
  getRangeLabels,
  getPivotDimLabels,
  getWeekdayLabels,
  getMonthLabel
} from './i18n';
import { renderCyberPosterDataUrl } from './poster';

type ChartView = 'heatmap' | 'trend';
type ModelGroupView = 'model' | 'pool';
type DiagFilter = 'all' | 'cliff' | 'cost' | 'slow';
type PivotSortKey = 'label' | 'calls' | 'uncached' | 'cacheRead' | 'output' | 'cacheRate' | 'metricVal' | 'costUsd' | 'savedUsd';

interface ModelRate {
  input: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
}

interface UiPrefs {
  autoRefreshSec: 0 | 30 | 60;
  alertWarnPct: number;
  alertCritPct: number;
  lang: Lang;
  dailyBudgetUsd: number;
}

interface PricingConfig {
  currency: 'CNY' | 'USD';
  usdToCny: number;
  monthlySubUsd: number;
  uiPrefs?: Partial<UiPrefs>;
  rates: Record<string, ModelRate>;
}

interface TurnDetail {
  turn: number;
  tsMs: number;
  timeLabel: string;
  day: string;
  model: string;
  pool: string;
  scenario: string;
  tools: string[];
  uncachedInput: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
  thinking: number;
  totalTokens: number;
  cacheRate: number;
  durationMs: number;
  ttftMs: number;
  costUsd: number;
}

interface SessionTurnsPayload {
  conversationId: string;
  title: string;
  project: string;
  isSubagent: boolean;
  error?: string;
  summary?: {
    turns: number;
    totalTokens: number;
    uncachedInput: number;
    cacheRead: number;
    cacheWrite: number;
    output: number;
    thinking: number;
    cacheRate: number;
    avgDurationMs: number;
    avgTtftMs: number;
    totalCostUsd: number;
  };
  turns?: TurnDetail[];
}

interface ConvDim {
  id: string;
  title: string;
  project: string;
  hasProject: boolean;
  isSubagent: boolean;
  parentId: string;
  lastTs: number;
}

interface AnalyticsPayload {
  meta: {
    parsedDbCount: number;
    totalDbCount: number;
    totalCalls: number;
    elapsedMs: number;
    today: string;
    nowMs?: number;
    generatedAt: string;
    reportsDir?: string;
    weights: { uncached: number; cacheRead: number; cacheWrite: number; output: number };
  };
  pricing: PricingConfig;
  dims: {
    days: string[];
    models: string[];
    pools: string[];
    scenarios: string[];
    conversations: ConvDim[];
  };
  buckets: number[][];
  hourlyBuckets?: number[][];
}

interface PivotRow {
  key: string;
  label: string;
  subLabel?: string;
  filterType?: 'day' | 'model' | 'pool' | 'scenario';
  filterVal?: string;
  calls: number;
  uncached: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
  thinking: number;
  metricVal: number;
  totalTokens: number;
  cacheRate: number;
  costUsd: number;
  savedUsd: number;
}

interface TurnDiagnostic {
  isCliff: boolean;
  isCostSpike: boolean;
  isSlow: boolean;
  extraCostUsd: number;
}

interface PeriodSummary {
  metricVal: number;
  totalTokens: number;
  calls: number;
  uncached: number;
  cacheRead: number;
  cacheWrite: number;
  cacheRate: number;
  costUsd: number;
}

const DEFAULT_RATE: ModelRate = { input: 2.0, cacheRead: 0.2, cacheWrite: 2.5, output: 12.0 };

const state = {
  data: null as AnalyticsPayload | null,
  pricing: {
    currency: 'CNY' as 'CNY' | 'USD',
    usdToCny: 7.25,
    monthlySubUsd: 20,
    uiPrefs: { autoRefreshSec: 0, alertWarnPct: 20, alertCritPct: 10, lang: 'zh', dailyBudgetUsd: 0 },
    rates: {} as Record<string, ModelRate>
  } as PricingConfig,
  lang: 'zh' as Lang,
  metric: 'weighted' as MetricKey,
  range: 'all' as RangeKey,
  customStart: '',
  customEnd: '',
  chartView: 'heatmap' as ChartView,
  hourlyView: 'matrix' as 'matrix' | 'bars',
  modelView: 'model' as ModelGroupView,
  selectedDay: null as string | null,
  selectedModel: null as string | null,
  selectedPool: null as string | null,
  selectedScenario: null as string | null,
  cyberTheme: 'dark' as 'dark' | 'light',
  motionOn: true,
  autoRefreshSec: 0 as 0 | 30 | 60,
  autoRefreshCountdown: 0,
  loading: false,
  booted: false,
  pricingOpen: false,
  selectedSessionId: null as string | null,
  sessionTurns: null as SessionTurnsPayload | null,
  sessionTurnsLoading: false,
  diagFilter: 'all' as DiagFilter,
  focusTurnNum: null as number | null,
  pivotDim: 'day_model' as PivotDimKey,
  pivotSortKey: 'costUsd' as PivotSortKey,
  pivotSortDir: 'desc' as 'asc' | 'desc',
  pivotSearch: '',
  pivotLimit: 15 as number,
  lastExportContent: '',
  lastExportFileName: '',
  lastPosterDataUrl: '',
  budgetDismissed: false
};

let lastComputedSnapshot: {
  kpiMetric: number;
  kpiTotalRaw: number;
  kpiCalls: number;
  kpiUncached: number;
  kpiCacheRead: number;
  kpiCacheWrite: number;
  kpiOutput: number;
  kpiThinking: number;
  cacheRate: number;
  activeDayCount: number;
  streakDays: number;
  peakHour: number;
  hourTotalsMetric: number[];
  costBreakdown: { inputUsd: number; cacheReadUsd: number; cacheWriteUsd: number; outputUsd: number; totalUsd: number; savedUsd: number };
  comparisons?: { today: PeriodSummary; yesterday: PeriodSummary; last7d: PeriodSummary; prev7d: PeriodSummary };
  models: Array<{ name: string; pool: string; calls: number; metricVal: number; costUsd: number; savedUsd: number; cacheRate: number }>;
  scenarios: Array<{ key: string; label: string; color: string; calls: number; metricVal: number; costUsd: number }>;
  pivotRows: PivotRow[];
} | null = null;

const app = new App({ name: 'cyber-token-analytics', version: '1.1.0' }, {});

function fmtNum(n: number): string {
  if (!Number.isFinite(n)) return '0';
  const abs = Math.abs(n);
  if (abs >= 1e9) return (n / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
  if (abs >= 1e6) return (n / 1e6).toFixed(abs >= 1e8 ? 0 : 1).replace(/\.0$/, '') + 'M';
  if (abs >= 1e3) return (n / 1e3).toFixed(abs >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'K';
  return String(Math.round(n));
}

function fmtExact(n: number): string {
  return Math.round(n).toLocaleString(state.lang === 'en' ? 'en-US' : 'zh-CN');
}

function fmtMoney(usd: number, compact = false): string {
  const isCny = state.pricing.currency === 'CNY';
  const val = isCny ? usd * state.pricing.usdToCny : usd;
  const sym = isCny ? '¥' : '$';
  if (!Number.isFinite(val)) return sym + '0.00';
  if (compact && val >= 1000) return sym + (val / 1000).toFixed(2) + 'K';
  if (val > 0 && val < 0.01) return sym + val.toFixed(4);
  return sym + val.toFixed(2);
}

function resolveRate(modelName: string): ModelRate {
  const rates = state.pricing.rates || {};
  if (rates[modelName]) return rates[modelName];
  const lower = modelName.toLowerCase();
  for (const [k, v] of Object.entries(rates)) {
    if (k !== '__default__' && lower.includes(k.toLowerCase())) return v;
  }
  if (lower.includes('opus')) return { input: 15, cacheRead: 1.5, cacheWrite: 18.75, output: 75 };
  if (lower.includes('sonnet')) return { input: 3, cacheRead: 0.3, cacheWrite: 3.75, output: 15 };
  if (lower.includes('haiku')) return { input: 0.8, cacheRead: 0.08, cacheWrite: 1.0, output: 4 };
  if (lower.includes('flash')) return { input: 0.3, cacheRead: 0.03, cacheWrite: 0.38, output: 2.5 };
  if (lower.includes('gemini')) return { input: 2.0, cacheRead: 0.2, cacheWrite: 2.5, output: 12.0 };
  if (lower.includes('gpt') || lower.includes('o3') || lower.includes('o4')) return { input: 2.5, cacheRead: 0.25, cacheWrite: 3.125, output: 10.0 };
  return rates.__default__ || DEFAULT_RATE;
}

function calcBucketCost(b: number[], modelName: string) {
  const r = resolveRate(modelName);
  const inputUsd = (b[6] * r.input) / 1e6;
  const cacheReadUsd = (b[7] * r.cacheRead) / 1e6;
  const cacheWriteUsd = (b[8] * r.cacheWrite) / 1e6;
  const outputUsd = (b[9] * r.output) / 1e6;
  const totalUsd = inputUsd + cacheReadUsd + cacheWriteUsd + outputUsd;
  const savedUsd = (b[7] * Math.max(0, r.input - r.cacheRead)) / 1e6;
  return { inputUsd, cacheReadUsd, cacheWriteUsd, outputUsd, totalUsd, savedUsd };
}

function escapeHtml(s: string): string {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function parseDateLocal(dayStr: string): Date {
  const [y, m, d] = dayStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function formatDateLocal(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getRangeDays(r: RangeKey): number {
  return r === 'today' ? 1 : r === '7d' ? 7 : r === '30d' ? 30 : r === '90d' ? 90 : 0;
}

function calcBucketMetric(b: number[], metric: MetricKey, weights: AnalyticsPayload['meta']['weights']): number {
  if (metric === 'calls') return b[5];
  if (metric === 'total') return b[6] + b[7] + b[8] + b[9];
  if (metric === 'net') return b[6] + b[8] + b[9];
  return Math.round(b[6] * weights.uncached + b[7] * weights.cacheRead + b[8] * weights.cacheWrite + b[9] * weights.output);
}

function isDayInRange(dayStr: string, todayStr: string, range: RangeKey): boolean {
  if (range === 'custom') {
    if (state.customStart && dayStr < state.customStart) return false;
    if (state.customEnd && dayStr > state.customEnd) return false;
    return true;
  }
  const days = getRangeDays(range);
  if (days === 0) return true;
  const diff = Math.floor((parseDateLocal(todayStr).getTime() - parseDateLocal(dayStr).getTime()) / 86400000);
  return diff >= 0 && diff < days;
}

function getActiveRangeText(): string {
  const labels = getRangeLabels(state.lang);
  if (state.selectedDay) {
    return state.lang === 'en' ? `Day ${state.selectedDay}` : `单日 ${state.selectedDay}`;
  }
  if (state.range === 'custom') {
    const s = state.customStart || '...';
    const e = state.customEnd || '...';
    return `${s} ~ ${e}`;
  }
  return labels[state.range];
}

function computeStreak(activeDaySet: Set<string>, todayStr: string): number {
  let streak = 0;
  const cur = parseDateLocal(todayStr);
  if (!activeDaySet.has(formatDateLocal(cur))) cur.setDate(cur.getDate() - 1);
  while (activeDaySet.has(formatDateLocal(cur))) {
    streak++;
    cur.setDate(cur.getDate() - 1);
  }
  return streak;
}

/* ===== Ambient Cyber Canvas ===== */
function startCyberCanvas() {
  const canvas = document.getElementById('cyber-bg-canvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let width = 0, height = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
  const drops: Array<{ x: number; y: number; len: number; speed: number; color: string; alpha: number }> = [];
  const pixels: Array<{ x: number; y: number; size: number; color: string; phase: number; speed: number }> = [];
  const palette = ['#00f0ff', '#ff2e93', '#b16dff', '#ffd23f'];

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas!.width = Math.floor(width * dpr);
    canvas!.height = Math.floor(height * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

    drops.length = 0;
    const dropCount = Math.min(48, Math.max(20, Math.floor(width / 28)));
    for (let i = 0; i < dropCount; i++) {
      drops.push({
        x: Math.random() * width,
        y: Math.random() * height,
        len: 16 + Math.random() * 40,
        speed: 1.8 + Math.random() * 3.2,
        color: palette[i % 3],
        alpha: 0.08 + Math.random() * 0.2
      });
    }
    pixels.length = 0;
    const pxCount = Math.min(44, Math.max(18, Math.floor(width / 34)));
    for (let i = 0; i < pxCount; i++) {
      pixels.push({
        x: Math.round((Math.random() * width) / 14) * 14,
        y: Math.round((Math.random() * height) / 14) * 14,
        size: Math.random() > 0.6 ? 4 : 3,
        color: palette[i % palette.length],
        phase: Math.random() * Math.PI * 2,
        speed: 0.015 + Math.random() * 0.03
      });
    }
  }
  resize();
  window.addEventListener('resize', resize);

  let lastFrame = 0;
  function tick(now: number) {
    requestAnimationFrame(tick);
    if (!state.motionOn || document.hidden) return;
    if (now - lastFrame < 33) return;
    lastFrame = now;
    ctx!.clearRect(0, 0, width, height);
    for (const p of pixels) {
      p.phase += p.speed;
      ctx!.fillStyle = p.color;
      ctx!.globalAlpha = 0.07 + (Math.sin(p.phase) * 0.5 + 0.5) * 0.32;
      ctx!.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx!.lineWidth = 1;
    for (const d of drops) {
      ctx!.strokeStyle = d.color;
      ctx!.globalAlpha = d.alpha;
      ctx!.beginPath();
      ctx!.moveTo(d.x, d.y);
      ctx!.lineTo(d.x - d.len * 0.12, d.y + d.len);
      ctx!.stroke();
      d.y += d.speed;
      d.x -= d.speed * 0.12;
      if (d.y > height + 40) {
        d.y = -d.len - Math.random() * 60;
        d.x = Math.random() * (width + 80);
      }
    }
    ctx!.globalAlpha = 1;
  }
  requestAnimationFrame(tick);
}

function animateKpiNumbers() {
  if (!state.motionOn) return;
  document.querySelectorAll<HTMLElement>('[data-count-target]').forEach(el => {
    const target = Number(el.dataset.countTarget || 0);
    const mode = el.dataset.countMode || 'compact';
    if (!Number.isFinite(target) || target === 0) return;
    const duration = 480;
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const cur = target * eased;
      if (mode === 'percent') el.textContent = cur.toFixed(1) + '%';
      else if (mode === 'money') el.textContent = fmtMoney(cur, true);
      else if (mode === 'int') el.textContent = String(Math.round(cur));
      else el.textContent = fmtNum(cur);
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

function buildEqBars(colorClass: string, heights: number[]): string {
  const bars = heights.map((h, i) => {
    const dur = (1.1 + (i % 4) * 0.28).toFixed(2);
    const delay = (i * -0.17).toFixed(2);
    return `<span class="eq-bar" style="height:${h}%;--eq-dur:${dur}s;--eq-delay:${delay}s;"></span>`;
  }).join('');
  return `<div class="eq-bars ${colorClass}" aria-hidden="true">${bars}</div>`;
}

function showToast(title: string, detail: string, allowCopy = false) {
  const el = document.getElementById('cyber-toast');
  if (!el) return;
  const copyTxt = state.lang === 'en' ? 'Copy Content' : '复制报告内容';
  const dlTxt = state.lang === 'en' ? 'Save via Browser' : '浏览器另存';
  el.innerHTML = `
    <div class="toast-head">
      <span>⚡ ${escapeHtml(title)}</span>
      <button class="toast-close" id="toast-close-btn" type="button">×</button>
    </div>
    <div class="toast-path">${escapeHtml(detail)}</div>
    ${allowCopy ? `
      <div class="toast-actions">
        <button class="action-btn emerald" id="toast-copy-btn" type="button">${copyTxt}</button>
        <button class="action-btn" id="toast-dl-btn" type="button">${dlTxt}</button>
      </div>
    ` : ''}
  `;
  el.classList.add('visible');
  document.getElementById('toast-close-btn')?.addEventListener('click', () => el.classList.remove('visible'));
  document.getElementById('toast-copy-btn')?.addEventListener('click', async () => {
    const doneTxt = state.lang === 'en' ? '✓ Copied' : '✓ 已复制到剪贴板';
    try {
      await navigator.clipboard.writeText(state.lastExportContent);
      const b = document.getElementById('toast-copy-btn');
      if (b) b.textContent = doneTxt;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = state.lastExportContent;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      const b = document.getElementById('toast-copy-btn');
      if (b) b.textContent = doneTxt;
    }
  });
  document.getElementById('toast-dl-btn')?.addEventListener('click', () => {
    triggerBlobDownload(state.lastExportContent, state.lastExportFileName);
  });
}

function triggerBlobDownload(content: string, filename: string) {
  try {
    const isCsv = filename.endsWith('.csv');
    const blob = new Blob([isCsv ? '\uFEFF' + content : content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    // ignore if iframe restricts downloads; server file already saved!
  }
}

function triggerDataUrlDownload(dataUrl: string, filename: string) {
  try {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch {
    // ignore
  }
}

/* ===== Export Generators ===== */
function buildFilterSummary(): string {
  const mLabels = getMetricLabels(state.lang);
  const sMeta = getScenarioMeta(state.lang);
  const parts = [
    `${state.lang === 'en' ? 'Window' : '时间窗'}: ${getActiveRangeText()}`,
    `${state.lang === 'en' ? 'Metric' : '主指标'}: ${mLabels[state.metric].short}`
  ];
  if (state.selectedModel) parts.push(`${state.lang === 'en' ? 'Model' : '模型'}: ${state.selectedModel}`);
  if (state.selectedPool) parts.push(`${state.lang === 'en' ? 'Pool' : '配额池'}: ${state.selectedPool}`);
  if (state.selectedScenario) parts.push(`${state.lang === 'en' ? 'Scenario' : '场景'}: ${sMeta[state.selectedScenario]?.label || state.selectedScenario}`);
  return parts.join(' | ');
}

function generateMarkdownReport(): string {
  const snap = lastComputedSnapshot;
  const data = state.data;
  if (!snap || !data) return state.lang === 'en' ? '# No data' : '# 暂无数据';
  const c = snap.costBreakdown;
  const totalInput = snap.kpiUncached + snap.kpiCacheRead + snap.kpiCacheWrite;
  const mLabels = getMetricLabels(state.lang);
  const pLabels = getPivotDimLabels(state.lang);
  const isEn = state.lang === 'en';
  const lines = [
    `# ${isEn ? 'Antigravity TokenPanel Usage Report' : 'Antigravity TOKEN 消耗查询报告'}`,
    ``,
    `- **${isEn ? 'Generated At' : '生成时间'}**：${new Date().toLocaleString(isEn ? 'en-US' : 'zh-CN')}`,
    `- **${isEn ? 'Scope' : '筛选范围'}**：${buildFilterSummary()}`,
    `- **${isEn ? 'Source' : '数据来源'}**：${data.meta.parsedDbCount}/${data.meta.totalDbCount} DBs · ${fmtExact(snap.kpiCalls)} calls`,
    `- **${isEn ? 'Currency' : '币种与汇率'}**：${state.pricing.currency}（1 USD = ${state.pricing.usdToCny} CNY, Sub $${state.pricing.monthlySubUsd}/mo）`,
    ``,
    `## 1. ${isEn ? 'Core KPIs' : '核心指标概览'}`,
    ``,
    `| ${isEn ? 'Metric' : '指标'} | ${isEn ? 'Value' : '数值'} | ${isEn ? 'Details' : '说明'} |`,
    `| :--- | ---: | :--- |`,
    `| ${mLabels[state.metric].cardTitle} | **${fmtNum(snap.kpiMetric)}** (${fmtExact(snap.kpiMetric)}) | In ${fmtNum(snap.kpiUncached)} · CacheRead ${fmtNum(snap.kpiCacheRead)} · CacheWrite ${fmtNum(snap.kpiCacheWrite)} · Out ${fmtNum(snap.kpiOutput)} |`,
    `| ${t(state.lang, 'kpiCacheTitle')} | **${snap.cacheRate.toFixed(1)}%** | Total In ${fmtNum(totalInput)} · Think ${fmtNum(snap.kpiThinking)} |`,
    `| ${t(state.lang, 'kpiCostTitle')} | **${fmtMoney(c.totalUsd)}** | In ${fmtMoney(c.inputUsd)} · CacheRead ${fmtMoney(c.cacheReadUsd)} · CacheWrite ${fmtMoney(c.cacheWriteUsd)} · Out ${fmtMoney(c.outputUsd)} |`,
    `| ${isEn ? 'Cache Savings' : '缓存已节省金额'} | **${fmtMoney(c.savedUsd)}** | ${isEn ? 'Saved vs uncached pricing' : '相对全额按新入价计费节省'} |`,
    ``,
    `## 2. ${t(state.lang, 'modelTitle')}`,
    ``,
    `| ${isEn ? 'Model' : '模型'} | ${isEn ? 'Pool' : '配额池'} | ${t(state.lang, 'callsCount')} | ${t(state.lang, 'cacheHitLabel')} | ${mLabels[state.metric].short} | ${t(state.lang, 'estCostLabel')} | ${isEn ? 'Saved' : '缓存节省'} |`,
    `| :--- | :--- | ---: | ---: | ---: | ---: | ---: |`,
    ...snap.models.map(m => `| ${m.name} | ${m.pool} | ${fmtExact(m.calls)} | ${m.cacheRate.toFixed(1)}% | ${fmtNum(m.metricVal)} | ${fmtMoney(m.costUsd)} | ${fmtMoney(m.savedUsd)} |`),
    ``,
    `## 3. ${t(state.lang, 'scenarioTitle')}`,
    ``,
    `| ${isEn ? 'Scenario' : '场景'} | ${t(state.lang, 'callsCount')} | ${mLabels[state.metric].short} | ${t(state.lang, 'estCostLabel')} |`,
    `| :--- | ---: | ---: | ---: |`,
    ...snap.scenarios.map(s => `| ${s.label} | ${fmtExact(s.calls)} | ${fmtNum(s.metricVal)} | ${fmtMoney(s.costUsd)} |`),
    ``,
    `## 4. ${t(state.lang, 'pivotTitle')}（${pLabels[state.pivotDim]}）`,
    ``,
    `| ${pLabels[state.pivotDim]} | ${t(state.lang, 'callsCount')} | ${t(state.lang, 'colIn')} | ${t(state.lang, 'colCache')} | ${t(state.lang, 'colOutThink')} | ${t(state.lang, 'colHit')} | ${mLabels[state.metric].short} | ${t(state.lang, 'estCostLabel')} | ${isEn ? 'Saved' : '缓存节省'} |`,
    `| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |`,
    ...snap.pivotRows.slice(0, 50).map(r => `| ${r.label.replace(/\|/g, '/')} | ${fmtExact(r.calls)} | ${fmtNum(r.uncached)} | ${fmtNum(r.cacheRead)} | ${fmtNum(r.output)} | ${r.cacheRate.toFixed(1)}% | ${fmtNum(r.metricVal)} | ${fmtMoney(r.costUsd)} | ${fmtMoney(r.savedUsd)} |`)
  ];
  return lines.join('\n');
}

function csvEscape(v: string | number): string {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function generateCsvReport(): string {
  const snap = lastComputedSnapshot;
  if (!snap) return '';
  const curLabel = state.pricing.currency;
  const mul = curLabel === 'CNY' ? state.pricing.usdToCny : 1;
  const mLabels = getMetricLabels(state.lang);
  const pLabels = getPivotDimLabels(state.lang);
  const header = [
    `${state.lang === 'en' ? 'Dimension' : '维度'}(${pLabels[state.pivotDim]})`,
    t(state.lang, 'callsCount'),
    'UncachedInput',
    'CacheRead',
    'CacheWrite',
    'Output',
    'Thinking',
    'TotalTokens',
    'CacheHit(%)',
    mLabels[state.metric].short,
    `API(${curLabel})`,
    `Saved(${curLabel})`
  ];
  const rows = snap.pivotRows.map(r => [
    r.label,
    r.calls,
    r.uncached,
    r.cacheRead,
    r.cacheWrite,
    r.output,
    r.thinking,
    r.totalTokens,
    r.cacheRate.toFixed(2),
    r.metricVal,
    (r.costUsd * mul).toFixed(4),
    (r.savedUsd * mul).toFixed(4)
  ]);
  return [header, ...rows].map(row => row.map(csvEscape).join(',')).join('\r\n');
}

function generateJsonReport(): string {
  return JSON.stringify({
    exportedAt: new Date().toISOString(),
    filter: {
      range: state.range,
      customStart: state.customStart,
      customEnd: state.customEnd,
      metric: state.metric,
      selectedDay: state.selectedDay,
      selectedModel: state.selectedModel,
      selectedPool: state.selectedPool,
      selectedScenario: state.selectedScenario,
      pivotDim: state.pivotDim
    },
    pricing: state.pricing,
    meta: state.data?.meta,
    summary: lastComputedSnapshot
  }, null, 2);
}

async function handleExport(format: 'md' | 'csv' | 'json') {
  document.getElementById('export-menu')?.classList.remove('open');
  if (!lastComputedSnapshot) return;
  const content = format === 'md' ? generateMarkdownReport() : format === 'csv' ? generateCsvReport() : generateJsonReport();
  const label = `cyber-token-${state.pivotDim}`;
  state.lastExportContent = content;
  state.lastExportFileName = `${label}.${format}`;

  try {
    const res = await app.callServerTool({
      name: 'export_token_report',
      arguments: { format, content, label }
    });
    const sc = (res as { structuredContent?: { fileName?: string; filePath?: string; bytes?: number } })?.structuredContent;
    if (sc?.filePath) {
      state.lastExportFileName = sc.fileName || state.lastExportFileName;
      showToast(
        t(state.lang, 'toastExportTitle', { kb: ((sc.bytes || 0) / 1024).toFixed(1) }),
        t(state.lang, 'toastExportPath', { path: sc.filePath }),
        true
      );
      return;
    }
  } catch (err) {
    console.error('Server export failed, falling back to browser download:', err);
  }
  triggerBlobDownload(content, state.lastExportFileName);
  showToast(t(state.lang, 'toastExportBrowser'), t(state.lang, 'toastExportBrowserDesc'), true);
}

/* ===== Poster Modal ===== */
function openPosterModal() {
  if (!lastComputedSnapshot) return;
  const snap = lastComputedSnapshot;
  const mLabels = getMetricLabels(state.lang);
  const totalModelMetric = snap.models.reduce((s, m) => s + m.metricVal, 0) || 1;
  const totalScenMetric = snap.scenarios.reduce((s, x) => s + x.metricVal, 0) || 1;
  const pk = String(snap.peakHour).padStart(2, '0');

  const dataUrl = renderCyberPosterDataUrl({
    lang: state.lang,
    rangeLabel: getActiveRangeText(),
    metricLabel: mLabels[state.metric].cardTitle,
    metricValueText: fmtNum(snap.kpiMetric),
    totalTokensText: fmtNum(snap.kpiTotalRaw),
    cacheRatePct: snap.cacheRate,
    savedMoneyText: fmtMoney(snap.costBreakdown.savedUsd, true),
    costMoneyText: fmtMoney(snap.costBreakdown.totalUsd, true),
    callsCountText: state.lang === 'en' ? fmtExact(snap.kpiCalls) : `${fmtExact(snap.kpiCalls)} 次`,
    activeDaysText: state.lang === 'en' ? `${snap.activeDayCount} active days` : `${snap.activeDayCount} 活跃天`,
    streakText: state.lang === 'en' ? `${snap.streakDays}d streak` : `连活 ${snap.streakDays} 天`,
    peakHourText: `${pk}:00-${pk}:59`,
    hourTotals: snap.hourTotalsMetric,
    topModels: snap.models.slice(0, 3).map(m => ({
      name: m.name,
      pool: m.pool,
      valueText: fmtNum(m.metricVal),
      sharePct: (m.metricVal / totalModelMetric) * 100
    })),
    topScenarios: snap.scenarios.slice(0, 3).map(s => ({
      label: s.label,
      sharePct: (s.metricVal / totalScenMetric) * 100,
      color: s.color
    }))
  });
  state.lastPosterDataUrl = dataUrl;

  const modal = document.getElementById('poster-modal');
  if (!modal) return;
  modal.innerHTML = `
    <div class="poster-modal">
      <div class="poster-modal-head">
        <div>
          <div class="poster-modal-title">${escapeHtml(t(state.lang, 'posterModalTitle'))}</div>
          <div class="poster-modal-desc">${escapeHtml(t(state.lang, 'posterModalDesc'))}</div>
        </div>
        <button class="toast-close" id="poster-close-x" type="button">×</button>
      </div>
      <img class="poster-preview-img" src="${dataUrl}" alt="Cyber Token Report Poster" />
      <div class="poster-modal-actions">
        <button class="action-btn emerald" id="poster-save-local" type="button">${escapeHtml(t(state.lang, 'posterSaveLocal'))}</button>
        <button class="action-btn" id="poster-dl-btn" type="button">${escapeHtml(t(state.lang, 'posterDownload'))}</button>
        <button class="action-btn" id="poster-copy-btn" type="button">${escapeHtml(t(state.lang, 'posterCopy'))}</button>
        <button class="action-btn" id="poster-close-btn" type="button">${escapeHtml(t(state.lang, 'posterClose'))}</button>
      </div>
    </div>
  `;
  modal.classList.add('open');

  const closeModal = () => modal.classList.remove('open');
  modal.onclick = (e) => { if (e.target === modal) closeModal(); };
  document.getElementById('poster-close-x')?.addEventListener('click', closeModal);
  document.getElementById('poster-close-btn')?.addEventListener('click', closeModal);
  document.getElementById('poster-dl-btn')?.addEventListener('click', () => {
    triggerDataUrlDownload(state.lastPosterDataUrl, `cyber-token-poster-${new Date().toISOString().slice(0, 10)}.png`);
  });
  document.getElementById('poster-save-local')?.addEventListener('click', async () => {
    try {
      const res = await app.callServerTool({
        name: 'export_token_report',
        arguments: {
          format: 'png',
          content: state.lastPosterDataUrl,
          label: 'cyber-token-poster'
        }
      });
      const sc = (res as { structuredContent?: { filePath?: string; bytes?: number } })?.structuredContent;
      if (sc?.filePath) {
        showToast(
          t(state.lang, 'toastPngSaved', { kb: ((sc.bytes || 0) / 1024).toFixed(1) }),
          t(state.lang, 'toastExportPath', { path: sc.filePath }),
          false
        );
      }
    } catch (err) {
      console.error('Save poster failed:', err);
    }
  });
  document.getElementById('poster-copy-btn')?.addEventListener('click', async () => {
    const btn = document.getElementById('poster-copy-btn');
    try {
      const resp = await fetch(state.lastPosterDataUrl);
      const blob = await resp.blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      if (btn) btn.textContent = t(state.lang, 'posterCopied');
    } catch {
      showToast(t(state.lang, 'posterBtn'), t(state.lang, 'posterCopyFail'), false);
    }
  });
}

function getUiPrefs(): UiPrefs {
  const p = state.pricing.uiPrefs;
  const sec = p?.autoRefreshSec === 30 || p?.autoRefreshSec === 60 ? p.autoRefreshSec : 0;
  const warn = Number.isFinite(Number(p?.alertWarnPct)) ? Math.min(99, Math.max(1, Number(p!.alertWarnPct))) : 20;
  const crit = Number.isFinite(Number(p?.alertCritPct)) ? Math.min(warn, Math.max(1, Number(p!.alertCritPct))) : Math.min(warn, 10);
  const lang: Lang = p?.lang === 'en' ? 'en' : 'zh';
  const budget = Number.isFinite(Number(p?.dailyBudgetUsd)) ? Math.max(0, Number(p!.dailyBudgetUsd)) : 0;
  return { autoRefreshSec: sec, alertWarnPct: warn, alertCritPct: crit, lang, dailyBudgetUsd: budget };
}

function makeEmptyPeriod(): PeriodSummary {
  return { metricVal: 0, totalTokens: 0, calls: 0, uncached: 0, cacheRead: 0, cacheWrite: 0, cacheRate: 0, costUsd: 0 };
}

function finalizePeriod(p: PeriodSummary): PeriodSummary {
  const inp = p.uncached + p.cacheRead + p.cacheWrite;
  p.cacheRate = inp > 0 ? (p.cacheRead / inp) * 100 : 0;
  return p;
}

function computePeriodComparison(data: AnalyticsPayload) {
  const today = makeEmptyPeriod();
  const yesterday = makeEmptyPeriod();
  const last7d = makeEmptyPeriod();
  const prev7d = makeEmptyPeriod();
  const todayMs = parseDateLocal(data.meta.today).getTime();
  const weights = data.meta.weights;

  for (const b of data.buckets) {
    const day = data.dims.days[b[0]];
    const model = data.dims.models[b[1]];
    const pool = data.dims.pools[b[2]];
    const scenario = data.dims.scenarios[b[3]];

    if (state.selectedModel && model !== state.selectedModel) continue;
    if (state.selectedPool && pool !== state.selectedPool) continue;
    if (state.selectedScenario && scenario !== state.selectedScenario) continue;

    const diff = Math.floor((todayMs - parseDateLocal(day).getTime()) / 86400000);
    if (diff < 0 || diff >= 14) continue;

    const mv = calcBucketMetric(b, state.metric, weights);
    const tot = b[6] + b[7] + b[8] + b[9];
    const cost = calcBucketCost(b, model).totalUsd;

    const add = (target: PeriodSummary) => {
      target.metricVal += mv;
      target.totalTokens += tot;
      target.calls += b[5];
      target.uncached += b[6];
      target.cacheRead += b[7];
      target.cacheWrite += b[8];
      target.costUsd += cost;
    };

    if (diff === 0) add(today);
    else if (diff === 1) add(yesterday);
    if (diff < 7) add(last7d);
    else add(prev7d);
  }

  return {
    today: finalizePeriod(today),
    yesterday: finalizePeriod(yesterday),
    last7d: finalizePeriod(last7d),
    prev7d: finalizePeriod(prev7d)
  };
}

function formatDelta(cur: number, prev: number, kind: 'cost' | 'pt'): { text: string; cls: string } {
  if (kind === 'pt') {
    const diff = cur - prev;
    if (Math.abs(diff) < 0.05) return { text: t(state.lang, 'flat'), cls: 'flat' };
    return {
      text: `${diff > 0 ? '▲ +' : '▼ '}${diff.toFixed(1)} pt`,
      cls: diff > 0 ? 'good-up' : 'bad-down'
    };
  }
  if (prev <= 0 && cur <= 0) return { text: t(state.lang, 'flat'), cls: 'flat' };
  if (prev <= 0 && cur > 0) return { text: t(state.lang, 'newAdd'), cls: 'up' };
  const pct = ((cur - prev) / prev) * 100;
  if (Math.abs(pct) < 0.05) return { text: t(state.lang, 'flat'), cls: 'flat' };
  return {
    text: `${pct > 0 ? '▲ +' : '▼ '}${pct.toFixed(1)}%`,
    cls: pct > 0 ? 'up' : 'down'
  };
}

function buildComparePodHtml(opts: {
  title: string;
  tag: string;
  tagCls?: string;
  curLabel: string;
  prevLabel: string;
  cur: PeriodSummary;
  prev: PeriodSummary;
}): string {
  const { title, tag, tagCls = '', curLabel, prevLabel, cur, prev } = opts;
  const mLabels = getMetricLabels(state.lang);
  const mDelta = formatDelta(cur.metricVal, prev.metricVal, 'cost');
  const cDelta = formatDelta(cur.calls, prev.calls, 'cost');
  const hitDelta = formatDelta(cur.cacheRate, prev.cacheRate, 'pt');
  const costDelta = formatDelta(cur.costUsd, prev.costUsd, 'cost');

  const maxBar = Math.max(cur.metricVal, prev.metricVal, 1);
  const curW = (cur.metricVal / maxBar) * 100;
  const prevW = (prev.metricVal / maxBar) * 100;

  return `
    <div class="compare-pod">
      <div class="compare-head">
        <div class="compare-title">${escapeHtml(title)}</div>
        <span class="compare-tag ${tagCls}">${tag}</span>
      </div>
      <div class="compare-metric-list">
        <div class="compare-item">
          <div class="compare-item-top">
            <span>${mLabels[state.metric].short}</span>
            <span class="delta-pill ${mDelta.cls}">${mDelta.text}</span>
          </div>
          <div class="compare-item-vals">
            <span class="compare-val-cur">${fmtNum(cur.metricVal)}</span>
            <span class="compare-val-prev">vs ${fmtNum(prev.metricVal)}</span>
          </div>
        </div>
        <div class="compare-item">
          <div class="compare-item-top">
            <span>${t(state.lang, 'callsCount')}</span>
            <span class="delta-pill ${cDelta.cls}">${cDelta.text}</span>
          </div>
          <div class="compare-item-vals">
            <span class="compare-val-cur">${fmtExact(cur.calls)}${t(state.lang, 'callsUnit')}</span>
            <span class="compare-val-prev">vs ${fmtExact(prev.calls)}</span>
          </div>
        </div>
        <div class="compare-item">
          <div class="compare-item-top">
            <span>${t(state.lang, 'cacheHitLabel')}</span>
            <span class="delta-pill ${hitDelta.cls}">${hitDelta.text}</span>
          </div>
          <div class="compare-item-vals">
            <span class="compare-val-cur" style="color:var(--emerald);">${cur.cacheRate.toFixed(1)}%</span>
            <span class="compare-val-prev">vs ${prev.cacheRate.toFixed(1)}%</span>
          </div>
        </div>
        <div class="compare-item">
          <div class="compare-item-top">
            <span>${t(state.lang, 'estCostLabel')}</span>
            <span class="delta-pill ${costDelta.cls}">${costDelta.text}</span>
          </div>
          <div class="compare-item-vals">
            <span class="compare-val-cur" style="color:var(--amber);">${fmtMoney(cur.costUsd)}</span>
            <span class="compare-val-prev">vs ${fmtMoney(prev.costUsd)}</span>
          </div>
        </div>
      </div>
      <div class="compare-dual-bar">
        <div class="compare-bar-row">
          <span style="color:var(--cyan);">${escapeHtml(curLabel)}</span>
          <div class="compare-bar-track"><div class="compare-bar-cur" style="width:${Math.max(cur.metricVal > 0 ? 3 : 0, curW).toFixed(1)}%;"></div></div>
          <span style="text-align:right;color:var(--text-primary);">${fmtNum(cur.metricVal)}</span>
        </div>
        <div class="compare-bar-row">
          <span>${escapeHtml(prevLabel)}</span>
          <div class="compare-bar-track"><div class="compare-bar-prev" style="width:${Math.max(prev.metricVal > 0 ? 3 : 0, prevW).toFixed(1)}%;"></div></div>
          <span style="text-align:right;">${fmtNum(prev.metricVal)}</span>
        </div>
      </div>
    </div>
  `;
}

function diagnoseTurns(turns: TurnDetail[]): {
  byTurn: TurnDiagnostic[];
  cliffCount: number;
  costCount: number;
  slowCount: number;
  totalWasteUsd: number;
  highlights: Array<{ kind: 'cliff' | 'cost' | 'slow'; turn: TurnDetail; diag: TurnDiagnostic }>;
} {
  const avgCost = turns.reduce((s, x) => s + x.costUsd, 0) / Math.max(turns.length, 1);
  const avgDur = turns.reduce((s, x) => s + x.durationMs, 0) / Math.max(turns.length, 1);
  let cliffCount = 0;
  let costCount = 0;
  let slowCount = 0;
  let totalWasteUsd = 0;
  const byTurn: TurnDiagnostic[] = [];
  const highlights: Array<{ kind: 'cliff' | 'cost' | 'slow'; turn: TurnDetail; diag: TurnDiagnostic }> = [];

  for (let i = 0; i < turns.length; i++) {
    const cur = turns[i];
    const prev = i > 0 ? turns[i - 1] : null;
    const turnIn = cur.uncachedInput + cur.cacheRead + cur.cacheWrite;
    const isCliff =
      turnIn >= 15_000 &&
      ((prev !== null && prev.cacheRate >= 50 && (prev.cacheRate - cur.cacheRate >= 35 || cur.cacheRate < 25)) ||
        (cur.uncachedInput >= 80_000 && cur.cacheRate < 20));
    const isCostSpike = cur.costUsd >= Math.max(0.15, avgCost * 2.5);
    const isSlow = cur.durationMs >= Math.max(15_000, avgDur * 2.0);

    let extraCostUsd = 0;
    if (isCliff) {
      const rate = resolveRate(cur.model);
      const savedRatio = Math.max(0, 0.85 - cur.cacheRate / 100);
      extraCostUsd = (turnIn * savedRatio * Math.max(0, rate.input - rate.cacheRead)) / 1e6;
      totalWasteUsd += extraCostUsd;
      cliffCount++;
    }
    if (isCostSpike) costCount++;
    if (isSlow) slowCount++;

    const diag: TurnDiagnostic = { isCliff, isCostSpike, isSlow, extraCostUsd };
    byTurn.push(diag);

    if (isCliff) highlights.push({ kind: 'cliff', turn: cur, diag });
    else if (isCostSpike) highlights.push({ kind: 'cost', turn: cur, diag });
    else if (isSlow) highlights.push({ kind: 'slow', turn: cur, diag });
  }

  highlights.sort((a, b) => {
    const rank = (k: 'cliff' | 'cost' | 'slow') => (k === 'cliff' ? 0 : k === 'cost' ? 1 : 2);
    if (rank(a.kind) !== rank(b.kind)) return rank(a.kind) - rank(b.kind);
    return b.turn.costUsd - a.turn.costUsd;
  });

  return { byTurn, cliffCount, costCount, slowCount, totalWasteUsd, highlights: highlights.slice(0, 3) };
}

function buildSessionDrilldownHtml(data: AnalyticsPayload, bootCls: string): string {
  const sMeta = getScenarioMeta(state.lang);
  const convTotals = new Map<string, { total: number; calls: number }>();
  for (const b of data.buckets) {
    const conv = data.dims.conversations[b[4]];
    if (!conv) continue;
    let cur = convTotals.get(conv.id);
    if (!cur) { cur = { total: 0, calls: 0 }; convTotals.set(conv.id, cur); }
    cur.total += b[6] + b[7] + b[8] + b[9];
    cur.calls += b[5];
  }
  const sortedConvs = [...data.dims.conversations].sort((a, b) => b.lastTs - a.lastTs);
  const selectedId = state.selectedSessionId || sortedConvs[0]?.id || '';

  const optionsHtml = sortedConvs.length === 0
    ? `<option value="">${escapeHtml(t(state.lang, 'noSessions'))}</option>`
    : sortedConvs.map(c => {
        const st = convTotals.get(c.id);
        const info = st ? `${fmtNum(st.total)} · ${st.calls}${state.lang === 'en' ? '' : '次'}` : '0';
        return `<option value="${escapeHtml(c.id)}" ${c.id === selectedId ? 'selected' : ''}>${escapeHtml(c.title)} [${escapeHtml(c.project)} · ${info}]</option>`;
      }).join('');

  let bodyHtml = '';
  if (state.sessionTurnsLoading) {
    bodyHtml = `<div class="empty-state">${escapeHtml(t(state.lang, 'loadingTurns'))}</div>`;
  } else if (state.sessionTurns?.error) {
    bodyHtml = `<div class="empty-state">${escapeHtml(state.sessionTurns.error)}</div>`;
  } else if (!state.sessionTurns || !state.sessionTurns.turns || state.sessionTurns.turns.length === 0) {
    bodyHtml = `<div class="empty-state">${escapeHtml(t(state.lang, 'selectSessionHint'))}</div>`;
  } else {
    const s = state.sessionTurns.summary!;
    const turns = state.sessionTurns.turns;
    const diagResult = diagnoseTurns(turns);

    // SVG Chart with X-axis anti-overlap + Cliff diamond markers
    const svgW = 860, svgH = 184, padL = 12, padR = 12, padT = 20, padB = 24;
    const chartH = svgH - padT - padB;
    const maxTok = Math.max(...turns.map(tItem => tItem.totalTokens), 1);
    const maxDurSec = Math.max(...turns.map(tItem => tItem.durationMs / 1000), 1);
    const stepW = (svgW - padL - padR) / turns.length;
    const barW = Math.min(28, Math.max(4, stepW * 0.62));
    const labelEvery = turns.length > 26 ? Math.ceil(turns.length / 18) : 1;

    const labelIndices = new Set<number>();
    let lastLblX = -999;
    for (let idx = 0; idx < turns.length; idx++) {
      const cx = padL + idx * stepW + stepW / 2;
      if (idx === turns.length - 1) {
        for (const prevIdx of Array.from(labelIndices)) {
          const px = padL + prevIdx * stepW + stepW / 2;
          if (cx - px < 34 && prevIdx !== 0) labelIndices.delete(prevIdx);
        }
        labelIndices.add(idx);
      } else if (idx === 0 || (idx + 1) % labelEvery === 0) {
        if (cx - lastLblX >= 34) {
          labelIndices.add(idx);
          lastLblX = cx;
        }
      }
    }

    const linePts: string[] = [];
    const cliffMarkersSvg: string[] = [];
    const barsSvg = turns.map((tItem, idx) => {
      const cx = padL + idx * stepW + stepW / 2;
      const x = cx - barW / 2;
      const totH = Math.max(3, (tItem.totalTokens / maxTok) * chartH);
      const hCache = (tItem.cacheRead / Math.max(tItem.totalTokens, 1)) * totH;
      const hNew = ((tItem.uncachedInput + tItem.cacheWrite) / Math.max(tItem.totalTokens, 1)) * totH;
      const hOut = Math.max(0, totH - hCache - hNew);

      const yOut = padT + chartH - totH;
      const yNew = yOut + hOut;
      const yCache = yNew + hNew;

      const durSec = tItem.durationMs / 1000;
      const ly = padT + chartH - (durSec / maxDurSec) * (chartH * 0.9);
      linePts.push(`${cx.toFixed(1)},${ly.toFixed(1)}`);

      const dInfo = diagResult.byTurn[idx];
      if (dInfo?.isCliff) {
        const my = Math.max(8, yOut - 7);
        cliffMarkersSvg.push(`<polygon points="${cx.toFixed(1)},${(my - 4.5).toFixed(1)} ${(cx + 4.5).toFixed(1)},${my.toFixed(1)} ${cx.toFixed(1)},${(my + 4.5).toFixed(1)} ${(cx - 4.5).toFixed(1)},${my.toFixed(1)}" fill="#ff2e93" stroke="#ffffff" stroke-width="0.9" style="pointer-events:none;"/>`);
      }

      const showLbl = labelIndices.has(idx);
      return `
        <g class="trend-bar" data-turn-idx="${idx}">
          <rect x="${x.toFixed(1)}" y="${padT}" width="${barW.toFixed(1)}" height="${chartH}" fill="transparent"/>
          ${hCache > 0 ? `<rect x="${x.toFixed(1)}" y="${yCache.toFixed(1)}" width="${barW.toFixed(1)}" height="${hCache.toFixed(1)}" rx="1.5" fill="#00f5a0" fill-opacity="0.82"/>` : ''}
          ${hNew > 0 ? `<rect x="${x.toFixed(1)}" y="${yNew.toFixed(1)}" width="${barW.toFixed(1)}" height="${hNew.toFixed(1)}" rx="1.5" fill="#00f0ff" fill-opacity="0.88"/>` : ''}
          ${hOut > 0 ? `<rect x="${x.toFixed(1)}" y="${yOut.toFixed(1)}" width="${barW.toFixed(1)}" height="${hOut.toFixed(1)}" rx="1.5" fill="#ff2e93" fill-opacity="0.92"/>` : ''}
          ${showLbl ? `<text x="${cx.toFixed(1)}" y="${(svgH - 6).toFixed(1)}" text-anchor="middle" fill="${dInfo?.isCliff ? '#ff2e93' : 'var(--text-muted)'}" font-size="9.5" font-family="var(--font-mono)">#${tItem.turn}</text>` : ''}
        </g>
      `;
    }).join('');

    const dotsSvg = turns.map((tItem, idx) => {
      const cx = padL + idx * stepW + stepW / 2;
      const ly = padT + chartH - ((tItem.durationMs / 1000) / maxDurSec) * (chartH * 0.9);
      return `<circle cx="${cx.toFixed(1)}" cy="${ly.toFixed(1)}" r="${turns.length > 40 ? 2 : 3}" fill="#ffd23f" style="pointer-events:none;"/>`;
    }).join('');

    const hasIssues = diagResult.cliffCount + diagResult.costCount + diagResult.slowCount > 0;
    const summaryText = hasIssues
      ? t(state.lang, 'diagSummary', {
          cliff: diagResult.cliffCount,
          cost: diagResult.costCount,
          slow: diagResult.slowCount,
          waste: fmtMoney(diagResult.totalWasteUsd)
        })
      : t(state.lang, 'diagHealthy');

    const cardsHtml = diagResult.highlights.length > 0 ? `
      <div class="diag-cards">
        ${diagResult.highlights.map(h => {
          const toolTxt = h.turn.tools.length > 0 ? h.turn.tools.slice(0, 2).join(', ') : (sMeta[h.turn.scenario]?.label || h.turn.scenario);
          const hint = h.kind === 'cliff'
            ? t(state.lang, 'diagCardCliffHint', { hit: h.turn.cacheRate.toFixed(1), in: fmtNum(h.turn.uncachedInput), waste: fmtMoney(h.diag.extraCostUsd) })
            : h.kind === 'cost'
            ? t(state.lang, 'diagCardCostHint', { cost: fmtMoney(h.turn.costUsd), in: fmtNum(h.turn.uncachedInput) })
            : t(state.lang, 'diagCardSlowHint', { dur: (h.turn.durationMs / 1000).toFixed(1), ttft: h.turn.ttftMs > 0 ? (h.turn.ttftMs / 1000).toFixed(1) + 's' : '--' });
          const badgeCls = h.kind === 'cliff' ? 'cliff' : h.kind === 'cost' ? 'cost' : 'slow';
          const badgeTxt = h.kind === 'cliff' ? t(state.lang, 'diagTagCliff', { pct: h.turn.cacheRate.toFixed(0) }) : h.kind === 'cost' ? t(state.lang, 'diagTagCost') : t(state.lang, 'diagTagSlow');
          return `
            <button class="diag-card ${h.kind}" data-jump-turn="${h.turn.turn}" type="button">
              <div class="diag-card-head">
                <span style="color:var(--cyan);">#${h.turn.turn} · ${escapeHtml(toolTxt)}</span>
                <span class="diag-tag ${badgeCls}">${escapeHtml(badgeTxt)}</span>
              </div>
              <div class="diag-card-sub">${escapeHtml(hint)}</div>
            </button>
          `;
        }).join('')}
      </div>
    ` : '';

    const diagPanelHtml = `
      <div class="diag-strip">
        <div class="diag-strip-top">
          <span class="diag-summary ${hasIssues ? 'has-issue' : 'healthy'}">${escapeHtml(summaryText)}</span>
          <div class="diag-pills">
            <button class="diag-pill ${state.diagFilter === 'all' ? 'active' : ''}" data-diag-filter="all" type="button">${escapeHtml(t(state.lang, 'diagAll', { n: turns.length }))}</button>
            <button class="diag-pill ${state.diagFilter === 'cliff' ? 'active-cliff' : ''}" data-diag-filter="cliff" type="button">${escapeHtml(t(state.lang, 'diagCliff', { n: diagResult.cliffCount }))}</button>
            <button class="diag-pill ${state.diagFilter === 'cost' ? 'active-cost' : ''}" data-diag-filter="cost" type="button">${escapeHtml(t(state.lang, 'diagCost', { n: diagResult.costCount }))}</button>
            <button class="diag-pill ${state.diagFilter === 'slow' ? 'active' : ''}" data-diag-filter="slow" type="button">${escapeHtml(t(state.lang, 'diagSlow', { n: diagResult.slowCount }))}</button>
          </div>
        </div>
        ${cardsHtml}
      </div>
    `;

    const indexedTurns = turns.map((tItem, idx) => ({ tItem, diag: diagResult.byTurn[idx] }))
      .filter(({ diag }) => {
        if (state.diagFilter === 'cliff') return diag.isCliff;
        if (state.diagFilter === 'cost') return diag.isCostSpike;
        if (state.diagFilter === 'slow') return diag.isSlow;
        return true;
      })
      .reverse();

    const rowsHtml = indexedTurns.length === 0
      ? `<tr><td colspan="10" class="empty-state">${escapeHtml(t(state.lang, 'emptyDiagFilter'))}</td></tr>`
      : indexedTurns.map(({ tItem, diag }) => {
        const sLabel = sMeta[tItem.scenario]?.label || tItem.scenario;
        const toolBadges = tItem.tools.slice(0, 3).map(tl => `<span class="tool-tag">${escapeHtml(tl)}</span>`).join('')
          + (tItem.tools.length > 3 ? `<span class="tool-tag">+${tItem.tools.length - 3}</span>` : '');
        const diagTags = [
          diag.isCliff ? `<span class="diag-tag cliff">${escapeHtml(t(state.lang, 'diagTagCliff', { pct: tItem.cacheRate.toFixed(0) }))}</span>` : '',
          diag.isCostSpike ? `<span class="diag-tag cost">${escapeHtml(t(state.lang, 'diagTagCost'))}</span>` : '',
          diag.isSlow ? `<span class="diag-tag slow">${escapeHtml(t(state.lang, 'diagTagSlow'))}</span>` : ''
        ].filter(Boolean).join('');
        const rowCls = [
          diag.isCliff ? 'turn-row-cliff' : (diag.isCostSpike || diag.isSlow ? 'turn-row-spike' : ''),
          state.focusTurnNum === tItem.turn ? 'turn-row-focus' : ''
        ].filter(Boolean).join(' ');
        return `
          <tr id="turn-row-${tItem.turn}" class="${rowCls}">
            <td style="color:var(--cyan);font-weight:700;">#${tItem.turn}${diagTags}</td>
            <td style="color:var(--text-secondary);">${escapeHtml(tItem.day.slice(5))} ${escapeHtml(tItem.timeLabel)}</td>
            <td>${escapeHtml(tItem.model)}</td>
            <td>${toolBadges || `<span style="color:var(--text-muted);">${escapeHtml(sLabel)}</span>`}</td>
            <td>${fmtNum(tItem.uncachedInput)}</td>
            <td>${fmtNum(tItem.cacheRead)}</td>
            <td>${fmtNum(tItem.output)} <span style="color:var(--text-muted);font-size:10px;">(${fmtNum(tItem.thinking)})</span></td>
            <td style="color:${diag.isCliff ? 'var(--magenta)' : 'var(--emerald)'};font-weight:${diag.isCliff ? 700 : 400};">${tItem.cacheRate.toFixed(1)}%</td>
            <td>${(tItem.durationMs / 1000).toFixed(1)}s <span style="color:var(--text-muted);font-size:10px;">/ ${tItem.ttftMs > 0 ? (tItem.ttftMs / 1000).toFixed(1) + 's' : '--'}</span></td>
            <td style="color:var(--amber);font-weight:${diag.isCostSpike ? 700 : 400};">${fmtMoney(tItem.costUsd)}</td>
          </tr>
        `;
      }).join('');

    bodyHtml = `
      <div class="session-kpi-strip">
        <div class="session-kpi-chip">
          <div class="session-kpi-k">${t(state.lang, 'turnCallsKpi')} <span class="est-badge exact">${t(state.lang, 'badgeExact')}</span></div>
          <div class="session-kpi-v" style="color:var(--cyan);">${s.turns}${t(state.lang, 'turnUnit')}</div>
        </div>
        <div class="session-kpi-chip">
          <div class="session-kpi-k">${t(state.lang, 'turnTotalKpi')} <span class="est-badge exact">${t(state.lang, 'badgeExact')}</span></div>
          <div class="session-kpi-v">${fmtNum(s.totalTokens)}</div>
        </div>
        <div class="session-kpi-chip">
          <div class="session-kpi-k">${t(state.lang, 'turnCacheKpi')} <span class="est-badge exact">${t(state.lang, 'badgeExact')}</span></div>
          <div class="session-kpi-v" style="color:var(--emerald);">${s.cacheRate.toFixed(1)}%</div>
        </div>
        <div class="session-kpi-chip">
          <div class="session-kpi-k">${t(state.lang, 'turnDurKpi')} <span class="est-badge exact">${t(state.lang, 'badgeExact')}</span></div>
          <div class="session-kpi-v" style="color:var(--amber);">${(s.avgDurationMs / 1000).toFixed(1)}s / ${s.avgTtftMs > 0 ? (s.avgTtftMs / 1000).toFixed(1) + 's' : '--'}</div>
        </div>
        <div class="session-kpi-chip">
          <div class="session-kpi-k">${t(state.lang, 'turnCostKpi')} <span class="est-badge">${t(state.lang, 'estBadgeShort')}</span></div>
          <div class="session-kpi-v" style="color:var(--magenta);">${fmtMoney(s.totalCostUsd)}</div>
        </div>
      </div>

      ${diagPanelHtml}

      <div class="turn-legend">
        <span class="turn-legend-item"><span class="turn-legend-dot" style="background:#00f5a0;"></span>${t(state.lang, 'legendCache')}</span>
        <span class="turn-legend-item"><span class="turn-legend-dot" style="background:#00f0ff;"></span>${t(state.lang, 'legendNew')}</span>
        <span class="turn-legend-item"><span class="turn-legend-dot" style="background:#ff2e93;"></span>${t(state.lang, 'legendOut')}</span>
        <span class="turn-legend-item"><span class="turn-legend-dot" style="background:#ffd23f;border-radius:50%;"></span>${t(state.lang, 'legendDur')}</span>
        <span class="turn-legend-item"><span class="turn-legend-dot" style="background:#ff2e93;transform:rotate(45deg);"></span>${t(state.lang, 'legendCliff')}</span>
        <span style="margin-left:auto;color:var(--text-muted);font-family:var(--font-mono);font-size:10.5px;">${t(state.lang, 'hoverBarHint')}</span>
      </div>

      <div class="turn-chart-wrap">
        <svg class="trend-svg" viewBox="0 0 ${svgW} ${svgH}" preserveAspectRatio="none">
          <line x1="${padL}" y1="${padT + chartH}" x2="${svgW - padR}" y2="${padT + chartH}" stroke="var(--border-subtle)" stroke-dasharray="3 3"/>
          ${barsSvg}
          ${turns.length > 1 ? `<polyline fill="none" stroke="#ffd23f" stroke-width="1.8" stroke-opacity="0.88" points="${linePts.join(' ')}" style="pointer-events:none;"/>` : ''}
          ${dotsSvg}
          ${cliffMarkersSvg.join('')}
        </svg>
      </div>

      <div class="turn-table-wrap">
        <table class="turn-table">
          <thead>
            <tr>
              <th>${t(state.lang, 'colTurn')}</th>
              <th>${t(state.lang, 'colTime')}</th>
              <th>${t(state.lang, 'colModel')}</th>
              <th>${t(state.lang, 'colTools')}</th>
              <th>${t(state.lang, 'colIn')}</th>
              <th>${t(state.lang, 'colCache')}</th>
              <th>${t(state.lang, 'colOutThink')}</th>
              <th>${t(state.lang, 'colHit')}</th>
              <th>${t(state.lang, 'colDurTtft')}</th>
              <th>${t(state.lang, 'colCost')}</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  return `
    <div class="cyber-card ${bootCls}" id="session-drilldown-card" style="animation-delay:0.26s">
      <div class="panel-head">
        <div>
          <div class="panel-title"><span class="panel-title-bar"></span>${t(state.lang, 'sessionTitle')} <span class="est-badge exact">${t(state.lang, 'sessionExact')}</span></div>
          <div class="panel-desc">${t(state.lang, 'sessionDesc')}</div>
        </div>
        <div class="session-bar">
          <select class="cyber-select session-select" id="session-select">${optionsHtml}</select>
        </div>
      </div>
      ${bodyHtml}
    </div>
  `;
}

async function loadSessionTurns(convId: string, silent = false) {
  if (!convId) return;
  state.selectedSessionId = convId;
  if (!silent) {
    state.diagFilter = 'all';
    state.focusTurnNum = null;
    state.sessionTurnsLoading = true;
    render();
  }
  try {
    const res = await app.callServerTool({
      name: 'get_session_turns',
      arguments: { conversationId: convId }
    });
    const sc = (res as { structuredContent?: SessionTurnsPayload })?.structuredContent;
    if (state.selectedSessionId !== convId) return;
    if (sc) {
      state.sessionTurns = sc;
    }
  } catch (err) {
    console.error('Load session turns failed:', err);
  } finally {
    if (state.selectedSessionId === convId) {
      state.sessionTurnsLoading = false;
      render();
    }
  }
}

/* ===== Main Render ===== */
function render() {
  const data = state.data;
  const root = document.getElementById('app-root');
  if (!root) return;

  if (!data) {
    root.innerHTML = `<div class="cyber-card empty-state">${escapeHtml(t(state.lang, 'emptyConnecting'))}</div>`;
    return;
  }

  const { meta, dims, buckets } = data;
  const weights = meta.weights;
  const sMeta = getScenarioMeta(state.lang);
  const mLabels = getMetricLabels(state.lang);
  const pLabels = getPivotDimLabels(state.lang);

  const telText = document.getElementById('telemetry-text');
  if (telText) {
    telText.textContent = t(state.lang, 'telSummary', {
      parsed: meta.parsedDbCount,
      total: meta.totalDbCount,
      calls: fmtExact(meta.totalCalls),
      ms: meta.elapsedMs.toFixed(2)
    });
  }

  // Daily map & today's total spend for budget alert
  const dailyMap = new Map<string, {
    metricVal: number; calls: number; uncached: number; cacheRead: number; cacheWrite: number; output: number; thinking: number; costUsd: number;
    modelTotals: Map<string, number>;
  }>();
  const allActiveDays = new Set<string>();
  let todayTotalCostUsd = 0;

  for (const b of buckets) {
    const day = dims.days[b[0]];
    const model = dims.models[b[1]];
    const pool = dims.pools[b[2]];
    const scenario = dims.scenarios[b[3]];
    allActiveDays.add(day);

    const bcAll = calcBucketCost(b, model);
    if (day === meta.today) todayTotalCostUsd += bcAll.totalUsd;

    if (state.selectedModel && model !== state.selectedModel) continue;
    if (state.selectedPool && pool !== state.selectedPool) continue;
    if (state.selectedScenario && scenario !== state.selectedScenario) continue;

    let entry = dailyMap.get(day);
    if (!entry) {
      entry = { metricVal: 0, calls: 0, uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0, thinking: 0, costUsd: 0, modelTotals: new Map() };
      dailyMap.set(day, entry);
    }
    const mv = calcBucketMetric(b, state.metric, weights);
    entry.metricVal += mv;
    entry.calls += b[5];
    entry.uncached += b[6];
    entry.cacheRead += b[7];
    entry.cacheWrite += b[8];
    entry.output += b[9];
    entry.thinking += b[10];
    entry.costUsd += bcAll.totalUsd;
    entry.modelTotals.set(model, (entry.modelTotals.get(model) || 0) + mv);
  }

  // Daily Budget Alert Banner
  const budgetBar = document.getElementById('budget-alert-bar');
  const budgetUsd = getUiPrefs().dailyBudgetUsd;
  if (budgetBar) {
    if (budgetUsd > 0) {
      const pct = (todayTotalCostUsd / budgetUsd) * 100;
      const cls = pct >= 100 ? 'danger' : pct >= 80 ? 'warn' : 'ok';
      if (cls === 'ok') {
        budgetBar.className = 'budget-alert-bar visible';
        budgetBar.innerHTML = `
          <div class="budget-pill-ok">
            <span>🛡️ ${escapeHtml(t(state.lang, 'budgetOkMsg', { today: fmtMoney(todayTotalCostUsd), limit: fmtMoney(budgetUsd), pct: pct.toFixed(1) }))}</span>
            <button class="alert-dismiss" id="budget-edit-jump" type="button">${escapeHtml(t(state.lang, 'budgetEditBtn'))}</button>
          </div>
        `;
      } else if (!state.budgetDismissed) {
        const msgKey = cls === 'danger' ? 'budgetOverMsg' : 'budgetWarnMsg';
        budgetBar.className = 'budget-alert-bar visible';
        budgetBar.innerHTML = `
          <div class="alert-banner ${cls}">
            <div class="alert-banner-msg">${escapeHtml(t(state.lang, msgKey, { today: fmtMoney(todayTotalCostUsd), limit: fmtMoney(budgetUsd), pct: pct.toFixed(1) }))}</div>
            <div style="display:flex;gap:6px;">
              <button class="alert-dismiss" id="budget-edit-jump" type="button">${escapeHtml(t(state.lang, 'budgetEditBtn'))}</button>
              <button class="alert-dismiss" id="budget-dismiss-btn" type="button">×</button>
            </div>
          </div>
        `;
      } else {
        budgetBar.className = 'budget-alert-bar';
        budgetBar.innerHTML = '';
      }
      document.getElementById('budget-dismiss-btn')?.addEventListener('click', () => { state.budgetDismissed = true; render(); });
      document.getElementById('budget-edit-jump')?.addEventListener('click', () => {
        state.pricingOpen = true;
        render();
        document.getElementById('cfg-budget')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    } else {
      budgetBar.className = 'budget-alert-bar';
      budgetBar.innerHTML = '';
    }
  }

  let kpiMetric = 0, kpiCalls = 0, kpiUncached = 0, kpiCacheRead = 0, kpiCacheWrite = 0, kpiOutput = 0, kpiThinking = 0, kpiDurationMs = 0;
  const costBreakdown = { inputUsd: 0, cacheReadUsd: 0, cacheWriteUsd: 0, outputUsd: 0, totalUsd: 0, savedUsd: 0 };

  const windowActiveDays = new Map<string, number>();
  const mainConvSet = new Set<string>();
  const subConvSet = new Set<string>();
  const projectSet = new Set<string>();

  const modelAgg = new Map<string, { name: string; pool: string; metricVal: number; calls: number; uncached: number; cacheRead: number; cacheWrite: number; output: number; costUsd: number; savedUsd: number }>();
  const poolAgg = new Map<string, { name: string; pool: string; metricVal: number; calls: number; uncached: number; cacheRead: number; cacheWrite: number; output: number; costUsd: number; savedUsd: number }>();
  const scenarioAgg = new Map<string, { key: string; metricVal: number; calls: number; uncached: number; cacheRead: number; cacheWrite: number; output: number; costUsd: number; savedUsd: number }>();
  const pivotMap = new Map<string, PivotRow>();

  for (const b of buckets) {
    const day = dims.days[b[0]];
    const model = dims.models[b[1]];
    const pool = dims.pools[b[2]];
    const scenario = dims.scenarios[b[3]];
    const conv = dims.conversations[b[4]];

    if (state.selectedDay) {
      if (day !== state.selectedDay) continue;
    } else if (!isDayInRange(day, meta.today, state.range)) {
      continue;
    }

    const mv = calcBucketMetric(b, state.metric, weights);
    const bc = calcBucketCost(b, model);

    if (!state.selectedScenario || scenario === state.selectedScenario) {
      let ma = modelAgg.get(model);
      if (!ma) {
        ma = { name: model, pool, metricVal: 0, calls: 0, uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0, costUsd: 0, savedUsd: 0 };
        modelAgg.set(model, ma);
      }
      ma.metricVal += mv; ma.calls += b[5]; ma.uncached += b[6]; ma.cacheRead += b[7]; ma.cacheWrite += b[8]; ma.output += b[9];
      ma.costUsd += bc.totalUsd; ma.savedUsd += bc.savedUsd;

      let pa = poolAgg.get(pool);
      if (!pa) {
        pa = { name: pool, pool, metricVal: 0, calls: 0, uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0, costUsd: 0, savedUsd: 0 };
        poolAgg.set(pool, pa);
      }
      pa.metricVal += mv; pa.calls += b[5]; pa.uncached += b[6]; pa.cacheRead += b[7]; pa.cacheWrite += b[8]; pa.output += b[9];
      pa.costUsd += bc.totalUsd; pa.savedUsd += bc.savedUsd;
    }

    if ((!state.selectedModel || model === state.selectedModel) && (!state.selectedPool || pool === state.selectedPool)) {
      let sa = scenarioAgg.get(scenario);
      if (!sa) {
        sa = { key: scenario, metricVal: 0, calls: 0, uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0, costUsd: 0, savedUsd: 0 };
        scenarioAgg.set(scenario, sa);
      }
      sa.metricVal += mv; sa.calls += b[5]; sa.uncached += b[6]; sa.cacheRead += b[7]; sa.cacheWrite += b[8]; sa.output += b[9];
      sa.costUsd += bc.totalUsd; sa.savedUsd += bc.savedUsd;
    }

    if (state.selectedModel && model !== state.selectedModel) continue;
    if (state.selectedPool && pool !== state.selectedPool) continue;
    if (state.selectedScenario && scenario !== state.selectedScenario) continue;

    kpiMetric += mv;
    kpiCalls += b[5];
    kpiUncached += b[6];
    kpiCacheRead += b[7];
    kpiCacheWrite += b[8];
    kpiOutput += b[9];
    kpiThinking += b[10];
    kpiDurationMs += b[11];

    costBreakdown.inputUsd += bc.inputUsd;
    costBreakdown.cacheReadUsd += bc.cacheReadUsd;
    costBreakdown.cacheWriteUsd += bc.cacheWriteUsd;
    costBreakdown.outputUsd += bc.outputUsd;
    costBreakdown.totalUsd += bc.totalUsd;
    costBreakdown.savedUsd += bc.savedUsd;

    windowActiveDays.set(day, (windowActiveDays.get(day) || 0) + mv);
    if (conv.isSubagent) subConvSet.add(conv.id);
    else mainConvSet.add(conv.id);
    if (conv.hasProject) projectSet.add(conv.project);

    let pKey = '', pLabel = '', pSub = '', fType: PivotRow['filterType'], fVal: string | undefined;
    const sLabel = sMeta[scenario]?.label || scenario;
    switch (state.pivotDim) {
      case 'day': pKey = day; pLabel = day; fType = 'day'; fVal = day; break;
      case 'model': pKey = model; pLabel = model; pSub = pool; fType = 'model'; fVal = model; break;
      case 'pool': pKey = pool; pLabel = pool; fType = 'pool'; fVal = pool; break;
      case 'scenario': pKey = scenario; pLabel = sLabel; fType = 'scenario'; fVal = scenario; break;
      case 'project': pKey = conv.project; pLabel = conv.project; break;
      case 'conversation': pKey = conv.id; pLabel = conv.title; pSub = conv.project + (conv.isSubagent ? (state.lang === 'en' ? ' · Subagent' : ' · 子Agent') : ''); break;
      case 'day_model': pKey = `${day}||${model}`; pLabel = `${day} · ${model}`; pSub = pool; break;
      case 'model_scenario': pKey = `${model}||${scenario}`; pLabel = `${model} · ${sLabel}`; pSub = pool; break;
    }
    let pr = pivotMap.get(pKey);
    if (!pr) {
      pr = {
        key: pKey, label: pLabel, subLabel: pSub, filterType: fType, filterVal: fVal,
        calls: 0, uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0, thinking: 0,
        metricVal: 0, totalTokens: 0, cacheRate: 0, costUsd: 0, savedUsd: 0
      };
      pivotMap.set(pKey, pr);
    }
    pr.calls += b[5];
    pr.uncached += b[6];
    pr.cacheRead += b[7];
    pr.cacheWrite += b[8];
    pr.output += b[9];
    pr.thinking += b[10];
    pr.metricVal += mv;
    pr.totalTokens += b[6] + b[7] + b[8] + b[9];
    pr.costUsd += bc.totalUsd;
    pr.savedUsd += bc.savedUsd;
  }

  const searchQ = state.pivotSearch.trim().toLowerCase();
  const pivotRowsAll: PivotRow[] = [];
  for (const r of pivotMap.values()) {
    const inp = r.uncached + r.cacheRead + r.cacheWrite;
    r.cacheRate = inp > 0 ? (r.cacheRead / inp) * 100 : 0;
    if (searchQ && !r.label.toLowerCase().includes(searchQ) && !(r.subLabel || '').toLowerCase().includes(searchQ)) {
      continue;
    }
    pivotRowsAll.push(r);
  }
  pivotRowsAll.sort((a, b) => {
    const dir = state.pivotSortDir === 'asc' ? 1 : -1;
    if (state.pivotSortKey === 'label') return a.label.localeCompare(b.label, state.lang === 'en' ? 'en' : 'zh-CN') * dir;
    return ((a[state.pivotSortKey] as number) - (b[state.pivotSortKey] as number)) * dir;
  });

  const totalInput = kpiUncached + kpiCacheRead + kpiCacheWrite;
  const kpiTotalRaw = totalInput + kpiOutput;
  const cacheRate = totalInput > 0 ? (kpiCacheRead / totalInput) * 100 : 0;
  const customSpan = (state.customStart && state.customEnd)
    ? Math.max(1, Math.floor((parseDateLocal(state.customEnd).getTime() - parseDateLocal(state.customStart).getTime()) / 86400000) + 1)
    : Math.max(windowActiveDays.size, 1);
  const rangeSpan = state.selectedDay ? 1 : (state.range === 'custom' ? customSpan : (getRangeDays(state.range) || Math.max(windowActiveDays.size, 1)));
  const activeDayCount = windowActiveDays.size;

  let peakDay = '--', peakVal = 0;
  for (const [d, v] of windowActiveDays.entries()) {
    if (v > peakVal) { peakVal = v; peakDay = d.slice(5); }
  }
  const streakDays = computeStreak(allActiveDays, meta.today);
  const activeAvg = activeDayCount > 0 ? kpiMetric / activeDayCount : 0;
  const avgLatencySec = kpiCalls > 0 ? (kpiDurationMs / kpiCalls / 1000).toFixed(1) : '0.0';

  const totalForBar = Math.max(kpiUncached + kpiCacheRead + kpiCacheWrite + kpiOutput, 1);
  const pctUncached = (kpiUncached / totalForBar) * 100;
  const pctCache = (kpiCacheRead / totalForBar) * 100;
  const pctOutput = ((kpiOutput + kpiCacheWrite) / totalForBar) * 100;

  // Filter chips
  const filterBar = document.getElementById('filter-bar');
  const chips: string[] = [];
  if (state.selectedDay) chips.push(`<span class="filter-chip" data-clear="day">${escapeHtml(t(state.lang, 'filterDay', { v: state.selectedDay }))}</span>`);
  if (state.selectedModel) chips.push(`<span class="filter-chip" data-clear="model">${escapeHtml(t(state.lang, 'filterModel', { v: state.selectedModel }))}</span>`);
  if (state.selectedPool) chips.push(`<span class="filter-chip" data-clear="pool">${escapeHtml(t(state.lang, 'filterPool', { v: state.selectedPool }))}</span>`);
  if (state.selectedScenario) chips.push(`<span class="filter-chip" data-clear="scenario">${escapeHtml(t(state.lang, 'filterScenario', { v: sMeta[state.selectedScenario]?.label || state.selectedScenario }))}</span>`);
  if (filterBar) {
    if (chips.length > 0) {
      filterBar.classList.add('visible');
      filterBar.innerHTML = `<span class="filter-label">${escapeHtml(t(state.lang, 'filterLabel'))}</span>${chips.join('')}<button class="filter-clear" id="clear-all-filters">${escapeHtml(t(state.lang, 'clearAll'))}</button>`;
    } else {
      filterBar.classList.remove('visible');
      filterBar.innerHTML = '';
    }
  }

  // 26-week heatmap / 14d trend
  const todayDate = parseDateLocal(meta.today);
  const dow = (todayDate.getDay() + 6) % 7;
  const endSunday = new Date(todayDate);
  endSunday.setDate(todayDate.getDate() + (6 - dow));
  const startMonday = new Date(endSunday);
  startMonday.setDate(endSunday.getDate() - 26 * 7 + 1);

  const weeks: Array<Array<{ dayStr: string; inRange: boolean; future: boolean; val: number }>> = [];
  const monthLabels: string[] = [];
  let maxHeatVal = 0;

  for (let w = 0; w < 26; w++) {
    const col: Array<{ dayStr: string; inRange: boolean; future: boolean; val: number }> = [];
    let monthLabel = '';
    for (let d = 0; d < 7; d++) {
      const cellDate = new Date(startMonday);
      cellDate.setDate(startMonday.getDate() + w * 7 + d);
      const dayStr = formatDateLocal(cellDate);
      if (d === 0 && (w === 0 || cellDate.getDate() <= 7)) monthLabel = getMonthLabel(state.lang, cellDate.getMonth() + 1);
      const future = cellDate.getTime() > todayDate.getTime();
      const inRange = isDayInRange(dayStr, meta.today, state.range);
      const val = dailyMap.get(dayStr)?.metricVal || 0;
      if (val > maxHeatVal) maxHeatVal = val;
      col.push({ dayStr, inRange, future, val });
    }
    monthLabels.push(monthLabel);
    weeks.push(col);
  }

  function heatLevel(v: number): number {
    if (v <= 0 || maxHeatVal <= 0) return 0;
    const ratio = v / maxHeatVal;
    return ratio >= 0.75 ? 4 : ratio >= 0.45 ? 3 : ratio >= 0.18 ? 2 : 1;
  }

  const weekdayNames = getWeekdayLabels(state.lang);
  let chartHtml = '';
  if (state.chartView === 'heatmap') {
    const monthHtml = `<div></div>` + monthLabels.map(m => `<div>${escapeHtml(m)}</div>`).join('');
    const colsHtml = weeks.map(col => `<div class="week-col">${col.map(c => {
      const lv = heatLevel(c.val);
      const cls = ['day-cell', lv > 0 ? `lv-${lv}` : '', c.future ? 'future' : '', !c.inRange && !c.future ? 'out-range' : '', state.selectedDay === c.dayStr ? 'selected' : ''].filter(Boolean).join(' ');
      return `<div class="${cls}" data-day="${c.dayStr}"></div>`;
    }).join('')}</div>`).join('');
    chartHtml = `<div class="heatmap-wrap"><div class="heatmap-inner"><div class="heatmap-months">${monthHtml}</div><div class="heatmap-body"><div class="weekday-col"><div>${weekdayNames[0]}</div><div></div><div>${weekdayNames[2]}</div><div></div><div>${weekdayNames[4]}</div><div></div><div>${weekdayNames[6]}</div></div>${colsHtml}</div></div></div>`;
  } else {
    const trendDays: Array<{ dayStr: string; label: string; val: number }> = [];
    let maxTrend = 0;
    for (let i = 13; i >= 0; i--) {
      const dt = new Date(todayDate); dt.setDate(todayDate.getDate() - i);
      const dayStr = formatDateLocal(dt);
      const val = dailyMap.get(dayStr)?.metricVal || 0;
      if (val > maxTrend) maxTrend = val;
      trendDays.push({ dayStr, label: dayStr.slice(5), val });
    }
    const svgW = 840, svgH = 165, padL = 12, padR = 12, padT = 20, padB = 26, chartH = svgH - padT - padB;
    const stepW = (svgW - padL - padR) / 14, barW = Math.max(16, stepW * 0.56);
    const bars = trendDays.map((d, idx) => {
      const x = padL + idx * stepW + (stepW - barW) / 2;
      const h = maxTrend > 0 ? Math.max(d.val > 0 ? 6 : 2, (d.val / maxTrend) * chartH) : 2;
      const y = padT + chartH - h;
      const selected = state.selectedDay === d.dayStr;
      const fill = selected ? 'url(#barMag)' : (d.val > 0 ? 'url(#barCyan)' : 'rgba(148,163,184,0.16)');
      return `<g class="trend-bar" data-day="${d.dayStr}"><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="${fill}" />${d.val > 0 ? `<text x="${(x + barW / 2).toFixed(1)}" y="${(y - 6).toFixed(1)}" text-anchor="middle" fill="var(--text-secondary)" font-size="10" font-family="var(--font-mono)">${fmtNum(d.val)}</text>` : ''}<text x="${(x + barW / 2).toFixed(1)}" y="${(svgH - 6).toFixed(1)}" text-anchor="middle" fill="${selected ? 'var(--amber)' : 'var(--text-muted)'}" font-size="10" font-family="var(--font-mono)">${d.label}</text></g>`;
    }).join('');
    chartHtml = `<div class="trend-wrap"><svg class="trend-svg" viewBox="0 0 ${svgW} ${svgH}" preserveAspectRatio="none"><defs><linearGradient id="barCyan" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#00f0ff"/><stop offset="100%" stop-color="#b16dff" stop-opacity="0.5"/></linearGradient><linearGradient id="barMag" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffd23f"/><stop offset="100%" stop-color="#ff2e93" stop-opacity="0.85"/></linearGradient></defs><line x1="${padL}" y1="${padT + chartH}" x2="${svgW - padR}" y2="${padT + chartH}" stroke="var(--border-subtle)" stroke-dasharray="3 3"/>${bars}</svg></div>`;
  }

  // Hourly 7x24 matrix & 24h bars
  interface HourCellAgg {
    metricVal: number;
    calls: number;
    uncached: number;
    cacheRead: number;
    cacheWrite: number;
    output: number;
  }
  const hourGrid: HourCellAgg[][] = Array.from({ length: 7 }, () =>
    Array.from({ length: 24 }, () => ({ metricVal: 0, calls: 0, uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0 }))
  );
  const hourTotals: HourCellAgg[] = Array.from({ length: 24 }, () => ({
    metricVal: 0, calls: 0, uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0
  }));

  for (const hb of (data.hourlyBuckets || [])) {
    const day = dims.days[hb[0]];
    const hour = hb[1];
    const model = dims.models[hb[2]];
    const pool = dims.pools[hb[3]];
    const scenario = dims.scenarios[hb[4]];
    if (hour < 0 || hour > 23) continue;

    if (state.selectedDay) {
      if (day !== state.selectedDay) continue;
    } else if (!isDayInRange(day, meta.today, state.range)) {
      continue;
    }
    if (state.selectedModel && model !== state.selectedModel) continue;
    if (state.selectedPool && pool !== state.selectedPool) continue;
    if (state.selectedScenario && scenario !== state.selectedScenario) continue;

    const mv = calcBucketMetric(hb, state.metric, weights);
    const wIdx = (parseDateLocal(day).getDay() + 6) % 7;
    const cell = hourGrid[wIdx][hour];
    cell.metricVal += mv;
    cell.calls += hb[5];
    cell.uncached += hb[6];
    cell.cacheRead += hb[7];
    cell.cacheWrite += hb[8];
    cell.output += hb[9];

    const ht = hourTotals[hour];
    ht.metricVal += mv;
    ht.calls += hb[5];
    ht.uncached += hb[6];
    ht.cacheRead += hb[7];
    ht.cacheWrite += hb[8];
    ht.output += hb[9];
  }

  let maxHourGridVal = 0;
  let maxHourTotalVal = 0;
  let peakHour = 0;
  let totalHourMetric = 0;
  let daytimeMetric = 0;
  let nightMetric = 0;
  for (let w = 0; w < 7; w++) {
    for (let h = 0; h < 24; h++) {
      if (hourGrid[w][h].metricVal > maxHourGridVal) maxHourGridVal = hourGrid[w][h].metricVal;
    }
  }
  for (let h = 0; h < 24; h++) {
    const v = hourTotals[h].metricVal;
    totalHourMetric += v;
    if (v > maxHourTotalVal) { maxHourTotalVal = v; peakHour = h; }
    if (h >= 9 && h <= 18) daytimeMetric += v;
    if (h >= 22 || h <= 6) nightMetric += v;
  }

  function hourHeatLevel(v: number): number {
    if (v <= 0 || maxHourGridVal <= 0) return 0;
    const ratio = v / maxHourGridVal;
    return ratio >= 0.75 ? 4 : ratio >= 0.45 ? 3 : ratio >= 0.18 ? 2 : 1;
  }

  let hourlyChartHtml = '';
  if (state.hourlyView === 'matrix') {
    const axisHtml = `<div></div>` + Array.from({ length: 24 }, (_, h) => `<div>${String(h).padStart(2, '0')}</div>`).join('');
    const rowsHtml = weekdayNames.map((wName, wIdx) => {
      const cells = Array.from({ length: 24 }, (_, h) => {
        const lv = hourHeatLevel(hourGrid[wIdx][h].metricVal);
        return `<div class="hour-cell ${lv > 0 ? `lv-${lv}` : ''}" data-hour-cell="${wIdx}-${h}"></div>`;
      }).join('');
      return `<div class="hourly-row"><div class="hourly-wlabel">${wName}</div>${cells}</div>`;
    }).join('');
    hourlyChartHtml = `
      <div class="hourly-matrix-wrap">
        <div class="hourly-matrix-inner">
          <div class="hourly-axis">${axisHtml}</div>
          ${rowsHtml}
        </div>
      </div>
    `;
  } else {
    const svgW = 840, svgH = 165, padL = 10, padR = 10, padT = 20, padB = 26, chartH = svgH - padT - padB;
    const stepW = (svgW - padL - padR) / 24, barW = Math.max(12, stepW * 0.62);
    const bars = hourTotals.map((ht, h) => {
      const x = padL + h * stepW + (stepW - barW) / 2;
      const bh = maxHourTotalVal > 0 ? Math.max(ht.metricVal > 0 ? 5 : 2, (ht.metricVal / maxHourTotalVal) * chartH) : 2;
      const y = padT + chartH - bh;
      const isPeak = ht.metricVal > 0 && h === peakHour;
      const fill = isPeak ? 'url(#hbarMag)' : (ht.metricVal > 0 ? 'url(#hbarCyan)' : 'rgba(148,163,184,0.16)');
      return `<g class="trend-bar" data-hour-bar="${h}"><rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="3.5" fill="${fill}" />${isPeak ? `<text x="${(x + barW / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle" fill="var(--amber)" font-size="10" font-family="var(--font-mono)">${fmtNum(ht.metricVal)}</text>` : ''}<text x="${(x + barW / 2).toFixed(1)}" y="${(svgH - 6).toFixed(1)}" text-anchor="middle" fill="${isPeak ? 'var(--amber)' : 'var(--text-muted)'}" font-size="9.5" font-family="var(--font-mono)">${String(h).padStart(2, '0')}</text></g>`;
    }).join('');
    hourlyChartHtml = `<div class="hourly-bar-wrap"><svg class="trend-svg" viewBox="0 0 ${svgW} ${svgH}" preserveAspectRatio="none"><defs><linearGradient id="hbarCyan" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#00f0ff"/><stop offset="100%" stop-color="#b16dff" stop-opacity="0.48"/></linearGradient><linearGradient id="hbarMag" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffd23f"/><stop offset="100%" stop-color="#ff2e93" stop-opacity="0.88"/></linearGradient></defs><line x1="${padL}" y1="${padT + chartH}" x2="${svgW - padR}" y2="${padT + chartH}" stroke="var(--border-subtle)" stroke-dasharray="3 3"/>${bars}</svg></div>`;
  }
  const daytimePct = totalHourMetric > 0 ? ((daytimeMetric / totalHourMetric) * 100).toFixed(1) : '0.0';
  const nightPct = totalHourMetric > 0 ? ((nightMetric / totalHourMetric) * 100).toFixed(1) : '0.0';

  // Save snapshot for export & poster
  const comparisons = computePeriodComparison(data);
  lastComputedSnapshot = {
    kpiMetric, kpiTotalRaw, kpiCalls, kpiUncached, kpiCacheRead, kpiCacheWrite, kpiOutput, kpiThinking, cacheRate,
    activeDayCount,
    streakDays,
    peakHour,
    hourTotalsMetric: hourTotals.map(h => h.metricVal),
    costBreakdown,
    comparisons,
    models: Array.from(modelAgg.values()).sort((a, b) => b.metricVal - a.metricVal).map(m => {
      const mIn = m.uncached + m.cacheRead + m.cacheWrite;
      return { name: m.name, pool: m.pool, calls: m.calls, metricVal: m.metricVal, costUsd: m.costUsd, savedUsd: m.savedUsd, cacheRate: mIn > 0 ? (m.cacheRead / mIn) * 100 : 0 };
    }),
    scenarios: Array.from(scenarioAgg.values()).sort((a, b) => b.metricVal - a.metricVal).map(s => ({
      key: s.key,
      label: sMeta[s.key]?.label || s.key,
      color: sMeta[s.key]?.color || '#00f0ff',
      calls: s.calls,
      metricVal: s.metricVal,
      costUsd: s.costUsd
    })),
    pivotRows: pivotRowsAll
  };

  // Models & Scenarios
  const modelSource = state.modelView === 'model' ? Array.from(modelAgg.values()) : Array.from(poolAgg.values());
  modelSource.sort((a, b) => b.metricVal - a.metricVal);
  const modelSum = modelSource.reduce((s, x) => s + x.metricVal, 0) || 1;
  const cacheWord = state.lang === 'en' ? 'Hit ' : '缓';
  const callWord = t(state.lang, 'callsUnit');
  const modelRowsHtml = modelSource.length === 0 ? `<div class="empty-state">${escapeHtml(t(state.lang, 'noModelData'))}</div>` : modelSource.map(item => {
    const share = (item.metricVal / modelSum) * 100;
    const mIn = item.uncached + item.cacheRead + item.cacheWrite;
    const mCache = mIn > 0 ? (item.cacheRead / mIn) * 100 : 0;
    const isSelected = state.modelView === 'model' ? state.selectedModel === item.name : state.selectedPool === item.name;
    const poolCls = item.pool === 'Gemini' ? 'pool-gemini' : item.pool === 'Claude & GPT' ? 'pool-claude' : 'pool-other';
    const barGrad = item.pool === 'Gemini' ? 'linear-gradient(90deg, #00f0ff, #38bdf8)' : item.pool === 'Claude & GPT' ? 'linear-gradient(90deg, #ff2e93, #b16dff)' : 'linear-gradient(90deg, #ffd23f, #fb923c)';
    return `
      <div class="rank-row ${isSelected ? 'active' : ''}" data-model-type="${state.modelView}" data-model-val="${escapeHtml(item.name)}">
        <div class="rank-top">
          <div class="rank-name-wrap">
            <span class="rank-name">${escapeHtml(item.name)}</span>
            ${state.modelView === 'model' ? `<span class="pool-badge ${poolCls}">${escapeHtml(item.pool)}</span>` : ''}
          </div>
          <div class="rank-stats">
            <span>${fmtExact(item.calls)}${callWord}</span>
            <span>· ${cacheWord}${mCache.toFixed(0)}%</span>
            <span style="color:var(--emerald);">${fmtMoney(item.costUsd)}</span>
            <strong>${fmtNum(item.metricVal)}</strong>
            <span>${share.toFixed(1)}%</span>
          </div>
        </div>
        <div class="rank-bar-track"><div class="rank-bar-fill" style="width:${Math.max(share, 1.5).toFixed(1)}%;background:${barGrad};"></div></div>
      </div>
    `;
  }).join('');

  const scenarioList = Array.from(scenarioAgg.values()).sort((a, b) => b.metricVal - a.metricVal);
  const scenarioSum = scenarioList.reduce((s, x) => s + x.metricVal, 0) || 1;
  const scenarioRowsHtml = scenarioList.length === 0 ? `<div class="empty-state">${escapeHtml(t(state.lang, 'noScenarioData'))}</div>` : scenarioList.map(item => {
    const metaInfo = sMeta[item.key] || { label: item.key, desc: '', color: '#00f0ff', grad: 'linear-gradient(90deg, #00f0ff, #38bdf8)' };
    const share = (item.metricVal / scenarioSum) * 100;
    const isSelected = state.selectedScenario === item.key;
    return `
      <div class="rank-row ${isSelected ? 'active' : ''}" data-scenario="${escapeHtml(item.key)}">
        <div class="rank-top">
          <div class="rank-name-wrap">
            <span class="rank-dot" style="background:${metaInfo.color};box-shadow:0 0 8px ${metaInfo.color};"></span>
            <span class="rank-name">${escapeHtml(metaInfo.label)}</span>
          </div>
          <div class="rank-stats">
            <span>${fmtExact(item.calls)}${callWord}</span>
            <span style="color:var(--emerald);">${fmtMoney(item.costUsd)}</span>
            <strong>${fmtNum(item.metricVal)}</strong>
            <span>${share.toFixed(1)}%</span>
          </div>
        </div>
        <div class="rank-bar-track"><div class="rank-bar-fill" style="width:${Math.max(share, 1.5).toFixed(1)}%;background:${metaInfo.grad};"></div></div>
        <div class="rank-hint">${escapeHtml(metaInfo.desc)}</div>
      </div>
    `;
  }).join('');

  // Subscription leverage & pricing drawer
  const subUsd = Math.max(0, state.pricing.monthlySubUsd);
  const leveragePct = subUsd > 0 ? (costBreakdown.totalUsd / subUsd) * 100 : 0;
  const leverageX = subUsd > 0 ? (costBreakdown.totalUsd / subUsd) : 0;

  const knownModels = Array.from(new Set([...dims.models, ...Object.keys(state.pricing.rates).filter(k => k !== '__default__')])).slice(0, 12);
  const pricingDrawerHtml = state.pricingOpen ? `
    <div class="pricing-drawer">
      <div class="pricing-global-row">
        <label class="cyber-field">${escapeHtml(t(state.lang, 'cfgFx'))}
          <input class="cyber-input" id="cfg-fx" type="number" step="0.05" min="0.1" value="${state.pricing.usdToCny}" />
        </label>
        <label class="cyber-field">${escapeHtml(t(state.lang, 'cfgSub'))}
          <input class="cyber-input" id="cfg-sub" type="number" step="1" min="0" value="${state.pricing.monthlySubUsd}" />
        </label>
        <label class="cyber-field">${escapeHtml(t(state.lang, 'cfgBudget'))}
          <input class="cyber-input" id="cfg-budget" type="number" step="0.5" min="0" value="${budgetUsd}" />
        </label>
        <div style="margin-left:auto;display:flex;gap:8px;">
          <button class="action-btn emerald" id="cfg-save-btn" type="button">${escapeHtml(t(state.lang, 'cfgSave'))}</button>
          <button class="action-btn" id="cfg-close-btn" type="button">${escapeHtml(t(state.lang, 'cfgHide'))}</button>
        </div>
      </div>
      <div style="overflow-x:auto;">
        <table class="rate-table">
          <thead>
            <tr>
              <th>${escapeHtml(t(state.lang, 'cfgThModel'))}</th>
              <th>${escapeHtml(t(state.lang, 'cfgThIn'))}</th>
              <th>${escapeHtml(t(state.lang, 'cfgThCr'))}</th>
              <th>${escapeHtml(t(state.lang, 'cfgThCw'))}</th>
              <th>${escapeHtml(t(state.lang, 'cfgThOut'))}</th>
            </tr>
          </thead>
          <tbody>
            ${knownModels.map(m => {
              const r = resolveRate(m);
              return `
                <tr data-rate-model="${escapeHtml(m)}">
                  <td style="font-weight:600;">${escapeHtml(m)}</td>
                  <td><input class="cyber-input" data-rate-field="input" type="number" step="0.05" min="0" value="${r.input}" /></td>
                  <td><input class="cyber-input" data-rate-field="cacheRead" type="number" step="0.01" min="0" value="${r.cacheRead}" /></td>
                  <td><input class="cyber-input" data-rate-field="cacheWrite" type="number" step="0.05" min="0" value="${r.cacheWrite}" /></td>
                  <td><input class="cyber-input" data-rate-field="output" type="number" step="0.1" min="0" value="${r.output}" /></td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  ` : '';

  // Pivot Table HTML
  const visiblePivot = state.pivotLimit > 0 ? pivotRowsAll.slice(0, state.pivotLimit) : pivotRowsAll;
  const pivotTotalMetric = pivotRowsAll.reduce((s, r) => s + r.metricVal, 0) || 1;
  const pivotSum = pivotRowsAll.reduce((acc, r) => {
    acc.calls += r.calls; acc.uncached += r.uncached; acc.cacheRead += r.cacheRead; acc.cacheWrite += r.cacheWrite;
    acc.output += r.output; acc.thinking += r.thinking; acc.metricVal += r.metricVal;
    acc.costUsd += r.costUsd; acc.savedUsd += r.savedUsd;
    return acc;
  }, { calls: 0, uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0, thinking: 0, metricVal: 0, costUsd: 0, savedUsd: 0 });
  const pivotSumIn = pivotSum.uncached + pivotSum.cacheRead + pivotSum.cacheWrite;
  const pivotSumCache = pivotSumIn > 0 ? (pivotSum.cacheRead / pivotSumIn) * 100 : 0;

  function thCol(key: PivotSortKey, label: string): string {
    const isSorted = state.pivotSortKey === key;
    const arrow = isSorted ? (state.pivotSortDir === 'asc' ? '▲' : '▼') : '⇅';
    return `<th class="${isSorted ? 'sorted' : ''}" data-psort="${key}">${label}<span class="sort-arrow">${arrow}</span></th>`;
  }

  const pivotBodyHtml = visiblePivot.length === 0
    ? `<tr><td colspan="10" class="empty-state">${escapeHtml(t(state.lang, 'pivotEmpty'))}</td></tr>`
    : visiblePivot.map(r => {
      const share = (r.metricVal / pivotTotalMetric) * 100;
      const clickAttr = state.pivotDim === 'conversation'
        ? `class="clickable" data-inspect-session="${escapeHtml(r.key)}" title="${escapeHtml(t(state.lang, 'pivotClickConv'))}"`
        : (r.filterType ? `class="clickable" data-pfilter-type="${r.filterType}" data-pfilter-val="${escapeHtml(r.filterVal || '')}"` : '');
      return `
        <tr ${clickAttr}>
          <td>
            <div class="pivot-dim-cell">
              <span style="font-weight:600;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(r.label)}</span>
              ${r.subLabel ? `<span class="pivot-dim-sub">${escapeHtml(r.subLabel)}</span>` : ''}
            </div>
          </td>
          <td>${fmtExact(r.calls)}</td>
          <td>${fmtNum(r.uncached)}</td>
          <td>${fmtNum(r.cacheRead)}</td>
          <td>${fmtNum(r.output)} <span style="color:var(--text-muted);font-size:10.5px;">(${fmtNum(r.thinking)})</span></td>
          <td style="color:var(--emerald);">${r.cacheRate.toFixed(1)}%</td>
          <td style="color:var(--cyan);font-weight:700;">${fmtNum(r.metricVal)}</td>
          <td style="color:var(--amber);font-weight:700;">${fmtMoney(r.costUsd)}</td>
          <td style="color:var(--emerald);">${fmtMoney(r.savedUsd)}</td>
          <td>
            <span class="mini-share-bar">
              <span class="mini-share-track"><span class="mini-share-fill" style="width:${Math.max(share, 2).toFixed(1)}%;"></span></span>
              <span>${share.toFixed(1)}%</span>
            </span>
          </td>
        </tr>
      `;
    }).join('');

  const mInfo = mLabels[state.metric];
  const bootCls = !state.booted ? 'animate-in' : '';

  const compareSectionHtml = `
    <div class="cyber-card ${bootCls}" style="animation-delay:0.24s">
      <div class="panel-head">
        <div>
          <div class="panel-title"><span class="panel-title-bar"></span>${escapeHtml(t(state.lang, 'compareTitle'))} <span class="est-badge exact">${escapeHtml(t(state.lang, 'compareExact'))}</span></div>
          <div class="panel-desc">${escapeHtml(t(state.lang, 'compareDesc'))}</div>
        </div>
        <span class="kpi-tag">PERIOD COMPARE</span>
      </div>
      <div class="compare-grid">
        ${buildComparePodHtml({
          title: t(state.lang, 'todayVsYesterday'),
          tag: 'TODAY vs YESTERDAY',
          curLabel: t(state.lang, 'todayLbl'),
          prevLabel: t(state.lang, 'yesterdayLbl'),
          cur: comparisons.today,
          prev: comparisons.yesterday
        })}
        ${buildComparePodHtml({
          title: t(state.lang, 'last7VsPrev7'),
          tag: '7D vs PREV 7D',
          tagCls: 'mag',
          curLabel: t(state.lang, 'last7Lbl'),
          prevLabel: t(state.lang, 'prev7Lbl'),
          cur: comparisons.last7d,
          prev: comparisons.prev7d
        })}
      </div>
    </div>
  `;

  const sessionDrilldownHtml = buildSessionDrilldownHtml(data, bootCls);
  const pkHour = String(peakHour).padStart(2, '0');

  root.innerHTML = `
    <div class="kpi-grid">
      <div class="cyber-card kpi-card theme-pink ${bootCls}" style="animation-delay:0.03s">
        <div class="kpi-ribbon"><span class="kpi-code">TOKEN_01</span><span>${escapeHtml(mInfo.cardTitle)} <span class="est-badge ${state.metric === 'weighted' ? '' : 'exact'}">${escapeHtml(state.metric === 'weighted' ? t(state.lang, 'badgeEst') : t(state.lang, 'badgeExact'))}</span></span></div>
        <div class="kpi-body">
          <div class="kpi-value-row">
            <div class="kpi-value pink" data-count-target="${kpiMetric}" data-count-mode="compact">${fmtNum(kpiMetric)}</div>
            ${buildEqBars('pink', [35, 78, 52, 95, 64, 88])}
          </div>
          <div class="kpi-sub">${escapeHtml(t(state.lang, 'kpiTokenSub', { in: fmtNum(kpiUncached), cr: fmtNum(kpiCacheRead), out: fmtNum(kpiOutput) }))}</div>
          <div class="kpi-meter">
            <div class="kpi-meter-seg" style="width:${pctUncached.toFixed(1)}%;background:var(--cyan);"></div>
            <div class="kpi-meter-seg" style="width:${pctCache.toFixed(1)}%;background:var(--emerald);"></div>
            <div class="kpi-meter-seg" style="width:${pctOutput.toFixed(1)}%;background:var(--magenta);"></div>
          </div>
        </div>
      </div>

      <div class="cyber-card kpi-card theme-cyan ${bootCls}" style="animation-delay:0.08s">
        <div class="kpi-ribbon"><span class="kpi-code">CACHE_02</span><span>${escapeHtml(t(state.lang, 'kpiCacheTitle'))} <span class="est-badge exact">${escapeHtml(t(state.lang, 'badgeExact'))}</span></span></div>
        <div class="kpi-body">
          <div class="kpi-value-row">
            <div class="kpi-value cyan" data-count-target="${cacheRate.toFixed(1)}" data-count-mode="percent">${cacheRate.toFixed(1)}%</div>
            ${buildEqBars('cyan', [68, 92, 48, 86, 100, 62])}
          </div>
          <div class="kpi-sub">${escapeHtml(t(state.lang, 'kpiCacheSub', { tot: fmtNum(totalInput), think: fmtNum(kpiThinking) }))}</div>
        </div>
      </div>

      <div class="cyber-card kpi-card theme-emerald ${bootCls}" style="animation-delay:0.13s">
        <div class="kpi-ribbon"><span class="kpi-code">COST_03</span><span>${escapeHtml(t(state.lang, 'kpiCostTitle'))} <span class="est-badge">${escapeHtml(t(state.lang, 'badgeRefEst'))}</span></span></div>
        <div class="kpi-body">
          <div class="kpi-value-row">
            <div class="kpi-value emerald" data-count-target="${costBreakdown.totalUsd.toFixed(4)}" data-count-mode="money">${fmtMoney(costBreakdown.totalUsd, true)}</div>
            ${buildEqBars('emerald', [44, 72, 96, 60, 88, 54])}
          </div>
          <div class="kpi-sub">${escapeHtml(t(state.lang, 'kpiCostSub', { saved: fmtMoney(costBreakdown.savedUsd), usd: costBreakdown.totalUsd.toFixed(2) }))}</div>
        </div>
      </div>

      <div class="cyber-card kpi-card theme-amber ${bootCls}" style="animation-delay:0.18s">
        <div class="kpi-ribbon"><span class="kpi-code">PEAK_04</span><span>${escapeHtml(t(state.lang, 'kpiPeakTitle'))}</span></div>
        <div class="kpi-body">
          <div class="kpi-value-row">
            <div class="kpi-value amber"><span data-count-target="${activeDayCount}" data-count-mode="int">${activeDayCount}</span><span class="kpi-unit">${escapeHtml(t(state.lang, 'kpiDaysUnit', { span: rangeSpan }))}</span></div>
            ${buildEqBars('amber', [42, 65, 90, 50, 84, 72])}
          </div>
          <div class="kpi-sub">${escapeHtml(t(state.lang, 'kpiPeakSub', { day: peakDay, val: fmtNum(peakVal), sec: avgLatencySec }))}</div>
        </div>
      </div>

      <div class="cyber-card kpi-card theme-violet ${bootCls}" style="animation-delay:0.23s">
        <div class="kpi-ribbon"><span class="kpi-code">SCOPE_05</span><span>${escapeHtml(t(state.lang, 'kpiScopeTitle'))}</span></div>
        <div class="kpi-body">
          <div class="kpi-value-row">
            <div class="kpi-value violet"><span data-count-target="${mainConvSet.size}" data-count-mode="int">${mainConvSet.size}</span><span class="kpi-unit">${escapeHtml(t(state.lang, 'kpiMainSessUnit'))}</span></div>
            ${buildEqBars('violet', [56, 82, 46, 74, 94, 58])}
          </div>
          <div class="kpi-sub">${escapeHtml(t(state.lang, 'kpiScopeSub', { proj: projectSet.size, sub: subConvSet.size }))}</div>
        </div>
      </div>
    </div>

    ${compareSectionHtml}

    ${sessionDrilldownHtml}

    <div class="cyber-card ${bootCls}" style="animation-delay:0.28s">
      <div class="panel-head">
        <div>
          <div class="panel-title"><span class="panel-title-bar"></span>${escapeHtml(t(state.lang, 'costTitle'))} <span class="est-badge">${escapeHtml(t(state.lang, 'costBadge'))}</span></div>
          <div class="panel-desc">${escapeHtml(t(state.lang, 'costDesc'))}</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="kpi-tag">1 USD = ${state.pricing.usdToCny} CNY</span>
          <button class="action-btn" id="pricing-drawer-toggle" type="button">⚙ ${escapeHtml(state.pricingOpen ? t(state.lang, 'cfgClose') : t(state.lang, 'cfgOpen'))}</button>
        </div>
      </div>
      <div class="cost-grid">
        <div class="cost-mini">
          <div class="cost-mini-label"><span>${escapeHtml(t(state.lang, 'costIn'))}</span><span style="color:var(--cyan);">INPUT</span></div>
          <div class="cost-mini-val">${fmtMoney(costBreakdown.inputUsd)}</div>
          <div class="cost-mini-sub">${fmtNum(kpiUncached)} Tokens</div>
        </div>
        <div class="cost-mini">
          <div class="cost-mini-label"><span>${escapeHtml(t(state.lang, 'costCr'))}</span><span style="color:var(--emerald);">CACHE READ</span></div>
          <div class="cost-mini-val">${fmtMoney(costBreakdown.cacheReadUsd)}</div>
          <div class="cost-mini-sub">${escapeHtml(t(state.lang, 'costCrSub', { tok: fmtNum(kpiCacheRead), saved: fmtMoney(costBreakdown.savedUsd) }))}</div>
        </div>
        <div class="cost-mini">
          <div class="cost-mini-label"><span>${escapeHtml(t(state.lang, 'costOut'))}</span><span style="color:var(--magenta);">OUTPUT</span></div>
          <div class="cost-mini-val">${fmtMoney(costBreakdown.outputUsd)}</div>
          <div class="cost-mini-sub">${escapeHtml(t(state.lang, 'costOutSub', { tok: fmtNum(kpiOutput), think: fmtNum(kpiThinking) }))}</div>
        </div>
        <div class="cost-mini">
          <div class="cost-mini-label"><span>${escapeHtml(t(state.lang, 'costNoCache'))}</span><span style="color:var(--amber);">NO-CACHE</span></div>
          <div class="cost-mini-val">${fmtMoney(costBreakdown.totalUsd + costBreakdown.savedUsd)}</div>
          <div class="cost-mini-sub">${escapeHtml(t(state.lang, 'costNoCacheSub', { pct: (costBreakdown.totalUsd + costBreakdown.savedUsd) > 0 ? ((costBreakdown.savedUsd / (costBreakdown.totalUsd + costBreakdown.savedUsd)) * 100).toFixed(1) : '0.0' }))}</div>
        </div>
      </div>
      <div class="sub-compare-bar">
        <div>
          <strong style="color:var(--emerald);">${escapeHtml(t(state.lang, 'subLeverage'))}</strong>
          ${t(state.lang, 'subCompareText', { total: fmtMoney(costBreakdown.totalUsd) })}
          ${subUsd > 0 ? t(state.lang, 'subCompareRatio', { sub: fmtMoney(subUsd), subUsd, pct: leveragePct.toFixed(1), x: leverageX.toFixed(2) }) : ''}
        </div>
        ${subUsd > 0 ? `
          <div class="sub-progress-wrap">
            <div class="sub-progress-track"><div class="sub-progress-fill" style="width:${Math.min(leveragePct, 100).toFixed(1)}%;"></div></div>
          </div>
        ` : ''}
      </div>
      ${pricingDrawerHtml}
    </div>

    <div class="cyber-card ${bootCls}" style="animation-delay:0.30s">
      <div class="panel-head">
        <div>
          <div class="panel-title"><span class="panel-title-bar"></span>${escapeHtml(t(state.lang, 'dailyTitle'))}</div>
          <div class="panel-desc">${escapeHtml(t(state.lang, 'dailyDesc'))}</div>
        </div>
        <div class="heatmap-controls">
          <div class="seg-group">
            <button class="seg-btn ${state.chartView === 'heatmap' ? 'active' : ''}" data-chart="heatmap">${escapeHtml(t(state.lang, 'viewHeatmap'))}</button>
            <button class="seg-btn ${state.chartView === 'trend' ? 'active' : ''}" data-chart="trend">${escapeHtml(t(state.lang, 'viewTrend'))}</button>
          </div>
          ${state.chartView === 'heatmap' ? `<div class="legend"><span>${escapeHtml(t(state.lang, 'less'))}</span><span class="legend-swatch" style="background:var(--heat-0);"></span><span class="legend-swatch" style="background:var(--heat-1);"></span><span class="legend-swatch" style="background:var(--heat-2);"></span><span class="legend-swatch" style="background:var(--heat-3);"></span><span class="legend-swatch" style="background:var(--heat-4);"></span><span>${escapeHtml(t(state.lang, 'more'))}</span></div>` : ''}
        </div>
      </div>
      ${chartHtml}
      <div class="heatmap-foot">
        <div>${t(state.lang, 'streakText', { days: streakDays, avg: fmtNum(activeAvg) })}</div>
        <div>${escapeHtml(t(state.lang, 'weeksShown'))}</div>
      </div>
    </div>

    <div class="cyber-card ${bootCls}" style="animation-delay:0.32s">
      <div class="panel-head">
        <div>
          <div class="panel-title"><span class="panel-title-bar"></span>${escapeHtml(t(state.lang, 'hourlyTitle'))}</div>
          <div class="panel-desc">${escapeHtml(t(state.lang, 'hourlyDesc'))}</div>
        </div>
        <div class="heatmap-controls">
          <div class="seg-group">
            <button class="seg-btn ${state.hourlyView === 'matrix' ? 'active' : ''}" data-hview="matrix">${escapeHtml(t(state.lang, 'viewMatrix'))}</button>
            <button class="seg-btn ${state.hourlyView === 'bars' ? 'active-mag' : ''}" data-hview="bars">${escapeHtml(t(state.lang, 'viewBars'))}</button>
          </div>
        </div>
      </div>
      ${hourlyChartHtml}
      <div class="heatmap-foot">
        <div>${t(state.lang, 'peakHourFoot', { h1: pkHour, h2: pkHour, val: fmtNum(maxHourTotalVal) })}</div>
        <div>${t(state.lang, 'dayNightFoot', { day: daytimePct, night: nightPct })}</div>
      </div>
    </div>

    <div class="split-grid">
      <div class="cyber-card ${bootCls}" style="animation-delay:0.34s">
        <div class="panel-head">
          <div>
            <div class="panel-title"><span class="panel-title-bar"></span>${escapeHtml(t(state.lang, 'modelTitle'))}</div>
            <div class="panel-desc">${escapeHtml(t(state.lang, 'modelDesc'))}</div>
          </div>
          <div class="seg-group">
            <button class="seg-btn ${state.modelView === 'model' ? 'active' : ''}" data-mview="model">${escapeHtml(t(state.lang, 'viewModel'))}</button>
            <button class="seg-btn ${state.modelView === 'pool' ? 'active-mag' : ''}" data-mview="pool">${escapeHtml(t(state.lang, 'viewPool'))}</button>
          </div>
        </div>
        <div class="rank-list">${modelRowsHtml}</div>
      </div>

      <div class="cyber-card ${bootCls}" style="animation-delay:0.38s">
        <div class="panel-head">
          <div>
            <div class="panel-title"><span class="panel-title-bar"></span>${escapeHtml(t(state.lang, 'scenarioTitle'))} <span class="est-badge">${escapeHtml(t(state.lang, 'scenarioBadge'))}</span></div>
            <div class="panel-desc">${escapeHtml(t(state.lang, 'scenarioDesc'))}</div>
          </div>
          <span class="kpi-tag">${escapeHtml(t(state.lang, 'scenarioTag'))}</span>
        </div>
        <div class="rank-list">${scenarioRowsHtml}</div>
      </div>
    </div>

    <div class="cyber-card ${bootCls}" style="animation-delay:0.42s">
      <div class="panel-head">
        <div>
          <div class="panel-title"><span class="panel-title-bar"></span>${escapeHtml(t(state.lang, 'pivotTitle'))}</div>
          <div class="panel-desc">${escapeHtml(t(state.lang, 'pivotDesc'))}</div>
        </div>
        <span class="kpi-tag">${escapeHtml(t(state.lang, 'pivotRowsTag', { n: pivotRowsAll.length }))}</span>
      </div>

      <div class="pivot-toolbar">
        <div class="seg-group">
          ${(Object.keys(pLabels) as PivotDimKey[]).map(k =>
            `<button class="seg-btn ${state.pivotDim === k ? 'active' : ''}" data-pdim="${k}" type="button">${escapeHtml(pLabels[k])}</button>`
          ).join('')}
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <input class="cyber-input search" id="pivot-search" type="text" placeholder="${escapeHtml(t(state.lang, 'pivotSearchPh'))}" value="${escapeHtml(state.pivotSearch)}" />
          <div class="seg-group">
            <button class="seg-btn ${state.pivotLimit === 15 ? 'active-emerald' : ''}" data-plimit="15" type="button">Top 15</button>
            <button class="seg-btn ${state.pivotLimit === 30 ? 'active-emerald' : ''}" data-plimit="30" type="button">Top 30</button>
            <button class="seg-btn ${state.pivotLimit === 0 ? 'active-emerald' : ''}" data-plimit="0" type="button">${escapeHtml(t(state.lang, 'allBtn'))}</button>
          </div>
        </div>
      </div>

      <div class="pivot-table-wrap">
        <table class="pivot-table">
          <thead>
            <tr>
              ${thCol('label', pLabels[state.pivotDim])}
              ${thCol('calls', t(state.lang, 'callsCount'))}
              ${thCol('uncached', t(state.lang, 'colIn'))}
              ${thCol('cacheRead', t(state.lang, 'colCache'))}
              ${thCol('output', t(state.lang, 'colOutThink'))}
              ${thCol('cacheRate', t(state.lang, 'colHit'))}
              ${thCol('metricVal', mLabels[state.metric].short)}
              ${thCol('costUsd', `API(${state.pricing.currency})`)}
              ${thCol('savedUsd', state.lang === 'en' ? 'Saved' : '缓存节省')}
              <th>${escapeHtml(t(state.lang, 'pivotShareCol'))}</th>
            </tr>
          </thead>
          <tbody>${pivotBodyHtml}</tbody>
          ${pivotRowsAll.length > 0 ? `
            <tfoot>
              <tr>
                <td>${escapeHtml(t(state.lang, 'pivotSum', { n: pivotRowsAll.length }))}</td>
                <td>${fmtExact(pivotSum.calls)}</td>
                <td>${fmtNum(pivotSum.uncached)}</td>
                <td>${fmtNum(pivotSum.cacheRead)}</td>
                <td>${fmtNum(pivotSum.output)} (${fmtNum(pivotSum.thinking)})</td>
                <td>${pivotSumCache.toFixed(1)}%</td>
                <td>${fmtNum(pivotSum.metricVal)}</td>
                <td>${fmtMoney(pivotSum.costUsd)}</td>
                <td>${fmtMoney(pivotSum.savedUsd)}</td>
                <td>100%</td>
              </tr>
            </tfoot>
          ` : ''}
        </table>
      </div>
    </div>
  `;

  state.booted = true;
  animateKpiNumbers();
  bindDynamicEvents(dailyMap, hourGrid, hourTotals, weekdayNames);
}

function bindDynamicEvents(
  dailyMap: Map<string, {
    metricVal: number; calls: number; uncached: number; cacheRead: number; cacheWrite: number; output: number; thinking: number; costUsd: number;
    modelTotals: Map<string, number>;
  }>,
  hourGrid: Array<Array<{ metricVal: number; calls: number; uncached: number; cacheRead: number; cacheWrite: number; output: number }>>,
  hourTotals: Array<{ metricVal: number; calls: number; uncached: number; cacheRead: number; cacheWrite: number; output: number }>,
  weekdayNames: string[]
) {
  const tooltip = document.getElementById('hud-tooltip');
  const sMeta = getScenarioMeta(state.lang);
  const mLabels = getMetricLabels(state.lang);
  const isEn = state.lang === 'en';

  document.getElementById('session-select')?.addEventListener('change', (e) => {
    const val = (e.target as HTMLSelectElement).value;
    if (val) loadSessionTurns(val);
  });

  document.querySelectorAll<HTMLElement>('[data-diag-filter]').forEach(btn => {
    btn.onclick = () => {
      state.diagFilter = btn.dataset.diagFilter as DiagFilter;
      state.focusTurnNum = null;
      render();
    };
  });

  document.querySelectorAll<HTMLElement>('[data-jump-turn]').forEach(btn => {
    btn.onclick = () => {
      const num = Number(btn.dataset.jumpTurn);
      if (!Number.isFinite(num)) return;
      state.diagFilter = 'all';
      state.focusTurnNum = num;
      render();
      const row = document.getElementById(`turn-row-${num}`);
      row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
  });

  document.querySelectorAll<HTMLElement>('[data-turn-idx]').forEach(el => {
    const idx = Number(el.dataset.turnIdx);
    el.onmouseenter = (ev: MouseEvent) => {
      if (!tooltip || !state.sessionTurns?.turns) return;
      const tItem = state.sessionTurns.turns[idx];
      if (!tItem) return;
      const toolTxt = tItem.tools.length > 0 ? tItem.tools.join(', ') : (sMeta[tItem.scenario]?.label || tItem.scenario);
      tooltip.innerHTML = `
        <div class="tt-date">#${tItem.turn} · ${escapeHtml(tItem.day.slice(5))} ${escapeHtml(tItem.timeLabel)}</div>
        <div class="tt-grid">
          <span class="tt-k">${isEn ? 'Model' : '模型'}</span><span class="tt-v">${escapeHtml(tItem.model)}</span>
          <span class="tt-k">${isEn ? 'Tools' : '工具/场景'}</span><span class="tt-v" style="max-width:160px;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(toolTxt)}</span>
          <span class="tt-k">${isEn ? 'In / Cache' : '新入 / 缓读'}</span><span class="tt-v">${fmtNum(tItem.uncachedInput)} / ${fmtNum(tItem.cacheRead)}</span>
          <span class="tt-k">${isEn ? 'Out / Think' : '输出 / 思考'}</span><span class="tt-v">${fmtNum(tItem.output)} / ${fmtNum(tItem.thinking)}</span>
          <span class="tt-k">${t(state.lang, 'colHit')}</span><span class="tt-v" style="color:#00f5a0;">${tItem.cacheRate.toFixed(1)}%</span>
          <span class="tt-k">${t(state.lang, 'colDurTtft')}</span><span class="tt-v">${(tItem.durationMs / 1000).toFixed(1)}s / ${tItem.ttftMs > 0 ? (tItem.ttftMs / 1000).toFixed(1) + 's' : '--'}</span>
          <span class="tt-k">${t(state.lang, 'estCostLabel')}</span><span class="tt-v" style="color:#ffd23f;">${fmtMoney(tItem.costUsd)}</span>
        </div>
      `;
      tooltip.classList.add('visible');
      positionTooltip(tooltip, ev);
    };
    el.onmousemove = (ev: MouseEvent) => { if (tooltip) positionTooltip(tooltip, ev); };
    el.onmouseleave = () => { if (tooltip) tooltip.classList.remove('visible'); };
  });

  document.querySelectorAll<HTMLElement>('[data-inspect-session]').forEach(tr => {
    tr.onclick = () => {
      const convId = tr.dataset.inspectSession;
      if (!convId) return;
      loadSessionTurns(convId);
      document.getElementById('session-drilldown-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });

  document.querySelectorAll<HTMLElement>('[data-hview]').forEach(btn => {
    btn.onclick = () => { state.hourlyView = btn.dataset.hview as 'matrix' | 'bars'; render(); };
  });

  document.querySelectorAll<HTMLElement>('[data-hour-cell]').forEach(el => {
    const [wStr, hStr] = el.dataset.hourCell!.split('-');
    const wIdx = Number(wStr);
    const h = Number(hStr);
    el.onmouseenter = (ev: MouseEvent) => {
      if (!tooltip) return;
      const d = hourGrid[wIdx]?.[h];
      const totalIn = d ? d.uncached + d.cacheRead + d.cacheWrite : 0;
      const hit = totalIn > 0 && d ? ((d.cacheRead / totalIn) * 100).toFixed(1) + '%' : '--';
      tooltip.innerHTML = `
        <div class="tt-date">${weekdayNames[wIdx]} ${String(h).padStart(2, '0')}:00–${String(h).padStart(2, '0')}:59</div>
        <div class="tt-grid">
          <span class="tt-k">${mLabels[state.metric].short}</span><span class="tt-v">${d ? fmtNum(d.metricVal) : '0'}</span>
          <span class="tt-k">${t(state.lang, 'callsCount')}</span><span class="tt-v">${d ? fmtExact(d.calls) : '0'}</span>
          <span class="tt-k">${isEn ? 'In / Cache' : '新入 / 缓读'}</span><span class="tt-v">${d ? `${fmtNum(d.uncached)} / ${fmtNum(d.cacheRead)}` : '0 / 0'}</span>
          <span class="tt-k">Output</span><span class="tt-v">${d ? fmtNum(d.output) : '0'}</span>
          <span class="tt-k">${t(state.lang, 'colHit')}</span><span class="tt-v">${hit}</span>
        </div>
      `;
      tooltip.classList.add('visible');
      positionTooltip(tooltip, ev);
    };
    el.onmousemove = (ev: MouseEvent) => { if (tooltip) positionTooltip(tooltip, ev); };
    el.onmouseleave = () => { if (tooltip) tooltip.classList.remove('visible'); };
  });

  document.querySelectorAll<HTMLElement>('[data-hour-bar]').forEach(el => {
    const h = Number(el.dataset.hourBar);
    el.onmouseenter = (ev: MouseEvent) => {
      if (!tooltip) return;
      const d = hourTotals[h];
      const totalIn = d ? d.uncached + d.cacheRead + d.cacheWrite : 0;
      const hit = totalIn > 0 && d ? ((d.cacheRead / totalIn) * 100).toFixed(1) + '%' : '--';
      tooltip.innerHTML = `
        <div class="tt-date">${isEn ? 'All Days' : '全周汇总'} ${String(h).padStart(2, '0')}:00–${String(h).padStart(2, '0')}:59</div>
        <div class="tt-grid">
          <span class="tt-k">${mLabels[state.metric].short}</span><span class="tt-v">${d ? fmtNum(d.metricVal) : '0'}</span>
          <span class="tt-k">${t(state.lang, 'callsCount')}</span><span class="tt-v">${d ? fmtExact(d.calls) : '0'}</span>
          <span class="tt-k">${isEn ? 'In / Cache' : '新入 / 缓读'}</span><span class="tt-v">${d ? `${fmtNum(d.uncached)} / ${fmtNum(d.cacheRead)}` : '0 / 0'}</span>
          <span class="tt-k">Output</span><span class="tt-v">${d ? fmtNum(d.output) : '0'}</span>
          <span class="tt-k">${t(state.lang, 'colHit')}</span><span class="tt-v">${hit}</span>
        </div>
      `;
      tooltip.classList.add('visible');
      positionTooltip(tooltip, ev);
    };
    el.onmousemove = (ev: MouseEvent) => { if (tooltip) positionTooltip(tooltip, ev); };
    el.onmouseleave = () => { if (tooltip) tooltip.classList.remove('visible'); };
  });

  document.querySelectorAll<HTMLElement>('[data-chart]').forEach(btn => {
    btn.onclick = () => { state.chartView = btn.dataset.chart as ChartView; render(); };
  });

  document.querySelectorAll<HTMLElement>('[data-mview]').forEach(btn => {
    btn.onclick = () => {
      state.modelView = btn.dataset.mview as ModelGroupView;
      state.selectedModel = null; state.selectedPool = null; render();
    };
  });

  document.getElementById('pricing-drawer-toggle')?.addEventListener('click', () => {
    state.pricingOpen = !state.pricingOpen;
    render();
  });

  document.getElementById('cfg-close-btn')?.addEventListener('click', () => {
    state.pricingOpen = false;
    render();
  });

  document.getElementById('cfg-save-btn')?.addEventListener('click', async () => {
    const fxVal = Number((document.getElementById('cfg-fx') as HTMLInputElement | null)?.value);
    const subVal = Number((document.getElementById('cfg-sub') as HTMLInputElement | null)?.value);
    const budgetVal = Number((document.getElementById('cfg-budget') as HTMLInputElement | null)?.value);
    const nextRates: Record<string, ModelRate> = { ...state.pricing.rates };
    document.querySelectorAll<HTMLElement>('[data-rate-model]').forEach(tr => {
      const m = tr.dataset.rateModel!;
      const getVal = (f: string) => Number((tr.querySelector(`[data-rate-field="${f}"]`) as HTMLInputElement | null)?.value || 0);
      nextRates[m] = {
        input: Math.max(0, getVal('input')),
        cacheRead: Math.max(0, getVal('cacheRead')),
        cacheWrite: Math.max(0, getVal('cacheWrite')),
        output: Math.max(0, getVal('output'))
      };
    });
    const curUi = getUiPrefs();
    const nextBudget = Number.isFinite(budgetVal) && budgetVal >= 0 ? Math.min(100000, budgetVal) : curUi.dailyBudgetUsd;
    const nextUiPrefs: UiPrefs = { ...curUi, dailyBudgetUsd: nextBudget };
    const nextCfg: PricingConfig = {
      currency: state.pricing.currency,
      usdToCny: fxVal > 0 ? fxVal : state.pricing.usdToCny,
      monthlySubUsd: subVal >= 0 ? subVal : state.pricing.monthlySubUsd,
      uiPrefs: nextUiPrefs,
      rates: nextRates
    };
    state.pricing = nextCfg;
    state.budgetDismissed = false;
    state.pricingOpen = false;
    render();
    try {
      await app.callServerTool({
        name: 'save_pricing_config',
        arguments: {
          currency: nextCfg.currency,
          usdToCny: nextCfg.usdToCny,
          monthlySubUsd: nextCfg.monthlySubUsd,
          uiPrefs: { dailyBudgetUsd: nextBudget },
          rates: nextRates
        }
      });
      showToast(
        t(state.lang, 'toastCfgSaved'),
        t(state.lang, 'toastCfgDetail', { fx: nextCfg.usdToCny, sub: nextCfg.monthlySubUsd, budget: nextBudget })
      );
    } catch (err) {
      console.error('Save pricing failed:', err);
    }
  });

  document.querySelectorAll<HTMLElement>('[data-pdim]').forEach(btn => {
    btn.onclick = () => { state.pivotDim = btn.dataset.pdim as PivotDimKey; render(); };
  });

  document.querySelectorAll<HTMLElement>('[data-plimit]').forEach(btn => {
    btn.onclick = () => { state.pivotLimit = Number(btn.dataset.plimit || 0); render(); };
  });

  document.querySelectorAll<HTMLElement>('[data-psort]').forEach(th => {
    th.onclick = () => {
      const key = th.dataset.psort as PivotSortKey;
      if (state.pivotSortKey === key) state.pivotSortDir = state.pivotSortDir === 'desc' ? 'asc' : 'desc';
      else { state.pivotSortKey = key; state.pivotSortDir = key === 'label' ? 'asc' : 'desc'; }
      render();
    };
  });

  const searchInput = document.getElementById('pivot-search') as HTMLInputElement | null;
  if (searchInput) {
    searchInput.oninput = () => {
      const pos = searchInput.selectionStart || searchInput.value.length;
      state.pivotSearch = searchInput.value;
      render();
      const next = document.getElementById('pivot-search') as HTMLInputElement | null;
      if (next) { next.focus(); next.setSelectionRange(pos, pos); }
    };
  }

  document.querySelectorAll<HTMLElement>('[data-pfilter-type]').forEach(tr => {
    tr.onclick = () => {
      const ft = tr.dataset.pfilterType;
      const v = tr.dataset.pfilterVal!;
      if (ft === 'day') state.selectedDay = state.selectedDay === v ? null : v;
      if (ft === 'model') { state.selectedModel = state.selectedModel === v ? null : v; state.selectedPool = null; }
      if (ft === 'pool') { state.selectedPool = state.selectedPool === v ? null : v; state.selectedModel = null; }
      if (ft === 'scenario') state.selectedScenario = state.selectedScenario === v ? null : v;
      render();
    };
  });

  document.querySelectorAll<HTMLElement>('[data-day]').forEach(el => {
    const dayStr = el.dataset.day!;
    el.onclick = () => { state.selectedDay = state.selectedDay === dayStr ? null : dayStr; render(); };
    el.onmouseenter = (ev: MouseEvent) => {
      if (!tooltip) return;
      const d = dailyMap.get(dayStr);
      const topModel = d ? Array.from(d.modelTotals.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] : null;
      const totalIn = d ? d.uncached + d.cacheRead + d.cacheWrite : 0;
      const hit = totalIn > 0 && d ? ((d.cacheRead / totalIn) * 100).toFixed(1) + '%' : '--';
      tooltip.innerHTML = `
        <div class="tt-date">${escapeHtml(dayStr)}</div>
        <div class="tt-grid">
          <span class="tt-k">${mLabels[state.metric].short}</span><span class="tt-v">${d ? fmtNum(d.metricVal) : '0'}</span>
          <span class="tt-k">${t(state.lang, 'estCostLabel')}</span><span class="tt-v" style="color:#00f5a0;">${d ? fmtMoney(d.costUsd) : fmtMoney(0)}</span>
          <span class="tt-k">${t(state.lang, 'callsCount')}</span><span class="tt-v">${d ? fmtExact(d.calls) : '0'}</span>
          <span class="tt-k">${isEn ? 'In / Cache' : '新入 / 缓读'}</span><span class="tt-v">${d ? `${fmtNum(d.uncached)} / ${fmtNum(d.cacheRead)}` : '0 / 0'}</span>
          <span class="tt-k">${t(state.lang, 'colHit')}</span><span class="tt-v">${hit}</span>
          ${topModel ? `<span class="tt-k">${isEn ? 'Top Model' : '主力模型'}</span><span class="tt-v">${escapeHtml(topModel)}</span>` : ''}
        </div>
      `;
      tooltip.classList.add('visible');
      positionTooltip(tooltip, ev);
    };
    el.onmousemove = (ev: MouseEvent) => { if (tooltip) positionTooltip(tooltip, ev); };
    el.onmouseleave = () => { if (tooltip) tooltip.classList.remove('visible'); };
  });

  document.querySelectorAll<HTMLElement>('[data-model-val]').forEach(el => {
    el.onclick = () => {
      const mType = el.dataset.modelType;
      const val = el.dataset.modelVal!;
      if (mType === 'model') { state.selectedModel = state.selectedModel === val ? null : val; state.selectedPool = null; }
      else { state.selectedPool = state.selectedPool === val ? null : val; state.selectedModel = null; }
      render();
    };
  });

  document.querySelectorAll<HTMLElement>('[data-scenario]').forEach(el => {
    el.onclick = () => {
      const val = el.dataset.scenario!;
      state.selectedScenario = state.selectedScenario === val ? null : val;
      render();
    };
  });

  document.querySelectorAll<HTMLElement>('[data-clear]').forEach(el => {
    el.onclick = () => {
      const k = el.dataset.clear;
      if (k === 'day') state.selectedDay = null;
      if (k === 'model') state.selectedModel = null;
      if (k === 'pool') state.selectedPool = null;
      if (k === 'scenario') state.selectedScenario = null;
      render();
    };
  });

  document.getElementById('clear-all-filters')?.addEventListener('click', () => {
    state.selectedDay = null; state.selectedModel = null; state.selectedPool = null; state.selectedScenario = null;
    render();
  });
}

function positionTooltip(tooltip: HTMLElement, ev: MouseEvent) {
  const pad = 14, w = tooltip.offsetWidth || 220, h = tooltip.offsetHeight || 145;
  let x = ev.clientX + pad, y = ev.clientY + pad;
  if (x + w > window.innerWidth - 8) x = ev.clientX - w - pad;
  if (y + h > window.innerHeight - 8) y = ev.clientY - h - pad;
  tooltip.style.left = `${Math.max(8, x)}px`;
  tooltip.style.top = `${Math.max(8, y)}px`;
}

function updateAutoRefreshButton() {
  const autoBtn = document.getElementById('autorefresh-toggle');
  if (!autoBtn) return;
  if (state.autoRefreshSec === 0) {
    autoBtn.textContent = t(state.lang, 'autoOff');
    autoBtn.classList.remove('auto-active');
  } else {
    autoBtn.textContent = `⟳ ${state.autoRefreshSec}s (${state.autoRefreshCountdown}s)`;
    autoBtn.classList.add('auto-active');
  }
}

function startAutoRefreshLoop() {
  setInterval(() => {
    if (state.autoRefreshSec === 0 || document.hidden || state.loading || !state.data) return;
    if (state.autoRefreshCountdown > 1) {
      state.autoRefreshCountdown -= 1;
      updateAutoRefreshButton();
    } else {
      state.autoRefreshCountdown = state.autoRefreshSec;
      updateAutoRefreshButton();
      refreshData(false, true);
    }
  }, 1000);
}

function syncStaticButtons() {
  const mLabels = getMetricLabels(state.lang);
  const rLabels = getRangeLabels(state.lang);

  document.documentElement.lang = state.lang === 'en' ? 'en' : 'zh-CN';
  const titleEl = document.getElementById('app-title-neon');
  if (titleEl) {
    const titleStr = t(state.lang, 'appTitle');
    titleEl.textContent = titleStr;
    titleEl.setAttribute('data-text', titleStr);
  }
  const s1 = document.getElementById('neon-sign-1'); if (s1) s1.textContent = t(state.lang, 'neonTelemetry');
  const s2 = document.getElementById('neon-sign-2'); if (s2) s2.textContent = t(state.lang, 'neonCost');
  const s3 = document.getElementById('neon-sign-3'); if (s3) s3.textContent = t(state.lang, 'neonPivot');

  const subEl = document.getElementById('subtitle-text'); if (subEl) subEl.innerHTML = t(state.lang, 'subtitlePrefix');
  const formEl = document.getElementById('formula-badge'); if (formEl) formEl.textContent = t(state.lang, 'formulaBadge');

  const langBtn = document.getElementById('lang-toggle');
  if (langBtn) langBtn.textContent = state.lang === 'zh' ? 'EN / 中文' : '中文 / EN';
  const posterBtn = document.getElementById('poster-btn');
  if (posterBtn) posterBtn.textContent = t(state.lang, 'posterBtn');
  const expToggle = document.getElementById('export-toggle');
  if (expToggle) expToggle.textContent = t(state.lang, 'exportBtn');

  const emdT = document.getElementById('exp-md-title'); if (emdT) emdT.textContent = t(state.lang, 'exportMdTitle');
  const emdD = document.getElementById('exp-md-desc'); if (emdD) emdD.textContent = t(state.lang, 'exportMdDesc');
  const ecsT = document.getElementById('exp-csv-title'); if (ecsT) ecsT.textContent = t(state.lang, 'exportCsvTitle');
  const ecsD = document.getElementById('exp-csv-desc'); if (ecsD) ecsD.textContent = t(state.lang, 'exportCsvDesc');
  const ejsT = document.getElementById('exp-json-title'); if (ejsT) ejsT.textContent = t(state.lang, 'exportJsonTitle');
  const ejsD = document.getElementById('exp-json-desc'); if (ejsD) ejsD.textContent = t(state.lang, 'exportJsonDesc');

  const refTxt = document.getElementById('refresh-btn-text'); if (refTxt) refTxt.textContent = t(state.lang, 'refreshBtn');
  const cfLbl = document.getElementById('custom-from-lbl'); if (cfLbl) cfLbl.textContent = t(state.lang, 'customRangeFrom');
  const ctLbl = document.getElementById('custom-to-lbl'); if (ctLbl) ctLbl.textContent = t(state.lang, 'customRangeTo');
  const caBtn = document.getElementById('custom-apply-btn'); if (caBtn) caBtn.textContent = t(state.lang, 'customRangeApply');
  const crBtn = document.getElementById('custom-reset-btn'); if (crBtn) crBtn.textContent = t(state.lang, 'customRangeReset');

  document.querySelectorAll<HTMLElement>('[data-metric]').forEach(btn => {
    const k = btn.dataset.metric as MetricKey;
    btn.textContent = mLabels[k].short;
    btn.classList.toggle('active', k === state.metric);
  });
  document.querySelectorAll<HTMLElement>('[data-range]').forEach(btn => {
    const k = btn.dataset.range as RangeKey;
    btn.textContent = rLabels[k];
    btn.classList.toggle('active', k === state.range);
  });

  const customBar = document.getElementById('custom-range-bar');
  if (customBar) {
    customBar.classList.toggle('visible', state.range === 'custom');
    const sIn = document.getElementById('custom-start') as HTMLInputElement | null;
    const eIn = document.getElementById('custom-end') as HTMLInputElement | null;
    if (sIn && !sIn.value && state.customStart) sIn.value = state.customStart;
    if (eIn && !eIn.value && state.customEnd) eIn.value = state.customEnd;
  }

  document.documentElement.setAttribute('data-cyber-theme', state.cyberTheme);
  document.documentElement.setAttribute('data-motion', state.motionOn ? 'on' : 'off');
  const themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) themeBtn.textContent = state.cyberTheme === 'dark' ? t(state.lang, 'themeLight') : t(state.lang, 'themeDark');
  const motionBtn = document.getElementById('motion-toggle');
  if (motionBtn) motionBtn.textContent = state.motionOn ? t(state.lang, 'motionOn') : t(state.lang, 'motionOff');
  const curBtn = document.getElementById('currency-toggle');
  if (curBtn) curBtn.textContent = state.pricing.currency === 'CNY' ? '¥ CNY' : '$ USD';
  updateAutoRefreshButton();
}

async function refreshData(forceRefresh = false, silent = false) {
  if (state.loading) return;
  const activeTag = document.activeElement?.tagName;
  const isEditing = silent && (activeTag === 'INPUT' || activeTag === 'SELECT' || activeTag === 'TEXTAREA');
  if (isEditing) return;

  const btn = document.getElementById('refresh-btn');
  state.loading = true;
  if (!silent) btn?.classList.add('loading');
  try {
    const res = await app.callServerTool({ name: 'refresh_token_analytics', arguments: { forceRefresh } });
    const sc = (res as { structuredContent?: { analytics?: AnalyticsPayload } })?.structuredContent;
    if (sc?.analytics) {
      const stillEditing = silent && (() => {
        const tag = document.activeElement?.tagName;
        return tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA';
      })();
      if (stillEditing) return;
      state.data = sc.analytics;
      if (sc.analytics.pricing) {
        state.pricing = sc.analytics.pricing;
        state.lang = getUiPrefs().lang;
      }
      state.booted = silent;
      syncStaticButtons();
      render();
      if (state.selectedSessionId) {
        loadSessionTurns(state.selectedSessionId, true);
      }
    }
  } catch (err) {
    console.error('Refresh failed:', err);
  } finally {
    state.loading = false;
    btn?.classList.remove('loading');
  }
}

function applyToolPayload(sc: unknown) {
  const payload = sc as { initialRange?: RangeKey; initialMetric?: MetricKey; analytics?: AnalyticsPayload } | undefined;
  if (!payload) return;
  if (payload.initialRange) state.range = payload.initialRange;
  if (payload.initialMetric) state.metric = payload.initialMetric;
  if (payload.analytics) {
    state.data = payload.analytics;
    if (payload.analytics.pricing) state.pricing = payload.analytics.pricing;
  }
  const prefs = getUiPrefs();
  state.lang = prefs.lang;
  state.autoRefreshSec = prefs.autoRefreshSec;
  state.autoRefreshCountdown = prefs.autoRefreshSec;
  state.booted = false;

  if (!state.customStart && state.data?.meta?.today) {
    const dt = parseDateLocal(state.data.meta.today);
    dt.setDate(dt.getDate() - 6);
    state.customStart = formatDateLocal(dt);
    state.customEnd = state.data.meta.today;
  }

  const convs = state.data?.dims?.conversations || [];
  const exists = convs.some(c => c.id === state.selectedSessionId);
  if ((!state.selectedSessionId || !exists) && convs.length > 0) {
    const latest = [...convs].sort((a, b) => b.lastTs - a.lastTs)[0];
    state.selectedSessionId = latest.id;
  }
  syncStaticButtons();
  render();
  if (state.selectedSessionId) {
    loadSessionTurns(state.selectedSessionId, false);
  }
}

function bindStaticControls() {
  document.querySelectorAll<HTMLElement>('[data-metric]').forEach(btn => {
    btn.onclick = () => { state.metric = btn.dataset.metric as MetricKey; syncStaticButtons(); render(); };
  });
  document.querySelectorAll<HTMLElement>('[data-range]').forEach(btn => {
    btn.onclick = () => {
      state.range = btn.dataset.range as RangeKey;
      state.selectedDay = null;
      if (state.range === 'custom' && state.data?.meta?.today) {
        if (!state.customStart) {
          const dt = parseDateLocal(state.data.meta.today);
          dt.setDate(dt.getDate() - 6);
          state.customStart = formatDateLocal(dt);
        }
        if (!state.customEnd) state.customEnd = state.data.meta.today;
      }
      syncStaticButtons();
      render();
    };
  });
  document.getElementById('custom-apply-btn')?.addEventListener('click', () => {
    const sVal = (document.getElementById('custom-start') as HTMLInputElement | null)?.value || '';
    const eVal = (document.getElementById('custom-end') as HTMLInputElement | null)?.value || '';
    if (sVal && eVal && sVal > eVal) {
      state.customStart = eVal;
      state.customEnd = sVal;
    } else {
      state.customStart = sVal;
      state.customEnd = eVal;
    }
    state.range = 'custom';
    state.selectedDay = null;
    syncStaticButtons();
    render();
  });
  document.getElementById('custom-reset-btn')?.addEventListener('click', () => {
    state.range = 'all';
    state.selectedDay = null;
    syncStaticButtons();
    render();
  });

  document.getElementById('refresh-btn')?.addEventListener('click', () => {
    if (state.autoRefreshSec > 0) state.autoRefreshCountdown = state.autoRefreshSec;
    refreshData(true, false);
  });
  document.getElementById('autorefresh-toggle')?.addEventListener('click', async () => {
    const nextSec: 0 | 30 | 60 = state.autoRefreshSec === 0 ? 30 : state.autoRefreshSec === 30 ? 60 : 0;
    state.autoRefreshSec = nextSec;
    state.autoRefreshCountdown = nextSec;
    const curUi = getUiPrefs();
    state.pricing.uiPrefs = { ...curUi, autoRefreshSec: nextSec };
    updateAutoRefreshButton();
    try {
      await app.callServerTool({ name: 'save_pricing_config', arguments: { uiPrefs: { autoRefreshSec: nextSec } } });
    } catch {
      // non-fatal
    }
  });
  document.getElementById('lang-toggle')?.addEventListener('click', async () => {
    const nextLang: Lang = state.lang === 'zh' ? 'en' : 'zh';
    state.lang = nextLang;
    const curUi = getUiPrefs();
    state.pricing.uiPrefs = { ...curUi, lang: nextLang };
    syncStaticButtons();
    render();
    try {
      await app.callServerTool({ name: 'save_pricing_config', arguments: { uiPrefs: { lang: nextLang } } });
    } catch {
      // non-fatal
    }
  });
  document.getElementById('poster-btn')?.addEventListener('click', () => openPosterModal());
  document.getElementById('theme-toggle')?.addEventListener('click', () => {
    state.cyberTheme = state.cyberTheme === 'dark' ? 'light' : 'dark';
    syncStaticButtons();
  });
  document.getElementById('motion-toggle')?.addEventListener('click', () => {
    state.motionOn = !state.motionOn;
    syncStaticButtons();
  });
  document.getElementById('currency-toggle')?.addEventListener('click', async () => {
    state.pricing.currency = state.pricing.currency === 'CNY' ? 'USD' : 'CNY';
    syncStaticButtons();
    render();
    try {
      await app.callServerTool({ name: 'save_pricing_config', arguments: { currency: state.pricing.currency } });
    } catch {
      // non-fatal
    }
  });

  const exportToggle = document.getElementById('export-toggle');
  const exportMenu = document.getElementById('export-menu');
  exportToggle?.addEventListener('click', (e) => {
    e.stopPropagation();
    exportMenu?.classList.toggle('open');
  });
  document.addEventListener('click', () => exportMenu?.classList.remove('open'));
  document.querySelectorAll<HTMLElement>('[data-export]').forEach(btn => {
    btn.onclick = (e) => {
      e.stopPropagation();
      handleExport(btn.dataset.export as 'md' | 'csv' | 'json');
    };
  });
}

async function init() {
  startCyberCanvas();
  startAutoRefreshLoop();
  bindStaticControls();
  syncStaticButtons();
  render();

  app.ontoolinput = () => {};
  app.ontoolresult = (result) => applyToolPayload((result as { structuredContent?: unknown })?.structuredContent);
  app.onhostcontextchanged = (ctx) => {
    if (ctx.theme) applyDocumentTheme(ctx.theme);
    if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  };

  try {
    await app.connect();
    const ctx = app.getHostContext();
    if (ctx?.theme) applyDocumentTheme(ctx.theme);
    if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  } catch (err) {
    console.error('MCP App connect failed:', err);
  }
}

init();
