#!/usr/bin/env node
/**
 * Ceiling-Taste Engine v0.13.0 (Zero-Dependency Node 20+ & Headless Chrome CLI)
 *
 * Combines a Visual-First Ceiling Aesthetic Engine + REA×CDP Live Decompiler + Continuous Scroll Trajectory + Genre Journey Flow + 3-Tier Design System
 * with OpenGestalt's deterministic Chrome CDP Engineering Floor Gate:
 *   --decompile-live     Extract live CDP Scene Graph (bounds, paintOrder stencils, parallax velocity) + REA listener/V8 execution mechanics
 *   --extract-trajectory Extract continuous 0%->100% pacing wave, phase transitions & materiality [--import-json]
 *   --audit-trajectory   Side-by-side 0%->100% filmstrip, waveform MAE, materiality & archetype audit
 *   --ux-blueprint       Partition task-tool features L1->L2->L3 [--mode greenfield|brownfield]
 *   --flow-blueprint     Design multi-step task journeys & executable walkthrough template
 *   --system-blueprint   Emit 3-tier Primitive->Semantic->Component tokens + dark parity CSS
 *   --story-blueprint    Compile & validate narrative-funnel 1-claim beats, plumb lines, batons & motionContract
 *   --audit-ux           CDP cognitive-load audit & 100% design-lock [--baseline <orig>]
 *   --audit-craft        CDP typography/CJK/writing/iconography & design-token audit
 *   --audit-interaction  CDP hover IxD, modal Trap/Esc/Restore, edge states & mobile 44px audit
 *   --audit-flow         CDP multi-step walkthrough, dead-click, Fitts ID, wayfinding & back-restore audit
 *   --audit-system       CDP semantic token, component variant/disabled/danger, proximity & dark-mode parity audit
 *   --harvest            Harvest diverse references across 6 galleries (--source diverse) + emit picker.html
 *   --pick-refs          Serve interactive browser gallery picker -> saves selection.json
 *   --decompile          Extract spatial skeleton, Mood C color share & craft rules [--live-url <url>]
 *   --decompile-motion   Extract live CDP scroll archetype, fixed chrome, ticker & infinite-loop DNA
 *   --keyframe-board     Score visual keyframes against blueprint + emit 10% ruler & plumb grids
 *   --optical-diff       Compare live HTML render vs target keyframe (2x2 Ghost + Heatmap + Over-framing)
 *   --audit-scroll       Seam-targeted scroll, cross-section plumb-line, anti-PPT & motionContract lock gate
 *   --floor-gate         Run OpenGestalt CDP engineering floor gates (ignoring R_pixel)
 *   --install-skill      Install SKILL.md + scripts cleanly (Windows-safe copyDirSafeSync)
 */

import { execFile, execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { runAuditCraft } from './lib/craft-audit.mjs';
import { runAuditFlow, runFlowBlueprint } from './lib/flow-audit.mjs';
import { buildRedesignBrief } from './lib/hypotheses.mjs';
import { runAuditInteraction } from './lib/interaction-audit.mjs';
import { runDecompileLive } from './lib/rea-decompiler.mjs';
import {
  cleanLiveUrl,
  extractLiveUrlFromMinimalDetailHtml,
  extractLiveUrlFromSaasDetailHtml,
  inferLiveUrlFromFilename,
  interleaveCandidates,
  isShowcaseOrDirectoryCandidate,
  normalizeItemDedupeKeys,
  parseCuratedDesignHtml,
  parseDarkDesignHtml,
  parseDeadSimpleSitesHtml,
  parseHttpsterHtml,
  parseSaasLandingPosts,
  serveReferencePicker,
  writePickerAssets,
} from './lib/ref-picker.mjs';
import { runAuditSystem, runSystemBlueprint } from './lib/system-audit.mjs';
import { runAuditTrajectory, runExtractTrajectory } from './lib/trajectory-audit.mjs';

const execFileAsync = promisify(execFile);

const argv = process.argv.slice(2);

function getFlag(name, fallback = null) {
  const idx = argv.indexOf(name);
  if (idx === -1) return fallback;
  const next = argv[idx + 1];
  if (!next || next.startsWith('--')) return fallback;
  return next;
}

function hasFlag(name) {
  return argv.includes(name);
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyDirSafeSync(src, dst) {
  const st = fs.lstatSync(src);
  if (st.isSymbolicLink()) {
    const target = fs.readlinkSync(src);
    fs.symlinkSync(target, dst);
    return;
  }
  if (st.isDirectory()) {
    fs.mkdirSync(dst, { recursive: true });
    for (const ent of fs.readdirSync(src)) {
      copyDirSafeSync(path.join(src, ent), path.join(dst, ent));
    }
    return;
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);

  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch {}
  }

  // Fallback: Playwright Chromium cache on Windows/macOS/Linux
  const pwRoot = path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright');
  try {
    if (fs.existsSync(pwRoot)) {
      const dirs = fs.readdirSync(pwRoot).filter((d) => d.startsWith('chromium-')).sort().reverse();
      for (const d of dirs) {
        const exe = path.join(pwRoot, d, 'chrome-win64', 'chrome.exe');
        if (fs.existsSync(exe)) return exe;
      }
    }
  } catch {}
  throw new Error('Headless Chrome/Edge not found. Set CHROME_PATH or install Chrome.');
}

function findOpenGestaltCli() {
  const candidates = [
    process.env.OPENGESTALT_CLI,
    path.join(import.meta.dirname, 'vendor', 'opengestalt-floor', 'gestalt-rl.mjs'),
    path.join(os.homedir(), '.gemini', 'config', 'skills', 'gestalt-send', 'scripts', 'gestalt-rl.mjs'),
    path.resolve(import.meta.dirname, '..', '..', 'opengestalt', 'skills', 'gestalt-send', 'scripts', 'gestalt-rl.mjs'),
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return path.resolve(c);
  }
  throw new Error('OpenGestalt CLI (gestalt-rl.mjs) not found.');
}

function mimeForExt(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.svg') return 'image/svg+xml';
  return 'image/jpeg';
}

function fileToDataUri(filePath) {
  const abs = path.resolve(filePath);
  const buf = fs.readFileSync(abs);
  return `data:${mimeForExt(abs)};base64,${buf.toString('base64')}`;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function decodeHtmlEntities(str) {
  return String(str ?? '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#038;/g, '&')
    .replace(/&apos;/g, "'");
}

function runChromeDumpDom(htmlContent, { timeoutMs = 25000, windowSize = '1440,900', virtualTimeMs = 1500 } = {}) {
  const browser = findBrowser();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ceiling-dom-'));
  const htmlPath = path.join(tmpDir, 'page.html');
  fs.writeFileSync(htmlPath, htmlContent, 'utf8');
  try {
    const args = [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--no-first-run',
      '--no-default-browser-check',
      `--user-data-dir=${path.join(tmpDir, 'profile')}`,
      `--window-size=${windowSize}`,
      `--virtual-time-budget=${virtualTimeMs}`,
      '--dump-dom',
      pathToFileURL(htmlPath).href,
    ];
    const res = spawnSync(browser, args, {
      encoding: 'utf8',
      timeout: timeoutMs,
      maxBuffer: 25 * 1024 * 1024,
    });
    if (res.error) throw res.error;
    return res.stdout || '';
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 60 }); } catch {}
  }
}

function runChromeScreenshotFromHtml(htmlContent, outPng, { width = 1440, height = 900, virtualTimeMs = 2000 } = {}) {
  const browser = findBrowser();
  const absOut = path.resolve(outPng);
  ensureDir(path.dirname(absOut));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ceiling-shot-'));
  const htmlPath = path.join(tmpDir, 'sheet.html');
  fs.writeFileSync(htmlPath, htmlContent, 'utf8');
  try {
    const res = spawnSync(
      browser,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--no-first-run',
        '--no-default-browser-check',
        '--hide-scrollbars',
        `--user-data-dir=${path.join(tmpDir, 'profile')}`,
        `--window-size=${width},${height}`,
        `--virtual-time-budget=${virtualTimeMs}`,
        `--screenshot=${absOut}`,
        pathToFileURL(htmlPath).href,
      ],
      { encoding: 'utf8', timeout: 30000 }
    );
    if (res.error) throw res.error;
    if (!fs.existsSync(absOut)) {
      throw new Error(`Screenshot failed for ${absOut}: ${res.stderr || 'no output file'}`);
    }
    return absOut;
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 60 }); } catch {}
  }
}

async function runChromeDumpDomFromUrlAsync(targetUrl, { timeoutMs = 30000, windowSize = '1440,900', virtualTimeMs = 2800 } = {}) {
  const browser = findBrowser();
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    `--window-size=${windowSize}`,
    `--virtual-time-budget=${virtualTimeMs}`,
    '--dump-dom',
    targetUrl,
  ];
  const { stdout } = await execFileAsync(browser, args, {
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 25 * 1024 * 1024,
  });
  return stdout || '';
}

async function runChromeScreenshotFromUrlAsync(targetUrl, outPng, { width = 1440, height = 900, virtualTimeMs = 2400, timeoutMs = 30000 } = {}) {
  const browser = findBrowser();
  const absOut = path.resolve(outPng);
  ensureDir(path.dirname(absOut));
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    `--window-size=${width},${height}`,
    `--virtual-time-budget=${virtualTimeMs}`,
    `--screenshot=${absOut}`,
    targetUrl,
  ];
  await execFileAsync(browser, args, { encoding: 'utf8', timeout: timeoutMs, maxBuffer: 10 * 1024 * 1024 });
  if (!fs.existsSync(absOut)) throw new Error(`Screenshot failed for ${targetUrl}`);
  return absOut;
}

const STATIC_MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

async function withStaticServer(targetArg, fn, { injectMap = {}, htmlTransformer = null } = {}) {
  if (/^https?:\/\//i.test(targetArg)) {
    return await fn(targetArg, { isRemote: true, baseUrl: targetArg });
  }
  let abs = path.resolve(targetArg);
  if (!fs.existsSync(abs)) throw new Error(`Target not found: ${targetArg}`);
  let rootDir = abs;
  let entryRel = 'index.html';
  if (fs.statSync(abs).isFile()) {
    rootDir = path.dirname(abs);
    entryRel = path.basename(abs);
  } else if (!fs.existsSync(path.join(rootDir, entryRel))) {
    const first = fs.readdirSync(rootDir).find((f) => /\.html?$/i.test(f));
    if (first) entryRel = first;
  }
  const normalizedRoot = path.resolve(rootDir);

  const server = http.createServer((req, res) => {
    try {
      const rawUrl = req.url || '/';
      const reqPath = decodeURIComponent(rawUrl.split('?')[0]);
      if (Object.prototype.hasOwnProperty.call(injectMap, reqPath)) {
        const mime = STATIC_MIME[path.extname(reqPath).toLowerCase()] || 'text/html; charset=utf-8';
        res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' });
        res.end(injectMap[reqPath]());
        return;
      }
      const cleanRel = reqPath === '/' ? entryRel : reqPath.replace(/^\/+/, '');
      const full = path.resolve(normalizedRoot, cleanRel);
      if (full !== normalizedRoot && !full.startsWith(normalizedRoot + path.sep)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      if (htmlTransformer && (ext === '.html' || ext === '.htm')) {
        const originalHtml = fs.readFileSync(full, 'utf8');
        const transformed = htmlTransformer(rawUrl, originalHtml);
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(transformed);
        return;
      }
      res.writeHead(200, { 'Content-Type': STATIC_MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(full).pipe(res);
    } catch {
      res.writeHead(500);
      res.end('Server error');
    }
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const entryUrl = `${baseUrl}/${encodeURI(entryRel)}`;
  try {
    return await fn(entryUrl, { isRemote: false, baseUrl, rootDir: normalizedRoot, entryPath: path.join(normalizedRoot, entryRel) });
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
}

async function withCdpPage(targetUrl, fn, { width = 1440, height = 810, timeoutMs = 40000, settleMs = 1200 } = {}) {
  const browser = findBrowser();
  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'ceiling-cdp-'));
  let proc = null;
  let ws = null;
  try {
    const wsUrl = await new Promise((resolve, reject) => {
      const launchTimer = setTimeout(() => reject(new Error('CDP Chrome launch timeout')), 14000);
      proc = spawn(
        browser,
        [
          '--headless=new',
          '--disable-gpu',
          '--no-sandbox',
          '--hide-scrollbars',
          '--no-proxy-server',
          '--allow-file-access-from-files',
          `--window-size=${width},${height}`,
          `--user-data-dir=${tmpProfile}`,
          '--remote-debugging-port=0',
          'about:blank',
        ],
        { stdio: ['ignore', 'ignore', 'pipe'], detached: os.platform() !== 'win32' }
      );
      let errBuf = '';
      proc.stderr.on('data', (chunk) => {
        errBuf += chunk.toString();
        const m = /DevTools listening on (ws:\/\/[^\s]+)/.exec(errBuf);
        if (m) {
          clearTimeout(launchTimer);
          resolve(m[1]);
        }
      });
      proc.on('exit', (code) => {
        clearTimeout(launchTimer);
        reject(new Error(`CDP Chrome exited early (${code})`));
      });
    });

    const portMatch = /:(\d+)\//.exec(wsUrl);
    const port = Number(portMatch[1]);
    const targets = await new Promise((resolve, reject) => {
      http.get(`http://127.0.0.1:${port}/json/list`, (res) => {
        const ch = [];
        res.on('data', (c) => ch.push(c));
        res.on('end', () => {
          try { resolve(JSON.parse(Buffer.concat(ch).toString('utf8'))); } catch (e) { reject(e); }
        });
      }).on('error', reject);
    });
    const pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    if (!pageTarget) throw new Error('No CDP page target found');

    return await new Promise((resolve, reject) => {
      ws = new globalThis.WebSocket(pageTarget.webSocketDebuggerUrl);
      let nextId = 1;
      const pending = new Map();
      const loadWaiters = [];
      const sessionTimer = setTimeout(() => {
        try { ws?.close(); } catch {}
        reject(new Error(`CDP session timeout for ${targetUrl}`));
      }, timeoutMs);

      const send = (method, params = {}) =>
        new Promise((res, rej) => {
          const id = nextId++;
          pending.set(id, { res, rej });
          ws.send(JSON.stringify({ id, method, params }));
        });

      ws.addEventListener('message', (ev) => {
        const msg = JSON.parse(String(ev.data));
        if (msg.id && pending.has(msg.id)) {
          const p = pending.get(msg.id);
          pending.delete(msg.id);
          if (msg.error) p.rej(new Error(msg.error.message));
          else p.res(msg.result);
        } else if (msg.method === 'Page.loadEventFired') {
          while (loadWaiters.length) loadWaiters.shift()();
        }
      });
      ws.addEventListener('error', (err) => {
        clearTimeout(sessionTimer);
        reject(err instanceof Error ? err : new Error('CDP WebSocket error'));
      });
      ws.addEventListener('open', async () => {
        try {
          await send('Page.enable');
          await send('Runtime.enable');
          await send('Emulation.setDeviceMetricsOverride', {
            width,
            height,
            deviceScaleFactor: 1,
            mobile: false,
          });
          const loaded = new Promise((res) => {
            const t = setTimeout(res, 7500);
            loadWaiters.push(() => {
              clearTimeout(t);
              res();
            });
          });
          await send('Page.navigate', { url: targetUrl });
          await loaded;
          await new Promise((r) => setTimeout(r, settleMs));

          const evalJs = async (expression) => {
            const res = await send('Runtime.evaluate', {
              expression: `(async () => { return (${expression}); })()`,
              awaitPromise: true,
              returnByValue: true,
            });
            if (res?.exceptionDetails) {
              throw new Error(res.exceptionDetails.text || 'CDP eval error');
            }
            return res?.result?.value;
          };
          const capturePng = async (outPngPath) => {
            ensureDir(path.dirname(outPngPath));
            const shot = await send('Page.captureScreenshot', { format: 'png' });
            fs.writeFileSync(outPngPath, Buffer.from(shot.data, 'base64'));
            return outPngPath;
          };

          const result = await fn({ send, evalJs, capturePng });
          clearTimeout(sessionTimer);
          resolve(result);
        } catch (err) {
          clearTimeout(sessionTimer);
          reject(err);
        }
      });
    });
  } finally {
    try { ws?.close(); } catch {}
    if (proc) {
      if (os.platform() !== 'win32' && proc.pid) {
        try { process.kill(-proc.pid, 'SIGKILL'); } catch {}
      }
      try { proc.kill('SIGKILL'); } catch {}
    }
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch {}
  }
}

function runChromeScreenshotFromUrlOrFile(targetUrlOrFile, outPng, { width = 1440, height = 900, virtualTimeMs = 2200 } = {}) {
  const browser = findBrowser();
  const absOut = path.resolve(outPng);
  ensureDir(path.dirname(absOut));
  const targetUrl = /^https?:\/\//i.test(targetUrlOrFile)
    ? targetUrlOrFile
    : pathToFileURL(path.resolve(targetUrlOrFile)).href;
  const res = spawnSync(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--hide-scrollbars',
      `--window-size=${width},${height}`,
      `--virtual-time-budget=${virtualTimeMs}`,
      `--screenshot=${absOut}`,
      targetUrl,
    ],
    { encoding: 'utf8', timeout: 30000 }
  );
  if (res.error) throw res.error;
  if (!fs.existsSync(absOut)) {
    throw new Error(`Screenshot failed for ${targetUrl}: ${res.stderr || ''}`);
  }
  return absOut;
}

function fetchBuffer(urlStr, maxRedirects = 5, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const visit = (currentUrl, left) => {
      const client = currentUrl.startsWith('https:') ? https : http;
      const req = client.get(
        currentUrl,
        {
          headers: { 'User-Agent': 'CeilingTasteEngine/0.1 (+https://github.com)' },
          timeout: timeoutMs,
        },
        (res) => {
          if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
            res.resume();
            if (left <= 0) return reject(new Error(`Too many redirects: ${currentUrl}`));
            const nextUrl = new URL(res.headers.location, currentUrl).toString();
            return visit(nextUrl, left - 1);
          }
          if (res.statusCode !== 200) {
            res.resume();
            return reject(new Error(`HTTP ${res.statusCode} for ${currentUrl}`));
          }
          const chunks = [];
          let total = 0;
          res.on('data', (c) => {
            total += c.length;
            if (total > 20 * 1024 * 1024) {
              req.destroy();
              reject(new Error(`Response exceeded 20MB: ${currentUrl}`));
              return;
            }
            chunks.push(c);
          });
          res.on('end', () => resolve({ buffer: Buffer.concat(chunks), contentType: res.headers['content-type'] || '' }));
        }
      );
      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error(`Request timeout: ${currentUrl}`));
      });
    };
    visit(urlStr, maxRedirects);
  });
}

// ---------------------------------------------------------------------------
// Canvas Analytics Helpers (Executed inside Headless Chrome via --dump-dom)
// ---------------------------------------------------------------------------

const SHARED_CANVAS_MATH_JS = `
function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
}
function relLum(r, g, b) {
  const s = [r, g, b].map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
}
function analyzeImagePixels(data, w, h) {
  const n = w * h;
  // 1. Deterministic 4-cluster K-means seeded at luminance quantiles 10%, 40%, 70%, 95%
  const pixels = [];
  for (let i = 0; i < n; i++) {
    const idx = i * 4;
    const r = data[idx], g = data[idx + 1], b = data[idx + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    pixels.push({ r, g, b, lum });
  }
  const sorted = [...pixels].sort((a, b) => a.lum - b.lum);
  const quantiles = [0.10, 0.40, 0.70, 0.95];
  let centroids = quantiles.map(q => {
    const p = sorted[Math.min(n - 1, Math.floor(q * n))];
    return [p.r, p.g, p.b];
  });
  const assign = new Int32Array(n);
  for (let iter = 0; iter < 18; iter++) {
    const sums = [[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0]];
    for (let i = 0; i < n; i++) {
      const p = pixels[i];
      let bestK = 0, bestD = Infinity;
      for (let k = 0; k < 4; k++) {
        const c = centroids[k];
        const d = (p.r - c[0]) ** 2 + (p.g - c[1]) ** 2 + (p.b - c[2]) ** 2;
        if (d < bestD) { bestD = d; bestK = k; }
      }
      assign[i] = bestK;
      sums[bestK][0] += p.r; sums[bestK][1] += p.g; sums[bestK][2] += p.b; sums[bestK][3]++;
    }
    for (let k = 0; k < 4; k++) {
      if (sums[k][3] > 0) {
        centroids[k] = [sums[k][0] / sums[k][3], sums[k][1] / sums[k][3], sums[k][2] / sums[k][3]];
      }
    }
  }
  const counts = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) counts[assign[i]]++;
  let clusters = centroids.map((c, k) => {
    const rgb = [Math.round(c[0]), Math.round(c[1]), Math.round(c[2])];
    return {
      rgb,
      hex: rgbToHex(rgb[0], rgb[1], rgb[2]),
      luminance: +relLum(rgb[0], rgb[1], rgb[2]).toFixed(3),
      sharePct: +(counts[k] * 100 / n).toFixed(1),
    };
  }).sort((a, b) => b.sharePct - a.sharePct);

  // Normalize sharePct to sum cleanly to 100.0
  const sumPct = clusters.reduce((s, c) => s + c.sharePct, 0);
  if (clusters.length && Math.abs(sumPct - 100) > 0.05) {
    clusters[0].sharePct = +(clusters[0].sharePct + (100 - sumPct)).toFixed(1);
  }
  const bgRgb = clusters[0].rgb;
  const polarity = clusters[0].luminance < 0.35 ? 'dark' : 'light';

  // 2. 12x8 Grid Cell Salience (Sobel gradient + color distance from primary bg)
  const lumGrid = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    lumGrid[i] = (0.2126 * pixels[i].r + 0.7152 * pixels[i].g + 0.0722 * pixels[i].b) / 255;
  }
  const cols = 12, rows = 8;
  const cellW = w / cols, cellH = h / rows;
  const cells = [];
  let maxSal = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x0 = Math.floor(c * cellW), x1 = Math.min(w - 1, Math.floor((c + 1) * cellW));
      const y0 = Math.floor(r * cellH), y1 = Math.min(h - 1, Math.floor((r + 1) * cellH));
      let salSum = 0, cnt = 0;
      for (let y = Math.max(1, y0); y < Math.min(h - 1, y1); y++) {
        for (let x = Math.max(1, x0); x < Math.min(w - 1, x1); x++) {
          const i = y * w + x;
          const gx = -lumGrid[i - w - 1] + lumGrid[i - w + 1] - 2 * lumGrid[i - 1] + 2 * lumGrid[i + 1] - lumGrid[i + w - 1] + lumGrid[i + w + 1];
          const gy = -lumGrid[i - w - 1] - 2 * lumGrid[i - w] - lumGrid[i - w + 1] + lumGrid[i + w - 1] + 2 * lumGrid[i + w] + lumGrid[i + w + 1];
          const edge = Math.min(1, Math.hypot(gx, gy) * 0.7);
          const p = pixels[i];
          const cDelta = Math.hypot(p.r - bgRgb[0], p.g - bgRgb[1], p.b - bgRgb[2]) / 441.67;
          salSum += edge * 0.65 + cDelta * 0.65;
          cnt++;
        }
      }
      const sal = cnt > 0 ? salSum / cnt : 0;
      if (sal > maxSal) maxSal = sal;
      cells.push({ r, c, sal });
    }
  }
  const safeMax = Math.max(1e-4, maxSal);
  let emptyCount = 0;
  const qMass = { topLeft: 0, topRight: 0, bottomLeft: 0, bottomRight: 0 };
  let totalSal = 0;
  for (const cell of cells) {
    if (cell.sal < 0.18 * safeMax || cell.sal < 0.035) emptyCount++;
    const isLeft = cell.c < cols / 2;
    const isTop = cell.r < rows / 2;
    const qKey = isTop ? (isLeft ? 'topLeft' : 'topRight') : (isLeft ? 'bottomLeft' : 'bottomRight');
    qMass[qKey] += cell.sal;
    totalSal += cell.sal;
  }
  const safeTotal = Math.max(1e-4, totalSal);
  for (const k of Object.keys(qMass)) {
    qMass[k] = +(qMass[k] / safeTotal).toFixed(3);
  }
  const qVals = Object.values(qMass);
  const asymmetryIndex = +(Math.max(...qVals) - Math.min(...qVals)).toFixed(3);
  const quietZones = Object.entries(qMass).filter(([, v]) => v < 0.18).map(([k]) => k);

  // Focal Anchor Box via connected region of high-salience cells (>= 0.42 * maxSal)
  const activeSet = new Set();
  const gridMap = Array.from({ length: rows }, () => new Array(cols).fill(0));
  for (const cell of cells) {
    if (cell.sal >= 0.42 * safeMax) {
      gridMap[cell.r][cell.c] = cell.sal;
      activeSet.add(cell.r + ',' + cell.c);
    }
  }
  const visited = new Set();
  let bestComp = null, bestCompMass = -1;
  for (const key of activeSet) {
    if (visited.has(key)) continue;
    const stack = [key];
    visited.add(key);
    const comp = [];
    let compMass = 0;
    while (stack.length) {
      const cur = stack.pop();
      const [rr, cc] = cur.split(',').map(Number);
      comp.push({ r: rr, c: cc });
      compMass += gridMap[rr][cc];
      for (const [dr, dc] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
        const nr = rr + dr, nc = cc + dc;
        const nk = nr + ',' + nc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && activeSet.has(nk) && !visited.has(nk)) {
          visited.add(nk);
          stack.push(nk);
        }
      }
    }
    if (compMass > bestCompMass) { bestCompMass = compMass; bestComp = comp; }
  }
  let focalAnchorBox = { x: 0.25, y: 0.2, w: 0.5, h: 0.5 };
  if (bestComp && bestComp.length) {
    const minC = Math.min(...bestComp.map(x => x.c));
    const maxC = Math.max(...bestComp.map(x => x.c));
    const minR = Math.min(...bestComp.map(x => x.r));
    const maxR = Math.max(...bestComp.map(x => x.r));
    focalAnchorBox = {
      x: +(minC / cols).toFixed(3),
      y: +(minR / rows).toFixed(3),
      w: +((maxC - minC + 1) / cols).toFixed(3),
      h: +((maxR - minR + 1) / rows).toFixed(3),
    };
  }
  return {
    polarity,
    colorShare: clusters,
    spatialSkeleton: {
      grid: { cols, rows },
      emptySpaceRatio: +(emptyCount / cells.length).toFixed(3),
      quadrantMass: qMass,
      asymmetryIndex,
      focalAnchorBox,
      quietZones,
      cells: cells.map(c => ({ r: c.r, c: c.c, normSal: +(c.sal / safeMax).toFixed(3) })),
    },
  };
}
`;

async function analyzeImageViaChrome(imagePath) {
  const dataUri = fileToDataUri(imagePath);
  const html = `<!doctype html><html><body>
    <img id="srcImg" src="${dataUri}" />
    <canvas id="c" width="360" height="225"></canvas>
    <pre id="ceiling-json"></pre>
    <script>
      ${SHARED_CANVAS_MATH_JS}
      window.onload = () => {
        const img = document.getElementById('srcImg');
        const c = document.getElementById('c');
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const data = ctx.getImageData(0, 0, c.width, c.height).data;
        const result = analyzeImagePixels(data, c.width, c.height);
        result.naturalWidth = img.naturalWidth;
        result.naturalHeight = img.naturalHeight;
        document.getElementById('ceiling-json').textContent = JSON.stringify(result);
      };
    </script>
  </body></html>`;
  const dom = runChromeDumpDom(html, { windowSize: '600,400', virtualTimeMs: 2500 });
  const m = dom.match(/<pre id="ceiling-json">([\s\S]*?)<\/pre>/);
  if (!m || !m[1]) throw new Error(`Failed to decode/analyze image via Chrome: ${imagePath}`);
  return JSON.parse(decodeHtmlEntities(m[1]));
}

// ---------------------------------------------------------------------------
// 1. --harvest: Live S-Tier Gallery Recognition Board
// ---------------------------------------------------------------------------

const MINIMAL_GALLERY_TAG_MAP = {
  product: 70,
  music: 63,
  audio: 63,
  architecture: 59,
  interior: 59,
  branding: 84,
  ecommerce: 61,
  'e-commerce': 61,
  food: 83,
  photography: 72,
  portfolio: 56,
  agency: 52,
  studio: 57,
  saas: 87,
  ai: 116,
  finance: 62,
  app: 71,
  tools: 51,
  'one-page': 66,
  minimal: 66,
  personal: 55,
  startup: 60,
};

async function resolveMissingLiveUrls(items, extractFn, limit) {
  const targets = items.filter((it) => !it.liveUrl && it.sourceUrl).slice(0, limit);
  await Promise.allSettled(
    targets.map(async (it) => {
      try {
        const { buffer } = await fetchBuffer(it.sourceUrl, 2, 6000);
        const found = extractFn(buffer.toString('utf8'));
        if (found) it.liveUrl = found;
      } catch {}
    })
  );
  return items;
}

async function harvestFromMinimalGallery({ domains, query, count, page = 1 }) {
  const tagIds = [...new Set(domains.map((d) => MINIMAL_GALLERY_TAG_MAP[d.toLowerCase()]).filter(Boolean))];
  const params = new URLSearchParams({
    per_page: String(Math.min(20, Math.max(count + 4, 10))),
    page: String(Math.max(1, page)),
    _embed: '1',
  });
  if (tagIds.length) params.set('tags', tagIds.join(','));
  if (query) params.set('search', query);

  const apiUrl = `https://minimal.gallery/wp-json/wp/v2/posts?${params.toString()}`;
  const { buffer } = await fetchBuffer(apiUrl, 3, 12000);
  const posts = JSON.parse(buffer.toString('utf8'));
  const mapped = [];
  for (const p of posts) {
    const imgUrl = p?._embedded?.['wp:featuredmedia']?.[0]?.source_url;
    if (!imgUrl) continue;
    const contentHtml = String(p?.content?.rendered || '');
    const outLinks = [...contentHtml.matchAll(/href="(https?:\/\/[^"]+)"/gi)]
      .map((m) => cleanLiveUrl(m[1]))
      .filter(Boolean);
    const liveUrl = cleanLiveUrl(p?.acf?.website || p?.acf?.url) || outLinks[0] || inferLiveUrlFromFilename(imgUrl);
    const item = {
      title: decodeHtmlEntities(String(p?.title?.rendered || '').replace(/<[^>]+>/g, '').trim()) || 'Untitled',
      sourceUrl: p.link || 'https://minimal.gallery/',
      ...(liveUrl ? { liveUrl } : {}),
      imageUrl: imgUrl,
      gallery: 'minimal.gallery',
    };
    if (!isShowcaseOrDirectoryCandidate(item)) mapped.push(item);
  }
  // If tag+query returned fewer than count, supplement from general minimal.gallery feed
  if (mapped.length < count && (tagIds.length || query)) {
    const fbUrl = `https://minimal.gallery/wp-json/wp/v2/posts?per_page=${Math.min(20, count * 2)}&page=${Math.max(1, page)}&_embed=1`;
    try {
      const { buffer: fbBuf } = await fetchBuffer(fbUrl, 3, 12000);
      const fbPosts = JSON.parse(fbBuf.toString('utf8'));
      const seen = new Set(mapped.map((m) => m.imageUrl));
      for (const p of fbPosts) {
        const imgUrl = p?._embedded?.['wp:featuredmedia']?.[0]?.source_url;
        if (!imgUrl || seen.has(imgUrl)) continue;
        seen.add(imgUrl);
        const liveUrl = inferLiveUrlFromFilename(imgUrl);
        const item = {
          title: decodeHtmlEntities(String(p?.title?.rendered || '').replace(/<[^>]+>/g, '').trim()) || 'Untitled',
          sourceUrl: p.link || 'https://minimal.gallery/',
          ...(liveUrl ? { liveUrl } : {}),
          imageUrl: imgUrl,
          gallery: 'minimal.gallery',
        };
        if (!isShowcaseOrDirectoryCandidate(item)) mapped.push(item);
        if (mapped.length >= count + 2) break;
      }
    } catch {}
  }
  await resolveMissingLiveUrls(mapped, extractLiveUrlFromMinimalDetailHtml, count + 2);
  return mapped.filter((c) => !isShowcaseOrDirectoryCandidate(c)).slice(0, count);
}

async function harvestFromGodly({ count }) {
  const { buffer } = await fetchBuffer('https://godly.website/', 3, 12000);
  const html = buffer.toString('utf8');
  const results = [];
  const seen = new Set();
  const itemRegex = /\{id:"([a-z0-9]+)",slug:"([^"]+)",title:"([^"]+)",format:"([^"]+)"/g;
  let m;
  while ((m = itemRegex.exec(html)) !== null) {
    const [, id, slug, title, fmt] = m;
    if (fmt === 'tweet' || seen.has(id)) continue;
    seen.add(id);
    results.push({
      title: decodeHtmlEntities(title),
      sourceUrl: `https://godly.website/website/${slug}`,
      imageUrl: `https://cdn.recent.design/items/${id}/0/poster/1200.webp`,
      gallery: 'godly.website',
    });
    if (results.length >= count) break;
  }
  return results.slice(0, count);
}

async function harvestFromCuratedDesign({ count, offset = 0 }) {
  const page = offset > 0 ? Math.floor(offset / Math.max(1, count)) + 1 : 1;
  if (page > 1) {
    try {
      const { buffer } = await fetchBuffer(`https://www.curated.design/?page=${page}`, 2, 10000);
      const parsed = parseCuratedDesignHtml(buffer.toString('utf8'), count);
      if (parsed.length) return parsed.filter((c) => !isShowcaseOrDirectoryCandidate(c));
    } catch {}
  }
  const { buffer } = await fetchBuffer('https://www.curated.design/', 3, 12000);
  return parseCuratedDesignHtml(buffer.toString('utf8'), count, { offset }).filter((c) => !isShowcaseOrDirectoryCandidate(c));
}

async function harvestFromSaasLanding({ count, query, page = 1 }) {
  const params = new URLSearchParams({
    per_page: String(Math.min(20, Math.max(count + 4, 10))),
    page: String(Math.max(1, page)),
    _embed: '1',
  });
  if (query) params.set('search', query);
  const { buffer } = await fetchBuffer(`https://saaslandingpage.com/wp-json/wp/v2/posts?${params.toString()}`, 3, 12000);
  const posts = JSON.parse(buffer.toString('utf8'));
  const parsed = parseSaasLandingPosts(posts, count + 4).filter((c) => !isShowcaseOrDirectoryCandidate(c));
  await resolveMissingLiveUrls(parsed, extractLiveUrlFromSaasDetailHtml, count + 2);
  return parsed.filter((c) => !isShowcaseOrDirectoryCandidate(c)).slice(0, count);
}

async function harvestFromDarkDesign({ count, offset = 0 }) {
  const { buffer } = await fetchBuffer('https://www.dark.design/', 3, 12000);
  return parseDarkDesignHtml(buffer.toString('utf8'), count, { offset });
}

async function harvestFromHttpster({ count, offset = 0 }) {
  const page = offset > 0 ? Math.floor(offset / Math.max(1, count)) + 1 : 1;
  let parsed = [];
  if (page > 1) {
    try {
      const { buffer } = await fetchBuffer(`https://httpster.net/page/${page}/`, 2, 10000);
      parsed = parseHttpsterHtml(buffer.toString('utf8'), count);
    } catch {}
  }
  if (!parsed.length) {
    const { buffer } = await fetchBuffer('https://httpster.net/', 3, 12000);
    parsed = parseHttpsterHtml(buffer.toString('utf8'), count, { offset });
  }
  await Promise.allSettled(
    parsed.slice(0, count).map(async (it) => {
      if (!it.sourceUrl) return;
      try {
        const slugPart = it.sourceUrl.split('/').filter(Boolean).pop()?.toLowerCase() || '';
        const hostToken = it.liveUrl ? new URL(it.liveUrl).hostname.replace(/^www\./, '').split('.')[0].toLowerCase() : '';
        const { buffer } = await fetchBuffer(it.sourceUrl, 2, 5000);
        const dHtml = buffer.toString('utf8');
        const imgMatches = [...dHtml.matchAll(/<img[^>]+src="(\/assets\/media\/[^"]+)"/gi)].map((m) => m[1]);
        const hiRes = imgMatches.find((src) => {
          const low = src.toLowerCase();
          return (hostToken && low.includes(hostToken)) || (slugPart && low.includes(slugPart));
        });
        if (hiRes) {
          it.imageUrl = `https://httpster.net${hiRes}`;
        }
      } catch {}
    })
  );
  return parsed;
}

async function harvestFromDeadSimpleSites({ count, offset = 0 }) {
  const { buffer } = await fetchBuffer('https://deadsimplesites.com/', 3, 12000);
  return parseDeadSimpleSitesHtml(buffer.toString('utf8'), count, { offset });
}

async function harvestDiverseBatch({
  domains,
  query,
  source = 'diverse',
  count = 16,
  outDir,
  existingItems = [],
  batchIndex = 0,
}) {
  const refsDir = path.join(outDir, 'refs');
  ensureDir(refsDir);

  let rawBuckets = [];
  const perSource = Math.max(4, Math.ceil(count / 3) + 2);
  const offset = batchIndex * perSource;
  const page = 1 + batchIndex;

  if (source === 'diverse' || source === 'all') {
    const settled = await Promise.allSettled([
      harvestFromDarkDesign({ count: perSource, offset }),
      harvestFromHttpster({ count: perSource, offset }),
      harvestFromCuratedDesign({ count: perSource, offset }),
      harvestFromDeadSimpleSites({ count: perSource, offset }),
      harvestFromSaasLanding({ count: perSource, query, page }),
      harvestFromMinimalGallery({ domains, query, count: perSource, page }),
    ]);
    rawBuckets = settled.map((r) => (r.status === 'fulfilled' ? r.value : []));
  } else if (source === 'dark') {
    rawBuckets = [await harvestFromDarkDesign({ count: count + 4, offset })];
  } else if (source === 'httpster') {
    rawBuckets = [await harvestFromHttpster({ count: count + 4, offset })];
  } else if (source === 'deadsimple') {
    rawBuckets = [await harvestFromDeadSimpleSites({ count: count + 4, offset })];
  } else if (source === 'godly') {
    rawBuckets = [await harvestFromGodly({ count: count + 4 })];
  } else if (source === 'curated') {
    rawBuckets = [await harvestFromCuratedDesign({ count: count + 4, offset })];
  } else if (source === 'saas') {
    rawBuckets = [await harvestFromSaasLanding({ count: count + 4, query, page })];
  } else if (source === 'mixed') {
    const half = Math.ceil(count / 2) + 2;
    const settled = await Promise.allSettled([
      harvestFromDarkDesign({ count: half, offset }),
      harvestFromHttpster({ count: half, offset }),
      harvestFromMinimalGallery({ domains, query, count: half, page }),
    ]);
    rawBuckets = settled.map((r) => (r.status === 'fulfilled' ? r.value : []));
  } else {
    rawBuckets = [await harvestFromMinimalGallery({ domains, query, count: count + 4, page })];
  }

  const cleanedBuckets = rawBuckets.map((bucket) =>
    (Array.isArray(bucket) ? bucket : [])
      .filter((c) => c && c.imageUrl && !isShowcaseOrDirectoryCandidate(c))
      .sort((a, b) => (b.liveUrl ? 1 : 0) - (a.liveUrl ? 1 : 0))
  );

  const excludeKeys = new Set();
  for (const prev of existingItems) {
    for (const k of normalizeItemDedupeKeys(prev)) excludeKeys.add(k);
  }

  const candidates = interleaveCandidates(cleanedBuckets, count + 12, { excludeKeys });
  const added = [];
  for (const c of candidates) {
    if (added.length >= count) break;
    try {
      const { buffer, contentType } = await fetchBuffer(c.imageUrl, 3, 12000);
      if (!buffer || buffer.length < 512) continue;
      let ext = path.extname(new URL(c.imageUrl).pathname).toLowerCase();
      if (!/^\.(png|jpe?g|webp)$/.test(ext)) {
        ext = contentType.includes('webp') ? '.webp' : contentType.includes('png') ? '.png' : '.jpg';
      }
      const nextIdx = existingItems.length + added.length + 1;
      const dst = path.join(refsDir, `ref_${String(nextIdx).padStart(2, '0')}${ext}`);
      fs.writeFileSync(dst, buffer);
      added.push({
        index: nextIdx,
        id: `ref_${String(nextIdx).padStart(2, '0')}`,
        title: c.title,
        sourceUrl: c.sourceUrl,
        ...(c.liveUrl ? { liveUrl: c.liveUrl } : {}),
        imageUrl: c.imageUrl,
        gallery: c.gallery,
        localPath: dst,
      });
    } catch {}
  }
  return added;
}

async function cmdHarvest() {
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'stage0-harvest')));
  const domainRaw = getFlag('--domain', 'product,architecture,branding');
  const domains = domainRaw.split(',').map((s) => s.trim()).filter(Boolean);
  const query = getFlag('--query', null);
  const source = (getFlag('--source', 'diverse') || 'diverse').toLowerCase();
  const urlsFlag = getFlag('--urls', null);
  const localFlag = getFlag('--local', null);
  const count = Math.max(1, Math.min(36, Number(getFlag('--count', '16'))));

  const refsDir = path.join(outDir, 'refs');
  ensureDir(refsDir);

  let items = [];
  if (localFlag) {
    const srcDir = path.resolve(localFlag);
    if (!fs.existsSync(srcDir)) throw new Error(`Local reference dir not found: ${srcDir}`);
    const files = fs.readdirSync(srcDir)
      .filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
      .sort()
      .slice(0, count);
    files.forEach((f, idx) => {
      const ext = path.extname(f).toLowerCase() || '.png';
      const dst = path.join(refsDir, `ref_${String(idx + 1).padStart(2, '0')}${ext}`);
      fs.copyFileSync(path.join(srcDir, f), dst);
      items.push({
        index: idx + 1,
        id: `ref_${String(idx + 1).padStart(2, '0')}`,
        title: path.basename(f, ext),
        sourceUrl: path.join(srcDir, f),
        gallery: 'local',
        localPath: dst,
      });
    });
  } else if (urlsFlag) {
    const urls = urlsFlag.split(',').map((u) => u.trim()).filter(Boolean).slice(0, count);
    for (let i = 0; i < urls.length; i++) {
      const dst = path.join(refsDir, `ref_${String(i + 1).padStart(2, '0')}.png`);
      runChromeScreenshotFromUrlOrFile(urls[i], dst, { width: 1440, height: 900, virtualTimeMs: 3000 });
      items.push({
        index: i + 1,
        id: `ref_${String(i + 1).padStart(2, '0')}`,
        title: new URL(urls[i]).hostname,
        sourceUrl: urls[i],
        liveUrl: urls[i],
        gallery: 'live-url',
        localPath: dst,
      });
    }
  } else {
    items = await harvestDiverseBatch({ domains, query, source, count, outDir, existingItems: [], batchIndex: 0 });
  }

  if (!items.length) throw new Error('No reference images harvested.');

  // Render clean Recognition Board (scaled dynamically to fit 16+ cards cleanly)
  const cols = items.length <= 6 ? 3 : 4;
  const rows = Math.ceil(items.length / cols);
  const width = 1600;
  const height = Math.max(520, rows * 440);

  const cardsHtml = items
    .map((it) => {
      const uri = fileToDataUri(it.localPath);
      return `<article class="card">
        <div class="thumb-wrap">
          <img src="${uri}" alt="${escapeHtml(it.title)}" />
          <span class="badge">[${it.index}]</span>
        </div>
        <div class="meta">
          <strong>${escapeHtml(it.title)}</strong>
          <span>${escapeHtml(it.gallery)}</span>
        </div>
      </article>`;
    })
    .join('\n');

  const boardHtml = `<!doctype html><html><head><meta charset="utf-8" /><style>
    * { box-sizing: border-box; }
    body {
      margin: 0; padding: 28px 34px;
      background: #0D0F13; color: #F4F3EF;
      font-family: "Segoe UI", "Noto Sans KR", sans-serif;
    }
    .header {
      display: flex; justify-content: space-between; align-items: baseline;
      margin-bottom: 20px; border-bottom: 1px solid #262A34; padding-bottom: 12px;
    }
    .header h1 { margin: 0; font-size: 18px; letter-spacing: 0.08em; font-weight: 700; }
    .header span { font-size: 13px; color: #9BA0AC; }
    .grid {
      display: grid;
      grid-template-columns: repeat(${cols}, minmax(0, 1fr));
      gap: 20px;
    }
    .card {
      background: #151820; border: 1px solid #262B36;
      display: flex; flex-direction: column; overflow: hidden;
    }
    .thumb-wrap {
      position: relative; width: 100%; aspect-ratio: 16 / 10; background: #090B0F; overflow: hidden;
    }
    .thumb-wrap img {
      width: 100%; height: 100%; object-fit: cover; object-position: top center; display: block;
    }
    .badge {
      position: absolute; top: 10px; left: 10px;
      background: #FF2400; color: #FFFFFF;
      font-family: Consolas, monospace; font-size: 14px; font-weight: 700;
      padding: 4px 10px; letter-spacing: 0.04em;
    }
    .meta {
      padding: 11px 14px; display: flex; justify-content: space-between; align-items: center; gap: 10px;
    }
    .meta strong {
      font-size: 13px; font-weight: 600; color: #F4F3EF;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .meta span {
      font-family: Consolas, monospace; font-size: 11px; color: #8B909D; flex-shrink: 0;
    }
  </style></head><body>
    <div class="header">
      <h1>CEILING-TASTE · STAGE 0 RECOGNITION BOARD</h1>
      <span>Domain: ${escapeHtml(domainRaw)} · Pick 1–2 references by eye ([1]–[${items.length}])</span>
    </div>
    <div class="grid">${cardsHtml}</div>
  </body></html>`;

  const boardPath = path.join(outDir, 'recognition-board.png');
  runChromeScreenshotFromHtml(boardHtml, boardPath, { width, height, virtualTimeMs: 2500 });

  const activeSource = localFlag ? 'local' : urlsFlag ? 'urls' : source;
  const canLoadMore = !localFlag && !urlsFlag;
  const onLoadMore = canLoadMore
    ? async ({ harvest, count: reqCount, batchIndex }) =>
        harvestDiverseBatch({
          domains,
          query,
          source: harvest?.source || activeSource,
          count: reqCount,
          outDir,
          existingItems: harvest?.items || [],
          batchIndex,
        })
    : null;

  const pickerPath = writePickerAssets({
    harvestDir: outDir,
    harvest: { domain: domainRaw, source: activeSource, items },
    canLoadMore,
  });

  const report = {
    schemaVersion: 'ceiling-harvest-v1',
    harvestedAt: new Date().toISOString(),
    domain: domainRaw,
    source: activeSource,
    count: items.length,
    boardPath,
    pickerPath,
    items,
    askQuestionPayload: {
      question: 'Recognition Board에서 이번 프로젝트의 공간 비례/무드에 가장 가까운 레퍼런스 1~2개를 골라주세요.',
      is_multi_select: true,
      options: items.map((it) => `[${it.index}] ${it.title} (${it.gallery})`),
    },
  };
  const harvestJsonPath = path.join(outDir, 'harvest.json');
  fs.writeFileSync(harvestJsonPath, JSON.stringify(report, null, 2), 'utf8');
  console.log(`[HARVEST] ${items.length} references -> ${boardPath} (picker: ${pickerPath})`);
  console.log(JSON.stringify(report, null, 2));

  if (hasFlag('--serve')) {
    await serveReferencePicker({
      harvestDir: outDir,
      port: Number(getFlag('--port', '4174')),
      wait: hasFlag('--wait'),
      onLoadMore,
    });
  }
}

async function cmdPickRefs() {
  const harvestDir = path.resolve(
    getFlag('--harvest-dir', getFlag('--out', path.join(process.cwd(), '.ceiling', 'stage0-harvest')))
  );
  const port = Number(getFlag('--port', '4174'));
  const wait = hasFlag('--wait');

  let onLoadMore = null;
  const harvestJsonPath = path.join(harvestDir, 'harvest.json');
  if (fs.existsSync(harvestJsonPath)) {
    const h = JSON.parse(fs.readFileSync(harvestJsonPath, 'utf8'));
    const hSource = String(h?.source || 'diverse').toLowerCase();
    if (hSource !== 'local' && hSource !== 'urls') {
      const hDomains = String(h?.domain || 'product,architecture,branding')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      onLoadMore = async ({ harvest, count: reqCount, batchIndex }) =>
        harvestDiverseBatch({
          domains: hDomains,
          query: null,
          source: harvest?.source || hSource,
          count: reqCount,
          outDir: harvestDir,
          existingItems: harvest?.items || [],
          batchIndex,
        });
    }
  }

  await serveReferencePicker({ harvestDir, port, wait, onLoadMore });
}

// ---------------------------------------------------------------------------
// 2. --decompile: Extract Spatial Skeleton, Mood C Color Share & Craft Rules
// ---------------------------------------------------------------------------

function resolveReferenceItem(refArg, harvestJsonPath) {
  if (!refArg) return null;
  if (harvestJsonPath && fs.existsSync(path.resolve(harvestJsonPath))) {
    const h = JSON.parse(fs.readFileSync(path.resolve(harvestJsonPath), 'utf8'));
    const num = Number(String(refArg).replace(/^ref_0*/i, ''));
    const found = (h.items || []).find((it) => it.index === num || it.id === refArg);
    if (found) return found;
  }
  return null;
}

function resolveReferenceInput(refArg, harvestJsonPath) {
  if (!refArg) return null;
  if (fs.existsSync(path.resolve(refArg))) return path.resolve(refArg);
  const found = resolveReferenceItem(refArg, harvestJsonPath);
  if (found && fs.existsSync(found.localPath)) return found.localPath;
  throw new Error(`Reference not found: ${refArg}`);
}

async function decompileLiveMotionViaCdp(urlOrFile, outDir, { width = 1440, height = 810 } = {}) {
  ensureDir(outDir);
  const shotPaths = [0, 1, 2, 3].map((i) => path.join(outDir, `ref_s${i}.png`));

  const probe = await withStaticServer(urlOrFile, async (entryUrl) => {
    return await withCdpPage(entryUrl, async ({ send, evalJs, capturePng }) => {
      const readSnapshot = async () => evalJs(`(() => {
        const vw = window.innerWidth || ${width};
        const vh = window.innerHeight || ${height};
        const docH = Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0);
        const sy = Math.round(window.scrollY || window.pageYOffset || 0);

        const landmarks = [];
        const lmSeen = new Set();
        const lmNodes = document.querySelectorAll('nav, header, footer, h1, [class*="chrome"] nav, [class*="chrome"] h1, [class*="chrome"] p, [class*="marq"], [data-motion-role="ticker"], .ticker-track');
        lmNodes.forEach((el, i) => {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return;
          const r = el.getBoundingClientRect();
          if (r.width < 12 || r.height < 6) return;
          if (!el.dataset.dfLmId) el.dataset.dfLmId = 'lm-' + i;
          const id = el.dataset.dfLmId;
          if (lmSeen.has(id)) return;
          lmSeen.add(id);
          let hasFixedAncestor = cs.position === 'fixed';
          let p = el.parentElement;
          while (p && p !== document.documentElement) {
            if (getComputedStyle(p).position === 'fixed') { hasFixedAncestor = true; break; }
            p = p.parentElement;
          }
          const txt = (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 60);
          landmarks.push({
            id,
            tag: el.tagName.toLowerCase(),
            cls: typeof el.className === 'string' ? el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '',
            isFixed: hasFixedAncestor,
            top: +r.top.toFixed(1),
            left: +r.left.toFixed(1),
            width: +r.width.toFixed(1),
            height: +r.height.toFixed(1),
            text: txt,
          });
        });

        const media = [];
        const mNodes = document.querySelectorAll('figure, img, video, svg, canvas');
        mNodes.forEach((el, i) => {
          if (el.tagName !== 'FIGURE' && el.closest('figure')) return;
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') return;
          const r = el.getBoundingClientRect();
          const tag = el.tagName.toLowerCase();
          const minDim = (tag === 'svg' || tag === 'canvas') ? 60 : 40;
          if (r.width < minDim || r.height < minDim) return;
          if (!el.dataset.dfMId) el.dataset.dfMId = 'm-' + i;
          const innerImg = el.tagName === 'FIGURE'
            ? el.querySelector('img, video')
            : (tag === 'img' || tag === 'video' ? el : null);
          const src = innerImg ? (innerImg.getAttribute('src') || innerImg.getAttribute('data-src') || '') : '';
          media.push({
            id: el.dataset.dfMId,
            tag,
            src,
            top: +r.top.toFixed(1),
            left: +r.left.toFixed(1),
            width: +r.width.toFixed(1),
            height: +r.height.toFixed(1),
            transform: innerImg ? getComputedStyle(innerImg).transform : cs.transform,
          });
        });

        const svgDiagrams = [];
        document.querySelectorAll('svg').forEach((el, i) => {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') return;
          const r = el.getBoundingClientRect();
          if (r.width < 60 || r.height < 60) return;
          if (!el.dataset.dfSvgId) el.dataset.dfSvgId = 'svg-' + i;
          const prio = Array.from(el.querySelectorAll('[data-scroll-scrub], [transform], g'));
          const rest = Array.from(el.querySelectorAll('path, polygon, polyline, circle, rect, line'));
          const seenChildren = new Set();
          const sampled = [];
          for (const ch of [...prio, ...rest]) {
            if (seenChildren.has(ch)) continue;
            if (ch.closest('defs, mask, pattern, clipPath, symbol, marker')) continue;
            seenChildren.add(ch);
            const cr = ch.getBoundingClientRect();
            if (cr.width <= 0.5 && cr.height <= 0.5) continue;
            const ccs = getComputedStyle(ch);
            sampled.push({
              idx: sampled.length,
              relTop: +(cr.top - r.top).toFixed(1),
              relLeft: +(cr.left - r.left).toFixed(1),
              attrTransform: ch.getAttribute('transform') || '',
              cssTransform: ccs.transform || 'none',
              geomSig: (ch.getAttribute('d') || ch.getAttribute('points') || '').slice(0, 28),
            });
            if (sampled.length >= 24) break;
          }
          svgDiagrams.push({
            id: el.dataset.dfSvgId,
            top: +r.top.toFixed(1),
            left: +r.left.toFixed(1),
            width: +r.width.toFixed(1),
            height: +r.height.toFixed(1),
            children: sampled,
          });
        });

        const topTickerCandidates = [];
        for (const el of document.querySelectorAll('body *')) {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          const r = el.getBoundingClientRect();
          if (r.top < -5 || r.top > 72 || r.height < 8 || r.height > 64) continue;
          const iter = String(cs.animationIterationCount || '');
          const animName = String(cs.animationName || 'none').trim();
          const hasAnim = animName !== 'none' && (iter.includes('infinite') || parseFloat(cs.animationDuration) >= 8);
          const isExplicitTicker = el.matches('[data-motion-role="ticker"], .ticker-track, .marquee-track, .tira, .marq') || /marq|ticker|tira/i.test(String(el.className || ''));
          if (hasAnim || isExplicitTicker) {
            const bg = cs.backgroundColor || '';
            const hasOpaqueBg = bg && !bg.includes('0)') && bg !== 'transparent';
            topTickerCandidates.push({
              tag: el.tagName.toLowerCase(),
              cls: typeof el.className === 'string' ? el.className.trim().split(/\\s+/).slice(0, 2).join('.') : '',
              animName,
              left: +r.left.toFixed(1),
              top: +r.top.toFixed(1),
              transparentOverlay: !hasOpaqueBg,
              text: (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 64),
            });
          }
        }

        let hasIdleMediaLoop = false;
        const infiniteMediaLoops = [];
        for (const el of document.querySelectorAll('img, figure, picture, video, [class*="breathe"], [class*="float"]')) {
          const cs = getComputedStyle(el);
          const iter = String(cs.animationIterationCount || '');
          const animName = String(cs.animationName || 'none').trim();
          if (iter.includes('infinite') && animName !== 'none') {
            hasIdleMediaLoop = true;
            infiniteMediaLoops.push({ tag: el.tagName.toLowerCase(), animName });
          }
        }

        let hasStickyStage = false;
        for (const el of document.querySelectorAll('section, article, main > div, body > div')) {
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          if ((cs.position === 'sticky' || cs.position === 'fixed') && r.height >= vh * 0.78 && r.width >= vw * 0.85 && el.querySelector('img, figure, video')) {
            hasStickyStage = true;
            break;
          }
        }

        const h1 = document.querySelector('h1');
        const h1CharSpans = h1 ? h1.querySelectorAll('span').length : 0;
        const hasTypewriterIntro = h1CharSpans >= 4 || Boolean(document.querySelector('[class*="cursor"], .marca .ch'));

        let hoverZoomRuleCount = 0;
        for (const sheet of document.styleSheets) {
          try {
            for (const rule of sheet.cssRules || []) {
              const sel = String(rule.selectorText || '');
              if (/:hover/i.test(sel) && /(img|figure|card|media)/i.test(sel) && /scale|transform/i.test(rule.cssText || '')) {
                hoverZoomRuleCount++;
              }
            }
          } catch {}
        }

        const srcs = media.map((m) => m.src).filter(Boolean);
        const uniqueSrcCount = new Set(srcs).size;
        const duplicateMediaRatio = srcs.length >= 6 && uniqueSrcCount > 0 ? +(srcs.length / uniqueSrcCount).toFixed(2) : 1;

        return {
          vw,
          vh,
          scrollY: sy,
          docHeight: docH,
          landmarks,
          media,
          svgDiagrams,
          topTickerCandidates,
          hasIdleMediaLoop,
          infiniteMediaLoops,
          hasStickyStage,
          hasTypewriterIntro,
          hoverZoomRuleCount,
          duplicateMediaRatio,
        };
      })()`);

      await capturePng(shotPaths[0]);
      const s0 = await readSnapshot();
      await new Promise((r) => setTimeout(r, 750));
      const s0After = await readSnapshot();

      await evalJs('window.scrollBy(0, 420)');
      await new Promise((r) => setTimeout(r, 320));
      await capturePng(shotPaths[1]);
      const s1 = await readSnapshot();

      await evalJs('window.scrollBy(0, 780)');
      await new Promise((r) => setTimeout(r, 320));
      await capturePng(shotPaths[2]);
      const s2 = await readSnapshot();

      await evalJs('window.scrollBy(0, 1200)');
      await new Promise((r) => setTimeout(r, 320));
      await capturePng(shotPaths[3]);
      const s3 = await readSnapshot();

      let wideProbe = null;
      try {
        await send('Emulation.setDeviceMetricsOverride', {
          width: 1920,
          height: 1080,
          deviceScaleFactor: 1,
          mobile: false,
        });
        await evalJs('window.scrollTo(0, 0)');
        await new Promise((r) => setTimeout(r, 120));
        wideProbe = await evalJs(`(() => {
          const vwWide = 1920;
          let explicitMaxWidthPx = null;
          for (const w of document.querySelectorAll('main, article, body > div, body > section, main > div, main > section, [class*="container"], [class*="shell"], [class*="wrap"]')) {
            const cs = getComputedStyle(w);
            if (cs.display === 'none' || cs.visibility === 'hidden') continue;
            const wr = w.getBoundingClientRect();
            if (wr.height < 120 || wr.width < 400) continue;
            const mw = parseFloat(cs.maxWidth);
            const leftM = wr.left;
            const rightM = vwWide - wr.right;
            const isSymmetricWrap = leftM >= 80 && rightM >= 80 && Math.abs(leftM - rightM) <= 80;
            if (isSymmetricWrap && ((Number.isFinite(mw) && mw >= 600 && mw <= 1720) || (wr.width >= 760 && wr.width <= 1680))) {
              if (explicitMaxWidthPx === null || wr.width > explicitMaxWidthPx) {
                explicitMaxWidthPx = Math.round(wr.width);
              }
            }
          }
          const rawBlocks = Array.from(document.querySelectorAll('h1, h2, h3, p, figure, svg, canvas, img, table, pre, ul, ol')).filter((el) => {
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
            const r = el.getBoundingClientRect();
            return r.width >= 40 && r.height >= 16 && r.bottom > 0 && r.top < 2400;
          });
          const narrowed = rawBlocks.filter((el) => {
            const r = el.getBoundingClientRect();
            return !(r.left <= 4 && r.width >= vwWide - 8);
          });
          const blocks = narrowed.length ? narrowed : rawBlocks;
          let minLeft = vwWide;
          let maxRight = 0;
          for (const b of blocks) {
            const r = b.getBoundingClientRect();
            if (r.left < minLeft) minLeft = r.left;
            if (r.right > maxRight) maxRight = r.right;
          }
          if (!blocks.length || maxRight <= minLeft) {
            return { explicitMaxWidthPx, contentWidthPx: vwWide, leftMarginPx: 0, rightMarginPx: 0 };
          }
          return {
            explicitMaxWidthPx,
            contentWidthPx: Math.round(maxRight - minLeft),
            leftMarginPx: Math.round(minLeft),
            rightMarginPx: Math.round(vwWide - maxRight),
          };
        })()`);
      } catch {}

      return { s0, s0After, s1, s2, s3, wideProbe };
    }, { width, height });
  });

  const { s0, s0After, s1, s2, s3, wideProbe } = probe;
  const wp = wideProbe || { explicitMaxWidthPx: null, contentWidthPx: 1920, leftMarginPx: 0, rightMarginPx: 0 };
  const isCenteredMax =
    (Number.isFinite(wp.explicitMaxWidthPx) && wp.explicitMaxWidthPx >= 600 && wp.explicitMaxWidthPx <= 1680) ||
    (wp.contentWidthPx >= 560 &&
      wp.contentWidthPx <= 1640 &&
      wp.leftMarginPx >= 110 &&
      wp.rightMarginPx >= 110 &&
      Math.abs(wp.leftMarginPx - wp.rightMarginPx) <= 90);
  const containerLayout = {
    probeViewportWidth: 1920,
    containerMode: isCenteredMax ? 'centered-max-width' : 'full-bleed',
    maxWidthPx: isCenteredMax ? (wp.explicitMaxWidthPx || wp.contentWidthPx) : null,
    contentWidthPx: wp.contentWidthPx,
    leftMarginPx: wp.leftMarginPx,
    rightMarginPx: wp.rightMarginPx,
  };
  const vw = s0.vw || width;
  const vh = s0.vh || height;

  // Detect ticker displacement over 750ms idle pause OR CSS marquee animation
  let tickerMovedPx = 0;
  for (let i = 0; i < Math.min(s0.topTickerCandidates.length, s0After.topTickerCandidates.length); i++) {
    const d = Math.abs(s0After.topTickerCandidates[i].left - s0.topTickerCandidates[i].left);
    if (d > tickerMovedPx) tickerMovedPx = +d.toFixed(1);
  }
  const hasTopTicker = s0.topTickerCandidates.length > 0 || tickerMovedPx >= 2;
  const tickerTransparentOverlay = hasTopTicker && s0.topTickerCandidates.some((t) => t.transparentOverlay);

  // Choose the cleanest non-wrapped scroll step for fixed vs moving classification
  const pairs = [
    { a: s0, b: s1 },
    { a: s0, b: s2 },
    { a: s1, b: s2 },
  ].filter((p) => Math.abs(p.b.scrollY - p.a.scrollY) >= 120);
  const refPair = pairs[0] || { a: s0, b: s1 };
  const scrollDelta = Math.abs(refPair.b.scrollY - refPair.a.scrollY);

  const lmByIdB = new Map(refPair.b.landmarks.map((l) => [l.id, l]));
  const fixedItems = [];
  for (const lA of refPair.a.landmarks) {
    const lB = lmByIdB.get(lA.id);
    const drift = lB ? Math.abs(lB.top - lA.top) : null;
    if (lA.isFixed || (scrollDelta >= 120 && drift !== null && drift <= 3.5)) {
      fixedItems.push({
        tag: lA.tag,
        cls: lA.cls,
        top: lA.top,
        left: lA.left,
        driftPx: drift ?? 0,
        text: lA.text,
      });
    }
  }
  const fixedChrome = {
    fixedCount: fixedItems.length,
    fixedTopTicker: hasTopTicker && fixedItems.some((f) => f.top <= 48),
    fixedNav: fixedItems.some((f) => f.tag === 'nav' || (f.top > 60 && f.top < vh * 0.72)),
    fixedWordmark: fixedItems.some((f) => f.tag === 'h1' || (f.top >= vh * 0.65 && f.left < vw * 0.4)),
    fixedBottomColophon: fixedItems.some((f) => f.tag === 'footer' || (f.top >= vh * 0.75 && f.left >= vw * 0.5)),
    items: fixedItems.slice(0, 12),
  };

  const mByIdB = new Map(refPair.b.media.map((m) => [m.id, m]));
  const movingMedia = [];
  let transformChangeCount = 0;
  for (const mA of refPair.a.media) {
    const mB = mByIdB.get(mA.id);
    if (!mB) continue;
    const dy = Math.abs(mB.top - mA.top);
    if (mA.transform !== mB.transform) transformChangeCount++;
    if (dy >= 80) {
      const ratio = scrollDelta > 0 ? +(dy / scrollDelta).toFixed(3) : 1;
      const centerPct = +(((mA.left + mA.width * 0.5) / vw) * 100).toFixed(1);
      const widthPct = +((mA.width / vw) * 100).toFixed(1);
      movingMedia.push({ dy: +dy.toFixed(1), scrollRatio: ratio, centerPct, widthPct });
    }
  }
  const median = (arr) => {
    if (!arr.length) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  };
  const medianCenterPct = median(movingMedia.map((m) => m.centerPct));
  const medianWidthPct = median(movingMedia.map((m) => m.widthPct));
  const medianScrollRatio = median(movingMedia.map((m) => m.scrollRatio));
  const isCenteredSingleColumn = movingMedia.length >= 2 && Math.abs(medianCenterPct - 50) <= 10 && medianWidthPct >= 18 && medianWidthPct <= 58;
  const hasInfiniteScrollLoop = s0.scrollY > 400 || s0.duplicateMediaRatio >= 2 || (s0.docHeight > vh * 6 && s3.scrollY < s2.scrollY);

  // Detect live SVG simulation (idle) and scroll-scrubbed internal group decomposition across scroll stops
  let hasIdleSvgSimulation = false;
  const s0SvgMap = new Map((s0.svgDiagrams || []).map((sv) => [sv.id, sv]));
  for (const svB of s0After.svgDiagrams || []) {
    const svA = s0SvgMap.get(svB.id);
    if (!svA) continue;
    const len = Math.min(svA.children.length, svB.children.length);
    for (let k = 0; k < len; k++) {
      const cA = svA.children[k];
      const cB = svB.children[k];
      if (
        Math.hypot(cB.relLeft - cA.relLeft, cB.relTop - cA.relTop) >= 2.5 ||
        cA.attrTransform !== cB.attrTransform ||
        cA.cssTransform !== cB.cssTransform ||
        cA.geomSig !== cB.geomSig
      ) {
        hasIdleSvgSimulation = true;
        break;
      }
    }
    if (hasIdleSvgSimulation) break;
  }

  const allScrollPairs = [
    { a: s0, b: s1 },
    { a: s0, b: s2 },
    { a: s1, b: s2 },
  ].filter((p) => Math.abs(p.b.scrollY - p.a.scrollY) >= 100);
  const svgTravelById = new Map();
  for (const { a, b } of allScrollPairs) {
    const bMap = new Map((b.svgDiagrams || []).map((sv) => [sv.id, sv]));
    for (const svA of a.svgDiagrams || []) {
      const svB = bMap.get(svA.id);
      if (!svB) continue;
      let entry = svgTravelById.get(svA.id);
      if (!entry) {
        entry = { maxTravel: 0, transformChanged: false };
        svgTravelById.set(svA.id, entry);
      }
      const len = Math.min(svA.children.length, svB.children.length);
      for (let k = 0; k < len; k++) {
        const cA = svA.children[k];
        const cB = svB.children[k];
        const d = Math.hypot(cB.relLeft - cA.relLeft, cB.relTop - cA.relTop);
        if (d > entry.maxTravel) entry.maxTravel = d;
        if (cA.attrTransform !== cB.attrTransform || cA.cssTransform !== cB.cssTransform) {
          entry.transformChanged = true;
        }
      }
    }
  }
  let scrubbedSvgCount = 0;
  let maxInternalTravelPx = 0;
  for (const entry of svgTravelById.values()) {
    if (entry.maxTravel >= 12 || (entry.transformChanged && entry.maxTravel >= 4)) {
      scrubbedSvgCount++;
      if (entry.maxTravel > maxInternalTravelPx) maxInternalTravelPx = entry.maxTravel;
    }
  }
  maxInternalTravelPx = Math.round(maxInternalTravelPx);
  const hasSvgScrollScrub = scrubbedSvgCount > 0;
  const svgDiagramMotion = {
    totalSvgCount: (s0.svgDiagrams || []).length,
    scrubbedSvgCount,
    maxInternalTravelPx,
    hasSvgScrollScrub,
    hasIdleSvgSimulation,
  };

  const hasInnerParallax = hasSvgScrollScrub || transformChangeCount > 0 || (movingMedia.length >= 2 && Math.abs(medianScrollRatio - 1) > 0.15);

  const scrollingMedia = {
    totalMediaCount: s0.media.length,
    movingCount: movingMedia.length,
    medianCenterPct,
    medianWidthPct,
    medianScrollRatio,
    isCenteredSingleColumn,
    hasInfiniteScrollLoop,
    duplicateMediaRatio: s0.duplicateMediaRatio,
    hasInnerParallax,
    hoverZoomRuleCount: s0.hoverZoomRuleCount,
  };

  let scrollArchetype = 'static-editorial-flow';
  if ((fixedChrome.fixedCount >= 2 || fixedChrome.fixedNav || fixedChrome.fixedWordmark) && isCenteredSingleColumn) {
    scrollArchetype = 'fixed-chrome-center-reel';
  } else if (s0.hasStickyStage) {
    scrollArchetype = 'sticky-aperture-showcase';
  } else if (hasSvgScrollScrub) {
    scrollArchetype = 'scroll-scrubbed-diagram-flow';
  } else if (hasInnerParallax) {
    scrollArchetype = 'editorial-parallax-flow';
  }

  const recommendedIdleLoopPolicy = s0.hasIdleMediaLoop
    ? 'ambient'
    : hasTopTicker
      ? 'ticker-only'
      : 'forbid';

  const motionDnaPromptBlock = [
    `## Live Motion & Scroll Physics DNA (${scrollArchetype})`,
    `- Scroll Archetype: ${scrollArchetype} (movingMedia=${movingMedia.length}, medianScrollRatio=${medianScrollRatio}, centerCol=${medianCenterPct}% wide=${medianWidthPct}%)`,
    `- Chrome Locks: fixedCount=${fixedChrome.fixedCount}, fixedNav=${fixedChrome.fixedNav}, fixedWordmark=${fixedChrome.fixedWordmark}, fixedBottomColophon=${fixedChrome.fixedBottomColophon}`,
    `- Top Ticker: hasTopTicker=${hasTopTicker} (transparentOverlay=${tickerTransparentOverlay}, moved750ms=${tickerMovedPx}px)`,
    `- Recommended Idle Policy: ${recommendedIdleLoopPolicy} (hasIdleMediaLoop=${s0.hasIdleMediaLoop}, hasTypewriterIntro=${s0.hasTypewriterIntro}, hasInfiniteScrollLoop=${hasInfiniteScrollLoop})`,
    `- Container Layout (1920px probe): ${containerLayout.containerMode}${containerLayout.maxWidthPx ? ` (maxWidth≈${containerLayout.maxWidthPx}px, margins=${containerLayout.leftMarginPx}px/${containerLayout.rightMarginPx}px)` : ''}`,
    `- SVG Diagram Choreography: scrollScrub=${svgDiagramMotion.hasSvgScrollScrub} (scrubbedSvgs=${svgDiagramMotion.scrubbedSvgCount}, maxTravel=${svgDiagramMotion.maxInternalTravelPx}px, idleSim=${svgDiagramMotion.hasIdleSvgSimulation})`,
  ].join('\n');

  // Render 2x2 Live Motion & Scroll Decompile Diagnostic Sheet
  const sheetPath = path.join(outDir, 'motion-decompile-sheet.png');
  const stopTitles = [
    `S0 · INITIAL (y=${s0.scrollY}px)`,
    `S1 · +420px (y=${s1.scrollY}px)`,
    `S2 · +780px (y=${s2.scrollY}px)`,
    `S3 · +1200px (y=${s3.scrollY}px)`,
  ];
  const framesHtml = shotPaths
    .map((p, idx) => `<div class="shot"><img src="${fileToDataUri(p)}" alt="Stop ${idx}" /><div class="cap">${escapeHtml(stopTitles[idx])}</div></div>`)
    .join('');

  const sheetHtml = `<!doctype html><html><head><meta charset="utf-8" /><style>
    * { box-sizing:border-box; }
    body { margin:0; padding:24px 28px; background:#0D0F14; color:#F4F3EF; font-family:-apple-system,"Segoe UI",sans-serif; }
    .hdr { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:1px solid #262B36; padding-bottom:12px; margin-bottom:18px; }
    .tag { font-size:11px; letter-spacing:0.08em; color:#00FFB3; font-weight:700; text-transform:uppercase; }
    h1 { margin:4px 0 0; font-size:18px; }
    .arch { font-family:Consolas,monospace; font-size:13px; color:#FF8457; font-weight:700; }
    .main { display:grid; grid-template-columns:1.35fr 0.65fr; gap:18px; }
    .shots { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
    .shot { background:#151820; border:1px solid #262B36; overflow:hidden; }
    .shot img { width:100%; aspect-ratio:${width}/${height}; object-fit:cover; display:block; }
    .cap { padding:6px 10px; font-family:Consolas,monospace; font-size:11px; color:#A7F3D0; }
    .panel { display:grid; gap:12px; align-content:start; }
    .box { background:#151820; border:1px solid #262B36; padding:14px; }
    .box h2 { margin:0 0 8px; font-size:12px; letter-spacing:0.08em; text-transform:uppercase; color:#9CA3AF; }
    .kv { display:grid; grid-template-columns:1fr auto; gap:6px 12px; font-family:Consolas,monospace; font-size:12px; }
    .kv span { color:#9CA3AF; }
    .kv strong { color:#F9FAFB; }
    pre { margin:0; white-space:pre-wrap; font-family:Consolas,monospace; font-size:11px; line-height:1.5; color:#D1D5DB; }
  </style></head><body>
    <div class="hdr">
      <div><div class="tag">DESIGNFLOW v0.10.3 · LIVE CDP MOTION &amp; SCROLL PHYSICS DECOMPILER</div><h1>${escapeHtml(urlOrFile)}</h1></div>
      <div class="arch">${escapeHtml(scrollArchetype)} · idle=${escapeHtml(recommendedIdleLoopPolicy)}</div>
    </div>
    <div class="main">
      <div class="shots">${framesHtml}</div>
      <div class="panel">
        <div class="box">
          <h2>Fixed Chrome vs Scrolling Media</h2>
          <div class="kv">
            <span>fixedCount</span><strong>${fixedChrome.fixedCount}</strong>
            <span>fixedNav / Wordmark</span><strong>${fixedChrome.fixedNav} / ${fixedChrome.fixedWordmark}</strong>
            <span>containerMode (1920w)</span><strong>${containerLayout.containerMode}${containerLayout.maxWidthPx ? ` (${containerLayout.maxWidthPx}px)` : ''}</strong>
            <span>movingMedia / Ratio</span><strong>${movingMedia.length} / ${medianScrollRatio}x</strong>
            <span>svgScrollScrub / Travel</span><strong>${svgDiagramMotion.scrubbedSvgCount} (${svgDiagramMotion.maxInternalTravelPx}px)</strong>
            <span>centerCol (x / w)</span><strong>${medianCenterPct}% / ${medianWidthPct}%</strong>
            <span>infiniteLoop / dupRatio</span><strong>${hasInfiniteScrollLoop} (${s0.duplicateMediaRatio}x)</strong>
            <span>topTicker / transparent</span><strong>${hasTopTicker} / ${tickerTransparentOverlay}</strong>
            <span>typewriterIntro</span><strong>${s0.hasTypewriterIntro}</strong>
            <span>innerParallax / hoverZoom</span><strong>${hasInnerParallax} / ${s0.hoverZoomRuleCount}</strong>
          </div>
        </div>
        <div class="box">
          <h2>Motion DNA Prompt Block</h2>
          <pre>${escapeHtml(motionDnaPromptBlock)}</pre>
        </div>
      </div>
    </div>
  </body></html>`;
  runChromeScreenshotFromHtml(sheetHtml, sheetPath, { width: 1520, height: 860, virtualTimeMs: 2200 });

  const motionBlueprint = {
    schemaVersion: 'designflow-motion-blueprint-v1',
    createdAt: new Date().toISOString(),
    sourceUrl: urlOrFile,
    viewport: { width, height },
    initialScrollY: s0.scrollY,
    docHeight: s0.docHeight,
    scrollArchetype,
    recommendedIdleLoopPolicy,
    containerLayout,
    svgDiagramMotion,
    fixedChrome,
    scrollingMedia,
    topTicker: {
      hasTopTicker,
      transparentOverlay: tickerTransparentOverlay,
      movedPx750ms: tickerMovedPx,
      samples: s0.topTickerCandidates.slice(0, 4),
    },
    hasIdleMediaLoop: s0.hasIdleMediaLoop,
    infiniteMediaLoops: s0.infiniteMediaLoops,
    hasTypewriterIntro: s0.hasTypewriterIntro,
    motionDnaPromptBlock,
    sheetPath,
    stopShots: shotPaths,
  };
  const jsonPath = path.join(outDir, 'motion-blueprint.json');
  fs.writeFileSync(jsonPath, JSON.stringify(motionBlueprint, null, 2), 'utf8');
  return { ...motionBlueprint, jsonPath };
}

async function cmdDecompileLive() {
  const urlArg = getFlag('--url', getFlag('--live-url', null));
  const cdpEndpointArg = getFlag('--cdp-endpoint', null);
  if (!urlArg && !cdpEndpointArg) {
    throw new Error('Usage: --decompile-live (--url <urlOrHtmlOrDir> | --cdp-endpoint <http://127.0.0.1:PORT> [--url <targetFilter>]) [--size 1440x900] [--max-selectors 12] --out <dir>');
  }
  const sizeStr = getFlag('--size', '1440x900');
  const [vw, vh] = sizeStr.split('x').map((n) => Math.max(320, Number(n) || 900));
  const maxSelectors = Math.max(1, Math.min(24, Number(getFlag('--max-selectors', '12')) || 12));
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'stage1-live-decompile')));
  const result = await runDecompileLive({
    urlArg,
    cdpEndpointArg,
    width: vw,
    height: vh,
    maxSelectors,
    outDir,
    withStaticServer,
    findBrowser,
    runChromeScreenshotFromHtml,
    fileToDataUri,
    escapeHtml,
    ensureDir,
  });
  console.log(JSON.stringify(result, null, 2));
}

async function cmdDecompileMotion() {
  const urlArg = getFlag('--url', getFlag('--live-url', null));
  if (!urlArg) throw new Error('Usage: --decompile-motion --url <urlOrHtml> [--size 1440x810] --out <outDir>');
  const sizeStr = getFlag('--size', '1440x810');
  const [vw, vh] = sizeStr.split('x').map((n) => Math.max(320, Number(n) || 810));
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'stage1-motion')));
  const result = await decompileLiveMotionViaCdp(urlArg, outDir, { width: vw, height: vh });
  console.log(`[DECOMPILE-MOTION] archetype=${result.scrollArchetype} | idle=${result.recommendedIdleLoopPolicy} | fixed=${result.fixedChrome.fixedCount} | movingMedia=${result.scrollingMedia.movingCount} -> ${result.sheetPath}`);
  console.log(JSON.stringify(result, null, 2));
}

async function cmdDecompile() {
  const spaceArg = getFlag('--space-ref');
  if (!spaceArg) throw new Error('Usage: --decompile --space-ref <imgOrIndex> [--color-ref <imgOrIndex>] [--harvest-file <harvest.json>] [--live-url <urlOrHtml>] [--with-motion] --out <outDir>');
  const colorArg = getFlag('--color-ref', null);
  const harvestFile = getFlag('--harvest-file', null);
  const liveUrlFlag = getFlag('--live-url', null);
  const withMotion = hasFlag('--with-motion');
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'stage1-decompile')));
  ensureDir(outDir);

  const spaceItem = resolveReferenceItem(spaceArg, harvestFile);
  const spacePath = resolveReferenceInput(spaceArg, harvestFile);
  const colorPath = colorArg ? resolveReferenceInput(colorArg, harvestFile) : spacePath;
  const resolvedLiveUrl = liveUrlFlag || (withMotion ? spaceItem?.liveUrl : null) || null;
  const withRea = hasFlag('--with-rea');

  const spaceStats = await analyzeImageViaChrome(spacePath);
  const colorStats = colorPath === spacePath ? spaceStats : await analyzeImageViaChrome(colorPath);

  const sk = spaceStats.spatialSkeleton;
  const cs = colorStats.colorShare;
  const polarity = colorStats.polarity;
  const fg = sk.focalAnchorBox;
  const quietTxt = sk.quietZones.length ? sk.quietZones.join(', ') : 'perimeter margins';

  const invariantCraftRules = [
    `Palette area share (Mood C): Primary background ${cs[0]?.hex} (${cs[0]?.sharePct}%), secondary ${cs[1]?.hex} (${cs[1]?.sharePct}%), focal/accent ${cs[2]?.hex} (${cs[2]?.sharePct}%).`,
    `Focal Exclusivity: Anchor the single dominant visual hero inside normalized box (x=${fg.x}, y=${fg.y}, w=${fg.w}, h=${fg.h}). Keep secondary UI quiet.`,
    `Active Negative Space: Preserve ~${Math.round(sk.emptySpaceRatio * 100)}% breathing empty space (asymmetryIndex=${sk.asymmetryIndex}); keep [${quietTxt}] visibly uncluttered.`,
    `Zero Unapproved Framing: Do NOT invent rounded SaaS cards, pill badges, or arbitrary borders absent from the reference skeleton.`,
    `Copy Density Cap: Keep above-the-fold visible words <= 55 with high display-to-body scale tension.`,
  ];

  const motionBlueprint = resolvedLiveUrl
    ? await decompileLiveMotionViaCdp(resolvedLiveUrl, path.join(outDir, 'motion'), { width: 1440, height: 810 })
    : null;

  if (motionBlueprint?.containerLayout?.containerMode === 'centered-max-width' && motionBlueprint.containerLayout.maxWidthPx) {
    invariantCraftRules.push(
      `Container Constraint: Center the page layout inside a max-width ~${motionBlueprint.containerLayout.maxWidthPx}px editorial container with quiet outer margins on wide viewports (do NOT stretch content 100vw edge-to-edge).`
    );
  }

  const visualKeyframePromptBlock = [
    `## Ceiling Visual-First Keyframe Contract`,
    `- Polarity: ${polarity.toUpperCase()} canvas anchored by ${cs[0]?.hex} (${cs[0]?.sharePct}% area), secondary ${cs[1]?.hex} (${cs[1]?.sharePct}%), crisp focal highlight ${cs[2]?.hex} (${cs[2]?.sharePct}%).`,
    `- Spatial Skeleton: Place ONE dominant focal visual inside normalized box [x=${fg.x}, y=${fg.y}, w=${fg.w}, h=${fg.h}] with ~${Math.round(sk.emptySpaceRatio * 100)}% open active negative space.`,
    `- Quiet Zones to Keep Open: ${quietTxt} (do not fill with extra cards, badges, or telemetry stamps).`,
    `- Deliverable Requirement: Render a COMPLETE finished 16:10 editorial website hero composition (clean typography, minimal navigation, single focal subject, generous margin) as one cohesive graphic artwork — zero lorem ipsum, zero watermarks.`,
    ...(motionBlueprint ? ['', motionBlueprint.motionDnaPromptBlock] : []),
  ].join('\n');

  // Render blueprint-overlay.png (1440x760)
  const spaceUri = fileToDataUri(spacePath);
  const cellsOverlay = sk.cells
    .map((c) => {
      const alpha = Math.min(0.45, c.normSal * 0.4).toFixed(2);
      return `<div style="background:rgba(255,36,0,${alpha});border:1px solid rgba(255,255,255,0.08);"></div>`;
    })
    .join('');

  const colorBar = cs
    .map((c) => `<div style="width:${c.sharePct}%;background:${c.hex};height:100%;" title="${c.hex} (${c.sharePct}%)"></div>`)
    .join('');

  const colorSwatches = cs
    .map(
      (c) => `<div class="swatch">
        <span class="chip" style="background:${c.hex};"></span>
        <code>${c.hex}</code>
        <span>${c.sharePct}%</span>
      </div>`
    )
    .join('');

  const overlayHtml = `<!doctype html><html><head><meta charset="utf-8" /><style>
    * { box-sizing: border-box; }
    body {
      margin: 0; padding: 28px 34px;
      background: #0E1015; color: #F4F3EF;
      font-family: "Segoe UI", "Noto Sans KR", sans-serif;
    }
    .hdr { display: flex; justify-content: space-between; border-bottom: 1px solid #262A34; padding-bottom: 12px; margin-bottom: 22px; }
    .hdr h1 { margin: 0; font-size: 18px; letter-spacing: 0.08em; }
    .hdr span { font-family: Consolas, monospace; font-size: 12px; color: #9EA4B0; }
    .main { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 28px; align-items: start; }
    .ref-frame { position: relative; width: 100%; aspect-ratio: 16 / 10; border: 1px solid #2C313D; overflow: hidden; background: #000; }
    .ref-frame img { width: 100%; height: 100%; object-fit: cover; display: block; opacity: 0.88; }
    .grid12x8 {
      position: absolute; inset: 0;
      display: grid; grid-template-columns: repeat(12, 1fr); grid-template-rows: repeat(8, 1fr);
    }
    .focal-box {
      position: absolute;
      left: ${(fg.x * 100).toFixed(2)}%; top: ${(fg.y * 100).toFixed(2)}%;
      width: ${(fg.w * 100).toFixed(2)}%; height: ${(fg.h * 100).toFixed(2)}%;
      border: 2px solid #00FFB3; background: rgba(0, 255, 179, 0.08);
    }
    .focal-tag {
      position: absolute; top: -22px; left: 0; background: #00FFB3; color: #091014;
      font-family: Consolas, monospace; font-size: 11px; font-weight: 700; padding: 2px 6px;
    }
    .panel { display: grid; gap: 18px; }
    .box { background: #151820; border: 1px solid #262B36; padding: 16px; }
    .box h2 { margin: 0 0 10px; font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase; color: #9EA4B0; }
    .bar { display: flex; height: 26px; width: 100%; border: 1px solid #2E3442; margin-bottom: 12px; }
    .swatches { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
    .swatch { display: flex; align-items: center; gap: 8px; font-family: Consolas, monospace; font-size: 12px; }
    .chip { width: 16px; height: 16px; border: 1px solid rgba(255,255,255,0.25); display: inline-block; }
    .quads { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-family: Consolas, monospace; font-size: 12px; }
    .qcell { background: #0E1015; border: 1px solid #262B36; padding: 10px; display: flex; justify-content: space-between; }
    .rules { margin: 0; padding-left: 18px; font-size: 12px; line-height: 1.6; color: #D4D7E0; }
  </style></head><body>
    <div class="hdr">
      <h1>CEILING-TASTE · SPATIAL &amp; MOOD C BLUEPRINT</h1>
      <span>Polarity: ${polarity.toUpperCase()} · Empty Space: ${Math.round(sk.emptySpaceRatio * 100)}% · Asymmetry: ${sk.asymmetryIndex}</span>
    </div>
    <div class="main">
      <div>
        <div class="ref-frame">
          <img src="${spaceUri}" alt="Space reference" />
          <div class="grid12x8">${cellsOverlay}</div>
          <div class="focal-box"><span class="focal-tag">FOCAL ANCHOR BOX</span></div>
        </div>
      </div>
      <div class="panel">
        <div class="box">
          <h2>Mood C · Color Area Share</h2>
          <div class="bar">${colorBar}</div>
          <div class="swatches">${colorSwatches}</div>
        </div>
        <div class="box">
          <h2>Quadrant Salience Mass (Quiet: ${escapeHtml(quietTxt)})</h2>
          <div class="quads">
            <div class="qcell"><span>topLeft</span><strong>${(sk.quadrantMass.topLeft * 100).toFixed(1)}%</strong></div>
            <div class="qcell"><span>topRight</span><strong>${(sk.quadrantMass.topRight * 100).toFixed(1)}%</strong></div>
            <div class="qcell"><span>bottomLeft</span><strong>${(sk.quadrantMass.bottomLeft * 100).toFixed(1)}%</strong></div>
            <div class="qcell"><span>bottomRight</span><strong>${(sk.quadrantMass.bottomRight * 100).toFixed(1)}%</strong></div>
          </div>
        </div>
        <div class="box">
          <h2>Invariant Craft Rules</h2>
          <ol class="rules">${invariantCraftRules.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}</ol>
        </div>
      </div>
    </div>
  </body></html>`;

  const overlayPath = path.join(outDir, 'blueprint-overlay.png');
  runChromeScreenshotFromHtml(overlayHtml, overlayPath, { width: 1440, height: 760, virtualTimeMs: 2200 });

  const blueprint = {
    schemaVersion: 'ceiling-blueprint-v1',
    createdAt: new Date().toISOString(),
    spaceRefPath: spacePath,
    colorRefPath: colorPath,
    ...(resolvedLiveUrl ? { liveUrl: resolvedLiveUrl } : {}),
    polarity,
    colorShare: cs,
    spatialSkeleton: sk,
    invariantCraftRules,
    ...(motionBlueprint ? { motionBlueprint } : {}),
    visualKeyframePromptBlock,
    overlayPath,
  };
  if (withRea && resolvedLiveUrl) {
    try {
      blueprint.liveDecompile = await runDecompileLive({
        urlArg: resolvedLiveUrl,
        width: 1440,
        height: 900,
        maxSelectors: 12,
        outDir: path.join(outDir, 'live-decompile'),
        withStaticServer,
        findBrowser,
        runChromeScreenshotFromHtml,
        fileToDataUri,
        escapeHtml,
        ensureDir,
      });
    } catch (err) {
      blueprint.liveDecompileError = err.message;
    }
  }
  const bpPath = path.join(outDir, 'blueprint.json');
  fs.writeFileSync(bpPath, JSON.stringify(blueprint, null, 2), 'utf8');
  console.log(`[DECOMPILE] polarity=${polarity} emptySpace=${Math.round(sk.emptySpaceRatio * 100)}% -> ${bpPath}`);
  console.log(JSON.stringify(blueprint, null, 2));
}

// ---------------------------------------------------------------------------
// 3. --keyframe-board: Score Visual-First Keyframes + 10% Coordinate Grids
// ---------------------------------------------------------------------------

function boxIoU(a, b) {
  const x0 = Math.max(a.x, b.x);
  const y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w);
  const y1 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}

function rgbDist(rgbA, rgbB) {
  return Math.hypot(rgbA[0] - rgbB[0], rgbA[1] - rgbB[1], rgbA[2] - rgbB[2]) / 441.67;
}

async function cmdKeyframeBoard() {
  const kfInput = getFlag('--keyframes');
  if (!kfInput) throw new Error('Usage: --keyframe-board --keyframes <dirOrCsvFiles> [--blueprint <blueprint.json>] [--story-blueprint <story-blueprint.json>] --out <outDir>');
  const bpFlag = getFlag('--blueprint', null);
  const storyFlag = getFlag('--story-blueprint', null);
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'stage2-keyframes')));
  const gridsDir = path.join(outDir, 'grids');
  ensureDir(gridsDir);

  let entries = [];
  if (fs.existsSync(path.resolve(kfInput)) && fs.statSync(path.resolve(kfInput)).isDirectory()) {
    const dir = path.resolve(kfInput);
    const dirItems = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const ent of dirItems) {
      if (ent.isFile() && /\.(png|jpe?g|webp)$/i.test(ent.name)) {
        const f = path.join(dir, ent.name);
        entries.push({ path: f, group: null, groupIdx: 0 });
      } else if (ent.isDirectory()) {
        const subDir = path.join(dir, ent.name);
        const subFiles = fs
          .readdirSync(subDir, { withFileTypes: true })
          .filter((s) => s.isFile() && /\.(png|jpe?g|webp)$/i.test(s.name))
          .sort((a, b) => a.name.localeCompare(b.name));
        subFiles.forEach((sf, sIdx) => {
          entries.push({ path: path.join(subDir, sf.name), group: ent.name, groupIdx: sIdx + 1 });
        });
      }
    }
  } else {
    entries = kfInput
      .split(',')
      .map((s) => path.resolve(s.trim()))
      .filter((f) => fs.existsSync(f))
      .map((f) => ({ path: f, group: null, groupIdx: 0 }));
  }
  if (!entries.length) throw new Error(`No keyframe images found at: ${kfInput}`);

  const blueprint = bpFlag && fs.existsSync(path.resolve(bpFlag))
    ? JSON.parse(fs.readFileSync(path.resolve(bpFlag), 'utf8'))
    : null;
  const storyBlueprint = storyFlag && fs.existsSync(path.resolve(storyFlag))
    ? JSON.parse(fs.readFileSync(path.resolve(storyFlag), 'utf8'))
    : null;
  const storyPlumbLines = Array.isArray(storyBlueprint?.plumbLines)
    ? storyBlueprint.plumbLines.map(Number).filter((n) => Number.isFinite(n) && n >= 0 && n <= 100)
    : [];

  const labels = ['A', 'B', 'C', 'D', 'E', 'F'];
  const items = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const f = entry.path;
    const rawId = path.basename(f, path.extname(f));
    const badge = entry.group ? `${entry.group}-${entry.groupIdx}` : labels[i] || String(i + 1);
    const id = entry.group ? badge : rawId;
    const safeGridId = id.replace(/[^a-zA-Z0-9._-]+/g, '_');
    const stats = await analyzeImageViaChrome(f);

    let blueprintAlignment = 80;
    if (blueprint) {
      const targetEmpty = blueprint.spatialSkeleton?.emptySpaceRatio ?? 0.55;
      const emptyDelta = Math.abs((stats.spatialSkeleton?.emptySpaceRatio ?? 0.55) - targetEmpty);
      const emptyScore = Math.max(0, 1 - emptyDelta * 1.8);

      const focalIou = boxIoU(stats.spatialSkeleton.focalAnchorBox, blueprint.spatialSkeleton.focalAnchorBox);
      const focalScore = Math.min(1, 0.35 + focalIou * 0.85);

      const pDist = rgbDist(stats.colorShare[0].rgb, blueprint.colorShare[0].rgb);
      const palScore = Math.max(0, 1 - pDist * 1.6);

      blueprintAlignment = +(100 * (0.4 * emptyScore + 0.3 * focalScore + 0.3 * palScore)).toFixed(1);
    }

    // Generate 10% X/Y coordinate ruler grid overlay (<id>__grid.png)
    const uri = fileToDataUri(f);
    const rulerLinesX = Array.from({ length: 9 }, (_, k) => {
      const pct = (k + 1) * 10;
      return `<div class="vx" style="left:${pct}%;"><span>${pct}%</span></div>`;
    }).join('');
    const rulerLinesY = Array.from({ length: 9 }, (_, k) => {
      const pct = (k + 1) * 10;
      return `<div class="hy" style="top:${pct}%;"><span>${pct}%</span></div>`;
    }).join('');
    const plumbOverlayLines = storyPlumbLines
      .map((pct) => `<div class="plumb" style="left:${pct}%;"><span>PLUMB ${pct}%</span></div>`)
      .join('');
    const gridHtml = `<!doctype html><html><head><meta charset="utf-8" /><style>
      * { box-sizing: border-box; }
      body { margin: 0; background: #000; position: relative; width: 1440px; height: 810px; overflow: hidden; font-family: Consolas, monospace; }
      img { width: 100%; height: 100%; object-fit: contain; display: block; }
      .vx { position: absolute; top: 0; bottom: 0; width: 1px; background: rgba(0, 255, 179, 0.42); }
      .vx span { position: absolute; top: 4px; left: 3px; font-size: 11px; background: rgba(0,0,0,0.75); color: #00FFB3; padding: 1px 4px; }
      .hy { position: absolute; left: 0; right: 0; height: 1px; background: rgba(0, 255, 179, 0.42); }
      .hy span { position: absolute; left: 4px; top: 3px; font-size: 11px; background: rgba(0,0,0,0.75); color: #00FFB3; padding: 1px 4px; }
      .plumb { position: absolute; top: 0; bottom: 0; width: 0; border-left: 2px dashed rgba(255, 90, 31, 0.88); z-index: 3; }
      .plumb span { position: absolute; bottom: 6px; left: 4px; font-size: 11px; font-weight: 700; background: rgba(14,16,21,0.9); color: #FF5A1F; border: 1px solid rgba(255,90,31,0.6); padding: 1px 5px; white-space: nowrap; }
    </style></head><body>
      <img src="${uri}" alt="${escapeHtml(id)}" />
      ${rulerLinesX}
      ${rulerLinesY}
      ${plumbOverlayLines}
    </body></html>`;
    const gridPath = path.join(gridsDir, `${safeGridId}__grid.png`);
    runChromeScreenshotFromHtml(gridHtml, gridPath, { width: 1440, height: 810, virtualTimeMs: 1800 });

    items.push({
      badge,
      id,
      rawFile: path.basename(f),
      path: f,
      gridPath,
      blueprintAlignment,
      polarity: stats.polarity,
      primaryHex: stats.colorShare[0]?.hex,
      emptySpaceRatio: stats.spatialSkeleton.emptySpaceRatio,
      focalAnchorBox: stats.spatialSkeleton.focalAnchorBox,
    });
  }

  // Render keyframe-board.png (dynamic rows for 1-3 vs 4-6+ cards)
  const cards = items
    .map((it) => {
      const uri = fileToDataUri(it.path);
      return `<div class="card">
        <div class="shot">
          <img src="${uri}" alt="${escapeHtml(it.id)}" />
          <span class="badge">[${it.badge}]</span>
        </div>
        <div class="meta">
          <strong>${escapeHtml(it.id)}</strong>
          <span>Align=${it.blueprintAlignment} · Empty=${Math.round(it.emptySpaceRatio * 100)}% · ${it.primaryHex}</span>
        </div>
      </div>`;
    })
    .join('');

  const rows = Math.max(1, Math.ceil(items.length / 3));
  const boardHeight = rows === 1 ? 620 : 140 + rows * 370;

  const boardHtml = `<!doctype html><html><head><meta charset="utf-8" /><style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 26px 32px; background: #0E1015; color: #F4F3EF; font-family: "Segoe UI", "Noto Sans KR", sans-serif; }
    .hdr { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1px solid #262A34; padding-bottom: 12px; margin-bottom: 20px; }
    .hdr h1 { margin: 0; font-size: 18px; letter-spacing: 0.08em; }
    .hdr span { font-size: 12px; color: #9BA0AC; }
    .row { display: grid; grid-template-columns: repeat(${Math.min(3, Math.max(1, items.length))}, minmax(0, 1fr)); gap: 20px; }
    .card { background: #151820; border: 1px solid #262B36; overflow: hidden; }
    .shot { position: relative; aspect-ratio: 16 / 9; background: #0B0D11; }
    .shot img { width: 100%; height: 100%; object-fit: contain; display: block; }
    .badge { position: absolute; top: 10px; left: 10px; background: #FF2400; color: #FFF; font-family: Consolas, monospace; font-weight: 700; font-size: 14px; padding: 4px 10px; }
    .meta { padding: 12px 14px; display: grid; gap: 4px; }
    .meta strong { font-size: 14px; }
    .meta span { font-family: Consolas, monospace; font-size: 11px; color: #9BA0AC; }
  </style></head><body>
    <div class="hdr">
      <h1>CEILING-TASTE · STAGE 2 VISUAL-FIRST KEYFRAME BOARD</h1>
      <span>Approve the visual image itself BEFORE writing any HTML/CSS</span>
    </div>
    <div class="row">${cards}</div>
  </body></html>`;

  const boardPath = path.join(outDir, 'keyframe-board.png');
  runChromeScreenshotFromHtml(boardHtml, boardPath, { width: 1560, height: boardHeight, virtualTimeMs: 2200 });

  const sorted = [...items].sort((a, b) => b.blueprintAlignment - a.blueprintAlignment);
  const report = {
    schemaVersion: 'ceiling-keyframes-v1',
    boardPath,
    ...(storyPlumbLines.length ? { plumbLines: storyPlumbLines } : {}),
    items,
    askQuestionPayload: {
      question: '시안 이미지(Keyframe) 중 그림 자체로 가장 완성도가 높아 웹으로 이식할 시안을 골라주세요.',
      is_multi_select: false,
      options: [
        ...sorted.map((it, idx) => `${idx === 0 ? '(Recommended) ' : ''}[${it.badge}] ${it.id} (Align=${it.blueprintAlignment}, Empty=${Math.round(it.emptySpaceRatio * 100)}%)`),
        '시안 수정 / 재 생성 (원하는 수정사항 직접 입력)',
      ],
    },
  };
  const reportPath = path.join(outDir, 'keyframes-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
  console.log(`[KEYFRAME-BOARD] ${items.length} keyframe(s) -> ${boardPath}`);
  console.log(JSON.stringify(report, null, 2));
}

// ---------------------------------------------------------------------------
// 4. --optical-diff: 1:1 Target Keyframe vs Live HTML Render & Over-Framing Probe
// ---------------------------------------------------------------------------

function buildScrolledHtml(absHtml, { sectionSel = null, scrollY = 0 } = {}) {
  const rawHtml = fs.readFileSync(absHtml, 'utf8');
  const baseHref = pathToFileURL(path.dirname(absHtml) + path.sep).href;
  const scrollInitScript = sectionSel || scrollY > 0
    ? `<style id="ceiling-instant-scroll">html { overflow: hidden !important; height: 100vh !important; }</style><script id="ceiling-scroll-init">
      (() => {
        const shift = () => {
          const sel = ${JSON.stringify(sectionSel)};
          const sy = ${Number(scrollY) || 0};
          let offset = sy;
          if (sel) {
            const el = document.querySelector(sel);
            if (el) {
              document.body.style.transform = 'none';
              offset = Math.round(el.getBoundingClientRect().top);
            }
          }
          if (offset > 0) {
            document.body.style.transform = 'translateY(' + (-offset) + 'px)';
          }
        };
        document.addEventListener('DOMContentLoaded', shift);
        window.addEventListener('load', () => { shift(); requestAnimationFrame(shift); });
        window.addEventListener('resize', shift);
      })();
    </script>`
    : '';

  let injected = rawHtml.includes('<head>')
    ? rawHtml.replace('<head>', `<head><base href="${baseHref}" />`)
    : `<base href="${baseHref}" />` + rawHtml;
  if (scrollInitScript) {
    injected = injected.includes('</head>')
      ? injected.replace('</head>', `${scrollInitScript}</head>`)
      : scrollInitScript + injected;
  }
  return injected;
}

function probeHtmlOverFraming(htmlPath, width, height, { sectionSel = null, scrollY = 0 } = {}) {
  const absHtml = path.resolve(htmlPath);
  const injectedBase = buildScrolledHtml(absHtml, { sectionSel, scrollY });
  const probeScript = `<script id="ceiling-overframing-probe">
    (() => {
      const sel = ${JSON.stringify(sectionSel)};
      const sy = ${Number(scrollY) || 0};
      let offset = sy;
      if (sel) {
        const el = document.querySelector(sel);
        if (el) {
          document.body.style.transform = 'none';
          offset = Math.round(el.getBoundingClientRect().top);
        }
      }
      if (offset > 0) {
        document.body.style.transform = 'translateY(' + (-offset) + 'px)';
      }
      const vw = ${width}, vh = ${height};
      let borderedBoxes = 0, pillBadges = 0, rawRangeSliders = 0;
      const samples = [];
      for (const el of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
        const r = el.getBoundingClientRect();
        if (r.top >= vh || r.bottom <= 0 || r.width <= 0 || r.height <= 0) continue;
        if (el.tagName === 'INPUT' && String(el.type).toLowerCase() === 'range') {
          rawRangeSliders++;
        }
        const bw = parseFloat(cs.borderTopWidth) || parseFloat(cs.borderLeftWidth) || 0;
        const br = parseFloat(cs.borderTopLeftRadius) || 0;
        if (bw >= 1 && r.width > 80 && r.height > 36) {
          borderedBoxes++;
          if (samples.length < 6) samples.push(el.tagName.toLowerCase() + (el.className ? '.' + String(el.className).trim().split(/\\s+/)[0] : ''));
        }
        if (br >= 99 && r.width > 24 && r.height >= 16 && r.height <= 64) {
          pillBadges++;
        }
      }
      const words = (document.body.innerText || '').trim().split(/\\s+/).filter(Boolean).length;
      const pre = document.createElement('pre');
      pre.id = 'ceiling-json';
      pre.textContent = JSON.stringify({ borderedBoxes, pillBadges, rawRangeSliders, aboveFoldWords: words, samples });
      document.body.appendChild(pre);
    })();
  </script>`;
  const injected = injectedBase.includes('</body>')
    ? injectedBase.replace('</body>', `${probeScript}</body>`)
    : injectedBase + probeScript;

  const dom = runChromeDumpDom(injected, { windowSize: `${width},${height}`, virtualTimeMs: 1800 });
  const m = dom.match(/<pre id="ceiling-json">([\s\S]*?)<\/pre>/);
  if (!m || !m[1]) return { borderedBoxes: 0, pillBadges: 0, rawRangeSliders: 0, aboveFoldWords: 0, samples: [] };
  return JSON.parse(decodeHtmlEntities(m[1]));
}

async function cmdOpticalDiff() {
  const targetArg = getFlag('--target');
  const htmlArg = getFlag('--html', null);
  const renderArg = getFlag('--render', null);
  const sectionSel = getFlag('--section', null);
  const scrollY = Number(getFlag('--scroll-y', '0')) || 0;
  if (!targetArg || (!htmlArg && !renderArg)) {
    throw new Error('Usage: --optical-diff --target <keyframeImg> (--html <htmlOrDir> | --render <renderPng>) [--section <selector> | --scroll-y <px>] --out <outDir> [--size 1440x900]');
  }
  const targetPath = path.resolve(targetArg);
  if (!fs.existsSync(targetPath)) throw new Error(`Target keyframe not found: ${targetPath}`);

  const sizeStr = getFlag('--size', '1440x900');
  const [vw, vh] = sizeStr.split('x').map((n) => Math.max(320, Number(n) || 900));
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'stage3-diff')));
  ensureDir(outDir);

  let liveRenderPath;
  let overFraming = { borderedBoxes: 0, pillBadges: 0, rawRangeSliders: 0, aboveFoldWords: 0, samples: [] };

  if (htmlArg) {
    let htmlFile = path.resolve(htmlArg);
    if (fs.existsSync(htmlFile) && fs.statSync(htmlFile).isDirectory()) {
      const candidate = path.join(htmlFile, 'index.html');
      if (!fs.existsSync(candidate)) {
        const first = fs.readdirSync(htmlFile).find((f) => /\.html?$/i.test(f));
        if (!first) throw new Error(`No HTML file found in ${htmlFile}`);
        htmlFile = path.join(htmlFile, first);
      } else {
        htmlFile = candidate;
      }
    }
    if (!fs.existsSync(htmlFile)) throw new Error(`HTML file not found: ${htmlFile}`);
    liveRenderPath = path.join(outDir, 'live-render.png');
    if (sectionSel || scrollY > 0) {
      const scrolledHtml = buildScrolledHtml(htmlFile, { sectionSel, scrollY });
      runChromeScreenshotFromHtml(scrolledHtml, liveRenderPath, { width: vw, height: vh, virtualTimeMs: 2200 });
    } else {
      runChromeScreenshotFromUrlOrFile(htmlFile, liveRenderPath, { width: vw, height: vh, virtualTimeMs: 2200 });
    }
    overFraming = probeHtmlOverFraming(htmlFile, vw, vh, { sectionSel, scrollY });
  } else {
    liveRenderPath = path.resolve(renderArg);
    if (!fs.existsSync(liveRenderPath)) throw new Error(`Render PNG not found: ${liveRenderPath}`);
  }

  // Compute perceptual diff + Ghost overlay + Error heatmap inside Headless Chrome
  const targetUri = fileToDataUri(targetPath);
  const liveUri = fileToDataUri(liveRenderPath);

  const diffComputeHtml = `<!doctype html><html><body>
    <img id="imgT" src="${targetUri}" />
    <img id="imgL" src="${liveUri}" />
    <canvas id="ct" width="320" height="200"></canvas>
    <canvas id="cl" width="320" height="200"></canvas>
    <canvas id="ch" width="320" height="200"></canvas>
    <pre id="ceiling-json"></pre>
    <script>
      ${SHARED_CANVAS_MATH_JS}
      window.onload = () => {
        const it = document.getElementById('imgT');
        const il = document.getElementById('imgL');

        const w = 320, h = 200;
        const ct = document.getElementById('ct').getContext('2d');
        const cl = document.getElementById('cl').getContext('2d');
        const ch = document.getElementById('ch').getContext('2d');
        ct.drawImage(it, 0, 0, w, h);
        cl.drawImage(il, 0, 0, w, h);

        const dt = ct.getImageData(0, 0, w, h).data;
        const dl = cl.getImageData(0, 0, w, h).data;
        const tStats = analyzeImagePixels(dt, w, h);
        const lStats = analyzeImagePixels(dl, w, h);

        const heatImg = ch.createImageData(w, h);
        const hd = heatImg.data;
        let diffSum = 0;
        for (let i = 0; i < w * h; i++) {
          const p = i * 4;
          const dr = dt[p] - dl[p], dg = dt[p+1] - dl[p+1], db = dt[p+2] - dl[p+2];
          const d = Math.hypot(dr, dg, db) / 441.67;
          diffSum += d;
          // Cool dark slate -> Hot vermilion #FF2400 error heatmap
          const intensity = Math.min(1, d * 2.1);
          hd[p]     = Math.round(14 + intensity * (255 - 14));
          hd[p + 1] = Math.round(18 + intensity * (36 - 18));
          hd[p + 2] = Math.round(28 * (1 - intensity));
          hd[p + 3] = 255;
        }
        ch.putImageData(heatImg, 0, 0);

        const pixelDelta = +(diffSum / (w * h)).toFixed(4);
        const tQ = tStats.spatialSkeleton.quadrantMass;
        const lQ = lStats.spatialSkeleton.quadrantMass;
        const quadrantMassDrift = +(
          Math.abs(tQ.topLeft - lQ.topLeft) +
          Math.abs(tQ.topRight - lQ.topRight) +
          Math.abs(tQ.bottomLeft - lQ.bottomLeft) +
          Math.abs(tQ.bottomRight - lQ.bottomRight)
        ).toFixed(4);
        const paletteDelta = +Math.hypot(
          tStats.colorShare[0].rgb[0] - lStats.colorShare[0].rgb[0],
          tStats.colorShare[0].rgb[1] - lStats.colorShare[0].rgb[1],
          tStats.colorShare[0].rgb[2] - lStats.colorShare[0].rgb[2]
        ) / 441.67;
        const paletteDeltaRounded = +paletteDelta.toFixed(4);
        const emptyDrift = Math.abs(tStats.spatialSkeleton.emptySpaceRatio - lStats.spatialSkeleton.emptySpaceRatio);

        // Edge / illustration detail density retention check (v0.10.2)
        const lumT = new Float32Array(w * h);
        const lumL = new Float32Array(w * h);
        for (let i = 0; i < w * h; i++) {
          const p = i * 4;
          lumT[i] = (0.299 * dt[p] + 0.587 * dt[p + 1] + 0.114 * dt[p + 2]) / 255;
          lumL[i] = (0.299 * dl[p] + 0.587 * dl[p + 1] + 0.114 * dl[p + 2]) / 255;
        }
        let edgeT = 0;
        let edgeL = 0;
        let innerCount = 0;
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const idx = y * w + x;
            const gT = Math.hypot(lumT[idx + 1] - lumT[idx - 1], lumT[idx + w] - lumT[idx - w]);
            const gL = Math.hypot(lumL[idx + 1] - lumL[idx - 1], lumL[idx + w] - lumL[idx - w]);
            if (gT > 0.06) edgeT++;
            if (gL > 0.06) edgeL++;
            innerCount++;
          }
        }
        const targetEdgeDensity = innerCount ? +(edgeT / innerCount).toFixed(4) : 0;
        const liveEdgeDensity = innerCount ? +(edgeL / innerCount).toFixed(4) : 0;
        const detailRetentionRatio = targetEdgeDensity > 0.001 ? +(liveEdgeDensity / targetEdgeDensity).toFixed(3) : 1;

        document.getElementById('ceiling-json').textContent = JSON.stringify({
          pixelDelta,
          quadrantMassDrift,
          paletteDelta: paletteDeltaRounded,
          emptyDrift: +emptyDrift.toFixed(4),
          detailDensity: {
            targetEdgeDensity,
            liveEdgeDensity,
            detailRetentionRatio,
          },
          targetStats: { polarity: tStats.polarity, primaryHex: tStats.colorShare[0].hex, emptySpaceRatio: tStats.spatialSkeleton.emptySpaceRatio, quadrantMass: tQ },
          liveStats: { polarity: lStats.polarity, primaryHex: lStats.colorShare[0].hex, emptySpaceRatio: lStats.spatialSkeleton.emptySpaceRatio, quadrantMass: lQ },
          heatmapDataUri: document.getElementById('ch').toDataURL('image/png'),
        });
      };
    </script>
  </body></html>`;

  const dom = runChromeDumpDom(diffComputeHtml, { windowSize: '700,500', virtualTimeMs: 2500 });
  const m = dom.match(/<pre id="ceiling-json">([\s\S]*?)<\/pre>/);
  if (!m || !m[1]) throw new Error('Optical diff computation failed in Chrome.');
  const metrics = JSON.parse(decodeHtmlEntities(m[1]));

  const dd = metrics.detailDensity || { targetEdgeDensity: 0, liveEdgeDensity: 0, detailRetentionRatio: 1 };
  const detailLossPenalty =
    dd.targetEdgeDensity >= 0.015 && dd.detailRetentionRatio < 0.72
      ? +Math.min(24, (0.72 - dd.detailRetentionRatio) * 45).toFixed(1)
      : 0;
  const detailDensity = { ...dd, detailLossPenalty };

  const rangeSliders = overFraming.rawRangeSliders || 0;
  const overFramePenalty = Math.max(0, overFraming.borderedBoxes - 3) * 4 + Math.max(0, overFraming.pillBadges - 2) * 2.5 + rangeSliders * 8;
  const rawScore = 100 - (metrics.pixelDelta * 48 + metrics.quadrantMassDrift * 28 + metrics.paletteDelta * 26 + metrics.emptyDrift * 20) - overFramePenalty - detailLossPenalty;
  const opticalMatchScore = +Math.max(0, Math.min(100, rawScore)).toFixed(1);

  const corrections = [];
  if (detailLossPenalty > 0) {
    corrections.push(
      `Illustration/detail density collapsed (live edge density ${(dd.liveEdgeDensity * 100).toFixed(1)}% vs target ${(dd.targetEdgeDensity * 100).toFixed(1)}%, retention=${Math.round(dd.detailRetentionRatio * 100)}%) — preserve high-craft illustration linework/detail instead of flattening into sparse wireframe shapes.`
    );
  }
  if (metrics.paletteDelta > 0.14) {
    corrections.push(`Primary background palette drifted (${metrics.liveStats.primaryHex} vs target ${metrics.targetStats.primaryHex}) — lock surface color to target.`);
  }
  if (metrics.quadrantMassDrift > 0.22) {
    corrections.push(`Quadrant visual mass drifted (${metrics.quadrantMassDrift}) — realign focal hero & whitespace to match target keyframe quadrants.`);
  }
  if (metrics.emptyDrift > 0.12) {
    corrections.push(`Active empty space ratio drifted (${Math.round(metrics.liveStats.emptySpaceRatio * 100)}% vs target ${Math.round(metrics.targetStats.emptySpaceRatio * 100)}%).`);
  }
  if (overFraming.borderedBoxes > 3) {
    corrections.push(`Over-framing detected: ${overFraming.borderedBoxes} bordered box elements above the fold (${overFraming.samples.join(', ')}). Strip unapproved boxes/borders.`);
  }
  if (overFraming.pillBadges > 2) {
    corrections.push(`Pill badge clutter detected (${overFraming.pillBadges} pill elements). Remove decorative badges.`);
  }
  if (rangeSliders > 0) {
    corrections.push(`Amateur form widget detected: ${rangeSliders} raw <input type='range'> slider(s) visible. Replace with bespoke photographic/typographic or canvas interaction.`);
  }
  if (metrics.pixelDelta > 0.30) {
    corrections.push(`High pixel divergence (${(metrics.pixelDelta * 100).toFixed(1)}%) — inspect the 50/50 Ghost Overlay and Error Heatmap.`);
  }

  // Render 1440x860 2x2 Art Director Diagnostic Sheet
  const sheetHtml = `<!doctype html><html><head><meta charset="utf-8" /><style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: 22px 28px; background: #0D0F14; color: #F4F3EF; font-family: "Segoe UI", "Noto Sans KR", sans-serif; }
    .hdr { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1px solid #262A34; padding-bottom: 10px; margin-bottom: 16px; }
    .hdr h1 { margin: 0; font-size: 16px; letter-spacing: 0.08em; }
    .hdr span { font-family: Consolas, monospace; font-size: 12px; color: #00FFB3; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
    .panel { background: #151820; border: 1px solid #262B36; overflow: hidden; }
    .panel-top { padding: 7px 12px; font-family: Consolas, monospace; font-size: 11px; color: #B4B8C4; border-bottom: 1px solid #262B36; display: flex; justify-content: space-between; }
    .frame { position: relative; width: 100%; aspect-ratio: 16 / 9; background: #000; overflow: hidden; }
    .frame img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
    .ghost-live { opacity: 0.5; mix-blend-mode: normal; }
  </style></head><body>
    <div class="hdr">
      <h1>CEILING-TASTE · 1:1 OPTICAL DIFF DIAGNOSTIC</h1>
      <span>Match=${opticalMatchScore}/100 · PixelDelta=${(metrics.pixelDelta * 100).toFixed(1)}% · QuadrantDrift=${metrics.quadrantMassDrift} · BorderedBoxes=${overFraming.borderedBoxes}</span>
    </div>
    <div class="grid">
      <div class="panel">
        <div class="panel-top"><span>1. TARGET VISUAL KEYFRAME</span><span>${metrics.targetStats.primaryHex}</span></div>
        <div class="frame"><img src="${targetUri}" alt="Target" /></div>
      </div>
      <div class="panel">
        <div class="panel-top"><span>2. CURRENT HTML RENDER</span><span>${metrics.liveStats.primaryHex}</span></div>
        <div class="frame"><img src="${liveUri}" alt="Live" /></div>
      </div>
      <div class="panel">
        <div class="panel-top"><span>3. 50/50 OPTICAL GHOST OVERLAY</span><span>Alignment Check</span></div>
        <div class="frame">
          <img src="${targetUri}" alt="Target Base" />
          <img class="ghost-live" src="${liveUri}" alt="Live Ghost" />
        </div>
      </div>
      <div class="panel">
        <div class="panel-top"><span>4. ERROR HEATMAP (DARK=MATCH · #FF2400=DRIFT)</span><span>Over-Framing Penalty: -${overFramePenalty.toFixed(1)}</span></div>
        <div class="frame"><img src="${metrics.heatmapDataUri}" alt="Heatmap" /></div>
      </div>
    </div>
  </body></html>`;

  const sheetPath = path.join(outDir, 'optical-diff-sheet.png');
  runChromeScreenshotFromHtml(sheetHtml, sheetPath, { width: 1440, height: 860, virtualTimeMs: 2200 });

  const report = {
    schemaVersion: 'ceiling-optical-diff-v2',
    targetPath,
    liveRenderPath,
    sheetPath,
    section: sectionSel || null,
    scrollY,
    opticalMatchScore,
    pixelDelta: metrics.pixelDelta,
    quadrantMassDrift: metrics.quadrantMassDrift,
    paletteDelta: metrics.paletteDelta,
    emptyDrift: metrics.emptyDrift,
    detailDensity,
    overFraming,
    overFramePenalty,
    targetStats: metrics.targetStats,
    liveStats: metrics.liveStats,
    corrections,
  };
  const outJson = path.join(outDir, 'optical-diff.json');
  fs.writeFileSync(outJson, JSON.stringify(report, null, 2), 'utf8');
  console.log(`[OPTICAL-DIFF] Match=${opticalMatchScore}/100 | BorderedBoxes=${overFraming.borderedBoxes} | QuadrantDrift=${metrics.quadrantMassDrift} -> ${sheetPath}`);
  console.log(JSON.stringify(report, null, 2));
}

// ---------------------------------------------------------------------------
// 5. --floor-gate: Deterministic OpenGestalt CDP Floor Wrapper (Zero R_pixel Gate)
// ---------------------------------------------------------------------------

function runEngine(cliPath, args) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    encoding: 'utf8',
    timeout: 120000,
    maxBuffer: 25 * 1024 * 1024,
  });
}

function hasTechnicalManualMarker(targetDir) {
  try {
    const entries = fs.readdirSync(targetDir, { withFileTypes: true });
    for (const ent of entries) {
      if (!ent.isFile() || !/\.html?$/i.test(ent.name)) continue;
      const head = fs.readFileSync(path.join(targetDir, ent.name), 'utf8').slice(0, 4096);
      if (/data-(?:design-)?genre=["']technical-manual["']/i.test(head)) return true;
    }
  } catch {}
  return false;
}

async function cmdFloorGate() {
  const targetDirArg = getFlag('--target-dir');
  if (!targetDirArg) throw new Error('Usage: --floor-gate --target-dir <htmlDir> --out <outDir> [--profile editorial-showcase|product-ui] [--genre auto|general|technical-manual] [--story-blueprint <story-blueprint.json>] [--scroll-audit <scroll-audit.json>] [--motion] [--strict]');
  const targetDir = path.resolve(targetDirArg);
  if (!fs.existsSync(targetDir)) throw new Error(`Target dir not found: ${targetDir}`);
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'stage4-floor')));
  const floorProfile = getFlag('--profile', 'editorial-showcase');
  const genreFlag = (getFlag('--genre', 'auto') || 'auto').toLowerCase();
  const effectiveGenre =
    genreFlag === 'technical-manual'
      ? 'technical-manual'
      : genreFlag === 'general'
        ? 'general'
        : hasTechnicalManualMarker(targetDir)
          ? 'technical-manual'
          : 'general';
  const storyBlueprintFlag = getFlag('--story-blueprint', null);
  const scrollAuditFlag = getFlag('--scroll-audit', null);
  const runMotion = hasFlag('--motion');
  const strict = hasFlag('--strict');
  ensureDir(outDir);

  const storyBlueprint = storyBlueprintFlag && fs.existsSync(path.resolve(storyBlueprintFlag))
    ? JSON.parse(fs.readFileSync(path.resolve(storyBlueprintFlag), 'utf8'))
    : null;
  const scrollAudit = scrollAuditFlag && fs.existsSync(path.resolve(scrollAuditFlag))
    ? JSON.parse(fs.readFileSync(path.resolve(scrollAuditFlag), 'utf8'))
    : null;

  const gestaltCli = findOpenGestaltCli();

  // 1. Static Code Hygiene
  const checkRes = runEngine(gestaltCli, ['--check-code', targetDir, '--profile', floorProfile]);
  const codeCheckPass = checkRes.status === 0;

  // 2. Multi-View Headless Render (1280/1440 Desktop + 390x844 Mobile)
  const rendersDir = path.join(outDir, 'renders');
  fs.rmSync(rendersDir, { recursive: true, force: true });
  const renderRes = runEngine(gestaltCli, ['--render', targetDir, '--out', rendersDir, '--multi-view']);
  if (renderRes.status !== 0) {
    throw new Error(`OpenGestalt --render failed: ${renderRes.stderr || renderRes.stdout}`);
  }

  // 3. Deterministic DOM + Focus-Ring + Loading/Mobile Audit
  const domJsonPath = path.join(outDir, 'dom-audit.json');
  const domRes = runEngine(gestaltCli, ['--audit-dom', targetDir, '--out', domJsonPath]);
  if (domRes.status !== 0 || !fs.existsSync(domJsonPath)) {
    throw new Error(`OpenGestalt --audit-dom failed: ${domRes.stderr || domRes.stdout}`);
  }
  const domAudit = JSON.parse(fs.readFileSync(domJsonPath, 'utf8'));

  // 4. Deterministic Slop-Gate (NEON, AI-SLOP, TEMPLATE, CLASH, DEAD-SPACE)
  const slopJsonPath = path.join(outDir, 'slop-gate.json');
  const slopSheetPath = path.join(outDir, 'slop-sheet.png');
  const slopRes = runEngine(gestaltCli, [
    '--slop-gate',
    rendersDir,
    '--profile',
    floorProfile,
    '--out',
    slopJsonPath,
    '--out-sheet',
    slopSheetPath,
  ]);
  const slopGate = fs.existsSync(slopJsonPath) ? JSON.parse(fs.readFileSync(slopJsonPath, 'utf8')) : { slopGatePass: slopRes.status === 0, summary: { bySeverity: { critical: 0 } } };

  // 5. Optional Motion Audit
  let motionAudit = null;
  if (runMotion) {
    const motionJsonPath = path.join(outDir, 'motion-audit.json');
    const stripsDir = path.join(outDir, 'motion-strips');
    runEngine(gestaltCli, ['--audit-motion', targetDir, '--out', motionJsonPath, '--strips-dir', stripsDir, '--duration-ms', '1000']);
    if (fs.existsSync(motionJsonPath)) {
      motionAudit = JSON.parse(fs.readFileSync(motionJsonPath, 'utf8'));
    }
  }

  const domItems = domAudit.items || [];
  const rawMinRDom = domItems.length ? Math.min(...domItems.map((x) => Number(x.rDomCraft ?? 0))) : 0;
  let minRDom = rawMinRDom;
  if (effectiveGenre === 'technical-manual' && domItems.length) {
    const calibrated = domItems.map((x) => {
      const rawScore = Number(x.rDomCraft ?? 0);
      const hardClean =
        Number(x.metrics?.desktopOverflowX ?? 0) === 0 &&
        Number(x.metrics?.mobileOverflowX ?? 0) === 0 &&
        Number(x.metrics?.lowContrastCount ?? 0) === 0 &&
        Number(x.metrics?.collisionCount ?? 0) === 0 &&
        Number(x.metrics?.smallTargetCount ?? 0) === 0 &&
        (x.craftSignals?.fullScreenNoiseOverlays?.length || 0) === 0 &&
        (x.craftSignals?.decorativeAsciiBlocks?.length || 0) === 0;
      if (!hardClean) return rawScore;
      const samples = Array.isArray(x.craftSignals?.monoCornerStampSamples) ? x.craftSignals.monoCornerStampSamples : [];
      const hasFakeHudTelemetry = samples.some((s) => /sys\.|online|status:\s*ok|lat\s*\d|fps\b|0x[0-9a-f]{2}|telemetry|coord/i.test(String(s)));
      const issues = Array.isArray(x.domIssues) ? x.domIssues : [];
      const restraintCredit =
        !hasFakeHudTelemetry && issues.some((d) => d.code === 'mono-corner-stamp-slop')
          ? Math.min(20, Math.max(0, 25 - Number(x.sub?.restraintScope ?? 25)))
          : 0;
      const numberCredit = issues.some((d) => d.code === 'numbered-01-02-03')
        ? Math.min(2, Math.max(0, 5 - Number(x.sub?.copyDiscipline ?? 5)))
        : 0;
      return Math.min(100, rawScore + restraintCredit + numberCredit);
    });
    minRDom = Math.min(...calibrated);
  }
  const genreCalibrationApplied = minRDom > rawMinRDom;
  const allDomFloor = domItems.length ? domItems.every((x) => x.domFloorPass === true) : false;
  const maxDesktopOvf = domItems.length ? Math.max(...domItems.map((x) => Number(x.metrics?.desktopOverflowX ?? 0))) : 0;
  const maxMobileOvf = domItems.length ? Math.max(...domItems.map((x) => Number(x.metrics?.mobileOverflowX ?? 0))) : 0;
  const focusRingPassed = domItems.length ? domItems.every((x) => x.focusRingAudit?.passed !== false) : false;
  const slopCriticalCount = Number(slopGate.summary?.bySeverity?.critical ?? 0);
  const motionFloorPass = motionAudit ? motionAudit.allFloorPass === true : true;
  const motionItems = motionAudit?.items || [];
  const rawRMotion = motionAudit ? Number(motionAudit.avgRMotionCraft ?? 0) : null;
  const minCompositorRatio = motionItems.length ? Math.min(...motionItems.map((x) => Number(x.metrics?.compositorRatio ?? 1))) : 1;
  const allReducedMotionRespected = motionItems.length ? motionItems.every((x) => x.metrics?.reducedMotionRespected !== false) : true;
  const idleLoopPolicy = storyBlueprint?.motionContract?.idleLoopPolicy || null;
  const scrollMotionContractOk = scrollAudit ? scrollAudit.motionContractAudit?.motionContractPass !== false : true;
  const isQuietEditorialVerified =
    runMotion &&
    (idleLoopPolicy === 'forbid' || idleLoopPolicy === 'ambient') &&
    scrollAudit?.scrollPass === true &&
    Number(scrollAudit?.rScrollCraft ?? 0) >= 85 &&
    scrollAudit?.motionContractAudit?.motionContractPass === true &&
    minCompositorRatio >= 0.95 &&
    allReducedMotionRespected;

  let effectiveRMotion = rawRMotion;
  let motionMode = 'direct-motion-audit';
  if (isQuietEditorialVerified) {
    effectiveRMotion = Math.max(
      rawRMotion ?? 0,
      Math.round(0.45 * (rawRMotion ?? 0) + 0.55 * Number(scrollAudit.rScrollCraft))
    );
    motionMode = 'quiet-editorial-scroll-verified';
  }

  const floorPass =
    codeCheckPass &&
    allDomFloor &&
    minRDom >= 90 &&
    maxDesktopOvf === 0 &&
    maxMobileOvf === 0 &&
    focusRingPassed &&
    slopCriticalCount === 0 &&
    motionFloorPass &&
    scrollMotionContractOk &&
    (!runMotion || (effectiveRMotion !== null && effectiveRMotion >= 80));

  const report = {
    schemaVersion: 'ceiling-floor-report-v1',
    targetDir,
    effectiveGenre,
    genreCalibrationApplied,
    floorPass,
    codeCheckPass,
    domFloorPass: allDomFloor,
    rDomCraft: minRDom,
    rawRDomCraft: rawMinRDom,
    desktopOverflowX: maxDesktopOvf,
    mobileOverflowX: maxMobileOvf,
    focusRingPassed,
    slopCriticalCount,
    rMotion: effectiveRMotion,
    rawRMotion,
    motionMode,
    scrollMotionContractOk,
    motionFloorPass,
    paths: {
      rendersDir,
      domAudit: domJsonPath,
      slopGate: slopJsonPath,
      slopSheet: slopSheetPath,
      ...(motionAudit ? { motionAudit: path.join(outDir, 'motion-audit.json') } : {}),
    },
    checkCodeOutput: (checkRes.stdout || '').trim(),
  };

  const outReport = path.join(outDir, 'floor-report.json');
  fs.writeFileSync(outReport, JSON.stringify(report, null, 2), 'utf8');
  console.log(`[FLOOR-GATE] floorPass=${floorPass} | R_dom=${minRDom} | R_motion=${effectiveRMotion ?? 'n/a'} (${motionMode}) | mobileOvf=${maxMobileOvf}px | focusRing=${focusRingPassed} | slopCrit=${slopCriticalCount}`);
  console.log(JSON.stringify(report, null, 2));

  if (strict && !floorPass) {
    process.exit(1);
  }
}

// ---------------------------------------------------------------------------
// 5b. --harvest-scroll: Multi-Beat Full-Page Scroll Cadence Extractor
// ---------------------------------------------------------------------------

async function cmdHarvestScroll() {
  const htmlArg = getFlag('--html', null);
  if (!htmlArg) throw new Error('Usage: --harvest-scroll --html <localHtmlFile> [--slices 3] [--size 1440x810] --out <dir>');
  let htmlFile = path.resolve(htmlArg);
  if (fs.existsSync(htmlFile) && fs.statSync(htmlFile).isDirectory()) {
    const candidate = path.join(htmlFile, 'index.html');
    if (fs.existsSync(candidate)) htmlFile = candidate;
  }
  if (!fs.existsSync(htmlFile)) throw new Error(`HTML file not found: ${htmlFile}`);

  const slicesCount = Math.max(2, Math.min(8, Number(getFlag('--slices', '3')) || 3));
  const sizeStr = getFlag('--size', '1440x810');
  const [vw, vh] = sizeStr.split('x').map((n) => Math.max(320, Number(n) || 810));
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'stage0-scroll')));
  ensureDir(outDir);

  const slices = [];
  for (let i = 0; i < slicesCount; i++) {
    const sy = i * vh;
    const slicePath = path.join(outDir, `slice_${String(i + 1).padStart(2, '0')}.png`);
    const htmlStr = buildScrolledHtml(htmlFile, { scrollY: sy });
    runChromeScreenshotFromHtml(htmlStr, slicePath, { width: vw, height: vh, virtualTimeMs: 2200 });
    const stats = await analyzeImageViaChrome(slicePath);
    slices.push({
      index: i + 1,
      scrollY: sy,
      path: slicePath,
      polarity: stats.polarity,
      primaryHex: stats.colorShare[0]?.hex,
      emptySpaceRatio: stats.spatialSkeleton.emptySpaceRatio,
      focalAnchorBox: stats.spatialSkeleton.focalAnchorBox,
    });
  }

  const cards = slices
    .map((s) => `<div class="slice"><img src="${fileToDataUri(s.path)}" alt="Slice ${s.index}" /><div class="cap">SLICE ${s.index} · y=${s.scrollY}px · ${s.primaryHex} · Empty=${Math.round(s.emptySpaceRatio * 100)}%</div></div>`)
    .join('');
  const stripHtml = `<!doctype html><html><head><meta charset="utf-8" /><style>
    body { margin:0; padding:24px; background:#0E1015; color:#F4F3EF; font-family:Consolas,monospace; }
    .hdr { font-size:15px; margin-bottom:16px; letter-spacing:0.06em; }
    .grid { display:grid; grid-template-columns:repeat(${Math.min(3, slices.length)}, minmax(0, 1fr)); gap:16px; }
    .slice { background:#151820; border:1px solid #262B36; overflow:hidden; }
    .slice img { width:100%; aspect-ratio:${vw}/${vh}; object-fit:contain; display:block; background:#000; }
    .cap { padding:8px 10px; font-size:11px; color:#9BA0AC; }
  </style></head><body><div class="hdr">CEILING-TASTE v0.2 · SCROLL CADENCE STRIP</div><div class="grid">${cards}</div></body></html>`;
  const stripPath = path.join(outDir, 'scroll-strip.png');
  runChromeScreenshotFromHtml(stripHtml, stripPath, { width: 1560, height: 140 + Math.ceil(slices.length / 3) * 350, virtualTimeMs: 2200 });

  const cadence = {
    schemaVersion: 'ceiling-scroll-cadence-v1',
    htmlFile,
    viewport: { width: vw, height: vh },
    stripPath,
    slices,
  };
  const cadencePath = path.join(outDir, 'scroll-cadence.json');
  fs.writeFileSync(cadencePath, JSON.stringify(cadence, null, 2), 'utf8');
  console.log(`[HARVEST-SCROLL] ${slices.length} slices -> ${cadencePath}`);
}

// ---------------------------------------------------------------------------
// 5c. --audit-scroll: v0.3 Temporal Scroll-Motion Filmstrip & Craft Gate
// ---------------------------------------------------------------------------

function resolveHtmlInput(htmlArg) {
  let htmlFile = path.resolve(htmlArg);
  if (fs.existsSync(htmlFile) && fs.statSync(htmlFile).isDirectory()) {
    const candidate = path.join(htmlFile, 'index.html');
    if (fs.existsSync(candidate)) htmlFile = candidate;
    else {
      const first = fs.readdirSync(htmlFile).find((f) => /\.html?$/i.test(f));
      if (first) htmlFile = path.join(htmlFile, first);
    }
  }
  if (!fs.existsSync(htmlFile)) throw new Error(`HTML file not found: ${htmlFile}`);
  return htmlFile;
}

function collectAuthorCssText(absHtml, rawHtml) {
  let cssText = '';
  const styleMatches = rawHtml.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi);
  for (const m of styleMatches) {
    cssText += '\n' + (m[1] || '');
  }
  const linkMatches = rawHtml.matchAll(/<link\b[^>]*rel=["']?stylesheet["']?[^>]*href=["']([^"']+)["'][^>]*>|<link\b[^>]*href=["']([^"']+)["'][^>]*rel=["']?stylesheet["']?[^>]*>/gi);
  const baseDir = path.dirname(absHtml);
  for (const m of linkMatches) {
    const href = (m[1] || m[2] || '').trim();
    if (!href || /^https?:\/\//i.test(href) || href.startsWith('data:')) continue;
    const cssPath = path.resolve(baseDir, href.split('?')[0]);
    if (fs.existsSync(cssPath) && fs.statSync(cssPath).isFile()) {
      cssText += '\n' + fs.readFileSync(cssPath, 'utf8');
    }
  }
  return cssText;
}

function extractDeclaredPlumbLines(cssText, storyBlueprint = null) {
  if (Array.isArray(storyBlueprint?.plumbLines) && storyBlueprint.plumbLines.length) {
    return [...new Set(storyBlueprint.plumbLines.map(Number).filter((n) => Number.isFinite(n) && n >= 0 && n <= 100))].sort((a, b) => a - b);
  }
  const vals = [];
  const re = /(--plumb[\w-]*)\s*:\s*([0-9.]+)%/gi;
  let m;
  while ((m = re.exec(cssText)) !== null) {
    const varName = m[1];
    if (/^--plumb-(?:r|right)\b/i.test(varName)) continue;
    const pct = Number(m[2]);
    if (Number.isFinite(pct) && pct >= 0 && pct <= 100) vals.push(+pct.toFixed(2));
  }
  return [...new Set(vals)].sort((a, b) => a - b);
}

function buildNormalizedScrollHtml(absHtml, ratio, { exactSy = null } = {}) {
  const rawHtml = fs.readFileSync(absHtml, 'utf8');
  const baseHref = pathToFileURL(path.dirname(absHtml) + path.sep).href;
  const syExpr = exactSy !== null
    ? `Math.min(Math.max(0, Math.round(${Number(exactSy)})), Math.max(0, docH - vh))`
    : `Math.round(p * Math.max(0, docH - vh))`;
  const driver = `<style id="ceiling-scroll-driver-css">
    html { overflow: hidden !important; height: 100vh !important; }
    .line-inner { animation-delay: 0ms !important; animation-duration: 1ms !important; opacity: 1 !important; transform: none !important; }
  </style><script id="ceiling-scroll-driver">
    (() => {
      const applyAtRatio = () => {
        const p = ${Number(ratio)};
        const vh = window.innerHeight || 810;
        const stickies = Array.from(document.querySelectorAll('[data-ceiling-sticky]'));
        document.body.style.transform = 'none';
        stickies.forEach((s) => { s.style.transform = ''; });
        const docH = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
        const sy = ${syExpr};
        if (sy > 0) document.body.style.transform = 'translateY(' + (-sy) + 'px)';
        stickies.forEach((s) => {
          const mode = s.getAttribute('data-ceiling-sticky');
          if (mode === 'top' && sy > 0) {
            const stick = Math.min(sy, Math.max(0, s.offsetHeight));
            s.style.transform = 'translate3d(0,' + stick + 'px,0)';
          }
        });
        if (typeof window.__ceilingUpdateScrollMotion === 'function') {
          window.__ceilingUpdateScrollMotion(sy, vh);
        }
      };
      document.addEventListener('DOMContentLoaded', applyAtRatio);
      window.addEventListener('load', () => { applyAtRatio(); requestAnimationFrame(applyAtRatio); });
      window.addEventListener('resize', applyAtRatio);
    })();
  </script>`;
  let injected = rawHtml.includes('<head>')
    ? rawHtml.replace('<head>', `<head><base href="${baseHref}" />`)
    : `<base href="${baseHref}" />` + rawHtml;
  return injected.includes('</head>') ? injected.replace('</head>', `${driver}</head>`) : driver + injected;
}

async function cmdAuditScroll() {
  const htmlArg = getFlag('--html', null);
  if (!htmlArg) throw new Error('Usage: --audit-scroll --html <htmlOrDir> [--steps 7] [--size 1440x810] [--story-blueprint <story-blueprint.json>] [--allow-scroll-snap] [--strict] --out <dir>');
  const htmlFile = resolveHtmlInput(htmlArg);
  const stepsCount = Math.max(3, Math.min(11, Number(getFlag('--steps', '7')) || 7));
  const sizeStr = getFlag('--size', '1440x810');
  const [vw, vh] = sizeStr.split('x').map((n) => Math.max(320, Number(n) || 810));
  const storyBlueprintFlag = getFlag('--story-blueprint', null);
  const storyBlueprint = storyBlueprintFlag && fs.existsSync(path.resolve(storyBlueprintFlag))
    ? JSON.parse(fs.readFileSync(path.resolve(storyBlueprintFlag), 'utf8'))
    : null;
  const allowScrollSnap = hasFlag('--allow-scroll-snap');
  const strict = hasFlag('--strict');
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'stage4-scroll-motion')));
  ensureDir(outDir);

  const rawHtml = fs.readFileSync(htmlFile, 'utf8');
  const baseHref = pathToFileURL(path.dirname(htmlFile) + path.sep).href;
  const authorCssText = collectAuthorCssText(htmlFile, rawHtml);
  const declaredPlumbLinesPct = extractDeclaredPlumbLines(authorCssText, storyBlueprint);
  const hasAuthorSnapRule = /scroll-snap-type\s*:\s*[^;}\n]*mandatory/i.test(authorCssText);
  const hasAuthorSection100vhRule = /(?:section|article|\.slide|\.beat)[^{]*\{[^}]*\bheight\s*:\s*100(?:d|s)?vh\b/i.test(authorCssText);

  // 1. Capture temporal filmstrip across p = 0 .. 1
  const stepFrames = [];
  for (let k = 0; k < stepsCount; k++) {
    const p = +(k / (stepsCount - 1)).toFixed(4);
    const pngPath = path.join(outDir, `step_${String(k + 1).padStart(2, '0')}.png`);
    const htmlStr = buildNormalizedScrollHtml(htmlFile, p);
    runChromeScreenshotFromHtml(htmlStr, pngPath, { width: vw, height: vh, virtualTimeMs: 2200 });
    stepFrames.push({ index: k + 1, progressPct: Math.round(p * 100), path: pngPath });
  }

  // Render temporal filmstrip sheet
  const cards = stepFrames
    .map((sf) => `<div class="sf"><img src="${fileToDataUri(sf.path)}" alt="Step ${sf.index}" /><div class="cap">T${sf.index} · SCROLL ${sf.progressPct}%</div></div>`)
    .join('');
  const cols = Math.min(4, stepFrames.length);
  const rows = Math.ceil(stepFrames.length / cols);
  const stripHtml = `<!doctype html><html><head><meta charset="utf-8" /><style>
    body { margin:0; padding:24px; background:#0D0F14; color:#F4F3EF; font-family:Consolas,monospace; }
    .hdr { display:flex; justify-content:space-between; border-bottom:1px solid #262B36; padding-bottom:10px; margin-bottom:16px; font-size:14px; }
    .grid { display:grid; grid-template-columns:repeat(${cols}, minmax(0,1fr)); gap:14px; }
    .sf { background:#151820; border:1px solid #262B36; overflow:hidden; }
    .sf img { width:100%; aspect-ratio:${vw}/${vh}; object-fit:contain; display:block; background:#000; }
    .cap { padding:7px 10px; font-size:11px; color:#00FFB3; }
  </style></head><body>
    <div class="hdr"><span>CEILING-TASTE v0.3 · TEMPORAL SCROLL &amp; MOTION FILMSTRIP</span><span>${stepsCount} stops · ${vw}x${vh}</span></div>
    <div class="grid">${cards}</div>
  </body></html>`;
  const filmstripPath = path.join(outDir, 'scroll-motion-filmstrip.png');
  runChromeScreenshotFromHtml(stripHtml, filmstripPath, { width: 1560, height: 120 + rows * 290, virtualTimeMs: 2200 });

  // 2. Run DOM telemetry + Seam / Plumb-Line / Anti-PPT audit across scroll ratios
  const auditScript = `<script id="ceiling-scroll-audit-probe">
    (() => {
      const vw = window.innerWidth || ${vw};
      const vh = window.innerHeight || ${vh};
      const declaredPlumbPct = ${JSON.stringify(declaredPlumbLinesPct)};
      const declaredPlumbPx = declaredPlumbPct.map((pct) => Math.round((pct / 100) * vw));
      const thrashProps = new Set(['all', 'top', 'left', 'right', 'bottom', 'width', 'height', 'margin', 'margin-top', 'margin-left', 'padding', 'font-size']);
      let styleText = '';
      for (const st of document.querySelectorAll('style')) styleText += '\\n' + (st.textContent || '');
      let sheetHasReducedMotion = false;
      try {
        for (const sheet of Array.from(document.styleSheets || [])) {
          let rules;
          try { rules = sheet.cssRules; } catch { continue; }
          if (!rules) continue;
          for (const rule of Array.from(rules)) {
            const cond = rule.conditionText || rule.media?.mediaText || '';
            if (/prefers-reduced-motion\\s*:\\s*reduce/i.test(cond) || /prefers-reduced-motion\\s*:\\s*reduce/i.test(rule.cssText || '')) {
              sheetHasReducedMotion = true;
              break;
            }
          }
          if (sheetHasReducedMotion) break;
        }
      } catch {}
      const hasReducedMotionSupport = sheetHasReducedMotion || /prefers-reduced-motion\\s*:\\s*reduce/i.test(styleText);

      // Check computed scroll-snap-type before scrolling
      const snapTargets = [document.documentElement, document.body, ...Array.from(document.querySelectorAll('main, .curtain-stage, section'))];
      const computedMandatorySnap = snapTargets.some((el) => /mandatory/i.test(getComputedStyle(el).scrollSnapType || ''));

      const layoutThrashTransitions = [];
      const seenSel = new Set();
      for (const el of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(el);
        const dur = parseFloat(cs.transitionDuration) || 0;
        if (dur <= 0) continue;
        const props = (cs.transitionProperty || '').split(',').map((s) => s.trim().toLowerCase());
        const bad = props.filter((p) => thrashProps.has(p));
        if (bad.length) {
          const tag = el.tagName.toLowerCase() + (el.className ? '.' + String(el.className).trim().split(/\\s+/)[0] : '');
          const key = tag + ':' + bad.join(',');
          if (!seenSel.has(key)) { seenSel.add(key); layoutThrashTransitions.push(key); }
        }
      }

      // Check initial fadeUpSpamCount at p = 0
      let fadeUpSpamCount = 0;
      for (const el of document.querySelectorAll('p, li, dd, dt, figure')) {
        const cs = getComputedStyle(el);
        if (cs.display !== 'none' && parseFloat(cs.opacity) === 0) fadeUpSpamCount++;
      }

      // Discover outermost beats at sy = 0
      document.body.style.transform = 'none';
      const stickies = Array.from(document.querySelectorAll('[data-ceiling-sticky]'));
      stickies.forEach((s) => { s.style.transform = ''; });
      const docH = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
      const maxScroll = Math.max(0, docH - vh);

      const beatSelector = '[data-story-beat], body > section, body > article, main > section, main > article, .curtain-stage > section, body > footer, main > footer';
      const rawBeats = Array.from(document.querySelectorAll(beatSelector)).filter((el) => {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return false;
        const r = el.getBoundingClientRect();
        return r.height >= 140 && r.width >= 200;
      });
      const outerBeats = rawBeats
        .filter((el) => !rawBeats.some((other) => other !== el && other.contains(el)))
        .map((el) => ({ el, rect: el.getBoundingClientRect() }))
        .sort((a, b) => a.rect.top - b.rect.top);

      const plumbSelector = 'header, nav, a, h1, h2, h3, h4, p, figure, img, video, dl, dt, dd, blockquote, button, ul, ol, [data-plumb], .section-kicker, .capture-card, .colophon-brand, .colophon-studio, [data-color-block], .pattern-snake, .pattern-component';
      const beatsInfo = outerBeats.map(({ el, rect }, idx) => {
        const cs = getComputedStyle(el);
        const isStickyTopHero = el.getAttribute('data-ceiling-sticky') === 'top';
        const isPinnedBeat = !isStickyTopHero && (
          cs.position === 'sticky' ||
          cs.position === 'fixed' ||
          Array.from(el.children).some((ch) => {
            const ccs = getComputedStyle(ch);
            const cr = ch.getBoundingClientRect();
            return (ccs.position === 'sticky' || ccs.position === 'fixed') && cr.height >= vh * 0.85;
          })
        );
        const isCenteredBox = (cs.display.includes('flex') || cs.display.includes('grid')) && cs.alignItems === 'center' && cs.justifyContent === 'center';

        let candEls = Array.from(el.querySelectorAll(plumbSelector));
        if (!candEls.length) {
          candEls = Array.from(el.children);
        }
        const leftSet = new Set();
        for (const ce of candEls) {
          const ccs = getComputedStyle(ce);
          if (ccs.display === 'none' || ccs.visibility === 'hidden') continue;
          const er = ce.getBoundingClientRect();
          if (er.width < 24 || er.height < 12) continue;
          if (er.left <= 2 && er.width >= vw * 0.96) continue;
          leftSet.add(Math.round(er.left));
        }
        const plumbCandidatesPx = Array.from(leftSet).sort((a, b) => a - b);
        const plumbCandidatesPct = plumbCandidatesPx.map((x) => +((x / vw) * 100).toFixed(2));
        return {
          el,
          id: el.id || el.getAttribute('data-story-beat') || (el.tagName.toLowerCase() + '-' + (idx + 1)),
          docTop: Math.round(rect.top),
          height: Math.round(rect.height),
          heightVhRatio: +(rect.height / vh).toFixed(3),
          overflowY: cs.overflowY,
          position: cs.position,
          isCenteredBox,
          isStickyTopHero,
          isPinnedBeat,
          plumbCandidatesPx,
          plumbCandidatesPct,
        };
      });

      const applyScrollPos = (sy) => {
        document.body.style.transform = sy > 0 ? 'translateY(' + (-sy) + 'px)' : 'none';
        stickies.forEach((s) => {
          if (s.getAttribute('data-ceiling-sticky') === 'top' && sy > 0) {
            s.style.transform = 'translate3d(0,' + Math.min(sy, s.offsetHeight) + 'px,0)';
          } else {
            s.style.transform = '';
          }
        });
        if (typeof window.__ceilingUpdateScrollMotion === 'function') {
          window.__ceilingUpdateScrollMotion(sy, vh);
        }
      };

      // Sweep scroll positions to detect stuck-invisible headings/copy and live parallax delta
      const media = Array.from(document.querySelectorAll('img, video, canvas'));
      const transformsPerMedia = media.map(() => new Set());
      const svgTargets = Array.from(document.querySelectorAll('svg [data-scroll-scrub], svg g[transform], svg g[class]')).slice(0, 64);
      const statesPerSvgTarget = svgTargets.map(() => new Set());
      const mediaTopMins = media.map(() => Infinity);
      const mediaTopMaxs = media.map(() => -Infinity);
      const stuckSet = new Set();
      const ratios = [0, 0.17, 0.33, 0.5, 0.67, 0.83, 1];
      let down0Snapshot = null;
      let downMidTransforms = [];

      for (const p of ratios) {
        const sy = Math.round(p * maxScroll);
        applyScrollPos(sy);
        if (p === 0) {
          down0Snapshot = {
            bodyPolarity: document.body.getAttribute('data-polarity') || '',
            hasScrolledClass: document.body.classList.contains('has-scrolled'),
            mediaTransforms: media.map((m) => getComputedStyle(m).transform),
          };
        }
        if (p === 0.5) {
          downMidTransforms = media.map((m) => getComputedStyle(m).transform);
        }

        for (const el of document.querySelectorAll('h1, h2, h3, p, dt, dd')) {
          const stickyEl = el.closest('[data-ceiling-sticky="top"]');
          if (stickyEl && sy >= stickyEl.offsetHeight * 0.72) continue;
          const cs = getComputedStyle(el);
          if (cs.display === 'none') continue;
          const r = el.getBoundingClientRect();
          if (r.height <= 0 || r.width <= 0) continue;
          const midY = (r.top + r.bottom) * 0.5;
          if (midY >= vh * 0.15 && midY <= vh * 0.85) {
            if (parseFloat(cs.opacity) < 0.15 || cs.visibility === 'hidden') {
              stuckSet.add((el.textContent || '').trim().slice(0, 32));
            }
          }
        }

        media.forEach((m, idx) => {
          transformsPerMedia[idx].add(getComputedStyle(m).transform);
          const mr = m.getBoundingClientRect();
          if (mr.width > 0 && mr.height > 0) {
            if (mr.top < mediaTopMins[idx]) mediaTopMins[idx] = mr.top;
            if (mr.top > mediaTopMaxs[idx]) mediaTopMaxs[idx] = mr.top;
          }
        });

        svgTargets.forEach((st, idx) => {
          const parentSvg = st.closest('svg');
          const pr = parentSvg ? parentSvg.getBoundingClientRect() : null;
          const sr = st.getBoundingClientRect();
          const relY = pr ? Math.round((sr.top - pr.top) / 2) : 0;
          statesPerSvgTarget[idx].add((st.getAttribute('transform') || '') + '|' + getComputedStyle(st).transform + '|' + relY);
        });
      }

      const upStuckSet = new Set();
      const upRatios = [0.83, 0.67, 0.5, 0.33, 0.17, 0];
      let up0Snapshot = null;
      for (const p of upRatios) {
        const sy = Math.round(p * maxScroll);
        applyScrollPos(sy);
        for (const el of document.querySelectorAll('h1, h2, h3, p, dt, dd')) {
          const stickyEl = el.closest('[data-ceiling-sticky="top"]');
          if (stickyEl && sy >= stickyEl.offsetHeight * 0.72) continue;
          const cs = getComputedStyle(el);
          if (cs.display === 'none') continue;
          const r = el.getBoundingClientRect();
          if (r.height <= 0 || r.width <= 0) continue;
          const midY = (r.top + r.bottom) * 0.5;
          if (midY >= vh * 0.15 && midY <= vh * 0.85) {
            if (parseFloat(cs.opacity) < 0.15 || cs.visibility === 'hidden') {
              upStuckSet.add((el.textContent || '').trim().slice(0, 32));
            }
          }
        }
        if (p === 0) {
          up0Snapshot = {
            bodyPolarity: document.body.getAttribute('data-polarity') || '',
            hasScrolledClass: document.body.classList.contains('has-scrolled'),
            mediaTransforms: media.map((m) => getComputedStyle(m).transform),
          };
        }
      }

      let reversibleMediaCount = 0;
      if (down0Snapshot && up0Snapshot) {
        for (let idx = 0; idx < media.length; idx++) {
          const t0 = down0Snapshot.mediaTransforms[idx];
          const tMid = downMidTransforms[idx];
          const tUp0 = up0Snapshot.mediaTransforms[idx];
          const mutated = tMid !== undefined && tMid !== t0;
          const restored = tUp0 !== undefined && (tUp0 === t0 || tUp0 !== tMid);
          if (mutated && restored) reversibleMediaCount++;
        }
      }
      const topReturnRestored = Boolean(
        down0Snapshot &&
        up0Snapshot &&
        down0Snapshot.bodyPolarity === up0Snapshot.bodyPolarity &&
        down0Snapshot.hasScrolledClass === up0Snapshot.hasScrolledClass
      );
      const upStuckInvisibleTexts = Array.from(upStuckSet);
      const bidirectionalAudit = {
        checked: true,
        upSteps: upRatios.length,
        reversibleMediaCount,
        upStuckInvisibleCount: upStuckInvisibleTexts.length,
        upStuckInvisibleTexts,
        topReturnRestored,
        bidirectionalPass: upStuckInvisibleTexts.length === 0 && topReturnRestored,
      };

      const centerReelScrollTravelPx = Math.round(
        Math.max(0, ...media.map((_, i) => (Number.isFinite(mediaTopMins[i]) ? mediaTopMaxs[i] - mediaTopMins[i] : 0)))
      );
      const bodyScrollArchetype = (document.body.getAttribute('data-scroll-archetype') || '').trim() || null;

      // Seam-targeted probes across adjacent beat pairs
      const tolPx = Math.max(8, Math.round(vw * 0.007));
      const declTolPx = Math.max(10, Math.round(vw * 0.009));
      const fgSelector = 'h1, h2, h3, h4, p, li, dt, dd, a, button, img, video, canvas, svg, figure, blockquote, [data-color-block], .pattern-snake, .pattern-component';
      const seams = [];
      for (let k = 0; k < beatsInfo.length - 1; k++) {
        const upper = beatsInfo[k];
        const lower = beatsInfo[k + 1];
        const seamY = lower.docTop;
        const centerSy = Math.max(0, Math.min(maxScroll, Math.round(seamY - vh * 0.5)));
        applyScrollPos(centerSy);
        const seamScreenY = Math.round(lower.el.getBoundingClientRect().top);

        const isVisibleRect = (el) => {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.15) return null;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0 ? r : null;
        };

        let upperActive = false;
        let lowerActive = false;
        let middleBandActive = false;
        for (const el of upper.el.querySelectorAll(fgSelector)) {
          const r = isVisibleRect(el);
          if (!r) continue;
          if (r.bottom > vh * 0.08 && r.top < Math.min(vh * 0.92, seamScreenY + 24)) upperActive = true;
          if (r.bottom > vh * 0.22 && r.top < vh * 0.78) middleBandActive = true;
        }
        for (const el of lower.el.querySelectorAll(fgSelector)) {
          const r = isVisibleRect(el);
          if (!r) continue;
          if (r.bottom > Math.max(vh * 0.08, seamScreenY - 24) && r.top < vh * 0.92) lowerActive = true;
          if (r.bottom > vh * 0.22 && r.top < vh * 0.78) middleBandActive = true;
        }
        const deadVoid = (maxScroll >= vh * 0.4 && seamScreenY >= vh * 0.25 && seamScreenY <= vh * 0.75)
          ? (!middleBandActive || (!upperActive && !lowerActive))
          : false;

        let minDriftPx = 0;
        let sharedAxesPx = [];
        let plumbAligned = true;
        let declaredAxisMatched = declaredPlumbPx.length === 0;
        if (upper.plumbCandidatesPx.length > 0 && lower.plumbCandidatesPx.length > 0) {
          minDriftPx = Infinity;
          const axisSet = new Set();
          for (const xA of upper.plumbCandidatesPx) {
            for (const xB of lower.plumbCandidatesPx) {
              const dist = Math.abs(xA - xB);
              if (dist < minDriftPx) minDriftPx = dist;
              if (dist <= tolPx) {
                axisSet.add(Math.round((xA + xB) * 0.5));
              }
            }
          }
          sharedAxesPx = Array.from(axisSet).sort((a, b) => a - b);
          plumbAligned = sharedAxesPx.length > 0;
          if (declaredPlumbPx.length > 0) {
            declaredAxisMatched = sharedAxesPx.some((ax) => declaredPlumbPx.some((dx) => Math.abs(ax - dx) <= declTolPx));
          }
        }
        const sharedAxesPct = sharedAxesPx.map((x) => +((x / vw) * 100).toFixed(2));

        seams.push({
          index: k + 1,
          fromId: upper.id,
          toId: lower.id,
          seamY,
          centerSy,
          seamScreenY,
          upperActive,
          lowerActive,
          middleBandActive,
          deadVoid,
          minDriftPx: Number.isFinite(minDriftPx) ? minDriftPx : 0,
          tolPx,
          sharedAxesPx,
          sharedAxesPct,
          plumbAligned,
          declaredAxisMatched,
        });
      }

      const infiniteAnimations = [];
      for (const el of document.querySelectorAll('body *')) {
        const cs = getComputedStyle(el);
        const iter = String(cs.animationIterationCount || '');
        const animName = String(cs.animationName || 'none').trim();
        if (!iter.includes('infinite') || animName === 'none') continue;
        const cls = typeof el.className === 'string' ? el.className.trim().split(/\\s+/).filter(Boolean).slice(0, 2).join('.') : '';
        const selector = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (cls ? '.' + cls : '');
        const isTicker = el.matches('[data-motion-role="ticker"], .ticker-track, .marquee-track') || Boolean(el.closest('[data-motion-role="ticker"]'));
        const isMediaOrHero = el.matches('img, figure, picture, video') || Boolean(el.querySelector('img, figure, picture, video')) || /(breathe|float|pulse|bob|wobble)/i.test(animName);
        infiniteAnimations.push({ selector, animationName: animName, isTicker, isMediaOrHero });
      }

      const scrubbedParentSvgs = new Set();
      svgTargets.forEach((st, idx) => {
        if (statesPerSvgTarget[idx].size >= 2) {
          const parentSvg = st.closest('svg');
          if (parentSvg) scrubbedParentSvgs.add(parentSvg);
        }
      });
      const svgScrollScrubCount = scrubbedParentSvgs.size;
      const rasterParallaxCount = transformsPerMedia.filter((set) => set.size >= 2).length;
      const parallaxMediaCount = rasterParallaxCount + svgScrollScrubCount;
      const pre = document.createElement('pre');
      pre.id = 'ceiling-json';
      pre.textContent = JSON.stringify({
        hasReducedMotionSupport,
        computedMandatorySnap,
        maxScroll,
        layoutThrashTransitions,
        stuckInvisibleTexts: Array.from(stuckSet),
        stuckInvisibleTextCount: stuckSet.size,
        svgScrollScrubCount,
        parallaxMediaCount,
        bidirectionalAudit,
        centerReelScrollTravelPx,
        bodyScrollArchetype,
        fadeUpSpamCount,
        infiniteAnimations,
        beats: beatsInfo.map(({ el, ...rest }) => rest),
        seams,
      });
      document.body.appendChild(pre);
    })();
  </script>`;

  let injected = rawHtml.includes('<head>')
    ? rawHtml.replace('<head>', `<head><base href="${baseHref}" /><style>html{overflow:hidden!important;height:100vh!important;}</style>`)
    : `<base href="${baseHref}" />` + rawHtml;
  injected = injected.includes('</body>') ? injected.replace('</body>', `${auditScript}</body>`) : injected + auditScript;

  const dom = runChromeDumpDom(injected, { windowSize: `${vw},${vh}`, virtualTimeMs: 2200 });
  const m = dom.match(/<pre id="ceiling-json">([\s\S]*?)<\/pre>/);
  if (!m || !m[1]) throw new Error('Scroll audit telemetry probe failed in Chrome.');
  const telemetry = JSON.parse(decodeHtmlEntities(m[1]));
  if (/prefers-reduced-motion\s*:\s*reduce/i.test(collectAuthorCssText(htmlFile, rawHtml))) {
    telemetry.hasReducedMotionSupport = true;
  }

  const beatsList = telemetry.beats || [];
  const seamsList = telemetry.seams || [];

  // 2b. Capture seam-targeted filmstrip when 2+ beats exist
  let seamFilmstripPath = null;
  if (seamsList.length >= 1) {
    const seamCards = [];
    for (const seam of seamsList) {
      const seamPng = path.join(outDir, `seam_${String(seam.index).padStart(2, '0')}.png`);
      const seamHtml = buildNormalizedScrollHtml(htmlFile, 0, { exactSy: seam.centerSy });
      runChromeScreenshotFromHtml(seamHtml, seamPng, { width: vw, height: vh, virtualTimeMs: 2200 });
      const seamLinePct = Math.max(0, Math.min(100, +((seam.seamScreenY / vh) * 100).toFixed(2)));
      const plumbLinesOverlay = (seam.sharedAxesPct.length ? seam.sharedAxesPct : declaredPlumbLinesPct)
        .map((pct) => `<div class="plumb-v" style="left:${pct}%;"></div>`)
        .join('');
      const statusColor = seam.plumbAligned && !seam.deadVoid ? '#00FFB3' : '#FF5A1F';
      seamCards.push(`<div class="sf">
        <div class="frame">
          <img src="${fileToDataUri(seamPng)}" alt="Seam ${seam.index}" />
          <div class="seam-h" style="top:${seamLinePct}%;"><span>SEAM ${escapeHtml(seam.fromId)}→${escapeHtml(seam.toId)}</span></div>
          ${plumbLinesOverlay}
        </div>
        <div class="cap" style="color:${statusColor}">S${seam.index}: ${escapeHtml(seam.fromId)}→${escapeHtml(seam.toId)} · sy=${seam.centerSy}px · Drift=${seam.minDriftPx}px · Void=${seam.deadVoid}</div>
      </div>`);
    }
    const sCols = Math.min(3, seamCards.length);
    const sRows = Math.ceil(seamCards.length / sCols);
    const seamStripHtml = `<!doctype html><html><head><meta charset="utf-8" /><style>
      body { margin:0; padding:24px; background:#0D0F14; color:#F4F3EF; font-family:Consolas,monospace; }
      .hdr { display:flex; justify-content:space-between; border-bottom:1px solid #262B36; padding-bottom:10px; margin-bottom:16px; font-size:14px; }
      .grid { display:grid; grid-template-columns:repeat(${sCols}, minmax(0,1fr)); gap:14px; }
      .sf { background:#151820; border:1px solid #262B36; overflow:hidden; }
      .frame { position:relative; width:100%; aspect-ratio:${vw}/${vh}; background:#000; overflow:hidden; }
      .frame img { width:100%; height:100%; object-fit:contain; display:block; }
      .seam-h { position:absolute; left:0; right:0; border-top:2px dashed #FF2400; pointer-events:none; }
      .seam-h span { position:absolute; right:6px; top:3px; font-size:10px; background:rgba(13,15,20,0.88); color:#FF6B4A; padding:1px 5px; }
      .plumb-v { position:absolute; top:0; bottom:0; border-left:1.5px dashed rgba(0,255,179,0.75); pointer-events:none; }
      .cap { padding:7px 10px; font-size:11px; }
    </style></head><body>
      <div class="hdr"><span>CEILING-TASTE v0.5 · SECTION SEAM &amp; PLUMB-LINE FILMSTRIP</span><span>${seamsList.length} seam(s) · ${vw}x${vh}</span></div>
      <div class="grid">${seamCards.join('')}</div>
    </body></html>`;
    seamFilmstripPath = path.join(outDir, 'seam-filmstrip.png');
    runChromeScreenshotFromHtml(seamStripHtml, seamFilmstripPath, { width: 1560, height: 120 + sRows * 310, virtualTimeMs: 2200 });
  }

  // 3. Multi-zoom telemetry probes (zoom-out hidden headings + zoom-in clipped captions)
  const zoomOutScript = `<script id="ceiling-zoom-out-probe">
    (() => {
      const vh = window.innerHeight || 1400;
      const hidden = [];
      const candidates = document.querySelectorAll('h1, h2, h3, .beat-lead-line, .line-inner');
      for (const el of candidates) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none') continue;
        const r = el.getBoundingClientRect();
        if (r.height <= 0 || r.width <= 0) continue;
        if (r.bottom < 0 || r.top > vh * 0.96) continue;
        const label = (el.textContent || '').trim().slice(0, 36);
        if (parseFloat(cs.opacity) < 0.15 || cs.visibility === 'hidden') {
          hidden.push(label + ' (invisible)');
          continue;
        }
        const mask = el.closest('.line-mask');
        if (mask && el !== mask) {
          const mr = mask.getBoundingClientRect();
          const visH = Math.max(0, Math.min(r.bottom, mr.bottom) - Math.max(r.top, mr.top));
          if (r.height > 4 && visH / r.height < 0.6) {
            hidden.push(label + ' (masked-clip)');
          }
        }
      }
      const pre = document.createElement('pre');
      pre.id = 'ceiling-zoom-json';
      pre.textContent = JSON.stringify({ zoomOutHiddenHeadings: hidden.length, zoomOutHiddenDetails: hidden });
      document.body.appendChild(pre);
    })();
  </script>`;
  const baseInjected = rawHtml.includes('<head>')
    ? rawHtml.replace('<head>', `<head><base href="${baseHref}" />`)
    : `<base href="${baseHref}" />` + rawHtml;
  const zoomOutHtml = baseInjected.includes('</body>') ? baseInjected.replace('</body>', `${zoomOutScript}</body>`) : baseInjected + zoomOutScript;
  const zoomOutDom = runChromeDumpDom(zoomOutHtml, { windowSize: '2160,1400', virtualTimeMs: 2200 });
  const zom = zoomOutDom.match(/<pre id="ceiling-zoom-json">([\s\S]*?)<\/pre>/);
  const zoomOutData = zom && zom[1] ? JSON.parse(decodeHtmlEntities(zom[1])) : { zoomOutHiddenHeadings: 0, zoomOutHiddenDetails: [] };

  const zoomInScript = `<script id="ceiling-zoom-in-probe">
    (() => {
      const clipped = [];
      const targets = document.querySelectorAll('.capture-caption, .capture-status, h1, h2, dt, dd');
      for (const el of targets) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        const sec = el.closest('section, footer, .capture-card');
        if (sec) {
          const sr = sec.getBoundingClientRect();
          if (r.bottom > sr.bottom + 2 || r.top < sr.top - 2) {
            clipped.push((el.textContent || '').trim().slice(0, 36) + ' (section-overflow)');
            continue;
          }
        }
        let parent = el.parentElement;
        while (parent && parent !== document.body && parent !== document.documentElement) {
          const pcs = getComputedStyle(parent);
          const ovY = (pcs.overflowY || '').toLowerCase();
          if (ovY === 'hidden' || ovY === 'clip') {
            const pr = parent.getBoundingClientRect();
            if (r.bottom > pr.bottom + 2 || r.top < pr.top - 2) {
              clipped.push((el.textContent || '').trim().slice(0, 36) + ' (parent-clip)');
              break;
            }
          }
          parent = parent.parentElement;
        }
      }
      const pre = document.createElement('pre');
      pre.id = 'ceiling-zoom-json';
      pre.textContent = JSON.stringify({ zoomInClippedCaptions: clipped.length, zoomInClippedDetails: clipped });
      document.body.appendChild(pre);
    })();
  </script>`;
  const zoomInHtml = baseInjected.includes('</body>') ? baseInjected.replace('</body>', `${zoomInScript}</body>`) : baseInjected + zoomInScript;
  const zoomInDom = runChromeDumpDom(zoomInHtml, { windowSize: '1024,580', virtualTimeMs: 2200 });
  const zim = zoomInDom.match(/<pre id="ceiling-zoom-json">([\s\S]*?)<\/pre>/);
  const zoomInData = zim && zim[1] ? JSON.parse(decodeHtmlEntities(zim[1])) : { zoomInClippedCaptions: 0, zoomInClippedDetails: [] };

  const multiZoomCheck = {
    zoomOutViewport: '2160x1400',
    zoomInViewport: '1024x580',
    zoomOutHiddenHeadings: zoomOutData.zoomOutHiddenHeadings || 0,
    zoomOutHiddenDetails: zoomOutData.zoomOutHiddenDetails || [],
    zoomInClippedCaptions: zoomInData.zoomInClippedCaptions || 0,
    zoomInClippedDetails: zoomInData.zoomInClippedDetails || [],
  };

  // 4. Anti-PPT, Plumb-Line Continuity & Seam Audits
  const antiPptViolations = [];
  const hasMandatoryScrollSnap = Boolean(hasAuthorSnapRule || telemetry.computedMandatorySnap);
  if (!allowScrollSnap && hasMandatoryScrollSnap) {
    antiPptViolations.push({
      code: 'PPT_MANDATORY_SCROLL_SNAP',
      severity: 'critical',
      penalty: 25,
      detail: 'Mandatory scroll-snap-type detected; enforces slide-deck snapping instead of fluid editorial scroll.',
    });
  }

  const scrollArchetype = storyBlueprint?.motionContract?.scrollArchetype || telemetry.bodyScrollArchetype || null;
  const isCenterReelMode = scrollArchetype === 'fixed-chrome-center-reel' && (telemetry.centerReelScrollTravelPx || 0) >= 200;

  const allowMultiPin = Boolean(
    hasFlag('--allow-multi-pin') ||
    storyBlueprint?.allowMultiPin ||
    storyBlueprint?.antiPptContracts?.maxPinnedShowcases === 'unlimited'
  );
  const pinnedBeatCount = beatsList.filter((b) => b.isPinnedBeat).length;
  if (!isCenterReelMode && ((!allowMultiPin && pinnedBeatCount >= 2) || (beatsList.length >= 3 && (telemetry.maxScroll ?? 0) < vh * 0.25))) {
    antiPptViolations.push({
      code: 'PPT_MULTI_SECTION_PIN_TRAP',
      severity: 'critical',
      penalty: 25,
      detail: `pinnedBeatCount=${pinnedBeatCount}, allowMultiPin=${allowMultiPin}, maxScroll=${telemetry.maxScroll ?? 0}px across ${beatsList.length} beats (fixed slide stage / multi-pin scrolljacking).`,
    });
  }

  let hasRigid100vhRun = false;
  for (let i = 0; i <= beatsList.length - 3; i++) {
    const win = beatsList.slice(i, i + 3);
    const allNear100vh = win.every((b) => b.heightVhRatio >= 0.88 && b.heightVhRatio <= 1.20);
    const heights = win.map((b) => b.height);
    const spread = Math.max(...heights) - Math.min(...heights);
    const rigidCount = win.filter((b) => b.overflowY === 'hidden' || b.overflowY === 'clip' || b.isCenteredBox).length;
    if (allNear100vh && spread <= 12 && (rigidCount >= 2 || hasAuthorSection100vhRule)) {
      hasRigid100vhRun = true;
      break;
    }
  }
  if (hasRigid100vhRun) {
    antiPptViolations.push({
      code: 'PPT_RIGID_100VH_SLIDES',
      severity: 'critical',
      penalty: 20,
      detail: '3+ consecutive uniform ~100vh slide frames with rigid clipping/centering or explicit 100vh section heights.',
    });
  }

  const bidirAudit = telemetry.bidirectionalAudit || {
    checked: false,
    upSteps: 0,
    reversibleMediaCount: 0,
    upStuckInvisibleCount: 0,
    upStuckInvisibleTexts: [],
    topReturnRestored: true,
    bidirectionalPass: true,
  };
  if (bidirAudit.checked && !bidirAudit.topReturnRestored) {
    antiPptViolations.push({
      code: 'SCROLL_UP_STATE_NOT_RESTORED',
      severity: 'warning',
      penalty: 12,
      detail: 'Top polarity/scrolled chrome state did not restore cleanly after UP scroll return to y=0.',
    });
  }
  const deadVoidSeams = seamsList.filter((s) => s.deadVoid);
  if (deadVoidSeams.length > 0) {
    antiPptViolations.push({
      code: 'SEAM_DEAD_VOID',
      severity: 'warning',
      penalty: Math.min(24, deadVoidSeams.length * 12),
      detail: `${deadVoidSeams.length} section seam(s) leave the middle band visibly empty (${deadVoidSeams.map((s) => `${s.fromId}->${s.toId}`).join(', ')}).`,
    });
  }

  const antiPptCriticalCount = antiPptViolations.filter((v) => v.severity === 'critical').length;
  const antiPptPenalty = antiPptViolations.reduce((acc, v) => acc + v.penalty, 0);
  const antiPptAudit = {
    antiPptPass: antiPptCriticalCount === 0 && deadVoidSeams.length === 0,
    criticalCount: antiPptCriticalCount,
    hasMandatoryScrollSnap,
    pinnedBeatCount,
    hasRigid100vhRun,
    deadVoidSeamCount: deadVoidSeams.length,
    violations: antiPptViolations,
  };

  const enforcePlumb = Boolean(storyBlueprintFlag || declaredPlumbLinesPct.length > 0 || beatsList.length >= 3);
  const brokenPlumbSeams = enforcePlumb ? seamsList.filter((s) => !s.plumbAligned) : [];
  const plumbPenalty = Math.min(24, brokenPlumbSeams.length * 12);
  const plumbContinuityPass = brokenPlumbSeams.length === 0;
  const plumbLineAudit = {
    enforced: enforcePlumb,
    plumbContinuityPass,
    declaredPlumbLinesPct,
    brokenSeamCount: brokenPlumbSeams.length,
    brokenSeams: brokenPlumbSeams.map((s) => `${s.fromId}->${s.toId} (minDrift=${s.minDriftPx}px > tol=${s.tolPx}px)`),
    ...(brokenPlumbSeams.length ? { violationCode: 'PLUMB_LINE_DISCONTINUITY', penalty: plumbPenalty } : {}),
  };

  const seamAudit = {
    beatCount: beatsList.length,
    seamCount: seamsList.length,
    beats: beatsList,
    seams: seamsList,
  };

  // 4b. Motion Contract Lock Audit (Anti-Reward-Hacking against unauthorized infinite loops)
  const idleLoopPolicy = storyBlueprint?.motionContract?.idleLoopPolicy || 'forbid';
  const forbidIdleMediaBreathe = storyBlueprint?.motionContract?.forbidIdleMediaBreathe ?? (idleLoopPolicy !== 'ambient');
  const infiniteAnimations = telemetry.infiniteAnimations || [];
  const motionContractViolations = [];
  for (const anim of infiniteAnimations) {
    if (forbidIdleMediaBreathe && anim.isMediaOrHero) {
      motionContractViolations.push({
        code: 'MOTION_IDLE_MEDIA_BREATHE',
        severity: 'critical',
        penalty: 25,
        selector: anim.selector,
        animationName: anim.animationName,
        detail: `Unauthorized infinite media/hero animation "${anim.animationName}" on ${anim.selector} (forbidIdleMediaBreathe=true under idleLoopPolicy=${idleLoopPolicy}).`,
      });
    } else if (idleLoopPolicy === 'forbid' || (idleLoopPolicy === 'ticker-only' && !anim.isTicker)) {
      motionContractViolations.push({
        code: 'MOTION_UNAUTHORIZED_IDLE_LOOP',
        severity: 'critical',
        penalty: 25,
        selector: anim.selector,
        animationName: anim.animationName,
        detail: `Unauthorized infinite loop "${anim.animationName}" on ${anim.selector} violates idleLoopPolicy=${idleLoopPolicy}.`,
      });
    }
  }
  const motionContractPenalty = Math.min(35, motionContractViolations.reduce((acc, v) => acc + v.penalty, 0));
  const motionContractPass = motionContractViolations.length === 0;
  const motionContractAudit = {
    enforced: true,
    idleLoopPolicy,
    forbidIdleMediaBreathe,
    motionContractPass,
    infiniteAnimations,
    violations: motionContractViolations,
  };

  const rScrollCraft = Math.max(
    0,
    Math.min(
      100,
      100 -
        (!telemetry.hasReducedMotionSupport ? 20 : 0) -
        Math.min(30, telemetry.layoutThrashTransitions.length * 10) -
        Math.min(35, telemetry.stuckInvisibleTextCount * 15) -
        Math.min(25, (bidirAudit.upStuckInvisibleCount || 0) * 15) -
        (!isCenterReelMode && telemetry.parallaxMediaCount === 0 ? 15 : 0) -
        (telemetry.fadeUpSpamCount > 8 ? 15 : 0) -
        (multiZoomCheck.zoomOutHiddenHeadings > 0 ? 20 : 0) -
        (multiZoomCheck.zoomInClippedCaptions > 0 ? 20 : 0) -
        antiPptPenalty -
        plumbPenalty -
        motionContractPenalty
    )
  );
  const scrollPass =
    telemetry.hasReducedMotionSupport &&
    telemetry.layoutThrashTransitions.length === 0 &&
    telemetry.stuckInvisibleTextCount === 0 &&
    (bidirAudit.upStuckInvisibleCount || 0) === 0 &&
    Boolean(bidirAudit.topReturnRestored) &&
    multiZoomCheck.zoomOutHiddenHeadings === 0 &&
    multiZoomCheck.zoomInClippedCaptions === 0 &&
    antiPptCriticalCount === 0 &&
    motionContractPass &&
    (!storyBlueprintFlag || plumbContinuityPass) &&
    rScrollCraft >= 85;

  const { beats: _bDrop, seams: _sDrop, computedMandatorySnap: _cmsDrop, maxScroll: _msDrop, infiniteAnimations: _iaDrop, bidirectionalAudit: _baDrop, ...legacyTelemetry } = telemetry;
  const report = {
    schemaVersion: 'ceiling-scroll-audit-v2',
    htmlFile,
    scrollPass,
    rScrollCraft,
    ...legacyTelemetry,
    bidirectionalAudit: bidirAudit,
    multiZoomCheck,
    seamAudit,
    plumbLineAudit,
    antiPptAudit,
    motionContractAudit,
    filmstripPath,
    seamFilmstripPath,
    stepFrames,
  };
  const outJson = path.join(outDir, 'scroll-audit.json');
  fs.writeFileSync(outJson, JSON.stringify(report, null, 2), 'utf8');
  console.log(`[AUDIT-SCROLL] scrollPass=${scrollPass} | R_scroll=${rScrollCraft}/100 | Bidir=${bidirAudit.bidirectionalPass} | MotionLock=${motionContractPass} | AntiPpt=${antiPptAudit.antiPptPass} | Plumb=${plumbContinuityPass} (${seamsList.length} seams) | ParallaxMedia=${telemetry.parallaxMediaCount} | Thrash=${telemetry.layoutThrashTransitions.length} | Stuck=${telemetry.stuckInvisibleTextCount} -> ${filmstripPath}`);
  console.log(JSON.stringify(report, null, 2));

  if (strict && !scrollPass) {
    process.exit(1);
  }
}

// ---------------------------------------------------------------------------
// 5d. --ux-blueprint: v0.4.0 Cognitive Budget & Progressive Disclosure Partitioner
// ---------------------------------------------------------------------------

function parseUxFeatureList(rawArg) {
  if (!rawArg) return [];
  const trimmed = String(rawArg).trim();
  const maybePath = path.resolve(trimmed);
  if (fs.existsSync(maybePath) && fs.statSync(maybePath).isFile()) {
    const parsed = JSON.parse(fs.readFileSync(maybePath, 'utf8'));
    if (Array.isArray(parsed)) return parsed.map((x) => String(x).trim()).filter(Boolean);
    if (Array.isArray(parsed?.features)) return parsed.features.map((x) => String(x).trim()).filter(Boolean);
  }
  return trimmed.split(',').map((s) => s.trim()).filter(Boolean);
}

function classifyUxFeatures(features, profile, intent, mode = 'greenfield') {
  const isFunnel = profile === 'narrative-funnel';
  const isBrownfield = mode === 'brownfield';
  const l1MaxCta = 1;
  const l2MaxChunks = isFunnel ? 3 : 4;
  const maxNavItems = 5;

  const l1Candidates = [];
  const l2Candidates = [];
  const l3Deferred = [];

  const deferRegex = /((데이터\s*표|종목\s*표|목록\s*표|테이블|table)|전체\s*내역|거래\s*내역|csv|엑셀|내보내기|가져오기|설정|settings|필터|filter|고급|검색|search|상세|detail|패널|drawer|모달|dialog|입력|폼|form|등록|추가|수정|삭제|3d|관계도|히스토리|history|로그|log|약관|비교|compare)/i;
  const heroRegex = /(순자산|총\s*자산|핵심|요약|헤드라인|hero|kpi|적합|매출|가치|전환|cta|예약|추가|기록|시작)/i;

  for (const feat of features) {
    if (deferRegex.test(feat)) {
      let targetSurface = 'drawer';
      if (/(입력|폼|form|등록|추가|수정|비교|compare|dialog|모달)/i.test(feat)) targetSurface = 'dialog';
      else if (/(고급|부가|수수료|메모|옵션|약관|상세\s*설명)/i.test(feat)) targetSurface = 'details';
      else if (/(설정|settings|가져오기|csv|전체\s*내역|히스토리|로그|3d|접속|뉴스)/i.test(feat)) targetSurface = 'subview';
      l3Deferred.push({ feature: feat, disclosure: targetSurface, reason: 'On-demand detail deferred out of initial viewport' });
    } else if (heroRegex.test(feat) && l1Candidates.length < 2) {
      l1Candidates.push(feat);
    } else if (l2Candidates.length < l2MaxChunks) {
      l2Candidates.push(feat);
    } else {
      l3Deferred.push({ feature: feat, disclosure: 'drawer', reason: `Exceeds L2 chunk budget (${l2MaxChunks})` });
    }
  }

  const primarySignal = l1Candidates[0] || features[0] || intent || 'Primary decision signal';
  const primaryAction = features.find((f) => /(추가|기록|비교|시작|예약|submit|create|add)/i.test(f)) || (isFunnel ? 'Primary Conversion CTA' : 'Primary Action CTA');

  const bannedSlop = [
    'DUPLICATE_KPI_ECHO',
    'MANUAL_FILTER_APPLY_BUTTON',
    'MOBILE_BOTTOM_TAB_OVERLOAD_GT_5',
    'ABOVE_FOLD_FORM_DUMP_GT_4',
    'COMPETING_PRIMARY_CTAS',
  ];
  if (isBrownfield) {
    bannedSlop.push('VISUAL_THEME_REWRITE', 'ROOT_CSS_TOKEN_MUTATION', 'NEW_INLINE_STYLE_UNDER_STRICT_CSP');
  }

  const designLock = isBrownfield
    ? {
        enabled: true,
        preserveVisualTokens: true,
        skipVisualKeyframes: true,
        forbidThemeSwap: true,
        forbidNewInlineStylesOnCleanBaseline: true,
        rules: [
          'Freeze 100% existing :root CSS custom properties, typography, and surface colors',
          'Skip Stage 0-3 visual keyframe generation; refactor L1->L2->L3 hierarchy & disclosure only',
          'Verify zero visual drift via --audit-ux --baseline <originalTarget> --strict',
        ],
      }
    : { enabled: false };

  return {
    schemaVersion: 'designflow-ux-blueprint-v1',
    profile,
    mode,
    intent: intent || `${profile} experience`,
    designLock,
    cognitiveBudgets: {
      viewportQuestionMax: 1,
      primaryCtaMax: l1MaxCta,
      l2ChunksMax: l2MaxChunks,
      topNavMax: maxNavItems,
      mobileBottomTabsMax: 5,
      aboveFoldInputsMax: 4,
      overviewTableRowsMax: 8,
    },
    tiers: {
      L1_Surface: {
        dwellTarget: '0.5s glance',
        primarySignal,
        primaryAction,
        secondaryCandidates: l1Candidates.slice(1),
      },
      L2_Context: {
        dwellTarget: '3s scan',
        chunks: l2Candidates.slice(0, l2MaxChunks),
        instantFiltersOnly: true,
      },
      L3_Deferred: {
        dwellTarget: 'on-demand',
        items: l3Deferred,
      },
    },
    requiredStates: ['Empty', 'Loading', 'Error', 'Undo/Feedback', 'Reduced-Motion'],
    bannedSlop,
  };
}

async function cmdUxBlueprint() {
  const profile = getFlag('--profile', 'task-tool');
  const rawMode = getFlag('--mode', hasFlag('--preserve-design') ? 'brownfield' : 'greenfield');
  const mode = rawMode === 'brownfield' ? 'brownfield' : 'greenfield';
  const intent = getFlag('--intent', 'Focused operational workspace');
  const featuresRaw = getFlag('--features', '');
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'ux-blueprint')));
  ensureDir(outDir);

  const features = parseUxFeatureList(featuresRaw);
  if (!features.length) {
    throw new Error('Usage: --ux-blueprint --features <csvOrJsonFile> [--profile task-tool|narrative-funnel] [--mode greenfield|brownfield] [--intent <text>] --out <outDir>');
  }

  const bp = classifyUxFeatures(features, profile, intent, mode);
  if (profile === 'narrative-funnel' && mode === 'greenfield') {
    bp.storyHint = 'For multi-beat below-the-fold narrative pacing, shared plumb lines, and seam handoffs, run --story-blueprint --claims "<c1,c2,...>".';
  }
  const jsonPath = path.join(outDir, 'ux-blueprint.json');
  fs.writeFileSync(jsonPath, JSON.stringify(bp, null, 2), 'utf8');

  const boardPath = path.join(outDir, 'ux-blueprint-board.png');
  const l3Html = bp.tiers.L3_Deferred.items
    .map((x) => `<li><span class="badge">${escapeHtml(x.disclosure)}</span><span>${escapeHtml(x.feature)}</span></li>`)
    .join('') || '<li class="muted">None</li>';
  const l2Html = bp.tiers.L2_Context.chunks
    .map((c, i) => `<li><span class="idx">0${i + 1}</span><span>${escapeHtml(c)}</span></li>`)
    .join('') || '<li class="muted">None</li>';

  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
    * { box-sizing:border-box; }
    body { margin:0; padding:32px 36px; background:#0D1017; color:#F3F4F6; font-family:-apple-system, "Segoe UI", sans-serif; }
    .top { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:1px solid #262C38; padding-bottom:14px; margin-bottom:24px; }
    .tag { font-size:12px; letter-spacing:0.08em; color:#6EE7B7; font-weight:600; text-transform:uppercase; }
    h1 { margin:6px 0 0; font-size:24px; letter-spacing:-0.02em; }
    .budget { display:flex; gap:10px; font-size:12px; color:#9CA3AF; }
    .budget span { background:#161B24; border:1px solid #283040; padding:5px 10px; border-radius:6px; }
    .cols { display:grid; grid-template-columns:1fr 1.1fr 1.3fr; gap:18px; }
    .col { background:#141821; border:1px solid #262C38; border-radius:10px; padding:20px; }
    .col h2 { margin:0 0 6px; font-size:16px; display:flex; justify-content:space-between; align-items:center; }
    .sub { font-size:12px; color:#9CA3AF; margin-bottom:16px; }
    .hero-box { background:#1A2230; border:1px solid #2E7D5B; border-radius:8px; padding:14px; margin-bottom:12px; }
    .lbl { font-size:11px; color:#9CA3AF; margin-bottom:4px; }
    .val { font-size:16px; font-weight:600; color:#F9FAFB; }
    ul { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; gap:8px; }
    li { display:flex; align-items:center; gap:10px; background:#1A1F2B; border:1px solid #272E3D; border-radius:7px; padding:9px 12px; font-size:13px; }
    .idx { font-family:Consolas, monospace; font-size:11px; color:#6EE7B7; }
    .badge { font-family:Consolas, monospace; font-size:11px; padding:2px 7px; border-radius:4px; background:#232A38; color:#FCD34D; text-transform:uppercase; flex:0 0 auto; }
    .foot { margin-top:20px; display:flex; justify-content:space-between; font-size:12px; color:#9CA3AF; border-top:1px solid #262C38; padding-top:12px; }
  </style></head><body>
    <div class="top">
      <div><div class="tag">DesignFlow v0.4.0 · UX Progressive Disclosure Blueprint (${escapeHtml(bp.profile)})</div><h1>${escapeHtml(bp.intent)}</h1></div>
      <div class="budget">
        <span>Mode: ${bp.mode === 'brownfield' ? 'BROWNFIELD (100% Design Lock)' : 'GREENFIELD'}</span>
        <span>Max CTA: ${bp.cognitiveBudgets.primaryCtaMax}</span>
        <span>Max L2 Chunks: ${bp.cognitiveBudgets.l2ChunksMax}</span>
        <span>Max Nav: ${bp.cognitiveBudgets.topNavMax}</span>
        <span>Max Raw Inputs: ${bp.cognitiveBudgets.aboveFoldInputsMax}</span>
      </div>
    </div>
    <div class="cols">
      <div class="col">
        <h2>L1 · Surface <span>0.5s</span></h2>
        <div class="sub">한눈에 읽히는 단 1개의 판단 지표와 1개의 주 행동</div>
        <div class="hero-box"><div class="lbl">PRIMARY SIGNAL</div><div class="val">${escapeHtml(bp.tiers.L1_Surface.primarySignal)}</div></div>
        <div class="hero-box" style="border-color:#3B82F6"><div class="lbl">PRIMARY ACTION (MAX 1)</div><div class="val">${escapeHtml(bp.tiers.L1_Surface.primaryAction)}</div></div>
      </div>
      <div class="col">
        <h2>L2 · Context <span>3s</span></h2>
        <div class="sub">의사결정을 돕는 요약 청크 (즉시 필터 · 수동 적용 버튼 금지)</div>
        <ul>${l2Html}</ul>
      </div>
      <div class="col">
        <h2>L3 · Deferred <span>On-Demand</span></h2>
        <div class="sub">첫 화면에서 과감히 덜어낸 상세 표·폼·설정</div>
        <ul>${l3Html}</ul>
      </div>
    </div>
    <div class="foot">
      <span>Required States: ${bp.requiredStates.join(' · ')}</span>
      <span>Banned Slop: ${bp.bannedSlop.join(' · ')}</span>
    </div>
  </body></html>`;

  runChromeScreenshotFromHtml(html, boardPath, { width: 1440, height: 760, virtualTimeMs: 1400 });
  const result = { schemaVersion: bp.schemaVersion, jsonPath, boardPath, blueprint: bp };
  console.log(`[UX-BLUEPRINT] L1=1+1 | L2=${bp.tiers.L2_Context.chunks.length}/${bp.cognitiveBudgets.l2ChunksMax} | L3=${bp.tiers.L3_Deferred.items.length} deferred -> ${boardPath}`);
  console.log(JSON.stringify(result, null, 2));
}

// ---------------------------------------------------------------------------
// 5d-2. --story-blueprint: v0.5.0 Logical Editorial Storyboard & Plumb-Line Compiler
// ---------------------------------------------------------------------------

const STORY_EVIDENCE_TYPES = [
  'statement-hero',
  'triptych-gallery',
  'asymmetric-monograph',
  'comparison-split',
  'single-metric-proof',
  'panoramic-colophon',
  'interactive-specimen',
  'scrub-showcase',
];
const STORY_CADENCE_ROLES = [
  'hero-anchor',
  'editorial-triptych',
  'asymmetric-split',
  'panoramic-breather',
  'dense-spec-ledger',
  'pinned-showcase',
  'stark-verdict',
];
const STORY_HEIGHT_BANDS = [
  'compact-55-75vh',
  'balanced-85-105vh',
  'expansive-115-145vh',
  'rigid-100vh',
];
const WEB_BATON_KINDS = [
  'plumb-line-continue',
  'column-seam-handoff',
  'surface-polarity-invert',
  'panoramic-horizon-bridge',
  'sticky-aperture-once',
];
const MOTION_IDLE_POLICIES = ['forbid', 'ticker-only', 'ambient'];
const STORY_PLACEHOLDER_RE = /\b(?:todo|tbd|lorem|ipsum|xxx|placeholder)\b|\?\?\?|\{\{|\}\}|자리표|예시\s*문구/i;

function resolveStoryPlumbLines(rawFlag, parsedInput, refBlueprint) {
  if (rawFlag) {
    const parsed = String(rawFlag)
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isFinite(n) && n >= 0 && n <= 98)
      .map((n) => +n.toFixed(1));
    if (parsed.length >= 2) return [...new Set(parsed)].sort((a, b) => a - b);
  }
  if (Array.isArray(parsedInput?.plumbLines) && parsedInput.plumbLines.length >= 2) {
    const fromInput = parsedInput.plumbLines
      .map(Number)
      .filter((n) => Number.isFinite(n) && n >= 0 && n <= 98)
      .map((n) => +n.toFixed(1));
    if (fromInput.length >= 2) return [...new Set(fromInput)].sort((a, b) => a - b);
  }
  const box = refBlueprint?.spatialSkeleton?.focalAnchorBox;
  if (box && Number.isFinite(box.x) && Number.isFinite(box.w)) {
    const c1 = 2.1;
    const c2 = Math.max(8, Math.min(92, +(box.x * 100).toFixed(1)));
    const c3 = Math.max(12, Math.min(95, +((box.x + box.w) * 100).toFixed(1)));
    const raw = [c1, c2, c3].sort((a, b) => a - b);
    const deduped = [];
    for (const v of raw) {
      if (!deduped.length || Math.abs(v - deduped[deduped.length - 1]) >= 6) deduped.push(v);
    }
    if (deduped.length >= 2) return deduped;
  }
  return [2.1, 34.3, 66.7];
}

function slugifyBeatId(raw, idx) {
  const slug = String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 22);
  return slug ? `s${idx + 1}-${slug}` : `s${idx + 1}-beat`;
}

function compileStoryBlueprint({ rawInput, intent, plumbLines, refBlueprint = null, motionBlueprint = null, allowMultiPin = false, motionContractInput = {} }) {
  const defaultCadences = ['hero-anchor', 'editorial-triptych', 'asymmetric-split', 'panoramic-breather', 'dense-spec-ledger', 'stark-verdict'];
  const defaultEvidence = ['statement-hero', 'triptych-gallery', 'asymmetric-monograph', 'panoramic-colophon', 'single-metric-proof', 'comparison-split'];
  const defaultHeights = ['balanced-85-105vh', 'expansive-115-145vh', 'compact-55-75vh', 'balanced-85-105vh'];
  const defaultBatons = ['plumb-line-continue', 'column-seam-handoff', 'panoramic-horizon-bridge', 'surface-polarity-invert'];

  const resolvedMotionBp = motionBlueprint || refBlueprint?.motionBlueprint || null;
  const inputMc = rawInput && !Array.isArray(rawInput) && typeof rawInput === 'object' ? (rawInput.motionContract || {}) : {};
  const idleLoopPolicy = String(
    motionContractInput.idleLoopPolicy ||
    inputMc.idleLoopPolicy ||
    resolvedMotionBp?.recommendedIdleLoopPolicy ||
    'forbid'
  ).trim().toLowerCase();
  const scrollChoreography = Array.isArray(motionContractInput.scrollChoreography) && motionContractInput.scrollChoreography.length
    ? motionContractInput.scrollChoreography
    : (Array.isArray(inputMc.scrollChoreography) && inputMc.scrollChoreography.length
        ? inputMc.scrollChoreography
        : (resolvedMotionBp?.scrollArchetype === 'fixed-chrome-center-reel'
            ? ['fixed-chrome-center-reel', 'top-marquee-ticker', 'typewriter-wordmark']
            : ['scroll-parallax', 'tactile-state-transition']));
  const motionContract = {
    idleLoopPolicy,
    ...(resolvedMotionBp?.scrollArchetype ? { scrollArchetype: resolvedMotionBp.scrollArchetype } : {}),
    ...(resolvedMotionBp?.fixedChrome
      ? {
          fixedChromeLocks: {
            fixedNav: Boolean(resolvedMotionBp.fixedChrome.fixedNav),
            fixedWordmark: Boolean(resolvedMotionBp.fixedChrome.fixedWordmark),
            fixedTopTicker: Boolean(resolvedMotionBp.fixedChrome.fixedTopTicker),
            fixedBottomColophon: Boolean(resolvedMotionBp.fixedChrome.fixedBottomColophon),
          },
        }
      : {}),
    ...(resolvedMotionBp?.scrollingMedia
      ? { hasInfiniteScrollLoop: Boolean(resolvedMotionBp.scrollingMedia.hasInfiniteScrollLoop) }
      : {}),
    allowedIdleSelectors: idleLoopPolicy === 'ticker-only'
      ? ['[data-motion-role="ticker"]', '.ticker-track', '.marquee-track']
      : idleLoopPolicy === 'ambient'
        ? ['[data-motion-role="ambient"]', '[data-motion-role="ticker"]']
        : [],
    forbidIdleMediaBreathe: idleLoopPolicy !== 'ambient',
    scrollChoreography,
    interactionFeedback: 'css-transition-only',
    reducedMotionRequired: true,
  };

  let rawBeats = [];
  if (Array.isArray(rawInput)) {
    rawBeats = rawInput;
  } else if (rawInput && typeof rawInput === 'object' && Array.isArray(rawInput.beats)) {
    rawBeats = rawInput.beats;
  }

  const usedIds = new Set();
  const beats = rawBeats.map((item, idx) => {
    const isObj = item && typeof item === 'object' && !Array.isArray(item);
    const claim = String(isObj ? (item.claim ?? item.title ?? item.text ?? '') : item ?? '').trim();
    const dek = isObj ? String(item.dek ?? item.subtitle ?? '').trim() : '';

    let id = isObj && item.id ? String(item.id).trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-') : slugifyBeatId(claim, idx);
    if (!id) id = `s${idx + 1}-beat`;
    while (usedIds.has(id)) id = `${id}-${idx + 1}`;
    usedIds.add(id);

    const cadenceRole = isObj && item.cadenceRole
      ? String(item.cadenceRole).trim()
      : defaultCadences[idx % defaultCadences.length];
    const evidenceType = isObj && item.evidenceType
      ? String(item.evidenceType).trim()
      : (idx === rawBeats.length - 1 && idx >= 2 ? 'panoramic-colophon' : defaultEvidence[idx % defaultEvidence.length]);
    const heightBand = isObj && item.heightBand
      ? String(item.heightBand).trim()
      : defaultHeights[idx % defaultHeights.length];
    const plumbAnchorPct = isObj && Number.isFinite(Number(item.plumbAnchorPct))
      ? +Number(item.plumbAnchorPct).toFixed(1)
      : plumbLines[idx % plumbLines.length];

    const beatObj = {
      index: idx + 1,
      id,
      claim,
      ...(dek ? { dek } : {}),
      evidenceType,
      cadenceRole,
      heightBand,
      plumbAnchorPct,
      repeat: isObj && item.repeat === 'intended' ? 'intended' : null,
      ...(isObj && item.cardCount !== undefined ? { cardCount: Number(item.cardCount) } : {}),
      ...(isObj && item.primaryCtaCount !== undefined ? { primaryCtaCount: Number(item.primaryCtaCount) } : {}),
      ...(isObj && Array.isArray(item.claims) ? { claims: item.claims } : {}),
      batonToNext: null,
    };

    if (idx < rawBeats.length - 1) {
      if (isObj && item.batonToNext && typeof item.batonToNext === 'object') {
        beatObj.batonToNext = {
          kind: String(item.batonToNext.kind || '').trim(),
          axisPct: Number.isFinite(Number(item.batonToNext.axisPct)) ? +Number(item.batonToNext.axisPct).toFixed(1) : plumbLines[(idx + 1) % plumbLines.length],
          note: String(item.batonToNext.note || `Align seam onto shared ${plumbLines[(idx + 1) % plumbLines.length]}% plumb line`).trim(),
        };
      } else {
        const nextAxis = plumbLines[(idx + 1) % plumbLines.length];
        const kind = cadenceRole === 'pinned-showcase' ? 'sticky-aperture-once' : defaultBatons[idx % defaultBatons.length];
        beatObj.batonToNext = {
          kind,
          axisPct: nextAxis,
          note: `Carry ${plumbAnchorPct}% / ${nextAxis}% plumb axis across seam into Beat ${idx + 2}`,
        };
      }
    }
    return beatObj;
  });

  const validation = validateStoryBlueprint({ intent, plumbLines, beats, allowMultiPin, motionContract });
  const refColorLine = refBlueprint?.colorShare?.[0]?.hex
    ? `- Visual Reference Grounding: Polarity=${refBlueprint.polarity}, primary=${refBlueprint.colorShare[0].hex} (${refBlueprint.colorShare[0].sharePct}%), accent=${refBlueprint.colorShare[2]?.hex || refBlueprint.colorShare[1]?.hex || 'reference'}`
    : `- Visual Styling: Reference/Visual-First (do NOT hardcode generic SaaS colors or boxed cards).`;

  const keyframePromptBlocks = beats.map((b) => {
    const lines = [
      `### Beat ${b.index} (${b.id}) — 1 Beat = 1 Claim`,
      `- Claim (L1): "${b.claim}"${b.dek ? `\n- Supporting Dek (L2): "${b.dek}"` : ''}`,
      `- Evidence & Cadence: evidenceType=${b.evidenceType}, cadenceRole=${b.cadenceRole}, heightBand=${b.heightBand}`,
      `- Shared Page Plumb Lines (%): [${plumbLines.join(', ')}] (Anchor this beat's primary column at ${b.plumbAnchorPct}%)`,
      b.batonToNext
        ? `- Baton to Next Beat: ${b.batonToNext.kind} along ${b.batonToNext.axisPct}% (${b.batonToNext.note})`
        : `- Baton to Next Beat: Closing colophon beat (anchor footer columns onto shared plumb lines)`,
      `- Motion Contract: idleLoopPolicy=${motionContract.idleLoopPolicy}${motionContract.scrollArchetype ? `, scrollArchetype=${motionContract.scrollArchetype}` : ''}, forbidIdleMediaBreathe=${motionContract.forbidIdleMediaBreathe}, choreography=[${motionContract.scrollChoreography.join(', ')}]`,
      refColorLine,
    ];
    return lines.join('\n');
  });

  return {
    schemaVersion: 'designflow-story-blueprint-v1',
    valid: validation.valid,
    violations: validation.violations,
    intent,
    plumbLines,
    allowMultiPin,
    motionContract,
    antiPptContracts: {
      oneClaimPerBeat: true,
      maxPinnedShowcases: allowMultiPin ? 'unlimited' : 1,
      forbidUniform100vhRuns: true,
      forbidMandatoryScrollSnap: true,
      webNativeBatonOnly: true,
    },
    beats,
    keyframePromptBlocks,
  };
}

function validateStoryBlueprint({ intent, beats, allowMultiPin = false, motionContract = null }) {
  const violations = [];
  const add = (code, beatId, detail) => violations.push({ code, beatId, detail });

  if (!intent || STORY_PLACEHOLDER_RE.test(intent)) {
    add('PLACEHOLDER_OR_EMPTY_CLAIM', 'intent', 'Intent is empty or contains placeholder text.');
  }
  if (!beats.length) {
    add('PLACEHOLDER_OR_EMPTY_CLAIM', 'beats', 'At least one story beat is required.');
  }

  let pinnedCount = 0;
  let consecutive100vh = 0;

  for (let i = 0; i < beats.length; i++) {
    const b = beats[i];
    if (!b.claim || STORY_PLACEHOLDER_RE.test(b.claim) || (b.dek && STORY_PLACEHOLDER_RE.test(b.dek))) {
      add('PLACEHOLDER_OR_EMPTY_CLAIM', b.id, `Beat "${b.id}" has empty or placeholder claim/dek text.`);
    }
    if (!STORY_EVIDENCE_TYPES.includes(b.evidenceType)) {
      add('BEAT_CLAIM_OVERLOAD', b.id, `Unsupported evidenceType "${b.evidenceType}" (avoid multi-card walls; use one of: ${STORY_EVIDENCE_TYPES.join(', ')}).`);
    }
    if ((Number.isFinite(b.cardCount) && b.cardCount > 3) || (Number.isFinite(b.primaryCtaCount) && b.primaryCtaCount > 1) || (Array.isArray(b.claims) && b.claims.length > 1)) {
      add('BEAT_CLAIM_OVERLOAD', b.id, `Beat "${b.id}" violates 1-Beat-1-Claim budget (cardCount<=3, primaryCta<=1, single claim).`);
    }
    if (!STORY_CADENCE_ROLES.includes(b.cadenceRole)) {
      add('INVALID_CADENCE_ROLE', b.id, `Unknown cadenceRole "${b.cadenceRole}".`);
    }
    if (!STORY_HEIGHT_BANDS.includes(b.heightBand)) {
      add('INVALID_HEIGHT_BAND', b.id, `Unknown heightBand "${b.heightBand}".`);
    }
    if (i > 0 && b.cadenceRole === beats[i - 1].cadenceRole && b.repeat !== 'intended') {
      add('CADENCE_REPEAT_WITHOUT_INTENT', b.id, `Consecutive cadenceRole "${b.cadenceRole}" repeats "${beats[i - 1].id}" without repeat: "intended".`);
    }
    if (b.cadenceRole === 'pinned-showcase') pinnedCount++;
    if (b.heightBand === 'rigid-100vh') {
      consecutive100vh++;
      if (consecutive100vh >= 3) {
        add('PPT_UNIFORM_100VH_BLUEPRINT', b.id, '3+ consecutive beats locked to rigid-100vh produce a slide-deck cadence.');
      }
    } else {
      consecutive100vh = 0;
    }
    if (b.batonToNext && !WEB_BATON_KINDS.includes(b.batonToNext.kind)) {
      add('INVALID_WEB_BATON_KIND', b.id, `Baton kind "${b.batonToNext.kind}" is not web-native (allowed: ${WEB_BATON_KINDS.join(', ')}).`);
    }
  }

  if (!allowMultiPin && pinnedCount > 1) {
    add('PPT_MULTI_PIN_BLUEPRINT', 'beats', `${pinnedCount} pinned-showcase beats exceed max 1 pinned section (PPT scrolljacking risk).`);
  }
  if (motionContract && !MOTION_IDLE_POLICIES.includes(motionContract.idleLoopPolicy)) {
    add('INVALID_MOTION_CONTRACT', 'motionContract', `Unsupported idleLoopPolicy "${motionContract.idleLoopPolicy}" (allowed: ${MOTION_IDLE_POLICIES.join(', ')}).`);
  }

  return { valid: violations.length === 0, violations };
}

async function cmdStoryBlueprint() {
  const beatsFlag = getFlag('--beats', null);
  const claimsFlag = getFlag('--claims', getFlag('--features', null));
  const intent = getFlag('--intent', 'Editorial narrative experience');
  const plumbFlag = getFlag('--plumb-lines', null);
  const bpFlag = getFlag('--blueprint', null);
  const liveBpFlag = getFlag('--live-blueprint', null);
  const motionBpFlag = getFlag('--motion-blueprint', null);
  const idleLoopFlag = getFlag('--idle-loop', null);
  const motionChoreoFlag = getFlag('--motion-choreography', null);
  let allowMultiPin = hasFlag('--allow-multi-pin');
  const strict = hasFlag('--strict');
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'story-blueprint')));
  ensureDir(outDir);

  let rawInput = null;
  if (beatsFlag) {
    const absBeats = path.resolve(beatsFlag);
    if (!fs.existsSync(absBeats)) throw new Error(`Beats file not found: ${absBeats}`);
    rawInput = JSON.parse(fs.readFileSync(absBeats, 'utf8'));
  } else if (claimsFlag) {
    const trimmed = String(claimsFlag).trim();
    const maybeFile = path.resolve(trimmed);
    if (fs.existsSync(maybeFile) && fs.statSync(maybeFile).isFile()) {
      rawInput = JSON.parse(fs.readFileSync(maybeFile, 'utf8'));
    } else {
      rawInput = trimmed.split(',').map((s) => s.trim()).filter(Boolean);
    }
  }
  const hasBeats = Array.isArray(rawInput) ? rawInput.length > 0 : Array.isArray(rawInput?.beats) && rawInput.beats.length > 0;
  if (!hasBeats) {
    throw new Error('Usage: --story-blueprint (--claims <csvOrJson> | --beats <jsonFile>) [--intent <text>] [--plumb-lines <csvPct>] [--blueprint <blueprint.json>] [--allow-multi-pin] [--strict] --out <outDir>');
  }

  const refBlueprint = bpFlag && fs.existsSync(path.resolve(bpFlag))
    ? JSON.parse(fs.readFileSync(path.resolve(bpFlag), 'utf8'))
    : null;
  const liveBp = liveBpFlag && fs.existsSync(path.resolve(liveBpFlag))
    ? JSON.parse(fs.readFileSync(path.resolve(liveBpFlag), 'utf8'))
    : null;
  const motionBlueprint = motionBpFlag && fs.existsSync(path.resolve(motionBpFlag))
    ? JSON.parse(fs.readFileSync(path.resolve(motionBpFlag), 'utf8'))
    : null;
  if (liveBp && ((liveBp.pinnedSectionCount ?? 0) >= 2 || liveBp.replicationContract?.allowMultiPinRecommended || liveBp.inferredCapabilities?.hasMultiPhasePinnedSection)) {
    allowMultiPin = true;
  }
  const plumbLines = resolveStoryPlumbLines(plumbFlag, rawInput, refBlueprint);
  const detectedChoreo = [];
  if (liveBp?.inferredCapabilities?.hasBidirectionalReversibleScroll) detectedChoreo.push('bidirectional-reversible-scroll');
  if (liveBp?.inferredCapabilities?.hasMultiPhasePinnedSection) detectedChoreo.push('multi-phase-pinned-section');
  if (liveBp?.inferredCapabilities?.hasVelocityReactiveInertia) detectedChoreo.push('velocity-reactive-inertia');
  const explicitChoreo = motionChoreoFlag ? motionChoreoFlag.split(',').map((s) => s.trim()).filter(Boolean) : [];
  const mergedChoreo = [...new Set([...explicitChoreo, ...detectedChoreo])];
  const motionContractInput = {
    ...(idleLoopFlag ? { idleLoopPolicy: idleLoopFlag } : {}),
    ...(mergedChoreo.length ? { scrollChoreography: mergedChoreo } : {}),
  };
  const compiled = compileStoryBlueprint({ rawInput, intent, plumbLines, refBlueprint, motionBlueprint, allowMultiPin, motionContractInput });

  const boardPath = path.join(outDir, 'story-blueprint-board.png');
  const plumbTracks = plumbLines
    .map((pct) => `<div class="pguide" style="left:${pct}%;"><span>${pct}%</span></div>`)
    .join('');
  const beatRowsHtml = compiled.beats
    .map((b) => {
      const batonText = b.batonToNext ? `${b.batonToNext.kind} @ ${b.batonToNext.axisPct}%` : 'Closing colophon';
      return `<div class="brow">
        <div class="bmeta"><span class="bid">${escapeHtml(b.id)}</span><span class="pill">${escapeHtml(b.cadenceRole)}</span><span class="pill band">${escapeHtml(b.heightBand)}</span></div>
        <div class="bclaim">${escapeHtml(b.claim)}</div>
        <div class="bbaton"><span>Evidence: ${escapeHtml(b.evidenceType)} · Plumb: ${b.plumbAnchorPct}%</span><span>Baton → ${escapeHtml(batonText)}</span></div>
      </div>`;
    })
    .join('');
  const violHtml = compiled.violations.length
    ? compiled.violations.map((v) => `<div class="verr"><b>${escapeHtml(v.code)}</b> (${escapeHtml(v.beatId)}): ${escapeHtml(v.detail)}</div>`).join('')
    : '<div class="vok">ALL STORYBOARD CONTRACTS VALID · 1 BEAT = 1 CLAIM · WEB PLUMB-LINE CONTINUITY READY</div>';

  const boardHtml = `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
    * { box-sizing:border-box; }
    body { margin:0; padding:28px 34px; background:#0D1017; color:#F4F3EF; font-family:-apple-system, "Segoe UI", sans-serif; }
    .hdr { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:1px solid #262C38; padding-bottom:12px; margin-bottom:18px; }
    .tag { font-size:11px; letter-spacing:0.08em; color:#6EE7B7; font-weight:700; text-transform:uppercase; }
    h1 { margin:5px 0 0; font-size:22px; letter-spacing:-0.02em; }
    .status { font-family:Consolas, monospace; font-size:13px; font-weight:700; padding:6px 12px; border-radius:6px; background:${compiled.valid ? '#102A20' : '#2D1216'}; color:${compiled.valid ? '#34D399' : '#F87171'}; border:1px solid ${compiled.valid ? '#10B981' : '#EF4444'}; }
    .stage { position:relative; background:#121620; border:1px solid #262C38; padding:26px 20px 18px; margin-bottom:14px; }
    .pguide { position:absolute; top:0; bottom:0; border-left:1.5px dashed rgba(255, 90, 31, 0.72); pointer-events:none; }
    .pguide span { position:absolute; top:4px; left:4px; font-family:Consolas, monospace; font-size:10px; color:#FF8457; background:#0D1017; padding:1px 4px; }
    .brow { position:relative; z-index:2; background:rgba(20, 24, 34, 0.92); border:1px solid #2A3244; padding:11px 14px; margin-bottom:10px; }
    .bmeta { display:flex; align-items:center; gap:8px; margin-bottom:5px; }
    .bid { font-family:Consolas, monospace; font-size:12px; font-weight:700; color:#00FFB3; }
    .pill { font-family:Consolas, monospace; font-size:10px; padding:2px 7px; background:#1E2636; color:#D1D5DB; border:1px solid #334155; }
    .pill.band { color:#FCD34D; }
    .bclaim { font-size:15px; font-weight:600; color:#F9FAFB; margin-bottom:5px; }
    .bbaton { display:flex; justify-content:space-between; font-family:Consolas, monospace; font-size:11px; color:#9CA3AF; }
    .vok { padding:10px 12px; background:#10221C; border:1px solid #10B981; color:#6EE7B7; font-family:Consolas, monospace; font-size:12px; }
    .verr { padding:8px 12px; background:#231318; border:1px solid #EF4444; color:#FCA5A5; font-family:Consolas, monospace; font-size:11px; margin-bottom:6px; }
  </style></head><body>
    <div class="hdr">
      <div><div class="tag">DesignFlow v0.6.0 · Logical Editorial Storyboard (${compiled.beats.length} Beats · Plumb [${plumbLines.join('%, ')}%] · Motion: idle=${escapeHtml(compiled.motionContract.idleLoopPolicy)})</div><h1>${escapeHtml(intent)}</h1></div>
      <div class="status">${compiled.valid ? 'VALID STORYBOARD' : `BLOCKED (${compiled.violations.length} VIOLATION)`}</div>
    </div>
    <div class="stage">${plumbTracks}${beatRowsHtml}</div>
    <div>${violHtml}</div>
  </body></html>`;
  const boardHeight = Math.max(540, Math.min(1200, 210 + compiled.beats.length * 105));
  runChromeScreenshotFromHtml(boardHtml, boardPath, { width: 1440, height: boardHeight, virtualTimeMs: 1400 });

  const jsonPath = path.join(outDir, 'story-blueprint.json');
  const result = { ...compiled, jsonPath, boardPath };
  fs.writeFileSync(jsonPath, JSON.stringify(result, null, 2), 'utf8');
  console.log(`[STORY-BLUEPRINT] valid=${compiled.valid} | beats=${compiled.beats.length} | plumb=[${plumbLines.join(',')}] | violations=${compiled.violations.length} -> ${boardPath}`);
  console.log(JSON.stringify(result, null, 2));

  if (strict && !compiled.valid) {
    process.exit(1);
  }
}

// ---------------------------------------------------------------------------
// 5e. --audit-ux: v0.4.0 Headless Chrome CDP Cognitive Load & Flow Audit
// ---------------------------------------------------------------------------

async function cmdAuditUx() {
  const targetArg = getFlag('--target');
  if (!targetArg) throw new Error('Usage: --audit-ux --target <htmlOrDirOrUrl> [--baseline <htmlOrDirOrUrl>] [--profile task-tool|narrative-funnel] [--out <dir>] [--strict]');
  const baselineArg = getFlag('--baseline', null);
  const profile = getFlag('--profile', 'task-tool');
  const strict = hasFlag('--strict');
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'ux-audit')));
  ensureDir(outDir);

  const probeJsCode = `
    window.addEventListener('load', () => {
      setTimeout(() => {
        const vw = window.innerWidth || 1440;
        const vh = window.innerHeight || 900;
        const isVisible = (el) => {
          if (!el) return false;
          if (el.closest('[hidden], dialog:not([open]), details:not([open]) > :not(summary)')) return false;
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
          const r = el.getBoundingClientRect();
          return r.width > 1 && r.height > 1;
        };
        const parseRgbTriplet = (cssColor) => {
          const m = (cssColor || '').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
          if (!m) return null;
          const a = m[4] === undefined ? 1 : Number(m[4]);
          if (a < 0.05) return null;
          return [Number(m[1]), Number(m[2]), Number(m[3])];
        };
        const rgbSaturation = (cssColor) => {
          const m = (cssColor || '').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
          if (!m) return { sat: 0, alpha: 0, lum: 1 };
          const r = Number(m[1]) / 255, g = Number(m[2]) / 255, b = Number(m[3]) / 255;
          const alpha = m[4] === undefined ? 1 : Number(m[4]);
          const max = Math.max(r, g, b), min = Math.min(r, g, b);
          const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          const sat = max === 0 ? 0 : (max - min) / max;
          return { sat, alpha, lum };
        };

        // 1. Top Nav Count
        const topNavSet = new Set();
        document.querySelectorAll('header nav a, header nav button, header [role="tab"], .top .tabs .tab, .pill-nav a, .util-nav a').forEach((el) => {
          if (!isVisible(el)) return;
          const label = (el.textContent || '').trim();
          if (label) topNavSet.add(el);
        });
        const topNavCount = topNavSet.size;

        // 2. Mobile Bottom Tab Count
        const mobileTabSet = new Set();
        document.querySelectorAll('nav.mobile-tabbar a, nav.mobile-tabbar button, .mobile-tabbar a, .mobile-tabbar button, nav.bottom-nav a, nav.bottom-nav button, .bottom-nav a, .bottom-nav button').forEach((el) => {
          if (isVisible(el)) mobileTabSet.add(el);
        });
        const mobileBottomTabCount = mobileTabSet.size;

        // 3. Primary CTAs & Redundant Filter Apply Button above the fold
        const primaryCtas = [];
        let redundantFilterApplyBtn = false;
        const hasChips = Array.from(document.querySelectorAll('.chip, [data-filter], [role="group"] button, .seg-btn')).some(isVisible);
        document.querySelectorAll('button, a.button, a.btn, [role="button"]').forEach((el) => {
          if (!isVisible(el) || el.closest('header, nav, .top, .tabs, .mobile-tabbar')) return;
          const r = el.getBoundingClientRect();
          if (r.top < 0 || r.top > vh) return;
          const txt = (el.textContent || '').trim();
          if (/필터\\s*적용|apply\\s*filter/i.test(txt) && hasChips) {
            redundantFilterApplyBtn = true;
          }
          const cs = getComputedStyle(el);
          const bg = rgbSaturation(cs.backgroundColor);
          const fg = rgbSaturation(cs.color);
          const isFilledPrimary = bg.alpha > 0.75 && (bg.sat > 0.22 || (bg.lum < 0.16 && fg.lum > 0.8));
          if (isFilledPrimary) primaryCtas.push(txt.slice(0, 28) || el.tagName);
        });

        // 4. Duplicate KPI Echo Detection above the fold (y < 860)
        const kpiValueCounts = new Map();
        const kpiFontSizes = [];
        const statCardSizes = [];
        document.querySelectorAll('.stat-value, .num, #totals strong, .donut-center strong, [data-kpi], .hero-kpi').forEach((el) => {
          if (!isVisible(el)) return;
          const r = el.getBoundingClientRect();
          if (r.top < 0 || r.top > 860) return;
          const cs = getComputedStyle(el);
          const fsPx = parseFloat(cs.fontSize) || 14;
          kpiFontSizes.push(fsPx);
          if (el.matches('.stat .stat-value, .stat-value, .card .num, .trend-tile strong, .kpi-value')) {
            statCardSizes.push(fsPx);
          }
          const txt = (el.textContent || '').trim();
          const digits = txt.replace(/[^0-9.]/g, '');
          if (digits.length >= 3 && !/^20\\d{2}$/.test(digits)) {
            kpiValueCounts.set(digits, (kpiValueCounts.get(digits) || 0) + 1);
          }
        });
        const duplicateKpiValues = Array.from(kpiValueCounts.entries()).filter(([, cnt]) => cnt >= 2).map(([v]) => v);
        const duplicateKpiEchoCount = duplicateKpiValues.length;
        const maxStatSize = statCardSizes.length ? Math.max(...statCardSizes) : 0;
        const flatStatCards = statCardSizes.length >= 4 && statCardSizes.every((s) => Math.abs(s - maxStatSize) < 2) && maxStatSize < 34;

        // 5. Above-the-fold Interactive Count & Raw Inputs
        let aboveFoldInteractiveCount = 0;
        let visibleRawInputCount = 0;
        document.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="tab"]').forEach((el) => {
          if (!isVisible(el)) return;
          const r = el.getBoundingClientRect();
          const cy = (r.top + r.bottom) * 0.5;
          if (cy >= 0 && cy <= vh) {
            aboveFoldInteractiveCount++;
            if (el.matches('input:not([type="hidden"]):not([type="search"]):not([type="checkbox"]):not([type="radio"]), select, textarea') && !el.closest('dialog')) {
              visibleRawInputCount++;
            }
          }
        });

        // 6. L3 Overview Table Row Dump
        const l3TableRowDumpCount = Array.from(document.querySelectorAll('tbody tr')).filter((tr) => isVisible(tr)).length;
        const overviewBlockCount = Array.from(document.querySelectorAll('section, .panel, .card, .stats')).filter((el) => isVisible(el) && el.getBoundingClientRect().top < vh).length;

        // 7. Visual Hierarchy Ratio & Progressive Disclosure Hooks
        const bodyFontSize = parseFloat(getComputedStyle(document.body).fontSize) || 15;
        let maxL1FontSize = 0;
        document.querySelectorAll('h1, .hero-kpi, .stat-hero .stat-value, [data-kpi="primary"]').forEach((el) => {
          if (!isVisible(el)) return;
          const f = parseFloat(getComputedStyle(el).fontSize) || 0;
          if (f > maxL1FontSize) maxL1FontSize = f;
        });
        if (!maxL1FontSize) maxL1FontSize = maxStatSize || bodyFontSize;
        const hierarchyRatio = Number((maxL1FontSize / Math.max(10, bodyFontSize)).toFixed(2));
        const disclosureHookCount = document.querySelectorAll('dialog, details, [data-drawer], [aria-expanded], [role="dialog"], [data-drilldown]').length;
        const overflowX = Math.max(0, Math.round(document.documentElement.scrollWidth - document.documentElement.clientWidth));

        // 8. Design-System Fingerprint (Brownfield 100% Design Lock)
        const rootStyle = getComputedStyle(document.documentElement);
        const bodyStyle = getComputedStyle(document.body);
        const bodyBg = parseRgbTriplet(bodyStyle.backgroundColor) || parseRgbTriplet(rootStyle.backgroundColor) || [255, 255, 255];
        const bodyColor = parseRgbTriplet(bodyStyle.color) || [0, 0, 0];
        const primaryFont = ((bodyStyle.fontFamily || '').split(',')[0] || '').replace(/['"]/g, '').trim().toLowerCase();
        const varNames = new Set();
        const collectVarsFromRules = (rules, inDarkMedia) => {
          if (!rules) return;
          for (const rule of Array.from(rules)) {
            if (rule.type === 1) {
              if (inDarkMedia) continue;
              const sel = (rule.selectorText || '').trim();
              if (/(^|,)\\s*(:root|html)\\b/i.test(sel)) {
                for (const prop of Array.from(rule.style)) {
                  if (prop && prop.startsWith('--')) varNames.add(prop);
                }
              }
            } else if (rule.type === 4) {
              const cond = (rule.conditionText || (rule.media && rule.media.mediaText) || '').toLowerCase();
              const dark = inDarkMedia || (cond.includes('prefers-color-scheme') && cond.includes('dark'));
              try { collectVarsFromRules(rule.cssRules, dark); } catch {}
            } else if (rule.cssRules) {
              try { collectVarsFromRules(rule.cssRules, inDarkMedia); } catch {}
            }
          }
        };
        for (const sheet of Array.from(document.styleSheets || [])) {
          try { collectVarsFromRules(sheet.cssRules, false); } catch {}
        }
        const rootCssVars = {};
        Array.from(varNames).sort().slice(0, 200).forEach((name) => {
          rootCssVars[name] = (rootStyle.getPropertyValue(name) || '').trim();
        });
        const inlineStyleCount = Array.from(document.body.querySelectorAll('[style]')).filter(
          (el) => el.id !== 'designflow-ux-probe' && el.id !== 'designflow-ux-json'
        ).length;
        const cspMeta = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
        const cspText = ((cspMeta && cspMeta.getAttribute('content')) || '').toLowerCase();
        const strictStyleCsp = /style-src[^;]*'self'/.test(cspText) && !/style-src[^;]*'unsafe-inline'/.test(cspText);

        const pre = document.createElement('pre');
        pre.id = 'designflow-ux-json';
        pre.textContent = JSON.stringify({
          viewport: vw + 'x' + vh,
          topNavCount,
          mobileBottomTabCount,
          primaryCtaCount: primaryCtas.length,
          primaryCtas,
          redundantFilterApplyBtn,
          duplicateKpiEchoCount,
          duplicateKpiValues,
          flatStatCards,
          aboveFoldInteractiveCount,
          visibleRawInputCount,
          l3TableRowDumpCount,
          overviewBlockCount,
          hierarchyRatio,
          disclosureHookCount,
          overflowX,
          designFingerprint: {
            bodyBg,
            bodyColor,
            primaryFont,
            rootCssVars,
            inlineStyleCount,
            strictStyleCsp,
          },
        });
        document.body.appendChild(pre);
      }, 950);
    });
  `;

  const desktopPng = path.join(outDir, 'desktop-ux.png');
  const mobilePng = path.join(outDir, 'mobile-ux.png');
  const probeScriptTag = '<script id="designflow-ux-probe" src="/__designflow_ux_probe.js"></script>';

  const probeUxTarget = async (subject, { captureScreenshots = false } = {}) => {
    return await withStaticServer(subject, async (entryUrl, info) => {
      if (captureScreenshots) {
        await runChromeScreenshotFromUrlAsync(entryUrl, desktopPng, { width: 1440, height: 900, virtualTimeMs: 2800 });
        await runChromeScreenshotFromUrlAsync(entryUrl, mobilePng, { width: 390, height: 844, virtualTimeMs: 2600 });
      }

      const probeUrl = info.isRemote
        ? entryUrl
        : `${entryUrl}${entryUrl.includes('?') ? '&' : '?'}__designflow_ux_probe=1`;

      const desktopDom = await runChromeDumpDomFromUrlAsync(probeUrl, { windowSize: '1440,900', virtualTimeMs: 3200 });
      const dm = desktopDom.match(/<pre id="designflow-ux-json">([\s\S]*?)<\/pre>/);
      if (!dm || !dm[1]) throw new Error(`UX desktop DOM telemetry probe failed for ${subject}.`);
      const desktopStats = JSON.parse(decodeHtmlEntities(dm[1]));

      let mobileStats = { mobileBottomTabCount: 0, overflowX: 0 };
      if (captureScreenshots) {
        const mobileDom = await runChromeDumpDomFromUrlAsync(probeUrl, { windowSize: '390,844', virtualTimeMs: 3000 });
        const mm = mobileDom.match(/<pre id="designflow-ux-json">([\s\S]*?)<\/pre>/);
        if (mm && mm[1]) mobileStats = JSON.parse(decodeHtmlEntities(mm[1]));
      }

      return { desktop: desktopStats, mobile: mobileStats };
    }, {
      injectMap: {
        '/__designflow_ux_probe.js': () => probeJsCode,
      },
      htmlTransformer: (rawUrl, htmlContent) => {
        if (!rawUrl.includes('__designflow_ux_probe=1')) return htmlContent;
        return htmlContent.includes('</body>')
          ? htmlContent.replace('</body>', `${probeScriptTag}</body>`)
          : `${htmlContent}${probeScriptTag}`;
      },
    });
  };

  const { desktop, mobile } = await probeUxTarget(targetArg, { captureScreenshots: true });
  const baselineProbe = baselineArg ? await probeUxTarget(baselineArg, { captureScreenshots: false }) : null;

  const isFunnel = profile === 'narrative-funnel';
  const maxInteractiveBudget = isFunnel ? 12 : 22;
  const violations = [];
  const criticalViolations = [];
  let deductions = 0;

  const addViolation = (code, penalty, detail, isCritical = false) => {
    deductions += penalty;
    const item = { code, penalty, detail, severity: isCritical ? 'critical' : 'warning' };
    violations.push(item);
    if (isCritical) criticalViolations.push(item);
  };

  if (desktop.topNavCount >= 9) {
    addViolation('TOP_NAV_OVERLOAD', 20, `topNavCount=${desktop.topNavCount} (>=9 exceeds <=6 budget)`, true);
  } else if (desktop.topNavCount > 6) {
    addViolation('TOP_NAV_CROWDED', 12, `topNavCount=${desktop.topNavCount} (exceeds <=6 budget)`, false);
  }

  if (mobile.mobileBottomTabCount > 5) {
    addViolation('MOBILE_TAB_OVERLOAD', 15, `mobileBottomTabCount=${mobile.mobileBottomTabCount} (exceeds <=5 mobile budget)`, true);
  }

  if (desktop.redundantFilterApplyBtn) {
    addViolation('MANUAL_FILTER_APPLY_FRICTION', 10, 'Manual "필터 적용" button detected alongside filter chips', false);
  }

  if (desktop.primaryCtaCount >= 3) {
    addViolation('CTA_COLLISION', 15, `primaryCtaCount=${desktop.primaryCtaCount} competing filled CTAs above the fold`, true);
  } else if (profile === 'task-tool' && desktop.primaryCtaCount === 0) {
    addViolation('MISSING_PRIMARY_CTA', 8, 'Zero clear primary CTA above the fold (primaryCtaCount=0)', false);
  }

  if (desktop.duplicateKpiEchoCount > 0) {
    addViolation('KPI_ECHO_DILUTION', Math.min(20, desktop.duplicateKpiEchoCount * 8), `Duplicated KPI figures in first viewport: ${desktop.duplicateKpiValues.join(', ')}`, false);
  }

  if (desktop.aboveFoldInteractiveCount > maxInteractiveBudget) {
    addViolation('ABOVE_FOLD_INTERACTIVE_OVERLOAD', 12, `aboveFoldInteractiveCount=${desktop.aboveFoldInteractiveCount} (> ${maxInteractiveBudget})`, false);
  }

  if (desktop.visibleRawInputCount > 4) {
    addViolation('FORM_FIELD_DUMP', 15, `visibleRawInputCount=${desktop.visibleRawInputCount} (>4 exposed outside modal)`, true);
  }

  if (desktop.l3TableRowDumpCount > 8 && desktop.overviewBlockCount >= 3) {
    addViolation('L3_OVERVIEW_TABLE_DUMP', 12, `l3TableRowDumpCount=${desktop.l3TableRowDumpCount} raw rows exposed alongside ${desktop.overviewBlockCount} summary blocks`, false);
  }

  if (desktop.hierarchyRatio < 1.6) {
    addViolation('WEAK_TYPOGRAPHIC_HIERARCHY', 10, `hierarchyRatio=${desktop.hierarchyRatio} (< 1.6x)`, false);
  }

  if (desktop.flatStatCards) {
    addViolation('FLAT_KPI_HIERARCHY', 8, '4+ equal-sized stat cards share flat hierarchy with no L1 focal anchor', false);
  }

  if (profile === 'task-tool' && desktop.disclosureHookCount === 0) {
    addViolation('NO_PROGRESSIVE_DISCLOSURE', 10, 'Zero progressive disclosure hooks (<dialog>, <details>, drawer, drilldown) found', false);
  }

  if (desktop.overflowX > 0 || (mobile.overflowX || 0) > 0) {
    addViolation('HORIZONTAL_OVERFLOW', 10, `desktopOverflowX=${desktop.overflowX}px, mobileOverflowX=${mobile.overflowX || 0}px`, false);
  }

  let designPreservation = { enabled: false };
  if (baselineProbe && baselineProbe.desktop && baselineProbe.desktop.designFingerprint && desktop.designFingerprint) {
    const baseFp = baselineProbe.desktop.designFingerprint;
    const curFp = desktop.designFingerprint;
    const bgDeltaRgb = Number(
      Math.hypot(
        baseFp.bodyBg[0] - curFp.bodyBg[0],
        baseFp.bodyBg[1] - curFp.bodyBg[1],
        baseFp.bodyBg[2] - curFp.bodyBg[2]
      ).toFixed(1)
    );
    const textDeltaRgb = Number(
      Math.hypot(
        baseFp.bodyColor[0] - curFp.bodyColor[0],
        baseFp.bodyColor[1] - curFp.bodyColor[1],
        baseFp.bodyColor[2] - curFp.bodyColor[2]
      ).toFixed(1)
    );
    const fontMatched = !baseFp.primaryFont || baseFp.primaryFont === curFp.primaryFont;
    const baseVars = baseFp.rootCssVars || {};
    const curVars = curFp.rootCssVars || {};
    const baseKeys = Object.keys(baseVars);
    const missingTokens = baseKeys.filter((k) => !(k in curVars));
    const mutatedTokens = baseKeys.filter((k) => (k in curVars) && curVars[k] !== baseVars[k]);
    const changedTokens = [...missingTokens, ...mutatedTokens];
    const CORE_TOKEN_RE = /^--(bg|background|surface|paper|canvas|ink|text|fg|color|accent|primary|brand|border|line|font|radius)(-|$)/i;
    const mutatedCoreTokens = changedTokens.filter((k) => CORE_TOKEN_RE.test(k));
    const tokenDriftRatio = baseKeys.length ? Number((changedTokens.length / baseKeys.length).toFixed(3)) : 0;

    let designDriftCount = 0;
    if (bgDeltaRgb > 18) {
      designDriftCount++;
      addViolation('DESIGN_DRIFT_BG_COLOR', 25, `Background color drifted by ΔRGB=${bgDeltaRgb} (${baseFp.bodyBg.join(',')} -> ${curFp.bodyBg.join(',')})`, true);
    }
    if (!fontMatched) {
      designDriftCount++;
      addViolation('DESIGN_DRIFT_FONT_FAMILY', 20, `Primary font changed: "${baseFp.primaryFont}" -> "${curFp.primaryFont}"`, true);
    }
    if (textDeltaRgb > 25) {
      designDriftCount++;
      addViolation('DESIGN_DRIFT_TEXT_COLOR', 20, `Body text color drifted by ΔRGB=${textDeltaRgb}`, true);
    }
    if (mutatedCoreTokens.length > 0 || (baseKeys.length >= 3 && tokenDriftRatio > 0.15)) {
      designDriftCount++;
      addViolation('DESIGN_DRIFT_CSS_TOKENS', 25, `:root CSS tokens altered (${changedTokens.slice(0, 6).join(', ')})`, true);
    }
    if ((baseFp.inlineStyleCount === 0 || curFp.strictStyleCsp) && curFp.inlineStyleCount > baseFp.inlineStyleCount) {
      designDriftCount++;
      addViolation('DESIGN_DRIFT_INLINE_STYLE_CSP', 20, `New inline style="" attributes introduced (${baseFp.inlineStyleCount} -> ${curFp.inlineStyleCount})`, true);
    }

    designPreservation = {
      enabled: true,
      baseline: baselineArg,
      designLockPass: designDriftCount === 0,
      bgDeltaRgb,
      textDeltaRgb,
      fontMatched,
      basePrimaryFont: baseFp.primaryFont,
      targetPrimaryFont: curFp.primaryFont,
      preservedRootVarCount: baseKeys.length - changedTokens.length,
      totalBaselineRootVarCount: baseKeys.length,
      changedTokens,
      mutatedCoreTokens,
      baselineInlineStyleCount: baseFp.inlineStyleCount,
      targetInlineStyleCount: curFp.inlineStyleCount,
    };
  }

  const rUxClarity = Math.max(0, Math.min(100, 100 - deductions));
  const uxPass = rUxClarity >= 85 && criticalViolations.length === 0;

  const badgeHtml = violations.length
    ? violations.map((v) => `<div class="v ${v.severity}"><b>${escapeHtml(v.code)} (-${v.penalty})</b><span>${escapeHtml(v.detail)}</span></div>`).join('')
    : '<div class="v ok"><b>ALL COGNITIVE & FLOW BUDGETS PASSED</b><span>Zero duplicate KPI echoes, zero nav overload, L1→L2→L3 disclosure intact</span></div>';

  const lockBanner = designPreservation.enabled
    ? ` · DesignLock=${designPreservation.designLockPass ? 'PASS' : 'FAIL'} (ΔBG=${designPreservation.bgDeltaRgb}, Tokens=${designPreservation.preservedRootVarCount}/${designPreservation.totalBaselineRootVarCount})`
    : '';

  const sheetPath = path.join(outDir, 'ux-audit-sheet.png');
  const sheetHtml = `<!doctype html><html><head><meta charset="utf-8" /><style>
    * { box-sizing:border-box; }
    body { margin:0; padding:24px 28px; background:#0D1017; color:#F3F4F6; font-family:-apple-system, "Segoe UI", sans-serif; }
    .hdr { display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #262C38; padding-bottom:12px; margin-bottom:18px; }
    .score { font-family:Consolas, monospace; font-size:18px; font-weight:700; color:${uxPass ? '#34D399' : '#F87171'}; }
    .views { display:grid; grid-template-columns:1.6fr 0.65fr; gap:16px; margin-bottom:16px; }
    .shot { background:#141821; border:1px solid #262C38; border-radius:8px; padding:10px; }
    .shot img { width:100%; height:auto; display:block; border-radius:4px; background:#fff; }
    .cap { margin-top:6px; font-size:12px; color:#9CA3AF; font-family:Consolas, monospace; }
    .metrics { display:grid; grid-template-columns:repeat(6, 1fr); gap:10px; margin-bottom:14px; }
    .m { background:#141821; border:1px solid #262C38; border-radius:7px; padding:10px 12px; }
    .ml { font-size:11px; color:#9CA3AF; }
    .mv { font-size:17px; font-weight:700; margin-top:3px; font-family:Consolas, monospace; }
    .vlist { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:8px; }
    .v { padding:9px 12px; border-radius:7px; border:1px solid #374151; background:#141821; font-size:12px; display:flex; flex-direction:column; gap:3px; }
    .v.critical { border-color:#EF4444; background:#231318; }
    .v.warning { border-color:#F59E0B; background:#211B11; }
    .v.ok { border-color:#10B981; background:#10221C; grid-column:1/-1; }
    .v b { font-family:Consolas, monospace; color:#F9FAFB; }
    .v span { color:#D1D5DB; }
  </style></head><body>
    <div class="hdr">
      <div><div class="tag" style="font-size:12px;color:#9CA3AF;">DESIGNFLOW v0.4.0 · CDP UX COGNITIVE LOAD AUDIT (${escapeHtml(profile)}${escapeHtml(lockBanner)})</div><div style="font-size:15px;font-weight:600;margin-top:3px;">${escapeHtml(path.basename(path.resolve(targetArg)))}</div></div>
      <div class="score">uxPass=${uxPass} · R_ux=${rUxClarity}/100</div>
    </div>
    <div class="metrics">
      <div class="m"><div class="ml">Top Nav / Mobile Tabs</div><div class="mv">${desktop.topNavCount} / ${mobile.mobileBottomTabCount}</div></div>
      <div class="m"><div class="ml">Primary CTAs</div><div class="mv">${desktop.primaryCtaCount}</div></div>
      <div class="m"><div class="ml">Duplicate KPI Echo</div><div class="mv">${desktop.duplicateKpiEchoCount}</div></div>
      <div class="m"><div class="ml">Fold Controls / Inputs</div><div class="mv">${desktop.aboveFoldInteractiveCount} / ${desktop.visibleRawInputCount}</div></div>
      <div class="m"><div class="ml">Overview Table Rows</div><div class="mv">${desktop.l3TableRowDumpCount}</div></div>
      <div class="m"><div class="ml">Hierarchy / Disclosure</div><div class="mv">${desktop.hierarchyRatio}x / ${desktop.disclosureHookCount}</div></div>
    </div>
    <div class="views">
      <div class="shot"><img src="${fileToDataUri(desktopPng)}" /><div class="cap">DESKTOP 1440×900</div></div>
      <div class="shot"><img src="${fileToDataUri(mobilePng)}" /><div class="cap">MOBILE 390×844</div></div>
    </div>
    <div class="vlist">${badgeHtml}</div>
  </body></html>`;
  runChromeScreenshotFromHtml(sheetHtml, sheetPath, { width: 1560, height: 1020, virtualTimeMs: 1800 });

  const targetLabel = path.basename(path.resolve(targetArg));
  const redesignBrief = buildRedesignBrief({ auditType: 'ux', targetLabel, profile, violations });

  const report = {
    schemaVersion: 'designflow-ux-audit-v1',
    target: targetArg,
    profile,
    uxPass,
    rUxClarity,
    designPreservation,
    desktop,
    mobile: {
      mobileBottomTabCount: mobile.mobileBottomTabCount,
      overflowX: mobile.overflowX || 0,
    },
    violations,
    criticalViolations,
    redesignBrief,
    paths: {
      desktopPng,
      mobilePng,
      sheetPath,
    },
  };
  const outJson = path.join(outDir, 'ux-audit.json');
  fs.writeFileSync(outJson, JSON.stringify(report, null, 2), 'utf8');
  console.log(`[AUDIT-UX] uxPass=${uxPass} | R_ux=${rUxClarity}/100 | TopNav=${desktop.topNavCount} | MobTabs=${mobile.mobileBottomTabCount} | DupKPI=${desktop.duplicateKpiEchoCount} | FoldCtrl=${desktop.aboveFoldInteractiveCount} -> ${sheetPath}`);
  console.log(JSON.stringify(report, null, 2));

  if (strict && !uxPass) {
    process.exit(1);
  }
}

async function cmdAuditCraft() {
  const targetArg = getFlag('--target');
  if (!targetArg) throw new Error('Usage: --audit-craft --target <htmlOrDirOrUrl> [--profile task-tool|narrative-funnel] [--out <dir>] [--strict]');
  const profile = getFlag('--profile', 'task-tool');
  const strict = hasFlag('--strict');
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'craft-audit')));
  return await runAuditCraft({
    targetArg,
    profile,
    strict,
    outDir,
    withStaticServer,
    withCdpPage,
    runChromeScreenshotFromHtml,
    fileToDataUri,
    escapeHtml,
    ensureDir,
  });
}

async function cmdAuditInteraction() {
  const targetArg = getFlag('--target');
  if (!targetArg) throw new Error('Usage: --audit-interaction --target <htmlOrDirOrUrl> [--profile task-tool|narrative-funnel] [--out <dir>] [--strict]');
  const profile = getFlag('--profile', 'task-tool');
  const strict = hasFlag('--strict');
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'interaction-audit')));
  return await runAuditInteraction({
    targetArg,
    profile,
    strict,
    outDir,
    withStaticServer,
    withCdpPage,
    runChromeScreenshotFromHtml,
    fileToDataUri,
    escapeHtml,
    ensureDir,
  });
}

async function cmdFlowBlueprint() {
  const intent = getFlag('--intent', 'Multi-step core user journey');
  const stepsRaw = getFlag('--steps', getFlag('--claims', ''));
  const profile = getFlag('--profile', 'task-tool');
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'flow-blueprint')));
  return await runFlowBlueprint({
    intent,
    stepsRaw,
    profile,
    outDir,
    runChromeScreenshotFromHtml,
    escapeHtml,
    ensureDir,
  });
}

async function cmdAuditFlow() {
  const targetArg = getFlag('--target');
  if (!targetArg) throw new Error('Usage: --audit-flow --target <htmlOrDirOrUrl> [--flow <flow.json>] [--profile task-tool|narrative-funnel] [--archetype portfolio-immersion|task-tool|technical-manual] [--out <dir>] [--strict]');
  const flowArg = getFlag('--flow', null);
  const profile = getFlag('--profile', 'task-tool');
  const archetype = getFlag('--archetype', null);
  const strict = hasFlag('--strict');
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'flow-audit')));
  return await runAuditFlow({
    targetArg,
    flowArg,
    profile,
    archetype,
    strict,
    outDir,
    withStaticServer,
    withCdpPage,
    runChromeScreenshotFromHtml,
    fileToDataUri,
    escapeHtml,
    ensureDir,
  });
}

async function cmdExtractTrajectory() {
  const urlArg = getFlag('--url', getFlag('--live-url', null));
  const importJsonArg = getFlag('--import-json', null);
  const shotsDirArg = getFlag('--shots-dir', null);
  const samples = Math.max(8, Math.min(41, Number(getFlag('--samples', '21')) || 21));
  const sizeStr = getFlag('--size', '1440x900');
  const [vw, vh] = sizeStr.split('x').map((n) => Math.max(320, Number(n) || 900));
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'trajectory')));
  return await runExtractTrajectory({
    urlArg,
    importJsonArg,
    shotsDirArg,
    samples,
    width: vw,
    height: vh,
    outDir,
    withStaticServer,
    withCdpPage,
    runChromeScreenshotFromHtml,
    fileToDataUri,
    escapeHtml,
    ensureDir,
  });
}

async function cmdAuditTrajectory() {
  const targetArg = getFlag('--target');
  const referenceArg = getFlag('--reference');
  const archetype = getFlag('--archetype', 'auto');
  const samples = Math.max(8, Math.min(41, Number(getFlag('--samples', '21')) || 21));
  const sizeStr = getFlag('--size', '1440x900');
  const [vw, vh] = sizeStr.split('x').map((n) => Math.max(320, Number(n) || 900));
  const strict = hasFlag('--strict');
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'trajectory-diff')));
  return await runAuditTrajectory({
    targetArg,
    referenceArg,
    archetype,
    samples,
    width: vw,
    height: vh,
    strict,
    outDir,
    withStaticServer,
    withCdpPage,
    runChromeScreenshotFromHtml,
    fileToDataUri,
    escapeHtml,
    ensureDir,
  });
}

async function cmdSystemBlueprint() {
  const blueprintPath = getFlag('--blueprint', null);
  const liveBlueprintPath = getFlag('--live-blueprint', null);
  const topic = getFlag('--topic', null);
  const fontDisplay = getFlag('--font-display', null);
  const fontBody = getFlag('--font-body', null);
  const fontUi = getFlag('--font-ui', null);
  const captionAlign = getFlag('--caption-align', null);
  const sectionPadY = getFlag('--section-pad-y', null);
  const brandAccent = getFlag('--accent', '#2454dc');
  const polarity = getFlag('--polarity', 'dual');
  const profile = getFlag('--profile', 'task-tool');
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'system-blueprint')));
  return await runSystemBlueprint({
    blueprintPath,
    liveBlueprintPath,
    topic,
    fontDisplay,
    fontBody,
    fontUi,
    captionAlign,
    sectionPadY,
    brandAccent,
    polarity,
    profile,
    outDir,
    runChromeScreenshotFromHtml,
    escapeHtml,
    ensureDir,
  });
}

async function cmdAuditSystem() {
  const targetArg = getFlag('--target');
  if (!targetArg) throw new Error('Usage: --audit-system --target <htmlOrDirOrUrl> [--profile task-tool|narrative-funnel] [--check-dark] [--out <dir>] [--strict]');
  const profile = getFlag('--profile', 'task-tool');
  const checkDark = hasFlag('--check-dark');
  const strict = hasFlag('--strict');
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.ceiling', 'system-audit')));
  return await runAuditSystem({
    targetArg,
    profile,
    checkDark,
    strict,
    outDir,
    withStaticServer,
    withCdpPage,
    runChromeScreenshotFromHtml,
    fileToDataUri,
    escapeHtml,
    ensureDir,
  });
}

function cmdInstallSkill() {
  const dryRun = hasFlag('--dry-run');
  const targetsFlag = getFlag('--targets', null);
  const skillRoot = path.resolve(import.meta.dirname, '..');
  const skillMd = path.join(skillRoot, 'SKILL.md');
  const cliScript = path.join(skillRoot, 'scripts', 'ceiling-taste.mjs');
  if (!fs.existsSync(skillMd)) throw new Error(`SKILL.md not found at ${skillMd}`);
  if (!fs.existsSync(cliScript)) throw new Error(`ceiling-taste.mjs not found at ${cliScript}`);

  const rawTargets = targetsFlag
    ? targetsFlag.split(',').map((t) => path.resolve(t.trim())).filter(Boolean)
    : [
        path.resolve(process.cwd(), '.agents', 'skills', 'ceiling-taste'),
        path.join(os.homedir(), '.gemini', 'config', 'skills', 'ceiling-taste'),
      ];
  const targetDirs = [...new Set(rawTargets)];

  const ops = [];
  for (const dst of targetDirs) {
    if (!dryRun) {
      ensureDir(path.join(dst, 'scripts'));
      fs.copyFileSync(skillMd, path.join(dst, 'SKILL.md'));
      copyDirSafeSync(path.join(skillRoot, 'scripts'), path.join(dst, 'scripts'));
    }
    ops.push({ target: dst, files: ['SKILL.md', 'scripts/ceiling-taste.mjs'], action: dryRun ? 'would-copy' : 'copied' });
  }

  const out = { schemaVersion: 'ceiling-install-skill-v1', dryRun, mode: 'copy', targets: ops };
  console.log(JSON.stringify(out, null, 2));
}

// ---------------------------------------------------------------------------
// Entrypoint
// ---------------------------------------------------------------------------

(async () => {
  try {
    if (hasFlag('--harvest')) await cmdHarvest();
    else if (hasFlag('--pick-refs')) await cmdPickRefs();
    else if (hasFlag('--harvest-scroll')) await cmdHarvestScroll();
    else if (hasFlag('--audit-scroll')) await cmdAuditScroll();
    else if (hasFlag('--extract-trajectory')) await cmdExtractTrajectory();
    else if (hasFlag('--audit-trajectory')) await cmdAuditTrajectory();
    else if (hasFlag('--keyframe-board')) await cmdKeyframeBoard();
    else if (hasFlag('--optical-diff')) await cmdOpticalDiff();
    else if (hasFlag('--decompile-live')) await cmdDecompileLive();
    else if (hasFlag('--decompile-motion')) await cmdDecompileMotion();
    else if (hasFlag('--decompile')) await cmdDecompile();
    else if (hasFlag('--floor-gate')) await cmdFloorGate();
    else if (hasFlag('--audit-ux')) await cmdAuditUx();
    else if (hasFlag('--audit-craft')) await cmdAuditCraft();
    else if (hasFlag('--audit-interaction')) await cmdAuditInteraction();
    else if (hasFlag('--audit-flow')) await cmdAuditFlow();
    else if (hasFlag('--audit-system')) await cmdAuditSystem();
    else if (hasFlag('--ux-blueprint')) await cmdUxBlueprint();
    else if (hasFlag('--flow-blueprint')) await cmdFlowBlueprint();
    else if (hasFlag('--system-blueprint')) await cmdSystemBlueprint();
    else if (hasFlag('--story-blueprint')) await cmdStoryBlueprint();
    else if (hasFlag('--install-skill')) cmdInstallSkill();
    else {
      console.log(`DesignFlow Ceiling-Taste Engine v0.15.0 Usage:
  node ceiling-taste.mjs --decompile-live (--url <urlOrHtmlOrDir> | --cdp-endpoint <http://127.0.0.1:PORT> [--url <targetFilter>]) [--size 1440x900] [--max-selectors 12] --out <dir>
  node ceiling-taste.mjs --extract-trajectory (--url <urlOrHtml> | --import-json <probe.json> [--shots-dir <dir>]) [--samples 21] [--size 1440x900] --out <dir>
  node ceiling-taste.mjs --audit-trajectory --target <htmlOrDirOrUrl> --reference <trajectory.json> [--archetype auto|portfolio-immersion|task-tool|technical-manual] [--strict] --out <dir>
  node ceiling-taste.mjs --ux-blueprint --features <csvOrJson> [--profile task-tool|narrative-funnel] [--mode greenfield|brownfield] [--intent <text>] --out <dir>
  node ceiling-taste.mjs --flow-blueprint --steps <csvOrJson> [--profile task-tool|narrative-funnel] [--intent <text>] --out <dir>
  node ceiling-taste.mjs --system-blueprint [--blueprint <blueprint.json>] [--live-blueprint <live-reference-blueprint.json>] [--topic <text>] [--font-display <name>] [--font-body <name>] [--font-ui <name>] [--caption-align left|center] [--section-pad-y <px>] [--accent <#hex>] [--polarity dual|light|dark] [--profile task-tool|narrative-funnel] --out <dir>
  node ceiling-taste.mjs --story-blueprint (--claims <csvOrJson> | --beats <jsonFile>) [--intent <text>] [--plumb-lines <csvPct>] [--idle-loop forbid|ticker-only|ambient] [--motion-choreography <csv>] [--blueprint <blueprint.json>] [--motion-blueprint <motion-blueprint.json>] [--allow-multi-pin] [--strict] --out <dir>
  node ceiling-taste.mjs --audit-ux --target <htmlOrDirOrUrl> [--baseline <htmlOrDirOrUrl>] [--profile task-tool|narrative-funnel] [--strict] --out <dir>
  node ceiling-taste.mjs --audit-craft --target <htmlOrDirOrUrl> [--profile task-tool|narrative-funnel] [--strict] --out <dir>
  node ceiling-taste.mjs --audit-interaction --target <htmlOrDirOrUrl> [--profile task-tool|narrative-funnel] [--strict] --out <dir>
  node ceiling-taste.mjs --audit-flow --target <htmlOrDirOrUrl> [--flow <flow.json>] [--profile task-tool|narrative-funnel] [--archetype portfolio-immersion|task-tool|technical-manual] [--strict] --out <dir>
  node ceiling-taste.mjs --audit-system --target <htmlOrDirOrUrl> [--profile task-tool|narrative-funnel] [--check-dark] [--strict] --out <dir>
  node ceiling-taste.mjs --harvest [--domain <csv>] [--query <q>] [--source diverse|dark|httpster|deadsimple|minimal|godly|curated|saas|mixed] [--urls <csv>] [--local <dir>] [--count 16] [--serve] [--port 4174] --out <dir>
  node ceiling-taste.mjs --pick-refs --harvest-dir <dir> [--port 4174] [--wait]
  node ceiling-taste.mjs --harvest-scroll --html <localHtmlFile> [--slices 3] [--size 1440x810] --out <dir>
  node ceiling-taste.mjs --audit-scroll --html <htmlOrDir> [--steps 7] [--size 1440x810] [--story-blueprint <story-blueprint.json>] [--allow-scroll-snap] [--strict] --out <dir>
  node ceiling-taste.mjs --decompile --space-ref <pathOrIdx> [--color-ref <pathOrIdx>] [--harvest-file <harvest.json>] [--live-url <urlOrHtml>] [--with-motion] --out <dir>
  node ceiling-taste.mjs --decompile-motion --url <urlOrHtml> [--size 1440x810] --out <dir>
  node ceiling-taste.mjs --keyframe-board --keyframes <dirOrCsv> [--blueprint <blueprint.json>] [--story-blueprint <story-blueprint.json>] --out <dir>
  node ceiling-taste.mjs --optical-diff --target <keyframeImg> (--html <htmlOrDir> | --render <png>) [--section <selector> | --scroll-y <px>] --out <dir> [--size 1440x900]
  node ceiling-taste.mjs --floor-gate --target-dir <htmlDir> --out <dir> [--genre auto|general|technical-manual] [--story-blueprint <story-blueprint.json>] [--scroll-audit <scroll-audit.json>] [--motion] [--strict]
  node ceiling-taste.mjs --install-skill [--targets <csvDirs>] [--copy] [--dry-run]`);
      process.exit(1);
    }
  } catch (err) {
    console.error(`[FAIL] ${err.message}`);
    process.exit(1);
  }
})();
