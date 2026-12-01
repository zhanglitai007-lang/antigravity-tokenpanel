import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SERVER_PATH = path.join(ROOT, 'dist', 'server.mjs');

let tempDataDir;
let proc;
let buf = '';
let nextId = 1;
const pending = new Map();

function send(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Timeout waiting for ${method}`));
    }, 10000);
    pending.set(id, (msg) => {
      clearTimeout(timer);
      resolve(msg);
    });
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
}

before(async () => {
  tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'atp-test-'));
  proc = spawn(process.execPath, ['--no-warnings', SERVER_PATH], {
    stdio: ['pipe', 'pipe', 'pipe'],
    env: {
      ...process.env,
      CYBER_TOKEN_DATA_DIR: tempDataDir
    }
  });

  proc.stdout.on('data', (chunk) => {
    buf += chunk.toString('utf8');
    let idx;
    while ((idx = buf.indexOf('\n')) !== -1) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      if (msg.id && pending.has(msg.id)) {
        const resolve = pending.get(msg.id);
        pending.delete(msg.id);
        resolve(msg);
      }
    }
  });

  const initRes = await send('initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'node-test', version: '1.1.0' }
  });
  assert.equal(initRes.result?.serverInfo?.name, 'cyber-token-analytics');
  assert.equal(initRes.result?.serverInfo?.version, '1.1.0');
  assert.ok(initRes.result?.capabilities?.tools);
  assert.ok(initRes.result?.capabilities?.resources);
  proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
});

after(() => {
  if (proc && !proc.killed) {
    proc.kill();
  }
  if (tempDataDir) {
    fs.rmSync(tempDataDir, { recursive: true, force: true });
  }
});

test('tools/list declares all 5 tools with complete boolean annotations', async () => {
  const res = await send('tools/list');
  const tools = res.result?.tools || [];
  assert.equal(tools.length, 5);

  const expected = {
    open_token_analytics: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    refresh_token_analytics: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    save_pricing_config: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    get_session_turns: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    export_token_report: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
  };

  for (const [name, expectedHints] of Object.entries(expected)) {
    const tool = tools.find((t) => t.name === name);
    assert.ok(tool, `Missing tool ${name}`);
    assert.deepEqual(tool.annotations, expectedHints, `Annotations mismatch for ${name}`);
  }
});

test('resources/list and resources/read serve dashboard HTML', async () => {
  const listRes = await send('resources/list');
  const resources = listRes.result?.resources || [];
  const dashboard = resources.find((r) => r.uri === 'ui://cyber-token-analytics/dashboard.html');
  assert.ok(dashboard);
  assert.equal(dashboard.mimeType, 'text/html;profile=mcp-app');

  const readRes = await send('resources/read', { uri: 'ui://cyber-token-analytics/dashboard.html' });
  const content = readRes.result?.contents?.[0];
  assert.equal(content?.uri, 'ui://cyber-token-analytics/dashboard.html');
  assert.equal(content?.mimeType, 'text/html;profile=mcp-app');
  assert.ok(content?.text?.startsWith('<!DOCTYPE html>'));
});

test('open_token_analytics and refresh_token_analytics return valid analytics structure', async () => {
  const openRes = await send('tools/call', {
    name: 'open_token_analytics',
    arguments: { range: '7d', metric: 'total' }
  });
  const sc = openRes.result?.structuredContent;
  assert.equal(sc?.initialRange, '7d');
  assert.equal(sc?.initialMetric, 'total');
  assert.ok(sc?.analytics?.meta);
  assert.ok(Array.isArray(sc?.analytics?.buckets));

  const refreshRes = await send('tools/call', {
    name: 'refresh_token_analytics',
    arguments: { forceRefresh: false }
  });
  assert.equal(refreshRes.result?.content?.[0]?.text, 'ok');
  assert.ok(refreshRes.result?.structuredContent?.analytics?.meta);
});

test('save_pricing_config persists pricing, lang, and dailyBudgetUsd inside CYBER_TOKEN_DATA_DIR', async () => {
  const res = await send('tools/call', {
    name: 'save_pricing_config',
    arguments: {
      currency: 'USD',
      usdToCny: 7.15,
      monthlySubUsd: 30,
      uiPrefs: { autoRefreshSec: 30, lang: 'en', dailyBudgetUsd: 12.5 }
    }
  });
  const pricing = res.result?.structuredContent?.pricing;
  assert.equal(pricing?.currency, 'USD');
  assert.equal(pricing?.usdToCny, 7.15);
  assert.equal(pricing?.monthlySubUsd, 30);
  assert.equal(pricing?.uiPrefs?.autoRefreshSec, 30);
  assert.equal(pricing?.uiPrefs?.lang, 'en');
  assert.equal(pricing?.uiPrefs?.dailyBudgetUsd, 12.5);

  const savedFile = path.join(tempDataDir, 'pricing.json');
  assert.ok(fs.existsSync(savedFile));
  const diskJson = JSON.parse(fs.readFileSync(savedFile, 'utf8'));
  assert.equal(diskJson.uiPrefs.lang, 'en');
  assert.equal(diskJson.uiPrefs.dailyBudgetUsd, 12.5);
});

test('get_session_turns rejects path traversal and handles missing sessions safely', async () => {
  const traversalRes = await send('tools/call', {
    name: 'get_session_turns',
    arguments: { conversationId: '../../etc/passwd' }
  });
  assert.equal(traversalRes.result?.structuredContent?.error, '无效会话 ID');

  const missingRes = await send('tools/call', {
    name: 'get_session_turns',
    arguments: { conversationId: 'nonexistent-session-id-1234' }
  });
  assert.equal(missingRes.result?.structuredContent?.error, '未找到本地会话数据库');
});

test('export_token_report writes sanitized markdown and validates PNG binary exports', async () => {
  const sampleMarkdown = '# Test Report\n\nAll checks ok.';
  const res = await send('tools/call', {
    name: 'export_token_report',
    arguments: {
      format: 'md',
      content: sampleMarkdown,
      label: '../../evil-path'
    }
  });
  const exported = res.result?.structuredContent;
  assert.ok(exported?.filePath);
  const reportsRoot = path.resolve(tempDataDir, 'reports');
  const resolvedOut = path.resolve(exported.filePath);
  assert.ok(resolvedOut.startsWith(reportsRoot + path.sep), 'Export path must stay inside reports directory');
  assert.equal(fs.readFileSync(resolvedOut, 'utf8'), sampleMarkdown);

  // Valid 1x1 PNG data URI
  const valid1x1Png =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const pngRes = await send('tools/call', {
    name: 'export_token_report',
    arguments: {
      format: 'png',
      content: valid1x1Png,
      label: 'poster-test'
    }
  });
  const pngOut = pngRes.result?.structuredContent;
  assert.ok(pngOut?.filePath?.endsWith('.png'));
  const pngBytes = fs.readFileSync(pngOut.filePath);
  assert.deepEqual(
    [...pngBytes.subarray(0, 8)],
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    'Written file must start with PNG magic bytes'
  );

  // Invalid non-PNG payload must be rejected safely
  const badPngRes = await send('tools/call', {
    name: 'export_token_report',
    arguments: {
      format: 'png',
      content: 'not-a-valid-png',
      label: 'bad-poster'
    }
  });
  assert.equal(badPngRes.result?.isError, true);
});
