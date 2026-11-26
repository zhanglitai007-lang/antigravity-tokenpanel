import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

fs.mkdirSync(DIST, { recursive: true });

// 1. Bundle UI TypeScript + @modelcontextprotocol/ext-apps into memory
const uiResult = await esbuild.build({
  entryPoints: [path.join(ROOT, 'src', 'ui', 'app.ts')],
  bundle: true,
  minify: true,
  format: 'esm',
  target: ['es2022'],
  write: false
});

const jsCode = uiResult.outputFiles[0].text;
const cssCode = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'styles.css'), 'utf8');
const template = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'template.html'), 'utf8');

const finalHtml = template
  .replace('/*__INLINE_CSS__*/', () => cssCode)
  .replace('/*__INLINE_JS__*/', () => jsCode);

fs.writeFileSync(path.join(DIST, 'dashboard.html'), finalHtml, 'utf8');

// 2. Bundle server entrypoint + third-party deps into dist/server.mjs (zero runtime npm install required)
await esbuild.build({
  entryPoints: [path.join(ROOT, 'src', 'server.mjs')],
  outfile: path.join(DIST, 'server.mjs'),
  bundle: true,
  minify: true,
  format: 'esm',
  platform: 'node',
  target: ['node22'],
  banner: {
    js: "import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);"
  }
});

console.log(`Built dist/dashboard.html (${(Buffer.byteLength(finalHtml) / 1024).toFixed(1)} KB) and dist/server.mjs`);
