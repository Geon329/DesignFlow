import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SNAPSHOT_STYLE_PROPS = [
  'display',
  'visibility',
  'opacity',
  'position',
  'background-color',
  'color',
  'z-index',
  'overflow',
  'overflow-x',
  'border-top-width',
  'border-radius',
  'transform',
  'font-size',
  'cursor',
];

/**
 * Locate the external rea-agents CLI entrypoint without breaking DesignFlow's
 * zero-dependency core package.
 */
export function resolveReaCliPath() {
  const candidates = [
    process.env.REA_CLI_JS,
    process.env.REA_BIN,
    path.join(os.homedir(), '.gemini', 'tools', 'rea-agents', 'node_modules', 'rea-agents', 'scripts', 'rea.mjs'),
  ].filter(Boolean);

  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return { type: 'js', path: path.resolve(c) };
    } catch {}
  }
  return { type: 'bin', path: os.platform() === 'win32' ? 'rea.cmd' : 'rea' };
}

/**
 * Run a rea-agents CLI subcommand and parse its JSON stdout payload safely.
 */
export async function runReaCommand(args, { timeoutMs = 20000 } = {}) {
  const rea = resolveReaCliPath();
  const cmd = rea.type === 'js' ? process.execPath : rea.path;
  const cmdArgs = rea.type === 'js' ? [rea.path, ...args, '--format', 'json'] : [...args, '--format', 'json'];
  try {
    const { stdout, stderr } = await execFileAsync(cmd, cmdArgs, {
      encoding: 'utf8',
      timeout: timeoutMs,
      maxBuffer: 25 * 1024 * 1024,
      windowsHide: true,
    });
    const trimmed = String(stdout || '').trim();
    let parsed = null;
    if (trimmed) {
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        const lastBrace = trimmed.lastIndexOf('\n{');
        if (lastBrace !== -1) {
          try { parsed = JSON.parse(trimmed.slice(lastBrace + 1)); } catch {}
        }
      }
    }
    return { ok: true, data: parsed, raw: trimmed, stderr: String(stderr || '') };
  } catch (err) {
    const out = String(err?.stdout || '').trim();
    const errText = String(err?.stderr || err?.message || '').trim();
    let parsed = null;
    if (out) {
      try { parsed = JSON.parse(out); } catch {}
    }
    return {
      ok: false,
      data: parsed,
      raw: out,
      error: errText || 'REA CLI error',
      exitCode: err?.code ?? 1,
    };
  }
}

function fetchJson(urlStr, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const req = http.get(urlStr, { timeout: timeoutMs }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch (e) {
          reject(e);
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error(`Timeout fetching ${urlStr}`));
    });
  });
}

/**
 * Connect to either a launched Chrome headless session (default) or an existing
 * loopback CDP endpoint (--cdp-endpoint) without modifying or closing user tabs.
 */
async function withSharedCdpEndpoint(
  { targetUrl = null, cdpEndpointArg = null, width = 1440, height = 900, findBrowser },
  fn
) {
  let proc = null;
  let tmpProfile = null;
  let ws = null;
  const attachedOnly = Boolean(cdpEndpointArg);

  try {
    let httpEndpoint = cdpEndpointArg ? cdpEndpointArg.replace(/\/+$/, '') : null;

    if (!attachedOnly) {
      const browser = findBrowser();
      tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'ceiling-rea-cdp-'));
      const wsUrl = await new Promise((resolve, reject) => {
        const launchTimer = setTimeout(() => reject(new Error('CDP Chrome launch timeout')), 15000);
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
      if (!portMatch) throw new Error(`Could not extract CDP port from ${wsUrl}`);
      httpEndpoint = `http://127.0.0.1:${Number(portMatch[1])}`;
    }

    const targets = await fetchJson(`${httpEndpoint}/json/list`);
    const pages = Array.isArray(targets) ? targets.filter((t) => t.type === 'page' && t.webSocketDebuggerUrl) : [];
    if (!pages.length) throw new Error(`No CDP page targets found at ${httpEndpoint}`);

    let pageTarget = pages[0];
    if (attachedOnly && targetUrl) {
      const match = pages.find((t) => String(t.url || '').includes(targetUrl));
      if (match) pageTarget = match;
    } else if (attachedOnly) {
      const httpPage = pages.find((t) => /^https?:\/\//i.test(String(t.url || '')));
      if (httpPage) pageTarget = httpPage;
    }

    ws = new globalThis.WebSocket(pageTarget.webSocketDebuggerUrl);
    let nextId = 1;
    const pending = new Map();
    const loadWaiters = [];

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

    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', (err) => reject(err instanceof Error ? err : new Error('CDP WebSocket error')), { once: true });
    });

    await send('Page.enable');
    await send('DOM.enable');
    await send('DOMSnapshot.enable');
    await send('Runtime.enable');

    if (!attachedOnly) {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: false,
      });
      const loaded = new Promise((res) => {
        const t = setTimeout(res, 10000);
        loadWaiters.push(() => {
          clearTimeout(t);
          res();
        });
      });
      await send('Page.navigate', { url: targetUrl });
      await loaded;
      await sleep(320);
    }

    const updatedTargets = await fetchJson(`${httpEndpoint}/json/list`);
    const activeTarget = (Array.isArray(updatedTargets) ? updatedTargets.find((t) => t.id === pageTarget.id) : null) || pageTarget;
    const resolvedUrl = activeTarget.url || targetUrl || '';
    const allowedOrigin = /^https?:\/\//i.test(resolvedUrl) ? new URL(resolvedUrl).origin : null;

    const capturePng = async (outPng) => {
      fs.mkdirSync(path.dirname(outPng), { recursive: true });
      const shot = await send('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(outPng, Buffer.from(shot.data, 'base64'));
      return outPng;
    };

    const captureFullPagePng = async (outPng, docH = height, vw = width) => {
      fs.mkdirSync(path.dirname(outPng), { recursive: true });
      try {
        const baseH = Math.max(1, Number(height) || 900);
        const baseW = Math.max(1, Number(vw || width) || 1440);
        const cappedH = Math.max(baseH, Math.min(14000, Math.round(docH || baseH)));
        const shot = await send('Page.captureScreenshot', {
          format: 'png',
          captureBeyondViewport: true,
          fromSurface: true,
          clip: { x: 0, y: 0, width: baseW, height: cappedH, scale: 1 },
        });
        fs.writeFileSync(outPng, Buffer.from(shot.data, 'base64'));
        return outPng;
      } catch {
        return await capturePng(outPng);
      }
    };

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

    return await fn({
      httpEndpoint,
      targetId: activeTarget.id,
      pageUrl: resolvedUrl,
      allowedOrigin,
      attachedOnly,
      send,
      evalJs,
      capturePng,
      captureFullPagePng,
    });
  } finally {
    try { ws?.close(); } catch {}
    if (!attachedOnly && proc) {
      if (os.platform() !== 'win32' && proc.pid) {
        try { process.kill(-proc.pid, 'SIGKILL'); } catch {}
      }
      try { proc.kill('SIGKILL'); } catch {}
    }
    if (tmpProfile) {
      try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch {}
    }
  }
}

function parseRgbCss(str) {
  if (!str || str === 'transparent') return null;
  const m = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i.exec(str);
  if (!m) return null;
  return {
    r: Number(m[1]),
    g: Number(m[2]),
    b: Number(m[3]),
    a: m[4] !== undefined ? Number(m[4]) : 1,
  };
}

function colorDist(a, b) {
  if (!a || !b) return Infinity;
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

function isOpaqueColor(c) {
  return Boolean(c && c.a >= 0.65);
}

function isChromaticBlock(c) {
  if (!c || c.a < 0.45) return false;
  const max = Math.max(c.r, c.g, c.b);
  const min = Math.min(c.r, c.g, c.b);
  const sat = max - min;
  const lum = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
  if (lum > 236 && sat < 22) return false;
  if (lum < 22 && sat < 18) return false;
  return sat >= 22 || (lum >= 22 && lum <= 145);
}

function rgbToHex(c) {
  if (!c) return null;
  return (
    '#' +
    [c.r, c.g, c.b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function rectsOverlap(a, b, minPx = 12) {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return ox > minPx && oy > minPx;
}

function parseSnapshotDocument(snapshotResult) {
  const doc = snapshotResult?.documents?.[0];
  const strings = snapshotResult?.strings || [];
  if (!doc) return { nodes: [], layoutByNodeIdx: new Map(), canvasBg: { r: 255, g: 255, b: 255, a: 1 }, byBackendId: new Map() };

  const s = (idx) => (idx >= 0 && idx < strings.length ? strings[idx] : '');
  const nodesRaw = doc.nodes || {};
  const layoutRaw = doc.layout || {};
  const nCount = (nodesRaw.nodeType || []).length;

  const nodes = new Array(nCount);
  for (let i = 0; i < nCount; i++) {
    const rawAttrs = nodesRaw.attributes?.[i] || [];
    const attrs = {};
    for (let k = 0; k + 1 < rawAttrs.length; k += 2) {
      attrs[s(rawAttrs[k]).toLowerCase()] = s(rawAttrs[k + 1]);
    }
    const tag = String(s(nodesRaw.nodeName?.[i]) || '').toLowerCase();
    nodes[i] = {
      nodeIdx: i,
      parentIdx: nodesRaw.parentIndex?.[i] ?? -1,
      nodeType: nodesRaw.nodeType?.[i] ?? 0,
      tag,
      backendNodeId: nodesRaw.backendNodeId?.[i] ?? null,
      attrs,
      layout: null,
    };
  }

  const layoutByNodeIdx = new Map();
  const byBackendId = new Map();
  const lNodeIdx = layoutRaw.nodeIndex || [];
  for (let li = 0; li < lNodeIdx.length; li++) {
    const ni = lNodeIdx[li];
    const b = layoutRaw.bounds?.[li] || [0, 0, 0, 0];
    const styleIdxs = layoutRaw.styles?.[li] || [];
    const style = {};
    for (let pi = 0; pi < SNAPSHOT_STYLE_PROPS.length; pi++) {
      style[SNAPSHOT_STYLE_PROPS[pi]] = styleIdxs[pi] >= 0 ? s(styleIdxs[pi]) : '';
    }
    const layoutObj = {
      x: Number(b[0]) || 0,
      y: Number(b[1]) || 0,
      w: Number(b[2]) || 0,
      h: Number(b[3]) || 0,
      paintOrder: layoutRaw.paintOrders?.[li] ?? li,
      style,
    };
    nodes[ni].layout = layoutObj;
    layoutByNodeIdx.set(ni, layoutObj);
    if (nodes[ni].backendNodeId != null) {
      byBackendId.set(nodes[ni].backendNodeId, nodes[ni]);
    }
  }

  let canvasBg = { r: 255, g: 255, b: 255, a: 1 };
  for (const preferredTag of ['body', 'html']) {
    const found = nodes.find((n) => n.tag === preferredTag && n.layout);
    const parsed = found ? parseRgbCss(found.layout.style['background-color']) : null;
    if (isOpaqueColor(parsed)) {
      canvasBg = parsed;
      break;
    }
  }

  return { nodes, layoutByNodeIdx, canvasBg, byBackendId };
}

function buildSelectorHint(node) {
  if (!node) return 'unknown';
  const id = node.attrs?.id ? `#${node.attrs.id}` : '';
  const clsRaw = String(node.attrs?.class || '').trim().split(/\s+/).filter(Boolean).slice(0, 2);
  const cls = clsRaw.length ? `.${clsRaw.join('.')}` : '';
  return `${node.tag}${id}${cls}` || node.tag;
}

function hasAncestorMatching(nodes, node, predicate) {
  let cur = node.parentIdx;
  let guard = 0;
  while (cur >= 0 && cur < nodes.length && guard++ < 64) {
    if (predicate(nodes[cur])) return true;
    cur = nodes[cur].parentIdx;
  }
  return false;
}

function isHiddenNode(nodes, node) {
  if (!node?.layout) return true;
  const st = node.layout.style;
  if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity || 1) < 0.05) return true;
  if (hasAncestorMatching(nodes, node, (anc) => anc.attrs?.hidden !== undefined || (anc.tag === 'dialog' && anc.attrs?.open === undefined))) {
    return true;
  }
  return false;
}

/**
 * Derive spatial structure, stencil/occlusion pairs, clean photo count, and L1
 * chrome restraint directly from CDP DOMSnapshot layout + paintOrder data.
 */
export function analyzeSceneGraph(snapshotData, { vw, vh, docHeight }) {
  const { nodes, canvasBg } = parseSnapshotDocument(snapshotData);
  const visibleNodes = nodes.filter((n) => n.nodeType === 1 && n.layout && n.layout.w >= 4 && n.layout.h >= 4 && !isHiddenNode(nodes, n));

  // Index children by parentIdx for stage child composition checks
  const childrenByParent = new Map();
  for (const n of visibleNodes) {
    if (!childrenByParent.has(n.parentIdx)) childrenByParent.set(n.parentIdx, []);
    childrenByParent.get(n.parentIdx).push(n);
  }
  const collectSubtree = (rootIdx) => {
    const out = [];
    const q = [rootIdx];
    while (q.length) {
      const cur = q.shift();
      const ch = childrenByParent.get(cur) || [];
      for (const c of ch) {
        out.push(c);
        q.push(c.nodeIdx);
      }
    }
    return out;
  };

  // Identify major visual stages across document
  const stageCandidates = visibleNodes.filter((n) => {
    const { w, h } = n.layout;
    if (h < 70 || w < vw * 0.25) return false;
    if (n.tag === 'html' || n.tag === 'body' || n.tag === 'main') return false;
    const isStructuralTag = ['header', 'section', 'article', 'figure', 'footer', 'canvas', 'video'].includes(n.tag);
    const parent = n.parentIdx >= 0 ? nodes[n.parentIdx] : null;
    const isTopMainChild = parent && (parent.tag === 'main' || parent.tag === 'body') && h >= 80;
    const hasDataBeat = n.attrs?.['data-beat'] !== undefined;
    return isStructuralTag || isTopMainChild || hasDataBeat;
  });

  // Deduplicate concentric wrapper divs with near-identical rects; prefer semantic tags
  stageCandidates.sort((a, b) => a.layout.y - b.layout.y || a.nodeIdx - b.nodeIdx);
  const stages = [];
  for (const n of stageCandidates) {
    const dup = stages.find(
      (s) =>
        Math.abs(s.layout.y - n.layout.y) <= 14 &&
        Math.abs(s.layout.h - n.layout.h) <= 14 &&
        Math.abs(s.layout.x - n.layout.x) <= 14 &&
        Math.abs(s.layout.w - n.layout.w) <= 14
    );
    if (dup) continue;
    stages.push(n);
  }

  const sectionTopology = stages.slice(0, 28).map((n, idx) => {
    const l = n.layout;
    const xPct = +(l.x / Math.max(1, vw)).toFixed(3);
    const wPct = +(l.w / Math.max(1, vw)).toFixed(3);
    const leftMargin = Math.max(0, xPct);
    const rightMargin = Math.max(0, 1 - (xPct + wPct));

    const subtree = [n, ...collectSubtree(n.nodeIdx)];
    const canvasCount = subtree.filter((x) => x.tag === 'canvas').length;
    const videoCount = subtree.filter((x) => x.tag === 'video').length;
    const imgCount = subtree.filter((x) => x.tag === 'img' || x.tag === 'picture').length;
    const svgCount = subtree.filter((x) => x.tag === 'svg').length;
    const colorBlocks = subtree.filter((x) => x.layout.w >= 16 && x.layout.h >= 16 && isChromaticBlock(parseRgbCss(x.layout.style['background-color'])));

    // Detect 2-column horizontal split via distinct child left/right bands
    const directKids = (childrenByParent.get(n.nodeIdx) || []).filter((k) => k.layout.h >= 60 && k.layout.w >= vw * 0.16);
    let twoCol = false;
    for (let i = 0; i < directKids.length; i++) {
      for (let j = i + 1; j < directKids.length; j++) {
        const a = directKids[i].layout;
        const b = directKids[j].layout;
        const vertOverlap = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        const horizGap = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
        if (vertOverlap > 40 && horizGap >= 8) twoCol = true;
      }
    }

    let alignment = 'centered-editorial';
    if (twoCol) alignment = 'two-col-split';
    else if (wPct >= 0.90) alignment = 'full-bleed-100';
    else if (leftMargin - rightMargin > 0.06) alignment = 'right-anchored-asymmetric';
    else if (rightMargin - leftMargin > 0.06) alignment = 'left-anchored-asymmetric';

    return {
      index: idx,
      backendNodeId: n.backendNodeId,
      selectorHint: buildSelectorHint(n),
      tag: n.tag,
      topDocPx: Math.round(l.y),
      heightPx: Math.round(l.h),
      xPct,
      wPct,
      rightPct: +Math.min(1, xPct + wPct).toFixed(3),
      alignment,
      mediaProfile: {
        canvasCount,
        videoCount,
        imgCount,
        svgCount,
        chromaticBlockCount: colorBlocks.length,
        hasColorBlockGrid: colorBlocks.length >= 3,
      },
    };
  });

  // Paint-Order Occlusion & Stencil Mask Analysis
  const mediaEls = visibleNodes.filter((n) => ['img', 'video', 'canvas'].includes(n.tag) && n.layout.w >= 180 && n.layout.h >= 120);
  const opaqueBgGapBlocks = visibleNodes.filter((n) => {
    if (!['div', 'span', 'figure', 'section', 'header', 'nav', 'aside', 'main', 'footer'].includes(n.tag)) {
      // Allow regular block containers only
      return false;
    }
    if (n.layout.w < 12 || n.layout.h < 12 || n.layout.w * n.layout.h > vw * vh * 0.45) return false;
    const bg = parseRgbCss(n.layout.style['background-color']);
    return isOpaqueColor(bg) && colorDist(bg, canvasBg) <= 22;
  });

  const colorBlockGrids = visibleNodes.filter((n) => {
    if (n.layout.w < 180 || n.layout.h < 140) return false;
    const sub = collectSubtree(n.nodeIdx).filter(
      (x) => x.layout.w >= 16 && x.layout.h >= 16 && isChromaticBlock(parseRgbCss(x.layout.style['background-color']))
    );
    return sub.length >= 3;
  });

  let cleanUnnotchedPhotoCount = 0;
  let notchedPhotoCount = 0;
  let heroMediaStencilCount = 0;
  let monogramStencilGapCount = 0;

  for (const m of mediaEls) {
    const ml = m.layout;
    const occludingBgBlocks = opaqueBgGapBlocks.filter((b) => {
      if (b.nodeIdx === m.nodeIdx || hasAncestorMatching(nodes, m, (anc) => anc.nodeIdx === b.nodeIdx)) return false;
      if (b.layout.paintOrder <= ml.paintOrder) return false;
      if (!rectsOverlap(ml, b.layout, 10)) return false;
      const areaRatio = (b.layout.w * b.layout.h) / Math.max(1, ml.w * ml.h);
      return areaRatio < 0.35;
    });

    if (m.tag === 'img') {
      if (occludingBgBlocks.length === 0) cleanUnnotchedPhotoCount++;
      else notchedPhotoCount += 1;
    } else if ((m.tag === 'canvas' || m.tag === 'video') && occludingBgBlocks.length > 0) {
      heroMediaStencilCount += occludingBgBlocks.length;
    }
  }

  for (const g of colorBlockGrids) {
    const sub = collectSubtree(g.nodeIdx);
    for (const c of sub) {
      const bg = parseRgbCss(c.layout.style['background-color']);
      if (c.layout.w >= 12 && c.layout.h >= 12 && isOpaqueColor(bg) && colorDist(bg, canvasBg) <= 22) {
        monogramStencilGapCount++;
      }
    }
  }

  // L1 Boxed Chrome / CTA Restraint
  let boxedCtaCount = 0;
  let quietTextLinkCount = 0;
  const actionEls = visibleNodes.filter((n) => ['button', 'a'].includes(n.tag) && !hasAncestorMatching(nodes, n, (anc) => anc.tag === 'dialog'));
  for (const a of actionEls) {
    const st = a.layout.style;
    const bg = parseRgbCss(st['background-color']);
    const borderW = parseFloat(st['border-top-width'] || '0') || 0;
    const radius = parseFloat(st['border-radius'] || '0') || 0;
    const hasContrastFill = isOpaqueColor(bg) && colorDist(bg, canvasBg) > 28;
    const isBoxed = hasContrastFill || (borderW >= 1 && a.layout.h >= 24 && radius >= 2);
    if (isBoxed && a.layout.w >= 44 && a.layout.h >= 24) boxedCtaCount++;
    else quietTextLinkCount++;
  }

  // Extract largest typography sizes
  let maxHeadlinePx = 0;
  let maxBodyPx = 0;
  for (const n of visibleNodes) {
    const fs = parseFloat(n.layout.style['font-size'] || '0') || 0;
    if (['h1', 'h2'].includes(n.tag) && fs > maxHeadlinePx) maxHeadlinePx = fs;
    if (n.tag === 'p' && fs > maxBodyPx) maxBodyPx = fs;
  }

  return {
    viewport: { width: vw, height: vh },
    docHeight: Math.round(docHeight),
    canvasBgHex: rgbToHex(canvasBg),
    stageCount: sectionTopology.length,
    sectionTopology,
    occlusionAndStencils: {
      cleanUnnotchedPhotoCount,
      notchedPhotoCount,
      heroMediaStencilCount,
      monogramStencilGapCount,
      colorBlockGridCount: colorBlockGrids.length,
    },
    chromeRestraint: {
      boxedCtaCount,
      quietTextLinkCount,
    },
    typographyScale: {
      maxHeadlinePx: Math.round(maxHeadlinePx),
      maxBodyPx: Math.round(maxBodyPx),
    },
    visibleNodeCount: visibleNodes.length,
  };
}

/**
 * Compare two DOMSnapshots for elements whose opacity, visibility, or transform
 * changed while the page remained at rest (scrollY = 0).
 */
function computeAtRestMutations(snap0, snap1) {
  const s0 = parseSnapshotDocument(snap0);
  const s1 = parseSnapshotDocument(snap1);
  let dissolvedBlockCount = 0;
  let mutatedTransformCount = 0;

  for (const [bid, n0] of s0.byBackendId.entries()) {
    const n1 = s1.byBackendId.get(bid);
    if (!n0?.layout || !n1?.layout) continue;
    const op0 = Number(n0.layout.style.opacity || 1);
    const op1 = Number(n1.layout.style.opacity || 1);
    if (op0 >= 0.7 && (op1 <= 0.15 || n1.layout.style.visibility === 'hidden' || n1.layout.style.display === 'none')) {
      if (isChromaticBlock(parseRgbCss(n0.layout.style['background-color']))) {
        dissolvedBlockCount++;
      }
    }
    if (n0.layout.style.transform !== n1.layout.style.transform && Math.abs(n0.layout.y - n1.layout.y) <= 200) {
      mutatedTransformCount++;
    }
  }
  return { dissolvedBlockCount, mutatedTransformCount };
}

/**
 * Compute differential layer velocities across a micro-scroll delta (S1 -> S2),
 * normalized against normal-flow DOM elements so results stay invariant whether
 * Chrome reports layout bounds in viewport or document space.
 */
function computeScrollLayerKinematics(snapA, syA, snapB, syB, { vw, vh }) {
  const dS = syB - syA;
  if (Math.abs(dS) < 25) return { dS, layers: [], laggingParallaxBgCount: 0, acceleratedForegroundCount: 0, parallaxPairCount: 0 };

  const pA = parseSnapshotDocument(snapA);
  const pB = parseSnapshotDocument(snapB);

  const candidates = [];
  for (const [bid, na] of pA.byBackendId.entries()) {
    const nb = pB.byBackendId.get(bid);
    if (!na?.layout || !nb?.layout) continue;
    if (na.layout.w < 80 || na.layout.h < 60) continue;
    if (na.tag === 'html' || na.tag === 'body' || na.tag === 'main') continue;
    if (isHiddenNode(pA.nodes, na) || isHiddenNode(pB.nodes, nb)) continue;
    candidates.push({
      backendNodeId: bid,
      selectorHint: buildSelectorHint(na),
      tag: na.tag,
      paintOrder: na.layout.paintOrder,
      x: na.layout.x,
      w: na.layout.w,
      h: na.layout.h,
      yA: na.layout.y,
      yB: nb.layout.y,
      pos: na.layout.style.position,
      hasTransform: na.layout.style.transform && na.layout.style.transform !== 'none',
    });
  }

  // Median raw shift of normal static flow elements determines bounds coordinate origin
  const staticFlows = candidates.filter((c) => c.pos === 'static' && !c.hasTransform && c.h < vh * 1.5);
  const rawShifts = staticFlows.map((c) => c.yA - c.yB).sort((a, b) => a - b);
  const medianRawShift = rawShifts.length ? rawShifts[Math.floor(rawShifts.length / 2)] : dS;
  const boundsAreDocRelative = Math.abs(medianRawShift) < Math.abs(dS) * 0.35;

  const layers = candidates.map((c) => {
    const rawShift = c.yA - c.yB;
    const screenShift = boundsAreDocRelative ? dS + rawShift : rawShift;
    const velocity = +(screenShift / dS).toFixed(3);
    let role = 'normalFlow';
    if (c.pos === 'fixed' || c.pos === 'sticky' || Math.abs(velocity) < 0.15) role = 'pinnedOrFixed';
    else if (velocity >= 0.15 && velocity < 0.90) role = 'laggingParallaxBg';
    else if (velocity > 1.08) role = 'acceleratedForeground';
    return {
      backendNodeId: c.backendNodeId,
      selectorHint: c.selectorHint,
      tag: c.tag,
      paintOrder: c.paintOrder,
      velocity,
      role,
      box: { x: Math.round(c.x), y: Math.round(c.yA), w: Math.round(c.w), h: Math.round(c.h) },
    };
  });

  const lagging = layers.filter((l) => l.role === 'laggingParallaxBg');
  const accelerated = layers.filter((l) => l.role === 'acceleratedForeground');
  const movingNonFixed = layers.filter((l) => l.role !== 'pinnedOrFixed' && (l.box.w >= vw * 0.2));

  // Detect occluded/differential velocity pairs across distinct visual layers (excluding ancestors/layout wrappers)
  const pairs = [];
  for (let i = 0; i < movingNonFixed.length; i++) {
    for (let j = i + 1; j < movingNonFixed.length; j++) {
      const a = movingNonFixed[i];
      const b = movingNonFixed[j];
      if (Math.abs(a.velocity - b.velocity) < 0.08) continue;
      const aNode = pA.byBackendId.get(a.backendNodeId);
      const bNode = pA.byBackendId.get(b.backendNodeId);
      if (aNode && bNode && (hasAncestorMatching(pA.nodes, aNode, (anc) => anc.nodeIdx === bNode.nodeIdx) || hasAncestorMatching(pA.nodes, bNode, (anc) => anc.nodeIdx === aNode.nodeIdx))) {
        continue;
      }
      if (!rectsOverlap(a.box, b.box, 24)) continue;
      const fg = a.paintOrder >= b.paintOrder ? a : b;
      const bg = a.paintOrder >= b.paintOrder ? b : a;
      if (fg.box.w >= 240 && bg.box.h >= 100 && fg.selectorHint !== bg.selectorHint) {
        pairs.push({ fg: fg.selectorHint, fgVelocity: fg.velocity, bg: bg.selectorHint, bgVelocity: bg.velocity });
      }
    }
  }

  return {
    dS,
    boundsAreDocRelative,
    laggingParallaxBgCount: lagging.length,
    acceleratedForegroundCount: accelerated.length,
    parallaxPairCount: pairs.length,
    sampleMovingLayers: [...lagging.slice(0, 6), ...accelerated.slice(0, 6)],
    parallaxPairs: pairs.slice(0, 8),
  };
}

/**
 * Discover valid, clean CSS selectors directly from DOMSnapshot attributes
 * (non-invasive, without probing nonexistent garbage selectors).
 */
function buildCandidateListenerSelectors(snapshotData, maxSelectors = 12) {
  const { nodes } = parseSnapshotDocument(snapshotData);
  const discovered = [];
  const seen = new Set();
  const pushSel = (sel) => {
    if (!sel || seen.has(sel)) return;
    seen.add(sel);
    discovered.push(sel);
  };

  // High-signal interactive IDs first, then class selectors from DOMSnapshot
  const classRe = /swiper|carousel|slider|drum|menu|burger|toggle|modal|trigger|drawer|cursor-down|pattern-component/i;
  const classCandidates = [];
  for (const n of nodes) {
    if (n.nodeType !== 1 || !n.attrs) continue;
    const isInteractiveTag = ['button', 'a', 'dialog', 'canvas', 'input', 'select'].includes(n.tag);
    const hasInteractiveRole = /carousel|button|tab|dialog/i.test(n.attrs.role || '') || n.attrs.tabindex === '0';
    const hasInteractiveCue = classRe.test(`${n.attrs.id || ''} ${n.attrs.class || ''}`);
    const hasInteractiveCursor = /pointer|grab/i.test(n.layout?.style?.cursor || '');
    if (n.attrs.id && /^[A-Za-z_][A-Za-z0-9_-]*$/.test(n.attrs.id) && (isInteractiveTag || hasInteractiveRole || hasInteractiveCue || hasInteractiveCursor)) {
      pushSel(`#${n.attrs.id}`);
    }
    if (n.attrs.class) {
      const tokens = String(n.attrs.class).trim().split(/\s+/);
      for (const tok of tokens) {
        if (/^[A-Za-z_-][A-Za-z0-9_-]*$/.test(tok) && classRe.test(tok)) {
          classCandidates.push(`.${tok}`);
        }
      }
    }
  }
  for (const cls of classCandidates) pushSel(cls);

  const defaults = [
    'header button',
    'nav a',
    '[aria-haspopup]',
    '[aria-roledescription="carousel"]',
    '[data-carousel]',
    'dialog',
    'canvas',
    'main section:first-of-type',
    'footer a',
    'button',
    'a[href]',
  ];
  for (const d of defaults) pushSel(d);

  // Filter defaults to selectors that plausibly exist in DOMSnapshot tags/attrs
  const tagSet = new Set(nodes.map((n) => n.tag));
  const attrKeys = new Set();
  for (const n of nodes) {
    for (const k of Object.keys(n.attrs || {})) attrKeys.add(k);
  }
  const filtered = discovered.filter((sel) => {
    if (sel.startsWith('#')) return true;
    if (sel === 'dialog' || sel === 'canvas' || sel === 'button') return tagSet.has(sel);
    if (sel === 'a[href]') return tagSet.has('a');
    if (sel === 'header button') return tagSet.has('header') && tagSet.has('button');
    if (sel === 'nav a') return tagSet.has('nav') && tagSet.has('a');
    if (sel === 'footer a') return tagSet.has('footer') && tagSet.has('a');
    if (sel === '[aria-haspopup]') return attrKeys.has('aria-haspopup');
    if (sel === '[aria-roledescription="carousel"]') return attrKeys.has('aria-roledescription');
    if (sel === '[data-carousel]') return attrKeys.has('data-carousel');
    if (sel === 'main section:first-of-type') return tagSet.has('main') && tagSet.has('section');
    return true;
  });

  return filtered.slice(0, Math.max(1, maxSelectors));
}

function unwrapReaResult(data) {
  if (!data || typeof data !== 'object') return {};
  return data.normalized_result || data.result || data;
}

function normalizeReaListeners(selector, resData) {
  const nr = unwrapReaResult(resData);
  const rawList = nr.listeners || nr.eventListeners || (Array.isArray(nr) ? nr : []);
  if (!Array.isArray(rawList)) return [];
  return rawList.map((l) => ({
    selector,
    type: l.type || 'unknown',
    useCapture: Boolean(l.use_capture ?? l.useCapture),
    passive: Boolean(l.passive),
    once: Boolean(l.once),
    scriptId: l.location?.script_id ?? l.scriptId ?? null,
    url: l.location?.url || l.source?.url || l.url || l.scriptUrl || '',
    lineNumber: l.location?.line_number ?? l.source?.lineNumber ?? l.lineNumber ?? null,
    columnNumber: l.location?.column_number ?? l.source?.columnNumber ?? l.columnNumber ?? null,
    functionName: l.location?.function_name || l.functionName || null,
  }));
}

function summarizeReaExecution(execData) {
  const nr = unwrapReaResult(execData);
  const scripts = nr.coverage?.scripts || nr.scripts || nr.executedScripts || [];
  const fnList = [];

  if (Array.isArray(scripts)) {
    for (const sc of scripts) {
      const url = sc.reported_url || sc.url || sc.scriptUrl || `script#${sc.script_id ?? sc.scriptId ?? '?'}`;
      const fns = sc.functions || sc.executedFunctions || [];
      if (Array.isArray(fns) && fns.length) {
        for (const fn of fns) {
          const ranges = Array.isArray(fn.ranges) ? fn.ranges : [];
          const maxCount = ranges.reduce((m, r) => Math.max(m, Number(r.count || 0)), 0);
          const count = maxCount || Number(fn.count ?? fn.executionCount ?? 0);
          if (count <= 0) continue;
          fnList.push({
            url,
            functionName: fn.name || fn.functionName || '(anonymous)',
            executionCount: count,
            lineNumber: fn.line_number ?? fn.lineNumber ?? fn.startLine ?? null,
            startOffset: ranges[0]?.start_offset ?? null,
          });
        }
      } else if (sc.executedByteCount > 0 || sc.rangeCount > 0) {
        fnList.push({
          url,
          functionName: '(module/script active)',
          executionCount: sc.rangeCount || 1,
          lineNumber: null,
          startOffset: null,
        });
      }
    }
  }
  if (Array.isArray(nr.functions)) {
    for (const fn of nr.functions) {
      fnList.push({
        url: fn.url || '',
        functionName: fn.name || fn.functionName || '(anonymous)',
        executionCount: fn.count ?? fn.executionCount ?? 1,
        lineNumber: fn.lineNumber ?? null,
        startOffset: null,
      });
    }
  }
  fnList.sort((a, b) => {
    const aNamed = a.functionName && a.functionName !== '(anonymous)' ? 1 : 0;
    const bNamed = b.functionName && b.functionName !== '(anonymous)' ? 1 : 0;
    if (aNamed !== bNamed) return bNamed - aNamed;
    return b.executionCount - a.executionCount;
  });
  return fnList.slice(0, 40);
}

function sampleLandmarkStatesJs() {
  return `(() => {
    const sy = Math.round(window.scrollY || window.pageYOffset || 0);
    const nodes = Array.from(document.querySelectorAll('header, nav, section, footer, h1, h2, video, img, figure, [class*="sticky"], [class*="glitch"], [class*="cluster"], [class*="cluster"] > *, [class*="parallax"], [class*="tilt"], [data-motion-role]'));
    const landmarks = [];
    const seen = new Set();
    for (const el of nodes) {
      if (landmarks.length >= 24) break;
      const cls = typeof el.className === 'string' ? el.className.trim().split(/\\s+/).filter(Boolean).slice(0, 2).join('.') : '';
      const key = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (cls ? '.' + cls : '');
      const uniq = key + '@' + Math.round((el.offsetTop || 0) / 10);
      if (seen.has(uniq)) continue;
      seen.add(uniq);
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      landmarks.push({
        key,
        tag: el.tagName.toLowerCase(),
        opacity: +(parseFloat(cs.opacity) || 1).toFixed(2),
        visibility: cs.visibility,
        color: cs.color,
        bg: cs.backgroundColor,
        transform: cs.transform || 'none',
        rectTop: Math.round(r.top),
        rectW: Math.round(r.width),
        rectH: Math.round(r.height),
        textLen: (el.textContent || '').trim().length,
      });
    }
    const hdr = document.querySelector('header, nav');
    const hdrCs = hdr ? getComputedStyle(hdr) : null;
    const hdrRect = hdr ? hdr.getBoundingClientRect() : null;
    return {
      sy,
      bodyPolarity: document.body.getAttribute('data-polarity') || '',
      hasScrolledClass: document.body.classList.contains('has-scrolled'),
      headerTopPx: hdrRect ? Math.round(hdrRect.top) : null,
      headerColor: hdrCs ? hdrCs.color : null,
      landmarks,
    };
  })()`;
}

function sampleSectionPhaseJs(secSelectorHint, topDocPx, heightPx) {
  return `(() => {
    const candidates = Array.from(document.querySelectorAll('section, main > div, footer')).filter((el) => {
      const r = el.getBoundingClientRect();
      const top = Math.round(r.top + (window.scrollY || window.pageYOffset || 0));
      return Math.abs(top - ${Number(topDocPx)}) <= 60 && Math.abs(r.height - ${Number(heightPx)}) <= 80;
    });
    const sec = candidates[0] || document.querySelector(${JSON.stringify(String(secSelectorHint || 'section'))});
    if (!sec) return null;
    let maxScale = 1;
    let transformedNodeCount = 0;
    let fadedNodeCount = 0;
    let hasStickyChild = false;
    let stickyHeightPx = 0;
    const charSpans = sec.querySelectorAll('.g-char, [class*="char"], [class*="split"] span');
    for (const el of [sec, ...Array.from(sec.querySelectorAll('div, figure, p, h2, img, video, span')).slice(0, 120)]) {
      const cs = getComputedStyle(el);
      const tr = cs.transform || 'none';
      if (cs.position === 'sticky' && el.offsetHeight >= window.innerHeight * 0.6) {
        hasStickyChild = true;
        stickyHeightPx = Math.max(stickyHeightPx, Math.round(el.offsetHeight));
      }
      if (tr !== 'none') {
        transformedNodeCount++;
        const m = tr.match(/matrix\\(([^)]+)\\)/);
        if (m) {
          const parts = m[1].split(',').map(Number);
          const sx = Math.hypot(parts[0] || 1, parts[1] || 0);
          if (Number.isFinite(sx) && sx > maxScale) maxScale = +sx.toFixed(3);
        }
      }
      if (parseFloat(cs.opacity) < 0.25) fadedNodeCount++;
    }
    const textSample = Array.from(sec.querySelectorAll('p, h2, [class*="finaltext"], [class*="copy"]'))
      .map((n) => (n.textContent || '').trim())
      .filter(Boolean)
      .join(' | ')
      .slice(0, 140);
    return {
      visibleTextLen: textSample.length,
      visibleTextSample: textSample,
      charSpanCount: charSpans.length,
      fadedNodeCount,
      transformedNodeCount,
      maxScale: +maxScale.toFixed(3),
      hasStickyChild,
      stickyHeightPx,
    };
  })()`;
}

function summarizeBidirectionalDelta({ stateDown0, stateDown35, stateUp35, stateUp0, velRest, velBurstDown, velAfterDown, velBurstUp }) {
  const toMap = (st) => new Map((st?.landmarks || []).map((l, idx) => [`${l.key}#${idx}`, l]));
  const d0 = toMap(stateDown0);
  const d35 = toMap(stateDown35);
  const u35 = toMap(stateUp35);
  const u0 = toMap(stateUp0);

  let reversibleLayerCount = 0;
  let asymmetricDirectionCount = 0;

  for (const [k, l0] of d0.entries()) {
    const ld35 = d35.get(k);
    const lu35 = u35.get(k);
    const lu0 = u0.get(k);
    if (!ld35 || !lu0) continue;
    const mutatedDown = ld35.transform !== l0.transform || Math.abs(ld35.opacity - l0.opacity) > 0.08 || Math.abs(ld35.rectW - l0.rectW) > 6;
    const restoredUp = lu0.transform === l0.transform && Math.abs(lu0.opacity - l0.opacity) <= 0.08;
    if (mutatedDown && restoredUp) reversibleLayerCount++;
    if (lu35 && mutatedDown && (lu35.transform !== ld35.transform || Math.abs(lu35.opacity - ld35.opacity) > 0.12)) {
      asymmetricDirectionCount++;
    }
  }

  let velocityMutatedCount = 0;
  if (velRest?.landmarks && velBurstDown?.landmarks) {
    const mRest = toMap(velRest);
    const mBurstD = toMap(velBurstDown);
    const mAfterD = toMap(velAfterDown);
    const mBurstU = toMap(velBurstUp);
    for (const [k, lr] of mRest.entries()) {
      const lbd = mBurstD.get(k);
      const lad = mAfterD.get(k);
      const lbu = mBurstU.get(k);
      if (!lbd || !lad) continue;
      const settledAfterPause = lbd.transform !== lad.transform;
      const directionalDiff = lbu && lbd.transform !== lbu.transform && (lbd.transform !== lr.transform || lbu.transform !== lr.transform);
      if (settledAfterPause || directionalDiff) velocityMutatedCount++;
    }
  }

  const headerFixedOnScroll = Boolean(
    stateDown35 && stateDown35.headerTopPx !== null && Math.abs(stateDown35.headerTopPx) <= 24 && (stateDown35.sy || 0) >= 200
  );
  const polarityChanged = Boolean(
    stateDown0 && stateDown35 && (stateDown0.bodyPolarity !== stateDown35.bodyPolarity || stateDown0.headerColor !== stateDown35.headerColor)
  );
  const polarityRestored = Boolean(
    stateDown0 && stateUp0 && stateDown0.bodyPolarity === stateUp0.bodyPolarity && stateDown0.headerColor === stateUp0.headerColor
  );

  return {
    reversibilityChecked: true,
    downSampleSy: stateDown35?.sy ?? 0,
    upReturnSy: stateUp35?.sy ?? 0,
    reversibleLayerCount,
    asymmetricDirectionCount,
    headerFixedOnScroll,
    headerPolarityFlipDetected: polarityChanged && polarityRestored,
    topStateRestoredOnUpReturn: Boolean(
      stateDown0 && stateUp0 && stateDown0.bodyPolarity === stateUp0.bodyPolarity && stateDown0.hasScrolledClass === stateUp0.hasScrolledClass
    ),
    velocityInertiaDetected: velocityMutatedCount > 0,
    velocityMutatedCount,
  };
}

/**
 * Run unified live reference decompilation:
 *  - Track A: DesignFlow CDP Visual Scene Graph (layout, paintOrder occlusion, stencils, differential & bidirectional scroll kinematics)
 *  - Track B: morluto/rea (`rea-agents`) passive DOM/script inventory, DOMDebugger listener locations, V8 scroll execution coverage
 */
export async function runDecompileLive({
  urlArg = null,
  cdpEndpointArg = null,
  width = 1440,
  height = 900,
  maxSelectors = 12,
  outDir,
  withStaticServer,
  findBrowser,
  runChromeScreenshotFromHtml,
  fileToDataUri,
  escapeHtml,
  ensureDir,
}) {
  if (!urlArg && !cdpEndpointArg) {
    throw new Error('Usage: --decompile-live (--url <urlOrHtmlOrDir> | --cdp-endpoint <http://127.0.0.1:PORT>) --out <dir>');
  }
  ensureDir(outDir);
  const shotsDir = path.join(outDir, 'shots');
  ensureDir(shotsDir);

  const runInsideTarget = async (resolvedInputUrl) =>
    withSharedCdpEndpoint(
      { targetUrl: resolvedInputUrl, cdpEndpointArg, width, height, findBrowser },
      async ({ httpEndpoint, targetId, pageUrl, allowedOrigin, attachedOnly, send, evalJs, capturePng, captureFullPagePng }) => {
        const originFlags = allowedOrigin ? ['--allowed-origins', allowedOrigin] : [];

        // Wait out optional fullscreen splash preloaders / scroll-locked loaders (max 11s)
        const waitStart = Date.now();
        let detectedLoader = false;
        let loaderCleared = true;
        while (Date.now() - waitStart < 11000) {
          const preloaderActive = await evalJs(`(() => {
            if (document.documentElement.classList.contains('lenis-stopped')) return true;
            const loaders = document.querySelectorAll('.loader, [class*="preloader"], #preloader');
            for (const el of loaders) {
              const cs = getComputedStyle(el);
              if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.1) continue;
              const r = el.getBoundingClientRect();
              if (r.width >= window.innerWidth * 0.85 && r.height >= window.innerHeight * 0.85) return true;
            }
            return false;
          })()`).catch(() => false);
          if (preloaderActive) detectedLoader = true;
          if (!preloaderActive) break;
          await sleep(400);
        }
        if (detectedLoader && Date.now() - waitStart >= 11000) {
          loaderCleared = false;
        }
        const preloaderAudit = {
          detectedLoader,
          cleared: loaderCleared,
          waitedMs: Math.round(Date.now() - waitStart),
        };

        // Track A.1 — At-Rest window (t = 0 vs t = 1350ms)
        const atRestT0Png = path.join(shotsDir, 'at_rest_t0.png');
        await capturePng(atRestT0Png);
        const snapT0 = await send('DOMSnapshot.captureSnapshot', {
          computedStyles: SNAPSHOT_STYLE_PROPS,
          includeDOMRects: true,
          includePaintOrder: true,
        });

        await sleep(1350);

        const atRestT1Png = path.join(shotsDir, 'at_rest_t1.png');
        await capturePng(atRestT1Png);
        const snapT1 = await send('DOMSnapshot.captureSnapshot', {
          computedStyles: SNAPSHOT_STYLE_PROPS,
          includeDOMRects: true,
          includePaintOrder: true,
        });

        // Compute image pixel delta inside CDP browser canvas (zero Node deps)
        const t0Uri = `data:image/png;base64,${fs.readFileSync(atRestT0Png).toString('base64')}`;
        const t1Uri = `data:image/png;base64,${fs.readFileSync(atRestT1Png).toString('base64')}`;
        const atRestPixelDeltaPct = await evalJs(`(async () => {
          const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
          const [a, b] = await Promise.all([load(${JSON.stringify(t0Uri)}), load(${JSON.stringify(t1Uri)})]);
          const w = 160, h = 90;
          const ca = document.createElement('canvas'); ca.width = w; ca.height = h;
          const cb = document.createElement('canvas'); cb.width = w; cb.height = h;
          const xa = ca.getContext('2d'); xa.drawImage(a, 0, 0, w, h);
          const xb = cb.getContext('2d'); xb.drawImage(b, 0, 0, w, h);
          const da = xa.getImageData(0, 0, w, h).data;
          const db = xb.getImageData(0, 0, w, h).data;
          let changed = 0;
          for (let i = 0; i < da.length; i += 4) {
            const diff = Math.abs(da[i] - db[i]) + Math.abs(da[i+1] - db[i+1]) + Math.abs(da[i+2] - db[i+2]);
            if (diff > 28) changed++;
          }
          return +((changed / (w * h)) * 100).toFixed(2);
        })()`);

        const layoutMetrics = await send('Page.getLayoutMetrics');
        const effectiveVw = attachedOnly ? Number(layoutMetrics?.cssLayoutViewport?.clientWidth || width) : width;
        const effectiveVh = attachedOnly ? Number(layoutMetrics?.cssLayoutViewport?.clientHeight || height) : height;
        const docHeight = Number(layoutMetrics?.cssContentSize?.height || effectiveVh);
        const sceneGraph = analyzeSceneGraph(snapT1, { vw: effectiveVw, vh: effectiveVh, docHeight });
        const atRestMutations = computeAtRestMutations(snapT0, snapT1);

        // Track B.1 — REA Target & Passive Inspection (concurrent)
        const [targetsRes, pageRes] = await Promise.all([
          runReaCommand(['list-browser-targets', httpEndpoint, ...originFlags], { timeoutMs: 12000 }),
          runReaCommand(['inspect-web-page', httpEndpoint, targetId, ...originFlags, '--observation-ms', '400'], { timeoutMs: 15000 }),
        ]);

        // Track B.2 — REA Event Listener Forensics on snapshot-discovered selectors (bounded concurrency=4)
        const candidateSelectors = buildCandidateListenerSelectors(snapT1, maxSelectors);
        const interactiveListeners = [];
        for (let i = 0; i < candidateSelectors.length; i += 4) {
          const batch = candidateSelectors.slice(i, i + 4);
          const batchResults = await Promise.all(
            batch.map((sel) =>
              runReaCommand(['inspect-web-event-listeners', httpEndpoint, targetId, sel, ...originFlags], { timeoutMs: 10000 })
                .then((lRes) => (lRes.ok && lRes.data ? normalizeReaListeners(sel, lRes.data) : []))
            )
          );
          for (const arr of batchResults) interactiveListeners.push(...arr);
        }

        // Track A.2 + B.3 — Arm REA observe-web-execution concurrently while stepping scroll + micro-deltas
        const fullPageUncutPng = path.join(shotsDir, 'fullpage-uncut.png');
        await captureFullPagePng(fullPageUncutPng, docHeight, effectiveVw);

        const fullPageDesignGrammar = await evalJs(`(() => {
          const vw = window.innerWidth || ${effectiveVw};
          const toHex = (str) => {
            if (!str || str === 'transparent') return null;
            const m = /rgba?\\(\\s*([\\d.]+)\\s*,\\s*([\\d.]+)\\s*,\\s*([\\d.]+)(?:\\s*,\\s*([\\d.]+))?\\s*\\)/i.exec(str);
            if (!m) return null;
            const a = m[4] !== undefined ? Number(m[4]) : 1;
            if (a < 0.25) return null;
            return '#' + [m[1], m[2], m[3]].map((n) => Math.max(0, Math.min(255, Math.round(Number(n)))).toString(16).padStart(2, '0')).join('').toUpperCase();
          };
          const cleanFont = (ff) => String(ff || '').split(',')[0].replace(/['"]/g, '').trim();
          const median = (arr) => {
            if (!arr.length) return 0;
            const s = [...arr].sort((a, b) => a - b);
            return s[Math.floor(s.length / 2)];
          };
          const bandNodes = Array.from(document.querySelectorAll('header, main > section, main > article, body > section, body > article, section, footer'));
          const bands = [];
          const seenTops = [];
          for (const el of bandNodes) {
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
            const r = el.getBoundingClientRect();
            if (r.height < 80 || r.width < vw * 0.45) continue;
            const topDocPx = Math.round(r.top + (window.scrollY || 0));
            const heightPx = Math.round(r.height);
            if (seenTops.some((prev) => Math.abs(prev.top - topDocPx) <= 18 && Math.abs(prev.h - heightPx) <= 48)) continue;
            seenTops.push({ top: topDocPx, h: heightPx });
            let bgHex = toHex(cs.backgroundColor);
            if (!bgHex) {
              const childBg = el.querySelector('[class*="backdrop"], [class*="bg"], .container, div');
              if (childBg) bgHex = toHex(getComputedStyle(childBg).backgroundColor);
            }
            if (!bgHex) bgHex = toHex(getComputedStyle(document.body).backgroundColor) || '#FFFFFF';
            const pt = Math.round(parseFloat(cs.paddingTop) || 0);
            const pb = Math.round(parseFloat(cs.paddingBottom) || 0);
            const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\\s+/)[0] : '';
            bands.push({
              index: bands.length + 1,
              tag: el.tagName.toLowerCase(),
              selectorHint: el.tagName.toLowerCase() + (el.id ? '#' + el.id : cls),
              topDocPx,
              heightPx,
              bgHex,
              paddingTopPx: pt,
              paddingBottomPx: pb,
              verticalPadRatio: +(Math.min(0.65, (pt + pb) / Math.max(1, heightPx))).toFixed(3),
            });
          }
          bands.sort((a, b) => a.topDocPx - b.topDocPx);
          bands.forEach((b, i) => { b.index = i + 1; });

          const h1El = document.querySelector('h1');
          const h2Els = Array.from(document.querySelectorAll('h2, h3')).filter((e) => getComputedStyle(e).display !== 'none');
          const pEls = Array.from(document.querySelectorAll('p')).filter((e) => getComputedStyle(e).display !== 'none' && (e.textContent || '').trim().length > 15);
          const navEls = Array.from(document.querySelectorAll('nav a, header a, nav button')).filter((e) => getComputedStyle(e).display !== 'none');
          const italicEls = Array.from(document.querySelectorAll('em, i, figcaption p, p, h2, h3')).filter((e) => {
            const st = getComputedStyle(e);
            return st.display !== 'none' && st.fontStyle === 'italic' && (e.textContent || '').trim().length >= 3;
          });

          const allFontCounts = new Map();
          document.querySelectorAll('h1, h2, h3, p, a, button, figcaption').forEach((e) => {
            const st = getComputedStyle(e);
            if (st.display === 'none') return;
            const fn = cleanFont(st.fontFamily);
            if (fn) allFontCounts.set(fn, (allFontCounts.get(fn) || 0) + 1);
          });
          const distinctFonts = Array.from(allFontCounts.entries()).sort((a, b) => b[1] - a[1]).map((x) => x[0]).slice(0, 6);

          const h2Aligns = h2Els.map((e) => getComputedStyle(e).textAlign || 'left');
          const centerHeadings = h2Aligns.filter((a) => a.includes('center')).length;
          const figcaptions = Array.from(document.querySelectorAll('figcaption, .book-item, .card')).filter((e) => getComputedStyle(e).display !== 'none');
          const capAligns = figcaptions.map((e) => {
            const tEl = e.querySelector('p, h3, h4, span') || e;
            return getComputedStyle(tEl).textAlign || 'left';
          });
          const leftCaps = capAligns.filter((a) => a.includes('left') || a === 'start').length;
          const centerCaps = capAligns.filter((a) => a.includes('center')).length;
          let romanCapPairs = 0;
          figcaptions.forEach((fc) => {
            const kids = Array.from(fc.querySelectorAll('p, span, a, h3, h4')).filter((x) => (x.textContent || '').trim().length >= 2);
            const hasNorm = kids.some((k) => getComputedStyle(k).fontStyle === 'normal');
            const hasItal = kids.some((k) => getComputedStyle(k).fontStyle === 'italic');
            if (hasNorm && hasItal) romanCapPairs++;
          });

          const containerWidths = [];
          document.querySelectorAll('.container, .elementor-container, main > section > div, header > div').forEach((el) => {
            const r = el.getBoundingClientRect();
            if (r.width >= 680 && r.width < vw * 0.96) containerWidths.push(Math.round(r.width));
          });
          const padYs = bands.filter((b) => b.tag !== 'header').map((b) => Math.round((b.paddingTopPx + b.paddingBottomPx) * 0.5)).filter((v) => v > 0);
          const firstNav = navEls[0] ? getComputedStyle(navEls[0]) : null;
          const firstH1 = h1El ? getComputedStyle(h1El) : null;
          const firstH2 = h2Els[0] ? getComputedStyle(h2Els[0]) : null;
          const firstP = pEls[0] ? getComputedStyle(pEls[0]) : null;

          return {
            surfaceProgression: bands.slice(0, 16),
            fontPairingPlan: {
              displayFont: firstH1 ? cleanFont(firstH1.fontFamily) : (distinctFonts[0] || 'serif'),
              headingFont: firstH2 ? cleanFont(firstH2.fontFamily) : (distinctFonts[0] || 'sans-serif'),
              bodyFont: firstP ? cleanFont(firstP.fontFamily) : (distinctFonts[1] || distinctFonts[0] || 'serif'),
              navFont: firstNav ? cleanFont(firstNav.fontFamily) : (distinctFonts[0] || 'sans-serif'),
              italicFont: italicEls[0] ? cleanFont(getComputedStyle(italicEls[0]).fontFamily) : (firstP ? cleanFont(firstP.fontFamily) : 'serif'),
              distinctFonts,
            },
            typographyHierarchy: {
              sectionHeadingAlign: h2Aligns.length && centerHeadings >= h2Aligns.length * 0.5 ? 'center' : 'left',
              cardCaptionAlign: capAligns.length ? (leftCaps >= centerCaps ? (centerCaps > 0 && leftCaps === centerCaps ? 'mixed' : 'left') : 'center') : 'left',
              hasRomanItalicCaptionPairing: romanCapPairs > 0 || italicEls.length > 0,
              navTextTransform: firstNav ? (firstNav.textTransform || 'none') : 'none',
              navLetterSpacingPx: firstNav ? +(parseFloat(firstNav.letterSpacing) || 0).toFixed(2) : 0,
              h1Px: firstH1 ? Math.round(parseFloat(firstH1.fontSize) || 32) : 32,
              h2MedianPx: Math.round(median(h2Els.map((e) => parseFloat(getComputedStyle(e).fontSize) || 20)) || 20),
              bodyMedianPx: Math.round(median(pEls.map((e) => parseFloat(getComputedStyle(e).fontSize) || 16)) || 16),
              captionTitlePx: figcaptions[0] ? Math.round(parseFloat(getComputedStyle(figcaptions[0].querySelector('p,h3,h4,span') || figcaptions[0]).fontSize) || 17) : 17,
              captionSubPx: italicEls[0] ? Math.round(parseFloat(getComputedStyle(italicEls[0]).fontSize) || 16) : 16,
            },
            whitespacePlan: {
              maxContainerWidthPx: containerWidths.length ? Math.round(median(containerWidths)) : 1140,
              minSectionPadY: padYs.length ? Math.min(...padYs) : 0,
              medianSectionPadY: padYs.length ? Math.round(median(padYs)) : 48,
              bandCount: bands.length,
              distinctSurfaceHexes: [...new Set(bands.map((b) => b.bgHex).filter(Boolean))],
            },
          };
        })()`);

        const execPromise = runReaCommand(
          ['observe-web-execution', httpEndpoint, targetId, ...originFlags, '--observation-ms', '3400'],
          { timeoutMs: 22000 }
        );

        await sleep(750);
        const maxScroll = Math.max(0, docHeight - effectiveVh);
        const probeSy = Math.min(maxScroll, Math.max(240, Math.round(maxScroll * 0.35)));
        const deltaTarget = Math.min(maxScroll, probeSy + 140);

        const scrollToSafely = async (sy) => {
          await evalJs(`(() => {
            window.scrollTo({ top: ${sy}, left: 0, behavior: 'instant' });
            if (typeof window.__ceilingUpdateScrollMotion === 'function') window.__ceilingUpdateScrollMotion(${sy});
            window.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true }));
            return Math.round(window.scrollY || window.pageYOffset || 0);
          })()`);
          await sleep(380);
          return Number(await evalJs(`Math.round(window.scrollY || window.pageYOffset || 0)`));
        };

        const midScrollPng = path.join(shotsDir, 'mid_scroll.png');
        const stateDown0 = await evalJs(sampleLandmarkStatesJs()).catch(() => null);
        const actualSyA = await scrollToSafely(probeSy);
        const stateDown35 = await evalJs(sampleLandmarkStatesJs()).catch(() => null);
        const snapScrollA = await send('DOMSnapshot.captureSnapshot', {
          computedStyles: SNAPSHOT_STYLE_PROPS,
          includeDOMRects: true,
          includePaintOrder: true,
        });
        await capturePng(midScrollPng);

        const actualSyB = await scrollToSafely(deltaTarget);
        const snapScrollB = await send('DOMSnapshot.captureSnapshot', {
          computedStyles: SNAPSHOT_STYLE_PROPS,
          includeDOMRects: true,
          includePaintOrder: true,
        });

        await scrollToSafely(Math.round(maxScroll * 0.75));
        await sleep(180);

        // Velocity-inertia burst probe (DOWN burst -> pause decay -> UP burst) at ~50% scroll
        let velRest = null;
        let velBurstDown = null;
        let velAfterDown = null;
        let velBurstUp = null;
        if (maxScroll >= 160) {
          const velSy = Math.round(maxScroll * 0.5);
          await scrollToSafely(velSy);
          velRest = await evalJs(sampleLandmarkStatesJs()).catch(() => null);
          await evalJs(`(() => {
            window.dispatchEvent(new WheelEvent('wheel', { deltaY: 480, bubbles: true, cancelable: true }));
            window.scrollBy({ top: 120, left: 0, behavior: 'instant' });
            return true;
          })()`).catch(() => false);
          await sleep(35);
          velBurstDown = await evalJs(sampleLandmarkStatesJs()).catch(() => null);
          await sleep(320);
          velAfterDown = await evalJs(sampleLandmarkStatesJs()).catch(() => null);
          await evalJs(`(() => {
            window.dispatchEvent(new WheelEvent('wheel', { deltaY: -480, bubbles: true, cancelable: true }));
            window.scrollBy({ top: -120, left: 0, behavior: 'instant' });
            return true;
          })()`).catch(() => false);
          await sleep(35);
          velBurstUp = await evalJs(sampleLandmarkStatesJs()).catch(() => null);
        }

        // Explicit UPWARD reverse sweep (probeSy -> 0) for reversibility audit
        await scrollToSafely(probeSy);
        const stateUp35 = await evalJs(sampleLandmarkStatesJs()).catch(() => null);
        if (!attachedOnly) {
          await evalJs(`(() => { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); if (typeof window.__ceilingUpdateScrollMotion === 'function') window.__ceilingUpdateScrollMotion(0); return true; })()`);
        } else {
          await evalJs(`(() => { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); return true; })()`);
        }
        await sleep(380);
        const stateUp0 = await evalJs(sampleLandmarkStatesJs()).catch(() => null);

        const bidirectionalScroll = summarizeBidirectionalDelta({
          stateDown0,
          stateDown35,
          stateUp35,
          stateUp0,
          velRest,
          velBurstDown,
          velAfterDown,
          velBurstUp,
        });

        // Multi-Phase Tall / Pinned Section Internal Scrub Probes (max 3 bands >= 1.2vh)
        const sectionPhaseProbes = [];
        const tallCandidates = (fullPageDesignGrammar?.surfaceProgression || [])
          .filter((b) => b.heightPx >= Math.round(effectiveVh * 1.2) && b.heightPx < Math.max(effectiveVh * 1.3, docHeight * 0.85))
          .slice(0, 3);
        for (const band of tallCandidates) {
          const secTop = Math.max(0, Math.min(maxScroll, Math.round(band.topDocPx)));
          const secTravel = Math.max(120, band.heightPx - effectiveVh);
          const stopEntry = secTop;
          const stopMid = Math.max(0, Math.min(maxScroll, secTop + Math.round(secTravel * 0.48)));
          const stopLate = Math.max(0, Math.min(maxScroll, secTop + Math.round(secTravel * 0.88)));

          await scrollToSafely(stopEntry);
          const entryPhase = await evalJs(sampleSectionPhaseJs(band.selectorHint, band.topDocPx, band.heightPx)).catch(() => null);
          await scrollToSafely(stopMid);
          const midPhase = await evalJs(sampleSectionPhaseJs(band.selectorHint, band.topDocPx, band.heightPx)).catch(() => null);
          await scrollToSafely(stopLate);
          const latePhase = await evalJs(sampleSectionPhaseJs(band.selectorHint, band.topDocPx, band.heightPx)).catch(() => null);

          if (!entryPhase || !midPhase || !latePhase) continue;
          const textChanged =
            entryPhase.visibleTextSample !== midPhase.visibleTextSample ||
            midPhase.visibleTextSample !== latePhase.visibleTextSample ||
            Math.abs(entryPhase.visibleTextLen - latePhase.visibleTextLen) >= 6;
          const fadeChanged = Math.abs(latePhase.fadedNodeCount - entryPhase.fadedNodeCount) >= 2;
          const scaleChanged = Math.abs(latePhase.maxScale - entryPhase.maxScale) >= 0.08;
          const trChanged = Math.abs(latePhase.transformedNodeCount - entryPhase.transformedNodeCount) >= 1;
          const hasInternalPhaseShift = Boolean(
            textChanged || fadeChanged || scaleChanged || trChanged || entryPhase.hasStickyChild || midPhase.hasStickyChild
          );

          let phaseShots = null;
          if (hasInternalPhaseShift) {
            const pEntryPng = path.join(shotsDir, `phase_s${band.index}_entry.png`);
            const pMidPng = path.join(shotsDir, `phase_s${band.index}_mid.png`);
            const pLatePng = path.join(shotsDir, `phase_s${band.index}_late.png`);
            await scrollToSafely(stopEntry);
            await capturePng(pEntryPng);
            await scrollToSafely(stopMid);
            await capturePng(pMidPng);
            await scrollToSafely(stopLate);
            await capturePng(pLatePng);
            phaseShots = { entryPng: pEntryPng, midPng: pMidPng, latePng: pLatePng };
          }
          sectionPhaseProbes.push({
            index: band.index,
            selectorHint: band.selectorHint,
            topDocPx: band.topDocPx,
            heightPx: band.heightPx,
            hasStickyChild: Boolean(entryPhase.hasStickyChild || midPhase.hasStickyChild),
            hasInternalPhaseShift,
            entry: entryPhase,
            mid: midPhase,
            late: latePhase,
            ...(phaseShots ? { phaseShots } : {}),
          });
        }
        const pinnedSectionCount = sectionPhaseProbes.filter((p) => p.hasStickyChild || p.hasInternalPhaseShift).length;

        if (sectionPhaseProbes.length > 0) {
          await evalJs(`(() => { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); if (typeof window.__ceilingUpdateScrollMotion === 'function') window.__ceilingUpdateScrollMotion(0); return true; })()`).catch(() => false);
        }

        const kinematics = computeScrollLayerKinematics(snapScrollA, actualSyA, snapScrollB, actualSyB, { vw: effectiveVw, vh: effectiveVh });
        const execRes = await execPromise;
        const executedFunctionsDuringScroll = execRes.ok ? summarizeReaExecution(execRes.data) : [];

        // Summarize scripts & capabilities
        const pageNr = unwrapReaResult(pageRes.data);
        const rawScripts = pageNr.scripts || pageNr.resources?.scripts || [];
        const scripts = Array.isArray(rawScripts)
          ? rawScripts.map((sc) => ({
              url: sc.url || '(inline)',
              scriptId: sc.script_id ?? sc.scriptId ?? null,
              hasSourceUrl: Boolean(sc.has_source_url ?? sc.hasSourceURL),
            }))
          : [];

        const listenerTypes = new Set(interactiveListeners.map((l) => l.type));
        const hasScrollListener = listenerTypes.has('scroll') || listenerTypes.has('wheel');
        const hasPointerCarouselListener = listenerTypes.has('pointerdown') || listenerTypes.has('mousedown') || listenerTypes.has('touchstart');
        const topStage = sceneGraph.sectionTopology[0] || {};
        const hasHeroMedia = (topStage.mediaProfile?.canvasCount || 0) > 0 || (topStage.mediaProfile?.videoCount || 0) > 0;

        const hasMultiPhasePinnedSection = sectionPhaseProbes.some((p) => p.hasInternalPhaseShift);
        const inferredCapabilities = {
          hasHeroCanvasOrVideo: Boolean(hasHeroMedia && (atRestPixelDeltaPct > 0.4 || atRestMutations.dissolvedBlockCount > 0)),
          hasTimedIntroDissolve: atRestMutations.dissolvedBlockCount > 0,
          hasPointerDragCarousel: hasPointerCarouselListener,
          hasModalOrDrawer: listenerTypes.has('click') && (candidateSelectors.includes('dialog') || candidateSelectors.some((s) => /menu|modal|dlg/i.test(s))),
          hasScrollLinkedRuntime: hasScrollListener || executedFunctionsDuringScroll.length > 0 || kinematics.parallaxPairCount > 0 || bidirectionalScroll.reversibleLayerCount > 0,
          hasBidirectionalReversibleScroll: bidirectionalScroll.reversibleLayerCount > 0,
          hasMultiPhasePinnedSection,
          hasVelocityReactiveInertia: bidirectionalScroll.velocityInertiaDetected,
          hasCleanUnnotchedPhotos: sceneGraph.occlusionAndStencils.cleanUnnotchedPhotoCount > 0 && sceneGraph.occlusionAndStencils.notchedPhotoCount === 0,
        };

        const alignmentsUsed = [...new Set(sceneGraph.sectionTopology.map((s) => s.alignment))];
        const replicationContract = {
          containerWidthStrategy: alignmentsUsed.includes('right-anchored-asymmetric') || alignmentsUsed.includes('left-anchored-asymmetric')
            ? 'asymmetric-mixed-spans'
            : (alignmentsUsed.every((a) => a === 'centered-editorial') ? 'centered-column' : 'editorial-full-bleed'),
          alignmentsPresent: alignmentsUsed,
          stencilRule: sceneGraph.occlusionAndStencils.heroMediaStencilCount > 0 || sceneGraph.occlusionAndStencils.monogramStencilGapCount > 0
            ? 'bg-canvas stencils allowed on hero cinema / 2D color monograms; foreground photographs stay un-notched rectangles'
            : 'clean un-notched media surfaces',
          l1BoxedCtasAllowed: sceneGraph.chromeRestraint.boxedCtaCount > 2,
          allowMultiPinRecommended: pinnedSectionCount >= 2 || hasMultiPhasePinnedSection,
          requiredInteractions: [
            inferredCapabilities.hasHeroCanvasOrVideo ? 'autonomous hero canvas/video motion at rest' : null,
            inferredCapabilities.hasTimedIntroDissolve ? 'timed Bauhaus overlay block dissolve' : null,
            inferredCapabilities.hasPointerDragCarousel ? 'pointer-drag horizontal carousel' : null,
            inferredCapabilities.hasScrollLinkedRuntime ? 'differential scroll parallax / scroll-driven runtime' : null,
            inferredCapabilities.hasBidirectionalReversibleScroll ? 'bidirectional DOWN/UP reversible scroll choreography' : null,
            inferredCapabilities.hasMultiPhasePinnedSection ? 'multi-phase sticky/tall section internal scrub transition' : null,
            inferredCapabilities.hasVelocityReactiveInertia ? 'scroll-velocity reactive tilt/inertia damping' : null,
            inferredCapabilities.hasModalOrDrawer ? 'accessible dialog/drawer modal trigger' : null,
          ].filter(Boolean),
        };

        const report = {
          schemaVersion: 'designflow-live-decompile-v1',
          targetUrl: pageUrl,
          cdpEndpoint: httpEndpoint,
          targetId,
          viewport: { width: effectiveVw, height: effectiveVh },
          preloaderAudit,
          temporalAtRest: {
            atRestPixelDeltaPct,
            dissolvedBlockCount: atRestMutations.dissolvedBlockCount,
            mutatedTransformCount: atRestMutations.mutatedTransformCount,
          },
          spatialSceneGraph: sceneGraph,
          scrollKinematics: kinematics,
          bidirectionalScroll,
          pinnedSectionCount,
          sectionPhaseProbes,
          reaRuntimeMechanics: {
            reaAvailable: Boolean(targetsRes.ok || pageRes.ok || execRes.ok),
            reaVersion: '6.7.0',
            targetDiscoveryOk: targetsRes.ok,
            pageInspectOk: pageRes.ok,
            executionObserveOk: execRes.ok,
            scriptCount: scripts.length,
            scripts: scripts.slice(0, 25),
            probedSelectors: candidateSelectors,
            listenerCount: interactiveListeners.length,
            interactiveListeners: interactiveListeners.slice(0, 60),
            executedFunctionCount: executedFunctionsDuringScroll.length,
            executedFunctionsDuringScroll,
          },
          inferredCapabilities,
          replicationContract,
          fullPageDesignGrammar,
          paths: {
            atRestT0Png,
            atRestT1Png,
            midScrollPng,
            fullPageUncutPng,
            phaseShotDirs: sectionPhaseProbes.filter((p) => p.phaseShots).map((p) => p.phaseShots),
          },
        };

        const jsonPath = path.join(outDir, 'live-reference-blueprint.json');
        fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2), 'utf8');

        const sheetPath = path.join(outDir, 'live-decompile-sheet.png');
        renderLiveDecompileSheet({ report, sheetPath, runChromeScreenshotFromHtml, fileToDataUri, escapeHtml });

        console.log(
          `[DECOMPILE-LIVE] stages=${sceneGraph.stageCount} | photos=${sceneGraph.occlusionAndStencils.cleanUnnotchedPhotoCount}(clean)/${sceneGraph.occlusionAndStencils.notchedPhotoCount}(notched) | parallaxPairs=${kinematics.parallaxPairCount} | listeners=${interactiveListeners.length} | reaExecFns=${executedFunctionsDuringScroll.length} | bidirRev=${bidirectionalScroll.reversibleLayerCount} | phaseSections=${pinnedSectionCount} | velInertia=${bidirectionalScroll.velocityInertiaDetected} -> ${sheetPath}`
        );
        return { ...report, jsonPath, sheetPath };
      }
    );

  if (cdpEndpointArg) {
    return await runInsideTarget(urlArg || null);
  }
  return await withStaticServer(urlArg, async (resolvedUrl) => await runInsideTarget(resolvedUrl));
}

function renderLiveDecompileSheet({ report, sheetPath, runChromeScreenshotFromHtml, fileToDataUri, escapeHtml }) {
  const ssg = report.spatialSceneGraph;
  const rea = report.reaRuntimeMechanics;
  const kin = report.scrollKinematics;

  const stageRows = ssg.sectionTopology
    .slice(0, 12)
    .map((st) => {
      const leftPct = Math.max(0, Math.min(95, st.xPct * 100));
      const widthPct = Math.max(5, Math.min(100 - leftPct, st.wPct * 100));
      const badges = [
        st.alignment,
        st.mediaProfile.canvasCount ? `canvas×${st.mediaProfile.canvasCount}` : '',
        st.mediaProfile.videoCount ? `video×${st.mediaProfile.videoCount}` : '',
        st.mediaProfile.imgCount ? `img×${st.mediaProfile.imgCount}` : '',
        st.mediaProfile.hasColorBlockGrid ? 'monogram-grid' : '',
      ]
        .filter(Boolean)
        .join(' · ');
      return `<div class="stage-row">
        <div class="stage-meta"><span>${escapeHtml(st.selectorHint)}</span><span>y=${st.topDocPx}px · h=${st.heightPx}px · ${Math.round(st.wPct * 100)}%w</span></div>
        <div class="bar-track"><div class="bar-fill" style="margin-left:${leftPct.toFixed(1)}%;width:${widthPct.toFixed(1)}%;"></div></div>
        <div class="stage-tags">${escapeHtml(badges)}</div>
      </div>`;
    })
    .join('');

  const listenerRows = rea.interactiveListeners.length
    ? rea.interactiveListeners
        .slice(0, 14)
        .map(
          (l) =>
            `<div class="l-row"><code>${escapeHtml(l.selector)}</code><span class="ev">${escapeHtml(l.type)}</span><span class="loc">${escapeHtml(path.basename(l.url || 'inline'))}:${l.lineNumber ?? '?'}</span></div>`
        )
        .join('')
    : '<div class="empty">No DOM listeners matched candidate selectors</div>';

  const execRows = rea.executedFunctionsDuringScroll.length
    ? rea.executedFunctionsDuringScroll
        .slice(0, 10)
        .map(
          (f) =>
            `<div class="l-row"><code>${escapeHtml(f.functionName)}</code><span class="ev">×${f.executionCount}</span><span class="loc">${escapeHtml(path.basename(f.url || 'script'))}</span></div>`
        )
        .join('')
    : '<div class="empty">No V8 execution entries recorded</div>';

  const capPills = Object.entries(report.inferredCapabilities)
    .map(([k, v]) => `<span class="cap ${v ? 'on' : 'off'}">${v ? '✓' : '·'} ${escapeHtml(k)}</span>`)
    .join('');

  const fp = report.fullPageDesignGrammar || null;
  const bandSwatches = fp?.surfaceProgression?.length
    ? fp.surfaceProgression
        .slice(0, 8)
        .map((b) => `<span class="band-chip"><i style="background:${escapeHtml(b.bgHex)};"></i>${escapeHtml(b.selectorHint)} · ${escapeHtml(b.bgHex)} · pad=${Math.round((b.paddingTopPx + b.paddingBottomPx) / 2)}px</span>`)
        .join('')
    : '';
  const grammarSummary = fp
    ? `<div class="panel" style="margin-bottom:12px;">
        <h3>Full-Page Design Grammar (Fonts · Hierarchy · Whitespace · Bands)</h3>
        <div class="stage-meta" style="margin-bottom:6px;">
          <span>Fonts: Display=${escapeHtml(fp.fontPairingPlan.displayFont)} | Nav=${escapeHtml(fp.fontPairingPlan.navFont)} | Body=${escapeHtml(fp.fontPairingPlan.bodyFont)} | Italic=${escapeHtml(fp.fontPairingPlan.italicFont)}</span>
          <span>Container≈${fp.whitespacePlan.maxContainerWidthPx}px · MedPadY=${fp.whitespacePlan.medianSectionPadY}px · Heading=${escapeHtml(fp.typographyHierarchy.sectionHeadingAlign)} · Caption=${escapeHtml(fp.typographyHierarchy.cardCaptionAlign)} (Roman/Italic=${fp.typographyHierarchy.hasRomanItalicCaptionPairing})</span>
        </div>
        <div class="caps">${bandSwatches}</div>
      </div>`
    : '';

  const activePhase = (report.sectionPhaseProbes || []).find((p) => p.hasInternalPhaseShift && p.phaseShots);
  const phaseStripHtml = activePhase
    ? `<div class="panel" style="margin-bottom:12px;">
        <h3>Internal Section Phase Scrubbing (${escapeHtml(activePhase.selectorHint)} · h=${activePhase.heightPx}px · sticky=${activePhase.hasStickyChild})</h3>
        <div class="shots" style="grid-template-columns:repeat(3,1fr);margin-bottom:0;">
          <div class="shot"><img src="${fileToDataUri(activePhase.phaseShots.entryPng)}" /><div class="shot-cap">PHASE 1 ENTRY (chars=${activePhase.entry.charSpanCount}, faded=${activePhase.entry.fadedNodeCount})</div></div>
          <div class="shot"><img src="${fileToDataUri(activePhase.phaseShots.midPng)}" /><div class="shot-cap">PHASE 2 MID-SCRUB (faded=${activePhase.mid.fadedNodeCount}, maxScale=${activePhase.mid.maxScale})</div></div>
          <div class="shot"><img src="${fileToDataUri(activePhase.phaseShots.latePng)}" /><div class="shot-cap">PHASE 3 LATE-SCRUB (faded=${activePhase.late.fadedNodeCount}, tr=${activePhase.late.transformedNodeCount})</div></div>
        </div>
      </div>`
    : '';

  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
    * { box-sizing:border-box; }
    body { margin:0; padding:22px 26px; background:#0D1017; color:#F3F4F6; font-family:-apple-system,"Segoe UI",sans-serif; }
    .hdr { display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #262C38; padding-bottom:10px; margin-bottom:14px; }
    .kpis { display:flex; gap:10px; font-family:Consolas,monospace; font-size:12px; color:#93C5FD; }
    .shots { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin-bottom:14px; }
    .shot { background:#141821; border:1px solid #262C38; border-radius:7px; padding:7px; }
    .shot img { width:100%; height:180px; object-fit:cover; object-position:top center; display:block; border-radius:4px; background:#fff; }
    .shot-cap { margin-top:5px; font-size:11px; color:#9CA3AF; font-family:Consolas,monospace; }
    .cols { display:grid; grid-template-columns:1.1fr 0.9fr; gap:14px; margin-bottom:12px; }
    .panel { background:#141821; border:1px solid #262C38; border-radius:8px; padding:12px; }
    h3 { margin:0 0 10px; font-size:12px; text-transform:uppercase; letter-spacing:0.06em; color:#93C5FD; }
    .stage-row { margin-bottom:8px; }
    .stage-meta { display:flex; justify-content:space-between; font-size:11px; font-family:Consolas,monospace; color:#E5E7EB; margin-bottom:3px; gap:12px; flex-wrap:wrap; }
    .bar-track { height:10px; background:#1F2937; border-radius:3px; overflow:hidden; }
    .bar-fill { height:100%; background:#3B82F6; border-radius:3px; }
    .stage-tags { font-size:10px; color:#9CA3AF; margin-top:2px; font-family:Consolas,monospace; }
    .l-row { display:grid; grid-template-columns:1.1fr 0.55fr 1fr; gap:6px; padding:4px 0; border-bottom:1px solid #1F2937; font-size:11px; font-family:Consolas,monospace; }
    .l-row code { color:#FDE68A; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .l-row .ev { color:#34D399; }
    .l-row .loc { color:#9CA3AF; text-align:right; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .caps { display:flex; flex-wrap:wrap; gap:8px; margin-top:10px; }
    .cap { padding:4px 9px; border-radius:5px; font-size:11px; font-family:Consolas,monospace; }
    .cap.on { background:#10221C; border:1px solid #10B981; color:#6EE7B7; }
    .cap.off { background:#181C26; border:1px solid #374151; color:#6B7280; }
    .band-chip { display:inline-flex; align-items:center; gap:6px; padding:4px 8px; border-radius:5px; background:#181C26; border:1px solid #2D3546; font-size:11px; font-family:Consolas,monospace; color:#E5E7EB; }
    .band-chip i { width:10px; height:10px; border-radius:2px; border:1px solid rgba(255,255,255,0.25); display:inline-block; }
    .empty { font-size:11px; color:#6B7280; padding:6px 0; }
  </style></head><body>
    <div class="hdr">
      <div>
        <div style="font-size:11px;color:#9CA3AF;letter-spacing:0.06em;">DESIGNFLOW v0.15.0 · REA × CDP BIDIRECTIONAL + MULTI-PHASE LIVE DECOMPILER</div>
        <div style="font-size:15px;font-weight:600;margin-top:2px;">${escapeHtml(report.targetUrl)}</div>
      </div>
      <div class="kpis">
        <span>REA=${rea.reaAvailable ? 'OK' : 'OFF'}</span>
        <span>Stages=${ssg.stageCount}</span>
        <span>CleanPhotos=${ssg.occlusionAndStencils.cleanUnnotchedPhotoCount}/${ssg.occlusionAndStencils.notchedPhotoCount}</span>
        <span>ParallaxPairs=${kin.parallaxPairCount}</span>
        <span>BidirRev=${report.bidirectionalScroll?.reversibleLayerCount ?? 0}</span>
        <span>PhasePins=${report.pinnedSectionCount ?? 0}</span>
        <span>VelInertia=${report.bidirectionalScroll?.velocityInertiaDetected ? 'YES' : 'NO'}</span>
      </div>
    </div>
    <div class="shots">
      <div class="shot"><img src="${fileToDataUri(report.paths.atRestT0Png)}" /><div class="shot-cap">AT REST t=0ms</div></div>
      <div class="shot"><img src="${fileToDataUri(report.paths.atRestT1Png)}" /><div class="shot-cap">AT REST t=1350ms (delta=${report.temporalAtRest.atRestPixelDeltaPct}%, dissolved=${report.temporalAtRest.dissolvedBlockCount})</div></div>
      <div class="shot"><img src="${fileToDataUri(report.paths.midScrollPng)}" /><div class="shot-cap">MID-SCROLL KINEMATICS (lag=${kin.laggingParallaxBgCount}, accel=${kin.acceleratedForegroundCount})</div></div>
      ${report.paths.fullPageUncutPng ? `<div class="shot"><img src="${fileToDataUri(report.paths.fullPageUncutPng)}" style="object-fit:contain;background:#11151C;" /><div class="shot-cap">FULL-PAGE UNCUT (${ssg.docHeight}px)</div></div>` : ''}
    </div>
    ${phaseStripHtml}
    ${grammarSummary}
    <div class="cols">
      <div class="panel"><h3>Spatial Scene Graph & Alignment Topology</h3>${stageRows}</div>
      <div class="panel">
        <h3>REA Event Listeners (DOMDebugger)</h3>${listenerRows}
        <h3 style="margin-top:12px;">REA Executed Functions During Scroll (V8 Coverage)</h3>${execRows}
      </div>
    </div>
    <div class="caps">${capPills}</div>
  </body></html>`;

  runChromeScreenshotFromHtml(html, sheetPath, { width: 1600, height: 1180, virtualTimeMs: 1800 });
}
