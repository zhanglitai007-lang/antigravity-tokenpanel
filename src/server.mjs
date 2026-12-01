import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  collectTokenAnalytics,
  exportReportToDisk,
  getSessionTurns,
  savePricingConfig,
  summarizeForText
} from './analytics.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DASHBOARD_HTML_PATH = process.env.CYBER_TOKEN_HTML || path.resolve(__dirname, 'dashboard.html');
const APP_URI = 'ui://cyber-token-analytics/dashboard.html';

const server = new McpServer({
  name: 'cyber-token-analytics',
  version: '1.1.0'
});

server.registerResource(
  'cyber-token-dashboard',
  APP_URI,
  {
    title: '赛博 Token 消耗分析看板',
    description: '高质感赛博风格 Antigravity 全中文 Token 消耗分析、API 费用计算、多维透视表与报告导出交互看板',
    mimeType: 'text/html;profile=mcp-app',
    _meta: {
      ui: {
        prefersBorder: false
      }
    }
  },
  async () => {
    const html = fs.readFileSync(DASHBOARD_HTML_PATH, 'utf8');
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: 'text/html;profile=mcp-app',
          text: html
        }
      ]
    };
  }
);

server.registerTool(
  'open_token_analytics',
  {
    title: 'TOKEN 消耗查询',
    description: '打开赛博风格 TOKEN 消耗查询看板，支持本机会话 Token 归因、API 费用与缓存节省计算、26 周贡献热力图、多维数据透视表与统计报告导出。',
    inputSchema: {
      range: z.enum(['today', '7d', '30d', '90d', 'all']).optional().describe('默认时间窗口（today/7d/30d/90d/all）'),
      metric: z.enum(['weighted', 'total', 'net', 'calls']).optional().describe('默认主指标（weighted 加权等效 / total 总 Tokens / net 净新消耗 / calls 调用次数）'),
      forceRefresh: z.boolean().optional().describe('是否强制忽略缓存重新解析全部本地会话库')
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false
    },
    _meta: {
      ui: {
        resourceUri: APP_URI
      },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'global', title: 'TOKEN 消耗查询' },
          { type: 'aux_pane', title: 'TOKEN 消耗查询' }
        ]
      }
    }
  },
  async (args = {}) => {
    const range = args.range || 'all';
    const metric = args.metric || 'weighted';
    const data = collectTokenAnalytics({ forceRefresh: Boolean(args.forceRefresh) });
    const summaryText = summarizeForText(data, range);
    return {
      content: [{ type: 'text', text: summaryText }],
      structuredContent: {
        initialRange: range,
        initialMetric: metric,
        analytics: data
      }
    };
  }
);

server.registerTool(
  'refresh_token_analytics',
  {
    title: '刷新本地 Token 统计数据',
    description: '仅限看板内部调用：实时扫描本机 Antigravity 会话数据库并返回最新归因数据。',
    inputSchema: {
      forceRefresh: z.boolean().optional()
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false
    },
    _meta: {
      ui: {
        visibility: ['app']
      }
    }
  },
  async (args = {}) => {
    const data = collectTokenAnalytics({ forceRefresh: Boolean(args.forceRefresh) });
    return {
      content: [{ type: 'text', text: 'ok' }],
      structuredContent: {
        analytics: data
      }
    };
  }
);

server.registerTool(
  'save_pricing_config',
  {
    title: '保存 API 单价与汇率配置',
    description: '仅限看板内部调用：持久化保存用户的币种、汇率、月订阅参考价与各模型百万 Token 单价。',
    inputSchema: {
      currency: z.enum(['CNY', 'USD']).optional(),
      usdToCny: z.number().positive().optional(),
      monthlySubUsd: z.number().min(0).optional(),
      uiPrefs: z.object({
        autoRefreshSec: z.union([z.literal(0), z.literal(30), z.literal(60)]).optional(),
        alertWarnPct: z.number().min(1).max(99).optional(),
        alertCritPct: z.number().min(1).max(99).optional(),
        lang: z.enum(['zh', 'en']).optional(),
        dailyBudgetUsd: z.number().min(0).max(100000).optional()
      }).optional(),
      quotas: z.object({
        preset: z.enum(['pro', 'ultra', 'custom']).optional(),
        basis: z.enum(['weighted', 'total', 'usd', 'calls']).optional(),
        limit5h: z.number().positive().optional(),
        limit7d: z.number().positive().optional(),
        pools: z.record(z.string(), z.object({
          limit5h: z.number().positive().optional(),
          limit7d: z.number().positive().optional(),
          cal5h: z.object({
            remainPct: z.number().min(0).max(100),
            calibratedAtMs: z.number().positive(),
            resetAtMs: z.number().min(0).optional(),
            windowStartMs: z.number().min(0).optional(),
            fixedUsedAtCal: z.number().min(0).optional()
          }).nullable().optional(),
          cal7d: z.object({
            remainPct: z.number().min(0).max(100),
            calibratedAtMs: z.number().positive(),
            resetAtMs: z.number().min(0).optional(),
            windowStartMs: z.number().min(0).optional(),
            fixedUsedAtCal: z.number().min(0).optional()
          }).nullable().optional()
        })).optional()
      }).optional(),
      rates: z.record(z.string(), z.object({
        input: z.number().min(0),
        cacheRead: z.number().min(0),
        cacheWrite: z.number().min(0),
        output: z.number().min(0)
      })).optional()
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false
    },
    _meta: {
      ui: {
        visibility: ['app']
      }
    }
  },
  async (args = {}) => {
    const pricing = savePricingConfig(args);
    return {
      content: [{ type: 'text', text: 'saved' }],
      structuredContent: { pricing }
    };
  }
);

server.registerTool(
  'get_session_turns',
  {
    title: '获取单会话逐轮明细',
    description: '仅限看板内部调用：读取指定会话的每一轮模型调用 Token 拆分、耗时、首字延迟与工具列表。',
    inputSchema: {
      conversationId: z.string().min(4).max(128)
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false
    },
    _meta: {
      ui: {
        visibility: ['app']
      }
    }
  },
  async (args) => {
    const result = getSessionTurns({ conversationId: args.conversationId });
    return {
      content: [{ type: 'text', text: result.error ? result.error : 'ok' }],
      structuredContent: result
    };
  }
);

server.registerTool(
  'export_token_report',
  {
    title: '导出 Token 统计报告到本机',
    description: '仅限看板内部调用：将 Markdown / CSV / JSON / PNG 统计报告保存到本机插件数据目录。',
    inputSchema: {
      format: z.enum(['md', 'csv', 'json', 'png']),
      content: z.string().min(1).max(20_000_000),
      label: z.string().optional()
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false
    },
    _meta: {
      ui: {
        visibility: ['app']
      }
    }
  },
  async (args) => {
    const result = exportReportToDisk(args);
    return {
      content: [{ type: 'text', text: `已导出至 ${result.filePath}` }],
      structuredContent: result
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('[cyber-token-analytics] Fatal error:', err);
  process.exit(1);
});
