import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_PATH = path.resolve(__dirname, '..', 'dist', 'server.mjs');

const proc = spawn(process.execPath, ['--no-warnings', SERVER_PATH], {
  stdio: ['pipe', 'pipe', 'pipe']
});

let buf = '';
const pending = new Map();

proc.stdout.on('data', chunk => {
  buf += chunk.toString('utf8');
  let idx;
  while ((idx = buf.indexOf('\n')) !== -1) {
    const line = buf.slice(0, idx).trim();
    buf = buf.slice(idx + 1);
    if (!line) continue;
    try {
      const msg = JSON.parse(line);
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
    } catch (e) {
      console.error('Non-JSON stdout:', line);
    }
  }
});

proc.stderr.on('data', d => process.stderr.write('[stderr] ' + d.toString()));

function send(id, method, params = {}) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for ${method}`)), 10000);
    pending.set(id, (msg) => {
      clearTimeout(timer);
      resolve(msg);
    });
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
}

try {
  const initRes = await send(1, 'initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'verify', version: '1.0.0' }
  });
  console.log('1. initialize:', initRes.result?.serverInfo, 'caps:', Object.keys(initRes.result?.capabilities || {}));
  proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

  const toolsRes = await send(2, 'tools/list');
  console.log('2. tools/list:', JSON.stringify(toolsRes.result?.tools?.map(t => ({
    name: t.name,
    title: t.title,
    meta: t._meta
  })), null, 2));

  const resList = await send(3, 'resources/list');
  console.log('3. resources/list:', JSON.stringify(resList.result?.resources, null, 2));

  const resRead = await send(4, 'resources/read', { uri: 'ui://cyber-token-analytics/dashboard.html' });
  const item = resRead.result?.contents?.[0];
  console.log('4. resources/read:', {
    uri: item?.uri,
    mimeType: item?.mimeType,
    bytes: item?.text ? Buffer.byteLength(item.text) : 0,
    hasDocType: item?.text?.startsWith('<!DOCTYPE html>')
  });

  const callRes = await send(5, 'tools/call', { name: 'open_token_analytics', arguments: {} });
  const sc = callRes.result?.structuredContent;
  console.log('5. tools/call open_token_analytics:');
  console.log('   content:', callRes.result?.content?.[0]?.text);
  console.log('   meta:', sc?.analytics?.meta);
  console.log('   uiPrefs:', sc?.analytics?.pricing?.uiPrefs);
  console.log('   dims:', {
    days: sc?.analytics?.dims?.days?.length,
    models: sc?.analytics?.dims?.models,
    pools: sc?.analytics?.dims?.pools,
    conversations: sc?.analytics?.dims?.conversations?.length,
    buckets: sc?.analytics?.buckets?.length,
    hourlyBuckets: sc?.analytics?.hourlyBuckets?.length,
    payloadBytes: Buffer.byteLength(JSON.stringify(sc || {}))
  });

  const firstConv = sc?.analytics?.dims?.conversations?.[0];
  if (firstConv?.id) {
    const turnsRes = await send(6, 'tools/call', {
      name: 'get_session_turns',
      arguments: { conversationId: firstConv.id }
    });
    const ts = turnsRes.result?.structuredContent;
    console.log('6. tools/call get_session_turns:', {
      title: ts?.title,
      summary: ts?.summary,
      sampleTurn: ts?.turns?.[0]
    });
  }
} finally {
  proc.kill();
}
