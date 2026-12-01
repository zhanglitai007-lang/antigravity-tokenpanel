import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_BASE_DIR = path.join(os.homedir(), '.gemini', 'antigravity');
const DEFAULT_PLUGIN_DATA_DIR = path.join(DEFAULT_BASE_DIR, 'plugin_data', 'cyber-token-analytics');

// Default reference API prices in USD per 1M tokens (editable by user)
export const DEFAULT_POOL_QUOTA = {
  limit5h: 10_000_000,
  limit7d: 120_000_000,
  cal5h: null, // { remainPct, calibratedAtMs, resetAtMs }
  cal7d: null
};

export const DEFAULT_PRICING_CONFIG = {
  currency: 'CNY',
  usdToCny: 7.25,
  monthlySubUsd: 20,
  uiPrefs: {
    autoRefreshSec: 0,
    alertWarnPct: 20,
    alertCritPct: 10,
    lang: 'zh',
    dailyBudgetUsd: 0
  },
  quotas: {
    preset: 'pro',
    basis: 'weighted',
    limit5h: 10_000_000,
    limit7d: 120_000_000,
    pools: {
      Gemini: { ...DEFAULT_POOL_QUOTA },
      'Claude & GPT': { ...DEFAULT_POOL_QUOTA }
    }
  },
  rates: {
    'Gemini 4 Neon': { input: 2.0, cacheRead: 0.2, cacheWrite: 2.5, output: 12.0 },
    'Gemini 4 Carbon': { input: 1.25, cacheRead: 0.125, cacheWrite: 1.56, output: 10.0 },
    'Gemini 3 Pro': { input: 2.0, cacheRead: 0.2, cacheWrite: 2.5, output: 12.0 },
    'Gemini 3 Flash': { input: 0.3, cacheRead: 0.03, cacheWrite: 0.38, output: 2.5 },
    'Claude Opus 4 6': { input: 15.0, cacheRead: 1.5, cacheWrite: 18.75, output: 75.0 },
    'Claude Sonnet 4 6': { input: 3.0, cacheRead: 0.3, cacheWrite: 3.75, output: 15.0 },
    'Claude Opus 4 5': { input: 15.0, cacheRead: 1.5, cacheWrite: 18.75, output: 75.0 },
    'Claude Sonnet 4 5': { input: 3.0, cacheRead: 0.3, cacheWrite: 3.75, output: 15.0 },
    'GPT-5': { input: 2.5, cacheRead: 0.25, cacheWrite: 3.125, output: 10.0 },
    '__default__': { input: 2.0, cacheRead: 0.2, cacheWrite: 2.5, output: 10.0 }
  }
};

const MODEL_ENUM_MAP = {
  1532: 'gemini-4-neon',
  1533: 'gemini-4-carbon',
  1018: 'gemini-3-pro',
  1019: 'gemini-3-flash',
  1026: 'claude-sonnet-4-5',
  1027: 'claude-opus-4-5',
  1028: 'claude-sonnet-4-6',
  1029: 'claude-opus-4-6',
  1030: 'gpt-5'
};

const dbCache = new Map();

export function getPluginDataDir() {
  const dir = process.env.CYBER_TOKEN_DATA_DIR || DEFAULT_PLUGIN_DATA_DIR;
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function sanitizeCalAnchor(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const remainPct = Number(raw.remainPct);
  const calibratedAtMs = Number(raw.calibratedAtMs);
  if (!Number.isFinite(remainPct) || !Number.isFinite(calibratedAtMs) || calibratedAtMs <= 0) return null;
  const resetAtMs = Number(raw.resetAtMs);
  const windowStartMs = Number(raw.windowStartMs);
  const fixedUsedAtCal = Number(raw.fixedUsedAtCal);
  return {
    remainPct: Math.min(100, Math.max(0, remainPct)),
    calibratedAtMs,
    resetAtMs: Number.isFinite(resetAtMs) && resetAtMs > 0 ? resetAtMs : 0,
    windowStartMs: Number.isFinite(windowStartMs) && windowStartMs > 0 ? windowStartMs : 0,
    fixedUsedAtCal: Number.isFinite(fixedUsedAtCal) && fixedUsedAtCal >= 0 ? fixedUsedAtCal : 0
  };
}

function sanitizeUiPrefs(raw, fallback = DEFAULT_PRICING_CONFIG.uiPrefs) {
  const autoRaw = Number(raw?.autoRefreshSec);
  const autoRefreshSec = [0, 30, 60].includes(autoRaw) ? autoRaw : (fallback?.autoRefreshSec ?? 0);
  const warnRaw = Number(raw?.alertWarnPct);
  const alertWarnPct = Number.isFinite(warnRaw) ? Math.min(99, Math.max(1, Math.round(warnRaw))) : (fallback?.alertWarnPct ?? 20);
  const critRaw = Number(raw?.alertCritPct);
  const alertCritBase = Number.isFinite(critRaw) ? Math.min(99, Math.max(1, Math.round(critRaw))) : (fallback?.alertCritPct ?? 10);
  const alertCritPct = Math.min(alertWarnPct, alertCritBase);
  const lang = raw?.lang === 'en' ? 'en' : (raw?.lang === 'zh' ? 'zh' : (fallback?.lang === 'en' ? 'en' : 'zh'));
  const budgetRaw = Number(raw?.dailyBudgetUsd);
  const dailyBudgetUsd = raw?.dailyBudgetUsd !== undefined && Number.isFinite(budgetRaw)
    ? Math.min(100000, Math.max(0, Math.round(budgetRaw * 100) / 100))
    : (Number.isFinite(Number(fallback?.dailyBudgetUsd)) ? Math.max(0, Number(fallback.dailyBudgetUsd)) : 0);
  return { autoRefreshSec, alertWarnPct, alertCritPct, lang, dailyBudgetUsd };
}

function sanitizePoolQuota(raw, fallback5h, fallback7d) {
  return {
    limit5h: Number(raw?.limit5h) > 0 ? Number(raw.limit5h) : fallback5h,
    limit7d: Number(raw?.limit7d) > 0 ? Number(raw.limit7d) : fallback7d,
    cal5h: sanitizeCalAnchor(raw?.cal5h),
    cal7d: sanitizeCalAnchor(raw?.cal7d)
  };
}

export function loadPricingConfig() {
  const file = path.join(getPluginDataDir(), 'pricing.json');
  try {
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
      const l5 = Number(parsed.quotas?.limit5h) > 0 ? Number(parsed.quotas.limit5h) : DEFAULT_PRICING_CONFIG.quotas.limit5h;
      const l7 = Number(parsed.quotas?.limit7d) > 0 ? Number(parsed.quotas.limit7d) : DEFAULT_PRICING_CONFIG.quotas.limit7d;
      return {
        currency: parsed.currency === 'USD' ? 'USD' : 'CNY',
        usdToCny: Number(parsed.usdToCny) > 0 ? Number(parsed.usdToCny) : DEFAULT_PRICING_CONFIG.usdToCny,
        monthlySubUsd: Number(parsed.monthlySubUsd) >= 0 ? Number(parsed.monthlySubUsd) : DEFAULT_PRICING_CONFIG.monthlySubUsd,
        uiPrefs: sanitizeUiPrefs(parsed.uiPrefs, DEFAULT_PRICING_CONFIG.uiPrefs),
        quotas: {
          preset: ['pro', 'ultra', 'custom'].includes(parsed.quotas?.preset) ? parsed.quotas.preset : DEFAULT_PRICING_CONFIG.quotas.preset,
          basis: ['weighted', 'total', 'usd', 'calls'].includes(parsed.quotas?.basis) ? parsed.quotas.basis : DEFAULT_PRICING_CONFIG.quotas.basis,
          limit5h: l5,
          limit7d: l7,
          pools: {
            Gemini: sanitizePoolQuota(parsed.quotas?.pools?.Gemini, l5, l7),
            'Claude & GPT': sanitizePoolQuota(parsed.quotas?.pools?.['Claude & GPT'], l5, l7)
          }
        },
        rates: {
          ...DEFAULT_PRICING_CONFIG.rates,
          ...(parsed.rates && typeof parsed.rates === 'object' ? parsed.rates : {})
        }
      };
    }
  } catch {
    // fallback to defaults
  }
  return structuredClone(DEFAULT_PRICING_CONFIG);
}

export function savePricingConfig(nextConfig) {
  const cur = loadPricingConfig();
  const nextL5 = Number(nextConfig?.quotas?.limit5h) > 0 ? Number(nextConfig.quotas.limit5h) : cur.quotas.limit5h;
  const nextL7 = Number(nextConfig?.quotas?.limit7d) > 0 ? Number(nextConfig.quotas.limit7d) : cur.quotas.limit7d;
  const curPools = cur.quotas.pools || {};
  const inPools = nextConfig?.quotas?.pools || {};

  function mergePool(poolName) {
    const base = curPools[poolName] || { ...DEFAULT_POOL_QUOTA, limit5h: nextL5, limit7d: nextL7 };
    const patch = inPools[poolName];
    if (!patch) return base;
    return {
      limit5h: Number(patch.limit5h) > 0 ? Number(patch.limit5h) : base.limit5h,
      limit7d: Number(patch.limit7d) > 0 ? Number(patch.limit7d) : base.limit7d,
      cal5h: patch.cal5h === null ? null : (patch.cal5h !== undefined ? sanitizeCalAnchor(patch.cal5h) : base.cal5h),
      cal7d: patch.cal7d === null ? null : (patch.cal7d !== undefined ? sanitizeCalAnchor(patch.cal7d) : base.cal7d)
    };
  }

  const merged = {
    currency: nextConfig?.currency === 'USD' ? 'USD' : (nextConfig?.currency === 'CNY' ? 'CNY' : cur.currency),
    usdToCny: Number(nextConfig?.usdToCny) > 0 ? Number(nextConfig.usdToCny) : cur.usdToCny,
    monthlySubUsd: Number(nextConfig?.monthlySubUsd) >= 0 ? Number(nextConfig.monthlySubUsd) : cur.monthlySubUsd,
    uiPrefs: sanitizeUiPrefs(nextConfig?.uiPrefs, cur.uiPrefs),
    quotas: {
      preset: ['pro', 'ultra', 'custom'].includes(nextConfig?.quotas?.preset) ? nextConfig.quotas.preset : cur.quotas.preset,
      basis: ['weighted', 'total', 'usd', 'calls'].includes(nextConfig?.quotas?.basis) ? nextConfig.quotas.basis : cur.quotas.basis,
      limit5h: nextL5,
      limit7d: nextL7,
      pools: {
        Gemini: mergePool('Gemini'),
        'Claude & GPT': mergePool('Claude & GPT')
      }
    },
    rates: { ...cur.rates }
  };
  if (nextConfig?.rates && typeof nextConfig.rates === 'object') {
    for (const [k, v] of Object.entries(nextConfig.rates)) {
      if (!v || typeof v !== 'object') continue;
      merged.rates[k] = {
        input: Math.max(0, Number(v.input) || 0),
        cacheRead: Math.max(0, Number(v.cacheRead) || 0),
        cacheWrite: Math.max(0, Number(v.cacheWrite) || 0),
        output: Math.max(0, Number(v.output) || 0)
      };
    }
  }
  const file = path.join(getPluginDataDir(), 'pricing.json');
  fs.writeFileSync(file, JSON.stringify(merged, null, 2), 'utf8');
  return merged;
}

export function resolveModelRate(modelName, rates) {
  if (rates[modelName]) return rates[modelName];
  const lower = String(modelName || '').toLowerCase();
  for (const [k, v] of Object.entries(rates)) {
    if (k !== '__default__' && lower.includes(k.toLowerCase())) return v;
  }
  if (lower.includes('opus')) return { input: 15.0, cacheRead: 1.5, cacheWrite: 18.75, output: 75.0 };
  if (lower.includes('sonnet')) return { input: 3.0, cacheRead: 0.3, cacheWrite: 3.75, output: 15.0 };
  if (lower.includes('haiku')) return { input: 0.8, cacheRead: 0.08, cacheWrite: 1.0, output: 4.0 };
  if (lower.includes('flash')) return { input: 0.3, cacheRead: 0.03, cacheWrite: 0.38, output: 2.5 };
  if (lower.includes('gemini')) return { input: 2.0, cacheRead: 0.2, cacheWrite: 2.5, output: 12.0 };
  if (lower.includes('gpt') || lower.includes('o3') || lower.includes('o4')) {
    return { input: 2.5, cacheRead: 0.25, cacheWrite: 3.125, output: 10.0 };
  }
  return rates.__default__ || DEFAULT_PRICING_CONFIG.rates.__default__;
}

export function exportReportToDisk({ format, content, label = 'token-report' }) {
  const reportsDir = path.join(getPluginDataDir(), 'reports');
  fs.mkdirSync(reportsDir, { recursive: true });
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    '-',
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0')
  ].join('');
  const safeLabel = String(label || 'token-report').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'token-report';

  if (format === 'png') {
    const raw = String(content || '').trim();
    const b64 = raw.replace(/^data:image\/png;base64,/i, '');
    const buf = Buffer.from(b64, 'base64');
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    if (buf.length < 24 || !buf.subarray(0, 8).equals(pngMagic)) {
      throw new Error('无效的 PNG 图像数据');
    }
    const fileName = `${safeLabel}-${stamp}.png`;
    const filePath = path.join(reportsDir, fileName);
    fs.writeFileSync(filePath, buf);
    return {
      fileName,
      filePath,
      bytes: buf.length
    };
  }

  const ext = format === 'csv' ? 'csv' : format === 'json' ? 'json' : 'md';
  const fileName = `${safeLabel}-${stamp}.${ext}`;
  const filePath = path.join(reportsDir, fileName);
  const finalContent = ext === 'csv' && !content.startsWith('\uFEFF') ? '\uFEFF' + content : content;
  fs.writeFileSync(filePath, finalContent, 'utf8');
  return {
    fileName,
    filePath,
    bytes: Buffer.byteLength(finalContent, 'utf8')
  };
}

function openReadOnly(filePath) {
  try {
    return new DatabaseSync(filePath, { readOnly: true });
  } catch {
    const uri = 'file:' + filePath.replace(/\\/g, '/') + '?mode=ro&immutable=1';
    return new DatabaseSync(uri, { readOnly: true });
  }
}

function decodeProto(buf) {
  const out = [];
  let pos = 0;
  const len = buf.length;
  while (pos < len) {
    let tag = 0;
    let shift = 0;
    let b = 0;
    while (pos < len) {
      b = buf[pos++];
      tag += (b & 0x7f) * (2 ** shift);
      if ((b & 0x80) === 0) break;
      shift += 7;
      if (shift > 56) return null;
    }
    const field = Math.floor(tag / 8);
    const wire = tag % 8;
    if (field <= 0 || field > 100000) return null;
    if (wire === 0) {
      let val = 0;
      let s = 0;
      let big = null;
      while (pos < len) {
        b = buf[pos++];
        if (s < 49) {
          val += (b & 0x7f) * (2 ** s);
        } else {
          if (big === null) big = BigInt(val);
          big |= BigInt(b & 0x7f) << BigInt(s);
        }
        if ((b & 0x80) === 0) break;
        s += 7;
        if (s > 70) return null;
      }
      out.push({ f: field, w: 0, v: big !== null ? Number(big) : val });
    } else if (wire === 1) {
      if (pos + 8 > len) return null;
      pos += 8;
      out.push({ f: field, w: 1 });
    } else if (wire === 2) {
      let l = 0;
      let s = 0;
      while (pos < len) {
        b = buf[pos++];
        l += (b & 0x7f) * (2 ** s);
        if ((b & 0x80) === 0) break;
        s += 7;
        if (s > 35) return null;
      }
      if (l < 0 || pos + l > len) return null;
      const slice = buf.subarray(pos, pos + l);
      pos += l;
      out.push({ f: field, w: 2, raw: slice });
    } else if (wire === 5) {
      if (pos + 4 > len) return null;
      pos += 4;
      out.push({ f: field, w: 5 });
    } else {
      return null;
    }
  }
  return out;
}

function decodePackedVarints(buf) {
  const out = [];
  let pos = 0;
  while (pos < buf.length) {
    let val = 0;
    let s = 0;
    while (pos < buf.length) {
      const b = buf[pos++];
      val += (b & 0x7f) * (2 ** s);
      if ((b & 0x80) === 0) break;
      s += 7;
      if (s > 35) return out;
    }
    out.push(val);
  }
  return out;
}

function isPrintableAscii(buf) {
  if (!buf || buf.length === 0) return false;
  for (let i = 0; i < buf.length; i++) {
    const c = buf[i];
    if (c < 32 || c > 126) return false;
  }
  return true;
}

function formatModelName(raw) {
  if (!raw) return '未知模型';
  const s = String(raw).trim();
  const lower = s.toLowerCase();
  if (lower.includes('gemini-4-neon') || lower.includes('m532')) return 'Gemini 4 Neon';
  if (lower.includes('gemini-4-carbon')) return 'Gemini 4 Carbon';
  if (lower.includes('gemini-4')) {
    return s.split('-').map(p => p ? p[0].toUpperCase() + p.slice(1) : '').join(' ');
  }
  if (lower.includes('gemini')) {
    return s.replace(/^models\//i, '').split(/[-_]/).map(p => p ? p[0].toUpperCase() + p.slice(1) : '').join(' ');
  }
  if (lower.includes('claude')) {
    return s.split(/[-_]/).map(p => p ? p[0].toUpperCase() + p.slice(1) : '').join(' ');
  }
  if (lower.includes('gpt') || /^o[134]/.test(lower)) {
    return s.toUpperCase().replace(/_/g, '-');
  }
  return s;
}

function resolveModelPool(raw) {
  const lower = String(raw || '').toLowerCase();
  if (lower.includes('gemini') || lower.includes('model_placeholder') || lower.includes('gemma')) {
    return 'Gemini';
  }
  if (lower.includes('claude') || lower.includes('gpt') || lower.includes('openai') || /^o[134]/.test(lower)) {
    return 'Claude & GPT';
  }
  return '其他模型';
}

function formatLocalDate(epochMs) {
  const d = new Date(epochMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function extractProjectName(workspaceUris, projectId) {
  if (workspaceUris && workspaceUris.trim()) {
    const first = workspaceUris.split(/[\s,;]+/).find(Boolean) || '';
    try {
      const cleaned = decodeURIComponent(first.replace(/^file:\/+/i, ''));
      const parts = cleaned.split(/[\\/]/).filter(Boolean);
      if (parts.length > 0) return parts[parts.length - 1];
    } catch {
      // fall through
    }
  }
  if (projectId && projectId !== 'outside-of-project') {
    return projectId;
  }
  return '未关联项目';
}

function loadConversationSummaries(baseDir) {
  const summaryMap = new Map();
  const summaryDbPath = path.join(baseDir, 'conversation_summaries.db');
  if (!fs.existsSync(summaryDbPath)) return summaryMap;

  let db;
  try {
    db = openReadOnly(summaryDbPath);
    const rows = db.prepare(`
      SELECT
        conversation_id,
        title,
        step_count,
        last_modified_time,
        workspace_uris,
        project_id,
        agent_name,
        parent_conversation_id,
        nesting_depth,
        last_user_input_time
      FROM conversation_summaries
    `).all();
    for (const r of rows) {
      const lastModMs = r.last_modified_time ? Date.parse(r.last_modified_time) : 0;
      summaryMap.set(r.conversation_id, {
        id: r.conversation_id,
        title: (r.title || '').trim() || `会话 ${r.conversation_id.slice(0, 8)}`,
        stepCount: Number(r.step_count || 0),
        lastModifiedMs: Number.isFinite(lastModMs) ? lastModMs : 0,
        project: extractProjectName(r.workspace_uris, r.project_id),
        hasProject: Boolean((r.workspace_uris && r.workspace_uris.trim()) || (r.project_id && r.project_id !== 'outside-of-project')),
        agentName: r.agent_name || '',
        parentId: r.parent_conversation_id || '',
        nestingDepth: Number(r.nesting_depth || 0)
      });
    }
    try {
      const parents = db.prepare('SELECT conversation_id, parent_id FROM conversation_parents').all();
      for (const p of parents) {
        const cur = summaryMap.get(p.conversation_id);
        if (cur && !cur.parentId) {
          cur.parentId = p.parent_id;
          if (cur.nestingDepth === 0) cur.nestingDepth = 1;
        }
      }
    } catch {
      // optional
    }
  } catch {
    // ignore
  } finally {
    try { db?.close(); } catch {}
  }
  return summaryMap;
}

const PLAN_TOOLS = new Set(['update_steps', 'update_focus', 'ask_question']);
const SUBAGENT_TOOLS = new Set(['invoke_subagent', 'define_subagent', 'manage_subagents', 'send_message', 'swarm']);

function classifyScenario({ isSubagentConv, stepInfos }) {
  if (isSubagentConv) return 'subagent';
  if (!stepInfos || stepInfos.length === 0) return 'compression';

  let hasSubtrajectory = false;
  let hasSubagentTool = false;
  let hasGeneralTool = false;
  let hasPlanTool = false;

  for (const s of stepInfos) {
    if (!s) continue;
    if (s.sub) hasSubtrajectory = true;
    if (s.tool) {
      if (SUBAGENT_TOOLS.has(s.tool)) hasSubagentTool = true;
      else if (PLAN_TOOLS.has(s.tool)) hasPlanTool = true;
      else hasGeneralTool = true;
    } else if (s.type === 132) {
      hasGeneralTool = true;
    }
  }

  if (hasSubtrajectory || hasSubagentTool) return 'subagent';
  if (hasGeneralTool) return 'tool';
  if (hasPlanTool) return 'planning';
  return 'chat';
}

function parseConversationDb(filePath, convId, summary, fileStat) {
  const events = [];
  let db;
  try {
    db = openReadOnly(filePath);
    const hasGen = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='gen_metadata'").get();
    if (!hasGen) return events;

    const stepMap = new Map();
    let fallbackTsMs = summary?.lastModifiedMs || fileStat.mtimeMs;
    try {
      const sRows = db.prepare('SELECT idx, step_type, has_subtrajectory, metadata FROM steps').all();
      for (const s of sRows) {
        let tsMs = 0;
        let tool = '';
        if (s.metadata) {
          const p = decodeProto(Buffer.from(s.metadata));
          if (p) {
            const f1 = p.find(x => x.f === 1 && x.w === 2);
            if (f1) {
              const tsFields = decodeProto(f1.raw);
              const sec = tsFields?.find(x => x.f === 1 && x.w === 0)?.v;
              if (sec && sec > 1_000_000_000) tsMs = sec * 1000;
            }
            const f4 = p.find(x => x.f === 4 && x.w === 2);
            if (f4) {
              const toolFields = decodeProto(f4.raw);
              const nameField = toolFields?.find(x => x.f === 2 && x.w === 2);
              if (nameField && isPrintableAscii(nameField.raw)) {
                tool = nameField.raw.toString('utf8');
              }
            }
          }
        }
        if (tsMs > 0) fallbackTsMs = tsMs;
        stepMap.set(s.idx, {
          type: Number(s.step_type || 0),
          sub: Boolean(s.has_subtrajectory),
          tsMs,
          tool
        });
      }
    } catch {
      // optional
    }

    const isSubagentConv = Boolean(summary && (summary.nestingDepth > 0 || summary.parentId));
    const gRows = db.prepare('SELECT idx, data FROM gen_metadata ORDER BY idx').all();
    let lastKnownTsMs = fallbackTsMs;

    for (const r of gRows) {
      if (!r.data) continue;
      const top = decodeProto(Buffer.from(r.data));
      if (!top) continue;

      const f1Entry = top.find(x => x.f === 1 && x.w === 2);
      if (!f1Entry) continue;
      const f1 = decodeProto(f1Entry.raw);
      if (!f1) continue;

      const usageEntry = f1.find(x => x.f === 4 && x.w === 2);
      if (!usageEntry) continue;
      const usageFields = decodeProto(usageEntry.raw);
      if (!usageFields) continue;

      const uMap = new Map();
      for (const u of usageFields) {
        if (u.w === 0) uMap.set(u.f, u.v);
      }

      const uncachedInput = Number(uMap.get(2) || 0);
      const output = Number(uMap.get(3) || 0);
      const cacheWrite = Number(uMap.get(4) || 0);
      const cacheRead = Number(uMap.get(5) || 0);
      const thinking = Number(uMap.get(9) || 0);
      const response = Number(uMap.get(10) || 0);

      if (uncachedInput === 0 && output === 0 && cacheRead === 0 && cacheWrite === 0) continue;

      const modelStrEntry = f1.find(x => x.f === 19 && x.w === 2);
      const modelEnum = f1.find(x => x.f === 3 && x.w === 0)?.v ?? uMap.get(1) ?? 0;
      let modelRaw = '';
      if (modelStrEntry && isPrintableAscii(modelStrEntry.raw)) {
        modelRaw = modelStrEntry.raw.toString('utf8');
      } else if (MODEL_ENUM_MAP[modelEnum]) {
        modelRaw = MODEL_ENUM_MAP[modelEnum];
      } else if (modelEnum) {
        modelRaw = `model-${modelEnum}`;
      } else {
        modelRaw = 'unknown';
      }

      let ttftMs = 0;
      const ttftEntry = f1.find(x => x.f === 11 && x.w === 2);
      if (ttftEntry) {
        const dFields = decodeProto(ttftEntry.raw);
        const sec = dFields?.find(x => x.f === 1 && x.w === 0)?.v || 0;
        const nanos = dFields?.find(x => x.f === 2 && x.w === 0)?.v || 0;
        ttftMs = Math.round(sec * 1000 + nanos / 1e6);
      }

      let streamingMs = 0;
      const streamEntry = f1.find(x => x.f === 12 && x.w === 2);
      if (streamEntry) {
        const tFields = decodeProto(streamEntry.raw);
        const sec = tFields?.find(x => x.f === 1 && x.w === 0)?.v || 0;
        const nanos = tFields?.find(x => x.f === 2 && x.w === 0)?.v || 0;
        streamingMs = Math.round(sec * 1000 + nanos / 1e6);
      }
      const durationMs = ttftMs + streamingMs;

      const f2Entry = top.find(x => x.f === 2 && x.w === 2);
      const stepIndices = f2Entry ? decodePackedVarints(f2Entry.raw) : [];
      const stepInfos = stepIndices.map(i => stepMap.get(i)).filter(Boolean);
      const tools = Array.from(new Set(stepInfos.map(s => s.tool).filter(Boolean)));

      let tsMs = 0;
      for (const si of stepInfos) {
        if (si.tsMs > 0) {
          tsMs = si.tsMs;
          break;
        }
      }
      if (tsMs === 0) tsMs = lastKnownTsMs || fileStat.mtimeMs;
      lastKnownTsMs = tsMs;

      const scenario = classifyScenario({ isSubagentConv, stepInfos });

      events.push({
        tsMs,
        day: formatLocalDate(tsMs),
        modelRaw,
        model: formatModelName(modelRaw),
        pool: resolveModelPool(modelRaw),
        scenario,
        tools,
        uncachedInput,
        cacheRead,
        cacheWrite,
        output,
        thinking,
        response,
        durationMs,
        ttftMs
      });
    }
  } catch {
    // ignore
  } finally {
    try { db?.close(); } catch {}
  }
  return events;
}

export function collectTokenAnalytics({ baseDir = DEFAULT_BASE_DIR, forceRefresh = false } = {}) {
  const t0 = performance.now();
  if (forceRefresh) {
    dbCache.clear();
  }

  const pricing = loadPricingConfig();
  const summaries = loadConversationSummaries(baseDir);
  const convDir = path.join(baseDir, 'conversations');

  let dbFiles = [];
  if (fs.existsSync(convDir)) {
    dbFiles = fs.readdirSync(convDir).filter(f => f.endsWith('.db'));
  }

  const seenFiles = new Set();
  const dayIndex = new Map();
  const days = [];
  const modelIndex = new Map();
  const models = [];
  const poolIndex = new Map();
  const pools = [];
  const scenarioOrder = ['tool', 'chat', 'subagent', 'planning', 'compression'];
  const scenarioIndex = new Map(scenarioOrder.map((s, i) => [s, i]));
  const convIndex = new Map();
  const conversations = [];

  function getIdx(map, arr, key, factory) {
    let i = map.get(key);
    if (i === undefined) {
      i = arr.length;
      map.set(key, i);
      arr.push(factory ? factory(key) : key);
    }
    return i;
  }

  const buckets = new Map();
  const hourlyMap = new Map();
  let parsedDbCount = 0;
  let totalCalls = 0;

  const nowMs = Date.now();
  const weights = { uncached: 1.0, cacheRead: 0.1, cacheWrite: 1.25, output: 5.0 };

  for (const fileName of dbFiles) {
    seenFiles.add(fileName);
    const fullPath = path.join(convDir, fileName);
    const convId = fileName.slice(0, -3);
    let stat;
    try {
      stat = fs.statSync(fullPath);
    } catch {
      continue;
    }

    let walMtimeMs = 0;
    let walSize = 0;
    const walPath = fullPath + '-wal';
    try {
      const ws = fs.statSync(walPath);
      walMtimeMs = ws.mtimeMs;
      walSize = ws.size;
    } catch {
      // no wal
    }

    const summary = summaries.get(convId) || null;
    const cached = dbCache.get(fileName);
    let events;
    if (
      cached &&
      cached.mtimeMs === stat.mtimeMs &&
      cached.size === stat.size &&
      cached.walMtimeMs === walMtimeMs &&
      cached.walSize === walSize
    ) {
      events = cached.events;
    } else {
      events = parseConversationDb(fullPath, convId, summary, stat);
      dbCache.set(fileName, {
        mtimeMs: stat.mtimeMs,
        size: stat.size,
        walMtimeMs,
        walSize,
        events
      });
    }

    parsedDbCount++;
    if (events.length === 0) continue;

    const cIdx = getIdx(convIndex, conversations, convId, () => ({
      id: convId,
      title: summary?.title || `会话 ${convId.slice(0, 8)}`,
      project: summary?.project || '未关联项目',
      hasProject: Boolean(summary?.hasProject),
      isSubagent: Boolean(summary && (summary.nestingDepth > 0 || summary.parentId)),
      parentId: summary?.parentId || '',
      lastTs: summary?.lastModifiedMs || stat.mtimeMs
    }));

    for (const ev of events) {
      totalCalls++;
      const dIdx = getIdx(dayIndex, days, ev.day);
      const mIdx = getIdx(modelIndex, models, ev.model);
      const pIdx = getIdx(poolIndex, pools, ev.pool);
      const sIdx = scenarioIndex.get(ev.scenario) ?? 1;

      if (ev.tsMs > conversations[cIdx].lastTs) {
        conversations[cIdx].lastTs = ev.tsMs;
      }

      const bKey = `${dIdx}|${mIdx}|${pIdx}|${sIdx}|${cIdx}`;
      let b = buckets.get(bKey);
      if (!b) {
        b = [dIdx, mIdx, pIdx, sIdx, cIdx, 0, 0, 0, 0, 0, 0, 0];
        buckets.set(bKey, b);
      }
      b[5] += 1;
      b[6] += ev.uncachedInput;
      b[7] += ev.cacheRead;
      b[8] += ev.cacheWrite;
      b[9] += ev.output;
      b[10] += ev.thinking;
      b[11] += ev.durationMs;

      const hour = new Date(ev.tsMs).getHours();
      const hKey = `${dIdx}|${hour}|${mIdx}|${pIdx}|${sIdx}`;
      let hb = hourlyMap.get(hKey);
      if (!hb) {
        hb = [dIdx, hour, mIdx, pIdx, sIdx, 0, 0, 0, 0, 0];
        hourlyMap.set(hKey, hb);
      }
      hb[5] += 1;
      hb[6] += ev.uncachedInput;
      hb[7] += ev.cacheRead;
      hb[8] += ev.cacheWrite;
      hb[9] += ev.output;
    }
  }

  for (const key of dbCache.keys()) {
    if (!seenFiles.has(key)) dbCache.delete(key);
  }

  let hourlyBuckets = Array.from(hourlyMap.values());
  if (hourlyBuckets.length > 4000) {
    const cutoff90dStr = formatLocalDate(nowMs - 90 * 86400_000);
    hourlyBuckets = hourlyBuckets.filter(hb => days[hb[0]] >= cutoff90dStr);
  }

  const elapsedMs = Number((performance.now() - t0).toFixed(2));
  const today = formatLocalDate(nowMs);

  return {
    meta: {
      parsedDbCount,
      totalDbCount: dbFiles.length,
      totalCalls,
      elapsedMs,
      today,
      nowMs,
      generatedAt: new Date(nowMs).toISOString(),
      reportsDir: path.join(getPluginDataDir(), 'reports'),
      weights
    },
    pricing,
    dims: {
      days,
      models,
      pools,
      scenarios: scenarioOrder,
      conversations
    },
    buckets: Array.from(buckets.values()),
    hourlyBuckets
  };
}

function formatLocalTime(epochMs) {
  const d = new Date(epochMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function getSessionTurns({ conversationId, baseDir = DEFAULT_BASE_DIR } = {}) {
  const convId = String(conversationId || '').trim();
  if (!/^[a-zA-Z0-9_-]{4,128}$/.test(convId)) {
    return { error: '无效会话 ID' };
  }
  const fullPath = path.join(baseDir, 'conversations', `${convId}.db`);
  if (!fs.existsSync(fullPath)) {
    return { error: '未找到本地会话数据库' };
  }

  let stat;
  try {
    stat = fs.statSync(fullPath);
  } catch {
    return { error: '无法读取会话文件状态' };
  }

  const summaries = loadConversationSummaries(baseDir);
  const summary = summaries.get(convId) || null;
  const pricing = loadPricingConfig();
  const events = parseConversationDb(fullPath, convId, summary, stat);

  let totalTokens = 0;
  let uncachedInput = 0;
  let cacheRead = 0;
  let cacheWrite = 0;
  let output = 0;
  let thinking = 0;
  let durationSum = 0;
  let ttftSum = 0;
  let ttftCount = 0;
  let totalCostUsd = 0;

  const turns = events.map((ev, idx) => {
    const turnIn = ev.uncachedInput + ev.cacheRead + ev.cacheWrite;
    const turnTotal = turnIn + ev.output;
    const turnCacheRate = turnIn > 0 ? (ev.cacheRead / turnIn) * 100 : 0;
    const rate = resolveModelRate(ev.model, pricing.rates);
    const costUsd = (
      ev.uncachedInput * rate.input +
      ev.cacheRead * rate.cacheRead +
      ev.cacheWrite * rate.cacheWrite +
      ev.output * rate.output
    ) / 1e6;

    totalTokens += turnTotal;
    uncachedInput += ev.uncachedInput;
    cacheRead += ev.cacheRead;
    cacheWrite += ev.cacheWrite;
    output += ev.output;
    thinking += ev.thinking;
    durationSum += ev.durationMs;
    if (ev.ttftMs > 0) {
      ttftSum += ev.ttftMs;
      ttftCount += 1;
    }
    totalCostUsd += costUsd;

    return {
      turn: idx + 1,
      tsMs: ev.tsMs,
      timeLabel: formatLocalTime(ev.tsMs),
      day: ev.day,
      model: ev.model,
      pool: ev.pool,
      scenario: ev.scenario,
      tools: ev.tools || [],
      uncachedInput: ev.uncachedInput,
      cacheRead: ev.cacheRead,
      cacheWrite: ev.cacheWrite,
      output: ev.output,
      thinking: ev.thinking,
      totalTokens: turnTotal,
      cacheRate: Number(turnCacheRate.toFixed(1)),
      durationMs: ev.durationMs,
      ttftMs: ev.ttftMs || 0,
      costUsd
    };
  });

  const totalInput = uncachedInput + cacheRead + cacheWrite;
  const cacheRate = totalInput > 0 ? Number(((cacheRead / totalInput) * 100).toFixed(1)) : 0;

  return {
    conversationId: convId,
    title: summary?.title || `会话 ${convId.slice(0, 8)}`,
    project: summary?.project || '未关联项目',
    isSubagent: Boolean(summary && (summary.nestingDepth > 0 || summary.parentId)),
    summary: {
      turns: turns.length,
      totalTokens,
      uncachedInput,
      cacheRead,
      cacheWrite,
      output,
      thinking,
      cacheRate,
      avgDurationMs: turns.length > 0 ? Math.round(durationSum / turns.length) : 0,
      avgTtftMs: ttftCount > 0 ? Math.round(ttftSum / ttftCount) : 0,
      totalCostUsd
    },
    turns
  };
}

export function summarizeForText(data, range = 'all') {
  const { meta, dims, buckets, pricing } = data;
  const todayDate = new Date(meta.today + 'T00:00:00');
  const rangeDays = range === 'today' ? 1 : range === '7d' ? 7 : range === '30d' ? 30 : range === '90d' ? 90 : 0;

  let calls = 0, uncached = 0, cacheRead = 0, cacheWrite = 0, output = 0, thinking = 0;
  let totalCostUsd = 0;
  let cacheSavedUsd = 0;
  const modelTotals = new Map();

  for (const b of buckets) {
    const dayStr = dims.days[b[0]];
    if (rangeDays > 0) {
      const diffDays = Math.floor((todayDate - new Date(dayStr + 'T00:00:00')) / 86400000);
      if (diffDays < 0 || diffDays >= rangeDays) continue;
    }
    const tot = b[6] + b[7] + b[8] + b[9];
    calls += b[5];
    uncached += b[6];
    cacheRead += b[7];
    cacheWrite += b[8];
    output += b[9];
    thinking += b[10];
    const mName = dims.models[b[1]];
    modelTotals.set(mName, (modelTotals.get(mName) || 0) + tot);

    const rate = resolveModelRate(mName, pricing.rates);
    totalCostUsd +=
      (b[6] * rate.input + b[7] * rate.cacheRead + b[8] * rate.cacheWrite + b[9] * rate.output) / 1e6;
    cacheSavedUsd += (b[7] * Math.max(0, rate.input - rate.cacheRead)) / 1e6;
  }

  const totalInput = uncached + cacheRead + cacheWrite;
  const totalTokens = totalInput + output;
  const cacheRate = totalInput > 0 ? ((cacheRead / totalInput) * 100).toFixed(1) : '0.0';
  const topModel = [...modelTotals.entries()].sort((a, b) => b[1] - a[1])[0];

  const fmt = n => n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(n);
  const rangeLabel = { today: '今日', '7d': '近7天', '30d': '近30天', '90d': '近90天', all: '全部' }[range] || '全部';
  const costStr = pricing.currency === 'CNY'
    ? `¥${(totalCostUsd * pricing.usdToCny).toFixed(2)}（$${totalCostUsd.toFixed(2)}）`
    : `$${totalCostUsd.toFixed(2)}（¥${(totalCostUsd * pricing.usdToCny).toFixed(2)}）`;
  const savedStr = pricing.currency === 'CNY'
    ? `¥${(cacheSavedUsd * pricing.usdToCny).toFixed(2)}`
    : `$${cacheSavedUsd.toFixed(2)}`;

  return [
    `【赛博 Token 消耗分析 · ${rangeLabel}】`,
    `扫描会话库: ${meta.parsedDbCount}/${meta.totalDbCount} · 耗时 ${meta.elapsedMs}ms`,
    `总消耗: ${fmt(totalTokens)} Tokens（新入 ${fmt(uncached)} · 缓读 ${fmt(cacheRead)} · 输出 ${fmt(output)} · 思考 ${fmt(thinking)}）`,
    `API 参考费用: ${costStr} · 缓存已节省 ${savedStr}`,
    `调用次数: ${calls} 次 · 平均缓存命中率: ${cacheRate}%`,
    topModel ? `主力模型: ${topModel[0]}（${fmt(topModel[1])} Tokens）` : '暂无模型调用记录'
  ].join('\n');
}
