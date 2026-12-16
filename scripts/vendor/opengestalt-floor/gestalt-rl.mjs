#!/usr/bin/env node
/**
 * Gestalt-RL v4.8 — Adaptive Platform-UX, Universal Multi-Format, Taste Canvas & Multi-Critic Closed-Loop Design Harness
 * Zero external npm dependencies (Node 20+ & headless Chrome/Edge CDP + <canvas> + live DOM).
 * Supports HTML, React (.jsx/.tsx), Multi-Section Websites (--full-page / --urls), Motion (--audit-motion),
 * Presentation Decks & Brand Guidelines (v4.6), Executable Taste Canvas Extraction & Rollout Injection (v4.7),
 * and Prompt-Conditioned Adaptive Platform-UX Rubrics & Visceral/UX/Domain-Craft Critic Gating (v4.8).
 *
 * Commands:
 *   node gestalt-rl.mjs --probe-env [--cwd <dir>] [--out <env.json>] [--offline] [--no-smoke]
 *   node gestalt-rl.mjs --install-skills [--source <skillsDir>] [--targets <dir1,dir2>] [--anchors-dir <human-pro-dir>] [--copy] [--force] [--dry-run]
 *   node gestalt-rl.mjs --gen-image --prompt "<brief>" --out <asset.png> [--size 1536x1024] [--provider auto] [--model <id>] [--cwd <dir>]
 *   node gestalt-rl.mjs --validate-spec <specFileOrDir> [--scope <rl-config.json>] [--taste-canvas <dir|index.html>] [--select-top <N>] [--out <spec-report.json>]
 *   node gestalt-rl.mjs --taste-canvas <dir|index.html> [--format json|prompt] [--out <file>]
 *   node gestalt-rl.mjs --check-code <file1|dir> [file2 ...] [--scope <rl-config.json>]
 *   node gestalt-rl.mjs --render <variantsDir> --out <rendersDir> [--size WxH] [--multi-view] [--full-page] [--urls <u1> ...] [--mobile-size 390x844]
 *   node gestalt-rl.mjs --audit-dom <variantsDir> --out <dom-audit.json> [--scope <rl-config.json>] [--urls <u1> ...]
 *   node gestalt-rl.mjs --audit-motion <variantsDir> --out <motion-audit.json> [--strips-dir <rendersDir>] [--frames 4] [--duration-ms 1500] [--urls <u1> ...]
 *   node gestalt-rl.mjs --score <rendersDir> [--dom <dom-audit.json>] [--motion <motion-audit.json>] [--cwd <dir>] --out <score.json>
 *   node gestalt-rl.mjs --blind <rendersDir> --out <blindDir> [--anchors <human1.png> ...] [--prefix B]
 *   node gestalt-rl.mjs --unblind <blind-map.json> --batches <b1.json> [...] [--critic-model <name>] --out <critic.json>
 *   node gestalt-rl.mjs --advantage <score.json> [--critic <c1.json> ...] [--critics <c1.json> <c2.json> ...] [--dom <dom-audit.json>] [--motion <motion-audit.json>] [--variants <variantsDir>] --renders <rendersDir> --out <epochDir> [--history rl-history.json] [--epoch 0]
 *   node gestalt-rl.mjs --squint <rendersDir | images...> --out <squint.png>
 *   node gestalt-rl.mjs --distill <runDir> [--playbook <playbook.json>] [--trajectories <trajectories.jsonl>] [--domain <domain>]
 *   node gestalt-rl.mjs --export-swiftui <design.html|taste-canvas|tokens.json> [--name <TypeName>] [--forgekit] [--appearance auto|dark|light] [--format swift|json] [--out <Tokens.swift>]
 *   node gestalt-rl.mjs --compare-native --prototype <proto.png> --native <sim.png> [--out <report.json>] [--diff-out <diff.png>] [--min-score 65] [--max-palette-delta 45] [--no-ignore-safe-areas] [--strict]
 *   node gestalt-rl.mjs --portfolio-guard --candidate <png-or-dir> --portfolio <dir> [--kind auto|icon|screenshot] [--exclude <slug1,slug2>] [--min-dhash-dist 6] [--min-palette-dist 14] [--max-edge-sim 0.82] [--top 5] [--max-per-app 3] [--out <report.json>] [--strict]
 *   node gestalt-rl.mjs --portfolio-map <portfolioDir> [--kind both|icon|screenshot] [--exclude <slug1,slug2>] [--format json|prompt] [--out <portfolio-map.json>]
 *   node gestalt-rl.mjs --audit-icon <icon.png|dir> [--portfolio <dir> --exclude <slug>] [--out <icon-audit.json>] [--out-sheet <icon-audit-sheet.png>] [--strict]
 *   node gestalt-rl.mjs --eval-epoch <epochDir> [--scope <rl-config.json>] [--profile auto|<evalProfile>] [--size WxH] [--multi-view] [--full-page] [--mobile-size 390x844] [--portfolio <dir> --exclude <slug>] [--skip-render] [--skip-dom] [--skip-slop-gate] [--skip-checkpoint] [--out <epoch-report.json>] [--strict]
 */

import fs from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import dns from 'node:dns';
import { BlockList, isIP } from 'node:net';
import https from 'node:https';
import Module from 'node:module';
import { pathToFileURL } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';

const argv = process.argv.slice(2);
const ANCHOR_PATH = path.join(import.meta.dirname, 'human-pro-anchor.json');
const ANCHOR = JSON.parse(fs.readFileSync(ANCHOR_PATH, 'utf8'));

function getFlag(name, fallback = null) {
  const inline = argv.find((arg) => arg.startsWith(name + '='));
  if (inline !== undefined) return inline.slice(name.length + 1);
  const idx = argv.indexOf(name);
  if (idx === -1 || idx + 1 >= argv.length || argv[idx + 1].startsWith('--')) return fallback;
  return argv[idx + 1];
}

function getMultiValues(flagName) {
  const idx = argv.indexOf(flagName);
  if (idx === -1) return [];
  const out = [];
  for (let i = idx + 1; i < argv.length; i++) {
    if (argv[i].startsWith('--')) break;
    out.push(argv[i]);
  }
  return out;
}

function findAllBrowsers() {
  const homes = getCandidateHomes();
  const localApp = process.env.LOCALAPPDATA || '';
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
  ].filter(Boolean);

  // Also check Playwright-managed Chromium caches without requiring playwright npm pkg
  const pwRoots = [...new Set([
    localApp ? path.join(localApp, 'ms-playwright') : '',
    ...homes.flatMap((h) => [
      path.join(h, '.cache', 'ms-playwright'),
      path.join(h, 'Library', 'Caches', 'ms-playwright'),
    ]),
  ].filter((d) => d && fs.existsSync(d)))];
  for (const root of pwRoots) {
    try {
      for (const e of fs.readdirSync(root, { withFileTypes: true })) {
        if (!e.isDirectory() || !/^chromium/i.test(e.name)) continue;
        for (const sub of [
          path.join(root, e.name, 'chrome-win', 'chrome.exe'),
          path.join(root, e.name, 'chrome-win64', 'chrome.exe'),
          path.join(root, e.name, 'chrome-linux', 'chrome'),
          path.join(root, e.name, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
          path.join(root, e.name, 'chrome-mac-arm64', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
        ]) {
          candidates.push(sub);
        }
      }
    } catch {}
  }

  const seen = new Set();
  const found = [];
  for (const c of candidates) {
    const resolved = path.resolve(c);
    if (!seen.has(resolved) && fs.existsSync(resolved)) {
      seen.add(resolved);
      found.push(resolved);
    }
  }
  return found;
}

function findBrowser() {
  const found = findAllBrowsers();
  if (found.length) return found[0];
  throw new Error('Headless Chrome/Edge/Chromium binary not found. Set CHROME_PATH env variable.');
}

const CHROME_HEADLESS_BASE_ARGS = [
  '--headless=new',
  '--no-sandbox',
  '--disable-dev-shm-usage',
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check',
  '--password-store=basic',
  '--use-mock-keychain',
  ...(os.platform() === 'linux' ? ['--ozone-platform=headless'] : []),
];

function killBrowserProc(proc) {
  if (!proc) return;
  if (os.platform() !== 'win32' && proc.pid) {
    try { process.kill(-proc.pid, 'SIGKILL'); return; } catch {}
  }
  try { proc.kill('SIGKILL'); } catch {}
}

function walkFiles(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  const walk = (curr) => {
    for (const e of fs.readdirSync(curr, { withFileTypes: true })) {
      if (e.isDirectory() && (e.name === '.gestalt-build' || e.name === '.ceiling' || e.name === 'node_modules' || e.name === '.git')) continue;
      const full = path.join(curr, e.name);
      if (e.isDirectory()) walk(full);
      else if (exts.includes(path.extname(e.name).toLowerCase())) out.push(full);
    }
  };
  walk(dir);
  return out.sort();
}

// ---------------------------------------------------------------------------
// Zero-Dependency JSX/TSX -> Browser React Wrapper Compiler (.jsx / .tsx)
// ---------------------------------------------------------------------------
function jsxToCreateElement(input) {
  let i = 0;
  const n = input.length;

  function canStartJsx(prevSig) {
    if (!prevSig) return true;
    if ('=([{:?,!&|;>+-*%~^'.includes(prevSig)) return true;
    return false;
  }

  function lastKeywordBefore(pos) {
    let j = pos - 1;
    while (j >= 0 && /\s/.test(input[j])) j--;
    let end = j + 1;
    while (j >= 0 && /[A-Za-z0-9_$]/.test(input[j])) j--;
    return input.slice(j + 1, end);
  }

  function parseJsExpr(stopChars) {
    let out = '';
    let depthBrace = 0, depthParen = 0, depthBracket = 0;
    let prevNonWs = '';
    while (i < n) {
      const ch = input[i];
      if (depthBrace === 0 && depthParen === 0 && depthBracket === 0 && stopChars.includes(ch)) break;
      if (ch === '"' || ch === "'" || ch === '`') {
        out += readString(ch);
        prevNonWs = ch;
        continue;
      }
      if (ch === '/' && input[i + 1] === '/') {
        const nl = input.indexOf('\n', i);
        const chunk = nl === -1 ? input.slice(i) : input.slice(i, nl + 1);
        out += chunk;
        i += chunk.length;
        continue;
      }
      if (ch === '/' && input[i + 1] === '*') {
        const endC = input.indexOf('*/', i + 2);
        const chunk = endC === -1 ? input.slice(i) : input.slice(i, endC + 2);
        out += chunk;
        i += chunk.length;
        continue;
      }
      if (ch === '<') {
        const kw = lastKeywordBefore(i);
        const isJsxPos = canStartJsx(prevNonWs) || ['return', 'case', 'throw', 'yield', 'else'].includes(kw);
        const nextCh = input[i + 1] || '';
        if (isJsxPos && (nextCh === '>' || /[A-Za-z_$]/.test(nextCh))) {
          const jsxCall = tryParseJsxElement();
          if (jsxCall !== null) {
            out += jsxCall;
            prevNonWs = ')';
            continue;
          }
        }
      }
      if (ch === '{') depthBrace++;
      else if (ch === '}') depthBrace--;
      else if (ch === '(') depthParen++;
      else if (ch === ')') depthParen--;
      else if (ch === '[') depthBracket++;
      else if (ch === ']') depthBracket--;
      out += ch;
      if (!/\s/.test(ch)) prevNonWs = ch;
      i++;
    }
    return out;
  }

  function readString(quote) {
    let out = quote;
    i++;
    while (i < n) {
      const c = input[i];
      if (c === '\\') {
        out += c + (input[i + 1] || '');
        i += 2;
        continue;
      }
      if (quote === '`' && c === '$' && input[i + 1] === '{') {
        out += '${';
        i += 2;
        out += parseJsExpr(['}']);
        if (input[i] === '}') { out += '}'; i++; }
        continue;
      }
      out += c;
      i++;
      if (c === quote) break;
    }
    return out;
  }

  function skipWs() {
    while (i < n && /\s/.test(input[i])) i++;
  }

  function readTagName() {
    const start = i;
    while (i < n && /[A-Za-z0-9_$.-]/.test(input[i])) i++;
    return input.slice(start, i);
  }

  function tryParseJsxElement() {
    const saved = i;
    if (input[i] !== '<') return null;
    i++; // consume '<'
    let isFragment = false;
    let tagName = '';
    if (input[i] === '>') {
      isFragment = true;
      i++; // consume '>'
    } else {
      tagName = readTagName();
      if (!tagName) { i = saved; return null; }
    }

    const propsParts = [];
    let selfClosing = false;

    if (!isFragment) {
      while (i < n) {
        skipWs();
        if (input[i] === '/' && input[i + 1] === '>') {
          selfClosing = true;
          i += 2;
          break;
        }
        if (input[i] === '>') {
          i++;
          break;
        }
        if (input[i] === '{' && input.slice(i, i + 4) === '{...') {
          i += 4;
          const spExpr = parseJsExpr(['}']);
          if (input[i] === '}') i++;
          propsParts.push(`...(${spExpr})`);
          continue;
        }
        const attrStart = i;
        while (i < n && /[A-Za-z0-9_:-]/.test(input[i])) i++;
        const attrName = input.slice(attrStart, i);
        if (!attrName) { i = saved; return null; }
        skipWs();
        let attrVal = 'true';
        if (input[i] === '=') {
          i++;
          skipWs();
          if (input[i] === '"' || input[i] === "'") {
            attrVal = readString(input[i]);
          } else if (input[i] === '{') {
            i++;
            attrVal = parseJsExpr(['}']).trim() || 'undefined';
            if (input[i] === '}') i++;
          } else {
            i = saved;
            return null;
          }
        }
        propsParts.push(`${JSON.stringify(attrName)}: ${attrVal}`);
      }
    }

    const tagExpr = isFragment ? 'React.Fragment' : (/^[A-Z]/.test(tagName) ? tagName : JSON.stringify(tagName));
    const propsExpr = propsParts.length ? `{ ${propsParts.join(', ')} }` : 'null';
    if (selfClosing) return `React.createElement(${tagExpr}, ${propsExpr})`;

    const JSX_ENTITIES = {
      nbsp: '\u00A0', middot: '\u00B7', mdash: '\u2014', ndash: '\u2013',
      bull: '\u2022', deg: '\u00B0', times: '\u00D7', plusmn: '\u00B1',
      hellip: '\u2026', rarr: '\u2192', larr: '\u2190', uarr: '\u2191', darr: '\u2193',
      copy: '\u00A9', reg: '\u00AE', trade: '\u2122',
      amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
    };
    const decodeJsxEntities = (str) => str.replace(/&(?:#x([0-9a-fA-F]+)|#(\d+)|([A-Za-z0-9]+));/g, (m, hex, dec, named) => {
      if (hex) return String.fromCodePoint(parseInt(hex, 16));
      if (dec) return String.fromCodePoint(parseInt(dec, 10));
      return Object.prototype.hasOwnProperty.call(JSX_ENTITIES, named) ? JSX_ENTITIES[named] : m;
    });
    const children = [];
    let textStart = i;
    const flushText = (endIdx) => {
      const raw = input.slice(textStart, endIdx);
      if (!raw) return;
      const cleaned = raw.includes('\n')
        ? raw.split(/\r?\n/).map((ln, idx, arr) => {
            let s = ln;
            if (idx > 0) s = s.replace(/^\s+/, '');
            if (idx < arr.length - 1) s = s.replace(/\s+$/, '');
            return s;
          }).filter(Boolean).join(' ')
        : raw;
      if (cleaned) children.push(JSON.stringify(decodeJsxEntities(cleaned)));
    };

    while (i < n) {
      if (input[i] === '<' && input[i + 1] === '/') {
        flushText(i);
        i += 2;
        const closeTag = readTagName();
        skipWs();
        if (input[i] === '>') i++;
        break;
      }
      if (input[i] === '<' && (input[i + 1] === '>' || /[A-Za-z_$]/.test(input[i + 1] || ''))) {
        flushText(i);
        const childEl = tryParseJsxElement();
        if (childEl !== null) {
          children.push(childEl);
          textStart = i;
          continue;
        }
      }
      if (input[i] === '{') {
        flushText(i);
        i++;
        const expr = parseJsExpr(['}']).trim();
        if (input[i] === '}') i++;
        if (expr && !/^\/\*[\s\S]*\*\/$/.test(expr)) children.push(expr);
        textStart = i;
        continue;
      }
      i++;
    }

    return children.length
      ? `React.createElement(${tagExpr}, ${propsExpr}, ${children.join(', ')})`
      : `React.createElement(${tagExpr}, ${propsExpr})`;
  }

  return parseJsExpr([]);
}

function compileReactFileToHtml(reactPath, buildDir, variantsRoot) {
  const rawSrc = fs.readFileSync(reactPath, 'utf8');
  const dirOfFile = path.dirname(reactPath);
  const inlineCssChunks = [];

  // Inline local CSS imports & strip module imports cleanly
  let code = rawSrc.replace(/^\s*import\s+["']([^"']+\.css)["']\s*;?\s*$/gm, (_, cssRel) => {
    const cssAbs = path.resolve(dirOfFile, cssRel);
    if (fs.existsSync(cssAbs)) inlineCssChunks.push(fs.readFileSync(cssAbs, 'utf8'));
    return '';
  });

  code = code
    .replace(/^\s*import\s+type\s+[^\n;]+;?\s*$/gm, '')
    .replace(/^\s*import\s+[^\n;]+from\s+["'][^"']+["']\s*;?\s*$/gm, '');

  let defaultCompName = null;
  code = code.replace(/\bexport\s+default\s+function\s+([A-Za-z0-9_$]+)/g, (_, fnName) => {
    defaultCompName = fnName;
    return `function ${fnName}`;
  });
  code = code.replace(/\bexport\s+default\s+([A-Za-z0-9_$]+)\s*;?/g, (_, idName) => {
    defaultCompName = idName;
    return '';
  });
  code = code.replace(/\bexport\s+(?=(?:const|let|var|function|class|interface|type)\b)/g, '');

  // Step 1: Convert JSX -> React.createElement(...)
  let jsCode = jsxToCreateElement(code);

  // Step 2: Strip TypeScript annotations via Node 22.6+/24 built-in stripTypeScriptTypes
  if (typeof Module.stripTypeScriptTypes === 'function') {
    jsCode = Module.stripTypeScriptTypes(jsCode);
  }

  if (!defaultCompName) {
    const m = /\bfunction\s+([A-Z][A-Za-z0-9_$]*)\s*\(/.exec(jsCode) || /\bconst\s+([A-Z][A-Za-z0-9_$]*)\s*=/.exec(jsCode);
    defaultCompName = m ? m[1] : 'App';
  }

  const sizeHintMatch = /@gestalt-size\s+(\d+x\d+)|data-gestalt-size\s*=\s*["'](\d+x\d+)["']/i.exec(rawSrc);
  const sizeAttr = sizeHintMatch ? (sizeHintMatch[1] || sizeHintMatch[2]) : '1440x900';
  const relFromBuildToRoot = path.relative(buildDir, variantsRoot).replace(/\\/g, '/') || '..';

  const html = `<!doctype html>
<html lang="ko" data-gestalt-size="${sizeAttr}" data-gestalt-multiview="true" data-gestalt-source="react">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <base href="${relFromBuildToRoot.endsWith('/') ? relFromBuildToRoot : relFromBuildToRoot + '/'}">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; width: 100%; min-height: 100%; word-break: keep-all; -webkit-font-smoothing: antialiased; }
    ${inlineCssChunks.join('\n')}
  </style>
</head>
<body>
  <div id="root"></div>
  <script>
    // Zero-Dependency Offline-Capable React 19 Compatible Hooks Runtime
    (function() {
      const UNITLESS = new Set(['opacity','zIndex','fontWeight','lineHeight','flex','flexGrow','flexShrink','order','gridColumn','gridRow','aspectRatio','fillOpacity','strokeOpacity','strokeWidth']);
      const SVG_TAGS = new Set(['svg','path','circle','ellipse','rect','line','polyline','polygon','g','defs','linearGradient','radialGradient','stop','text','tspan','clipPath','mask','pattern']);
      const SVG_CAMEL_KEEP = new Set(['viewBox','preserveAspectRatio','gradientUnits','gradientTransform','patternUnits','clipPathUnits','spreadMethod']);

      let hooks = [];
      let hookIdx = 0;
      let pendingEffects = [];
      let renderScheduled = false;
      let rootComp = null;
      let rootContainer = null;

      function scheduleRender() {
        if (renderScheduled) return;
        renderScheduled = true;
        Promise.resolve().then(() => {
          renderScheduled = false;
          renderRoot();
        });
      }

      const React = {
        Fragment: Symbol('Fragment'),
        createElement(type, props, ...children) {
          const flat = [];
          const pushChild = (c) => {
            if (Array.isArray(c)) c.forEach(pushChild);
            else if (c !== null && c !== undefined && c !== false && c !== true) flat.push(c);
          };
          children.forEach(pushChild);
          return { type, props: { ...(props || {}), children: flat.length <= 1 ? flat[0] : flat }, _children: flat };
        },
        useState(init) {
          const idx = hookIdx++;
          if (hooks[idx] === undefined) hooks[idx] = typeof init === 'function' ? init() : init;
          const setState = (next) => {
            const val = typeof next === 'function' ? next(hooks[idx]) : next;
            if (!Object.is(val, hooks[idx])) {
              hooks[idx] = val;
              scheduleRender();
            }
          };
          return [hooks[idx], setState];
        },
        useRef(init) {
          const idx = hookIdx++;
          if (hooks[idx] === undefined) hooks[idx] = { current: init };
          return hooks[idx];
        },
        useMemo(fn, deps) {
          const idx = hookIdx++;
          const prev = hooks[idx];
          const changed = !prev || !deps || deps.some((d, i) => !Object.is(d, prev.deps[i]));
          if (changed) hooks[idx] = { val: fn(), deps };
          return hooks[idx].val;
        },
        useCallback(fn, deps) {
          return React.useMemo(() => fn, deps);
        },
        useEffect(fn, deps) {
          const idx = hookIdx++;
          const prev = hooks[idx];
          const changed = !prev || !deps || deps.some((d, i) => !Object.is(d, prev.deps[i]));
          if (changed) {
            pendingEffects.push(() => {
              if (prev && typeof prev.cleanup === 'function') prev.cleanup();
              const cleanup = fn();
              hooks[idx] = { deps, cleanup };
            });
          }
        }
      };

      function buildDom(vnode, inSvg) {
        if (vnode === null || vnode === undefined || typeof vnode === 'boolean') return document.createTextNode('');
        if (typeof vnode === 'string' || typeof vnode === 'number') return document.createTextNode(String(vnode));
        if (Array.isArray(vnode)) {
          const frag = document.createDocumentFragment();
          vnode.forEach((c) => frag.appendChild(buildDom(c, inSvg)));
          return frag;
        }
        if (vnode.type === React.Fragment) {
          const frag = document.createDocumentFragment();
          (vnode._children || []).forEach((c) => frag.appendChild(buildDom(c, inSvg)));
          return frag;
        }
        if (typeof vnode.type === 'function') {
          const rendered = vnode.type(vnode.props || {});
          return buildDom(rendered, inSvg);
        }
        const tag = String(vnode.type);
        const isSvg = inSvg || SVG_TAGS.has(tag);
        const el = isSvg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
        const props = vnode.props || {};
        for (const [k, v] of Object.entries(props)) {
          if (k === 'children' || k === 'key' || v === undefined || v === null || v === false) continue;
          if (k === 'ref' && typeof v === 'object') { v.current = el; continue; }
          if (k === 'dangerouslySetInnerHTML' && v && v.__html != null) { el.innerHTML = v.__html; continue; }
          if (k === 'style' && typeof v === 'object') {
            for (const [sk, sv] of Object.entries(v)) {
              if (sv == null) continue;
              el.style[sk] = (typeof sv === 'number' && sv !== 0 && !UNITLESS.has(sk)) ? sv + 'px' : String(sv);
            }
            continue;
          }
          if (/^on[A-Z]/.test(k) && typeof v === 'function') {
            const evName = k.slice(2).toLowerCase();
            el.addEventListener(evName === 'doubleclick' ? 'dblclick' : evName, v);
            continue;
          }
          const attr = k === 'className' ? 'class' : k === 'htmlFor' ? 'for' : (isSvg && !SVG_CAMEL_KEEP.has(k) ? k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()) : k);
          el.setAttribute(attr, v === true ? '' : String(v));
        }
        if (!props.dangerouslySetInnerHTML) {
          (vnode._children || []).forEach((c) => el.appendChild(buildDom(c, isSvg)));
        }
        return el;
      }

      function renderRoot() {
        if (!rootComp || !rootContainer) return;
        hookIdx = 0;
        pendingEffects = [];
        const tree = React.createElement(rootComp, {});
        const dom = buildDom(tree, false);
        rootContainer.replaceChildren(dom);
        const effs = pendingEffects.slice();
        pendingEffects = [];
        effs.forEach((f) => f());
      }

      window.React = React;
      window.__mountGestaltReact = function(Comp, container) {
        rootComp = Comp;
        rootContainer = container;
        renderRoot();
      };
    })();
  </script>
  <script>
    const { useState, useEffect, useMemo, useRef, useCallback, Fragment } = window.React;
    ${jsCode}
    window.__mountGestaltReact(${defaultCompName}, document.getElementById('root'));
  </script>
</body>
</html>`;

  fs.mkdirSync(buildDir, { recursive: true });
  const relId = path.relative(variantsRoot, reactPath).replace(/\\/g, '/').replace(/\.(jsx|tsx)$/i, '').replace(/\//g, '__');
  const outHtmlPath = path.join(buildDir, `${relId}.html`);
  fs.writeFileSync(outHtmlPath, html, 'utf8');
  return { id: relId, htmlPath: outHtmlPath, sourcePath: reactPath, format: path.extname(reactPath).slice(1).toLowerCase() };
}

function prepareVariantTargets(variantsDir, extraUrls = []) {
  const targets = [];
  if (variantsDir && fs.existsSync(variantsDir)) {
    const htmls = walkFiles(variantsDir, ['.html', '.htm']);
    for (const f of htmls) {
      const rel = path.relative(variantsDir, f).replace(/\\/g, '/');
      const id = rel.replace(/\.(html|htm)$/i, '').replace(/\//g, '__');
      targets.push({ id, format: 'html', sourcePath: f, htmlPath: f, relPath: rel, url: null });
    }
    const reacts = walkFiles(variantsDir, ['.jsx', '.tsx']);
    if (reacts.length) {
      const buildDir = path.join(variantsDir, '.gestalt-build');
      for (const rf of reacts) {
        const compiled = compileReactFileToHtml(rf, buildDir, variantsDir);
        const rel = path.relative(variantsDir, compiled.htmlPath).replace(/\\/g, '/');
        targets.push({ id: compiled.id, format: compiled.format, sourcePath: rf, htmlPath: compiled.htmlPath, relPath: rel, url: null });
      }
    }
    const urlsJsonPath = path.join(variantsDir, 'urls.json');
    if (fs.existsSync(urlsJsonPath)) {
      const list = readJsonClean(urlsJsonPath);
      for (const item of Array.isArray(list) ? list : (list.urls || [])) {
        if (typeof item === 'string') {
          const slug = item.replace(/^https?:\/\//, '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_|_$/g, '');
          targets.push({ id: slug, format: 'url', sourcePath: item, htmlPath: null, relPath: null, url: item });
        } else if (item && item.url) {
          targets.push({ id: item.id || 'live_url', format: item.format || 'url', sourcePath: item.url, htmlPath: null, relPath: null, url: item.url });
        }
      }
    }
  }
  extraUrls.forEach((u, idx) => {
    const slug = u.replace(/^https?:\/\//, '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_|_$/g, '') || `url_${idx + 1}`;
    targets.push({ id: slug, format: 'url', sourcePath: u, htmlPath: null, relPath: null, url: u });
  });
  return targets;
}

function readJsonClean(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const gauss = (v, center, sigma) => Math.exp(-0.5 * ((v - center) / sigma) ** 2);

function detectHtmlSize(htmlPath, forcedSize) {
  if (forcedSize) {
    const m = /^(\d+)x(\d+)$/i.exec(forcedSize.trim());
    if (!m) throw new Error(`Invalid --size "${forcedSize}", expected WxH`);
    return { width: Number(m[1]), height: Number(m[2]) };
  }
  const src = fs.readFileSync(htmlPath, 'utf8').slice(0, 4000);
  const d = /data-gestalt-size\s*=\s*["'](\d+)\s*x\s*(\d+)["']/i.exec(src);
  if (d) return { width: Number(d[1]), height: Number(d[2]) };
  const vw = /<meta[^>]+viewport[^>]+width\s*=\s*(\d+)/i.exec(src);
  const vh = /<meta[^>]+viewport[^>]+height\s*=\s*(\d+)/i.exec(src);
  if (vw && vh) return { width: Number(vw[1]), height: Number(vh[1]) };
  return { width: 1280, height: 900 };
}

function screenshotHtml(browser, htmlPath, pngPath, width, height, waitMs = 5000, attempt = 0) {
  fs.mkdirSync(path.dirname(pngPath), { recursive: true });
  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'gestalt-shot-'));
  const fileUrl = pathToFileURL(path.resolve(htmlPath)).href;
  try {
    const res = spawnSync(
      browser,
      [
        ...CHROME_HEADLESS_BASE_ARGS,
        `--user-data-dir=${tmpProfile}`,
        `--window-size=${width},${height}`,
        '--force-device-scale-factor=1',
        '--hide-scrollbars',
        `--virtual-time-budget=${waitMs}`,
        `--screenshot=${path.resolve(pngPath)}`,
        fileUrl,
      ],
      { encoding: 'utf8', timeout: 40000 }
    );
    if (res.status !== 0 || !fs.existsSync(pngPath)) {
      throw new Error(`Chrome screenshot failed for ${htmlPath}: ${res.stderr || 'unknown'}`);
    }
    const sz = fs.statSync(pngPath).size;
    if (attempt === 0 && width >= 800 && sz < 10000) {
      return screenshotHtml(browser, htmlPath, pngPath, width, height, Math.max(waitMs + 4000, 9000), 1);
    }
  } finally {
    try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch {}
  }
}

async function runChromeCanvasJob(browser, workerHtml, fileMap = {}, timeoutMs = 55000) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let proc = null;
    const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'gestalt-canvas-'));
    const server = http.createServer((req, res) => {
      const u = (req.url || '/').split('?')[0];
      if (u === '/' || u === '/worker.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(workerHtml);
      }
      if ((u === '/done' || u === '/fail') && req.method === 'POST') {
        const ch = [];
        req.on('data', (c) => ch.push(c));
        req.on('end', () => {
          res.writeHead(200, { Connection: 'close' });
          res.end('ok');
          if (!settled) {
            settled = true;
            cleanup();
            const txt = Buffer.concat(ch).toString('utf8');
            if (u === '/fail') reject(new Error(txt));
            else {
              try { resolve(JSON.parse(txt)); } catch (e) { reject(e); }
            }
          }
        });
        return;
      }
      const mapped = fileMap[decodeURIComponent(u)];
      if (mapped && fs.existsSync(mapped)) {
        const ext = path.extname(mapped).toLowerCase();
        const mime = ext === '.png' ? 'image/png' : (ext === '.jpg' || ext === '.jpeg') ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'application/octet-stream';
        res.writeHead(200, { 'Content-Type': mime });
        return fs.createReadStream(mapped).pipe(res);
      }
      res.writeHead(404);
      res.end();
    });

    let timer = null;
    const cleanup = () => {
      if (timer) clearTimeout(timer);
      killBrowserProc(proc);
      try { server.closeAllConnections?.(); server.close(); } catch {}
      setTimeout(() => { try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch {} }, 300);
    };

    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      timer = setTimeout(() => {
        if (!settled) { settled = true; cleanup(); reject(new Error(`Canvas worker timed out after ${timeoutMs}ms`)); }
      }, timeoutMs);
      proc = spawn(
        browser,
        [
          ...CHROME_HEADLESS_BASE_ARGS,
          '--no-proxy-server',
          `--user-data-dir=${tmpProfile}`,
          '--virtual-time-budget=20000',
          '--dump-dom',
          `http://127.0.0.1:${port}/worker.html`,
        ],
        { stdio: ['ignore', 'ignore', 'pipe'], detached: os.platform() !== 'win32' }
      );
      proc.stderr.unref?.();
      proc.unref?.();
      let stderr = '';
      proc.stderr.on('data', (d) => { stderr += d.toString(); });
      proc.on('exit', (code) => {
        if (!settled) { settled = true; cleanup(); reject(new Error(`Chrome exited (${code}) before /done: ${stderr.slice(0, 300)}`)); }
      });
    });
  });
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const map = {
    '.html': 'text/html; charset=utf-8',
    '.htm': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.woff2': 'font/woff2',
    '.woff': 'font/woff',
    '.ttf': 'font/ttf',
    '.otf': 'font/otf',
  };
  return map[ext] || 'application/octet-stream';
}

async function runChromeDomServerJob(browser, rootDir, workerHtml, extraRoutes = {}, timeoutMs = 65000) {
  const absRoot = path.resolve(rootDir);
  return new Promise((resolve, reject) => {
    let settled = false;
    let proc = null;
    const server = http.createServer((req, res) => {
      const u = decodeURIComponent((req.url || '/').split('?')[0]);
      if (u === '/' || u === '/__worker.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(workerHtml);
      }
      if ((u === '/__done' || u === '/__fail') && req.method === 'POST') {
        const ch = [];
        req.on('data', (c) => ch.push(c));
        req.on('end', () => {
          res.writeHead(200);
          res.end('ok');
          if (!settled) {
            settled = true;
            cleanup();
            const txt = Buffer.concat(ch).toString('utf8');
            if (u === '/__fail') reject(new Error(txt));
            else {
              try { resolve(JSON.parse(txt)); } catch (e) { reject(e); }
            }
          }
        });
        return;
      }
      if (extraRoutes[u] && fs.existsSync(extraRoutes[u])) {
        res.writeHead(200, { 'Content-Type': getMimeType(extraRoutes[u]) });
        return fs.createReadStream(extraRoutes[u]).pipe(res);
      }
      if (u.startsWith('/variants/')) {
        const rel = u.slice('/variants/'.length);
        const candidate = path.resolve(absRoot, rel);
        if ((candidate === absRoot || candidate.startsWith(absRoot + path.sep)) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          res.writeHead(200, { 'Content-Type': getMimeType(candidate) });
          return fs.createReadStream(candidate).pipe(res);
        }
      }
      res.writeHead(404);
      res.end();
    });

    const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'gestalt-dom-'));
    let timer = null;
    const cleanup = () => {
      if (timer) clearTimeout(timer);
      killBrowserProc(proc);
      try { server.closeAllConnections?.(); server.close(); } catch {}
      setTimeout(() => { try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch {} }, 300);
    };

    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      timer = setTimeout(() => {
        if (!settled) { settled = true; cleanup(); reject(new Error(`DOM server worker timed out after ${timeoutMs}ms`)); }
      }, timeoutMs);
      proc = spawn(
        browser,
        [
          ...CHROME_HEADLESS_BASE_ARGS,
          '--no-proxy-server',
          '--disable-web-security',
          '--disable-site-isolation-trials',
          `--user-data-dir=${tmpProfile}`,
          '--window-size=1600,1000',
          '--virtual-time-budget=25000',
          '--dump-dom',
          `http://127.0.0.1:${port}/__worker.html`,
        ],
        { stdio: ['ignore', 'ignore', 'pipe'], detached: os.platform() !== 'win32' }
      );
      proc.stderr.unref?.();
      proc.unref?.();
      let stderr = '';
      proc.stderr.on('data', (d) => { stderr += d.toString(); });
      proc.on('exit', (code) => {
        if (!settled) { settled = true; cleanup(); reject(new Error(`Chrome DOM worker exited (${code}) before /__done: ${stderr.slice(0, 300)}`)); }
      });
    });
  });
}

// ---------------------------------------------------------------------------
// 1. --render: Batch render HTML (Desktop + optional Multi-View Mobile) + copy rasters
// ---------------------------------------------------------------------------
function parseSizeFlag(sizeStr, fallbackW, fallbackH) {
  if (!sizeStr) return { width: fallbackW, height: fallbackH };
  const m = /^(\d+)x(\d+)$/i.exec(sizeStr.trim());
  if (!m) throw new Error(`Invalid size "${sizeStr}", expected WxH`);
  return { width: Number(m[1]), height: Number(m[2]) };
}

async function withCdpPage(browser, fn, timeoutMs = 30000) {
  const tmpProfile = fs.mkdtempSync(path.join(os.tmpdir(), 'gestalt-cdp-'));
  let proc = null;
  try {
    const wsUrl = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('CDP launch timeout')), 12000);
      proc = spawn(
        browser,
        [
          ...CHROME_HEADLESS_BASE_ARGS,
          '--no-proxy-server',
          '--hide-scrollbars',
          '--allow-file-access-from-files',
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
          clearTimeout(timer);
          resolve(m[1]);
        }
      });
      proc.on('exit', (code) => {
        clearTimeout(timer);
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
      const ws = new globalThis.WebSocket(pageTarget.webSocketDebuggerUrl);
      let nextId = 1;
      const pending = new Map();
      const send = (method, params = {}) =>
        new Promise((res, rej) => {
          const id = nextId++;
          pending.set(id, { res, rej });
          ws.send(JSON.stringify({ id, method, params }));
        });
      const timer = setTimeout(() => { try { ws.close(); } catch {} reject(new Error('CDP session timeout')); }, timeoutMs);

      const consoleErrors = [];
      const eventListeners = new Map();
      const onEvent = (method, handler) => {
        if (!eventListeners.has(method)) eventListeners.set(method, new Set());
        eventListeners.get(method).add(handler);
        return () => {
          const set = eventListeners.get(method);
          if (set) set.delete(handler);
        };
      };
      ws.addEventListener('message', (ev) => {
        const msg = JSON.parse(String(ev.data));
        if (msg.id && pending.has(msg.id)) {
          const p = pending.get(msg.id);
          pending.delete(msg.id);
          if (msg.error) p.rej(new Error(msg.error.message));
          else p.res(msg.result);
        } else if (msg.method) {
          if (msg.method === 'Runtime.exceptionThrown') {
            const desc = msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || 'Uncaught exception';
            consoleErrors.push(String(desc).split('\n')[0]);
          } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
            const txt = (msg.params?.args || []).map((a) => a.value ?? a.description ?? '').join(' ').trim();
            if (txt) consoleErrors.push(txt);
          }
          const listeners = eventListeners.get(msg.method);
          if (listeners && listeners.size > 0) {
            for (const fnListener of Array.from(listeners)) {
              try {
                fnListener(msg.params || {});
              } catch {}
            }
          }
        }
      });
      ws.addEventListener('error', () => { clearTimeout(timer); reject(new Error('CDP ws error')); });
      ws.addEventListener('open', async () => {
        try {
          await send('Page.enable');
          await send('Runtime.enable');
          const out = await fn(send, consoleErrors, onEvent);
          clearTimeout(timer);
          try { ws.close(); } catch {}
          resolve(out);
        } catch (err) {
          clearTimeout(timer);
          try { ws.close(); } catch {}
          reject(err);
        }
      });
    });
  } finally {
    killBrowserProc(proc);
    setTimeout(() => { try { fs.rmSync(tmpProfile, { recursive: true, force: true }); } catch {} }, 300);
  }
}

async function screenshotViaCdp(browser, targetUrlOrFile, pngPath, { width, height, mobile = false, fullPage = false, waitMs = 2000 }) {
  const url = /^https?:\/\//i.test(targetUrlOrFile)
    ? targetUrlOrFile
    : pathToFileURL(path.resolve(targetUrlOrFile)).href;
  if (typeof globalThis.WebSocket !== 'function' && !/^https?:\/\//i.test(targetUrlOrFile) && !fullPage && width >= 520) {
    screenshotHtml(browser, targetUrlOrFile, pngPath, width, height, waitMs);
    return { width, height };
  }
  fs.mkdirSync(path.dirname(pngPath), { recursive: true });
  const dims = await withCdpPage(browser, async (send) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await send('Page.navigate', { url });
    await new Promise((r) => setTimeout(r, Math.min(waitMs, 2600)));
    let captureH = height;
    if (fullPage) {
      const metrics = await send('Page.getLayoutMetrics');
      const docH = Math.ceil((metrics.cssContentSize && metrics.cssContentSize.height) || height);
      captureH = clamp(docH, height, 8000);
      if (captureH > height) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: captureH, deviceScaleFactor: 1, mobile });
        await new Promise((r) => setTimeout(r, 250));
      }
    }
    const shot = await send('Page.captureScreenshot', {
      format: 'png',
      clip: { x: 0, y: 0, width, height: captureH, scale: 1 },
    });
    fs.writeFileSync(pngPath, Buffer.from(shot.data, 'base64'));
    return { width, height: captureH };
  });
  return dims;
}

async function cmdRender() {
  const renderFlagVal = getFlag('--render');
  const variantsDir = renderFlagVal && fs.existsSync(path.resolve(renderFlagVal)) ? path.resolve(renderFlagVal) : null;
  const outDir = path.resolve(getFlag('--out'));
  const forcedSize = getFlag('--size', null);
  const multiViewFlag = argv.includes('--multi-view');
  const fullPageFlag = argv.includes('--full-page');
  const extraUrls = getMultiValues('--urls');
  const mobileSize = parseSizeFlag(getFlag('--mobile-size', '390x844'), 390, 844);
  const waitMs = Number(getFlag('--wait-ms', '3000'));
  const browser = findBrowser();
  fs.mkdirSync(outDir, { recursive: true });

  const targets = prepareVariantTargets(variantsDir, extraUrls);
  const imgs = variantsDir ? walkFiles(variantsDir, ['.png', '.jpg', '.jpeg', '.webp']) : [];
  const manifest = [];

  for (const t of targets) {
    const baseSize = t.htmlPath ? detectHtmlSize(t.htmlPath, forcedSize) : parseSizeFlag(forcedSize, 1440, 900);
    const pngPath = path.join(outDir, `${t.id}.png`);
    const navTarget = t.url || t.htmlPath;
    let finalDims = baseSize;

    if (fullPageFlag || t.url || t.format === 'jsx' || t.format === 'tsx') {
      finalDims = await screenshotViaCdp(browser, navTarget, pngPath, {
        width: baseSize.width,
        height: baseSize.height,
        mobile: false,
        fullPage: fullPageFlag,
        waitMs,
      });
    } else {
      screenshotHtml(browser, navTarget, pngPath, baseSize.width, baseSize.height, waitMs);
    }
    const bytes = fs.statSync(pngPath).size;

    const srcHead = t.htmlPath ? fs.readFileSync(t.htmlPath, 'utf8').slice(0, 2500) : '';
    const wantsMultiView = multiViewFlag || /data-gestalt-multiview\s*=\s*["']true["']/i.test(srcHead);
    let mobileMeta = null;
    if (wantsMultiView) {
      const mobileDir = path.join(outDir, 'mobile');
      const mobilePngPath = path.join(mobileDir, `${t.id}__mobile.png`);
      const mDims = await screenshotViaCdp(browser, navTarget, mobilePngPath, {
        width: mobileSize.width,
        height: mobileSize.height,
        mobile: true,
        fullPage: fullPageFlag,
        waitMs,
      });
      const mobileBytes = fs.statSync(mobilePngPath).size;
      mobileMeta = { mobilePngPath, mobileWidth: mDims.width, mobileHeight: mDims.height, mobileBytes };
      console.log(`[RENDERED] ${t.id}__mobile (${mDims.width}x${mDims.height}, ${(mobileBytes / 1024).toFixed(1)} KB)`);
    }

    manifest.push({
      id: t.id,
      type: t.format,
      sourcePath: t.sourcePath,
      pngPath,
      width: finalDims.width,
      height: finalDims.height,
      fullPage: fullPageFlag,
      bytes,
      ...(mobileMeta || {}),
    });
    console.log(`[RENDERED] ${t.id} [${t.format}] (${finalDims.width}x${finalDims.height}, ${(bytes / 1024).toFixed(1)} KB)`);
  }

  for (const f of imgs) {
    const rel = path.relative(variantsDir, f).replace(/\\/g, '/');
    if (rel.startsWith('assets/') || rel.includes('/assets/') || rel.startsWith('mobile/')) continue;
    const ext = path.extname(f).toLowerCase();
    const id = rel.replace(/\.[^.]+$/, '').replace(/\//g, '__');
    const dest = path.join(outDir, `${id}${ext}`);
    fs.copyFileSync(f, dest);
    manifest.push({ id, type: 'image', sourcePath: f, pngPath: dest, bytes: fs.statSync(dest).size });
    console.log(`[COPIED]   ${id}`);
  }

  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify({ count: manifest.length, multiView: multiViewFlag, fullPage: fullPageFlag, items: manifest }, null, 2));
  console.log(`[OK] Rendered ${manifest.length} artifact(s) -> ${outDir}`);
}

// ---------------------------------------------------------------------------
// 1b-pre. Evaluation Profiles (editorial-showcase | product-ui | system-polish)
//         & Persistent Local User Taste Profile (~/.config/gestalt/taste-profile.json)
// ---------------------------------------------------------------------------
function resolveEvalProfile(scopeCfg, cliProfile, manifoldKey = null) {
  const profiles = ANCHOR.evaluationProfiles || {};
  const valid = (k) => k && Object.hasOwn(profiles, k);
  if (cliProfile && valid(cliProfile)) return cliProfile;
  const fromScope = scopeCfg?.evalProfile || scopeCfg?.scopeBudget?.evalProfile || null;
  if (fromScope && valid(fromScope)) return fromScope;
  const cat = scopeCfg?.scopeBudget?.category || scopeCfg?.category || manifoldKey || '';
  if (cat === 'app-workspace') return 'product-ui';
  return 'editorial-showcase';
}

function getEvalProfileConfig(profileKey = 'editorial-showcase') {
  const profiles = ANCHOR.evaluationProfiles || {};
  return (
    profiles[profileKey] ||
    profiles['editorial-showcase'] || {
      label: 'Editorial Showcase',
      craftWeights: { pixel: 0.65, dom: 0.35, motion: 0.20 },
      rewardWeights: { craft: 0.35, tail: 0.25, critic: 0.40 },
      requireTopologyDivergence: true,
      allowSameTopologyDivergence: false,
      divergenceAxes: ['channel', 'topology', 'quadrant'],
      pixelGuardrailOnly: false,
      preferCalmAchromatic: false,
      antiSkeuomorphismGuard: false,
      recommendedAnchors: ['apple', 'stripe', 'pudding', 'worksinprogress', 'itsnicethat', 'gestalt-stream'],
    }
  );
}

// ---------------------------------------------------------------------------
// 1b-v48. Automatic Prompt-Conditioned Adaptive Rubric & Platform UX Engine
// ---------------------------------------------------------------------------
function parseFiniteScore(val) {
  if (val === null || val === undefined || typeof val === 'boolean') return null;
  if (typeof val === 'string' && val.trim() === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? clamp(n, 0, 100) : null;
}

function requireFiniteScore(val, fallback, label) {
  if (val === undefined || val === null) return fallback;
  const parsed = parseFiniteScore(val);
  if (parsed === null) {
    throw new Error(`${label} must be a finite number (0-100), got ${JSON.stringify(val)}`);
  }
  return parsed;
}

function resolveAdaptiveRubric(scopeCfg = null, cliRubricPath = null) {
  if (cliRubricPath) {
    const abs = path.resolve(cliRubricPath);
    if (!fs.existsSync(abs)) {
      throw new Error(`Adaptive rubric file not found: ${abs}`);
    }
    return readJsonClean(abs);
  }
  if (scopeCfg && scopeCfg.adaptiveRubric && typeof scopeCfg.adaptiveRubric === 'object') {
    return scopeCfg.adaptiveRubric;
  }
  if (scopeCfg && typeof scopeCfg.evalRubricPath === 'string' && scopeCfg.evalRubricPath.trim()) {
    const abs = path.resolve(scopeCfg.evalRubricPath);
    if (!fs.existsSync(abs)) {
      throw new Error(`Scope evalRubricPath not found: ${abs}`);
    }
    return readJsonClean(abs);
  }
  return null;
}

function sanitizePromptForRubric(raw, maxLen = 360) {
  const cleaned = String(raw || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '(unspecified)';
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

function synthesizeAdaptiveRubric({
  prompt = '',
  format = '',
  evalProfile = 'auto',
  platformFramework = 'auto',
  category = '',
  domainAxis = '',
  rubricOverrides = null,
} = {}) {
  const raw = String(prompt || '').trim();
  const fmtNorm = String(format || '').trim().toLowerCase();
  const catNorm = String(category || '').trim().toLowerCase();
  const promptLower = raw.toLowerCase();
  const metaText = `${fmtNorm} ${catNorm}`.trim();
  const combinedText = `${promptLower} ${metaText}`.trim();
  const frameworks = ANCHOR.platformFrameworks || {};
  const allFamilies = Array.isArray(ANCHOR.aestheticFamilies) ? ANCHOR.aestheticFamilies : [];
  const archetypes = Array.isArray(ANCHOR.domainArchetypes)
    ? [...ANCHOR.domainArchetypes].sort((a, b) => (b.priority || 0) - (a.priority || 0))
    : [];

  // Word-boundary + multilingual platform/intent signals (never unanchored substrings like "ide" or "ios")
  const explicitAndroidRe = /(?:\bandroid\b|\bmaterial\s*(?:3|you)\b|안드로이드|머티리얼|アンドロイド|安卓)/i;
  const explicitIosRe = /(?:\bios\b|\biphone\b|\bipad\b|\bapple\s*watch\b|\bliquid\s*glass\b|\bcupertino\b|아이폰|아이패드|アイフォン)/i;
  const explicitMobileRe = /(?:\bmobile\s*(?:app|application|ui|screen|client|checkout|wallet|experience|anwendung)\b|\b(?:app|aplicaci[oó]n|aplicativo|application|anwendung)\s*m[oó]v(?:il|el)\b|\bapplication\s*mobile\b|\bsmartphone\b|\bhandheld\b|\bhandy[- ]?app\b|мобильн\S*\s+приложени|모바일\s*(?:앱|화면|결제|서비스)|스마트폰|スマホ(?:アプリ|画面)?|手机(?:应用|端)?)/i;
  const explicitWebDesktopRe = /(?:\bweb\s*(?:dashboard|app|portal|tool|client|console|workbench|editor)\b|\bdesktop\b|\bbrowser\b|\bfleet\s*(?:map|dashboard|dispatch)\b|웹\s*(?:대시보드|앱|포털)|데스크톱|デスクトップ|ブラウザ|网页版|桌面端)/i;
  const explicitEditorialContainerRe = /(?:\blanding\s*page\b|\bmarketing\s*(?:site|page|website)\b|\bpromotional\s*(?:site|page|website)\b|\bproduct\s*launch\b|\bportfolio\s*(?:site|website|page)\b|\bcampaign\s*site\b|\beditorial\s*(?:feature|page|site|monograph)\b|p[aá]gina\s*de\s*(?:aterrizaje|destino)|site\s*vitrine|лендинг|랜딩\s*페이지|홍보\s*(?:페이지|사이트)|소개\s*페이지|ランディングページ|落地页|宣传页|产品官网)/i;
  const genericAppIntentRe = /(?:\b(?:app|application|portal|workspace|dashboard|console|client|manager|tracker|planner|viewer|builder|calculator|converter|recorder|player|scheduler|workbench|explorer|emulator|configurator)\b|\bcontrol\s*panel\b|\baplicaci[oó]n\b|\baplicativo\b|\banwendung\b|\binterfaz\b|приложени[ея]|панель\s*управления|앱|어플|포털|대시보드|관리\s*(?:도구|화면|시스템)|트래커|플래너|アプリ|ツール|管理画面|モデルビューア|ビューアー|应用|工具|工作台|平台)/i;

  const isEditorialContainer = explicitEditorialContainerRe.test(promptLower);
  const hasAndroidCue = explicitAndroidRe.test(combinedText);
  const hasIosCue = explicitIosRe.test(combinedText);
  const hasMobileCue =
    hasAndroidCue ||
    hasIosCue ||
    explicitMobileRe.test(promptLower) ||
    (/(?:\bmobile\b|\bm[oó]vil\b|\bm[oó]vel\b|мобильн|모바일|スマホ|手机)/i.test(promptLower) && genericAppIntentRe.test(promptLower)) ||
    /\b(?:mobile|ios|android)\b/.test(metaText);
  const hasWebDesktopCue = explicitWebDesktopRe.test(promptLower) && !hasAndroidCue && !hasIosCue && !/\b(?:mobile|ios|android)\b/.test(fmtNorm);

  // Match data-driven general domain archetype (highest priority first)
  let matchedArchetype = null;
  for (const arch of archetypes) {
    if (!arch || !arch.pattern) continue;
    try {
      const re = new RegExp(arch.pattern, 'i');
      if (re.test(promptLower) || (metaText && re.test(metaText))) {
        matchedArchetype = arch;
        break;
      }
    } catch {}
  }

  // 1. Layered Platform / UI-UX Framework Inference:
  //    (a) Explicit --platform flag
  //    (b) Explicit structured --format / --category metadata
  //    (c) Matched general domain archetype + explicit editorial/mobile/desktop modifiers
  //    (d) Conservative neutral product-ui fallback for generic app/portal/tool prompts
  //    (e) Editorial web launch default for non-app marketing/editorial requests (flagged low confidence if no cues matched)
  let platform = platformFramework && platformFramework !== 'auto' && frameworks[platformFramework] ? platformFramework : null;
  let classificationConfidence = platform ? 'high' : 'high';
  if (!platform) {
    if (/(?:presentation[- ]?deck|\bdeck\b|\bslides\b)/.test(metaText)) {
      platform = 'presentation-deck';
    } else if (/(?:brand[- ]?guidelines?|brand[- ]?manual)/.test(metaText)) {
      platform = 'brand-guidelines';
    } else if (/\bandroid\b/.test(fmtNorm) || (/\bmobile\b/.test(fmtNorm) && hasAndroidCue)) {
      platform = 'android-material-3';
    } else if (/\b(?:mobile|ios)\b/.test(fmtNorm)) {
      platform = 'ios-liquid-glass';
    } else if (/\b(?:poster|editorial)\b/.test(fmtNorm)) {
      platform = 'web-editorial-launch';
    } else if (isEditorialContainer) {
      platform = 'web-editorial-launch';
    } else if (matchedArchetype) {
      platform = matchedArchetype.defaultPlatform || 'desktop-pro-tool';
      if (platform !== 'presentation-deck' && platform !== 'brand-guidelines' && !matchedArchetype.isEditorialContainer) {
        if (hasAndroidCue) platform = 'android-material-3';
        else if (hasIosCue || (hasMobileCue && platform !== 'instrument-console')) platform = 'ios-liquid-glass';
        else if (platform === 'ios-liquid-glass' && hasWebDesktopCue) platform = 'desktop-pro-tool';
      }
    } else if (hasAndroidCue) {
      platform = 'android-material-3';
      classificationConfidence = 'medium';
    } else if (hasIosCue || (hasMobileCue && genericAppIntentRe.test(promptLower))) {
      platform = 'ios-liquid-glass';
      classificationConfidence = 'medium';
    } else if (genericAppIntentRe.test(promptLower)) {
      platform = 'desktop-pro-tool';
      classificationConfidence = 'medium';
    } else {
      platform = 'web-editorial-launch';
      classificationConfidence = /\b(?:website|web\s*page|site|blog|article|essay|guide|editorial|magazine)\b/i.test(combinedText) ? 'medium' : 'low';
    }
  }
  const fwCfg = frameworks[platform] || frameworks['web-editorial-launch'] || {};

  // 2. Infer Evaluation Profile if auto
  let resolvedProfile = evalProfile && evalProfile !== 'auto' && ANCHOR.evaluationProfiles?.[evalProfile] ? evalProfile : null;
  if (!resolvedProfile) {
    if (fwCfg.defaultEvalProfile && ANCHOR.evaluationProfiles?.[fwCfg.defaultEvalProfile]) {
      resolvedProfile = fwCfg.defaultEvalProfile;
    } else if (['ios-liquid-glass', 'android-material-3', 'desktop-pro-tool', 'instrument-console'].includes(platform)) {
      resolvedProfile = 'product-ui';
    } else {
      resolvedProfile = 'editorial-showcase';
    }
  }

  // 3. Infer Creative Freedom Flags from platform + domain archetype + general aesthetic modifiers
  const explicitlyNeutral = /(?:\bneutral\s*colors?\b|\bmonochrome\b|\bminimal\s*black\b|\bachromatic\b|\bstark\s*white\b|\bgrayscale\b|무채색|모노크롬|モノクロ|黑白|中性色)/i.test(promptLower);
  const explicitlyTactile = /(?:\btactile\b|\bskeuomorphic\b|\bsculptural\b|\b3d\b|\bphysical\b|\bplayful\b|\bdelightful?\b|\bvintage\b|\banalog\b|\bmechanical\b|\bceramic\b|\bmetallic\b|\bliquid\s*glass\b|입체|촉각|아날로그|立体的|拟物|触感)/i.test(promptLower);
  const explicitlyChromatic = /(?:\bvibrant\b|\bexpressive\b|\bcolorful\b|\bcolourful\b|\bbold\s*color|\bsaturated\b|\bchromatic\b|\bplayful\b|\bpainterly\b|\bwatercolor\b|\bneon\b|\bgradients?\b|화려한|다채로운|비비드|네온|カラフル|鮮やか|鲜艳|多彩|霓虹)/i.test(promptLower);
  const explicitlyInstrumented = /(?:\btelemetry\b|\bgauges?\b|\bdials?\b|\bmeters?\b|\boscilloscope\b|\bwaveform\b|\bspectrum\b|\baltitude\b|\bbarometer\b|\bsensor\s*(?:data|calibration|calibrating|readout)\b|\binstrumented?\b|계기|게이지|텔레메트리|파형|センサー|波形|飞行仪表|车载仪表|物理仪表|示波器|遥测)/i.test(promptLower);

  const archCf = matchedArchetype?.creativeFreedom || {};
  const isNeutralDomain = Boolean(
    matchedArchetype &&
    ['fintech-finance', 'healthcare-clinical', 'document-knowledge-editor', 'developer-ide-devtools', 'data-analytics-saas'].includes(matchedArchetype.id)
  );

  let allowTactileDepth = archCf.allowTactileDepth !== undefined ? Boolean(archCf.allowTactileDepth) : Boolean(fwCfg.allowTactileDepth);
  if (explicitlyTactile) allowTactileDepth = true;
  if (explicitlyNeutral && !explicitlyTactile && platform === 'desktop-pro-tool') allowTactileDepth = false;

  let allowChromaticField = archCf.allowChromaticField !== undefined ? Boolean(archCf.allowChromaticField) : Boolean(fwCfg.allowChromaticField);
  if (explicitlyChromatic) allowChromaticField = true;
  if (explicitlyNeutral) allowChromaticField = false;
  if (!isNeutralDomain && !explicitlyNeutral && (resolvedProfile === 'editorial-showcase' || platform === 'ios-liquid-glass' || platform === 'android-material-3')) {
    allowChromaticField = true;
  }

  let allowRichInstrumentation = archCf.allowRichInstrumentation !== undefined
    ? Boolean(archCf.allowRichInstrumentation)
    : Boolean(fwCfg.allowRichInstrumentation);
  if (explicitlyInstrumented) allowRichInstrumentation = true;

  const forbidMarketingHeroOnApp = Boolean(fwCfg.forbidMarketingHero);

  // 4. Data-Driven Aesthetic Families from platformFrameworks[platform].familyOrder
  const familyOrder = Array.isArray(fwCfg.familyOrder) && fwCfg.familyOrder.length
    ? fwCfg.familyOrder
    : ['iconic-editorial-art', 'vivid-chromatic-statement', 'tactile-object-delight', 'authentic-native-workspace'];
  const familyById = Object.fromEntries(allFamilies.map((f) => [f.id, f]));
  const selectedAestheticFamilies = familyOrder.map((id) => familyById[id]).filter(Boolean);

  // 5. General Domain-Archetype + Optional Stage-0 Override Weighted Evaluation Axes (always sum to 100)
  let domainAxisLabel = matchedArchetype?.domainAxisLabel || 'Domain Craft & Concept Originality';
  let domainAxisDesc = matchedArchetype?.domainAxisDesc || 'How deeply and unmistakably the design fulfills the specific subject matter, user workflow, and emotional tone of the prompt.';

  if (domainAxis && typeof domainAxis === 'string' && domainAxis.trim()) {
    const parts = domainAxis.split('::');
    if (parts.length >= 2) {
      domainAxisLabel = parts[0].trim() || domainAxisLabel;
      domainAxisDesc = parts.slice(1).join('::').trim() || domainAxisDesc;
    } else {
      domainAxisLabel = domainAxis.trim();
    }
  }

  const overrides = rubricOverrides && typeof rubricOverrides === 'object' ? rubricOverrides : null;
  if (overrides?.domainAxisLabel) domainAxisLabel = String(overrides.domainAxisLabel).trim();
  if (overrides?.domainAxisDesc) domainAxisDesc = String(overrides.domainAxisDesc).trim();
  if (overrides?.creativeFreedom && typeof overrides.creativeFreedom === 'object') {
    if (typeof overrides.creativeFreedom.allowTactileDepth === 'boolean') allowTactileDepth = overrides.creativeFreedom.allowTactileDepth;
    if (typeof overrides.creativeFreedom.allowChromaticField === 'boolean') allowChromaticField = overrides.creativeFreedom.allowChromaticField;
    if (typeof overrides.creativeFreedom.allowRichInstrumentation === 'boolean') allowRichInstrumentation = overrides.creativeFreedom.allowRichInstrumentation;
  }

  const webInteractivePlatform =
    !['presentation-deck', 'brand-guidelines'].includes(platform) ||
    /\b(?:html|react|jsx|tsx|web|vue|svelte|frontend|interactive)\b/i.test(combinedText);
  const focusRingUxContractLine =
    'Focus-ring hygiene: never let pointer clicks or drags trigger jarring browser focus outlines on custom controls (especially focusable <svg> dials/charts or [role="slider"] containers); scope keyboard :focus-visible rings cleanly to the interactive thumb/control surface so they never collide with tick labels or clip inside overflow: hidden, and never strip outline: none without an accessible :focus-visible indicator.';
  const loadingSkeletonUxContractLine =
    'Loading & skeleton discipline: during cold load or F5 reload while API requests are in flight, render a geometry-matched skeleton/shell whose grid columns, card/panel count, shapes, and heights mirror the loaded layout (keep CLS <= 0.10 and avoid >18% height jumps); mirror surface polarity and border radii, never flash a blank screen, bare "Loading..." text, or premature empty/offline/error copy before initial fetches settle, and respect prefers-reduced-motion on shimmer/pulse animations.';
  const effectiveUxContract = [...(fwCfg.uxContract || [])];
  if (webInteractivePlatform && !effectiveUxContract.some((line) => /focus-ring|focus-visible/i.test(String(line)))) {
    effectiveUxContract.push(focusRingUxContractLine);
  }
  if (webInteractivePlatform && !effectiveUxContract.some((line) => /skeleton|prefers-reduced-motion|CLS\s*<=/i.test(String(line)))) {
    effectiveUxContract.push(loadingSkeletonUxContractLine);
  }

  const rubricAxes = [
    {
      id: 'visceralFirstGlance',
      label: '0.5-Second Visceral Impact & Aesthetic Delight',
      weight: 30,
      criteria: 'On immediate first glance, would a discerning human designer feel genuine craft, confidence, and desire to use or bookmark this — or does it feel flat, sterile, derivative, or template-like?',
    },
    {
      id: 'domainConceptCraft',
      label: domainAxisLabel,
      weight: 30,
      criteria: domainAxisDesc,
    },
    {
      id: 'platformUxFidelity',
      label: `Platform UI/UX Fidelity (${fwCfg.label || platform})`,
      weight: 22,
      criteria: effectiveUxContract.join(' '),
    },
    {
      id: 'executionCraftPolish',
      label: 'Material, Typography & Proportion Execution',
      weight: 18,
      criteria: 'Precision of typography (no broken glyphs/decimals), lighting or surface depth, clean visual hierarchy, comfortable whitespace without awkward voids, and zero clipping/overlap.',
    },
  ];

  // 6. Domain-Neutral Failure Traps (BOTH Classic AI Slop AND Sterile-Minimalism Boredom Slop)
  const promptSpecificTraps = [
    'STERILE-MINIMALISM / BOREDOM SLOP: Never reward an empty, flat, or joyless wireframe screen just because it has few elements or low clutter. Collapsing an expressive or interactive domain into a barren monochrome stub is a MAJOR failure (high boredom_risk).',
    'QA-CHECKLIST OVER-PENALTY TRAP: Never rank a bland flat diagram above a cohesive high-craft design merely because the flat layout printed extra redundant labels or cramped helper tabs.',
    'FALSE-SLOP TRAP: When enabled by the creativeFreedom flags, deliberate tactile depth, native translucent glass chrome, intentional brand color fields, and purposeful domain instrumentation are CRAFT — NEVER penalize them as "AI slop".',
  ];
  if (webInteractivePlatform) {
    promptSpecificTraps.push(
      'FOCUS-RING QA GUARD: Penalize pointer-triggered browser focus outlines cutting across custom controls (e.g. focusable <svg> dials/sliders intersecting 0%/100% tick labels), focus rings clipped by overflow: hidden ancestors, or stripped keyboard focus (outline: none) lacking a clean :focus-visible cue.'
    );
    promptSpecificTraps.push(
      'LOADING / SKELETON / RELOAD QA GUARD: Penalize blank/white screen flashes or bare unstyled "Loading..." text during initial fetches, stale or mismatched skeleton card/column counts or shapes jumping into the loaded layout (CLS > 0.10 or main height jump > 18%), premature "Offline"/"0 configured"/"No items found"/error state flashes while initial requests are still in flight, harsh polarity-mismatched skeletons, or shimmer animations ignoring prefers-reduced-motion.'
    );
  }
  if (platform === 'ios-liquid-glass') {
    promptSpecificTraps.push('IOS-LIQUID-GLASS UX TRAP: Penalize flat unstyled HTML wireframe footers, web landing-page headlines on a phone screen, crowded multi-panel desktop layouts, or missing safe-area and >=44px thumb-zone ergonomics.');
  } else if (platform === 'android-material-3') {
    promptSpecificTraps.push('MATERIAL-3 UX TRAP: Penalize stark unstyled wireframe chrome, undersized (<48px) touch targets, or marketing landing-page copy on a direct-entry mobile screen.');
  } else if (platform === 'desktop-pro-tool') {
    promptSpecificTraps.push('APP-HERO TRAP: Penalize oversized marketing hero banners eating the top viewport of a direct-entry desktop tool or workspace, crude placeholder graphics, or brochure styling where native application chrome belongs.');
  } else if (platform === 'instrument-console') {
    promptSpecificTraps.push('EMPTY-CONSOLE TRAP: A dark screen with a single isolated readout and barren void is NOT a complete instrument console (boredom_risk >= 70). A real console requires coherent multi-instrument spatial hierarchy and purposeful tactile or luminous craft.');
  } else if (platform === 'web-editorial-launch') {
    promptSpecificTraps.push('GENERIC-TEMPLATE TRAP: A generic stock photo plus centered serif headline and plain rectangle button with no unmistakable concept or visual proof above the fold should NOT beat an iconic concept-driven composition.');
  } else if (platform === 'presentation-deck') {
    promptSpecificTraps.push('SLIDE-DENSITY TRAP: Penalize slides overflowing 45 words, multi-card SaaS dashboards pasted into 16:9 frames, or identical repeated slide backgrounds.');
  } else if (platform === 'brand-guidelines') {
    promptSpecificTraps.push('BRAND-SPECIMEN TRAP: Penalize generic marketing landing pages masquerading as brand manuals — demand clear mark geometry, typography/color specimens, and structured usage proofs.');
  }
  if (Array.isArray(overrides?.promptSpecificTraps)) {
    for (const t of overrides.promptSpecificTraps) {
      const s = String(t || '').trim();
      if (s) promptSpecificTraps.push(s);
    }
  }

  // 7. Build Ready-to-Inject Calibrated Model-in-the-Loop Critic Prompt Block (sanitized prompt interpolation)
  const safePromptLiteral = JSON.stringify(sanitizePromptForRubric(raw));
  const criticPromptBlock = [
    `## OpenGestalt v4.8 Adaptive Visceral & Platform-UX Critic Rubric`,
    `- Prompt: ${safePromptLiteral}`,
    `- Platform Framework: ${platform} (${fwCfg.label || platform})${matchedArchetype ? ` | Archetype: ${matchedArchetype.id}` : ''}`,
    `- Creative Freedom: allowTactileDepth=${allowTactileDepth}, allowChromaticField=${allowChromaticField}, allowRichInstrumentation=${allowRichInstrumentation}`,
    `- Weighted Scoring Axes (total 100):`,
    ...rubricAxes.map((a) => `  - [${a.weight}%] ${a.label}: ${a.criteria}`),
    `- Mandatory Calibration Guards:`,
    ...promptSpecificTraps.map((t) => `  - ${t}`),
    `- Output JSON fields per image: { "source", "floor_pass", "visceral_score" (0-100), "ux_framework_score" (0-100), "domain_craft_score" (0-100), "rubric_score" (0-100 weighted composite), "slop_reading" (0-100 genuine AI/template slop only), "boredom_risk" (0-100 sterile/flat/lifeless penalty), "ai_vs_human_guess", "verdict", "positive_organs": [...], "slop_masks": [...] }.`,
  ].join('\n');

  const isProseHeavy = Boolean(
    matchedArchetype?.recommendedMaxWords ||
    /(?:\bdocumentation\b|\bdocs\s*portal\b|\bblog\b|\barticle\b|\bessay\b|\bguide\b|\breport\b|\bcatalog(?:ue)?\b|\bhandbook\b|\bwhitepaper\b|\bwiki\b|\beditor\b|문서|가이드|블로그|매뉴얼|리포트|ドキュメント|ガイド|文档|手册|报告)/i.test(promptLower)
  );
  let recommendedMaxWords =
    typeof overrides?.recommendedMaxWords === 'number' && Number.isFinite(overrides.recommendedMaxWords)
      ? overrides.recommendedMaxWords
      : platform === 'ios-liquid-glass' || platform === 'android-material-3'
        ? (fwCfg.recommendedMaxWords ?? 110)
        : matchedArchetype?.recommendedMaxWords || (isProseHeavy ? 420 : fwCfg.recommendedMaxWords ?? null);

  const builderFocusPromptBlock = webInteractivePlatform
    ? [
        '## Frontend Focus-Ring & :focus-visible Builder Contract',
        '- Never let pointer clicks or drags leave a visible browser outline on custom non-text controls (especially focusable <svg role="slider" tabIndex={0}> dials/charts or [role="slider"] / [role="switch"] containers).',
        '- Apply outline-none / outline: none to the <svg> bounding box and scope a clean keyboard-only :focus-visible indicator (e.g. group-focus-visible: / svg:focus-visible .thumb-ring) to the interactive thumb/handle so it never cuts across tick labels (0%/100%) or clips inside overflow: hidden.',
        '- Never strip keyboard focus (outline: none / outline-none) without providing a clear, accessible :focus-visible visual cue.',
      ].join('\n')
    : '';
  const builderLoadingPromptBlock = webInteractivePlatform
    ? [
        '## Frontend Loading, Skeleton & Reload QA Builder Contract',
        '- Match the exact loaded grid, column structure, card/panel count, shapes (e.g. circular dial placeholder for a rotary dial), and approximate heights during reload/initial fetch so CLS stays <= 0.10 and container height never jumps > 18%.',
        '- Mirror the loaded surface polarity, subtle border radii, and shell chrome rather than flashing stark contrasting boxes.',
        '- Never return null, an empty fragment, bare unstyled "Loading..." text, or premature empty/offline/error states ("Offline", "0 configured", "No items found") before the initial fetch settles.',
        '- Always guard custom shimmer/skeleton @keyframes animations with @media (prefers-reduced-motion: reduce).',
      ].join('\n')
    : '';

  return {
    schemaVersion: 'gestalt-adaptive-rubric-v4.8',
    prompt: raw,
    evalProfile: resolvedProfile,
    platformFramework: platform,
    platformLabel: fwCfg.label || platform,
    domainArchetype: matchedArchetype ? matchedArchetype.id : 'general',
    classificationConfidence,
    ...(classificationConfidence === 'low' ? { classificationHint: 'No explicit platform/domain keywords matched; pass --platform, --format, or --domain-axis for specialized or other-language prompts.' } : {}),
    uxContract: effectiveUxContract,
    creativeFreedom: {
      allowTactileDepth,
      allowChromaticField,
      allowRichInstrumentation,
      forbidMarketingHeroOnApp,
      explicitlyNeutral,
    },
    ...(recommendedMaxWords ? { recommendedMaxWords } : {}),
    selectedAestheticFamilies,
    rubricAxes,
    promptSpecificTraps,
    criticPromptBlock,
    ...(builderFocusPromptBlock ? { builderFocusPromptBlock } : {}),
    ...(builderLoadingPromptBlock ? { builderLoadingPromptBlock } : {}),
  };
}

async function cmdAutoRubric() {
  const promptText = getFlag('--prompt', '') || getFlag('--auto-rubric', '');
  const format = getFlag('--format', '');
  const evalProfile = getFlag('--profile', 'auto');
  const cliProfileExplicit = evalProfile && evalProfile !== 'auto';
  const platformFramework = getFlag('--platform', 'auto');
  const category = getFlag('--category', '');
  const domainAxis = getFlag('--domain-axis', '');
  const approachesFlag = getFlag('--approaches', '');
  const minApproachesFlag = Number(getFlag('--min-approaches', '0'));
  const overridesPath = getFlag('--rubric-overrides', null);
  const scopePath = getFlag('--scope', null);
  const outPath = getFlag('--out', null);
  const mergeScope = getFlag('--merge-scope', null);
  const portfolioFlag = getFlag('--portfolio', null);
  const excludeFlag = getFlag('--exclude', '');
  const portfolioKind = getFlag('--portfolio-kind', 'both');

  let rubricOverrides = null;
  if (overridesPath) {
    const absOv = path.resolve(overridesPath);
    if (!fs.existsSync(absOv)) throw new Error(`Rubric overrides file not found: ${absOv}`);
    rubricOverrides = readJsonClean(absOv);
  }

  let effectivePrompt = promptText === 'true' ? '' : promptText;
  let effectiveFormat = format;
  let effectiveProfile = evalProfile;
  let effectiveCategory = category;
  let scopeObj = null;

  if (scopePath && fs.existsSync(path.resolve(scopePath))) {
    scopeObj = readJsonClean(path.resolve(scopePath));
    if (!effectivePrompt) effectivePrompt = scopeObj.abstractGoal || scopeObj.prompt || '';
    if (!effectiveFormat) effectiveFormat = scopeObj.scopeBudget?.format || scopeObj.format || '';
    if (effectiveProfile === 'auto' && scopeObj.evalProfile) effectiveProfile = scopeObj.evalProfile;
    if (!effectiveCategory) effectiveCategory = scopeObj.scopeBudget?.category || scopeObj.category || '';
  }

  if (!effectivePrompt.trim()) {
    console.warn('[AUTO-RUBRIC WARN] Empty --prompt provided; using default rubric (pass --prompt and/or --platform/--format for tailored targeting).');
  }

  const rubric = synthesizeAdaptiveRubric({
    prompt: effectivePrompt,
    format: effectiveFormat,
    evalProfile: effectiveProfile,
    platformFramework,
    category: effectiveCategory,
    domainAxis,
    rubricOverrides,
  });

  const cliApproaches = approachesFlag && approachesFlag !== 'true'
    ? [...new Set(approachesFlag.split(',').map((s) => sanitizeTraitToken(s)).filter(Boolean))]
    : [];
  const ovApproach = rubricOverrides?.approachExploration && typeof rubricOverrides.approachExploration === 'object'
    ? rubricOverrides.approachExploration
    : null;
  if (cliApproaches.length || minApproachesFlag > 0 || ovApproach) {
    const candidates = ovApproach?.candidates?.length
      ? ovApproach.candidates
      : cliApproaches.map((id) => ({ id, label: id }));
    const minDistinct = Number.isFinite(minApproachesFlag) && minApproachesFlag > 0
      ? Math.floor(minApproachesFlag)
      : Number(ovApproach?.minDistinctApproaches || Math.min(3, Math.max(2, candidates.length || 2)));
    rubric.approachExploration = {
      minDistinctApproaches: minDistinct,
      candidates,
    };
  }

  let portfolioWhitespace = null;
  if (portfolioFlag && portfolioFlag !== 'true') {
    const { analyzePortfolioWhitespace } = await import('./lib/portfolio-map.mjs');
    portfolioWhitespace = analyzePortfolioWhitespace(portfolioFlag, {
      kind: portfolioKind,
      exclude: excludeFlag,
    });
    rubric.portfolioWhitespace = portfolioWhitespace;
    if (portfolioWhitespace.directorPromptBlock) {
      rubric.directorPortfolioPromptBlock = portfolioWhitespace.directorPromptBlock;
    }
  }

  if (outPath) {
    const absOut = path.resolve(outPath);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, JSON.stringify(rubric, null, 2), 'utf8');
  }
  if (mergeScope) {
    const absScope = path.resolve(mergeScope);
    const base = fs.existsSync(absScope) ? readJsonClean(absScope) : {};
    base.evalProfile = cliProfileExplicit ? rubric.evalProfile : (base.evalProfile || rubric.evalProfile);
    base.platformFramework = rubric.platformFramework;
    base.adaptiveRubric = rubric;
    if (rubric.approachExploration) {
      base.approachExploration = rubric.approachExploration;
    }
    if (portfolioWhitespace) {
      base.portfolioGuard = {
        portfolioRoot: portfolioWhitespace.portfolioRoot,
        exclude: portfolioWhitespace.excluded,
        recommendedPolarity: portfolioWhitespace.polarity.recommendedPolarity,
        openCorridors: portfolioWhitespace.recommendedWhitespace.openCorridors.map((c) => c.name),
      };
    }
    if (rubric.recommendedMaxWords) {
      if (!base.scopeBudget || typeof base.scopeBudget !== 'object') {
        base.scopeBudget = {};
      }
      if (!base.scopeBudget.maxWords || (rubric.recommendedMaxWords >= 360 && base.scopeBudget.maxWords < rubric.recommendedMaxWords)) {
        base.scopeBudget.maxWords = rubric.recommendedMaxWords;
      }
    }
    if (outPath) base.evalRubricPath = path.resolve(outPath);
    fs.mkdirSync(path.dirname(absScope), { recursive: true });
    fs.writeFileSync(absScope, JSON.stringify(base, null, 2), 'utf8');
  }

  console.log(
    `[AUTO-RUBRIC] platform=${rubric.platformFramework} | archetype=${rubric.domainArchetype} | profile=${rubric.evalProfile} | tactile=${rubric.creativeFreedom.allowTactileDepth} | chroma=${rubric.creativeFreedom.allowChromaticField} | richInst=${rubric.creativeFreedom.allowRichInstrumentation}${portfolioWhitespace ? ` | portfolio=${portfolioWhitespace.scannedApps}apps(${portfolioWhitespace.polarity.recommendedPolarity})` : ''}${outPath ? ` -> ${path.resolve(outPath)}` : ''}`
  );
  if (!outPath) console.log(JSON.stringify(rubric, null, 2));
}

function sanitizeTraitToken(raw) {
  const input = String(raw || '').trim();
  // Check the original input while email, host and credential delimiters are intact.
  if (/[@/\\]|\b[a-z0-9-]+\.[a-z]{2,}\b/i.test(input) || !auditUpstreamPrivacy(input).passed) return null;
  const s = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s_-]+/g, ' ')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  if (!s || s.length < 2) return null;
  // Block accidental paths, domains, tokens, or secrets
  if (/^(?:sk-|ghp_|gho_|aiza|bearer-|http|https|home-|users-)/.test(s)) return null;
  return s;
}

function getPrimaryTasteProfilePath(explicitPath = null) {
  if (explicitPath) return path.resolve(explicitPath);
  const homes = getCandidateHomes();
  const primaryHome = homes.length ? homes[homes.length - 1] : os.homedir();
  return path.join(primaryHome, '.config', 'gestalt', 'taste-profile.json');
}

function createEmptyTasteProfile() {
  return {
    schemaVersion: 'gestalt-taste-v1',
    updatedAt: new Date().toISOString(),
    totalChoices: 0,
    domainProfiles: {},
    profiles: {},
    choiceHistory: [],
  };
}

function tasteProfilePaths(explicitPath) {
  if (explicitPath) return [path.resolve(explicitPath)];
  return getCandidateHomes().reverse().map((home) => path.join(home, '.config', 'gestalt', 'taste-profile.json'));
}

function loadTasteProfile(explicitPath = null) {
  for (const p of tasteProfilePaths(explicitPath)) {
    if (fs.existsSync(p)) {
      try {
        const parsed = readJsonClean(p);
        return { exists: true, path: p, data: { ...createEmptyTasteProfile(), ...parsed } };
      } catch {}
    }
  }
  return { exists: false, path: getPrimaryTasteProfilePath(explicitPath), data: createEmptyTasteProfile() };
}

function emaVector10D(prev, next, alpha = 0.35) {
  if (!Array.isArray(next) || next.length !== 10) return prev || null;
  if (!Array.isArray(prev) || prev.length !== 10) return next.map((v) => +Number(v).toFixed(4));
  return prev.map((v, i) => +((1 - alpha) * Number(v) + alpha * Number(next[i])).toFixed(4));
}

function updateTasteProfileFromChoice(tasteData, event) {
  const defaults = ANCHOR.tasteProfileDefaults || { emaAlpha: 0.35, maxChoiceHistory: 60, maxTraitsPerProfile: 20 };
  const alpha = defaults.emaAlpha ?? 0.35;
  const profileKey = event.evalProfile || 'editorial-showcase';
  const domain = sanitizeTraitToken(event.domain || '') || 'general';
  if (!tasteData.profiles) tasteData.profiles = {};
  if (!tasteData.domainProfiles) tasteData.domainProfiles = {};
  if (!Array.isArray(tasteData.choiceHistory)) tasteData.choiceHistory = [];

  if (!tasteData.profiles[profileKey]) {
    tasteData.profiles[profileKey] = {
      choices: 0,
      likedCount: 0,
      rejectedCount: 0,
      likedCentroid10D: null,
      rejectedCentroid10D: null,
      preferredQuadrants: {},
      avoidedQuadrants: {},
      preferredTopologies: {},
      avoidedTopologies: {},
      likedTraits: [],
      bannedTraits: [],
    };
  }
  const prof = tasteData.profiles[profileKey];
  prof.choices = Number(prof.choices || 0) + 1;
  tasteData.totalChoices = Number(tasteData.totalChoices || 0) + 1;
  tasteData.domainProfiles[domain] = profileKey;

  for (const item of event.pickedItems || []) {
    prof.likedCount = Number(prof.likedCount || 0) + 1;
    if (Array.isArray(item.features) && item.features.length === 10) {
      prof.likedCentroid10D = emaVector10D(prof.likedCentroid10D, item.features, alpha);
    }
    if (item.quadrant) prof.preferredQuadrants[item.quadrant] = (prof.preferredQuadrants[item.quadrant] || 0) + 1;
    if (item.topology) prof.preferredTopologies[item.topology] = (prof.preferredTopologies[item.topology] || 0) + 1;
  }
  for (const item of event.rejectedItems || []) {
    prof.rejectedCount = Number(prof.rejectedCount || 0) + 1;
    if (Array.isArray(item.features) && item.features.length === 10) {
      prof.rejectedCentroid10D = emaVector10D(prof.rejectedCentroid10D, item.features, alpha);
    }
    if (item.quadrant) prof.avoidedQuadrants[item.quadrant] = (prof.avoidedQuadrants[item.quadrant] || 0) + 1;
    if (item.topology) prof.avoidedTopologies[item.topology] = (prof.avoidedTopologies[item.topology] || 0) + 1;
  }

  const maxTraits = defaults.maxTraitsPerProfile ?? 20;
  const addTraits = (list, incoming) => {
    const set = new Set(Array.isArray(list) ? list : []);
    for (const raw of incoming || []) {
      const tok = sanitizeTraitToken(raw);
      if (tok) set.add(tok);
    }
    return [...set].slice(-maxTraits);
  };
  prof.likedTraits = addTraits(prof.likedTraits, event.likedTraits);
  prof.bannedTraits = addTraits(prof.bannedTraits, event.bannedTraits);
  // Remove contradictions (latest signal wins)
  const latestLiked = new Set((event.likedTraits || []).map(sanitizeTraitToken).filter(Boolean));
  const latestBanned = new Set((event.bannedTraits || []).map(sanitizeTraitToken).filter(Boolean));
  prof.bannedTraits = prof.bannedTraits.filter((t) => !latestLiked.has(t));
  prof.likedTraits = prof.likedTraits.filter((t) => !latestBanned.has(t));

  tasteData.choiceHistory.push({
    at: new Date().toISOString(),
    evalProfile: profileKey,
    domain,
    pickedQuadrants: [...new Set((event.pickedItems || []).map((x) => x.quadrant).filter(Boolean))],
    rejectedQuadrants: [...new Set((event.rejectedItems || []).map((x) => x.quadrant).filter(Boolean))],
    pickedTopologies: [...new Set((event.pickedItems || []).map((x) => x.topology).filter(Boolean))],
    rejectedTopologies: [...new Set((event.rejectedItems || []).map((x) => x.topology).filter(Boolean))],
    likedTraits: [...latestLiked],
    bannedTraits: [...latestBanned],
  });
  const maxHist = defaults.maxChoiceHistory ?? 60;
  if (tasteData.choiceHistory.length > maxHist) {
    tasteData.choiceHistory = tasteData.choiceHistory.slice(-maxHist);
  }
  return tasteData;
}

const TASTE_LOFI_ALLOW_RE = /(?:^|-)(?:dither(?:ing)?|retro|lo-?fi|ink-and-paper|paper-and-ink|ascii-art|halftone)(?:-|$)/i;
function tasteProfileAllowsLoFi(tasteData, evalProfile) {
  const prof = tasteData?.profiles?.[evalProfile] || null;
  if (!prof) return false;
  const liked = Array.isArray(prof.likedTraits) ? prof.likedTraits : [];
  const banned = Array.isArray(prof.bannedTraits) ? prof.bannedTraits : [];
  const hasLiked = liked.some((t) => TASTE_LOFI_ALLOW_RE.test(String(t)));
  const hasExplicitBan = banned.some((t) => /^(?:unmotivated-dithering|ascii-decoration|ink-paper-cosplay|lofi-camouflage)$/i.test(String(t)));
  return hasLiked && !hasExplicitBan;
}

function scoreTasteAffinity(features, quadrant, topology, tasteData, evalProfile) {
  const defaults = ANCHOR.tasteProfileDefaults || { minChoicesForPrior: 2, maxPriorBonus: 4.0 };
  const prof = tasteData?.profiles?.[evalProfile] || null;
  if (!prof || Number(prof.choices || 0) < 1) {
    return { affinity: 0, priorBonus: 0, confidence: 0, distLiked10D: null, distRejected10D: null };
  }
  const choices = Number(prof.choices || 0);
  const confidence = +clamp(choices / 5, 0, 1).toFixed(2);
  let signal = 0;
  let distLiked10D = null;
  let distRejected10D = null;

  if (Array.isArray(features) && features.length === 10) {
    if (Array.isArray(prof.likedCentroid10D) && prof.likedCentroid10D.length === 10) {
      distLiked10D = standardizedDist10D(features, prof.likedCentroid10D);
      signal += clamp((2.8 - distLiked10D) / 2.8, -0.5, 1.0) * 45;
    }
    if (Array.isArray(prof.rejectedCentroid10D) && prof.rejectedCentroid10D.length === 10) {
      distRejected10D = standardizedDist10D(features, prof.rejectedCentroid10D);
      if (distRejected10D < 2.2) signal -= clamp((2.2 - distRejected10D) / 2.2, 0, 1) * 40;
    }
  }
  if (quadrant) {
    const qLike = Number(prof.preferredQuadrants?.[quadrant] || 0);
    const qAvoid = Number(prof.avoidedQuadrants?.[quadrant] || 0);
    if (qLike + qAvoid > 0) signal += ((qLike - qAvoid) / (qLike + qAvoid)) * 20;
  }
  if (topology) {
    const tLike = Number(prof.preferredTopologies?.[topology] || 0);
    const tAvoid = Number(prof.avoidedTopologies?.[topology] || 0);
    if (tLike + tAvoid > 0) signal += ((tLike - tAvoid) / (tLike + tAvoid)) * 20;
  }

  const affinity = +clamp(signal, -100, 100).toFixed(1);
  const minChoices = defaults.minChoicesForPrior ?? 2;
  const maxBonus = defaults.maxPriorBonus ?? 4.0;
  const priorBonus = choices >= minChoices ? +clamp((affinity / 100) * maxBonus * confidence, -maxBonus, maxBonus).toFixed(2) : 0;
  return { affinity, priorBonus, confidence, distLiked10D, distRejected10D };
}

// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// 1b. --validate-spec: Phase A Non-Coding Art Director Spec Gate
// ---------------------------------------------------------------------------
function parseSpecApproach(spec) {
  const raw = spec?.approach ?? spec?.executionApproach ?? spec?.method ?? spec?.paradigm ?? null;
  if (!raw) return null;
  if (typeof raw === 'string') {
    const id = sanitizeTraitToken(raw);
    return id ? { id, label: raw.trim(), method: null, hypothesis: null, tradeoff: null } : null;
  }
  if (typeof raw === 'object' && !Array.isArray(raw)) {
    const rawId = raw.id || raw.slug || raw.name || raw.paradigm || raw.label || '';
    const id = sanitizeTraitToken(rawId);
    if (!id) return null;
    const methodText = raw.method || raw.pipeline || null;
    return {
      id,
      label: String(raw.label || raw.name || raw.id || id).trim(),
      method: methodText ? String(methodText).trim() : null,
      hypothesis: raw.hypothesis ? String(raw.hypothesis).trim() : null,
      tradeoff: raw.tradeoff ? String(raw.tradeoff).trim() : null,
    };
  }
  return null;
}

function cmdValidateSpec() {
  const target = path.resolve(getFlag('--validate-spec'));
  const scopePath = getFlag('--scope', null);
  const feedbackPath = getFlag('--feedback', null);
  const tasteFlag = getFlag('--taste', null);
  const tasteCanvasFlag = getFlag('--taste-canvas', null);
  const cliProfile = getFlag('--profile', null);
  const outPath = getFlag('--out', null);
  if (tasteCanvasFlag === 'true') {
    throw new Error('Usage: --validate-spec <specFileOrDir> --taste-canvas <tasteDir|index.html>');
  }
  const scopeCfg = scopePath && fs.existsSync(path.resolve(scopePath)) ? readJsonClean(path.resolve(scopePath)) : null;
  const studioFb = feedbackPath && fs.existsSync(path.resolve(feedbackPath)) ? readJsonClean(path.resolve(feedbackPath)) : null;
  const tasteLoaded = loadTasteProfile(tasteFlag);
  const scopeBudget = (scopeCfg && scopeCfg.scopeBudget) || {};
  const evalProfile = resolveEvalProfile(scopeCfg, cliProfile);
  const profileCfg = getEvalProfileConfig(evalProfile);
  const adaptiveRubric = resolveAdaptiveRubric(scopeCfg, getFlag('--rubric', null));
  const cf = adaptiveRubric?.creativeFreedom || {};
  const activeTasteProf = tasteLoaded.exists ? tasteLoaded.data.profiles?.[evalProfile] || null : null;
  const resolvedCanvasArg = tasteCanvasFlag || scopeCfg?.tasteCanvas || scopeCfg?.tasteCanvasPath || null;
  const tasteCanvas = resolvedCanvasArg ? parseTasteCanvas(resolvedCanvasArg) : null;

  const files = fs.statSync(target).isDirectory()
    ? walkFiles(target, ['.json']).filter((f) => path.basename(f) !== 'spec-report.json')
    : [target];
  if (!files.length) throw new Error(`No spec JSON files found in ${target}`);

  const requiredKeys = ['id', 'channel', 'worldview', 'typographySystem', 'colorTokens', 'whitespaceTargetPct', 'copyDeck', 'assetManifest', 'responsivePlan'];
  const htmlTagLeakRe = /<(?:!doctype|html|head|body|div|section|main|header|footer|span|style|script|svg|img|button|h[1-6])\b/i;
  const cssBlockLeakRe = /\{[^{}]{0,240}(?:padding|margin|display|background|font-size|grid-template|border-radius)\s*:[^}]+\}/i;
  const clicheSpecCopyRe = /supercharge your|unlock the power|revolutionize your|elevate your workflow|next-gen ai-powered|혁신적인\s*경험|새로운\s*패러다임|차원이\s*다른|완벽한\s*조화/i;
  const arrowCtaRe = /(?:→|↗|->)\s*$/;
  const lofiTropeRe = /\b(?:dither(?:ing|ed)?|bayer|floyd[- ]?steinberg|halftone|ascii[- ]?art|braille[- ]?art|crt[- ]?scanline|scanline(?:s)?|ink\s*(?:&|and|\/)\s*paper|paper\s*(?:&|and|\/)\s*ink|warm\s+paper\s+ink|1[- ]?bit\s+(?:retro|dither|bitmap)|paper[- ]?grain\s+overlay|film[- ]?grain\s+overlay)\b/i;
  const causalMediumRe = /(?:rng|random(?:ness)?|entropy|sha-?256|hash(?:ing|ed)?|bitstream|bitmap\s+output|cryptograph|terminal|cli\b|tui\b|shell|protocol|packet|oscilloscope|synth(?:esizer)?|hardware|e-?ink|risograph|letterpress|print(?:ed)?\s+manual|specimen|signal|sensor|telemetry|matrix|data-driven|derived\s+from|generated\s+from|maps?\s+\S+\s+to|난수|해시|엔트로피|터미널|인쇄|데이터|신호|비트|하드웨어|매체|실시간|출력|시각화)/i;

  const results = [];
  let hardFailures = 0;

  for (const f of files) {
    const spec = readJsonClean(f);
    const errors = [];
    const warnings = [];
    for (const k of requiredKeys) {
      if (spec[k] === undefined || spec[k] === null) errors.push(`Missing required key "${k}"`);
    }
    const rawValues = JSON.stringify(spec);
    if (htmlTagLeakRe.test(rawValues)) errors.push('Code leak detected: HTML markup found inside non-coding Art Director spec');
    if (cssBlockLeakRe.test(rawValues)) errors.push('Code leak detected: CSS declaration block found inside Art Director spec');
    if (clicheSpecCopyRe.test(rawValues)) errors.push('Copy cliché detected inside spec copyDeck/worldview');

    const allowedTopologies = Array.isArray(ANCHOR.topologyArchetypes)
      ? ANCHOR.topologyArchetypes
      : ['typo-object-interleave', 'full-bleed-poster', 'multi-device-showcase', 'dense-app-workspace', 'hardware-instrument', 'editorial-split'];
    const ch = String(spec.channel || '').toUpperCase();
    const topology = spec.topology ? String(spec.topology).trim().toLowerCase() : null;
    if (topology && !allowedTopologies.includes(topology)) {
      errors.push(`Invalid topology "${topology}" (expected one of: ${allowedTopologies.join(', ')})`);
    }
    const hasLayerDepthPlan = Boolean(
      spec.layerDepthPlan &&
      typeof spec.layerDepthPlan === 'object' &&
      (spec.layerDepthPlan.foreground || spec.layerDepthPlan.background || spec.layerDepthPlan.midground)
    );
    const assets = Array.isArray(spec.assetManifest) ? spec.assetManifest : [];
    if ((ch === 'CH-1' || ch === 'CH-2') && !assets.some((a) => a && /(?:image|photo|raster|3d|render|cutout)/i.test(String(a.type || '')) && a.path)) {
      errors.push(`${ch} requires at least one bespoke raster image asset ({ type: "image"|"photo"|"cutout", path: "..." }) in assetManifest`);
    }

    const deck = spec.copyDeck || {};
    if (deck.primaryCta && arrowCtaRe.test(String(deck.primaryCta).trim())) {
      errors.push(`primaryCta "${deck.primaryCta}" ends with cliché arrow glyph`);
    }
    const secList = Array.isArray(deck.sections) ? deck.sections : [];
    if (scopeBudget.maxSections && secList.length > scopeBudget.maxSections) {
      errors.push(`copyDeck.sections (${secList.length}) exceeds scopeBudget.maxSections (${scopeBudget.maxSections})`);
    }
    const effectiveMaxWords = Number(scopeBudget.maxWords || adaptiveRubric?.recommendedMaxWords || 0);
    const copyWords = [deck.headline, deck.subhead, deck.primaryCta, ...secList].filter(Boolean).join(' ').trim().split(/\s+/).filter(Boolean).length;
    if (effectiveMaxWords && copyWords > effectiveMaxWords) {
      warnings.push(`Spec copyDeck word count (${copyWords}) approaches/exceeds scopeBudget.maxWords (${effectiveMaxWords})`);
    }
    const minWs = topology === 'full-bleed-poster' || topology === 'dense-app-workspace' ? 22 : 40;
    if (typeof spec.whitespaceTargetPct === 'number' && spec.whitespaceTargetPct < minWs) {
      warnings.push(`Low whitespaceTargetPct (${spec.whitespaceTargetPct}% < ${minWs}%) risks crowded layout`);
    }

    const isWildcard = Boolean(spec.wildcard === true || String(spec.role || '').toLowerCase() === 'wildcard');
    const radicalHook = typeof spec.radicalHook === 'string' && spec.radicalHook.trim().length > 0 ? spec.radicalHook.trim() : null;
    const uiArchitecture = typeof spec.uiArchitecture === 'string' ? spec.uiArchitecture.trim().toLowerCase() : null;
    const density = typeof spec.density === 'string' ? spec.density.trim().toLowerCase() : null;
    const themeTone = typeof spec.themeTone === 'string' ? spec.themeTone.trim().toLowerCase() : null;
    const mediumJustification = typeof spec.mediumJustification === 'string' ? spec.mediumJustification.trim() : '';
    const specNarrative = JSON.stringify({
      worldview: spec.worldview,
      typographySystem: spec.typographySystem,
      colorTokens: spec.colorTokens,
      assetManifest: spec.assetManifest,
      radicalHook: spec.radicalHook,
      themeTone: spec.themeTone,
    });
    const lofiTropeDetected = lofiTropeRe.test(specNarrative);
    const tasteAllowsLoFi = tasteLoaded.exists && tasteProfileAllowsLoFi(tasteLoaded.data, evalProfile);
    const mediumJustified = !lofiTropeDetected || tasteAllowsLoFi || (mediumJustification.length >= 24 && causalMediumRe.test(mediumJustification));
    if (lofiTropeDetected && !mediumJustified) {
      warnings.push('Unmotivated lo-fi/signal-inversion trope detected without causal "mediumJustification" (explain how the subject\'s data or physical medium intrinsically requires it, not just retro vibe)');
    }
    const aestheticFamily = typeof spec.aestheticFamily === 'string' ? spec.aestheticFamily.trim().toLowerCase() : null;
    const approachInfo = parseSpecApproach(spec);

    if (
      evalProfile === 'product-ui' &&
      !isWildcard &&
      !cf.allowRichInstrumentation &&
      !cf.allowTactileDepth &&
      (topology === 'full-bleed-poster' || topology === 'typo-object-interleave' || topology === 'hardware-instrument')
    ) {
      warnings.push(`evalProfile=product-ui prefers functional workspace topologies over "${topology}" (reserve dramatic topologies for wildcard or editorial-showcase)`);
    }
    if (isWildcard) {
      if (!radicalHook || radicalHook.length < 16) {
        warnings.push('Wildcard spec should declare a concrete "radicalHook" (>=16 chars) naming the convention it breaks');
      }
      if (topology === 'editorial-split' && evalProfile === 'editorial-showcase') {
        warnings.push('Wildcard spec uses safe "editorial-split" topology; wildcards should break out of 2-column split');
      }
    }

    if (errors.length) hardFailures += errors.length;
    results.push({
      file: path.basename(f),
      id: spec.id || path.basename(f, '.json'),
      channel: ch,
      topology,
      approach: approachInfo?.id || null,
      approachLabel: approachInfo?.label || null,
      approachMethod: approachInfo?.method || null,
      approachHypothesis: approachInfo?.hypothesis || null,
      approachTradeoff: approachInfo?.tradeoff || null,
      uiArchitecture,
      density,
      themeTone,
      aestheticFamily,
      isWildcard,
      radicalHook,
      lofiTropeDetected,
      mediumJustified,
      hasLayerDepthPlan,
      valid: errors.length === 0,
      copyWords,
      sectionCount: secList.length,
      errors,
      warnings,
    });
  }

  // Score each valid spec for Best-of-N Multi-Model Art Director Tournament (--select-top N)
  const selectTop = Number(getFlag('--select-top', '0'));
  const requireWildcard = argv.includes('--require-wildcard');
  const cliMinApproaches = Number(getFlag('--min-approaches', '0'));
  const scopeMinApproaches = Number(
    scopeCfg?.approachExploration?.minDistinctApproaches ??
    scopeCfg?.adaptiveRubric?.approachExploration?.minDistinctApproaches ??
    scopeBudget.minApproaches ??
    0
  );
  const requireApproachDiv = argv.includes('--require-approach-diversity');
  const minApproaches = cliMinApproaches > 0
    ? Math.floor(cliMinApproaches)
    : (scopeMinApproaches > 0 ? Math.floor(scopeMinApproaches) : (requireApproachDiv ? Math.min(2, Math.max(1, selectTop || results.length)) : 0));
  const maxEditorialSplits = ANCHOR.topologyDefaults?.maxEditorialSplitsPerEpoch ?? 1;
  for (const r of results) {
    const spec = readJsonClean(path.isAbsolute(r.file) ? r.file : (fs.statSync(target).isDirectory() ? path.join(target, r.file) : target));
    const ws = Number(spec.whitespaceTargetPct || 50);
    const colorCount = Object.keys(spec.colorTokens || {}).length;
    const assetCount = Array.isArray(spec.assetManifest) ? spec.assetManifest.length : 0;
    const hasDirectorModel = spec.directorModel || spec.authorModel || 'default-director';
    const maxCopyTarget = Number(scopeBudget.maxWords || adaptiveRubric?.recommendedMaxWords || 90);
    const wsIdealLow = r.topology === 'full-bleed-poster' || r.topology === 'dense-app-workspace' ? 25 : 50;
    const wsScore = ws >= wsIdealLow && ws <= 85 ? 26 : 16;
    const copyConciseScore = r.copyWords >= 12 && r.copyWords <= maxCopyTarget ? 26 : 14;
    const tokenScore = Math.min(16, colorCount * 4);
    const assetScore = Math.min(16, assetCount * 8);
    const topoScore = r.topology ? (r.topology === 'editorial-split' ? 8 : 12) : 0;
    const depthBonus = r.topology === 'typo-object-interleave' && r.hasLayerDepthPlan ? 6 : 0;
    const wildcardBonus = r.isWildcard && r.radicalHook && r.radicalHook.length >= 16 && r.topology !== 'editorial-split' ? 5 : 0;
    let feedbackAdj = 0;
    if (studioFb) {
      const prunedIds = Array.isArray(studioFb.pruned) ? studioFb.pruned : [];
      if (prunedIds.includes(r.id)) {
        r.warnings.push('Spec id was marked pruned in studio-feedback.json');
        feedbackAdj -= 8;
      }
      if (studioFb.topologyDonor && (r.id === studioFb.topologyDonor || (studioFb.targetTopology && r.topology === studioFb.targetTopology))) {
        feedbackAdj += 4;
      }
      const rejectedApproaches = Array.isArray(studioFb.rejectedApproaches) ? studioFb.rejectedApproaches : [];
      const positiveApproaches = [
        ...(Array.isArray(studioFb.pickedApproaches) ? studioFb.pickedApproaches : []),
        ...(Array.isArray(studioFb.hybridApproaches) ? studioFb.hybridApproaches : []),
      ];
      if (r.approach && rejectedApproaches.includes(r.approach)) {
        r.warnings.push(`Execution approach "${r.approach}" was rejected in studio-feedback.json`);
        feedbackAdj -= 8;
      } else if (r.approach && positiveApproaches.includes(r.approach)) {
        feedbackAdj += 4;
      }
    }
    let tasteAdj = 0;
    if (activeTasteProf) {
      const specText = JSON.stringify(spec).toLowerCase();
      const matchedBanned = (activeTasteProf.bannedTraits || []).filter((t) => specText.includes(t.replace(/-/g, ' ')) || specText.includes(t));
      const matchedLiked = (activeTasteProf.likedTraits || []).filter((t) => specText.includes(t.replace(/-/g, ' ')) || specText.includes(t));
      if (matchedBanned.length && !r.isWildcard) {
        r.warnings.push(`Matches local banned taste trait(s): ${matchedBanned.join(', ')}`);
        tasteAdj -= Math.min(8, matchedBanned.length * 4);
      }
      if (matchedLiked.length) tasteAdj += Math.min(6, matchedLiked.length * 2);
      if (r.topology && (activeTasteProf.preferredTopologies?.[r.topology] || 0) > (activeTasteProf.avoidedTopologies?.[r.topology] || 0)) {
        tasteAdj += 2;
      }
    }
    r.directorModel = hasDirectorModel;
    r.specScore = r.valid ? +clamp(wsScore + copyConciseScore + tokenScore + assetScore + topoScore + depthBonus + wildcardBonus + feedbackAdj + tasteAdj - r.warnings.length * 6, 0, 100).toFixed(1) : 0;
  }

  let selectedSpecs = results.filter((r) => r.valid);
  if (selectTop > 0 && selectedSpecs.length > selectTop) {
    // Pass 0: Wildcard Director Slot reservation (guarantees at least 1 boundary-breaking wildcard when available)
    const sorted = [...selectedSpecs].sort((a, b) => b.specScore - a.specScore);
    const chosen = [];
    const topWildcard = sorted.find((s) => s.isWildcard && s.topology !== 'editorial-split') || sorted.find((s) => s.isWildcard);
    if (topWildcard) chosen.push(topWildcard);

    const uiAxes = evalProfile === 'product-ui' ? (profileCfg.divergenceAxes || []) : [];
    const secondaryAxes = evalProfile === 'system-polish' ? [] : ['aestheticFamily'];
    while (chosen.length < selectTop) {
      const remaining = sorted.filter((s) => !chosen.some((c) => c.id === s.id));
      if (!remaining.length) break;
      const splitCount = chosen.filter((c) => c.topology === 'editorial-split').length;
      const eligible = remaining.filter((s) => s.topology !== 'editorial-split' || splitCount < maxEditorialSplits);
      const pool = eligible.length ? eligible : remaining;
      let best = pool[0];
      let bestCoverage = -1;
      for (const candidate of pool) {
        const addsValue = (axis) => candidate[axis] && !chosen.some((c) => c[axis] === candidate[axis]);
        // Execution approach diversity leads whenever specs declare competing paradigms (prevents premature pipeline lock-in).
        const coverage =
          8 * (addsValue('approach') ? 1 : 0) +
          5 * uiAxes.filter(addsValue).length +
          2 * ['channel', 'topology'].filter(addsValue).length +
          secondaryAxes.filter(addsValue).length;
        if (coverage > bestCoverage) {
          best = candidate;
          bestCoverage = coverage;
        }
      }
      chosen.push(best);
    }
    selectedSpecs = chosen;
  }

  const channelsCovered = [...new Set(selectedSpecs.map((r) => r.channel).filter(Boolean))];
  const aestheticFamiliesCovered = [...new Set(selectedSpecs.map((r) => r.aestheticFamily).filter(Boolean))];
  const topoCounts = {};
  const approachCounts = {};
  for (const s of selectedSpecs) {
    if (s.topology) topoCounts[s.topology] = (topoCounts[s.topology] || 0) + 1;
    if (s.approach) approachCounts[s.approach] = (approachCounts[s.approach] || 0) + 1;
  }
  const topologiesCovered = Object.keys(topoCounts);
  const duplicateTopologies = Object.entries(topoCounts).filter(([, cnt]) => cnt > 1).map(([k]) => k);
  const topologyDiversityScore = selectedSpecs.length
    ? +((topologiesCovered.length / selectedSpecs.length) * 100).toFixed(1)
    : 0;
  const approachesCovered = Object.keys(approachCounts);
  const duplicateApproaches = Object.entries(approachCounts).filter(([, cnt]) => cnt > 1).map(([k]) => k);
  const specsWithApproachCount = selectedSpecs.filter((s) => Boolean(s.approach)).length;
  const approachDiversityScore = specsWithApproachCount
    ? +((approachesCovered.length / specsWithApproachCount) * 100).toFixed(1)
    : null;
  const approachGatePassed = minApproaches <= 0 || approachesCovered.length >= minApproaches;
  const wildcardPoolCount = results.filter((r) => r.valid && r.isWildcard).length;
  const wildcardIds = selectedSpecs.filter((s) => s.isWildcard).map((s) => s.id);
  const epochWarnings = [];
  if ((topoCounts['editorial-split'] || 0) > maxEditorialSplits) {
    epochWarnings.push(`Selected specs include ${topoCounts['editorial-split']} editorial-split layouts (> cap ${maxEditorialSplits}); diversify spatial topology.`);
  }
  if (requireWildcard && wildcardIds.length === 0) {
    epochWarnings.push('Wildcard slot requested (--require-wildcard) but zero valid wildcard specs ("wildcard": true / "role": "wildcard") were submitted.');
  }
  if (selectedSpecs.length > 1 && specsWithApproachCount === selectedSpecs.length && approachesCovered.length === 1) {
    epochWarnings.push(`Approach collapse detected: all ${selectedSpecs.length} selected specs share one execution approach ("${approachesCovered[0]}"); explore distinct technical/production approaches in parallel before committing.`);
  }
  if (!approachGatePassed) {
    const msg = `Approach diversity gate failed: selected specs cover ${approachesCovered.length} distinct approach(es) [${approachesCovered.join(', ')}] < required --min-approaches ${minApproaches}. Declare distinct "approach" paradigms across Epoch 0 specs instead of locking into one pipeline.`;
    epochWarnings.push(msg);
    hardFailures += 1;
  }

  const focusRingHandoffBlock =
    adaptiveRubric?.builderFocusPromptBlock ||
    [
      '## Frontend Focus-Ring & :focus-visible Builder Contract',
      '- Suppress pointer-triggered bounding-box outlines on focusable <svg> dials/sliders (outline-none / outline: none on the <svg>) and scope keyboard :focus-visible rings cleanly to the interactive thumb/control surface without overlapping tick labels or clipping inside overflow: hidden.',
      '- Never strip outline: none / outline-none without providing a clear, accessible :focus-visible indicator.',
    ].join('\n');
  const loadingSkeletonHandoffBlock =
    adaptiveRubric?.builderLoadingPromptBlock ||
    [
      '## Frontend Loading, Skeleton & Reload QA Builder Contract',
      '- Match the exact loaded grid, column structure, card/panel count, shapes, and approximate heights during reload/initial fetch (keep CLS <= 0.10 and avoid >18% height jumps).',
      '- Mirror surface polarity and border radii, never flash blank screens, bare "Loading..." text, or premature empty/offline/error states before initial fetches settle, and respect prefers-reduced-motion on shimmer/pulse animations.',
    ].join('\n');

  const builderHandoff = tasteCanvas
    ? selectedSpecs.map((s) => ({
        id: s.id,
        channel: s.channel,
        topology: s.topology,
        ...(s.approach ? { approach: s.approach, approachLabel: s.approachLabel, approachMethod: s.approachMethod, approachHypothesis: s.approachHypothesis } : {}),
        directorModel: s.directorModel,
        tasteRootTokens: tasteCanvas.rootTokens,
        tasteRootCssBlock: tasteCanvas.rootCssBlock,
        tasteNumericRules: tasteCanvas.numericRules,
        tasteBuilderPromptBlock: tasteCanvas.builderPromptBlock,
        focusRingPromptBlock: focusRingHandoffBlock,
        loadingSkeletonPromptBlock: loadingSkeletonHandoffBlock,
      }))
    : undefined;

  const report = {
    valid: hardFailures === 0,
    evalProfile,
    tasteProfileApplied: Boolean(activeTasteProf),
    tasteCanvasApplied: Boolean(tasteCanvas),
    ...(tasteCanvas ? { tasteCanvas, builderHandoff } : {}),
    builderFocusPromptBlock: focusRingHandoffBlock,
    builderLoadingPromptBlock: loadingSkeletonHandoffBlock,
    specCount: results.length,
    selectedCount: selectedSpecs.length,
    selectedIds: selectedSpecs.map((s) => s.id),
    wildcardPoolCount,
    wildcardSelected: wildcardIds.length > 0,
    wildcardIds,
    channelsCovered,
    aestheticFamiliesCovered,
    ...(adaptiveRubric?.selectedAestheticFamilies ? { recommendedAestheticFamilies: adaptiveRubric.selectedAestheticFamilies.map((f) => f.id) } : {}),
    topologiesCovered,
    duplicateTopologies,
    topologyDiversityScore,
    approachesCovered,
    approachCounts,
    duplicateApproaches,
    approachDiversityScore,
    minApproachesRequired: minApproaches,
    approachGatePassed,
    epochWarnings,
    hardFailures,
    results,
  };

  if (outPath) {
    const absOut = path.resolve(outPath);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, JSON.stringify(report, null, 2), 'utf8');
  }
  for (const r of results) {
    const picked = selectedSpecs.some((s) => s.id === r.id) ? ' [SELECTED]' : '';
    const appTag = r.approach ? `, approach=${r.approach}` : '';
    if (r.valid) console.log(`[SPEC OK]   ${r.id} (${r.channel}, topo=${r.topology || 'auto'}${appTag}, model=${r.directorModel}, score=${r.specScore}, words=${r.copyWords})${picked}`);
    else console.error(`[SPEC FAIL] ${r.id}: ${r.errors.join(' | ')}`);
  }
  if (tasteCanvas) {
    console.log(`[TASTE-CANVAS] Injected ${tasteCanvas.rootTokenCount} :root token(s) + ${tasteCanvas.numericRules.length} numeric rule(s) from ${tasteCanvas.source}.`);
  }
  if (hardFailures > 0) {
    console.error(`[FAIL] Art Director spec gate failed with ${hardFailures} error(s).`);
    process.exit(1);
  }
  console.log(`[OK] Validated ${results.length} Art Director spec(s) across channels [${channelsCovered.join(', ')}] (Selected=${selectedSpecs.length}).`);
}

// ---------------------------------------------------------------------------
// 2. --check-code: 1st-, 2nd-, 3rd-, and 4th-Order AI Slop + Scope Static Gate
// ---------------------------------------------------------------------------
const FLOOR_RULES = [
  { id: 'placeholder-url', re: /via\.placeholder\.com|placehold\.co|lorem ipsum/i, msg: 'Placeholder URL or Lorem Ipsum' },
  { id: 'empty-src', re: /\bsrc\s*=\s*["']\s*["']/, msg: 'Empty media src' },
  { id: 'todo-left', re: /\bTODO\b|\bFIXME\b/, msg: 'Unresolved TODO/FIXME' },
];

const REFLEX_RULES = [
  // 1st-Order AI Slop
  { id: 'slop1-purple', re: /#6366f1|#8b5cf6|#7c3aed|from-purple-|from-indigo-/i, msg: '1st-Order Slop: default purple/indigo SaaS gradient' },
  { id: 'slop1-copy', re: /supercharge your|unlock the power|revolutionize your|elevate your workflow|next-gen ai-powered/i, msg: '1st-Order Slop: cliché AI SaaS hero copy' },
  { id: 'slop1-emoji', re: /(?:^|>|\s)[🚀✨💡🔥⚡🎯🧠🤖]\s/u, msg: '1st-Order Slop: decorative emoji bullet' },
  // 2nd-Order AI Slop (faux-editorial cream+serif+props monoculture)
  { id: 'slop2-cream-serif', re: /(#f3efe6|#f4f1ea|#f4efe6)[\s\S]{0,3000}instrument\s+serif|instrument\s+serif[\s\S]{0,3000}(#f3efe6|#f4f1ea|#f4efe6)/i, msg: '2nd-Order Slop: default cream paper + Instrument Serif cliché' },
  { id: 'slop2-fake-props', re: /paperclip|composing[- ]?stick|thermal[- ]?receipt|검수필|검도필/i, msg: '2nd-Order Slop: recycled faux-nostalgia CSS prop (paperclip/receipt/stamp)' },
  { id: 'slop2-micro-telemetry', re: /\b(?:PLATE\s+0\d|CAT\.\s+0\d|SYS\.ONLINE|FIG\.\s+0\d\s*[—\/-]|ARCHIVE\s*·)\b/, msg: '2nd-Order Slop: gratuitous micro-telemetry eyebrow chrome' },
  // 2.5-Order Frontier AI Slop (Signal-Inversion Lo-Fi / Dither / ASCII / Ink-Paper Cosplay)
  { id: 'slop2b-ascii-banner', re: /[░▒▓█]{8,}|[\u2800-\u28FF]{16,}|(?:[┌┐└┘├┤┬┴┼╔╗╚╝╠╣╦╩╬═─]{6,}[^\n]*\n){2,}/u, msg: '2.5-Order Slop: decorative Unicode block/braille/box-drawing ASCII banner (override with domain reason if real CLI/data output)' },
  { id: 'slop2b-lofi-overlay', re: /feTurbulence[\s\S]{0,1200}(?:position\s*:\s*fixed|inset\s*:\s*0|100v[wh]|pointer-events\s*:\s*none)|(?:position\s*:\s*fixed|inset\s*:\s*0|pointer-events\s*:\s*none)[\s\S]{0,1200}feTurbulence|repeating-linear-gradient\([\s\S]{0,160}?(?:0px|1px|2px)[\s\S]{0,60}?(?:2px|3px|4px)|(?:bayer|floyd[-_]?steinberg|ordered[-_]?dither)[\s\S]{0,600}(?:overlay|backdrop|full[-_]?bleed|100v[wh]|100%)/i, msg: '2.5-Order Slop: full-screen grain/CRT scanline/dither camouflage overlay (override if intrinsically justified by domain medium)' },
  { id: 'slop2b-ink-paper-cosplay', re: /(?:data-theme|aria-label|title|toggle|mode)[\s\S]{0,120}(?:ink\s*(?:&|and|\/|vs\.?)\s*paper|paper\s*(?:&|and|\/|vs\.?)\s*ink)|\b(?:ink\s*(?:&|and)\s*paper|paper\s*(?:&|and)\s*ink)\s+mode\b/i, msg: '2.5-Order Slop: cosmetic "Ink & Paper" light/dark mode rebranding (override only when genuinely print/e-ink medium-driven)' },
  // 3rd-Order AI Slop (clean Swiss-grid newsletter wireframe skeleton)
  { id: 'slop3-wireframe-eyebrow', re: /\b(?:IN THIS ISSUE|WEEKLY DISPATCH|EVERY THURSDAY|FORM FOLLOWS|MONOGRAPH 0\d)\b/i, msg: '3rd-Order Slop: formulaic English monospace wireframe eyebrow chrome' },
  { id: 'slop3-rule-sandwich', re: /masthead[\s\S]{0,2500}border-bottom[\s\S]{0,6000}(?:<ol>|01[\s\S]{0,600}02[\s\S]{0,600}03)[\s\S]{0,3000}footer/i, msg: '3rd-Order Slop: predictable Masthead-Rule -> Hero -> 01/02/03 List -> Footer-Rule LLM wireframe' },
  // 4th-Order Content & Copy Slop (Contra 11-Dim AI Tells)
  { id: 'slop4-arrow-spam', re: /(?:→|↗|->)\s*<\/(?:button|a)>/i, msg: '4th-Order Slop: trailing directional arrow glyph on CTA/link' },
  { id: 'slop4-single-italic-headline', re: /<h[1-3][^>]*>(?:(?!<\/h[1-3]>)[\s\S])*<(?:em|i)\b[^>]*>[^<]{2,28}<\/(?:em|i)>(?:(?!<\/h[1-3]>)[\s\S])*<\/h[1-3]>/i, msg: '4th-Order Slop: formulaic single-word italic inside display headline' },
  { id: 'slop4-eyebrow-stack', re: /(?:<span[^>]*>[A-Z0-9 .·\/_-]{4,28}<\/span>\s*){3,}/, msg: '4th-Order Slop: stacked uppercase micro-eyebrow span chrome' },
  { id: 'slop4-ko-cliche', re: /혁신적인\s*경험|새로운\s*패러다임|차원이\s*다른|완벽한\s*조화|미래를\s*여는|당신만의\s*특별한/, msg: '4th-Order Slop: generic Korean marketing AI cliché' },
  { id: 'slop4-fake-social-proof', re: /trusted by \d[\d,]*\+?\s*(?:teams|companies|users)|★★★★★\s*4\.\d\/5/i, msg: '4th-Order Slop: fabricated social-proof metric or star rating' },
];

function stripCommentsForFocusCheck(src) {
  return String(src || '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ');
}

function extractOpeningTags(src, tagName) {
  const out = [];
  const lower = src.toLowerCase();
  const needle = `<${tagName.toLowerCase()}`;
  let i = 0;
  while (i < src.length) {
    const idx = lower.indexOf(needle, i);
    if (idx === -1) break;
    const after = src[idx + needle.length];
    if (after && !/[\s/>]/.test(after)) {
      i = idx + needle.length;
      continue;
    }
    let j = idx + needle.length;
    let quote = null;
    let braceDepth = 0;
    while (j < src.length) {
      const ch = src[j];
      if (quote) {
        if (ch === '\\') { j += 2; continue; }
        if (ch === quote) quote = null;
      } else {
        if (ch === '"' || ch === "'" || ch === '`') quote = ch;
        else if (ch === '{') braceDepth++;
        else if (ch === '}' && braceDepth > 0) braceDepth--;
        else if (ch === '>' && braceDepth === 0) {
          out.push(src.slice(idx, j + 1));
          j++;
          break;
        }
      }
      j++;
    }
    i = j;
  }
  return out;
}

function extractCssRulesForFocusCheck(src) {
  const rules = [];
  const styleBlocks = [];
  const styleRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let m;
  while ((m = styleRe.exec(src))) styleBlocks.push(m[1]);
  const combinedCss = styleBlocks.length ? styleBlocks.join('\n') : (/\{[\s\S]*:[\s\S]*\}/.test(src) && !/<[a-z]/i.test(src) ? src : '');
  if (!combinedCss) return rules;

  function parseBlock(cssText) {
    let i = 0;
    while (i < cssText.length) {
      const open = cssText.indexOf('{', i);
      if (open === -1) break;
      const selectorRaw = cssText.slice(i, open).trim();
      let depth = 1;
      let j = open + 1;
      while (j < cssText.length && depth > 0) {
        if (cssText[j] === '{') depth++;
        else if (cssText[j] === '}') depth--;
        j++;
      }
      const body = cssText.slice(open + 1, Math.max(open + 1, j - 1)).trim();
      if (/^@(?:media|supports|layer|container)\b/i.test(selectorRaw)) {
        parseBlock(body);
      } else if (selectorRaw && !selectorRaw.startsWith('@')) {
        rules.push({ selector: selectorRaw, body });
      }
      i = j;
    }
  }
  parseBlock(combinedCss);
  return rules;
}

function escapeRegExpSimple(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function selectorDirectlyTargetsSvg(selectorList, svgMeta) {
  const parts = String(selectorList || '').split(',');
  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) continue;
    // Take rightmost compound selector outside [...] attribute selectors
    let lastCombinator = -1;
    let bracketDepth = 0;
    let parenDepth = 0;
    for (let i = 0; i < part.length; i++) {
      const ch = part[i];
      if (ch === '[') bracketDepth++;
      else if (ch === ']' && bracketDepth > 0) bracketDepth--;
      else if (ch === '(') parenDepth++;
      else if (ch === ')' && parenDepth > 0) parenDepth--;
      else if (bracketDepth === 0 && parenDepth === 0 && /[\s>+~]/.test(ch)) lastCombinator = i;
    }
    const right = part.slice(lastCombinator + 1).trim();
    if (!right) continue;
    const base = right.replace(/:{1,2}[a-z-]+(?:\([^)]*\))?/gi, '');
    if (/^svg(?:$|[\s.#[:])/i.test(base)) return true;
    if (svgMeta.id && new RegExp(`#${escapeRegExpSimple(svgMeta.id)}(?![a-zA-Z0-9_-])`).test(base)) return true;
    if (svgMeta.classes.some((c) => new RegExp(`\\.${escapeRegExpSimple(c)}(?![a-zA-Z0-9_-])`).test(base))) return true;
    if (svgMeta.role && new RegExp(`\\[role\\s*=\\s*["']?${escapeRegExpSimple(svgMeta.role)}["']?\\]`, 'i').test(base)) return true;
  }
  return false;
}

function cssBodyHasVisibleOutline(body) {
  const decls = String(body || '').split(';');
  for (const d of decls) {
    const idx = d.indexOf(':');
    if (idx === -1) continue;
    const prop = d.slice(0, idx).trim().toLowerCase();
    const val = d.slice(idx + 1).trim().toLowerCase().replace(/\s*!important\s*$/, '');
    if (prop === 'outline' && val && !/^(?:none|0(?:px)?|0\s+none)$/.test(val)) return true;
    if (prop === 'outline-style' && val && val !== 'none' && val !== 'hidden') return true;
    if (prop === 'outline-width' && val && !/^0(?:px|em|rem)?$/.test(val)) return true;
  }
  return false;
}

function cssBodySuppressesOutline(body) {
  const decls = String(body || '').split(';');
  for (const d of decls) {
    const idx = d.indexOf(':');
    if (idx === -1) continue;
    const prop = d.slice(0, idx).trim().toLowerCase();
    const val = d.slice(idx + 1).trim().toLowerCase().replace(/\s*!important\s*$/, '');
    if (prop === 'outline' && /^(?:none|0(?:px)?|0\s+none)$/.test(val)) return true;
    if (prop === 'outline-style' && val === 'none') return true;
    if (prop === 'outline-width' && /^0(?:px|em|rem)?$/.test(val)) return true;
  }
  return false;
}

function cssBodyHasNonEmptyFocusCue(body) {
  const decls = String(body || '').split(';');
  for (const d of decls) {
    const idx = d.indexOf(':');
    if (idx === -1) continue;
    const prop = d.slice(0, idx).trim().toLowerCase();
    const val = d.slice(idx + 1).trim().toLowerCase().replace(/\s*!important\s*$/, '');
    if (!prop || !val) continue;
    if (prop === 'outline' && /^(?:none|0(?:px)?|0\s+none)$/.test(val)) continue;
    if (prop === 'outline-style' && (val === 'none' || val === 'hidden')) continue;
    if (prop === 'outline-width' && /^0(?:px|em|rem)?$/.test(val)) continue;
    if (prop === 'box-shadow' && val === 'none') continue;
    return true;
  }
  return false;
}

function auditSourceFocusRingHygiene(src) {
  const clean = stripCommentsForFocusCheck(src);
  const cssRules = extractCssRulesForFocusCheck(clean);
  const warnings = [];

  // 1. Focusable <svg tabIndex/tabindex="0"> applying or inheriting a bounding-box outline
  const svgTags = extractOpeningTags(clean, 'svg');
  let flaggedSvgOutline = false;
  for (const tag of svgTags) {
    const focusableMatch = /\btabindex\s*=\s*(?:["']\s*(\d+)\s*["']|\{\s*(\d+)\s*\}|\{\s*["']\s*(\d+)\s*["']\s*\})/i.exec(tag);
    if (!focusableMatch) continue;
    const idMatch = /\bid\s*=\s*["']([^"']+)["']/i.exec(tag);
    const roleMatch = /\brole\s*=\s*["']([^"']+)["']/i.exec(tag);
    const classMatches = [];
    const clsRe = /\bclass(?:Name)?\s*=\s*(?:"([^"]*)"|'([^']*)'|\{`([^`]*)`\}|\{"([^"]*)"\}|\{'([^']*)'\})/gi;
    let cm;
    while ((cm = clsRe.exec(tag))) {
      const val = cm[1] || cm[2] || cm[3] || cm[4] || cm[5] || '';
      for (const tok of val.split(/\s+/)) {
        if (tok && !tok.includes('${')) classMatches.push(tok);
      }
    }
    const svgMeta = {
      id: idMatch ? idMatch[1] : null,
      role: roleMatch ? roleMatch[1] : null,
      classes: classMatches,
    };

    const hasTagDirectOutline =
      /(?:^|[\s"'`{])(?:(?:focus|focus-visible):)?outline-(?!(?:none|0|hidden)\b)[a-z0-9[\]\/.-]+/i.test(tag) ||
      /(?:^|[\s"'`{])(?:focus|focus-visible):outline(?=$|[\s"'`}])/i.test(tag) ||
      /\bstyle\s*=\s*(?:"[^"]*\boutline(?:-(?:width|style|color|offset))?\s*:\s*(?!none\b|0(?:px)?\b)[^"]*"|'[^']*\boutline(?:-(?:width|style|color|offset))?\s*:\s*(?!none\b|0(?:px)?\b)[^']*'|\{\{[^}]*\boutline(?:Width|Style|Color|Offset)?\s*:\s*["'`]?(?!none\b|0(?:px)?\b)[^}]*\}\})/i.test(tag);

    const hasTagSuppressedOutline =
      /(?:^|[\s"'`{])(?:focus:)?outline-(?:none|0)\b/i.test(tag) ||
      /\bstyle\s*=\s*(?:"[^"]*\boutline(?:-style)?\s*:\s*(?:none|0(?:px)?)\b[^"]*"|'[^']*\boutline(?:-style)?\s*:\s*(?:none|0(?:px)?)\b[^']*'|\{\{[^}]*\boutline(?:Style)?\s*:\s*["'`]?(?:none|0(?:px)?)\b[^}]*\}\})/i.test(tag);

    let hasCssDirectOutline = false;
    let hasCssSuppressedOutline = false;
    for (const rule of cssRules) {
      if (!selectorDirectlyTargetsSvg(rule.selector, svgMeta)) continue;
      if (cssBodyHasVisibleOutline(rule.body)) hasCssDirectOutline = true;
      if (cssBodySuppressesOutline(rule.body) && !/:focus-visible\b/i.test(rule.selector)) {
        hasCssSuppressedOutline = true;
      }
    }

    if (hasTagDirectOutline || hasCssDirectOutline || !(hasTagSuppressedOutline || hasCssSuppressedOutline)) {
      flaggedSvgOutline = true;
      break;
    }
  }
  if (flaggedSvgOutline) {
    warnings.push({
      id: 'focusable-svg-outline',
      msg: 'Focusable <svg tabindex="0"> applies or inherits a bounding-box focus outline (use outline-none on the <svg> and scope :focus-visible cleanly to the interactive thumb/handle)',
    });
  }

  // 2. Blanket outline: none / outline-none without any accessible :focus-visible rule
  const hasBlanketOutlineNone =
    /\boutline\s*:\s*(?:none|0(?:px)?)\b/i.test(clean) ||
    /\boutline-style\s*:\s*none\b/i.test(clean) ||
    /(?:^|[\s"'`{])(?:focus:)?outline-(?:none|0)\b/i.test(clean) ||
    /\boutline(?:Style)?\s*:\s*["'`](?:none|0(?:px)?)["'`]/i.test(clean);

  if (hasBlanketOutlineNone) {
    const hasUtilityFocusVisible =
      /(?:^|[\s"'`{])(?:[a-z0-9_-]+-)?focus-visible:(?!(?:outline-none|outline-0|ring-0|ring-transparent)\b)[a-z0-9[\]\/.-]+/i.test(clean) ||
      /has-\[:focus-visible\]:(?!(?:outline-none|outline-0|ring-0|ring-transparent)\b)[a-z0-9[\]\/.-]+/i.test(clean);
    const hasCssFocusVisible = cssRules.some(
      (rule) => /:focus-visible\b/i.test(rule.selector) && cssBodyHasNonEmptyFocusCue(rule.body)
    );
    if (!hasUtilityFocusVisible && !hasCssFocusVisible) {
      warnings.push({
        id: 'outline-none-without-focus-visible',
        msg: 'Blanket outline: none / outline-none found without any accessible :focus-visible visual indicator in this file/component',
      });
    }
  }

  return warnings;
}

function extractBalancedDelimited(str, openIdx, openCh, closeCh) {
  if (openIdx < 0 || openIdx >= str.length || str[openIdx] !== openCh) return null;
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let escaped = false;
  for (let i = openIdx; i < str.length; i++) {
    const ch = str[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\' && (inSingle || inDouble || inTemplate)) {
      escaped = true;
      continue;
    }
    if (!inDouble && !inTemplate && ch === "'") {
      inSingle = !inSingle;
      continue;
    }
    if (!inSingle && !inTemplate && ch === '"') {
      inDouble = !inDouble;
      continue;
    }
    if (!inSingle && !inDouble && ch === '`') {
      inTemplate = !inTemplate;
      continue;
    }
    if (inSingle || inDouble || inTemplate) continue;
    if (ch === openCh) depth++;
    else if (ch === closeCh) {
      depth--;
      if (depth === 0) return { content: str.slice(openIdx + 1, i), endIdx: i };
    }
  }
  return null;
}

function extractJsxBranchValue(str, startIdx) {
  let i = startIdx;
  while (i < str.length && /\s/.test(str[i])) i++;
  if (i >= str.length) return null;
  if (str[i] === '(') {
    return extractBalancedDelimited(str, i, '(', ')');
  }
  if (str[i] === '<') {
    // Scan until matching top-level delimiter (':' or '}' or ';' at JSX/brace depth 0)
    let braceDepth = 0;
    let parenDepth = 0;
    let inSingle = false;
    let inDouble = false;
    let inTemplate = false;
    let escaped = false;
    for (let j = i; j < str.length; j++) {
      const ch = str[j];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\' && (inSingle || inDouble || inTemplate)) {
        escaped = true;
        continue;
      }
      if (!inDouble && !inTemplate && ch === "'") { inSingle = !inSingle; continue; }
      if (!inSingle && !inTemplate && ch === '"') { inDouble = !inDouble; continue; }
      if (!inSingle && !inDouble && ch === '`') { inTemplate = !inTemplate; continue; }
      if (inSingle || inDouble || inTemplate) continue;
      if (ch === '{') braceDepth++;
      else if (ch === '}') {
        if (braceDepth === 0 && parenDepth === 0) return { content: str.slice(i, j), endIdx: j - 1 };
        braceDepth--;
      } else if (ch === '(') parenDepth++;
      else if (ch === ')') {
        if (braceDepth === 0 && parenDepth === 0) return { content: str.slice(i, j), endIdx: j - 1 };
        parenDepth--;
      } else if (braceDepth === 0 && parenDepth === 0 && (ch === ':' || ch === ';')) {
        return { content: str.slice(i, j), endIdx: j - 1 };
      }
    }
  }
  return null;
}

function extractGridColsByPrefix(branchSrc) {
  const map = new Map();
  const re = /(?:^|[\s"'`{])((?:(?:sm|md|lg|xl|2xl):)?)grid-cols-(\d+)\b/g;
  let m;
  while ((m = re.exec(branchSrc))) {
    const prefix = m[1] || '';
    const cols = Number(m[2]);
    if (!map.has(prefix)) map.set(prefix, new Set());
    map.get(prefix).add(cols);
  }
  return map;
}

function analyzeStaticBranchCardCount(branchSrc) {
  const src = String(branchSrc || '');
  // 1. Check for static repeating skeleton/card loops: Array.from({ length: N }), Array(N).fill(...).map, [a,b,c].map
  let staticLoopCount = 0;
  let strippedStaticLoops = src;

  strippedStaticLoops = strippedStaticLoops.replace(
    /Array\.from\(\s*\{\s*length\s*:\s*(\d+)\s*\}(?:\s*,[\s\S]*?)?\)(?:\s*\.map\s*\()?/g,
    (full, n) => {
      const k = Number(n);
      if (k >= 1 && k <= 24) staticLoopCount += k;
      return ' /*static-loop*/ ';
    }
  );
  strippedStaticLoops = strippedStaticLoops.replace(
    /(?:new\s+)?Array\(\s*(\d+)\s*\)\.fill\([^)]*\)\s*\.map\s*\(/g,
    (full, n) => {
      const k = Number(n);
      if (k >= 1 && k <= 24) staticLoopCount += k;
      return ' /*static-loop*/ (';
    }
  );
  strippedStaticLoops = strippedStaticLoops.replace(
    /\[\s*([^\[\]]+?)\s*\]\s*\.map\s*\(/g,
    (full, inner) => {
      const parts = inner.split(',').map((s) => s.trim()).filter(Boolean);
      const allSimple = parts.length >= 2 && parts.length <= 24 && parts.every((p) => /^(?:\d+|['"`][^'"`]+['"`]|[A-Za-z_]\w*)$/.test(p));
      if (allSimple) {
        staticLoopCount += parts.length;
        return ' /*static-loop*/ (';
      }
      return full;
    }
  );

  // If dynamic .map( remains on a variable/expression, compile-time count is unknown -> skip to avoid false positives
  if (/(?:\w+|\)|])\s*\.map\s*\(/.test(strippedStaticLoops)) {
    return { dynamic: true, count: 0 };
  }

  if (staticLoopCount >= 2) {
    return { dynamic: false, count: staticLoopCount };
  }

  // 2. Count explicit static card/panel/tile/article/section elements
  const explicitCardTags =
    (src.match(/<article\b/gi) || []).length +
    (src.match(/<[A-Z][A-Za-z0-9]*(?:Card|Panel|Tile|Widget|SkeletonCard|SkeletonPanel)\b/g) || []).length +
    (src.match(/<div\b[^>]*\bclass(?:Name)?\s*=\s*(?:"[^"]*\b(?:skeleton-card|skeleton-panel|skeleton-tile|skeleton-item|metric-card|stat-card|card|panel|tile|widget)\b[^"]*"|'[^']*\b(?:skeleton-card|skeleton-panel|skeleton-tile|skeleton-item|metric-card|stat-card|card|panel|tile|widget)\b[^']*'|`[^`]*\b(?:skeleton-card|skeleton-panel|skeleton-tile|skeleton-item|metric-card|stat-card|card|panel|tile|widget)\b[^`]*`)/gi) || []).length;

  if (explicitCardTags >= 2) {
    return { dynamic: false, count: explicitCardTags };
  }

  const sectionTags = (src.match(/<section\b/gi) || []).length;
  if (sectionTags >= 2) {
    return { dynamic: false, count: sectionTags };
  }

  return { dynamic: false, count: Math.max(staticLoopCount, explicitCardTags, sectionTags) };
}

function auditSourceLoadingSkeletonHygiene(src) {
  const clean = stripCommentsForFocusCheck(src);
  const warnings = [];

  const hasLoadingStateVar = /\b(?:isLoading|loading|isPending|isFetching)\b/.test(clean);
  const hasDataFetchSignal = /\b(?:fetch\s*\(|useEffect\s*\(|useQuery\s*\(|useSWR\s*\(|axios\.|XMLHttpRequest\b)/.test(clean);
  const hasAnySkeleton = /\b(?:skeleton|shimmer|animate-pulse|data-skeleton|placeholder-card|loading-shell)\b/i.test(clean);

  // 1. loading-blank-return: data-fetching component returning null, empty fragment, or bare unstyled "Loading..."
  if (hasLoadingStateVar && hasDataFetchSignal) {
    const bareReturnBody =
      '(?:null|undefined|<\\s*>\\s*(?:(?:Loading(?:\\s+\\w+)?|Please\\s+wait)(?:\\.{1,3}|…)?\\s*)?<\\s*\\/\\s*>|<(?:div|p|span|main|section|h[1-6])(?![^>]*(?:skeleton|animate-pulse|shimmer|placeholder|aria-busy))[^>]*>\\s*(?:Loading(?:\\s+\\w+)?|Please\\s+wait)(?:\\.{1,3}|…)?\\s*<\\/(?:div|p|span|main|section|h[1-6])>|[\'"`]\\s*(?:Loading(?:\\s+\\w+)?|Please\\s+wait)(?:\\.{1,3}|…)?\\s*[\'"`])';
    const earlyBlankRe = new RegExp(
      `\\bif\\s*\\(\\s*(?:[\\w.?!]+\\.)?(?:isLoading|loading|isPending|isFetching)\\b[^)]*\\)\\s*(?:\\{\\s*)?return\\s*\\(?\\s*${bareReturnBody}\\s*\\)?\\s*;?`,
      'i'
    );
    const ternaryBlankRe = new RegExp(
      `\\breturn\\s+\\(?\\s*(?:[\\w.?!]+\\.)?(?:isLoading|loading|isPending|isFetching)\\b[^?:;]*\\?\\s*\\(?\\s*${bareReturnBody}\\s*\\)?\\s*:`,
      'i'
    );
    const inlineBareTextRe =
      /\b(?:isLoading|loading|isPending|isFetching)\b\s*(?:\?|&&)\s*\(?\s*<(?:div|p|span|main|section|h[1-6])(?![^>]*(?:skeleton|animate-pulse|shimmer|placeholder|aria-busy))[^>]*>\s*(?:Loading(?:\s+\w+)?|Please\s+wait)(?:\.{1,3}|…)?\s*<\/(?:div|p|span|main|section|h[1-6])>/i;

    if (earlyBlankRe.test(clean) || ternaryBlankRe.test(clean) || (!hasAnySkeleton && inlineBareTextRe.test(clean))) {
      warnings.push({
        id: 'loading-blank-return',
        msg: 'Data-fetching component returns null, an empty fragment, or bare unstyled "Loading..." text while loading (render a geometry-matched skeleton/shell matching the loaded grid & heights)',
      });
    }
  }

  // 2. skeleton-layout-mismatch: paired loading vs loaded JSX branches with diverging card count or grid-cols
  if (hasLoadingStateVar) {
    const branchPairs = [];

    // Form A: Ternary `loading ? (<loadingBranch>) : (<loadedBranch>)`
    const ternaryCondRe = /\b(?:[\w.?!]+\.)?(?:isLoading|loading|isPending|isFetching)\b\s*\?/g;
    let tm;
    while ((tm = ternaryCondRe.exec(clean))) {
      const loadingBranch = extractJsxBranchValue(clean, tm.index + tm[0].length);
      if (!loadingBranch) continue;
      let colonIdx = loadingBranch.endIdx + 1;
      while (colonIdx < clean.length && /\s/.test(clean[colonIdx])) colonIdx++;
      if (clean[colonIdx] !== ':') continue;
      const loadedBranch = extractJsxBranchValue(clean, colonIdx + 1);
      if (!loadedBranch) continue;
      branchPairs.push({ loading: loadingBranch.content, loaded: loadedBranch.content });
    }

    // Form B: Early `if (loading) { return (...); }` paired with subsequent `return (...);`
    const earlyIfRe = /\bif\s*\(\s*(?:[\w.?!]+\.)?(?:isLoading|loading|isPending|isFetching)\b[^)]*\)\s*/g;
    let im;
    while ((im = earlyIfRe.exec(clean))) {
      let cursor = im.index + im[0].length;
      let loadingContent = null;
      let afterIfIdx = cursor;
      if (clean[cursor] === '{') {
        const blk = extractBalancedDelimited(clean, cursor, '{', '}');
        if (!blk) continue;
        afterIfIdx = blk.endIdx + 1;
        const retM = /\breturn\s*/.exec(blk.content);
        if (retM) {
          const val = extractJsxBranchValue(blk.content, retM.index + retM[0].length);
          if (val) loadingContent = val.content;
        }
      } else if (/^return\b/.test(clean.slice(cursor))) {
        const val = extractJsxBranchValue(clean, cursor + 6);
        if (val) {
          loadingContent = val.content;
          afterIfIdx = val.endIdx + 1;
        }
      }
      if (!loadingContent) continue;
      // Find next return (...) inside the same function scope (stop if another function starts)
      const tail = clean.slice(afterIfIdx, afterIfIdx + 8000);
      const nextFnIdx = tail.search(/\b(?:export\s+)?(?:default\s+)?function\s+\w+/);
      const scopedTail = nextFnIdx >= 0 ? tail.slice(0, nextFnIdx) : tail;
      const nextRetM = /\breturn\s*/.exec(scopedTail);
      if (!nextRetM) continue;
      const loadedVal = extractJsxBranchValue(scopedTail, nextRetM.index + nextRetM[0].length);
      if (loadedVal) {
        branchPairs.push({ loading: loadingContent, loaded: loadedVal.content });
      }
    }

    let mismatchMsg = null;
    for (const pair of branchPairs) {
      // Check grid-cols mismatch on matching responsive prefix
      const loadCols = extractGridColsByPrefix(pair.loading);
      const doneCols = extractGridColsByPrefix(pair.loaded);
      for (const [prefix, lSet] of loadCols.entries()) {
        const dSet = doneCols.get(prefix);
        if (lSet.size === 1 && dSet && dSet.size === 1) {
          const lCol = [...lSet][0];
          const dCol = [...dSet][0];
          if (lCol !== dCol) {
            mismatchMsg = `Loading skeleton uses ${prefix}grid-cols-${lCol} while paired loaded branch uses ${prefix}grid-cols-${dCol} (match skeleton grid columns to prevent layout shift)`;
            break;
          }
        }
      }
      if (mismatchMsg) break;

      // Check static card/panel count mismatch
      const lCards = analyzeStaticBranchCardCount(pair.loading);
      const dCards = analyzeStaticBranchCardCount(pair.loaded);
      if (!lCards.dynamic && !dCards.dynamic && lCards.count >= 2 && dCards.count >= 2 && lCards.count !== dCards.count) {
        mismatchMsg = `Loading branch renders ${lCards.count} skeleton card/panel(s) while paired loaded branch renders ${dCards.count} (match skeleton card count to prevent CLS/height jumps)`;
        break;
      }
    }
    if (mismatchMsg) {
      warnings.push({
        id: 'skeleton-layout-mismatch',
        msg: mismatchMsg,
      });
    }
  }

  // 3. skeleton-missing-reduced-motion: custom @keyframes shimmer/skeleton animation without prefers-reduced-motion
  const cssRules = extractCssRulesForFocusCheck(clean);
  const skeletonAnimNamesUsed = new Set();
  for (const rule of cssRules) {
    if (!/(?:skeleton|shimmer|placeholder|loading-pulse)/i.test(rule.selector)) continue;
    const animRe = /\banimation(?:-name)?\s*:\s*([^;]+)/gi;
    let am;
    while ((am = animRe.exec(rule.body))) {
      for (const tok of am[1].split(/[\s,]+/)) {
        const t = tok.trim();
        if (
          t &&
          /^[a-z_-][a-z0-9_-]*$/i.test(t) &&
          !/^(?:none|infinite|linear|ease|ease-in|ease-out|ease-in-out|normal|reverse|alternate|alternate-reverse|forwards|backwards|both|running|paused|step-start|step-end)$/i.test(t)
        ) {
          skeletonAnimNamesUsed.add(t.toLowerCase());
        }
      }
    }
  }

  let unguardedKeyframe = null;
  const kfRe = /@keyframes\s+([a-z0-9_-]+)\s*\{/gi;
  let km;
  while ((km = kfRe.exec(clean))) {
    const kfName = km[1];
    if (/(?:shimmer|skeleton|pulse|loading|wave|glint|placeholder)/i.test(kfName) || skeletonAnimNamesUsed.has(kfName.toLowerCase())) {
      unguardedKeyframe = kfName;
      break;
    }
  }
  if (unguardedKeyframe) {
    const hasReducedMotionGuard =
      /@media\s*\([^)]*prefers-reduced-motion\s*:\s*reduce\b/i.test(clean) ||
      /\bmotion-reduce:(?:animate-none|transition-none)\b/i.test(clean);
    if (!hasReducedMotionGuard) {
      warnings.push({
        id: 'skeleton-missing-reduced-motion',
        msg: `Custom skeleton/shimmer @keyframes "${unguardedKeyframe}" missing @media (prefers-reduced-motion: reduce) guard`,
      });
    }
  }

  return warnings;
}

function cmdCheckCode() {
  const rawInputs = getMultiValues('--check-code');
  if (!rawInputs.length) throw new Error('Usage: --check-code <file1|dir> [file2 ...] [--scope <rl-config.json>]');
  const scopePath = getFlag('--scope', null);
  const cliProfile = getFlag('--profile', null);
  const scopeCfg = scopePath && fs.existsSync(path.resolve(scopePath)) ? readJsonClean(path.resolve(scopePath)) : null;
  const evalProfile = resolveEvalProfile(scopeCfg, cliProfile);
  const profileCfg = getEvalProfileConfig(evalProfile);
  const adaptiveRubric = resolveAdaptiveRubric(scopeCfg, getFlag('--rubric', null));
  const cf = adaptiveRubric?.creativeFreedom || {};
  const platformFw = adaptiveRubric?.platformFramework || scopeCfg?.platformFramework || null;
  const maxSections = scopeCfg && scopeCfg.scopeBudget ? Number(scopeCfg.scopeBudget.maxSections || 0) : 0;
  const productUiSkeuoRe = /screw[-_]?head|corner[-_]?screw|bezel[-_]?screw|brushed[-_]?aluminum|knurled[-_]?knob|analog[-_]?needle|oscilloscope[-_]?bezel|machined[-_]?bezel/i;

  const files = [];
  for (const inp of rawInputs) {
    const abs = path.resolve(inp);
    if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) {
      files.push(...walkFiles(abs, ['.html', '.htm', '.jsx', '.tsx', '.vue', '.svelte']));
    } else {
      files.push(abs);
    }
  }

  const strictUx = argv.includes('--strict-ux');
  let hardFails = 0;
  let reflexCount = 0;
  let uxWarningCount = 0;
  const hasBackdropGlassRe = /(?:backdrop-filter\s*:|-webkit-backdrop-filter\s*:|\bbackdrop-blur(?:-[a-z0-9[\]]+)?\b)/i;
  const hasMaterial3SurfaceRe = /(?:border-radius\s*:\s*(?:1[6-9]|[2-9]\d|\d{3}|999|50%)|\brounded-(?:2xl|3xl|full)\b|\bnavigation-bar\b|\bfab\b|tonal|surface-container)/i;

  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    const name = path.basename(f);
    for (const r of FLOOR_RULES) {
      if (r.re.test(src)) {
        console.error(`[FLOOR FAIL] ${name} [${r.id}]: ${r.msg}`);
        hardFails++;
      }
    }
    if (maxSections > 0) {
      const secCount = (src.match(/<section\b/gi) || []).length;
      if (secCount > maxSections) {
        console.log(`[REFLEX]     ${name} [scope-max-sections]: <section> count (${secCount}) > scopeBudget.maxSections (${maxSections})`);
        reflexCount++;
      }
    }
    if (/[가-힣]/.test(src) && !/(?:word-break\s*:\s*keep-all|wordBreak\s*:\s*["'`]keep-all["'`])/i.test(src)) {
      console.log(`[REFLEX]     ${name} [ko-keep-all]: Korean copy missing word-break: keep-all`);
      reflexCount++;
    }
    const skeuoGuardActive = Boolean(profileCfg.antiSkeuomorphismGuard) && !cf.allowTactileDepth && !cf.allowRichInstrumentation;
    if (skeuoGuardActive && productUiSkeuoRe.test(src)) {
      const overrideRe = /gestalt-override\s*:\s*product-ui-skeuomorphic-prop\b/i;
      if (!overrideRe.test(src)) {
        console.log(`[REFLEX]     ${name} [product-ui-skeuomorphic-prop]: Decorative hardware/skeuomorphic prop inside evalProfile=${evalProfile}`);
        reflexCount++;
      }
    }
    if (platformFw === 'ios-liquid-glass' && !hasBackdropGlassRe.test(src)) {
      const overrideRe = /gestalt-override\s*:\s*ios-liquid-glass-material\b/i;
      if (!overrideRe.test(src)) {
        console.log(`[UX-WARN]    ${name} [ios-liquid-glass-material]: iOS Liquid Glass platform active — missing translucent backdrop-filter / backdrop-blur glass chrome`);
        uxWarningCount++;
      }
    }
    if (platformFw === 'android-material-3' && !hasMaterial3SurfaceRe.test(src)) {
      const overrideRe = /gestalt-override\s*:\s*android-material-3-surface\b/i;
      if (!overrideRe.test(src)) {
        console.log(`[UX-WARN]    ${name} [android-material-3-surface]: Android Material 3 platform active — missing rounded pill/tonal surface container tokens`);
        uxWarningCount++;
      }
    }
    for (const r of REFLEX_RULES) {
      if (!r.re.test(src)) continue;
      const overrideRe = new RegExp(`gestalt-override\\s*:\\s*${r.id}\\b`, 'i');
      if (overrideRe.test(src)) {
        console.log(`[OK]         ${name} [${r.id}] explicitly overridden`);
      } else {
        console.log(`[REFLEX]     ${name} [${r.id}]: ${r.msg}`);
        reflexCount++;
      }
    }
    for (const fw of auditSourceFocusRingHygiene(src)) {
      const overrideRe = new RegExp(`gestalt-override\\s*:\\s*${fw.id}\\b`, 'i');
      if (overrideRe.test(src)) {
        console.log(`[OK]         ${name} [${fw.id}] explicitly overridden`);
      } else {
        console.log(`[REFLEX]     ${name} [${fw.id}]: ${fw.msg}`);
        reflexCount++;
      }
    }
    for (const lw of auditSourceLoadingSkeletonHygiene(src)) {
      const overrideRe = new RegExp(`gestalt-override\\s*:\\s*${lw.id}\\b`, 'i');
      if (overrideRe.test(src)) {
        console.log(`[OK]         ${name} [${lw.id}] explicitly overridden`);
      } else {
        console.log(`[REFLEX]     ${name} [${lw.id}]: ${lw.msg}`);
        reflexCount++;
      }
    }
  }
  if (hardFails > 0) {
    console.error(`[FAIL] ${hardFails} hard FLOOR error(s).`);
    process.exit(1);
  }
  if (strictUx && uxWarningCount > 0) {
    console.error(`[FAIL] --strict-ux active: ${uxWarningCount} platform UX violation(s) in ${platformFw || 'target platform'}.`);
    process.exit(1);
  }
  console.log(
    `[OK] Static code gate finished across ${files.length} file(s) (${reflexCount} reflex warning(s)${uxWarningCount > 0 ? `, ${uxWarningCount} platform UX warning(s)` : ''}).`
  );
}

function createEmptyFocusRingAudit() {
  return {
    sampledCount: 0,
    pointerTestedCount: 0,
    keyboardTestedCount: 0,
    passed: true,
    pointerFocusRingLeaks: [],
    focusRingCollisions: [],
    missingKeyboardFocusCues: [],
  };
}

async function runFocusRingCdpAudit(browser, variantsDir, focusTargets, desktopSize) {
  const resultsById = new Map();
  if (!focusTargets.length || typeof globalThis.WebSocket !== 'function') return resultsById;

  const absRoot = path.resolve(variantsDir);
  const needsLocalServer = focusTargets.some((t) => !t.url);
  let server = null;
  let port = 0;

  if (needsLocalServer) {
    server = http.createServer((req, res) => {
      const u = decodeURIComponent((req.url || '/').split('?')[0]);
      if (u.startsWith('/variants/')) {
        const rel = u.slice('/variants/'.length);
        const candidate = path.resolve(absRoot, rel);
        if ((candidate === absRoot || candidate.startsWith(absRoot + path.sep)) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          res.writeHead(200, { 'Content-Type': getMimeType(candidate) });
          return fs.createReadStream(candidate).pipe(res);
        }
      }
      res.writeHead(404);
      res.end();
    });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => {
        port = server.address().port;
        resolve();
      });
    });
  }

  const setupPageExpr = `(() => {
    const MAX_SAMPLES = 12;
    const FOCUS_SEL = 'svg[tabindex], [role="slider"], [role="switch"], button:not([disabled]), a[href], input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const TEXT_INPUT_NON_TEXT = new Set(['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'file', 'image']);

    function parseRgba(str) {
      if (!str || str === 'transparent') return [0, 0, 0, 0];
      const m = str.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/i);
      if (!m) return [0, 0, 0, 0];
      return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
    }

    function isVisible(el) {
      if (!el || el.nodeType !== 1) return false;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) < 0.05) return false;
      const r = el.getBoundingClientRect();
      return r.width > 2 && r.height > 2;
    }

    function isTabbable(el) {
      if (el.getAttribute('aria-disabled') === 'true' || el.disabled) return false;
      const tiAttr = el.getAttribute('tabindex');
      if (tiAttr !== null) {
        const n = parseInt(tiAttr, 10);
        return Number.isFinite(n) && n >= 0;
      }
      return typeof el.tabIndex === 'number' && el.tabIndex >= 0;
    }

    function isTextInputEl(el) {
      const tag = el.tagName.toLowerCase();
      if (tag === 'textarea') return true;
      if (tag === 'input') {
        const t = (el.getAttribute('type') || 'text').toLowerCase();
        return !TEXT_INPUT_NON_TEXT.has(t);
      }
      if (el.isContentEditable) return true;
      const role = (el.getAttribute('role') || '').toLowerCase();
      return role === 'textbox' || role === 'searchbox' || role === 'combobox';
    }

    function describeEl(el) {
      const tag = el.tagName.toLowerCase();
      const id = el.id ? '#' + el.id : '';
      const role = (el.getAttribute('role') || '').trim();
      const rolePart = role ? '[role="' + role + '"]' : '';
      const clsStr = typeof el.className === 'string' ? el.className : (el.className && el.className.baseVal ? el.className.baseVal : '');
      const firstCls = clsStr.trim().split(/\\s+/).filter(Boolean)[0] || '';
      const clsPart = !id && firstCls ? '.' + firstCls : '';
      const label = (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 32);
      return {
        selector: tag + id + rolePart + clsPart,
        tag,
        role,
        label,
        sig: tag + '|' + role + '|' + firstCls,
      };
    }

    function styleSnap(el) {
      const cs = getComputedStyle(el);
      return {
        outlineStyle: cs.outlineStyle,
        outlineWidth: cs.outlineWidth,
        outlineColor: cs.outlineColor,
        outlineOffset: cs.outlineOffset,
        boxShadow: cs.boxShadow,
        borderTopColor: cs.borderTopColor,
        borderRightColor: cs.borderRightColor,
        borderBottomColor: cs.borderBottomColor,
        borderLeftColor: cs.borderLeftColor,
        borderTopWidth: cs.borderTopWidth,
        backgroundColor: cs.backgroundColor,
        color: cs.color,
        opacity: cs.opacity,
        visibility: cs.visibility,
        filter: cs.filter,
        transform: cs.transform,
        stroke: cs.stroke,
        strokeWidth: cs.strokeWidth,
        strokeOpacity: cs.strokeOpacity,
        fill: cs.fill,
      };
    }

    function snapElementTree(el) {
      const desc = [];
      const kids = el.querySelectorAll('*');
      const limit = Math.min(kids.length, 40);
      for (let i = 0; i < limit; i++) desc.push(styleSnap(kids[i]));
      const parent = el.parentElement && el.parentElement !== document.body && el.parentElement !== document.documentElement
        ? styleSnap(el.parentElement)
        : null;
      return { self: styleSnap(el), desc, parent };
    }

    function snapsDiffer(a, b) {
      if (!a || !b) return false;
      for (const k of Object.keys(a)) {
        if (a[k] !== b[k]) return true;
      }
      return false;
    }

    function treeHasVisualDelta(before, after) {
      if (snapsDiffer(before.self, after.self)) return true;
      const len = Math.min(before.desc.length, after.desc.length);
      for (let i = 0; i < len; i++) {
        if (snapsDiffer(before.desc[i], after.desc[i])) return true;
      }
      if (before.parent && after.parent) {
        const pKeys = ['outlineStyle', 'outlineWidth', 'outlineColor', 'boxShadow', 'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor', 'backgroundColor'];
        for (const k of pKeys) {
          if (before.parent[k] !== after.parent[k]) return true;
        }
      }
      return false;
    }

    function parseBoxShadowRing(boxShadowStr) {
      if (!boxShadowStr || boxShadowStr === 'none') return null;
      const parts = [];
      let cur = '';
      let depth = 0;
      for (let i = 0; i < boxShadowStr.length; i++) {
        const ch = boxShadowStr[i];
        if (ch === '(') depth++;
        else if (ch === ')' && depth > 0) depth--;
        else if (ch === ',' && depth === 0) {
          parts.push(cur.trim());
          cur = '';
          continue;
        }
        cur += ch;
      }
      if (cur.trim()) parts.push(cur.trim());
      let minInner = Infinity;
      let maxOuter = 0;
      let found = false;
      for (const part of parts) {
        if (/\\binset\\b/i.test(part)) continue;
        const rgba = parseRgba(part);
        if (rgba[3] <= 0.05) continue;
        const withoutColors = part.replace(/rgba?\\([^)]*\\)/gi, ' ');
        const nums = withoutColors.match(/-?[\\d.]+px/gi) || [];
        if (nums.length < 4) continue;
        const ox = Math.abs(parseFloat(nums[0]) || 0);
        const oy = Math.abs(parseFloat(nums[1]) || 0);
        const blur = Math.abs(parseFloat(nums[2]) || 0);
        const spread = parseFloat(nums[3]) || 0;
        if (ox <= 1.5 && oy <= 1.5 && spread >= 1.5 && blur <= Math.max(4, spread * 1.5)) {
          found = true;
          if (spread < minInner) minInner = spread;
          if (spread > maxOuter) maxOuter = spread;
        }
      }
      if (!found) return null;
      const ringInner = minInner === maxOuter ? 0 : minInner;
      return { ringInner, ringOuter: maxOuter };
    }

    function measureActiveFocusRing(el, baselineSelf) {
      const cs = getComputedStyle(el);
      const oStyle = cs.outlineStyle;
      const oWidth = parseFloat(cs.outlineWidth) || 0;
      const oOffset = parseFloat(cs.outlineOffset) || 0;
      const oAlpha = parseRgba(cs.outlineColor)[3];
      const baseStyle = baselineSelf ? baselineSelf.outlineStyle : 'none';
      const baseWidth = baselineSelf ? (parseFloat(baselineSelf.outlineWidth) || 0) : 0;
      const baseHasOutline = baseStyle !== 'none' && baseStyle !== 'hidden' && baseWidth > 0;
      const hasOutline = oStyle !== 'none' && oStyle !== 'hidden' && oWidth > 0 && oAlpha > 0.05;
      if (hasOutline && !baseHasOutline) {
        const inner = oStyle === 'auto' ? Math.max(0, oOffset) : oOffset;
        const outer = inner + oWidth;
        return {
          active: true,
          ringSource: 'outline',
          outlineStyle: oStyle,
          outlineWidthPx: +oWidth.toFixed(1),
          outlineOffsetPx: +oOffset.toFixed(1),
          ringInner: inner,
          ringOuter: outer,
        };
      }
      if (baselineSelf && cs.boxShadow !== baselineSelf.boxShadow) {
        const ring = parseBoxShadowRing(cs.boxShadow);
        if (ring) {
          return {
            active: true,
            ringSource: 'box-shadow',
            outlineStyle: 'box-shadow-ring',
            outlineWidthPx: +(ring.ringOuter - ring.ringInner).toFixed(1),
            outlineOffsetPx: +ring.ringInner.toFixed(1),
            ringInner: ring.ringInner,
            ringOuter: ring.ringOuter,
          };
        }
      }
      return { active: false };
    }

    function sdRoundedBox(px, py, cx, cy, hx, hy, cr) {
      const r = Math.max(0, Math.min(cr, hx, hy));
      const qx = Math.abs(px - cx) - (hx - r);
      const qy = Math.abs(py - cy) - (hy - r);
      const outside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
      const inside = Math.min(Math.max(qx, qy), 0);
      return outside + inside - r;
    }

    function collectVisibleTextBoxes() {
      const boxes = [];
      for (const el of document.querySelectorAll('svg text, svg tspan')) {
        if (!isVisible(el)) continue;
        const txt = (el.textContent || '').replace(/\\s+/g, ' ').trim();
        if (!txt) continue;
        const r = el.getBoundingClientRect();
        if (r.width <= 1 || r.height <= 1) continue;
        boxes.push({ el, text: txt.slice(0, 28), left: r.left, top: r.top, right: r.right, bottom: r.bottom, svg: true });
      }
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      let node;
      while ((node = walker.nextNode())) {
        const txt = (node.nodeValue || '').replace(/\\s+/g, ' ').trim();
        if (!txt) continue;
        const parent = node.parentElement;
        if (!parent || !isVisible(parent)) continue;
        const pTag = parent.tagName.toLowerCase();
        if (pTag === 'script' || pTag === 'style' || pTag === 'noscript') continue;
        if (parent.namespaceURI && parent.namespaceURI.includes('svg')) continue;
        try {
          range.selectNodeContents(node);
          const r = range.getBoundingClientRect();
          if (r.width <= 1 || r.height <= 1) continue;
          boxes.push({ el: parent, text: txt.slice(0, 28), left: r.left, top: r.top, right: r.right, bottom: r.bottom, svg: false });
        } catch {}
      }
      return boxes;
    }

    function detectFocusRingCollisions(el, ring, modality, meta) {
      const found = [];
      if (!ring || !ring.active) return found;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 2 || rect.height <= 2) return found;
      const cs = getComputedStyle(el);
      const hx = rect.width / 2;
      const hy = rect.height / 2;
      const cx = rect.left + hx;
      const cy = rect.top + hy;
      const radii = [
        parseFloat(cs.borderTopLeftRadius) || 0,
        parseFloat(cs.borderTopRightRadius) || 0,
        parseFloat(cs.borderBottomRightRadius) || 0,
        parseFloat(cs.borderBottomLeftRadius) || 0,
      ];
      const cr = Math.min(Math.max(...radii), hx, hy);
      const ringInner = ring.ringInner;
      const ringOuter = ring.ringOuter;
      const bandThickness = Math.max(0.5, ringOuter - ringInner);
      const minOverlapReq = Math.min(1.5, Math.max(0.75, bandThickness * 0.7));

      // 1. Check intersection with visible text boxes (SVG <text> and HTML text nodes)
      const textBoxes = collectVisibleTextBoxes();
      const seenText = new Set();
      for (const tb of textBoxes) {
        // Fast AABB reject with ringOuter margin
        if (
          tb.right < rect.left - Math.max(0, ringOuter) - 2 ||
          tb.left > rect.right + Math.max(0, ringOuter) + 2 ||
          tb.bottom < rect.top - Math.max(0, ringOuter) - 2 ||
          tb.top > rect.bottom + Math.max(0, ringOuter) + 2
        ) continue;

        const dCorners = [
          sdRoundedBox(tb.left, tb.top, cx, cy, hx, hy, cr),
          sdRoundedBox(tb.right, tb.top, cx, cy, hx, hy, cr),
          sdRoundedBox(tb.left, tb.bottom, cx, cy, hx, hy, cr),
          sdRoundedBox(tb.right, tb.bottom, cx, cy, hx, hy, cr),
        ];
        const dMax = Math.max(...dCorners);

        const coreLeft = cx - (hx - cr);
        const coreRight = cx + (hx - cr);
        const coreTop = cy - (hy - cr);
        const coreBottom = cy + (hy - cr);
        const nearX = tb.right < coreLeft ? tb.right : (tb.left > coreRight ? tb.left : Math.max(tb.left, Math.min(cx, tb.right)));
        const nearY = tb.bottom < coreTop ? tb.bottom : (tb.top > coreBottom ? tb.top : Math.max(tb.top, Math.min(cy, tb.bottom)));
        const dMin = Math.min(...dCorners, sdRoundedBox(nearX, nearY, cx, cy, hx, hy, cr));

        const overlap = Math.min(dMax, ringOuter) - Math.max(dMin, ringInner);
        if (overlap >= minOverlapReq && dMax > ringInner + 0.75) {
          const key = tb.text;
          if (!seenText.has(key)) {
            seenText.add(key);
            found.push({
              selector: meta.selector,
              tag: meta.tag,
              role: meta.role,
              label: meta.label,
              modality,
              reason: 'text-overlap',
              collidedText: tb.text,
              overlapPx: +overlap.toFixed(1),
            });
          }
        }
      }

      // 2. Check clipping outside overflow: hidden / overflow: clip ancestors
      if (ringOuter > 0) {
        const outerRect = {
          left: rect.left - ringOuter,
          top: rect.top - ringOuter,
          right: rect.right + ringOuter,
          bottom: rect.bottom + ringOuter,
        };
        let p = el.parentElement;
        while (p && p !== document.body && p !== document.documentElement) {
          const ps = getComputedStyle(p);
          const clipX = ps.overflowX === 'hidden' || ps.overflowX === 'clip';
          const clipY = ps.overflowY === 'hidden' || ps.overflowY === 'clip';
          if (clipX || clipY) {
            const pr = p.getBoundingClientRect();
            if (pr.width > 4 && pr.height > 4) {
              const ix = Math.max(0, Math.min(rect.right, pr.right) - Math.max(rect.left, pr.left));
              const iy = Math.max(0, Math.min(rect.bottom, pr.bottom) - Math.max(rect.top, pr.top));
              const visRatio = (ix * iy) / Math.max(1, rect.width * rect.height);
              if (visRatio >= 0.8) {
                const clipLeft = clipX ? pr.left - outerRect.left : 0;
                const clipRight = clipX ? outerRect.right - pr.right : 0;
                const clipTop = clipY ? pr.top - outerRect.top : 0;
                const clipBottom = clipY ? outerRect.bottom - pr.bottom : 0;
                const maxClip = Math.max(clipLeft, clipRight, clipTop, clipBottom);
                if (maxClip >= 1.5) {
                  found.push({
                    selector: meta.selector,
                    tag: meta.tag,
                    role: meta.role,
                    label: meta.label,
                    modality,
                    reason: 'overflow-hidden-clip',
                    ancestorTag: p.tagName.toLowerCase(),
                    clipAmountPx: +maxClip.toFixed(1),
                  });
                  break;
                }
              }
            }
          }
          p = p.parentElement;
        }
      }
      return found;
    }

    // Prevent links/forms from navigating away during pointer click QA while keeping mousedown focus intact
    window.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('a[href]')) e.preventDefault();
    }, true);
    window.addEventListener('submit', (e) => { e.preventDefault(); }, true);

    const rawCandidates = Array.from(document.querySelectorAll(FOCUS_SEL)).filter((el) => isVisible(el) && isTabbable(el));
    const scored = rawCandidates.map((el, order) => {
      const tag = el.tagName.toLowerCase();
      const role = (el.getAttribute('role') || '').toLowerCase();
      let priority = 3;
      if (tag === 'svg') priority = 0;
      else if (role === 'slider' || role === 'switch' || role === 'spinbutton') priority = 1;
      else if (!['button', 'a', 'input', 'select', 'textarea'].includes(tag)) priority = 2;
      return { el, order, priority, meta: describeEl(el) };
    });
    scored.sort((a, b) => (a.priority - b.priority) || (a.order - b.order));

    const sampled = [];
    const seenSig = new Set();
    const overflow = [];
    for (const item of scored) {
      if (sampled.length >= MAX_SAMPLES) break;
      if (!seenSig.has(item.meta.sig)) {
        seenSig.add(item.meta.sig);
        sampled.push(item);
      } else {
        overflow.push(item);
      }
    }
    for (const item of overflow) {
      if (sampled.length >= MAX_SAMPLES) break;
      sampled.push(item);
    }

    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }

    const entries = sampled.map((item, idx) => {
      item.el.setAttribute('data-gestalt-focus-idx', String(idx));
      return {
        idx,
        el: item.el,
        meta: item.meta,
        isTextInput: isTextInputEl(item.el),
        baseline: snapElementTree(item.el),
      };
    });

    window.__gestaltFocusQa = {
      entries,
      snapElementTree,
      treeHasVisualDelta,
      measureActiveFocusRing,
      detectFocusRingCollisions,
    };
    return entries.map((e) => ({ idx: e.idx, meta: e.meta, isTextInput: e.isTextInput }));
  })()`;

  try {
    await withCdpPage(browser, async (send) => {
      await send('Emulation.setDeviceMetricsOverride', {
        width: desktopSize.width,
        height: desktopSize.height,
        deviceScaleFactor: 1,
        mobile: false,
      });

      for (const t of focusTargets) {
        const navUrl = t.url ? t.url : `http://127.0.0.1:${port}/variants/${t.relPath}`;
        await send('Page.navigate', { url: navUrl });
        await new Promise((r) => setTimeout(r, 120));
        await send('Runtime.evaluate', {
          expression: `(async () => {
            if (document.readyState !== 'complete') {
              await new Promise((res) => { window.addEventListener('load', res, { once: true }); setTimeout(res, 1500); });
            }
            await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
          })()`,
          awaitPromise: true,
        }).catch(() => {});

        const setupRes = await send('Runtime.evaluate', { expression: setupPageExpr, returnByValue: true });
        const sampledList = Array.isArray(setupRes?.result?.value) ? setupRes.result.value : [];
        if (!sampledList.length) {
          resultsById.set(t.id, createEmptyFocusRingAudit());
          continue;
        }

        const pointerFocusRingLeaks = [];
        const focusRingCollisions = [];
        const missingKeyboardFocusCues = [];
        let pointerTestedCount = 0;
        let keyboardTestedCount = 0;

        // Pass 1: Pointer Click QA (real CDP mousePressed + mouseReleased)
        for (const item of sampledList) {
          const prepRes = await send('Runtime.evaluate', {
            expression: `(() => {
              const qa = window.__gestaltFocusQa;
              const entry = qa && qa.entries[${item.idx}];
              if (!entry) return null;
              if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
              try { entry.el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); } catch {}
              const r = entry.el.getBoundingClientRect();
              if (r.width <= 2 || r.height <= 2) return null;
              const cx = Math.max(2, Math.min(window.innerWidth - 2, r.left + r.width / 2));
              const cy = Math.max(2, Math.min(window.innerHeight - 2, r.top + r.height / 2));
              return { cx, cy };
            })()`,
            returnByValue: true,
          });
          const pt = prepRes?.result?.value;
          if (!pt) continue;
          pointerTestedCount++;

          await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.cx, y: pt.cy, button: 'left', clickCount: 1 });
          await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.cx, y: pt.cy, button: 'left', clickCount: 1 });
          await new Promise((r) => setTimeout(r, 25));

          const afterClickRes = await send('Runtime.evaluate', {
            expression: `(() => {
              const qa = window.__gestaltFocusQa;
              const entry = qa && qa.entries[${item.idx}];
              if (!entry) return null;
              const active = document.activeElement;
              const focused = active === entry.el || (active && entry.el.contains(active));
              if (!focused) return { focused: false };
              const ring = qa.measureActiveFocusRing(entry.el, entry.baseline.self);
              const collisions = ring.active ? qa.detectFocusRingCollisions(entry.el, ring, 'pointer', entry.meta) : [];
              return {
                focused: true,
                isTextInput: entry.isTextInput,
                meta: entry.meta,
                ring,
                collisions,
              };
            })()`,
            returnByValue: true,
          });
          const clickInfo = afterClickRes?.result?.value;
          if (clickInfo && clickInfo.focused) {
            if (!clickInfo.isTextInput && clickInfo.ring && clickInfo.ring.active) {
              pointerFocusRingLeaks.push({
                selector: clickInfo.meta.selector,
                tag: clickInfo.meta.tag,
                role: clickInfo.meta.role,
                label: clickInfo.meta.label,
                outlineStyle: clickInfo.ring.outlineStyle,
                outlineWidthPx: clickInfo.ring.outlineWidthPx,
                outlineOffsetPx: clickInfo.ring.outlineOffsetPx,
                ringSource: clickInfo.ring.ringSource,
              });
            }
            if (Array.isArray(clickInfo.collisions) && clickInfo.collisions.length) {
              focusRingCollisions.push(...clickInfo.collisions);
            }
          }
        }

        // Pass 2: Keyboard Tab QA (real CDP Tab key -> Chromium :focus-visible modality)
        await send('Runtime.evaluate', {
          expression: `(() => {
            window.scrollTo(0, 0);
            if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
            let start = document.getElementById('__gestalt_tab_start');
            if (!start) {
              start = document.createElement('span');
              start.id = '__gestalt_tab_start';
              start.tabIndex = -1;
              start.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;';
              document.body.insertBefore(start, document.body.firstChild);
            }
            start.focus({ preventScroll: true });
          })()`,
        });

        const visitedSampled = new Set();
        const maxTabSteps = Math.min(36, Math.max(16, sampledList.length * 3 + 6));
        for (let step = 0; step < maxTabSteps; step++) {
          if (visitedSampled.size >= sampledList.length) break;
          await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
          await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
          await new Promise((r) => setTimeout(r, 20));

          const tabRes = await send('Runtime.evaluate', {
            expression: `(() => {
              const qa = window.__gestaltFocusQa;
              const active = document.activeElement;
              if (!active || active === document.body || active === document.documentElement || active.id === '__gestalt_tab_start') {
                return { done: true };
              }
              const idxAttr = active.getAttribute('data-gestalt-focus-idx');
              if (idxAttr === null) return { sampled: false };
              const idx = Number(idxAttr);
              const entry = qa && qa.entries[idx];
              if (!entry) return { sampled: false };
              const afterSnap = qa.snapElementTree(entry.el);
              const hasDelta = qa.treeHasVisualDelta(entry.baseline, afterSnap);
              const ring = qa.measureActiveFocusRing(entry.el, entry.baseline.self);
              const collisions = ring.active ? qa.detectFocusRingCollisions(entry.el, ring, 'keyboard', entry.meta) : [];
              return {
                sampled: true,
                idx,
                meta: entry.meta,
                hasDelta,
                ring,
                collisions,
              };
            })()`,
            returnByValue: true,
          });
          const tabInfo = tabRes?.result?.value;
          if (!tabInfo) continue;
          if (tabInfo.done) break;
          if (tabInfo.sampled && !visitedSampled.has(tabInfo.idx)) {
            visitedSampled.add(tabInfo.idx);
            keyboardTestedCount++;
            if (!tabInfo.hasDelta && !(tabInfo.ring && tabInfo.ring.active)) {
              missingKeyboardFocusCues.push({
                selector: tabInfo.meta.selector,
                tag: tabInfo.meta.tag,
                role: tabInfo.meta.role,
                label: tabInfo.meta.label,
              });
            }
            if (Array.isArray(tabInfo.collisions) && tabInfo.collisions.length) {
              focusRingCollisions.push(...tabInfo.collisions);
            }
          }
        }

        // Deduplicate identical collision signatures per (selector, modality, reason, collidedText/ancestorTag)
        const dedupCollisions = [];
        const seenCol = new Set();
        for (const c of focusRingCollisions) {
          const k = `${c.selector}|${c.modality}|${c.reason}|${c.collidedText || c.ancestorTag || ''}`;
          if (!seenCol.has(k)) {
            seenCol.add(k);
            dedupCollisions.push(c);
          }
        }

        resultsById.set(t.id, {
          sampledCount: sampledList.length,
          pointerTestedCount,
          keyboardTestedCount,
          passed: pointerFocusRingLeaks.length === 0 && dedupCollisions.length === 0 && missingKeyboardFocusCues.length === 0,
          pointerFocusRingLeaks,
          focusRingCollisions: dedupCollisions,
          missingKeyboardFocusCues,
        });
      }
    }, Math.max(45000, focusTargets.length * 15000));
  } finally {
    if (server) {
      try { server.closeAllConnections?.(); server.close(); } catch {}
    }
  }
  return resultsById;
}

function createEmptyLoadingAudit(reason = null) {
  return {
    tested: false,
    ...(reason ? { reason } : {}),
    interceptedApiCount: 0,
    blankFlashDetected: false,
    skeletonCount: 0,
    loadingSectionCount: 0,
    loadedSectionCount: 0,
    loadingCardCount: 0,
    loadedCardCount: 0,
    loadingMainHeight: 0,
    loadedMainHeight: 0,
    heightJumpPx: 0,
    heightJumpPct: 0,
    clsScore: 0,
    prematureErrorFlash: false,
    passed: true,
    issues: [],
  };
}

function targetMayTriggerApiFetch(target) {
  if (!target) return false;
  if (target.url && /^https?:\/\//i.test(target.url)) return true;
  if (target.htmlPath && fs.existsSync(target.htmlPath)) {
    try {
      const src = fs.readFileSync(target.htmlPath, 'utf8');
      return /\b(?:fetch\s*\(|XMLHttpRequest\b|axios\.|EventSource\b)/i.test(src);
    } catch {
      return false;
    }
  }
  return false;
}

async function runLoadingSkeletonCdpAudit(browser, variantsDir, loadingTargets, desktopSize) {
  const resultsById = new Map();
  if (!loadingTargets.length || typeof globalThis.WebSocket !== 'function') return resultsById;

  const absRoot = variantsDir ? path.resolve(variantsDir) : os.tmpdir();
  const needsLocalServer = loadingTargets.some((t) => !t.url);
  let server = null;
  let port = 0;

  if (needsLocalServer) {
    server = http.createServer((req, res) => {
      const u = decodeURIComponent((req.url || '/').split('?')[0]);
      if (u.startsWith('/variants/')) {
        const rel = u.slice('/variants/'.length);
        const candidate = path.resolve(absRoot, rel);
        if ((candidate === absRoot || candidate.startsWith(absRoot + path.sep)) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          res.writeHead(200, { 'Content-Type': getMimeType(candidate) });
          return fs.createReadStream(candidate).pipe(res);
        }
      }
      res.writeHead(404);
      res.end();
    });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', () => {
        port = server.address().port;
        resolve();
      });
    });
  }

  const clsObserverInitScript = `(() => {
    if (window.__gestaltClsInstalled) return;
    window.__gestaltClsInstalled = true;
    window.__gestaltCls = 0;
    window.__gestaltClsEntries = [];
    try {
      const po = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) {
            window.__gestaltCls += entry.value;
            window.__gestaltClsEntries.push({
              value: +entry.value.toFixed(4),
              startTime: Math.round(entry.startTime),
            });
          }
        }
      });
      po.observe({ type: 'layout-shift', buffered: true });
    } catch {}
  })();`;

  const snapshotDomExpr = `(() => {
    const vw = window.innerWidth || 1440;
    const vh = window.innerHeight || 900;

    function isVisible(el) {
      if (!el || el.nodeType !== 1) return false;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) < 0.05) return false;
      const r = el.getBoundingClientRect();
      if (r.width <= 2 && r.height <= 2) return false;
      return r.width > 1 && r.height > 1;
    }

    function getClassStr(el) {
      if (!el) return '';
      return typeof el.className === 'string' ? el.className : (el.className && el.className.baseVal ? el.className.baseVal : '');
    }

    function isSkeletonEl(el) {
      if (!isVisible(el)) return false;
      const cls = getClassStr(el);
      const id = el.id || '';
      if (el.hasAttribute('data-skeleton') || el.hasAttribute('data-skeleton-card')) return true;
      if (el.getAttribute('aria-busy') === 'true' && el.tagName.toLowerCase() !== 'body') {
        const txt = (el.textContent || '').replace(/\\s+/g, ' ').trim();
        if (txt.length <= 24) return true;
      }
      if (/\\b(?:skeleton|shimmer|placeholder|animate-pulse|loading-card|loading-bar|loading-box|loading-shell|pulse-bg)\\b/i.test(cls + ' ' + id)) {
        if (!/\\b(?:skeleton|placeholder)-(?:grid|list|row|col|column|stack|group|container|wrapper)\\b/i.test(cls)) {
          return true;
        }
      }
      const cs = getComputedStyle(el);
      const anim = (cs.animationName || '').toLowerCase();
      if (anim && anim !== 'none' && /(?:shimmer|skeleton|pulse|loading|wave|glint|blink)/.test(anim)) {
        const txt = (el.textContent || '').replace(/\\s+/g, ' ').trim();
        if (txt.length <= 24) return true;
      }
      return false;
    }

    function pickPrimaryContainer() {
      const mainEl = document.querySelector('main, [role="main"]');
      if (mainEl && isVisible(mainEl)) return mainEl;
      const appRoot = document.querySelector('#root, #app, #__next');
      if (appRoot && isVisible(appRoot)) return appRoot;
      return document.body;
    }

    const primary = pickPrimaryContainer();
    const primaryRect = primary ? primary.getBoundingClientRect() : { width: 0, height: 0 };
    const mainHeight = Math.round(primaryRect.height || 0);
    const bodyHeight = document.body ? Math.round(document.body.getBoundingClientRect().height || 0) : 0;
    const rootScope = primary || document.body;

    const allInScope = rootScope ? Array.from(rootScope.querySelectorAll('*')) : [];
    const skeletonEls = allInScope.filter((el) => isSkeletonEl(el));
    const skeletonCount = skeletonEls.length;

    const sectionCount = allInScope.filter((el) => {
      if (!isVisible(el)) return false;
      const tag = el.tagName.toLowerCase();
      return tag === 'section' || (el.getAttribute('role') || '').toLowerCase() === 'region';
    }).length;

    const SKIP_CARD_TAGS = new Set([
      'header', 'nav', 'footer', 'main', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'p', 'span', 'a', 'button', 'input', 'select', 'textarea', 'label',
      'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'form',
      'script', 'style', 'noscript', 'svg', 'path', 'circle', 'rect', 'line', 'img',
    ]);
    const WRAPPER_CLS_RE = /(?:card|panel|tile|widget|module|skeleton|placeholder)-(?:grid|list|row|col|column|stack|group|container|wrapper|shell)\\b/i;
    const EXPLICIT_CARD_CLS_RE = /\\b(?:card|panel|tile|widget|module|bento-item|metric-card|stat-card|skeleton-card|skeleton-panel|skeleton-tile|skeleton-item|skeleton-box)\\b/i;

    const explicitCards = [];
    for (const el of allInScope) {
      if (!isVisible(el)) continue;
      const tag = el.tagName.toLowerCase();
      if (SKIP_CARD_TAGS.has(tag)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 110 || r.height < 44) continue;
      const cls = getClassStr(el);
      if (WRAPPER_CLS_RE.test(cls)) continue;
      const isExplicit =
        tag === 'article' ||
        el.hasAttribute('data-card') ||
        el.hasAttribute('data-skeleton-card') ||
        EXPLICIT_CARD_CLS_RE.test(cls);
      if (isExplicit) explicitCards.push(el);
    }

    const explicitSet = new Set(explicitCards);
    const gridItemCards = [];
    for (const el of allInScope) {
      if (explicitSet.has(el) || !isVisible(el)) continue;
      const tag = el.tagName.toLowerCase();
      if (SKIP_CARD_TAGS.has(tag) || tag === 'section') continue;
      const parent = el.parentElement;
      if (!parent || parent === document.body || parent === document.documentElement) continue;
      const pcs = getComputedStyle(parent);
      const isGridOrFlex = pcs.display.includes('grid') || pcs.display.includes('flex');
      if (!isGridOrFlex) continue;
      const visSiblings = Array.from(parent.children).filter((c) => {
        if (!isVisible(c)) return false;
        const ct = c.tagName.toLowerCase();
        if (SKIP_CARD_TAGS.has(ct)) return false;
        const cr = c.getBoundingClientRect();
        return cr.width >= 110 && cr.height >= 44;
      });
      if (visSiblings.length < 2) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 110 || r.height < 44) continue;
      const cs = getComputedStyle(el);
      const hasBorder = (parseFloat(cs.borderTopWidth) || 0) >= 1 && cs.borderTopStyle !== 'none';
      const hasShadow = cs.boxShadow && cs.boxShadow !== 'none';
      const hasDistinctBg = cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent' && cs.backgroundColor !== pcs.backgroundColor;
      if (isSkeletonEl(el) || hasBorder || hasShadow || hasDistinctBg) {
        gridItemCards.push(el);
      }
    }

    const rawCardSet = new Set([...explicitCards, ...gridItemCards]);
    const finalCards = Array.from(rawCardSet).filter((el) => {
      // Drop wrappers that contain >= 2 descendant cards
      let childCardCount = 0;
      for (const other of rawCardSet) {
        if (other !== el && el.contains(other)) {
          childCardCount++;
          if (childCardCount >= 2) return false;
        }
      }
      // Drop nested elements inside a kept non-wrapper card
      let p = el.parentElement;
      while (p && p !== rootScope) {
        if (rawCardSet.has(p)) {
          let pChildCount = 0;
          for (const other of rawCardSet) {
            if (other !== p && p.contains(other)) {
              pChildCount++;
              if (pChildCount >= 2) break;
            }
          }
          if (pChildCount < 2) return false;
        }
        p = p.parentElement;
      }
      return true;
    });

    // Visible content coverage inside viewport
    let visibleAreaPx = 0;
    const viewportCap = vw * vh;
    for (const el of allInScope) {
      if (!isVisible(el)) continue;
      const tag = el.tagName.toLowerCase();
      if (tag === 'script' || tag === 'style' || tag === 'noscript') continue;
      const r = el.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) continue;
      const hasOwnVisual =
        isSkeletonEl(el) ||
        tag === 'img' ||
        tag === 'svg' ||
        tag === 'canvas' ||
        rawCardSet.has(el) ||
        Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.nodeValue || '').trim().length > 0);
      if (!hasOwnVisual) continue;
      const ix = Math.max(0, Math.min(vw, r.right) - Math.max(0, r.left));
      const iy = Math.max(0, Math.min(vh, r.bottom) - Math.max(0, r.top));
      visibleAreaPx = Math.min(viewportCap, visibleAreaPx + ix * iy);
    }

    // Collect visible text blocks for premature empty/offline/error detection
    const visibleTextBlocks = [];
    const seenTexts = new Set();
    const walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const txt = (node.nodeValue || '').replace(/\\s+/g, ' ').trim();
      if (!txt) continue;
      const parent = node.parentElement;
      if (!parent || !isVisible(parent)) continue;
      const pTag = parent.tagName.toLowerCase();
      if (pTag === 'script' || pTag === 'style' || pTag === 'noscript') continue;
      const key = txt.slice(0, 140);
      if (!seenTexts.has(key)) {
        seenTexts.add(key);
        visibleTextBlocks.push(key);
      }
    }

    const trimmedText = visibleTextBlocks.join(' ').replace(/\\s+/g, ' ').trim();
    const visibleWords = trimmedText ? trimmedText.split(/\\s+/).filter(Boolean).length : 0;

    const mainTextBlocks = [];
    if (rootScope) {
      const mWalker = document.createTreeWalker(rootScope, NodeFilter.SHOW_TEXT);
      let mNode;
      while ((mNode = mWalker.nextNode())) {
        const txt = (mNode.nodeValue || '').replace(/\\s+/g, ' ').trim();
        if (!txt) continue;
        const parent = mNode.parentElement;
        if (!parent || !isVisible(parent)) continue;
        const pTag = parent.tagName.toLowerCase();
        if (pTag === 'script' || pTag === 'style' || pTag === 'noscript') continue;
        mainTextBlocks.push(txt.slice(0, 140));
      }
    }
    const mainTrimmedText = mainTextBlocks.join(' ').replace(/\\s+/g, ' ').trim();
    const mainVisibleWords = mainTrimmedText ? mainTrimmedText.split(/\\s+/).filter(Boolean).length : 0;

    return {
      readyState: document.readyState,
      mainHeight,
      bodyHeight,
      skeletonCount,
      sectionCount,
      cardCount: finalCards.length,
      visibleAreaPx: Math.round(visibleAreaPx),
      visibleTextBlocks,
      trimmedText: trimmedText.slice(0, 600),
      visibleWords,
      mainTrimmedText: mainTrimmedText.slice(0, 300),
      mainVisibleWords,
      clsScore: Number(window.__gestaltCls || 0),
    };
  })()`;

  const PREMATURE_EMPTY_ERROR_RE = /\b(?:offline|disconnected|no\s+(?:items?|data|results?|records?|devices?|entries|projects?|tasks?|messages?|notifications?|channels?|matches?)\s*(?:found|available|yet|configured)?|nothing\s+(?:here|to\s+show|found)|0\s+(?:configured|items?|results?|connected|online|active|devices?|records?)|empty\s+state|failed\s+to\s+load|unable\s+to\s+(?:load|connect|fetch)|connection\s+(?:error|failed|lost)|network\s+error|something\s+went\s+wrong|unavailable)\b/i;
  const IGNORED_API_URL_RE = /(?:__vite_ping|@vite|__webpack_hmr|sockjs-node|hot-update\.json|\/__done|\/__fail)/i;

  try {
    await withCdpPage(browser, async (send, _consoleErrors, onEvent) => {
      await send('Emulation.setDeviceMetricsOverride', {
        width: desktopSize.width,
        height: desktopSize.height,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await send('Network.enable');
      await send('Page.addScriptToEvaluateOnNewDocument', { source: clsObserverInitScript });

      for (const t of loadingTargets) {
        const navUrl = t.url ? t.url : `http://127.0.0.1:${port}/variants/${t.relPath}`;
        let holding = false;
        const heldRequests = [];
        let interceptedApiCount = 0;
        const inFlightNetworkIds = new Set();
        let resolveFirstApi = null;
        const firstApiPromise = new Promise((res) => { resolveFirstApi = res; });

        const unsubReqSent = onEvent('Network.requestWillBeSent', (params) => {
          const rType = params?.type;
          const reqUrl = params?.request?.url || '';
          if ((rType === 'XHR' || rType === 'Fetch') && !IGNORED_API_URL_RE.test(reqUrl)) {
            if (params.requestId) inFlightNetworkIds.add(params.requestId);
          }
        });
        const unsubLoadFin = onEvent('Network.loadingFinished', (params) => {
          if (params?.requestId) inFlightNetworkIds.delete(params.requestId);
        });
        const unsubLoadFail = onEvent('Network.loadingFailed', (params) => {
          if (params?.requestId) inFlightNetworkIds.delete(params.requestId);
        });
        const unsubFetchPaused = onEvent('Fetch.requestPaused', (params) => {
          const requestId = params?.requestId;
          const reqUrl = params?.request?.url || '';
          if (!requestId) return;
          if (!holding || IGNORED_API_URL_RE.test(reqUrl)) {
            send('Fetch.continueRequest', { requestId }).catch(() => {});
            return;
          }
          interceptedApiCount++;
          heldRequests.push({ requestId, url: reqUrl, resourceType: params.resourceType || 'Fetch' });
          if (resolveFirstApi) {
            const fn = resolveFirstApi;
            resolveFirstApi = null;
            fn(true);
          }
        });

        try {
          // 1. Initial warm navigation (unthrottled) so Page.reload simulates a true browser F5 reload
          await send('Page.navigate', { url: navUrl });
          await new Promise((r) => setTimeout(r, 80));
          await send('Runtime.evaluate', {
            expression: `(async () => {
              if (document.readyState !== 'complete') {
                await new Promise((res) => { window.addEventListener('load', res, { once: true }); setTimeout(res, 1500); });
              }
            })()`,
            awaitPromise: true,
          }).catch(() => {});

          // 2. Enable CDP Fetch interception for XHR/Fetch and trigger true F5 reload
          inFlightNetworkIds.clear();
          heldRequests.length = 0;
          interceptedApiCount = 0;
          holding = true;
          await send('Fetch.enable', {
            patterns: [
              { resourceType: 'XHR', requestStage: 'Request' },
              { resourceType: 'Fetch', requestStage: 'Request' },
            ],
          });

          await send('Page.reload', { ignoreCache: true });

          // Wait up to 1400ms for the first XHR/Fetch request to pause on reload
          const gotApi = await Promise.race([
            firstApiPromise,
            new Promise((res) => setTimeout(() => res(false), 1400)),
          ]);

          if (!gotApi || interceptedApiCount === 0) {
            holding = false;
            const leftovers = heldRequests.splice(0, heldRequests.length);
            await Promise.all(leftovers.map((r) => send('Fetch.continueRequest', { requestId: r.requestId }).catch(() => {})));
            await send('Fetch.disable').catch(() => {});
            resultsById.set(t.id, createEmptyLoadingAudit('no-api-requests'));
            continue;
          }

          // 3. Hold API requests briefly (~380ms) so the true loading/skeleton DOM paints cleanly
          await new Promise((r) => setTimeout(r, 380));
          await send('Runtime.evaluate', {
            expression: `(async () => {
              if (document.readyState === 'loading') {
                await new Promise((res) => { document.addEventListener('DOMContentLoaded', res, { once: true }); setTimeout(res, 250); });
              }
              await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
            })()`,
            awaitPromise: true,
          }).catch(() => {});

          const loadingRes = await send('Runtime.evaluate', { expression: snapshotDomExpr, returnByValue: true });
          const loadingSnap = loadingRes?.result?.value || null;

          // 4. Immediately release all held API requests & disable interception
          holding = false;
          const toRelease = heldRequests.splice(0, heldRequests.length);
          await Promise.all(toRelease.map((r) => send('Fetch.continueRequest', { requestId: r.requestId }).catch(() => {})));
          await send('Fetch.disable').catch(() => {});

          // 5. Wait bounded time (max 4000ms) for in-flight API requests & DOM render to settle
          const settleDeadline = Date.now() + 4000;
          let quietSince = null;
          while (Date.now() < settleDeadline) {
            if (inFlightNetworkIds.size === 0) {
              if (quietSince === null) quietSince = Date.now();
              if (Date.now() - quietSince >= 220) break;
            } else {
              quietSince = null;
            }
            await new Promise((r) => setTimeout(r, 40));
          }
          await send('Runtime.evaluate', {
            expression: `(async () => {
              await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
              await new Promise((res) => setTimeout(res, 80));
            })()`,
            awaitPromise: true,
          }).catch(() => {});

          const loadedRes = await send('Runtime.evaluate', { expression: snapshotDomExpr, returnByValue: true });
          const loadedSnap = loadedRes?.result?.value || null;

          if (!loadingSnap || !loadedSnap) {
            resultsById.set(t.id, createEmptyLoadingAudit('snapshot-unavailable'));
            continue;
          }

          // 6. Compare Loading DOM vs Settled Loaded DOM
          const issues = [];
          const loadingMainHeight = Number(loadingSnap.mainHeight || 0);
          const loadedMainHeight = Number(loadedSnap.mainHeight || 0);
          const heightJumpPx = Math.round(Math.abs(loadedMainHeight - loadingMainHeight));
          const heightJumpPct = loadedMainHeight > 0
            ? +((heightJumpPx / loadedMainHeight) * 100).toFixed(1)
            : (heightJumpPx > 0 ? 100 : 0);
          const clsScore = +Number(loadedSnap.clsScore || 0).toFixed(4);
          const loadingAreaRatio = Number(loadingSnap.visibleAreaPx || 0) / Math.max(1, desktopSize.width * desktopSize.height);
          const loadedHasRealContent = loadedMainHeight >= 120 || Number(loadedSnap.cardCount || 0) >= 1 || Number(loadedSnap.visibleWords || 0) >= 8;
          const bareLoadingRe = /^(?:loading(?:\s+\w+)?|please\s+wait)(?:\.{1,3}|…)?$/i;
          const bareLoadingOnly =
            Number(loadingSnap.skeletonCount || 0) === 0 &&
            ((Number(loadingSnap.visibleWords || 0) <= 4 && bareLoadingRe.test(String(loadingSnap.trimmedText || ''))) ||
              (Number(loadingSnap.mainVisibleWords || 0) <= 4 && bareLoadingRe.test(String(loadingSnap.mainTrimmedText || ''))));
          const blankFlashDetected = Boolean(
            loadedHasRealContent && (loadingMainHeight < 48 || loadingAreaRatio < 0.035 || bareLoadingOnly)
          );

          if (blankFlashDetected) {
            issues.push({
              code: 'loading-blank-flash',
              severity: 'warn',
              msg: bareLoadingOnly
                ? `In-flight reload rendered bare unstyled loading text ("${loadingSnap.mainTrimmedText || loadingSnap.trimmedText}") instead of a geometry-matched skeleton`
                : `In-flight reload flashed an empty/near-blank viewport (mainHeight=${loadingMainHeight}px vs loaded=${loadedMainHeight}px, visibleArea=${(loadingAreaRatio * 100).toFixed(1)}%)`,
            });
          }

          const loadingCardCount = Number(loadingSnap.cardCount || 0);
          const loadedCardCount = Number(loadedSnap.cardCount || 0);
          const loadingSectionCount = Number(loadingSnap.sectionCount || 0);
          const loadedSectionCount = Number(loadedSnap.sectionCount || 0);

          const cardCountDiverged = !blankFlashDetected && (loadingCardCount > 0 || loadedCardCount > 0) && loadingCardCount !== loadedCardCount;
          const sectionCountDiverged =
            !blankFlashDetected &&
            loadingCardCount === 0 &&
            loadedCardCount === 0 &&
            loadingSectionCount > 0 &&
            loadedSectionCount > 0 &&
            loadingSectionCount !== loadedSectionCount;
          const heightJumped = !blankFlashDetected && heightJumpPx >= 60 && heightJumpPct > 18;

          if (cardCountDiverged || sectionCountDiverged || heightJumped) {
            const reasons = [];
            if (cardCountDiverged) reasons.push(`card/panel count ${loadingCardCount} -> ${loadedCardCount}`);
            if (sectionCountDiverged) reasons.push(`section count ${loadingSectionCount} -> ${loadedSectionCount}`);
            if (heightJumped) reasons.push(`main height ${loadingMainHeight}px -> ${loadedMainHeight}px (jump ${heightJumpPx}px / ${heightJumpPct}%)`);
            issues.push({
              code: 'loading-skeleton-mismatch',
              severity: 'warn',
              msg: `Loading skeleton diverges from settled layout (${reasons.join('; ')})`,
            });
          }

          if (clsScore > 0.10) {
            issues.push({
              code: 'loading-layout-shift',
              severity: 'warn',
              msg: `Reload-to-loaded Cumulative Layout Shift (CLS) reached ${clsScore} (> 0.10 threshold)`,
            });
          }

          const loadedTextLower = String(loadedSnap.trimmedText || '').toLowerCase();
          const prematureErrorMatches = [];
          for (const block of Array.isArray(loadingSnap.visibleTextBlocks) ? loadingSnap.visibleTextBlocks : []) {
            const m = PREMATURE_EMPTY_ERROR_RE.exec(block);
            if (!m) continue;
            const phrase = m[0].trim();
            const phraseLower = phrase.toLowerCase();
            if (!loadedTextLower.includes(phraseLower) && !prematureErrorMatches.includes(phrase)) {
              prematureErrorMatches.push(phrase);
            }
          }
          const prematureErrorFlash = prematureErrorMatches.length > 0;
          if (prematureErrorFlash) {
            issues.push({
              code: 'loading-premature-error-flash',
              severity: 'warn',
              msg: `Premature empty/offline/error text flashed while API requests were in flight and disappeared after load ("${prematureErrorMatches[0]}")`,
            });
          }

          resultsById.set(t.id, {
            tested: true,
            interceptedApiCount,
            blankFlashDetected,
            skeletonCount: Number(loadingSnap.skeletonCount || 0),
            loadingSectionCount,
            loadedSectionCount,
            loadingCardCount,
            loadedCardCount,
            loadingMainHeight,
            loadedMainHeight,
            heightJumpPx,
            heightJumpPct,
            clsScore,
            prematureErrorFlash,
            ...(prematureErrorMatches.length ? { prematureErrorMatches } : {}),
            passed: issues.length === 0,
            issues,
          });
        } catch (err) {
          holding = false;
          const leftovers = heldRequests.splice(0, heldRequests.length);
          await Promise.all(leftovers.map((r) => send('Fetch.continueRequest', { requestId: r.requestId }).catch(() => {})));
          await send('Fetch.disable').catch(() => {});
          resultsById.set(t.id, createEmptyLoadingAudit(`probe-error: ${err?.message || 'unknown'}`));
        } finally {
          unsubReqSent();
          unsubLoadFin();
          unsubLoadFail();
          unsubFetchPaused();
        }
      }
    }, Math.max(30000, loadingTargets.length * 15000));
  } finally {
    if (server) {
      try { server.closeAllConnections?.(); server.close(); } catch {}
    }
  }
  return resultsById;
}

// ---------------------------------------------------------------------------
// 2b. --audit-dom: Deterministic Live Dual-Viewport DOM Craft & A11y Rubric
// ---------------------------------------------------------------------------
async function cmdAuditDom() {
  const rawAuditDir = getFlag('--audit-dom');
  const hasDirArg = Boolean(rawAuditDir && rawAuditDir !== 'true' && fs.existsSync(path.resolve(rawAuditDir)));
  const variantsDir = hasDirArg ? path.resolve(rawAuditDir) : null;
  const serverRootDir = variantsDir || os.tmpdir();
  const outPath = path.resolve(getFlag('--out'));
  const scopePath = getFlag('--scope', null);
  const scopeCfg = scopePath && fs.existsSync(path.resolve(scopePath)) ? readJsonClean(path.resolve(scopePath)) : null;
  const adaptiveRubric = resolveAdaptiveRubric(scopeCfg, getFlag('--rubric', null));
  const cf = adaptiveRubric?.creativeFreedom || {};
  const platformFw = adaptiveRubric?.platformFramework || scopeCfg?.platformFramework || null;
  const scopeBudget = (scopeCfg && scopeCfg.scopeBudget) || {};
  const cliCategory = String(getFlag('--category', '') || scopeBudget.category || scopeBudget.format || '').toLowerCase();
  const isDeckMode = /(deck|slide|presentation)/.test(cliCategory);
  const isBrandMode = /(brand|identity|guideline)/.test(cliCategory);
  const auditProfile = resolveEvalProfile(scopeCfg, getFlag('--profile', null));
  const auditTaste = loadTasteProfile(getFlag('--taste', null));
  const allowLoFiSurface = Boolean(
    scopeBudget.allowLoFiSurface ||
    scopeCfg?.allowLoFiSurface ||
    (auditTaste.exists && tasteProfileAllowsLoFi(auditTaste.data, auditProfile))
  );
  const desktopSize = parseSizeFlag(getFlag('--desktop-size', isDeckMode ? '1280x720' : '1440x900'), isDeckMode ? 1280 : 1440, isDeckMode ? 720 : 900);
  const mobileSize = parseSizeFlag(getFlag('--mobile-size', '390x844'), 390, 844);
  const browser = findBrowser();

  const extraUrls = getMultiValues('--urls');
  const targets = prepareVariantTargets(variantsDir, extraUrls);
  if (!targets.length) throw new Error(`No HTML/React/URL variants found in ${variantsDir}`);

  const itemsReq = targets.map((t) => ({
    id: t.id,
    format: t.format,
    rel: t.relPath || t.url,
    route: t.url ? t.url : `/variants/${t.relPath}`,
  }));

  const rubricCfg = {
    ...(ANCHOR.domRubricDefaults || { minContrastBody: 4.5, minContrastLarge: 3.0, minTouchTargetPx: 36, idealTouchTargetPx: 44, maxFontFamilies: 3, minMobileFontPx: 12 }),
    scopeBudget,
    desktopSize,
    mobileSize,
  };

  const workerHtml = `<!doctype html><html><body style="margin:0;background:#111"><script>
    const ITEMS = ${JSON.stringify(itemsReq)};
    const CFG = ${JSON.stringify(rubricCfg)};

    function parseRgba(str) {
      if (!str || str === 'transparent') return [0, 0, 0, 0];
      const m = str.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/i);
      if (!m) return [0, 0, 0, 0];
      return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
    }
    function blendOver(fg, bg) {
      const a = fg[3] + bg[3] * (1 - fg[3]);
      if (a <= 0) return [255, 255, 255, 1];
      return [
        (fg[0] * fg[3] + bg[0] * bg[3] * (1 - fg[3])) / a,
        (fg[1] * fg[3] + bg[1] * bg[3] * (1 - fg[3])) / a,
        (fg[2] * fg[3] + bg[2] * bg[3] * (1 - fg[3])) / a,
        a
      ];
    }
    function relLum(rgb) {
      const ch = rgb.slice(0, 3).map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    }
    function contrastRatio(c1, c2) {
      const l1 = relLum(c1), l2 = relLum(c2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }
    function effectiveBg(el, win) {
      const chain = [];
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const st = win.getComputedStyle(cur);
        const c = parseRgba(st.backgroundColor);
        if (c[3] > 0) chain.unshift(c);
        cur = cur.parentElement;
      }
      let acc = [255, 255, 255, 1];
      for (const c of chain) acc = blendOver(c, acc);
      return acc;
    }
    function isVisible(el, win) {
      const st = win.getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) < 0.05) return false;
      const r = el.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    }

    function auditDocument(win, vw, vh, mode) {
      const doc = win.document;
      const de = doc.documentElement;
      const body = doc.body;
      const scrollWidth = Math.max(de.scrollWidth, body ? body.scrollWidth : 0);
      const scrollHeight = Math.max(de.scrollHeight, body ? body.scrollHeight : 0);
      const overflowX = Math.max(0, Math.round(scrollWidth - vw));

      const brokenImages = [];
      doc.querySelectorAll('img').forEach((im) => {
        if (!im.complete || im.naturalWidth === 0) brokenImages.push(im.getAttribute('src') || 'img');
      });

      const textBoxes = [];
      const lowContrast = [];
      const tinyMobileFonts = [];
      const fontFamilies = new Set();
      let maxFontPx = 0;
      let bodyFontPx = 15;

      const allEls = Array.from(doc.querySelectorAll('body *'));
      for (const el of allEls) {
        if (!isVisible(el, win)) continue;
        const tag = el.tagName.toLowerCase();
        if (tag === 'script' || tag === 'style' || tag === 'svg' || tag === 'g' || tag === 'path') continue;
        const directText = Array.from(el.childNodes)
          .filter((n) => n.nodeType === 3)
          .map((n) => n.textContent.trim())
          .join(' ')
          .trim();
        if (!directText) continue;

        const st = win.getComputedStyle(el);
        const fsPx = parseFloat(st.fontSize) || 16;
        const fw = parseInt(st.fontWeight, 10) || 400;
        const ffPrimary = (st.fontFamily || '').split(',')[0].replace(/["']/g, '').trim();
        if (ffPrimary) fontFamilies.add(ffPrimary);
        if (fsPx > maxFontPx) maxFontPx = fsPx;
        if (tag === 'p') bodyFontPx = fsPx;

        const rect = el.getBoundingClientRect();
        if (el.namespaceURI && el.namespaceURI.includes('svg')) {
          textBoxes.push({ el, text: directText.slice(0, 28), tag, svg: true, x: rect.left, y: rect.top, w: rect.width, h: rect.height });
          continue;
        }
        const isDecorativeStrokeOverlay = Boolean(el.closest('[aria-hidden="true"]')) && (st.pointerEvents === 'none' || st.color === 'rgba(0, 0, 0, 0)');
        if (!isDecorativeStrokeOverlay) {
          textBoxes.push({ el, text: directText.slice(0, 28), tag, svg: false, x: rect.left, y: rect.top, w: rect.width, h: rect.height });
        }

        let hasBgImg = false;
        let p = el;
        while (p && p.nodeType === 1) {
          if (win.getComputedStyle(p).backgroundImage !== 'none') { hasBgImg = true; break; }
          p = p.parentElement;
        }
        if (!hasBgImg) {
          const fg = blendOver(parseRgba(st.color), effectiveBg(el, win));
          const bg = effectiveBg(el, win);
          const cr = contrastRatio(fg, bg);
          const isLarge = fsPx >= 24 || (fsPx >= 18.5 && fw >= 700);
          const minReq = isLarge ? CFG.minContrastLarge : CFG.minContrastBody;
          if (cr < minReq) {
            lowContrast.push({ text: directText.slice(0, 26), ratio: +cr.toFixed(2), required: minReq, mode });
          }
        }
        if (mode === 'mobile' && fsPx < CFG.minMobileFontPx) {
          tinyMobileFonts.push({ text: directText.slice(0, 24), fontSize: +fsPx.toFixed(1) });
        }
      }

      const fixedOverlayOwner = (el) => {
        let cur = el;
        while (cur && cur.nodeType === 1) {
          const pos = win.getComputedStyle(cur).position;
          if ((pos === 'fixed' || pos === 'sticky') && cur.matches('header, nav, .site-header, .top, .mobile-tabbar, .bottom-nav')) {
            return cur;
          }
          cur = cur.parentElement;
        }
        return null;
      };
      const collisions = [];
      for (let i = 0; i < textBoxes.length; i++) {
        for (let j = i + 1; j < textBoxes.length; j++) {
          const a = textBoxes[i], b = textBoxes[j];
          if (a.el && b.el && (a.el.contains(b.el) || b.el.contains(a.el))) continue;
          if (a.el && b.el && fixedOverlayOwner(a.el) !== fixedOverlayOwner(b.el)) continue;
          const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
          const iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
          const inter = ix * iy;
          if (inter <= 0) continue;
          const minArea = Math.max(1, Math.min(a.w * a.h, b.w * b.h));
          if (inter / minArea > 0.22) {
            collisions.push({ a: a.text, b: b.text, overlapPct: Math.round((inter / minArea) * 100), mode });
          }
        }
      }

      const smallTargets = [];
      let sub48TargetCount = 0;
      const controls = Array.from(doc.querySelectorAll('button, a[href], input, select, [role="button"]')).filter((el) => isVisible(el, win));
      for (const c of controls) {
        const r = c.getBoundingClientRect();
        if (mode === 'mobile' && (r.height < 48 || r.width < 44)) {
          sub48TargetCount++;
        }
        if (r.height < CFG.idealTouchTargetPx || r.width < CFG.minTouchTargetPx) {
          smallTargets.push({
            label: (c.innerText || c.getAttribute('aria-label') || c.tagName).trim().slice(0, 24),
            w: Math.round(r.width),
            h: Math.round(r.height),
            severe: r.height < CFG.minTouchTargetPx
          });
        }
      }

      const sectionCount = doc.querySelectorAll('section').length;
      const bodyText = (body ? body.innerText : '').trim();
      const visibleWords = bodyText ? bodyText.split(/\\s+/).filter(Boolean).length : 0;
      const arrowButtons = controls.filter((c) => /(?:→|↗|->)\\s*$/.test((c.innerText || '').trim())).length;
      const numberedClichés = /\\b01\\b[\\s\\S]{0,400}\\b02\\b[\\s\\S]{0,400}\\b03\\b/.test(bodyText);

      // v4.2 Runtime Spatial Topology & Cutout Layering Geometry Probe
      const vpArea = Math.max(1, vw * vh);
      let largestMediaCoverage = 0;
      const mediaEls = Array.from(doc.querySelectorAll('img, video, canvas, svg')).filter((el) => isVisible(el, win));
      const mediaBoxes = [];
      for (const el of mediaEls) {
        const r = el.getBoundingClientRect();
        if (r.width < 24 || r.height < 24) continue;
        const area = Math.min(vw, Math.max(0, r.right) - Math.max(0, r.left)) * Math.min(vh, Math.max(0, r.bottom) - Math.max(0, r.top));
        const cov = area / vpArea;
        if (cov > largestMediaCoverage) largestMediaCoverage = cov;
        const st = win.getComputedStyle(el);
        const z = parseInt(st.zIndex, 10);
        const srcAttr = el.getAttribute('src') || '';
        const isCutoutMarked = el.getAttribute('data-gestalt-cutout') === 'true' ||
          (el.tagName.toLowerCase() === 'img' && /\\.png(?:\\?|$)/i.test(srcAttr) && (st.position === 'absolute' || st.position === 'relative' || (Number.isFinite(z) && z !== 0) || (st.filter && st.filter.includes('drop-shadow'))));
        mediaBoxes.push({ el, x: r.left, y: r.top, w: r.width, h: r.height, isCutoutMarked, pos: st.position, z: Number.isFinite(z) ? z : 0 });
      }
      for (const el of allEls) {
        if (!isVisible(el, win)) continue;
        const bgImg = win.getComputedStyle(el).backgroundImage;
        if (bgImg && bgImg !== 'none' && bgImg.includes('url(')) {
          const r = el.getBoundingClientRect();
          const cov = (Math.min(vw, r.width) * Math.min(vh, r.height)) / vpArea;
          if (cov > largestMediaCoverage) largestMediaCoverage = cov;
        }
      }

      const displayHeads = Array.from(doc.querySelectorAll('h1, h2')).filter((el) => isVisible(el, win)).map((el) => {
        const r = el.getBoundingClientRect();
        return { el, x: r.left, y: r.top, w: r.width, h: r.height };
      }).filter((h) => h.w > 40 && h.h > 24);

      let interleavedLayerCount = 0;
      let cutoutMobileMaxObscurePct = 0;
      for (const m of mediaBoxes) {
        const mCov = (m.w * m.h) / vpArea;
        if (mCov >= 0.65 && !m.isCutoutMarked) continue;
        if (!m.isCutoutMarked && m.pos !== 'absolute') continue;
        for (const h of displayHeads) {
          const ix = Math.max(0, Math.min(m.x + m.w, h.x + h.w) - Math.max(m.x, h.x));
          const iy = Math.max(0, Math.min(m.y + m.h, h.y + h.h) - Math.max(m.y, h.y));
          const inter = ix * iy;
          if (inter <= 0) continue;
          const headRatio = inter / Math.max(1, h.w * h.h);
          const minRatio = inter / Math.max(1, Math.min(m.w * m.h, h.w * h.h));
          if (minRatio >= 0.04 && headRatio <= 0.78) interleavedLayerCount++;
          if (mode === 'mobile' && m.isCutoutMarked) {
            cutoutMobileMaxObscurePct = Math.max(cutoutMobileMaxObscurePct, Math.round(headRatio * 100));
          }
        }
      }

      const explicitFrames = doc.querySelectorAll('[data-gestalt-frame]').length;
      let tallSiblingFrames = 0;
      const frameParents = new Map();
      for (const el of allEls) {
        if (!isVisible(el, win)) continue;
        const r = el.getBoundingClientRect();
        if (r.width >= 150 && r.width <= 420 && r.height >= r.width * 1.15 && r.height <= 860 && el.parentElement) {
          const st = win.getComputedStyle(el);
          const hasFrameStyle = (st.borderWidth && parseFloat(st.borderWidth) > 0) || (st.borderRadius && parseFloat(st.borderRadius) >= 12) || (st.boxShadow && st.boxShadow !== 'none');
          if (hasFrameStyle) frameParents.set(el.parentElement, (frameParents.get(el.parentElement) || 0) + 1);
        }
      }
      for (const cnt of frameParents.values()) if (cnt > tallSiblingFrames) tallSiblingFrames = cnt;
      const multiFrameCount = Math.max(explicitFrames, tallSiblingFrames);

      let hasSidebarShell = false;
      for (const el of doc.querySelectorAll('aside, nav, [data-gestalt-sidebar]')) {
        if (!isVisible(el, win)) continue;
        const r = el.getBoundingClientRect();
        if (r.width >= 140 && r.width <= 340 && r.height >= vh * 0.55) { hasSidebarShell = true; break; }
      }
      const dataTableCount = doc.querySelectorAll('table, [role="grid"], [role="tablist"]').length;
      const telemetryHits = (bodyText.match(/\\b\\d+(?:\\.\\d+)?\\s*(?:°C|Hz|kHz|dB|mL|ms|RPM|V|W|Ω|%)/g) || []).length;
      const svgCount = doc.querySelectorAll('svg').length;

      let isTwoColSplit = false;
      for (const el of doc.querySelectorAll('section, main, main > div')) {
        if (!isVisible(el, win)) continue;
        const st = win.getComputedStyle(el);
        if (st.display !== 'grid' && st.display !== 'flex') continue;
        const kids = Array.from(el.children).filter((c) => isVisible(c, win));
        if (kids.length === 2) {
          const r1 = kids[0].getBoundingClientRect();
          const r2 = kids[1].getBoundingClientRect();
          if (r1.width >= vw * 0.26 && r2.width >= vw * 0.26 && Math.abs(r1.top - r2.top) < 240 && r1.right <= r2.left + 80) {
            isTwoColSplit = true;
            break;
          }
        }
      }

      // v4.3 Gestalt Craft Signals: Webfont Authorship, Orphan Headline Word, Equal-Weight Grid Cliché
      const loadedWebFonts = [];
      try {
        if (doc.fonts && typeof doc.fonts.forEach === 'function') {
          const seenWf = new Set();
          doc.fonts.forEach((f) => {
            if (f.status === 'loaded' && f.family) {
              const fam = String(f.family).replace(/['"]/g, '').trim();
              if (fam && !seenWf.has(fam)) { seenWf.add(fam); loadedWebFonts.push(fam); }
            }
          });
        }
      } catch {}

      const orphanHeadlines = [];
      for (const h1 of Array.from(doc.querySelectorAll('h1')).filter((el) => isVisible(el, win))) {
        const txt = (h1.textContent || '').replace(/\s+/g, ' ').trim();
        const words = txt.split(' ').filter(Boolean);
        if (words.length < 3) continue;
        try {
          const range = doc.createRange();
          const walker = doc.createTreeWalker(h1, NodeFilter.SHOW_TEXT);
          const lineGroups = new Map();
          let node;
          while ((node = walker.nextNode())) {
            const str = node.nodeValue || '';
            const re = /\\S+/g;
            let m;
            while ((m = re.exec(str))) {
              range.setStart(node, m.index);
              range.setEnd(node, m.index + m[0].length);
              const rect = range.getBoundingClientRect();
              if (rect.width <= 0 || rect.height <= 0) continue;
              const lineKey = Math.round(rect.top / 8) * 8;
              if (!lineGroups.has(lineKey)) lineGroups.set(lineKey, []);
              lineGroups.get(lineKey).push(m[0]);
            }
          }
          const sortedLines = Array.from(lineGroups.entries()).sort((a, b) => a[0] - b[0]).map((e) => e[1]);
          if (sortedLines.length >= 2) {
            const lastLine = sortedLines[sortedLines.length - 1];
            const prevLine = sortedLines[sortedLines.length - 2];
            if (lastLine.length === 1 && prevLine.length >= 2 && lastLine[0].length <= 12) {
              orphanHeadlines.push({ text: txt.slice(0, 48), orphanWord: lastLine[0], lines: sortedLines.length });
            }
          }
        } catch {}
      }

      let equalWeightGridCount = 0;
      if (mode === 'desktop') {
        for (const el of doc.querySelectorAll('section, div, ul')) {
          if (!isVisible(el, win)) continue;
          const st = win.getComputedStyle(el);
          if (st.display !== 'grid' && st.display !== 'flex') continue;
          const kids = Array.from(el.children).filter((c) => isVisible(c, win));
          if (kids.length < 4 || kids.length > 6) continue;
          const boxes = kids.map((c) => c.getBoundingClientRect()).filter((r) => r.width >= 140 && r.height >= 72);
          if (boxes.length !== kids.length) continue;
          const avgW = boxes.reduce((s, r) => s + r.width, 0) / boxes.length;
          const avgH = boxes.reduce((s, r) => s + r.height, 0) / boxes.length;
          const sameW = boxes.every((r) => Math.abs(r.width - avgW) / Math.max(1, avgW) < 0.06);
          const sameH = boxes.every((r) => Math.abs(r.height - avgH) / Math.max(1, avgH) < 0.08);
          const sameRow = boxes.every((r) => Math.abs(r.top - boxes[0].top) < 16);
          const isUnboxedMediaShelf = kids.every((c) => {
            const cst = win.getComputedStyle(c);
            const hasBorder = (parseFloat(cst.borderTopWidth) || 0) > 0 || (parseFloat(cst.borderLeftWidth) || 0) > 0;
            const bg = String(cst.backgroundColor || 'transparent').toLowerCase();
            const isTransparentBg = bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)' || /rgba\([^)]+,\s*0\s*\)/.test(bg);
            return (c.tagName === 'FIGURE' || Boolean(c.querySelector('img'))) && !hasBorder && isTransparentBg;
          });
          if (sameW && sameH && sameRow && !isUnboxedMediaShelf) equalWeightGridCount++;
        }
      }

      // Per-slide 16:9 deck audit telemetry (active for presentation-deck mode)
      const slideEls = Array.from(doc.querySelectorAll('.slide, [data-slide], main > section, body > section'));
      const slideItems = [];
      let sameBgRun = 0, sameBgRunMax = 0, prevBg = null;
      for (const sEl of slideEls) {
        if (!isVisible(sEl, win)) continue;
        const sr = sEl.getBoundingClientRect();
        if (sr.width < 400 || sr.height < 300) continue;
        const st = win.getComputedStyle(sEl);
        const bgKey = st.backgroundColor || 'transparent';
        if (bgKey === prevBg) sameBgRun++; else { sameBgRun = 1; prevBg = bgKey; }
        if (sameBgRun > sameBgRunMax) sameBgRunMax = sameBgRun;
        const sWords = ((sEl.innerText || '').trim().split(/\\s+/).filter(Boolean)).length;
        const ovfX = Math.max(0, Math.round(sEl.scrollWidth - sEl.clientWidth));
        const ovfY = Math.max(0, Math.round(sEl.scrollHeight - sEl.clientHeight));
        slideItems.push({ w: Math.round(sr.width), h: Math.round(sr.height), words: sWords, ovfX, ovfY, bg: bgKey });
      }
      const slideAudit = {
        count: slideItems.length,
        maxWords: slideItems.length ? Math.max(...slideItems.map((x) => x.words)) : 0,
        avgWords: slideItems.length ? +(slideItems.reduce((s, x) => s + x.words, 0) / slideItems.length).toFixed(1) : 0,
        overflowSlides: slideItems.filter((x) => x.ovfX > 4 || x.ovfY > 4).length,
        sameBgRunMax,
        slides: slideItems,
      };

      // Fake-Swiss 2nd-order AI slop probe: repetitive fraction counters (01 / 04, 1 / 10), mechanical numbered slash headers (01 / MARK, A / COVER), and decorative uppercase mono corner stamps (EDITION 01, SEOUL, HANGUL / DISPLAY GLYPH)
      const fractionIndices = [];
      const numberedSlashHeaders = [];
      const monoCornerStamps = [];
      const leafEls = doc.querySelectorAll('span, p, div, a, header, footer, small, label, li, h2, h3, h4, h5, h6');
      for (const el of leafEls) {
        if (el.children && el.children.length > 0) continue;
        if (!isVisible(el, win)) continue;
        if (el.closest('nav') && (el.tagName === 'A' || el.tagName === 'BUTTON')) continue;
        const txt = (el.textContent || '').replace(/\\s+/g, ' ').trim();
        if (txt.length < 2 || txt.length > 56) continue;
        const st = win.getComputedStyle(el);
        const fs = parseFloat(st.fontSize) || 16;
        if (fs > 16) continue;
        if (/^#[0-9A-Fa-f]{3,8}$/.test(txt) || /^\\d{1,3}%$/.test(txt) || /^\\d+(?:\\.\\d+)?[x×]$/.test(txt)) continue;
        if (/^0?\\d{1,2}\\s*\\/\\s*0?\\d{1,2}$/.test(txt)) {
          fractionIndices.push(txt);
          continue;
        }
        if (/^(?:0?\\d|[A-D])\\s*[\\/·\\-]\\s*[A-Z가-힣]/.test(txt)) {
          numberedSlashHeaders.push(txt);
        }
        const ff = (st.fontFamily || '').toLowerCase();
        const isMono = /mono|consolas|courier|code/.test(ff);
        const isUpper = st.textTransform === 'uppercase' || (/[A-Z]{2,}/.test(txt) && !/[a-z]/.test(txt) && !/[가-힣]/.test(txt));
        const ls = parseFloat(st.letterSpacing) || 0;
        if (isUpper && (isMono || ls >= 0.4 || txt.includes('/') || txt.includes('·'))) {
          monoCornerStamps.push(txt);
        }
      }

      // 2.5-Order Signal-Inversion Lo-Fi probes: full-viewport grain/scanline/dither camouflage overlays & oversized decorative ASCII art
      // Localized domain-intrinsic elements (e.g. small SHA-256 pixel logo/favicon) stay under the 50% viewport threshold or opt out via data-gestalt-domain-medium="true".
      const fullScreenNoiseOverlays = [];
      const decorativeAsciiBlocks = [];
      const lofiVpArea = Math.max(1, vw * vh);
      for (const el of doc.querySelectorAll('div, span, section, svg, canvas, [aria-hidden]')) {
        if (!isVisible(el, win)) continue;
        if (el.getAttribute('data-gestalt-domain-medium') === 'true') continue;
        const r = el.getBoundingClientRect();
        const areaRatio = (r.width * r.height) / lofiVpArea;
        if (areaRatio < 0.50) continue;
        const st = win.getComputedStyle(el);
        const tag = el.tagName.toLowerCase();
        const bgImg = st.backgroundImage || '';
        const filterStr = st.filter || '';
        const idCls = ((el.id || '') + ' ' + (typeof el.className === 'string' ? el.className : '')).toLowerCase();
        const isNoiseSvg = tag === 'svg' && Boolean(el.querySelector('feTurbulence'));
        const isNoiseBg = /feTurbulence/i.test(bgImg) || (/repeating-linear-gradient/i.test(bgImg) && /(?:1px|2px|3px|4px)/.test(bgImg));
        const isNoiseFilter = /url\\(#[^)]*(?:noise|grain|dither|crt)/i.test(filterStr);
        const isPixelCanvas = tag === 'canvas' && (st.imageRendering === 'pixelated' || /(?:dither|noise|grain|crt|scanline)/i.test(idCls));
        const isOverlayLike = st.pointerEvents === 'none' || st.position === 'fixed' || st.position === 'absolute' || tag === 'svg' || tag === 'canvas';
        if (isOverlayLike && (isNoiseSvg || isNoiseBg || isNoiseFilter || isPixelCanvas)) {
          fullScreenNoiseOverlays.push({
            tag,
            areaPct: Math.round(areaRatio * 100),
            kind: isNoiseSvg ? 'svg-turbulence' : isPixelCanvas ? 'dither-canvas' : isNoiseFilter ? 'filter-noise' : 'css-noise-scanline',
          });
        }
      }
      for (const el of doc.querySelectorAll('pre, code, div, p')) {
        if (!isVisible(el, win)) continue;
        if (el.children && el.children.length > 0 && el.tagName.toLowerCase() !== 'pre') continue;
        if (el.getAttribute('data-gestalt-domain-medium') === 'true') continue;
        const rawTxt = el.textContent || '';
        const lines = rawTxt.split(/\\r?\\n/).filter((ln) => ln.trim().length > 0);
        if (lines.length < 4 || rawTxt.length < 80) continue;
        const nonWs = rawTxt.replace(/\\s+/g, '');
        if (nonWs.length < 60) continue;
        const symHits = (nonWs.match(/[^\\p{L}\\p{N}]/gu) || []).length;
        const symRatio = symHits / nonWs.length;
        if (symRatio < 0.55) continue;
        const r = el.getBoundingClientRect();
        const areaRatio = (r.width * r.height) / lofiVpArea;
        if (areaRatio < 0.04) continue;
        const ariaHidden = el.getAttribute('aria-hidden') === 'true' || Boolean(el.closest('[aria-hidden="true"]'));
        decorativeAsciiBlocks.push({
          tag: el.tagName.toLowerCase(),
          lines: lines.length,
          symRatio: +symRatio.toFixed(2),
          areaPct: Math.round(areaRatio * 100),
          ariaHidden,
        });
      }

      // v4.8 Platform UI/UX Measurable DOM Signals (Liquid Glass, Material 3, Safe Area, Direct-Entry Hero Bloat)
      let hasBackdropGlass = false;
      let hasBottomNav = false;
      let hasFloatingBottomNav = false;
      for (const el of allEls) {
        if (!isVisible(el, win)) continue;
        const st = win.getComputedStyle(el);
        const bf = (st.backdropFilter || st.webkitBackdropFilter || '').trim().toLowerCase();
        if (bf && bf !== 'none') hasBackdropGlass = true;
        const tag = el.tagName.toLowerCase();
        const role = (el.getAttribute('role') || '').toLowerCase();
        if (tag === 'nav' || tag === 'footer' || role === 'tablist' || role === 'navigation') {
          const r = el.getBoundingClientRect();
          if (r.bottom >= vh * 0.78 && r.height >= 32 && r.height <= 130 && r.width >= vw * 0.35) {
            hasBottomNav = true;
            const br = parseFloat(st.borderRadius) || 0;
            if (br >= 14 || (vh - r.bottom) >= 4 || (bf && bf !== 'none')) hasFloatingBottomNav = true;
          }
        }
      }
      let safeAreaCssDeclared = Boolean(
        doc.querySelector('meta[name="viewport"][content*="viewport-fit=cover"]') ||
        doc.querySelector('[style*="safe-area-inset"]')
      );
      if (!safeAreaCssDeclared) {
        try {
          for (const stEl of doc.querySelectorAll('style')) {
            if (/safe-area-inset/i.test(stEl.textContent || '')) { safeAreaCssDeclared = true; break; }
          }
        } catch {}
      }
      if (!safeAreaCssDeclared) {
        try {
          for (const sheet of Array.from(doc.styleSheets || [])) {
            let rules = null;
            try { rules = sheet.cssRules; } catch { continue; }
            for (const rule of Array.from(rules || [])) {
              if (/safe-area-inset/i.test(rule.cssText || '')) { safeAreaCssDeclared = true; break; }
            }
            if (safeAreaCssDeclared) break;
          }
        } catch {}
      }
      let marketingHeroDetected = false;
      const topH1 = Array.from(doc.querySelectorAll('h1')).find((el) => {
        if (!isVisible(el, win)) return false;
        const r = el.getBoundingClientRect();
        return r.top < vh * 0.45 && (parseFloat(win.getComputedStyle(el).fontSize) || 0) >= 38;
      });
      if (topH1) {
        const heroBox = topH1.closest('header, section') || topH1.parentElement;
        if (heroBox && heroBox !== body && heroBox !== doc.documentElement) {
          const hr = heroBox.getBoundingClientRect();
          const hasAppWidgets = heroBox.querySelectorAll('input, select, textarea, table, canvas, [role="grid"], [role="slider"]').length > 0;
          const hasHeroCopy = heroBox.querySelectorAll('p').length > 0;
          const hasHeroCta = heroBox.querySelectorAll('a[href], button').length > 0;
          const h1Words = (topH1.textContent || '').trim().split(/\\s+/).filter(Boolean).length;
          if (!hasAppWidgets && hasHeroCopy && hasHeroCta && h1Words >= 3 && hr.top < vh * 0.2 && hr.height >= vh * 0.30) {
            marketingHeroDetected = true;
          }
        }
      }

      const declaredTopo = (doc.documentElement.getAttribute('data-gestalt-topology') || (body && body.getAttribute('data-gestalt-topology')) || '').trim().toLowerCase() || null;
      let detectedTopology = 'editorial-split';
      if (interleavedLayerCount > 0) detectedTopology = 'typo-object-interleave';
      else if (largestMediaCoverage >= 0.72) detectedTopology = 'full-bleed-poster';
      else if (multiFrameCount >= 3) detectedTopology = 'multi-device-showcase';
      else if (hasSidebarShell || (controls.length >= 8 && (dataTableCount > 0 || !isTwoColSplit))) detectedTopology = 'dense-app-workspace';
      else if ((telemetryHits >= 3 && svgCount >= 1 && controls.length >= 2) || (declaredTopo === 'hardware-instrument' && svgCount >= 1)) detectedTopology = 'hardware-instrument';
      else if (isTwoColSplit) detectedTopology = 'editorial-split';
      else if (declaredTopo) detectedTopology = declaredTopo;

      const interactiveFocusCandidateCount = Array.from(
        doc.querySelectorAll('svg[tabindex], [role="slider"], [role="switch"], button:not([disabled]), a[href], input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
      ).filter((el) => {
        if (!isVisible(el, win) || el.getAttribute('aria-disabled') === 'true' || el.disabled) return false;
        const tiAttr = el.getAttribute('tabindex');
        if (tiAttr !== null) {
          const n = parseInt(tiAttr, 10);
          return Number.isFinite(n) && n >= 0;
        }
        return typeof el.tabIndex === 'number' && el.tabIndex >= 0;
      }).length;

      return {
        vw, vh, scrollWidth, scrollHeight, overflowX,
        brokenImages,
        lowContrast,
        collisions,
        smallTargets,
        tinyMobileFonts,
        fontFamilyCount: fontFamilies.size,
        fontFamilies: Array.from(fontFamilies),
        typeScaleRatio: +(maxFontPx / Math.max(12, bodyFontPx)).toFixed(2),
        sectionCount,
        controlCount: controls.length,
        interactiveFocusCandidateCount,
        visibleWords,
        arrowButtons,
        numberedClichés,
        declaredTopology: declaredTopo,
        detectedTopology,
        topologySignals: {
          largestMediaCoverage: +largestMediaCoverage.toFixed(3),
          interleavedLayerCount,
          cutoutMobileMaxObscurePct,
          multiFrameCount,
          hasSidebarShell,
          dataTableCount,
          telemetryHits,
          isTwoColSplit
        },
        craftSignals: {
          loadedWebFonts,
          orphanHeadlines,
          equalWeightGridCount,
          fractionIndices,
          numberedSlashHeaders,
          monoCornerStampCount: monoCornerStamps.length,
          monoCornerStampSamples: monoCornerStamps.slice(0, 8),
          fullScreenNoiseOverlays,
          decorativeAsciiBlocks,
        },
        platformUxSignals: {
          hasBackdropGlass,
          hasBottomNav,
          hasFloatingBottomNav,
          sub48TargetCount,
          marketingHeroDetected,
          safeAreaCssDeclared
        },
        slideAudit
      };
    }

    function loadFrame(url, w, h) {
      return new Promise((resolve, reject) => {
        const f = document.createElement('iframe');
        f.style.cssText = 'border:0;position:fixed;left:0;top:0;width:' + w + 'px;height:' + h + 'px;';
        f.width = String(w);
        f.height = String(h);
        const timer = setTimeout(() => { f.remove(); reject(new Error('iframe timeout ' + url)); }, 15000);
        f.onload = async () => {
          try {
            const fontsReady = f.contentWindow && f.contentWindow.document && f.contentWindow.document.fonts
              ? f.contentWindow.document.fonts.ready
              : Promise.resolve();
            await Promise.race([fontsReady, new Promise((r) => setTimeout(r, 1500))]);
          } catch {}
          setTimeout(() => {
            clearTimeout(timer);
            try {
              const res = auditDocument(f.contentWindow, w, h, w <= 500 ? 'mobile' : 'desktop');
              f.remove();
              resolve(res);
            } catch (e) { f.remove(); reject(e); }
          }, 250);
        };
        f.src = url;
        document.body.appendChild(f);
      });
    }

    (async () => {
      try {
        const out = [];
        for (const it of ITEMS) {
          const desktop = await loadFrame(it.route, CFG.desktopSize.width, CFG.desktopSize.height);
          const mobile = await loadFrame(it.route, CFG.mobileSize.width, CFG.mobileSize.height);
          out.push({ id: it.id, rel: it.rel, desktop, mobile });
        }
        await fetch('/__done', { method: 'POST', body: JSON.stringify(out) });
      } catch (e) {
        await fetch('/__fail', { method: 'POST', body: String((e && e.stack) || e) });
      }
    })();
  </script></body></html>`;

  const rawAudits = await runChromeDomServerJob(browser, serverRootDir, workerHtml, {}, 75000);
  const targetsById = new Map(targets.map((t) => [t.id, t]));
  const focusEligibleTargets = rawAudits
    .filter((a) => Number(a.desktop?.interactiveFocusCandidateCount || 0) > 0)
    .map((a) => targetsById.get(a.id))
    .filter(Boolean);
  const focusAuditById = focusEligibleTargets.length
    ? await runFocusRingCdpAudit(browser, serverRootDir, focusEligibleTargets, desktopSize)
    : new Map();

  const loadingEligibleTargets = targets.filter((t) => targetMayTriggerApiFetch(t));
  const loadingAuditById = loadingEligibleTargets.length
    ? await runLoadingSkeletonCdpAudit(browser, serverRootDir, loadingEligibleTargets, desktopSize)
    : new Map();

  const items = rawAudits.map((a) => {
    const d = a.desktop;
    const m = a.mobile;
    const domIssues = [];
    let hardFail = false;

    let layoutIntegrity = 25;
    if (d.brokenImages.length > 0) {
      hardFail = true;
      layoutIntegrity = 0;
      domIssues.push({ severity: 'floor', code: 'broken-img', msg: `Broken image(s): ${d.brokenImages.join(', ')}` });
    }
    if (d.overflowX > 4) {
      hardFail = d.overflowX > 24;
      layoutIntegrity -= Math.min(18, 6 + d.overflowX * 0.2);
      domIssues.push({ severity: d.overflowX > 24 ? 'floor' : 'warn', code: 'desktop-overflow-x', msg: `Desktop horizontal overflow +${d.overflowX}px` });
    }
    if (!isDeckMode && m.overflowX > 4) {
      hardFail = hardFail || m.overflowX > 20;
      layoutIntegrity -= Math.min(18, 6 + m.overflowX * 0.25);
      domIssues.push({ severity: m.overflowX > 20 ? 'floor' : 'warn', code: 'mobile-overflow-x', msg: `Mobile 390px horizontal overflow +${m.overflowX}px` });
    }
    const sa = d.slideAudit || { count: 0, maxWords: 0, avgWords: 0, overflowSlides: 0, sameBgRunMax: 0, slides: [] };
    if (isDeckMode && sa.overflowSlides > 0) {
      hardFail = true;
      layoutIntegrity -= Math.min(18, sa.overflowSlides * 9);
      domIssues.push({ severity: 'floor', code: 'slide-internal-overflow', msg: `${sa.overflowSlides} 16:9 slide(s) overflow their fixed canvas frame` });
    }
    const activeCollisions = isDeckMode ? d.collisions : [...d.collisions, ...m.collisions];
    const totalCollisions = activeCollisions.length;
    if (totalCollisions > 0) {
      if (totalCollisions >= 3) hardFail = true;
      layoutIntegrity -= Math.min(20, totalCollisions * 8);
      const sample = activeCollisions[0];
      domIssues.push({ severity: totalCollisions >= 3 ? 'floor' : 'warn', code: 'text-collision', msg: `${totalCollisions} overlapping text box pair(s) (e.g. "${sample.a}" vs "${sample.b}")` });
    }
    layoutIntegrity = +clamp(layoutIntegrity, 0, 25).toFixed(1);

    let contrastA11y = 25;
    const allLowC = isDeckMode ? d.lowContrast : [...d.lowContrast, ...m.lowContrast];
    if (allLowC.length > 0) {
      const worst = Math.min(...allLowC.map((x) => x.ratio));
      if (worst < 2.4) hardFail = true;
      contrastA11y -= Math.min(22, allLowC.length * 5);
      domIssues.push({ severity: worst < 2.4 ? 'floor' : 'warn', code: 'low-contrast', msg: `${allLowC.length} low-contrast text element(s) (worst ${worst}:1)` });
    }
    if (!isDeckMode && m.tinyMobileFonts.length > 0) {
      contrastA11y -= Math.min(8, m.tinyMobileFonts.length * 2.5);
      domIssues.push({ severity: 'warn', code: 'tiny-mobile-font', msg: `${m.tinyMobileFonts.length} mobile text element(s) < 12px` });
    }
    contrastA11y = +clamp(contrastA11y, 0, 25).toFixed(1);

    let mobileErgonomics = 20;
    if (isDeckMode) {
      if (sa.count > 0 && sa.maxWords > 60) {
        mobileErgonomics -= Math.min(12, Math.round((sa.maxWords - 45) * 0.25));
        domIssues.push({ severity: 'warn', code: 'slide-word-bloat', msg: `Densest slide has ${sa.maxWords} words (presentation-deck target <= 45 words/slide)` });
      }
      if (sa.sameBgRunMax >= 3) {
        mobileErgonomics -= 6;
        domIssues.push({ severity: 'warn', code: 'slide-bg-monotony', msg: `${sa.sameBgRunMax} consecutive slides share the exact same background color; vary surface pacing` });
      }
    } else {
      const severeTargets = m.smallTargets.filter((t) => t.severe);
      if (severeTargets.length > 0) {
        mobileErgonomics -= Math.min(14, severeTargets.length * 5);
        domIssues.push({ severity: 'warn', code: 'touch-target-small', msg: `${severeTargets.length} mobile control(s) < 36px height (e.g. "${severeTargets[0].label}" ${severeTargets[0].h}px)` });
      } else if (m.smallTargets.length > 0) {
        mobileErgonomics -= Math.min(6, m.smallTargets.length * 2);
        domIssues.push({ severity: 'info', code: 'touch-target-sub44', msg: `${m.smallTargets.length} mobile control(s) between 36-43px height` });
      }
    }
    if (d.fontFamilyCount > 3) {
      mobileErgonomics -= (d.fontFamilyCount - 3) * 3;
      domIssues.push({ severity: 'warn', code: 'font-sprawl', msg: `${d.fontFamilyCount} distinct font families (> 3)` });
    }
    if (d.typeScaleRatio < 1.8) {
      mobileErgonomics -= 4;
      domIssues.push({ severity: 'warn', code: 'flat-type-hierarchy', msg: `Weak headline/body scale ratio (${d.typeScaleRatio}x < 1.8x)` });
    }
    mobileErgonomics = +clamp(mobileErgonomics, 0, 20).toFixed(1);

    let restraintScope = 15;
    if (isDeckMode && sa.count > 0 && sa.avgWords > 45) {
      restraintScope -= Math.min(10, Math.round((sa.avgWords - 45) * 0.35));
      domIssues.push({ severity: 'warn', code: 'deck-density-bloat', msg: `Average ${sa.avgWords} words/slide exceeds 45-word presentation-deck discipline` });
    }
    if (scopeBudget.maxSections && d.sectionCount > scopeBudget.maxSections) {
      restraintScope -= Math.min(10, (d.sectionCount - scopeBudget.maxSections) * 4);
      domIssues.push({ severity: 'warn', code: 'scope-sections', msg: `DOM <section> count (${d.sectionCount}) > maxSections (${scopeBudget.maxSections})` });
    }
    const effectiveMaxWords = Number(scopeBudget.maxWords || adaptiveRubric?.recommendedMaxWords || 0);
    if (effectiveMaxWords && d.visibleWords > effectiveMaxWords) {
      const overPct = (d.visibleWords - effectiveMaxWords) / effectiveMaxWords;
      restraintScope -= Math.min(10, Math.round(overPct * 18));
      domIssues.push({ severity: 'warn', code: 'scope-word-bloat', msg: `Visible words (${d.visibleWords}) > maxWords (${effectiveMaxWords})` });
    }
    restraintScope = +clamp(restraintScope, 0, 15).toFixed(1);

    let copyDiscipline = 15;
    if (d.arrowButtons > 0) {
      copyDiscipline -= Math.min(8, d.arrowButtons * 4);
      domIssues.push({ severity: 'warn', code: 'cta-arrow-cliche', msg: `${d.arrowButtons} control(s) use trailing arrow glyph` });
    }
    const cs = d.craftSignals || {};
    const fracIdx = Array.isArray(cs.fractionIndices) ? cs.fractionIndices : [];
    const numSlash = Array.isArray(cs.numberedSlashHeaders) ? cs.numberedSlashHeaders : [];
    const monoStampCount = Number(cs.monoCornerStampCount || 0);
    const monoStampSamples = Array.isArray(cs.monoCornerStampSamples) ? cs.monoCornerStampSamples : [];
    if (d.numberedClichés && !isDeckMode && !isBrandMode) {
      copyDiscipline -= 6;
      domIssues.push({ severity: 'warn', code: 'numbered-01-02-03', msg: `Contains predictable 01 / 02 / 03 numbered sequence` });
    }
    if (fracIdx.length >= 2) {
      copyDiscipline -= Math.min(8, 3 + fracIdx.length);
      domIssues.push({ severity: 'warn', code: 'fraction-index-slop', msg: `${fracIdx.length} repetitive fraction counter(s) (${fracIdx.slice(0, 4).join(', ')}) — Fake-Swiss AI slop tell` });
    }
    if (numSlash.length >= 3) {
      copyDiscipline -= Math.min(7, 2 + numSlash.length);
      domIssues.push({ severity: 'warn', code: 'numbered-slash-index-slop', msg: `${numSlash.length} mechanical numbered/lettered slash headers (${numSlash.slice(0, 4).join(', ')}) — use natural titles instead of 01/02/A/B stamping` });
    }
    const monoStampThreshold = cf.allowRichInstrumentation ? 18 : 5;
    if (monoStampCount >= monoStampThreshold) {
      restraintScope = +clamp(restraintScope - Math.min(10, Math.round((monoStampCount - (monoStampThreshold - 1)) * 0.7 + 2)), 0, 15).toFixed(1);
      domIssues.push({ severity: monoStampCount >= monoStampThreshold + 5 ? 'warn' : 'info', code: 'mono-corner-stamp-slop', msg: `${monoStampCount} decorative uppercase/mono corner stamps (e.g. ${monoStampSamples.slice(0, 5).join(', ')}) — Fake-Swiss telemetry slop (target <= ${monoStampThreshold - 1})` });
    }
    const fullNoiseOverlays = Array.isArray(cs.fullScreenNoiseOverlays) ? cs.fullScreenNoiseOverlays : [];
    const asciiBlocks = Array.isArray(cs.decorativeAsciiBlocks) ? cs.decorativeAsciiBlocks : [];
    if (!allowLoFiSurface && fullNoiseOverlays.length > 0) {
      restraintScope = +clamp(restraintScope - Math.min(8, 4 + fullNoiseOverlays.length * 2), 0, 15).toFixed(1);
      domIssues.push({
        severity: 'warn',
        code: 'blemish-masking-overlay',
        msg: `${fullNoiseOverlays.length} full-viewport noise/scanline/dither overlay(s) (${fullNoiseOverlays.map((o) => `${o.kind} ${o.areaPct}%`).join(', ')}) — unmotivated lo-fi camouflage (localize or mark intrinsic domain media with data-gestalt-domain-medium="true")`,
      });
    }
    if (asciiBlocks.length > 0) {
      if (!allowLoFiSurface) {
        copyDiscipline -= Math.min(6, asciiBlocks.length * 3);
        domIssues.push({
          severity: 'warn',
          code: 'decorative-ascii-slop',
          msg: `${asciiBlocks.length} oversized decorative ASCII/symbol block(s) (${asciiBlocks[0].lines} lines, ${asciiBlocks[0].areaPct}% viewport) — justify via domain medium or replace with genuine craft`,
        });
      }
      if (asciiBlocks.some((b) => !b.ariaHidden)) {
        contrastA11y = +clamp(contrastA11y - 3, 0, 25).toFixed(1);
        domIssues.push({
          severity: 'warn',
          code: 'ascii-a11y-unhidden',
          msg: `Decorative ASCII/symbol block missing aria-hidden="true" (screen-reader noise)`,
        });
      }
    }
    if (Array.isArray(cs.orphanHeadlines) && cs.orphanHeadlines.length > 0) {
      copyDiscipline -= 3;
      domIssues.push({
        severity: 'warn',
        code: 'headline-orphan-word',
        msg: `Orphan word "${cs.orphanHeadlines[0].orphanWord}" stranded on final line of h1`,
      });
    }
    if ((cs.equalWeightGridCount || 0) > 0 && platformFw !== 'instrument-console') {
      restraintScope = +clamp(restraintScope - 3, 0, 15).toFixed(1);
      domIssues.push({
        severity: 'warn',
        code: 'equal-weight-grid',
        msg: `${cs.equalWeightGridCount} uniform equal-size card row(s) detected; break symmetry with a dominant focal hierarchy`,
      });
    }
    const nonGenericFonts = (d.fontFamilies || []).filter((f) => !/^(arial|helvetica|georgia|times new roman|inter|system-ui|sans-serif|serif|monospace|ui-monospace|ui-sans-serif|apple-system|-apple-system)$/i.test(f));
    const allowNativeSystemFont = platformFw === 'ios-liquid-glass' || platformFw === 'android-material-3';
    if ((cs.loadedWebFonts || []).length === 0 && nonGenericFonts.length === 0 && !allowNativeSystemFont) {
      copyDiscipline -= 2;
      domIssues.push({
        severity: 'info',
        code: 'system-font-fallback',
        msg: `Only default system fonts detected (${(d.fontFamilies || []).join(', ')}); load bespoke display/editorial webfonts`,
      });
    }
    copyDiscipline = +clamp(copyDiscipline, 0, 15).toFixed(1);

    if (m.topologySignals && m.topologySignals.cutoutMobileMaxObscurePct > 50) {
      mobileErgonomics = +clamp(mobileErgonomics - 6, 0, 20).toFixed(1);
      domIssues.push({
        severity: 'warn',
        code: 'cutout-mobile-obscure',
        msg: `Cutout foreground covers ${m.topologySignals.cutoutMobileMaxObscurePct}% of mobile h1 (> 50%)`,
      });
    }

    // Enforceable Platform UI/UX Contract Checks (when adaptiveRubric / platformFramework is active)
    let platformUxAudit = undefined;
    let platformUxFloorPass = true;
    if (platformFw) {
      const dUx = d.platformUxSignals || {};
      const mUx = m.platformUxSignals || {};
      const uxWarnings = [];
      const uxFloorViolations = [];
      if (platformFw === 'ios-liquid-glass') {
        if (!mUx.hasBackdropGlass && !dUx.hasBackdropGlass) {
          mobileErgonomics = +clamp(mobileErgonomics - 6, 0, 20).toFixed(1);
          uxWarnings.push('ios-missing-liquid-glass');
          domIssues.push({ severity: 'warn', code: 'ios-missing-liquid-glass', msg: 'iOS Liquid Glass contract active but no visible element uses backdrop-filter glass translucency' });
        }
        if (mUx.hasBottomNav && !mUx.hasFloatingBottomNav) {
          mobileErgonomics = +clamp(mobileErgonomics - 4, 0, 20).toFixed(1);
          uxWarnings.push('ios-flat-wireframe-footer');
          domIssues.push({ severity: 'warn', code: 'ios-flat-wireframe-footer', msg: 'iOS Liquid Glass contract expects floating rounded/glass pill bottom chrome instead of a flush flat footer bar' });
        }
        if (!mUx.safeAreaCssDeclared && !dUx.safeAreaCssDeclared) {
          mobileErgonomics = +clamp(mobileErgonomics - 2, 0, 20).toFixed(1);
          uxWarnings.push('ios-missing-safe-area');
          domIssues.push({ severity: 'info', code: 'ios-missing-safe-area', msg: 'iOS Liquid Glass page does not declare viewport-fit=cover or env(safe-area-inset-*) safe-area padding' });
        }
        if (uxWarnings.includes('ios-missing-liquid-glass') && (uxWarnings.includes('ios-flat-wireframe-footer') || uxWarnings.includes('ios-missing-safe-area'))) {
          uxFloorViolations.push('ios-liquid-glass-contract-breach');
        }
      }
      if (platformFw === 'android-material-3' && (mUx.sub48TargetCount || 0) > 0) {
        mobileErgonomics = +clamp(mobileErgonomics - Math.min(10, mUx.sub48TargetCount * 3), 0, 20).toFixed(1);
        uxWarnings.push('m3-touch-target-sub48');
        domIssues.push({ severity: 'warn', code: 'm3-touch-target-sub48', msg: `${mUx.sub48TargetCount} mobile control(s) below Material 3 48px touch target minimum` });
        if (mUx.sub48TargetCount >= 2) uxFloorViolations.push('m3-touch-target-floor');
      }
      const forbidHero = Boolean(cf.forbidMarketingHeroOnApp ?? ANCHOR.platformFrameworks?.[platformFw]?.forbidMarketingHero);
      if (forbidHero && (dUx.marketingHeroDetected || mUx.marketingHeroDetected)) {
        restraintScope = +clamp(restraintScope - 10, 0, 15).toFixed(1);
        uxWarnings.push('app-marketing-hero-bloat');
        uxFloorViolations.push('app-marketing-hero-bloat');
        domIssues.push({ severity: 'floor', code: 'app-marketing-hero-bloat', msg: `Oversized marketing hero banner detected at top of direct-entry ${platformFw} app/workspace` });
      }
      platformUxFloorPass = uxFloorViolations.length === 0;
      platformUxAudit = {
        platformFramework: platformFw,
        passed: uxWarnings.length === 0,
        floorPass: platformUxFloorPass,
        warnings: uxWarnings,
        floorViolations: uxFloorViolations,
        signals: {
          hasBackdropGlass: Boolean(mUx.hasBackdropGlass || dUx.hasBackdropGlass),
          hasBottomNav: Boolean(mUx.hasBottomNav),
          hasFloatingBottomNav: Boolean(mUx.hasFloatingBottomNav),
          safeAreaCssDeclared: Boolean(mUx.safeAreaCssDeclared || dUx.safeAreaCssDeclared),
          sub48TargetCount: Number(mUx.sub48TargetCount || 0),
          marketingHeroDetected: Boolean(dUx.marketingHeroDetected || mUx.marketingHeroDetected),
        },
      };
    }

    // Frontend Web Focus-Ring / :focus-visible QA penalties (pointer click vs keyboard Tab)
    const focusRingAudit = focusAuditById.get(a.id) || createEmptyFocusRingAudit();
    if (focusRingAudit.pointerFocusRingLeaks.length > 0) {
      const leaks = focusRingAudit.pointerFocusRingLeaks;
      const sample = leaks[0];
      contrastA11y = +clamp(contrastA11y - Math.min(8, 3 + leaks.length * 2), 0, 25).toFixed(1);
      domIssues.push({
        severity: 'warn',
        code: 'pointer-focus-ring-leak',
        msg: `${leaks.length} non-text interactive control(s) show a visible focus outline/ring after pointer click (e.g. ${sample.selector}: ${sample.outlineStyle} ${sample.outlineWidthPx}px)`,
      });
    }
    if (focusRingAudit.focusRingCollisions.length > 0) {
      const fCols = focusRingAudit.focusRingCollisions;
      const sample = fCols[0];
      layoutIntegrity = +clamp(layoutIntegrity - Math.min(10, 4 + fCols.length * 3), 0, 25).toFixed(1);
      const detail =
        sample.reason === 'overflow-hidden-clip'
          ? `clips outside overflow:hidden <${sample.ancestorTag}> by ${sample.clipAmountPx}px`
          : `cuts through "${sample.collidedText}"`;
      domIssues.push({
        severity: 'warn',
        code: 'focus-ring-collision',
        msg: `${fCols.length} focus ring collision/clipping defect(s) (e.g. ${sample.selector} [${sample.modality}] ${detail})`,
      });
    }
    if (focusRingAudit.missingKeyboardFocusCues.length > 0) {
      const missing = focusRingAudit.missingKeyboardFocusCues;
      const sample = missing[0];
      contrastA11y = +clamp(contrastA11y - Math.min(8, 2 + missing.length * 2), 0, 25).toFixed(1);
      domIssues.push({
        severity: 'warn',
        code: 'missing-keyboard-focus-cue',
        msg: `${missing.length} keyboard-tabbed control(s) show zero visual focus cue between blurred and :focus-visible states (e.g. ${sample.selector})`,
      });
    }

    // Frontend Web Reload / Loading & Skeleton QA penalties (throttled-API CDP reload pass)
    const loadingAudit = loadingAuditById.get(a.id) || createEmptyLoadingAudit('no-api-requests');
    if (loadingAudit.tested && Array.isArray(loadingAudit.issues) && loadingAudit.issues.length > 0) {
      for (const issue of loadingAudit.issues) {
        if (issue.code === 'loading-blank-flash') {
          layoutIntegrity = +clamp(layoutIntegrity - 8, 0, 25).toFixed(1);
        } else if (issue.code === 'loading-skeleton-mismatch') {
          layoutIntegrity = +clamp(layoutIntegrity - 6, 0, 25).toFixed(1);
        } else if (issue.code === 'loading-layout-shift') {
          layoutIntegrity = +clamp(layoutIntegrity - Math.min(10, Math.round(4 + Number(loadingAudit.clsScore || 0) * 20)), 0, 25).toFixed(1);
        } else if (issue.code === 'loading-premature-error-flash') {
          copyDiscipline = +clamp(copyDiscipline - 4, 0, 15).toFixed(1);
          contrastA11y = +clamp(contrastA11y - 3, 0, 25).toFixed(1);
        }
        domIssues.push({
          severity: issue.severity || 'warn',
          code: issue.code,
          msg: issue.msg,
        });
      }
    }

    const rDomCraft = +(layoutIntegrity + contrastA11y + mobileErgonomics + restraintScope + copyDiscipline).toFixed(1);
    const domFloorPass = !hardFail && rDomCraft >= 55 && platformUxFloorPass;

    return {
      id: a.id,
      rel: a.rel,
      domFloorPass,
      rDomCraft,
      declaredTopology: d.declaredTopology || null,
      detectedTopology: d.detectedTopology || 'editorial-split',
      topologySignals: d.topologySignals || {},
      craftSignals: d.craftSignals || {},
      focusRingAudit,
      loadingAudit,
      ...(platformUxAudit ? { platformUxAudit } : {}),
      sub: { layoutIntegrity, contrastA11y, mobileErgonomics, restraintScope, copyDiscipline },
      slideAudit: isDeckMode ? sa : undefined,
      metrics: {
        desktopOverflowX: d.overflowX,
        mobileOverflowX: isDeckMode ? 0 : m.overflowX,
        desktopScrollHeight: d.scrollHeight,
        mobileScrollHeight: m.scrollHeight,
        sectionCount: d.sectionCount,
        visibleWords: d.visibleWords,
        fontFamilies: d.fontFamilies,
        typeScaleRatio: d.typeScaleRatio,
        lowContrastCount: allLowC.length,
        collisionCount: totalCollisions,
        smallTargetCount: m.smallTargets.length,
        focusRingLeakCount: focusRingAudit.pointerFocusRingLeaks.length,
        focusRingCollisionCount: focusRingAudit.focusRingCollisions.length,
        missingFocusCueCount: focusRingAudit.missingKeyboardFocusCues.length,
        loadingClsScore: loadingAudit.clsScore,
        loadingIssueCount: Array.isArray(loadingAudit.issues) ? loadingAudit.issues.length : 0,
      },
      domIssues,
    };
  });

  const avgRDom = +(items.reduce((s, x) => s + x.rDomCraft, 0) / items.length).toFixed(1);
  const topologiesDetected = {};
  for (const it of items) topologiesDetected[it.detectedTopology] = (topologiesDetected[it.detectedTopology] || 0) + 1;
  const uniqueTopologyCount = Object.keys(topologiesDetected).length;
  const epochTopologyDiversity = items.length ? +(uniqueTopologyCount / items.length).toFixed(3) : 0;

  const report = {
    schemaVersion: 'gestalt-dom-audit-v4.2',
    count: items.length,
    allFloorPass: items.every((x) => x.domFloorPass),
    avgRDomCraft: avgRDom,
    topologiesDetected,
    uniqueTopologyCount,
    epochTopologyDiversity,
    desktopViewport: desktopSize,
    mobileViewport: mobileSize,
    items,
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
  for (const it of items) {
    console.log(
      `[DOM AUDIT] ${it.id} | R_dom=${it.rDomCraft}/100 (floor=${it.domFloorPass}) | topo=${it.detectedTopology} | words=${it.metrics.visibleWords} secs=${it.metrics.sectionCount} | ovfD=${it.metrics.desktopOverflowX}px ovfM=${it.metrics.mobileOverflowX}px | issues=${it.domIssues.length}`
    );
  }
}

// ---------------------------------------------------------------------------
// 2c. --audit-motion: Temporal Keyframe Capture + Motion Choreography & A11y Rubric
// ---------------------------------------------------------------------------
async function cmdAuditMotion() {
  const rawDir = getFlag('--audit-motion');
  const variantsDir = rawDir && fs.existsSync(path.resolve(rawDir)) ? path.resolve(rawDir) : null;
  const outPath = path.resolve(getFlag('--out'));
  const stripsDir = path.resolve(getFlag('--strips-dir', path.join(path.dirname(outPath), 'motion-strips')));
  const extraUrls = getMultiValues('--urls');
  const size = parseSizeFlag(getFlag('--size', '1280x800'), 1280, 800);
  const durationMs = clamp(Number(getFlag('--duration-ms', '1200')), 300, 8000);
  const browser = findBrowser();

  const targets = prepareVariantTargets(variantsDir, extraUrls);
  if (!targets.length) throw new Error('No HTML/React/URL variants found for --audit-motion');
  fs.mkdirSync(stripsDir, { recursive: true });

  const tmpFramesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gestalt-motion-'));
  const items = [];

  try {
    for (const t of targets) {
      const navUrl = t.url ? t.url : pathToFileURL(path.resolve(t.htmlPath)).href;
      const stepMs = Math.round(durationMs / 3);

      const sessionData = await withCdpPage(browser, async (send) => {
        await send('Emulation.setDeviceMetricsOverride', {
          width: size.width,
          height: size.height,
          deviceScaleFactor: 1,
          mobile: false,
        });
        await send('Page.navigate', { url: navUrl });
        await new Promise((r) => setTimeout(r, 350));
        await send('Runtime.evaluate', {
          expression: `(async () => {
            if (document.readyState !== 'complete') {
              await new Promise((res) => { window.addEventListener('load', res, { once: true }); setTimeout(res, 1800); });
            }
            await Promise.all(Array.from(document.images || []).map((im) => im.complete ? null : new Promise((res) => { im.onload = im.onerror = res; setTimeout(res, 1500); })));
            await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
          })()`,
          awaitPromise: true,
        }).catch(() => {});

        const probeExpr = `(() => {
          const anims = (document.getAnimations ? document.getAnimations({ subtree: true }) : []);
          const propNames = [];
          let infiniteCount = 0;
          for (const a of anims) {
            try {
              const timing = a.effect && a.effect.getTiming ? a.effect.getTiming() : {};
              if (timing.iterations === Infinity) infiniteCount++;
              const kfs = a.effect && a.effect.getKeyframes ? a.effect.getKeyframes() : [];
              for (const k of kfs) {
                for (const key of Object.keys(k)) {
                  if (!['offset', 'computedOffset', 'easing', 'composite'].includes(key)) propNames.push(key);
                }
              }
            } catch {}
          }
          let hasReducedMotionRule = false;
          for (const ss of Array.from(document.styleSheets || [])) {
            try {
              for (const r of Array.from(ss.cssRules || [])) {
                if (r.conditionText && /prefers-reduced-motion/i.test(r.conditionText)) hasReducedMotionRule = true;
              }
            } catch {}
          }
          const trigger = document.querySelector('[data-motion-trigger], [role="tab"]:nth-of-type(2), [aria-pressed], button:not([disabled]), summary');
          let trigInfo = null;
          if (trigger) {
            const rect = trigger.getBoundingClientRect();
            if (rect.width > 4 && rect.height > 4 && rect.top >= 0 && rect.top < window.innerHeight) {
              trigInfo = {
                tag: trigger.tagName.toLowerCase(),
                label: (trigger.textContent || trigger.getAttribute('aria-label') || 'trigger').trim().slice(0, 32),
                cx: Math.round(rect.left + rect.width / 2),
                cy: Math.round(rect.top + rect.height / 2)
              };
            }
          }
          return {
            animCount: anims.length,
            infiniteCount,
            propNames: [...new Set(propNames)],
            hasCanvas: Boolean(document.querySelector('canvas')),
            hasSvgAnim: Boolean(document.querySelector('animate, animateTransform, animateMotion')),
            hasReducedMotionRule,
            trigInfo
          };
        })()`;

        const probeRes = await send('Runtime.evaluate', { expression: probeExpr, returnByValue: true });
        const meta = (probeRes.result && probeRes.result.value) || {
          animCount: 0, infiniteCount: 0, propNames: [], hasCanvas: false, hasSvgAnim: false, hasReducedMotionRule: false, trigInfo: null,
        };

        const framesB64 = [];
        const labels = [];

        const snap = async (lbl) => {
          const s = await send('Page.captureScreenshot', {
            format: 'png',
            clip: { x: 0, y: 0, width: size.width, height: size.height, scale: 1 },
          });
          framesB64.push(s.data);
          labels.push(lbl);
        };

        await snap('T+0ms');
        await new Promise((r) => setTimeout(r, stepMs));
        await snap(`T+${stepMs}ms`);
        await new Promise((r) => setTimeout(r, stepMs));
        await snap(`T+${stepMs * 2}ms`);

        if (meta.trigInfo) {
          await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: meta.trigInfo.cx, y: meta.trigInfo.cy, button: 'left', clickCount: 1 });
          await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: meta.trigInfo.cx, y: meta.trigInfo.cy, button: 'left', clickCount: 1 });
          await new Promise((r) => setTimeout(r, Math.max(300, stepMs)));
          await snap(`CLICK "${meta.trigInfo.label}"`);
        } else {
          await new Promise((r) => setTimeout(r, stepMs));
          await snap(`T+${durationMs}ms`);
        }

        // Test prefers-reduced-motion: reduce
        await send('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
        });
        await new Promise((r) => setTimeout(r, 120));
        const rmRes = await send('Runtime.evaluate', {
          expression: `(() => {
            const anims = (document.getAnimations ? document.getAnimations({ subtree: true }) : []);
            const activeInf = anims.filter(a => {
              try {
                const t = a.effect.getTiming();
                return t.iterations === Infinity && Number(t.duration) > 80 && a.playState === 'running';
              } catch { return false; }
            });
            return { runningInfiniteUnderReduce: activeInf.length };
          })()`,
          returnByValue: true,
        });
        const rmMeta = (rmRes.result && rmRes.result.value) || { runningInfiniteUnderReduce: 0 };

        return { meta, rmMeta, framesB64, labels };
      }, 35000);

      // Write frame PNGs & analyze frame deltas + build horizontal filmstrip
      const frameMap = {};
      const frameRoutes = [];
      sessionData.framesB64.forEach((b64, idx) => {
        const fp = path.join(tmpFramesDir, `${t.id}_f${idx}.png`);
        fs.writeFileSync(fp, Buffer.from(b64, 'base64'));
        const route = `/f/${idx}.png`;
        frameMap[route] = fp;
        frameRoutes.push({ route, label: sessionData.labels[idx] });
      });

      const diffHtml = `<!doctype html><html><body><script>
        const FRAMES = ${JSON.stringify(frameRoutes)};
        const TITLE = ${JSON.stringify(`${t.id} [${t.format.toUpperCase()}]`)};
        function load(src){return new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=src;});}
        (async()=>{
          try{
            const imgs=[]; for(const f of FRAMES) imgs.push(await load(f.route));
            const W=320, H=Math.round(320*(imgs[0].naturalHeight/imgs[0].naturalWidth));
            const c=document.createElement('canvas'); c.width=W; c.height=H;
            const ctx=c.getContext('2d',{willReadFrequently:true});
            const bufs=imgs.map(im=>{ctx.clearRect(0,0,W,H);ctx.drawImage(im,0,0,W,H);return new Uint8ClampedArray(ctx.getImageData(0,0,W,H).data);});
            const deltas=[];
            for(let i=0;i+1<bufs.length;i++){
              let changed=0; const A=bufs[i], B=bufs[i+1], N=W*H;
              for(let p=0;p<N;p++){
                const d=(Math.abs(A[p*4]-B[p*4])+Math.abs(A[p*4+1]-B[p*4+1])+Math.abs(A[p*4+2]-B[p*4+2]))/3;
                if(d>10) changed++;
              }
              deltas.push(+(changed/N*100).toFixed(2));
            }
            const pad=18, gap=14, hdr=52;
            const sw=pad*2 + W*imgs.length + gap*(imgs.length-1);
            const sh=hdr + H + 38 + pad;
            const sc=document.createElement('canvas'); sc.width=sw; sc.height=sh;
            const sctx=sc.getContext('2d');
            sctx.fillStyle='#0b0c10'; sctx.fillRect(0,0,sw,sh);
            sctx.fillStyle='#f4f4f5'; sctx.font='700 15px ui-monospace,monospace';
            sctx.fillText('GESTALT MOTION FILMSTRIP · ' + TITLE, pad, 30);
            imgs.forEach((im, idx)=>{
              const x=pad + idx*(W+gap), y=hdr;
              sctx.strokeStyle='#27272a'; sctx.lineWidth=2; sctx.strokeRect(x-1,y-1,W+2,H+2);
              sctx.drawImage(im, x, y, W, H);
              sctx.fillStyle='#a1a1aa'; sctx.font='600 12px ui-monospace,monospace';
              const dTxt = idx>0 ? (' · Δ=' + deltas[idx-1] + '%') : '';
              sctx.fillText(FRAMES[idx].label + dTxt, x, y+H+20);
            });
            await fetch('/done',{method:'POST',body:JSON.stringify({deltas, stripDataUrl: sc.toDataURL('image/png')})});
          }catch(e){await fetch('/fail',{method:'POST',body:String(e)});}
        })();
      </script></body></html>`;

      const diffRes = await runChromeCanvasJob(browser, diffHtml, frameMap, 30000);
      const stripPngPath = path.join(stripsDir, `${t.id}__motion_strip.png`);
      fs.writeFileSync(stripPngPath, Buffer.from(diffRes.stripDataUrl.replace(/^data:image\/\w+;base64,/, ''), 'base64'));

      const deltas = diffRes.deltas || [0, 0, 0];
      const passivePeak = Math.max(deltas[0] || 0, deltas[1] || 0);
      const interactionDelta = deltas[2] || 0;
      const peakChangedPct = Math.max(...deltas, 0);

      const compositorSafe = new Set(['transform', 'opacity', 'filter', 'clipPath', 'backdropFilter', 'translate', 'scale', 'rotate']);
      const layoutThrash = new Set(['top', 'left', 'right', 'bottom', 'width', 'height', 'margin', 'marginTop', 'padding', 'fontSize']);
      const props = sessionData.meta.propNames || [];
      const thrashProps = props.filter((p) => layoutThrash.has(p));
      const safeCount = props.filter((p) => compositorSafe.has(p)).length;
      const compositorRatio = props.length === 0 ? 1.0 : +(safeCount / props.length).toFixed(2);

      const reducedMotionRespected =
        sessionData.meta.hasReducedMotionRule ||
        (sessionData.meta.infiniteCount === 0 && sessionData.rmMeta.runningInfiniteUnderReduce === 0);

      const motionIssues = [];
      // 1. Choreography Energy (0..35)
      let energyScore = 10;
      if (peakChangedPct > 70 && passivePeak > 65) {
        energyScore = 8;
        motionIssues.push({ severity: 'floor', code: 'CHAOTIC_STROBE_MOTION', detail: `Peak frame delta ${peakChangedPct}% exceeds calm choreography ceiling` });
      } else if (peakChangedPct >= 0.35 && peakChangedPct <= 45) {
        energyScore = 35;
      } else if (peakChangedPct > 45 && peakChangedPct <= 70) {
        energyScore = 22;
        motionIssues.push({ severity: 'warn', code: 'HEAVY_VIEWPORT_MOTION', detail: `Large viewport area (${peakChangedPct}%) moving simultaneously` });
      } else if (sessionData.meta.animCount > 0 || sessionData.meta.hasCanvas || sessionData.meta.hasSvgAnim) {
        energyScore = 24;
      } else {
        energyScore = 12;
        motionIssues.push({ severity: 'warn', code: 'STATIC_ZERO_MOTION', detail: '0% pixel delta across keyframes and click interaction' });
      }

      // 2. Compositor Discipline (0..25)
      let compScore = +(25 * compositorRatio).toFixed(1);
      if (thrashProps.length) {
        compScore = Math.max(0, compScore - thrashProps.length * 5);
        motionIssues.push({ severity: 'warn', code: 'LAYOUT_THRASH_ANIMATION', detail: `Animating non-composited properties: ${thrashProps.join(', ')}` });
      }

      // 3. Interactive State Response (0..20)
      let interScore = 10;
      if (sessionData.meta.trigInfo && interactionDelta >= 0.2) interScore = 20;
      else if (sessionData.meta.trigInfo) interScore = 13;

      // 4. Reduced-Motion Accessibility (0..20)
      let a11yScore = reducedMotionRespected ? 20 : 6;
      if (!reducedMotionRespected) {
        motionIssues.push({ severity: 'warn', code: 'MISSING_REDUCED_MOTION', detail: 'Continuous animations ignore @media (prefers-reduced-motion: reduce)' });
      }

      const motionFloorPass = !(peakChangedPct > 75 && passivePeak > 70);
      const rMotionCraft = +clamp(energyScore + compScore + interScore + a11yScore, 0, 100).toFixed(1);

      items.push({
        id: t.id,
        format: t.format,
        motionFloorPass,
        rMotionCraft,
        sub: { energyScore, compositorDiscipline: compScore, interactiveResponse: interScore, reducedMotionA11y: a11yScore },
        metrics: {
          frameDeltaPcts: deltas,
          peakChangedPct,
          interactionDeltaPct: interactionDelta,
          activeAnimations: sessionData.meta.animCount,
          animatedProperties: props,
          compositorRatio,
          reducedMotionRespected,
          interactedControl: sessionData.meta.trigInfo ? sessionData.meta.trigInfo.label : null,
        },
        stripPngPath,
        motionIssues,
      });
      console.log(
        `[MOTION]    ${t.id} [${t.format}] | R_motion=${rMotionCraft}/100 | Δ=[${deltas.join('%, ')}%] | anims=${sessionData.meta.animCount} | strip=${path.basename(stripPngPath)}`
      );
    }
  } finally {
    try { fs.rmSync(tmpFramesDir, { recursive: true, force: true }); } catch {}
  }

  const avgRMotion = +(items.reduce((s, x) => s + x.rMotionCraft, 0) / items.length).toFixed(1);
  const report = {
    schemaVersion: 'gestalt-motion-audit-v4.1',
    count: items.length,
    allFloorPass: items.every((x) => x.motionFloorPass),
    avgRMotionCraft: avgRMotion,
    durationMs,
    items,
  };
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
  console.log(`[OK] Motion audit complete (${items.length} target(s), Avg R_motion=${avgRMotion}/100) -> ${outPath}`);
}

// ---------------------------------------------------------------------------
// 2.5. --slop-gate: Vision-Based Neon Slop-Block Marking & Hard Gate
// ---------------------------------------------------------------------------
const SLOP_BLOCK_CATEGORIES = {
  NEON: {
    code: 'NEON',
    color: '#FF0080',
    textColor: '#FFFFFF',
    label: 'Oversaturated RGB / rainbow clash',
    description: 'Oversaturated RGB primary overload, rainbow multi-hue chip bars (>=3 competing saturated blocks), neon-on-dark splits, chroma-score-hacking blocks.',
  },
  'AI-SLOP': {
    code: 'AI-SLOP',
    color: '#FF2424',
    textColor: '#FFFFFF',
    label: 'Low-info AI clipart / dead slab',
    description: 'Low-info abstract AI clipart, vague stock metaphors, or giant dead slabs occupying large canvas regions.',
  },
  TEMPLATE: {
    code: 'TEMPLATE',
    color: '#FFB400',
    textColor: '#101012',
    label: 'PPT color-bar / score-hack patch',
    description: 'Repeated top-bar / light-body / bottom-bar PPT/cardnews color-bar sandwich across sibling slides, or forced single-metric score-hack patches.',
  },
  CLASH: {
    code: 'CLASH',
    color: '#BE00FF',
    textColor: '#FFFFFF',
    label: 'Sticker cut / cramped micro-crop',
    description: 'Sticker/screenshot slicing across artwork, text-graphic collisions, cramped unreadable micro-crops, abrupt texture mismatch.',
  },
  'DEAD-SPACE': {
    code: 'DEAD-SPACE',
    color: '#00D7FF',
    textColor: '#101012',
    label: 'Disconnected empty void',
    description: 'Large disconnected horizontal/vertical blank voids breaking hierarchy/flow.',
  },
};

const SLOP_CATEGORY_ORDER = ['NEON', 'AI-SLOP', 'TEMPLATE', 'CLASH', 'DEAD-SPACE'];
const SLOP_SEVERITY_ORDER = { critical: 3, major: 2, minor: 1 };

function normalizeSlopCategory(raw, context = 'mark') {
  const key = String(raw || '').trim().toUpperCase().replace(/[_\s]+/g, '-');
  if (SLOP_BLOCK_CATEGORIES[key]) return key;
  if (key === 'AISLOP') return 'AI-SLOP';
  if (key === 'DEADSPACE' || key === 'VOID') return 'DEAD-SPACE';
  throw new Error(`${context}: invalid slop category "${raw}" (expected one of ${SLOP_CATEGORY_ORDER.join(', ')})`);
}

function normalizeSlopSeverity(raw, context = 'mark') {
  if (raw === undefined || raw === null || raw === '') return 'major';
  const s = String(raw).trim().toLowerCase();
  if (s === 'critical' || s === 'major' || s === 'minor') return s;
  throw new Error(`${context}: invalid slop severity "${raw}" (expected critical | major | minor)`);
}

function normalizeSlopBox(rawBox, imgW, imgH, context = 'mark') {
  if (!Array.isArray(rawBox) || rawBox.length !== 4) {
    throw new Error(`${context}: box must be a 4-number array [x0, y0, x1, y1]`);
  }
  const nums = rawBox.map((v) => Number(v));
  if (nums.some((n) => !Number.isFinite(n))) {
    throw new Error(`${context}: box contains non-finite coordinate(s): ${JSON.stringify(rawBox)}`);
  }
  let [x0, y0, x1, y1] = nums;
  const isNormalized = Math.max(Math.abs(x0), Math.abs(y0), Math.abs(x1), Math.abs(y1)) <= 1.0001;
  if (!isNormalized) {
    const w = Math.max(1, imgW || 1);
    const h = Math.max(1, imgH || 1);
    x0 /= w; y0 /= h; x1 /= w; y1 /= h;
  }
  x0 = clamp(x0, 0, 1);
  y0 = clamp(y0, 0, 1);
  x1 = clamp(x1, 0, 1);
  y1 = clamp(y1, 0, 1);
  if (x1 <= x0 || y1 <= y0) {
    throw new Error(`${context}: box must satisfy x1 > x0 and y1 > y0 (got ${JSON.stringify(rawBox)})`);
  }
  const w = Math.max(1, imgW || 1);
  const h = Math.max(1, imgH || 1);
  return {
    box: [+x0.toFixed(4), +y0.toFixed(4), +x1.toFixed(4), +y1.toFixed(4)],
    pixelBox: [
      Math.round(x0 * w),
      Math.round(y0 * h),
      Math.round(x1 * w),
      Math.round(y1 * h),
    ],
  };
}

function slopBoxIoU(a, b) {
  const ix0 = Math.max(a[0], b[0]);
  const iy0 = Math.max(a[1], b[1]);
  const ix1 = Math.min(a[2], b[2]);
  const iy1 = Math.min(a[3], b[3]);
  const iw = Math.max(0, ix1 - ix0);
  const ih = Math.max(0, iy1 - iy0);
  const inter = iw * ih;
  if (inter <= 0) return { iou: 0, containment: 0 };
  const areaA = Math.max(1e-9, (a[2] - a[0]) * (a[3] - a[1]));
  const areaB = Math.max(1e-9, (b[2] - b[0]) * (b[3] - b[1]));
  return {
    iou: inter / Math.max(1e-9, areaA + areaB - inter),
    containment: inter / Math.min(areaA, areaB),
  };
}

function hueDistanceDeg(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

// Reusable browser-side Layer 1 pixel/region slop-block detector (runs inside headless Chrome <canvas>)
const SLOP_DETECTOR_BROWSER_JS = `
  function detectSlopBlocksOnCanvas(im) {
    const natW = im.naturalWidth || 1;
    const natH = im.naturalHeight || 1;
    const W = 200;
    const H = Math.max(100, Math.min(320, Math.round((natH / natW) * W)));
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(im, 0, 0, W, H);
    const data = ctx.getImageData(0, 0, W, H).data;
    const N = W * H;

    const rArr = new Float32Array(N);
    const gArr = new Float32Array(N);
    const bArr = new Float32Array(N);
    const lum = new Float32Array(N);
    const sat = new Float32Array(N);
    const val = new Float32Array(N);
    const hue = new Float32Array(N);
    const isFlat = new Uint8Array(N);

    for (let i = 0; i < N; i++) {
      const r = data[i * 4] / 255;
      const g = data[i * 4 + 1] / 255;
      const b = data[i * 4 + 2] / 255;
      rArr[i] = r; gArr[i] = g; bArr[i] = b;
      lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
      const s = mx === 0 ? 0 : d / mx;
      sat[i] = s;
      val[i] = mx;
      if (s >= 0.20 && mx >= 0.16 && mn < 0.94) {
        let h = 0;
        if (d > 0) {
          if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
          else if (mx === g) h = ((b - r) / d + 2) * 60;
          else h = ((r - g) / d + 4) * 60;
        }
        hue[i] = ((h % 360) + 360) % 360;
      } else {
        hue[i] = -1;
      }
    }

    for (let y = 0; y < H; y++) {
      const row = y * W;
      const yPrev = y > 0 ? y - 1 : 0;
      const yNext = y < H - 1 ? y + 1 : H - 1;
      for (let x = 0; x < W; x++) {
        const i = row + x;
        const xPrev = x > 0 ? x - 1 : 0;
        const xNext = x < W - 1 ? x + 1 : W - 1;
        const iR = row + xNext, iL = row + xPrev, iD = yNext * W + x, iU = yPrev * W + x;
        const d1 = Math.abs(rArr[i] - rArr[iR]) + Math.abs(gArr[i] - gArr[iR]) + Math.abs(bArr[i] - bArr[iR]);
        const d2 = Math.abs(rArr[i] - rArr[iL]) + Math.abs(gArr[i] - gArr[iL]) + Math.abs(bArr[i] - bArr[iL]);
        const d3 = Math.abs(rArr[i] - rArr[iD]) + Math.abs(gArr[i] - gArr[iD]) + Math.abs(bArr[i] - bArr[iD]);
        const d4 = Math.abs(rArr[i] - rArr[iU]) + Math.abs(gArr[i] - gArr[iU]) + Math.abs(bArr[i] - bArr[iU]);
        if (d1 + d2 + d3 + d4 < 0.22) isFlat[i] = 1;
      }
    }

    function hDist(a, b) {
      const d = Math.abs(a - b) % 360;
      return d > 180 ? 360 - d : d;
    }

    function clusterHues(entries, minSep) {
      const sorted = entries.slice().sort((a, b) => b.weight - a.weight);
      const clusters = [];
      for (const e of sorted) {
        const found = clusters.find((cl) => hDist(cl.hue, e.hue) < minSep);
        if (found) {
          found.weight += e.weight;
          if (e.x0 < found.x0) found.x0 = e.x0;
          if (e.y0 < found.y0) found.y0 = e.y0;
          if (e.x1 > found.x1) found.x1 = e.x1;
          if (e.y1 > found.y1) found.y1 = e.y1;
        } else {
          clusters.push({ hue: e.hue, weight: e.weight, x0: e.x0, y0: e.y0, x1: e.x1, y1: e.y1 });
        }
      }
      return clusters;
    }

    // Coarse cell grid (25 cols x ~50 rows) for flat-primary block & neon-on-dark detection
    const GX = 25;
    const GY = Math.max(25, Math.min(64, Math.round(H / 4)));
    const cells = [];
    for (let gy = 0; gy < GY; gy++) {
      const yStart = Math.floor((gy * H) / GY);
      const yEnd = Math.max(yStart + 1, Math.floor(((gy + 1) * H) / GY));
      const rowCells = [];
      for (let gx = 0; gx < GX; gx++) {
        const xStart = Math.floor((gx * W) / GX);
        const xEnd = Math.max(xStart + 1, Math.floor(((gx + 1) * W) / GX));
        let cellN = 0, flatPrim = 0, darkN = 0, neonFg = 0;
        const primBins = new Uint16Array(18);
        const fgBins = new Uint16Array(18);
        for (let y = yStart; y < yEnd; y++) {
          const rOff = y * W;
          for (let x = xStart; x < xEnd; x++) {
            const i = rOff + x;
            cellN++;
            if (lum[i] < 0.14) darkN++;
            if (sat[i] >= 0.62 && val[i] >= 0.48 && hue[i] >= 0) {
              const hb = Math.floor(hue[i] / 20) % 18;
              if (isFlat[i]) {
                flatPrim++;
                primBins[hb]++;
              }
              if (sat[i] >= 0.64 && val[i] >= 0.56) {
                neonFg++;
                fgBins[hb]++;
              }
            }
          }
        }
        let bestBin = -1, bestCnt = 0;
        for (let b = 0; b < 18; b++) if (primBins[b] > bestCnt) { bestCnt = primBins[b]; bestBin = b; }
        let bestFgBin = -1, bestFgCnt = 0;
        for (let b = 0; b < 18; b++) if (fgBins[b] > bestFgCnt) { bestFgCnt = fgBins[b]; bestFgBin = b; }
        const flatRatio = flatPrim / Math.max(1, cellN);
        const domShare = bestCnt / Math.max(1, flatPrim);
        const darkRatio = darkN / Math.max(1, cellN);
        const neonFgRatio = neonFg / Math.max(1, cellN);
        let type = 'other';
        let domHue = -1;
        if (flatRatio >= 0.34 && domShare >= 0.55 && bestBin >= 0 && darkRatio < 0.40) {
          type = 'flat-primary';
          domHue = bestBin * 20 + 10;
        } else if (darkRatio >= 0.38 && neonFgRatio >= 0.03 && bestFgBin >= 0) {
          type = 'neon-on-dark';
          domHue = bestFgBin * 20 + 10;
        } else if (darkRatio >= 0.62 && flatRatio < 0.15) {
          type = 'dark-solid';
        }
        rowCells.push({
          gx, gy, type, domHue, flatRatio, darkRatio, neonFgRatio,
          x0: xStart / W, y0: yStart / H, x1: xEnd / W, y1: yEnd / H,
        });
      }
      cells.push(rowCells);
    }

    const autoBlocks = [];
    let hasRainbowStrip = false;
    let hasNeonOnDarkSplit = false;

    // 1A. Horizontal Rainbow Multi-Hue Strip & Dual-Primary Clash Bands
    const rowMulti = [];
    for (let gy = 0; gy < GY; gy++) {
      const primCells = cells[gy].filter((ce) => ce.type === 'flat-primary');
      if (primCells.length < 4) { rowMulti.push(null); continue; }
      const clusters = clusterHues(
        primCells.map((ce) => ({ hue: ce.domHue, weight: 1, x0: ce.x0, y0: ce.y0, x1: ce.x1, y1: ce.y1 })),
        35
      ).filter((cl) => cl.weight >= 2);
      if (clusters.length >= 3) {
        rowMulti.push({ kind: 'rainbow', clusters, minX: Math.min(...primCells.map((c) => c.x0)), maxX: Math.max(...primCells.map((c) => c.x1)) });
      } else if (clusters.length === 2) {
        const sep = hDist(clusters[0].hue, clusters[1].hue);
        const widthFrac = (clusters[0].weight + clusters[1].weight) / GX;
        const minBlockFrac = Math.min(clusters[0].weight, clusters[1].weight) / GX;
        if (sep >= 55 && widthFrac >= 0.52 && minBlockFrac >= 0.16) {
          rowMulti.push({ kind: 'dual', clusters, minX: Math.min(...primCells.map((c) => c.x0)), maxX: Math.max(...primCells.map((c) => c.x1)) });
        } else {
          rowMulti.push(null);
        }
      } else {
        rowMulti.push(null);
      }
    }

    let rStart = -1;
    for (let gy = 0; gy <= GY; gy++) {
      const cur = gy < GY ? rowMulti[gy] : null;
      const prev = gy > 0 ? rowMulti[gy - 1] : null;
      if (cur && (!prev || prev.kind !== cur.kind)) {
        if (rStart !== -1 && prev) {
          const y0 = rStart / GY, y1 = gy / GY, hFrac = y1 - y0;
          if (hFrac >= 0.035 && hFrac <= 0.36) {
            const slice = rowMulti.slice(rStart, gy);
            const allCl = clusterHues(slice.flatMap((s) => s.clusters), 35);
            const bx0 = Math.min(...slice.map((s) => s.minX));
            const bx1 = Math.max(...slice.map((s) => s.maxX));
            if (prev.kind === 'rainbow' && allCl.length >= 3) {
              hasRainbowStrip = true;
              autoBlocks.push({
                category: 'NEON',
                severity: 'critical',
                rule: 'neon-rainbow-strip',
                box: [bx0, y0, bx1, y1],
                note: 'Rainbow multi-hue chip bar (' + allCl.length + ' competing flat primary hues in one horizontal strip)',
              });
            } else if (prev.kind === 'dual' && allCl.length >= 2) {
              autoBlocks.push({
                category: 'NEON',
                severity: 'major',
                rule: 'neon-dual-primary-clash',
                box: [bx0, y0, bx1, y1],
                note: 'Side-by-side competing raw primary color blocks (' + Math.round((bx1 - bx0) * 100) + '% width)',
              });
            }
          }
        }
        rStart = gy;
      } else if (!cur && rStart !== -1 && prev) {
        const y0 = rStart / GY, y1 = gy / GY, hFrac = y1 - y0;
        if (hFrac >= 0.035 && hFrac <= 0.36) {
          const slice = rowMulti.slice(rStart, gy);
          const allCl = clusterHues(slice.flatMap((s) => s.clusters), 35);
          const bx0 = Math.min(...slice.map((s) => s.minX));
          const bx1 = Math.max(...slice.map((s) => s.maxX));
          if (prev.kind === 'rainbow' && allCl.length >= 3) {
            hasRainbowStrip = true;
            autoBlocks.push({
              category: 'NEON',
              severity: 'critical',
              rule: 'neon-rainbow-strip',
              box: [bx0, y0, bx1, y1],
              note: 'Rainbow multi-hue chip bar (' + allCl.length + ' competing flat primary hues in one horizontal strip)',
            });
          } else if (prev.kind === 'dual' && allCl.length >= 2) {
            autoBlocks.push({
              category: 'NEON',
              severity: 'major',
              rule: 'neon-dual-primary-clash',
              box: [bx0, y0, bx1, y1],
              note: 'Side-by-side competing raw primary color blocks (' + Math.round((bx1 - bx0) * 100) + '% width)',
            });
          }
        }
        rStart = -1;
      }
    }

    // 1B. Neon-on-Dark Split (e.g. neon green on black card side-by-side with bright red card)
    const splitRowFlag = new Uint8Array(GY);
    for (let gy = 0; gy < GY; gy++) {
      let darkSpan = 0, neonDarkCells = 0, primSpan = 0;
      for (let gx = 0; gx < GX; gx++) {
        const ce = cells[gy][gx];
        if (ce.type === 'dark-solid') darkSpan++;
        else if (ce.type === 'neon-on-dark') { darkSpan++; neonDarkCells++; }
        else if (ce.type === 'flat-primary') primSpan++;
      }
      if (darkSpan >= Math.floor(GX * 0.24) && primSpan >= Math.floor(GX * 0.24)) {
        splitRowFlag[gy] = neonDarkCells > 0 ? 2 : 1;
      }
    }
    // Bridge 1-row horizontal hairline/bar interruptions inside a split card
    for (let gy = 1; gy < GY - 1; gy++) {
      if (splitRowFlag[gy] === 0 && splitRowFlag[gy - 1] > 0 && splitRowFlag[gy + 1] > 0) {
        splitRowFlag[gy] = 1;
      }
    }
    let sStart = -1;
    for (let gy = 0; gy <= GY; gy++) {
      const ok = gy < GY && splitRowFlag[gy] > 0;
      if (ok && sStart === -1) sStart = gy;
      if (!ok && sStart !== -1) {
        const y0 = sStart / GY, y1 = gy / GY, hFrac = y1 - y0;
        let neonFgCount = 0;
        const darkFgHues = [], primHues = [];
        for (let r = sStart; r < gy; r++) {
          for (let gx = 0; gx < GX; gx++) {
            const ce = cells[r][gx];
            if (ce.type === 'neon-on-dark') { neonFgCount++; darkFgHues.push(ce.domHue); }
            if (ce.type === 'flat-primary') primHues.push(ce.domHue);
          }
        }
        if (hFrac >= 0.08 && hFrac <= 0.45 && neonFgCount >= 2 && primHues.length >= 6) {
          const avgFg = darkFgHues[0];
          const avgPrim = primHues[Math.floor(primHues.length / 2)];
          if (hDist(avgFg, avgPrim) >= 35) {
            hasNeonOnDarkSplit = true;
            autoBlocks.push({
              category: 'NEON',
              severity: 'critical',
              rule: 'neon-on-dark-split',
              box: [0, y0, 1, y1],
              note: 'Neon-on-dark card split directly adjacent to a raw saturated primary block',
            });
          }
        }
        sStart = -1;
      }
    }

    // 1C. Global Raw RGB Primary Overload (multiple distinct flat primaries covering large canvas area)
    const allPrimCells = [];
    for (let gy = 0; gy < GY; gy++) {
      for (let gx = 0; gx < GX; gx++) {
        if (cells[gy][gx].type === 'flat-primary') allPrimCells.push(cells[gy][gx]);
      }
    }
    const totalCells = GX * GY;
    const globalClusters = clusterHues(
      allPrimCells.map((ce) => ({ hue: ce.domHue, weight: 1 / totalCells, x0: ce.x0, y0: ce.y0, x1: ce.x1, y1: ce.y1 })),
      42
    ).filter((cl) => cl.weight >= 0.035);
    const totalFlatPrimaryArea = globalClusters.reduce((s, cl) => s + cl.weight, 0);

    if ((globalClusters.length >= 2 && totalFlatPrimaryArea >= 0.30) || (globalClusters.length >= 3 && totalFlatPrimaryArea >= 0.20)) {
      const dominant = globalClusters[0];
      const alreadyCovered = autoBlocks.some((b) => {
        if (b.category !== 'NEON') return false;
        const ix0 = Math.max(b.box[0], dominant.x0), iy0 = Math.max(b.box[1], dominant.y0);
        const ix1 = Math.min(b.box[2], dominant.x1), iy1 = Math.min(b.box[3], dominant.y1);
        const inter = Math.max(0, ix1 - ix0) * Math.max(0, iy1 - iy0);
        const dArea = Math.max(1e-9, (dominant.x1 - dominant.x0) * (dominant.y1 - dominant.y0));
        return inter / dArea >= 0.50;
      });
      if (!alreadyCovered) {
        autoBlocks.push({
          category: 'NEON',
          severity: (globalClusters.length >= 3 || totalFlatPrimaryArea >= 0.42) ? 'critical' : 'major',
          rule: 'neon-primary-overload',
          box: [dominant.x0, dominant.y0, dominant.x1, dominant.y1],
          note: 'Raw RGB primary overload (' + globalClusters.length + ' competing saturated fills covering ' + Math.round(totalFlatPrimaryArea * 100) + '% of canvas)',
        });
      }
      // Upgrade dual-primary clash to critical if 3+ flat primary hues compete on the same canvas
      if (globalClusters.length >= 3) {
        for (const b of autoBlocks) {
          if (b.rule === 'neon-dual-primary-clash') b.severity = 'critical';
        }
      }
    }

    // 2. TEMPLATE: Top-bar / Light-body / Bottom-bar PPT/Cardnews Color-Bar Sandwich
    function scanEdgeBar(fromTop) {
      const maxRows = Math.floor(H * (fromTop ? 0.30 : 0.24));
      const rowHueBins = new Uint32Array(18);
      let solidRows = 0;
      let satPxTotal = 0;
      let pxTotal = 0;
      let endRow = 0;
      for (let step = 0; step < maxRows; step++) {
        const y = fromTop ? step : H - 1 - step;
        const rOff = y * W;
        const bins = new Uint16Array(18);
        let rowSat = 0;
        let leftHit = false, rightHit = false;
        for (let x = 0; x < W; x++) {
          const i = rOff + x;
          if (sat[i] >= 0.45 && val[i] >= 0.40 && hue[i] >= 0 && isFlat[i]) {
            rowSat++;
            const hb = Math.floor(hue[i] / 20) % 18;
            bins[hb]++;
            if (x < W * 0.12) leftHit = true;
            if (x > W * 0.88) rightHit = true;
          }
        }
        let maxB = 0, maxIdx = -1;
        for (let b = 0; b < 18; b++) if (bins[b] > maxB) { maxB = bins[b]; maxIdx = b; }
        const domFrac = maxB / W;
        if (domFrac >= 0.24 && leftHit && rightHit) {
          solidRows++;
          endRow = step + 1;
          satPxTotal += maxB;
          pxTotal += W;
          if (maxIdx >= 0) rowHueBins[maxIdx] += maxB;
        } else if (solidRows >= 4 && step - endRow >= 3) {
          break;
        } else if (step >= 4 && solidRows === 0) {
          break;
        }
      }
      const hFrac = endRow / H;
      const minH = fromTop ? 0.06 : 0.04;
      if (hFrac < minH || pxTotal === 0) return null;
      let bestB = 0, bestCnt = 0;
      for (let b = 0; b < 18; b++) if (rowHueBins[b] > bestCnt) { bestCnt = rowHueBins[b]; bestB = b; }
      const cov = satPxTotal / pxTotal;
      if (cov < 0.48) return null;
      return {
        hFrac,
        hue: bestB * 20 + 10,
        coverage: +cov.toFixed(3),
        box: fromTop ? [0, 0, 1, +hFrac.toFixed(4)] : [0, +(1 - hFrac).toFixed(4), 1, 1],
      };
    }

    const topBar = scanEdgeBar(true);
    const botBar = scanEdgeBar(false);
    let templateSandwich = null;
    if (topBar && botBar) {
      const bodyY0 = Math.floor(topBar.hFrac * H);
      const bodyY1 = Math.ceil((1 - botBar.hFrac) * H);
      const bodyHFrac = (bodyY1 - bodyY0) / H;
      if (bodyHFrac >= 0.42) {
        let bodyLight = 0, bodyN = 0;
        for (let y = bodyY0; y < bodyY1; y++) {
          const rOff = y * W;
          for (let x = 0; x < W; x++) {
            const i = rOff + x;
            bodyN++;
            if (lum[i] >= 0.78 && sat[i] <= 0.14) bodyLight++;
          }
        }
        const lightRatio = bodyLight / Math.max(1, bodyN);
        if (lightRatio >= 0.45) {
          templateSandwich = {
            topBar,
            botBar,
            bodyLightRatio: +lightRatio.toFixed(3),
            hueDelta: Math.round(hDist(topBar.hue, botBar.hue)),
          };
        }
      }
    }

    // 3. DEAD-SPACE: Large uniform blank voids (>=12% canvas height between active content bands)
    const xPad0 = Math.floor(W * 0.04);
    const xPad1 = Math.ceil(W * 0.96);
    const spanW = Math.max(1, xPad1 - xPad0);
    const rowBlank = new Uint8Array(H);
    const rowActiveFrac = new Float32Array(H);
    const rowBgR = new Float32Array(H);
    const rowBgG = new Float32Array(H);
    const rowBgB = new Float32Array(H);
    for (let y = 0; y < H; y++) {
      const rOff = y * W;
      // Reference color from inner-left pixel (and verify against inner-right)
      const refL = rOff + xPad0;
      const refR = rOff + xPad1 - 1;
      const bgR = (rArr[refL] + rArr[refR]) * 0.5;
      const bgG = (gArr[refL] + gArr[refR]) * 0.5;
      const bgB = (bArr[refL] + bArr[refR]) * 0.5;
      const bgL = 0.299 * bgR + 0.587 * bgG + 0.114 * bgB;
      const bgMx = Math.max(bgR, bgG, bgB), bgMn = Math.min(bgR, bgG, bgB);
      const bgSat = bgMx === 0 ? 0 : (bgMx - bgMn) / bgMx;
      rowBgR[y] = bgR; rowBgG[y] = bgG; rowBgB[y] = bgB;
      let active = 0;
      for (let x = xPad0; x < xPad1; x++) {
        const i = rOff + x;
        const cDiff = Math.abs(rArr[i] - bgR) + Math.abs(gArr[i] - bgG) + Math.abs(bArr[i] - bgB);
        if (cDiff > 0.09 || Math.abs(lum[i] - bgL) > 0.045) active++;
      }
      const af = active / spanW;
      rowActiveFrac[y] = af;
      // Only flag low-saturation neutral/paper/dark voids as DEAD-SPACE (never flag a vibrant colored hero backdrop)
      if (af < 0.015 && bgSat <= 0.18) rowBlank[y] = 1;
    }

    let deadSpaceVoidCount = 0;
    let maxDeadSpaceRatio = 0;
    let bStart = -1;
    for (let y = 0; y <= H; y++) {
      const sameBg = y > 0 && y < H &&
        Math.abs(rowBgR[y] - rowBgR[y - 1]) + Math.abs(rowBgG[y] - rowBgG[y - 1]) + Math.abs(rowBgB[y] - rowBgB[y - 1]) < 0.06;
      const isB = y < H && rowBlank[y] === 1 && (bStart === -1 || sameBg);
      if (isB && bStart === -1) {
        bStart = y;
      } else if (!isB && bStart !== -1) {
        const hRatio = (y - bStart) / H;
        if (hRatio >= 0.12) {
          let activeAbove = 0, activeBelow = 0;
          for (let ry = 0; ry < bStart; ry++) if (rowActiveFrac[ry] >= 0.04) activeAbove++;
          for (let ry = y; ry < H; ry++) if (rowActiveFrac[ry] >= 0.04) activeBelow++;
          if (bStart / H >= 0.14 && activeAbove / H >= 0.06 && (H - y) / H >= 0.06 && activeBelow / H >= 0.03) {
            deadSpaceVoidCount++;
            if (hRatio > maxDeadSpaceRatio) maxDeadSpaceRatio = hRatio;
            autoBlocks.push({
              category: 'DEAD-SPACE',
              severity: hRatio >= 0.22 ? 'critical' : 'major',
              rule: 'dead-space-void',
              box: [0.04, +(bStart / H).toFixed(4), 0.96, +(y / H).toFixed(4)],
              note: 'Disconnected blank void (' + Math.round(hRatio * 100) + '% canvas height) separating active content bands',
            });
          }
        }
        bStart = (y < H && rowBlank[y] === 1) ? y : -1;
      }
    }

    return {
      width: natW,
      height: natH,
      autoBlocks,
      templateSandwich,
      slopStats: {
        flatPrimaryArea: +totalFlatPrimaryArea.toFixed(3),
        distinctFlatPrimaryHues: globalClusters.length,
        neonHueList: globalClusters.map((cl) => Math.round(cl.hue)),
        hasRainbowStrip,
        hasNeonOnDarkSplit,
        hasTemplateSandwich: Boolean(templateSandwich),
        deadSpaceVoidCount,
        maxDeadSpaceRatio: +maxDeadSpaceRatio.toFixed(3),
      },
    };
  }
`;

function computeSlopBlockPenalty(blocks, maxCap = 45) {
  let pen = 0;
  for (const b of blocks || []) {
    if (b.severity === 'critical') {
      pen += (b.category === 'NEON' || b.category === 'AI-SLOP') ? 16 : 14;
    } else if (b.severity === 'major') {
      pen += 7;
    } else {
      pen += 2.5;
    }
  }
  return +Math.min(maxCap, pen).toFixed(1);
}

function summarizeSlopBlocks(blocks) {
  const byCategory = Object.fromEntries(SLOP_CATEGORY_ORDER.map((c) => [c, 0]));
  const bySeverity = { critical: 0, major: 0, minor: 0 };
  for (const b of blocks || []) {
    if (byCategory[b.category] !== undefined) byCategory[b.category]++;
    if (bySeverity[b.severity] !== undefined) bySeverity[b.severity]++;
  }
  return { total: (blocks || []).length, byCategory, bySeverity };
}

function resolveSlopGateThresholds(evalProfile = 'editorial-showcase', imageCount = 1, cliMaxMajor = null) {
  const maxCritical = 0;
  const maxMajorPerImage = cliMaxMajor !== null
    ? Math.max(0, Number(cliMaxMajor))
    : (evalProfile === 'system-polish' ? 0 : 1);
  const maxMajorTotal = cliMaxMajor !== null
    ? Math.max(0, Number(cliMaxMajor)) * Math.max(1, imageCount)
    : Math.max(1, Math.floor(Math.max(1, imageCount) * 0.35));
  return { maxCritical, maxMajorPerImage, maxMajorTotal };
}

function parseVisionMarksFile(marksPath) {
  const abs = path.resolve(marksPath);
  if (!fs.existsSync(abs)) throw new Error(`Vision marks file not found: ${abs}`);
  const data = readJsonClean(abs);
  const flat = [];

  if (Array.isArray(data)) {
    for (let i = 0; i < data.length; i++) flat.push({ raw: data[i], ctx: `marks[${i}]` });
  } else if (data && typeof data === 'object') {
    if (Array.isArray(data.marks)) {
      data.marks.forEach((m, i) => flat.push({ raw: m, ctx: `marks[${i}]` }));
    }
    if (data.images && typeof data.images === 'object' && !Array.isArray(data.images)) {
      for (const [imgKey, arr] of Object.entries(data.images)) {
        if (!Array.isArray(arr)) throw new Error(`images["${imgKey}"] must be an array of mark objects`);
        arr.forEach((m, i) => flat.push({ raw: { image: imgKey, ...m }, ctx: `images["${imgKey}"][${i}]` }));
      }
    }
    if (Array.isArray(data.slides)) {
      data.slides.forEach((sl, si) => {
        const imgKey = sl.image || sl.source || sl.id;
        const arr = sl.marks || sl.blocks || [];
        arr.forEach((m, i) => flat.push({ raw: { image: imgKey, ...m }, ctx: `slides[${si}].marks[${i}]` }));
      });
    }
  } else {
    throw new Error(`Invalid vision marks JSON in ${abs}: expected object with "marks" array or "images" map`);
  }

  return {
    title: typeof data?.title === 'string' ? data.title : null,
    subtitle: typeof data?.subtitle === 'string' ? data.subtitle : null,
    rootCauses: Array.isArray(data?.rootCauses) ? data.rootCauses.map((s) => String(s)) : [],
    entries: flat,
  };
}

function finalizeBatchSlopAnalysis(rawList, listMeta, marksSpec = null, evalProfile = 'editorial-showcase', cliMaxMajor = null) {
  // Cross-slide sibling check for TEMPLATE top+bottom color-bar sandwich
  const sandwichSlides = rawList
    .map((r, i) => (r.templateSandwich ? { idx: i, id: listMeta[r.idx].id, name: listMeta[r.idx].name, ts: r.templateSandwich } : null))
    .filter(Boolean);
  const repeatedSandwich = sandwichSlides.length >= 2;
  const siblingIds = sandwichSlides.map((s) => s.id).join(', ');

  // Match Layer 2 vision marks to target images
  const visionByIdx = new Map();
  const unmatchedMarks = [];
  if (marksSpec && marksSpec.entries.length) {
    const matchTarget = (imgRef) => {
      const refStr = String(imgRef || '').trim();
      if (!refStr) return null;
      const base = path.basename(refStr).toLowerCase();
      const stem = path.basename(refStr, path.extname(refStr)).toLowerCase();
      return listMeta.find((m) =>
        m.name.toLowerCase() === base ||
        m.id.toLowerCase() === stem ||
        m.id.toLowerCase() === base ||
        path.resolve(m.path) === path.resolve(refStr)
      ) || null;
    };
    for (const { raw, ctx } of marksSpec.entries) {
      if (!raw || typeof raw !== 'object') throw new Error(`${ctx}: expected mark object`);
      const imgRef = raw.image || raw.source || raw.file || raw.slide || raw.target;
      const category = normalizeSlopCategory(raw.category, ctx);
      const severity = normalizeSlopSeverity(raw.severity, ctx);
      const rawBox = raw.box || raw.bbox;
      const target = matchTarget(imgRef);
      if (!target) {
        // Still validate box shape so malformed marks always fail loudly
        normalizeSlopBox(rawBox, 1000, 1000, ctx);
        unmatchedMarks.push({ image: imgRef || null, id: raw.id || null, category, severity });
        continue;
      }
      const rawEntry = rawList.find((r) => r.idx === target.idx);
      const { box, pixelBox } = normalizeSlopBox(rawBox, rawEntry?.width || 1000, rawEntry?.height || 1000, ctx);
      if (!visionByIdx.has(target.idx)) visionByIdx.set(target.idx, []);
      visionByIdx.get(target.idx).push({
        id: raw.id ? String(raw.id).trim() : null,
        category,
        severity,
        source: 'vision',
        rule: raw.rule ? String(raw.rule) : 'vision-critic',
        box,
        pixelBox,
        note: raw.note ? String(raw.note).trim() : '',
        corroboratedByAuto: false,
      });
    }
  }

  const thresholds = resolveSlopGateThresholds(evalProfile, rawList.length, cliMaxMajor);
  const items = rawList.map((r, orderIdx) => {
    const meta = listMeta[r.idx];
    const autoRaw = (r.autoBlocks || []).map((b) => {
      const norm = normalizeSlopBox(b.box, r.width, r.height, `${meta.name} auto:${b.rule}`);
      return {
        id: null,
        category: normalizeSlopCategory(b.category, `${meta.name} auto`),
        severity: normalizeSlopSeverity(b.severity, `${meta.name} auto`),
        source: 'auto',
        rule: b.rule || 'auto-pixel',
        box: norm.box,
        pixelBox: norm.pixelBox,
        note: b.note || '',
      };
    });

    // Inject TEMPLATE color-bar sandwich detections (upgraded to critical if repeated across >=2 sibling slides)
    if (r.templateSandwich) {
      const ts = r.templateSandwich;
      const topNorm = normalizeSlopBox(ts.topBar.box, r.width, r.height, `${meta.name} template-top`);
      const botNorm = normalizeSlopBox(ts.botBar.box, r.width, r.height, `${meta.name} template-bottom`);
      if (repeatedSandwich) {
        autoRaw.push({
          id: null,
          category: 'TEMPLATE',
          severity: 'critical',
          source: 'auto',
          rule: 'template-color-bar-sandwich-repeated',
          box: topNorm.box,
          pixelBox: topNorm.pixelBox,
          note: `Repeated PPT top/bottom color-bar sandwich across ${sandwichSlides.length} sibling slides (${siblingIds})`,
        });
        autoRaw.push({
          id: null,
          category: 'TEMPLATE',
          severity: 'major',
          source: 'auto',
          rule: 'template-color-bar-sandwich-bottom',
          box: botNorm.box,
          pixelBox: botNorm.pixelBox,
          note: `Matching bottom PPT color bar in repeated sandwich shell (${siblingIds})`,
        });
      } else if (ts.hueDelta >= 40) {
        autoRaw.push({
          id: null,
          category: 'TEMPLATE',
          severity: 'major',
          source: 'auto',
          rule: 'template-color-bar-sandwich',
          box: topNorm.box,
          pixelBox: topNorm.pixelBox,
          note: `Contrasting top/bottom saturated color-bar sandwich over light body (hue delta ${ts.hueDelta}deg)`,
        });
      }
    }

    // Deduplicate overlapping auto blocks of the same category (prefer specific bands over full-canvas umbrella boxes)
    const rulePriority = {
      'neon-rainbow-strip': 5,
      'neon-on-dark-split': 5,
      'neon-dual-primary-clash': 4,
      'template-color-bar-sandwich-repeated': 5,
      'template-color-bar-sandwich-bottom': 4,
      'template-color-bar-sandwich': 4,
      'dead-space-void': 4,
      'neon-primary-overload': 2,
    };
    autoRaw.sort((a, b) =>
      (SLOP_SEVERITY_ORDER[b.severity] - SLOP_SEVERITY_ORDER[a.severity]) ||
      ((rulePriority[b.rule] || 3) - (rulePriority[a.rule] || 3))
    );
    const dedupAuto = [];
    for (const ab of autoRaw) {
      const dup = dedupAuto.find((ex) => {
        if (ex.category !== ab.category) return false;
        const { iou, containment } = slopBoxIoU(ex.box, ab.box);
        return iou >= 0.40 || containment >= 0.75;
      });
      if (!dup) dedupAuto.push(ab);
    }

    // Merge Layer 2 vision marks with Layer 1 auto blocks (deduplicating high-IoU overlaps of the same category)
    const visionMarks = visionByIdx.get(r.idx) || [];
    const keptAuto = [];
    for (const ab of dedupAuto) {
      const matchingVision = visionMarks.find((vm) => {
        if (vm.category !== ab.category) return false;
        const { iou, containment } = slopBoxIoU(vm.box, ab.box);
        return iou >= 0.35 || containment >= 0.60;
      });
      if (matchingVision) {
        matchingVision.corroboratedByAuto = true;
      } else {
        keptAuto.push(ab);
      }
    }

    // Assign deterministic IDs to any unlabeled blocks (e.g. 1A, 1B, ... or A1, A2)
    const combined = [...visionMarks, ...keptAuto];
    combined.sort((a, b) => (a.box[1] - b.box[1]) || (a.box[0] - b.box[0]));
    const usedIds = new Set(combined.map((b) => b.id).filter(Boolean));
    const slidePrefix = /^\d+$/.test(meta.id) ? String(Number(meta.id)) : String(orderIdx + 1);
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let nextSeq = 0;
    for (const b of combined) {
      if (!b.id) {
        let candidate = `${slidePrefix}${letters[nextSeq] || `X${nextSeq}`}`;
        while (usedIds.has(candidate)) {
          nextSeq++;
          candidate = `${slidePrefix}${letters[nextSeq] || `X${nextSeq}`}`;
        }
        b.id = candidate;
        usedIds.add(candidate);
        nextSeq++;
      }
    }

    const counts = summarizeSlopBlocks(combined);
    const hasSevereAutoSlop = combined.some((b) => b.source === 'auto' && b.severity === 'critical');
    const penaltyCap = visionMarks.length > 0 ? 45 : 35;
    const slopBlockPenalty = computeSlopBlockPenalty(combined, penaltyCap);
    const slopGatePass =
      counts.bySeverity.critical <= thresholds.maxCritical &&
      counts.bySeverity.major <= thresholds.maxMajorPerImage &&
      !hasSevereAutoSlop;

    return {
      id: meta.id,
      name: meta.name,
      path: meta.path,
      width: r.width,
      height: r.height,
      slopGatePass,
      slopBlockPenalty,
      counts,
      hasSevereAutoSlop,
      slopStats: {
        ...(r.slopStats || {}),
        repeatedTemplateSandwich: Boolean(r.templateSandwich && repeatedSandwich),
      },
      blocks: combined,
    };
  });

  const allBlocks = items.flatMap((it) => it.blocks);
  const summary = summarizeSlopBlocks(allBlocks);
  const avgPenalty = items.length
    ? +(items.reduce((s, it) => s + it.slopBlockPenalty, 0) / items.length).toFixed(1)
    : 0;
  const slopGatePass =
    summary.bySeverity.critical <= thresholds.maxCritical &&
    summary.bySeverity.major <= thresholds.maxMajorTotal &&
    items.every((it) => it.slopGatePass);

  return {
    schemaVersion: 'gestalt-slop-gate-v1',
    evalProfile,
    slopGatePass,
    thresholds,
    imageCount: items.length,
    failedImageCount: items.filter((it) => !it.slopGatePass).length,
    repeatedSandwichSlides: sandwichSlides.map((s) => s.id),
    avgSlopBlockPenalty: avgPenalty,
    summary,
    unmatchedMarks,
    categories: SLOP_BLOCK_CATEGORIES,
    items,
  };
}

async function renderSlopMarkingSheet(browser, report, outSheetPath, marksMeta = null) {
  const items = report.items || [];
  if (!items.length) return null;

  const fileMap = {};
  const tiles = items.map((it, idx) => {
    const route = `/slop-img/${idx}${path.extname(it.path)}`;
    fileMap[route] = it.path;
    const tileLabel = /^\d+$/.test(it.id)
      ? `SLIDE ${String(Number(it.id)).padStart(2, '0')}`
      : it.id.toUpperCase().slice(0, 18);
    return {
      id: it.id,
      name: it.name,
      tileLabel,
      route,
      width: it.width,
      height: it.height,
      slopGatePass: it.slopGatePass,
      blocks: it.blocks,
    };
  });

  // Compute grid geometry (4x2 for 6-7 images + legend tile, matching the reference audit sheet)
  const totalSlots = tiles.length + 1;
  const cols = totalSlots <= 3 ? totalSlots : totalSlots <= 4 ? 2 : totalSlots <= 6 ? 3 : 4;
  const rows = Math.ceil(totalSlots / cols);
  const aspects = tiles.map((t) => (t.height || 1) / Math.max(1, t.width || 1)).sort((a, b) => a - b);
  const medAspect = clamp(aspects[Math.floor(aspects.length / 2)] || 1.25, 0.56, 1.50);
  const tileW = cols <= 2 ? 620 : cols === 3 ? 540 : 480;
  const tileH = Math.max(360, Math.round(tileW * medAspect));
  const pad = 20;
  const canvasW = pad * (cols + 1) + cols * tileW;
  const canvasH = pad * (rows + 1) + rows * tileH;

  // Build concise root causes / findings for the legend tile
  const findings = [];
  if (marksMeta?.rootCauses?.length) {
    findings.push(...marksMeta.rootCauses.slice(0, 6));
  } else {
    const topBlocks = items
      .flatMap((it) => it.blocks.map((b) => ({ slide: it.id, ...b })))
      .sort((a, b) => (SLOP_SEVERITY_ORDER[b.severity] - SLOP_SEVERITY_ORDER[a.severity]))
      .slice(0, 5);
    for (const tb of topBlocks) {
      findings.push(`[${tb.slide}/${tb.id} ${tb.category}] ${tb.note || tb.rule}`);
    }
    if (!findings.length) {
      findings.push('Zero slop blocks detected. Clean hierarchy, chromatic restraint, and layout cadence.');
    }
  }

  const sheetCfg = {
    cols, rows, tileW, tileH, pad, canvasW, canvasH,
    title: marksMeta?.title || 'SLOP BLOCK AUDIT',
    subtitle: marksMeta?.subtitle || `${items.length} image(s) / ${report.summary.total} block(s) marked`,
    slopGatePass: report.slopGatePass,
    summary: report.summary,
    avgPenalty: report.avgSlopBlockPenalty,
    evalProfile: report.evalProfile,
    categories: SLOP_BLOCK_CATEGORIES,
    categoryOrder: SLOP_CATEGORY_ORDER,
    findings,
  };

  const workerHtml = `<!doctype html><html><body style="margin:0"><script>
    const TILES = ${JSON.stringify(tiles)};
    const CFG = ${JSON.stringify(sheetCfg)};
    function load(src){return new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('load '+src));i.src=src;});}
    function wrapLines(ctx, text, maxW, maxLines) {
      const words = String(text || '').split(/\\s+/).filter(Boolean);
      const lines = [];
      let cur = '';
      for (let wi = 0; wi < words.length; wi++) {
        const w = words[wi];
        const next = cur ? cur + ' ' + w : w;
        if (ctx.measureText(next).width <= maxW) {
          cur = next;
        } else {
          if (lines.length >= maxLines - 1) {
            let trimmed = cur || w;
            while (trimmed.length > 4 && ctx.measureText(trimmed + '...').width > maxW) {
              trimmed = trimmed.slice(0, -1).trimEnd();
            }
            lines.push(trimmed + '...');
            return lines;
          }
          if (cur) lines.push(cur);
          cur = w;
        }
      }
      if (cur && lines.length < maxLines) lines.push(cur);
      return lines;
    }
    (async () => {
      try {
        const c = document.createElement('canvas');
        c.width = CFG.canvasW;
        c.height = CFG.canvasH;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#111216';
        ctx.fillRect(0, 0, c.width, c.height);

        for (let i = 0; i < TILES.length; i++) {
          const t = TILES[i];
          const col = i % CFG.cols;
          const row = Math.floor(i / CFG.cols);
          const tx = CFG.pad + col * (CFG.tileW + CFG.pad);
          const ty = CFG.pad + row * (CFG.tileH + CFG.pad);

          ctx.fillStyle = '#181a21';
          ctx.fillRect(tx, ty, CFG.tileW, CFG.tileH);

          const im = await load(t.route);
          const scale = Math.min(CFG.tileW / im.naturalWidth, CFG.tileH / im.naturalHeight);
          const dw = Math.round(im.naturalWidth * scale);
          const dh = Math.round(im.naturalHeight * scale);
          const dx = tx + Math.round((CFG.tileW - dw) / 2);
          const dy = ty + Math.round((CFG.tileH - dh) / 2);
          ctx.drawImage(im, dx, dy, dw, dh);

          // Draw neon dashed bounding boxes
          const placedLabels = [];
          for (const b of (t.blocks || [])) {
            const cat = CFG.categories[b.category] || { color: '#FF0080', textColor: '#FFFFFF' };
            const bx = dx + Math.round(b.box[0] * dw);
            const by = dy + Math.round(b.box[1] * dh);
            const bw = Math.max(10, Math.round((b.box[2] - b.box[0]) * dw));
            const bh = Math.max(10, Math.round((b.box[3] - b.box[1]) * dh));

            ctx.save();
            ctx.fillStyle = cat.color;
            ctx.globalAlpha = b.severity === 'critical' ? 0.16 : 0.11;
            ctx.fillRect(bx, by, bw, bh);
            ctx.globalAlpha = 1;

            // Subtle dark halo + crisp neon dashed outline
            ctx.strokeStyle = 'rgba(0,0,0,0.45)';
            ctx.lineWidth = b.severity === 'critical' ? 5 : 4;
            ctx.setLineDash([10, 6]);
            ctx.strokeRect(bx + 1, by + 1, Math.max(2, bw - 2), Math.max(2, bh - 2));

            ctx.strokeStyle = cat.color;
            ctx.lineWidth = b.severity === 'critical' ? 3 : 2.25;
            ctx.setLineDash([10, 6]);
            ctx.strokeRect(bx + 1, by + 1, Math.max(2, bw - 2), Math.max(2, bh - 2));
            ctx.setLineDash([]);

            // Badge pill: "<id> · <CATEGORY>"
            const tag = b.id + ' · ' + b.category;
            const fs = Math.max(11, Math.min(13, Math.round(CFG.tileW * 0.024)));
            ctx.font = '800 ' + fs + 'px ui-monospace, SFMono-Regular, Menlo, monospace';
            const tw = ctx.measureText(tag).width;
            const pillW = Math.ceil(tw + 14);
            const pillH = fs + 8;
            let lx = Math.max(tx + 4, Math.min(tx + CFG.tileW - pillW - 4, bx + 2));
            let ly = by + 2;
            // Avoid overlapping previously placed badges on this tile
            for (let guard = 0; guard < 6; guard++) {
              const hit = placedLabels.some((pl) => lx < pl.x + pl.w + 2 && lx + pillW + 2 > pl.x && ly < pl.y + pl.h + 2 && ly + pillH + 2 > pl.y);
              if (!hit) break;
              ly = Math.min(ty + CFG.tileH - pillH - 4, ly + pillH + 3);
            }
            placedLabels.push({ x: lx, y: ly, w: pillW, h: pillH });

            ctx.fillStyle = cat.color;
            ctx.fillRect(lx, ly, pillW, pillH);
            ctx.fillStyle = cat.textColor;
            ctx.fillText(tag, lx + 7, ly + fs + 1);
            ctx.restore();
          }

          // Top-right slide/image badge
          ctx.save();
          ctx.font = '800 12px ui-monospace, SFMono-Regular, Menlo, monospace';
          const stw = ctx.measureText(t.tileLabel).width;
          const sw = Math.ceil(stw + 18);
          const sh = 24;
          const sx = tx + CFG.tileW - sw - 8;
          const sy = ty + 8;
          ctx.fillStyle = 'rgba(14, 15, 19, 0.90)';
          ctx.fillRect(sx, sy, sw, sh);
          ctx.strokeStyle = t.slopGatePass ? '#10B981' : '#FF2424';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(sx, sy, sw, sh);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(t.tileLabel, sx + 9, sy + 16);
          ctx.restore();

          // Tile outer hairline border
          ctx.strokeStyle = '#2b2e3a';
          ctx.lineWidth = 1.25;
          ctx.strokeRect(tx, ty, CFG.tileW, CFG.tileH);
        }

        // Render Legend / Summary Audit Panel in the final slot
        const lIdx = TILES.length;
        const lCol = lIdx % CFG.cols;
        const lRow = Math.floor(lIdx / CFG.cols);
        const lx = CFG.pad + lCol * (CFG.tileW + CFG.pad);
        const ly = CFG.pad + lRow * (CFG.tileH + CFG.pad);
        const innerPad = 24;

        ctx.fillStyle = '#161820';
        ctx.fillRect(lx, ly, CFG.tileW, CFG.tileH);
        ctx.strokeStyle = '#2c3040';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(lx, ly, CFG.tileW, CFG.tileH);

        let cy = ly + 38;
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 24px system-ui, -apple-system, sans-serif';
        ctx.fillText(CFG.title, lx + innerPad, cy);

        // PASS / FAIL pill in top-right of legend tile
        const gateText = CFG.slopGatePass ? 'GATE PASS' : 'GATE FAIL';
        ctx.font = '800 12px ui-monospace, SFMono-Regular, Menlo, monospace';
        const gtw = ctx.measureText(gateText).width;
        const gpw = Math.ceil(gtw + 18);
        ctx.fillStyle = CFG.slopGatePass ? '#10B981' : '#FF2424';
        ctx.fillRect(lx + CFG.tileW - innerPad - gpw, ly + 18, gpw, 24);
        ctx.fillStyle = CFG.slopGatePass ? '#06150f' : '#FFFFFF';
        ctx.fillText(gateText, lx + CFG.tileW - innerPad - gpw + 9, ly + 34);

        cy += 22;
        ctx.fillStyle = '#9ca3af';
        ctx.font = '500 13px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(CFG.subtitle + ' · ' + CFG.evalProfile, lx + innerPad, cy);

        cy += 18;
        ctx.fillStyle = '#272a36';
        ctx.fillRect(lx + innerPad, cy, CFG.tileW - innerPad * 2, 1);
        cy += 22;

        // 5 Standardized Neon Category Legend Rows
        const pillW = 104;
        const pillH = 24;
        for (const catKey of CFG.categoryOrder) {
          const cat = CFG.categories[catKey];
          const cnt = CFG.summary.byCategory[catKey] || 0;
          ctx.fillStyle = cat.color;
          ctx.fillRect(lx + innerPad, cy - 16, pillW, pillH);
          ctx.fillStyle = cat.textColor;
          ctx.font = '800 12px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillText(catKey, lx + innerPad + 9, cy);

          ctx.fillStyle = '#e5e7eb';
          ctx.font = '600 13px system-ui, -apple-system, sans-serif';
          ctx.fillText(cat.label + ' (' + cnt + ')', lx + innerPad + pillW + 14, cy);
          cy += 34;
        }

        cy += 4;
        ctx.fillStyle = '#a1a1aa';
        ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(
          'CRIT: ' + CFG.summary.bySeverity.critical +
          '  ·  MAJ: ' + CFG.summary.bySeverity.major +
          '  ·  MIN: ' + CFG.summary.bySeverity.minor +
          '  ·  AVG PEN: -' + CFG.avgPenalty,
          lx + innerPad,
          cy
        );

        cy += 16;
        ctx.fillStyle = '#272a36';
        ctx.fillRect(lx + innerPad, cy, CFG.tileW - innerPad * 2, 1);
        cy += 24;

        ctx.fillStyle = '#FFB400';
        ctx.font = '800 13px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText('FINDINGS / ROOT CAUSES:', lx + innerPad, cy);
        cy += 20;

        ctx.fillStyle = '#d4d4d8';
        ctx.font = '500 12.5px system-ui, -apple-system, sans-serif';
        const maxTextW = CFG.tileW - innerPad * 2;
        for (let fi = 0; fi < CFG.findings.length; fi++) {
          if (cy > ly + CFG.tileH - 22) break;
          const lines = wrapLines(ctx, (fi + 1) + '. ' + CFG.findings[fi], maxTextW, 2);
          for (const line of lines) {
            if (cy > ly + CFG.tileH - 14) break;
            ctx.fillText(line, lx + innerPad, cy);
            cy += 17;
          }
          cy += 4;
        }

        await fetch('/done', { method: 'POST', body: JSON.stringify({ dataUrl: c.toDataURL('image/png') }) });
      } catch (e) {
        await fetch('/fail', { method: 'POST', body: String(e && e.stack || e) });
      }
    })();
  </script></body></html>`;

  const res = await runChromeCanvasJob(browser, workerHtml, fileMap, 60000);
  const absOut = path.resolve(outSheetPath);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  fs.writeFileSync(absOut, Buffer.from(res.dataUrl.replace(/^data:image\/\w+;base64,/, ''), 'base64'));
  return absOut;
}

async function cmdSlopGate() {
  const inputs = getMultiValues('--slop-gate');
  if (!inputs.length) {
    throw new Error('Usage: --slop-gate <rendersDir | img1 img2 ...> [--marks <vision-marks.json>] [--out <slop-gate.json>] [--out-sheet <slop-marking-sheet.png>] [--profile <evalProfile>] [--strict]');
  }
  const imgs = inputs
    .map((p) => path.resolve(p))
    .flatMap((p) => {
      if (!fs.existsSync(p)) throw new Error(`Slop-gate input not found: ${p}`);
      return fs.statSync(p).isDirectory() ? listRenderCandidates(p) : [p];
    });
  if (!imgs.length) throw new Error(`No candidate images found for --slop-gate: ${inputs.join(', ')}`);

  const marksPath = getFlag('--marks', null);
  const outPath = getFlag('--out', null);
  const outSheetPath = getFlag('--out-sheet', null);
  const scopePath = getFlag('--scope', null);
  const cliProfile = getFlag('--profile', null);
  const cliMaxMajor = getFlag('--max-major', null);
  const strict = argv.includes('--strict');

  const scopeCfg = scopePath && fs.existsSync(path.resolve(scopePath)) ? readJsonClean(path.resolve(scopePath)) : null;
  const evalProfile = resolveEvalProfile(scopeCfg, cliProfile);
  const marksSpec = marksPath ? parseVisionMarksFile(marksPath) : null;
  const browser = findBrowser();

  const fileMap = {};
  const list = imgs.map((abs, idx) => {
    const route = `/img/${idx}${path.extname(abs)}`;
    fileMap[route] = abs;
    return { idx, name: path.basename(abs), id: path.basename(abs, path.extname(abs)), path: abs, route };
  });

  const workerHtml = `<!doctype html><html><body><script>
    const ITEMS = ${JSON.stringify(list)};
    function load(src){return new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('load '+src));i.src=src;});}
    ${SLOP_DETECTOR_BROWSER_JS}
    (async () => {
      try {
        const out = [];
        for (const it of ITEMS) {
          const im = await load(it.route);
          const det = detectSlopBlocksOnCanvas(im);
          out.push({ idx: it.idx, ...det });
        }
        await fetch('/done', { method: 'POST', body: JSON.stringify(out) });
      } catch (e) {
        await fetch('/fail', { method: 'POST', body: String(e && e.stack || e) });
      }
    })();
  </script></body></html>`;

  const raw = await runChromeCanvasJob(browser, workerHtml, fileMap, 60000);
  const report = finalizeBatchSlopAnalysis(raw, list, marksSpec, evalProfile, cliMaxMajor);
  if (marksPath) report.marksFile = path.resolve(marksPath);

  if (outSheetPath) {
    report.markingSheetPath = await renderSlopMarkingSheet(browser, report, outSheetPath, marksSpec);
  }
  if (outPath) {
    const absOut = path.resolve(outPath);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, JSON.stringify(report, null, 2), 'utf8');
  }

  const catCounts = SLOP_CATEGORY_ORDER.map((c) => `${c}=${report.summary.byCategory[c]}`).join(' ');
  const statusTag = report.slopGatePass ? 'SLOP-GATE PASS' : 'SLOP-GATE FAIL';
  console.log(
    `[${statusTag}] ${report.imageCount} img(s) | Total=${report.summary.total} (crit=${report.summary.bySeverity.critical}, maj=${report.summary.bySeverity.major}, min=${report.summary.bySeverity.minor}) | ${catCounts} | AvgPenalty=-${report.avgSlopBlockPenalty}${outPath ? ` -> ${path.resolve(outPath)}` : ''}${report.markingSheetPath ? ` | Sheet -> ${report.markingSheetPath}` : ''}`
  );

  if (strict && !report.slopGatePass) {
    process.exit(1);
  }
}

// ---------------------------------------------------------------------------
// 3. --score: 10D Visual Feature Extraction + R_pixel + Tail-Escape + Curiosity
// ---------------------------------------------------------------------------
function resolveManifoldKey(domRec, scopeCfg, cliManifold) {
  const manifolds = ANCHOR.categoryManifolds || {};
  const validKey = (k) => (k && manifolds[k] ? k : null);
  if (cliManifold && validKey(cliManifold)) return cliManifold;
  const topoMap = {
    'full-bleed-poster': 'full-bleed-poster',
    'dense-app-workspace': 'app-workspace',
    'multi-device-showcase': 'mobile-showcase',
    'hardware-instrument': 'hardware-instrument',
    'typo-object-interleave': 'editorial-landing',
    'editorial-split': 'editorial-landing',
  };
  if (domRec && domRec.detectedTopology && validKey(topoMap[domRec.detectedTopology])) {
    return topoMap[domRec.detectedTopology];
  }
  const cat = String(scopeCfg?.scopeBudget?.category || scopeCfg?.scopeBudget?.manifold || '').toLowerCase();
  if (cat && validKey(cat)) return cat;
  if (/(deck|slide|presentation)/.test(cat) && validKey('presentation-deck')) return 'presentation-deck';
  if (/(brand|identity|guideline)/.test(cat) && validKey('brand-guidelines')) return 'brand-guidelines';
  const fmt = String(scopeCfg?.scopeBudget?.format || '').toLowerCase();
  if (/(deck|slide|presentation)/.test(fmt) && validKey('presentation-deck')) return 'presentation-deck';
  if (/(brand|identity|guideline)/.test(fmt) && validKey('brand-guidelines')) return 'brand-guidelines';
  if (fmt === 'mobile' && validKey('mobile-showcase')) return 'mobile-showcase';
  if (fmt === 'poster' && validKey('full-bleed-poster')) return 'full-bleed-poster';
  return 'editorial-landing';
}

function scoreArtifact10D(f, manifoldKey = 'editorial-landing', evalProfile = 'editorial-showcase', pixelMeta = null, adaptiveRubric = null) {
  const [meanLum, lumStd, meanSat, warmBias, colorEntropy, edgeDensity, axisLineRatio, flatBgRatio, hueEntropy, highFreqClutter] = f;
  const microOscillationIndex = Number(pixelMeta?.microOscillationIndex || 0);
  const lofiPatchRatio = Number(pixelMeta?.lofiPatchRatio || 0);
  const allowLoFiSurface = Boolean(pixelMeta?.allowLoFiSurface);
  const isLofiSurfaceCamouflage = !allowLoFiSurface && microOscillationIndex >= 0.12 && lofiPatchRatio >= 0.44;
  const slopStats = pixelMeta?.slopStats || null;
  const slopBlockPenalty = Number(pixelMeta?.slopBlockPenalty || 0);
  const hasNeonClash = Boolean(
    slopStats && (
      slopStats.hasRainbowStrip ||
      slopStats.hasNeonOnDarkSplit ||
      (slopStats.distinctFlatPrimaryHues >= 3 && slopStats.flatPrimaryArea >= 0.18) ||
      (slopStats.distinctFlatPrimaryHues >= 2 && slopStats.flatPrimaryArea >= 0.28)
    )
  );
  const profileCfg = getEvalProfileConfig(evalProfile);
  const cf = adaptiveRubric?.creativeFreedom || {};
  const mCfg = (ANCHOR.categoryManifolds && ANCHOR.categoryManifolds[manifoldKey]) || {
    flatBgRatio: [0.62, 0.18],
    edgeDensity: [0.27, 0.13],
    highFreqClutter: [0.23, 0.12],
    neutralAxis: false,
  };

  // Territory classification (5 visual quadrants)
  let quadrant = 'balanced-editorial';
  if (meanSat < 0.08 && meanLum < 0.35) quadrant = 'stark-monochrome-dark';
  else if (meanSat < 0.08 && meanLum >= 0.70) quadrant = 'stark-monochrome-light';
  else if (meanSat >= 0.24 && hueEntropy >= 1.15) quadrant = 'vivid-chromatic';
  else if (hueEntropy >= 1.35 && colorEntropy >= 2.0) quadrant = 'photographic-multi-hue';
  else if (warmBias > 0.015 && hueEntropy < 0.90) quadrant = 'warm-single-hue-risk';

  // Product-UI / System-Polish Guardrail Mode (never penalize crisp low-chroma light/dark dashboards, AND when adaptiveRubric.creativeFreedom.allowChromaticField is true, never punish intentional bold chromatic/tactile/Liquid Glass surfaces!)
  if (profileCfg.pixelGuardrailOnly) {
    const isBlank = lumStd < 0.015 || edgeDensity < 0.02;
    const isOverNoisy = colorEntropy > 3.1 || highFreqClutter > 0.45;
    // 1. Legible Separation & Visual Clarity (0..25)
    let richness = isBlank ? 4.0 : 21.5;
    if (!isBlank) {
      if (lumStd >= 0.03 && lumStd <= 0.28) richness = 23.0;
      else if (lumStd > 0.28) richness = clamp(23.0 - (lumStd - 0.28) * 24, 14, 23);
      else richness = clamp(14 + (lumStd / 0.03) * 9, 8, 23);
      if (colorEntropy > (cf.allowChromaticField ? 3.2 : 2.6)) richness -= clamp((colorEntropy - (cf.allowChromaticField ? 3.2 : 2.6)) * 6, 0, 8);
    }
    richness = +clamp(richness, 0, 25).toFixed(1);

    // 2. Product Breathing Room & Anti-Clutter (0..25)
    const targetBg = cf.allowRichInstrumentation ? 0.56 : 0.74;
    const breath = gauss(flatBgRatio, targetBg, 0.24) * 13;
    const edgeBal = edgeDensity >= 0.045 && edgeDensity <= (cf.allowRichInstrumentation ? 0.46 : 0.38) ? 6.0 : gauss(edgeDensity, 0.20, 0.15) * 6;
    const clutBal = highFreqClutter <= (cf.allowRichInstrumentation ? 0.34 : 0.26) ? 6.0 : clamp(6.0 - (highFreqClutter - (cf.allowRichInstrumentation ? 0.34 : 0.26)) * 22, 0.5, 6.0);
    const breathing = +clamp(breath + edgeBal + clutBal, 0, 25).toFixed(1);

    // 3. Semantic Chroma Restraint OR Expressive Chromatic Cohesion (0..25)
    let chroma = 23.5;
    if (cf.allowChromaticField) {
      // Allow intentional vibrant fields (e.g. sunshine yellow weather app, luminous cockpit, Liquid Glass sky); guard only against chaotic rainbow noise
      if (hueEntropy > 2.35 && highFreqClutter > 0.40) chroma = clamp(23.5 - (hueEntropy - 2.35) * 12, 10, 23.5);
      else if (isOverNoisy) chroma = clamp(chroma - 3.0, 12, 23.5);
    } else {
      if (meanSat > 0.14) chroma = clamp(23.5 - (meanSat - 0.14) * 70, 8, 23.5);
      if (warmBias > 0.04 && meanSat > 0.10) chroma = clamp(chroma - 4.5, 6, 23.5);
      if (isOverNoisy) chroma = clamp(chroma - 4.0, 5, 23.5);
    }
    const chromaBeforeNeon = chroma;
    if (hasNeonClash) {
      const neonChromaDed = (slopStats.hasRainbowStrip || slopStats.hasNeonOnDarkSplit) ? 9.0 : 6.0;
      chroma = clamp(chroma - neonChromaDed, 4, 23.5);
    }
    chroma = +chroma.toFixed(1);

    // 4. Slop Escape (0..25) — keep 1st-order cool/purple slop and unmotivated full-canvas lo-fi camouflage detection active even when allowChromaticField=true!
    const a1 = ANCHOR.slopAttractors.firstOrder;
    const a2 = ANCHOR.slopAttractors.secondOrder;
    const isCleanAchromatic = !isLofiSurfaceCamouflage && meanSat < 0.08 && Math.abs(warmBias) < 0.02;
    const isCoolPurpleRisk = warmBias < -0.02;
    const isIntentionalVividField =
      !isLofiSurfaceCamouflage &&
      !hasNeonClash &&
      Boolean(cf.allowChromaticField) &&
      meanSat >= 0.22 &&
      highFreqClutter < 0.35 &&
      hueEntropy < 1.85 &&
      !isCoolPurpleRisk;
    const slop1Sim = (isCleanAchromatic || isIntentionalVividField)
      ? 0.02
      : gauss(flatBgRatio, a1.flatBgRatio, 0.08) * gauss(colorEntropy, a1.colorEntropy, 0.40) * gauss(lumStd, a1.lumStd, 0.05) * (warmBias < -0.02 ? 1.0 : 0.35);
    const slop2Sim = (isCleanAchromatic || isIntentionalVividField)
      ? 0.0
      : gauss(warmBias, a2.warmBias, 0.045) * gauss(hueEntropy, a2.hueEntropy, 0.30) * gauss(edgeDensity, a2.edgeDensity, 0.08) * gauss(flatBgRatio, a2.flatBgRatio, 0.09);
    const lofiEscapePen = isLofiSurfaceCamouflage ? 6.0 : 0;
    const neonEscapePen = hasNeonClash ? ((slopStats.hasRainbowStrip || slopStats.hasNeonOnDarkSplit) ? 7.0 : 4.0) : 0;
    const escapeBeforeNeon = clamp(25 * (1 - Math.max(slop1Sim * 0.95, slop2Sim * 0.88)) - lofiEscapePen, 0, 25);
    const escape = +clamp(escapeBeforeNeon - neonEscapePen, 0, 25).toFixed(1);
    const rPixelRaw = +(richness + breathing + +chromaBeforeNeon.toFixed(1) + +escapeBeforeNeon.toFixed(1)).toFixed(1);
    const subDed = Math.max(0, rPixelRaw - (richness + breathing + chroma + escape));
    const extraSlopPen = Math.max(0, +(slopBlockPenalty - subDed * 0.5).toFixed(1));
    const totalDrop = Math.min(45, subDed + extraSlopPen);
    const rPixel = +clamp(rPixelRaw - totalDrop, 0, 100).toFixed(1);
    return {
      rPixel,
      rPixelRaw,
      sub: { richness, breathing, chroma, escape },
      slop1RiskPct: +(slop1Sim * 100).toFixed(0),
      slop2RiskPct: +(slop2Sim * 100).toFixed(0),
      microOscillationIndex,
      lofiPatchRatio,
      lofiCamouflageFlag: isLofiSurfaceCamouflage,
      neonClashFlag: hasNeonClash,
      quadrant,
    };
  }

  // Editorial-Showcase Mode (original v4.2 category-aware manifold scoring)
  // Macro-Minimalism & Neutral Swiss Workspace detection (Linear/Stripe/Teenage Engineering/Vercel achromatic craft)
  // Revoke minimalist fast-track bonuses if native-resolution 1:1 patches reveal widespread dithering/grain camouflage.
  const isPureMono = !isLofiSurfaceCamouflage && meanSat < 0.06 && lumStd >= 0.14;
  const isStarkHero = !isLofiSurfaceCamouflage && ((meanSat < 0.06 && (meanLum < 0.18 || meanLum > 0.80)) || (meanLum < 0.14 && colorEntropy < 1.15 && Math.abs(warmBias) < 0.025)) && lumStd >= 0.085 && highFreqClutter >= 0.04 && flatBgRatio >= 0.68;
  const isWarmMinimalPoster = !isLofiSurfaceCamouflage && meanSat < 0.085 && meanLum >= 0.78 && lumStd >= 0.15 && hueEntropy >= 0.70 && highFreqClutter >= 0.10 && flatBgRatio >= 0.68;
  const isNeutralWorkspace = !isLofiSurfaceCamouflage && Boolean(mCfg.neutralAxis) && ((meanSat < 0.06 && (meanLum < 0.24 || meanLum > 0.78)) || (meanLum < 0.16 && colorEntropy < 1.35 && Math.abs(warmBias) < 0.025)) && lumStd >= 0.065 && edgeDensity >= 0.12 && flatBgRatio >= 0.48;
  // Intentional 1-Accent Brand Field & Whisper-Minimal Editorial Plate (deck.gallery Equals/Zapion/F1, brandguidelines.net Mozilla/Vercel/SAMI): high breathing room + crisp figure-ground contrast, excluding muddy low-sat dark-slate SaaS slop
  const isMuddyDarkSaas = meanLum < 0.25 && meanSat < 0.42;
  const isEditorialMinimalPlate = Boolean(mCfg.brandAccentAxis) && !hasNeonClash && meanLum >= 0.72 && flatBgRatio >= 0.74 && lumStd >= 0.075 && edgeDensity >= 0.07 && highFreqClutter <= 0.35 && hueEntropy <= 1.05;
  const isBrandCommittedAccent = isEditorialMinimalPlate || (Boolean(mCfg.brandAccentAxis) && !hasNeonClash && !isMuddyDarkSaas && flatBgRatio >= 0.68 && lumStd >= 0.085 && meanSat >= 0.15 && hueEntropy <= 1.05 && highFreqClutter <= 0.48);
  // Disciplined 1-accent editorial/Swiss plate: never coerce restrained 1-accent editorial layouts into slapping a forced contrasting RGB patch just to farm hueEntropy!
  const isWarmCreamSlopSurface = warmBias > 0.035 && meanLum < 0.90 && meanSat > 0.08 && meanSat < 0.24 && hueEntropy < 0.85;
  const isDisciplinedSingleAccent =
    !isLofiSurfaceCamouflage &&
    !isMuddyDarkSaas &&
    !isWarmCreamSlopSurface &&
    !hasNeonClash &&
    (slopStats?.distinctFlatPrimaryHues ?? 0) <= 1 &&
    ((meanLum >= 0.70 && flatBgRatio >= 0.62) || (meanLum <= 0.22 && flatBgRatio >= 0.65 && Math.abs(warmBias) < 0.03)) &&
    lumStd >= 0.085 &&
    edgeDensity >= 0.06 &&
    highFreqClutter <= 0.36 &&
    hueEntropy >= 0.12 &&
    hueEntropy <= 1.05;

  // 1. Richness & Dynamic Range (0..25)
  const entScore = (isPureMono || isStarkHero || isWarmMinimalPoster || isNeutralWorkspace || isBrandCommittedAccent) ? 12.2 : clamp((colorEntropy - 0.6) / 1.9, 0, 1) * 14;
  const dynScore = (isStarkHero || isWarmMinimalPoster || isNeutralWorkspace || isBrandCommittedAccent) ? Math.max(8.5, clamp((lumStd - 0.08) / 0.22, 0, 1) * 11) : clamp((lumStd - 0.08) / 0.22, 0, 1) * 11;
  const richness = +(entScore + dynScore).toFixed(1);

  // 2. Breathing Room & Anti-Crowding (0..25) — Category-Aware Manifold Center
  const breath = isStarkHero ? 12.5 : gauss(flatBgRatio, mCfg.flatBgRatio[0], mCfg.flatBgRatio[1]) * 14;
  const edgeBal = isStarkHero ? 5.2 : gauss(edgeDensity, mCfg.edgeDensity[0], mCfg.edgeDensity[1]) * 6;
  const clutBal = isStarkHero ? 4.3 : gauss(highFreqClutter, mCfg.highFreqClutter[0], mCfg.highFreqClutter[1]) * 5;
  const breathing = +(breath + edgeBal + clutBal).toFixed(1);

  // 3. Chromatic Authorship / Anti-Single-Hue-Slop & Anti-Neon-Goodhart (0..25)
  let chroma = 0;
  if (isPureMono || isStarkHero || isWarmMinimalPoster || isNeutralWorkspace) {
    chroma = 19.5;
  } else if (isBrandCommittedAccent) {
    chroma = 20.5;
  } else if (isDisciplinedSingleAccent) {
    chroma = 19.0;
  } else {
    const huePts = clamp(hueEntropy / 1.9, 0, 1) * 19;
    const organicPts = mCfg.neutralAxis ? 4.2 : clamp((0.80 - axisLineRatio) / 0.28, 0, 1) * 6;
    const singleHuePenalty = (meanSat > 0.12 && hueEntropy < 0.90) ? (0.90 - hueEntropy) * 7 : 0;
    chroma = clamp(huePts + organicPts - singleHuePenalty, 0, 25);
  }
  const chromaBeforeNeon = chroma;
  if (hasNeonClash) {
    const neonChromaPen = Math.min(
      12.0,
      (slopStats.hasRainbowStrip ? 7.0 : 0) +
      (slopStats.hasNeonOnDarkSplit ? 5.0 : 0) +
      (slopStats.distinctFlatPrimaryHues >= 3 ? 4.0 : (slopStats.distinctFlatPrimaryHues >= 2 && slopStats.flatPrimaryArea >= 0.28 ? 4.0 : 0))
    );
    chroma = clamp(chroma - neonChromaPen, 3.0, 25);
  }
  chroma = +chroma.toFixed(1);

  // 4. Escape from 1st- & 2nd-Order Slop Attractors + Neon Slop Guard (0..25)
  const a1 = ANCHOR.slopAttractors.firstOrder;
  const a2 = ANCHOR.slopAttractors.secondOrder;
  const slop1Sim = (isStarkHero || isBrandCommittedAccent)
    ? 0.06
    : gauss(flatBgRatio, a1.flatBgRatio, 0.08) * gauss(colorEntropy, a1.colorEntropy, 0.40) * gauss(lumStd, a1.lumStd, 0.05);
  const slop2Sim = isBrandCommittedAccent
    ? 0.04
    : gauss(warmBias, a2.warmBias, 0.045) * gauss(hueEntropy, a2.hueEntropy, 0.30) * gauss(edgeDensity, a2.edgeDensity, 0.08) * gauss(flatBgRatio, a2.flatBgRatio, 0.09);

  const lofiEscapePen = isLofiSurfaceCamouflage ? 8.0 : 0;
  const neonEscapePen = hasNeonClash ? ((slopStats.hasRainbowStrip || slopStats.hasNeonOnDarkSplit) ? 8.0 : 5.0) : 0;
  const escapeBeforeNeon = clamp(25 * (1 - Math.max(slop1Sim * 0.95, slop2Sim * 0.88)) - lofiEscapePen, 0, 25);
  const escape = +clamp(escapeBeforeNeon - neonEscapePen, 0, 25).toFixed(1);
  const rPixelRaw = +(richness + breathing + +chromaBeforeNeon.toFixed(1) + +escapeBeforeNeon.toFixed(1)).toFixed(1);
  const subDed = Math.max(0, rPixelRaw - (richness + breathing + chroma + escape));
  const extraSlopPen = Math.max(0, +(slopBlockPenalty - subDed * 0.5).toFixed(1));
  const totalDrop = Math.min(45, subDed + extraSlopPen);
  const rPixel = +clamp(rPixelRaw - totalDrop, 0, 100).toFixed(1);

  return {
    rPixel,
    rPixelRaw,
    sub: { richness, breathing, chroma, escape },
    slop1RiskPct: +(slop1Sim * 100).toFixed(0),
    slop2RiskPct: +(slop2Sim * 100).toFixed(0),
    microOscillationIndex,
    lofiPatchRatio,
    lofiCamouflageFlag: isLofiSurfaceCamouflage,
    neonClashFlag: hasNeonClash,
    quadrant,
  };
}

function standardizedDist10D(fA, fB) {
  const scales = ANCHOR.featureScales || [0.22, 0.08, 0.12, 0.06, 0.65, 0.10, 0.15, 0.16, 0.55, 0.10];
  let sumSq = 0;
  for (let i = 0; i < 10; i++) {
    const sc = scales[i] || 0.15;
    sumSq += ((fA[i] - fB[i]) / sc) ** 2;
  }
  return +Math.sqrt(sumSq).toFixed(3);
}

function readRenderManifest(rendersDir) {
  const manifestPath = path.join(rendersDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) return null;
  const { items } = readJsonClean(manifestPath);
  if (!Array.isArray(items)) throw new Error('Invalid render manifest: expected items array');
  return items;
}

function listRenderCandidates(rendersDir, items = readRenderManifest(rendersDir)) {
  if (items) {
    const images = items.map(({ pngPath }) => {
      // Render writes all primary images in the root, even when an epoch is moved between machines.
      const image = path.join(rendersDir, path.win32.basename(pngPath));
      if (!fs.statSync(image).isFile()) throw new Error('Missing render image: ' + image);
      return image;
    });
    return [...new Set(images)].sort();
  }
  return walkFiles(rendersDir, ['.png', '.jpg', '.jpeg', '.webp']).filter((file) => {
    const rel = path.relative(rendersDir, file).split(path.sep);
    const name = rel.pop();
    return !rel.some((dir) => /^(mobile|motion-strips)$/i.test(dir)) &&
      !/^(sheet|squint|credit-wall|checkpoint-sheet|slop-marking-sheet|slop-sheet)|__(mobile|motion_strip)\.png$/i.test(name);
  });
}

async function cmdScore() {
  const rendersDir = path.resolve(getFlag('--score'));
  const outPath = path.resolve(getFlag('--out'));
  const domPath = getFlag('--dom', null);
  const motionPath = getFlag('--motion', null);
  const scopePath = getFlag('--scope', null);
  const cliManifold = getFlag('--manifold', null) || getFlag('--category', null);
  const cliProfile = getFlag('--profile', null);
  const tasteFlag = getFlag('--taste', null);
  const cwdFlag = getFlag('--cwd', null);
  const refDnaPath = getFlag('--ref-dna', null);
  const slopGateFlag = getFlag('--slop-gate', null);
  const marksFlag = getFlag('--marks', null);
  const domAudit = domPath && fs.existsSync(path.resolve(domPath)) ? readJsonClean(path.resolve(domPath)) : null;
  const motionAudit = motionPath && fs.existsSync(path.resolve(motionPath)) ? readJsonClean(path.resolve(motionPath)) : null;
  const scopeCfg = scopePath && fs.existsSync(path.resolve(scopePath)) ? readJsonClean(path.resolve(scopePath)) : null;
  const refDna = refDnaPath && fs.existsSync(path.resolve(refDnaPath)) ? readJsonClean(path.resolve(refDnaPath)) : null;
  if (slopGateFlag && !fs.existsSync(path.resolve(slopGateFlag))) {
    throw new Error(`Slop-gate report not found: ${path.resolve(slopGateFlag)}`);
  }
  const externalSlopGate = slopGateFlag ? readJsonClean(path.resolve(slopGateFlag)) : null;
  const marksSpec = marksFlag ? parseVisionMarksFile(marksFlag) : null;
  const tasteLoaded = loadTasteProfile(tasteFlag);
  const evalProfile = resolveEvalProfile(scopeCfg, cliProfile, cliManifold);
  const profileCfg = getEvalProfileConfig(evalProfile);
  const adaptiveRubric = resolveAdaptiveRubric(scopeCfg, getFlag('--rubric', null));
  const domById = domAudit ? Object.fromEntries((domAudit.items || []).map((x) => [x.id, x])) : {};
  const motionById = motionAudit ? Object.fromEntries((motionAudit.items || []).map((x) => [x.id, x])) : {};
  const browser = findBrowser();

  const imgs = listRenderCandidates(rendersDir);
  if (!imgs.length) throw new Error(`No render images in ${rendersDir}`);

  const fileMap = {};
  const list = imgs.map((abs, idx) => {
    const route = `/img/${idx}${path.extname(abs)}`;
    fileMap[route] = abs;
    return { idx, name: path.basename(abs), id: path.basename(abs, path.extname(abs)), path: abs, route };
  });

  const workerHtml = `<!doctype html><html><body><script>
    const ITEMS = ${JSON.stringify(list)};
    function load(src){return new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('load '+src));i.src=src;});}
    ${SLOP_DETECTOR_BROWSER_JS}
    (async()=>{
      try {
        const W=160, H=160;
        const c=document.createElement('canvas'); c.width=W; c.height=H;
        const ctx=c.getContext('2d',{willReadFrequently:true});
        const ch=document.createElement('canvas'); ch.width=9; ch.height=8;
        const ctxH=ch.getContext('2d',{willReadFrequently:true});
        const out=[];
        for(const it of ITEMS){
          const im=await load(it.route);
          ctxH.clearRect(0,0,9,8); ctxH.drawImage(im,0,0,9,8);
          const dH=ctxH.getImageData(0,0,9,8).data;
          let dhash='';
          for(let y=0;y<8;y++) for(let x=0;x<8;x++){
            const i1=(y*9+x)*4, i2=(y*9+x+1)*4;
            dhash += (0.299*dH[i1]+0.587*dH[i1+1]+0.114*dH[i1+2]) > (0.299*dH[i2]+0.587*dH[i2+1]+0.114*dH[i2+2]) ? '1' : '0';
          }
          ctx.clearRect(0,0,W,H); ctx.drawImage(im,0,0,W,H);
          const data=ctx.getImageData(0,0,W,H).data;
          const N=W*H, lum=new Float32Array(N);
          let lumSum=0, satSum=0, warmSum=0, chromCount=0;
          const colorBins=new Uint32Array(216), hueBins=new Uint32Array(12);
          for(let i=0;i<N;i++){
            const r=data[i*4]/255, g=data[i*4+1]/255, b=data[i*4+2]/255;
            const y=0.299*r+0.587*g+0.114*b;
            lum[i]=y; lumSum+=y; warmSum+=(r-b);
            const mx=Math.max(r,g,b), mn=Math.min(r,g,b), d=mx-mn;
            const s=mx===0?0:d/mx; satSum+=s;
            colorBins[Math.min(5,Math.floor(r*6))*36 + Math.min(5,Math.floor(g*6))*6 + Math.min(5,Math.floor(b*6))]++;
            if(s>0.18 && mx>0.12 && mn<0.92){
              chromCount++;
              let h=0;
              if(d>0){ if(mx===r) h=((g-b)/d+(g<b?6:0)); else if(mx===g) h=(b-r)/d+2; else h=(r-g)/d+4; }
              hueBins[Math.floor((h/6)*12)%12]++;
            }
          }
          const meanLum=lumSum/N;
          let lumVar=0; for(let i=0;i<N;i++){ const d=lum[i]-meanLum; lumVar+=d*d; }
          const lumStd=Math.sqrt(lumVar/N), meanSat=satSum/N, warmBias=warmSum/N;
          let colorEntropy=0; for(let b=0;b<216;b++) if(colorBins[b]>0){ const p=colorBins[b]/N; colorEntropy-=p*Math.log2(p); }
          let hueEntropy=0; if(chromCount>50) for(let b=0;b<12;b++) if(hueBins[b]>0){ const p=hueBins[b]/chromCount; hueEntropy-=p*Math.log2(p); }
          let edgeSum=0, flatCount=0, strongEdges=0, axisAligned=0;
          for(let y=1;y<H-1;y++) for(let x=1;x<W-1;x++){
            const idx=y*W+x;
            const gx=-lum[idx-W-1]+lum[idx-W+1]-2*lum[idx-1]+2*lum[idx+1]-lum[idx+W-1]+lum[idx+W+1];
            const gy=-lum[idx-W-1]-2*lum[idx-W]-lum[idx-W+1]+lum[idx+W-1]+2*lum[idx+W]+lum[idx+W+1];
            const mag=Math.hypot(gx,gy); edgeSum+=mag;
            if(mag<0.08) flatCount++;
            if(mag>0.35){ strongEdges++; const ax=Math.abs(gx), ay=Math.abs(gy); if(ax>3.2*ay || ay>3.2*ax) axisAligned++; }
          }
          const innerN=(W-2)*(H-2);
          const edgeDensity=edgeSum/innerN, flatBgRatio=flatCount/innerN, axisLineRatio=strongEdges>20?axisAligned/strongEdges:0.5;
          let busy=0, totalB=0;
          for(let by=0;by<H;by+=8) for(let bx=0;bx<W;bx+=8){
            let bm=0; for(let yy=0;yy<8;yy++) for(let xx=0;xx<8;xx++) bm+=lum[(by+yy)*W+(bx+xx)]; bm/=64;
            let bv=0; for(let yy=0;yy<8;yy++) for(let xx=0;xx<8;xx++){ const d=lum[(by+yy)*W+(bx+xx)]-bm; bv+=d*d; }
            if(Math.sqrt(bv/64)>0.11) busy++; totalB++;
          }
          // Native 1:1 3x3 patch micro-oscillation check (distinguishes genuine clean monochrome from surface-wide 1-bit dithering/grain camouflage, while sparing localized marks like a small RNG hash logo)
          const pW=Math.max(8,Math.min(96,im.naturalWidth||96)), pH=Math.max(8,Math.min(96,im.naturalHeight||96));
          const cp=document.createElement('canvas'); cp.width=pW; cp.height=pH;
          const ctxP=cp.getContext('2d',{willReadFrequently:true});
          const anchors=[0.2,0.5,0.8];
          let oscSum=0, noisyPatches=0, patchCount=0;
          for(const ay of anchors) for(const ax of anchors){
            const sx=Math.max(0,Math.min((im.naturalWidth||pW)-pW,Math.round((im.naturalWidth||pW)*ax-pW/2)));
            const sy=Math.max(0,Math.min((im.naturalHeight||pH)-pH,Math.round((im.naturalHeight||pH)*ay-pH/2)));
            ctxP.clearRect(0,0,pW,pH); ctxP.drawImage(im,sx,sy,pW,pH,0,0,pW,pH);
            const pd=ctxP.getImageData(0,0,pW,pH).data;
            const pLum=new Float32Array(pW*pH);
            for(let k=0;k<pW*pH;k++) pLum[k]=(0.299*pd[k*4]+0.587*pd[k*4+1]+0.114*pd[k*4+2])/255;
            let alt=0, tot=0;
            for(let py=0;py<pH;py++){
              const row=py*pW;
              for(let px=1;px<pW-1;px++){
                const d1=pLum[row+px]-pLum[row+px-1], d2=pLum[row+px+1]-pLum[row+px];
                tot++;
                if(Math.abs(d1)>=0.06 && Math.abs(d2)>=0.06 && d1*d2<0) alt++;
              }
            }
            for(let px=0;px<pW;px++){
              for(let py=1;py<pH-1;py++){
                const d1=pLum[py*pW+px]-pLum[(py-1)*pW+px], d2=pLum[(py+1)*pW+px]-pLum[py*pW+px];
                tot++;
                if(Math.abs(d1)>=0.06 && Math.abs(d2)>=0.06 && d1*d2<0) alt++;
              }
            }
            const pOsc=tot>0?alt/tot:0;
            oscSum+=pOsc;
            if(pOsc>=0.12) noisyPatches++;
            patchCount++;
          }
          const slopDet = detectSlopBlocksOnCanvas(im);
          out.push({
            idx: it.idx, dhash, width: im.naturalWidth, height: im.naturalHeight,
            microOscillationIndex: +(oscSum/Math.max(1,patchCount)).toFixed(4),
            lofiPatchRatio: +(noisyPatches/Math.max(1,patchCount)).toFixed(3),
            autoBlocks: slopDet.autoBlocks,
            templateSandwich: slopDet.templateSandwich,
            slopStats: slopDet.slopStats,
            features: [+meanLum.toFixed(4),+lumStd.toFixed(4),+meanSat.toFixed(4),+warmBias.toFixed(4),+colorEntropy.toFixed(4),+edgeDensity.toFixed(4),+axisLineRatio.toFixed(4),+flatBgRatio.toFixed(4),+hueEntropy.toFixed(4),+(busy/totalB).toFixed(4)]
          });
        }
        await fetch('/done',{method:'POST',body:JSON.stringify(out)});
      } catch(e){ await fetch('/fail',{method:'POST',body:String(e&&e.stack||e)}); }
    })();
  </script></body></html>`;

  const raw = await runChromeCanvasJob(browser, workerHtml, fileMap, 60000);
  const D = 10;
  const hamming = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) d++; return d; };

  const allowLoFiSurface = Boolean(
    scopeCfg?.scopeBudget?.allowLoFiSurface ||
    scopeCfg?.allowLoFiSurface ||
    (tasteLoaded.exists && tasteProfileAllowsLoFi(tasteLoaded.data, evalProfile))
  );
  const autoSlopBatch = finalizeBatchSlopAnalysis(raw, list, marksSpec, evalProfile);
  const autoSlopById = Object.fromEntries((autoSlopBatch.items || []).map((x) => [x.id, x]));
  const extSlopById = {};
  if (externalSlopGate && Array.isArray(externalSlopGate.items)) {
    for (const si of externalSlopGate.items) {
      if (si?.id) extSlopById[si.id] = si;
      if (si?.name) extSlopById[si.name] = si;
    }
  }
  const scored = raw.map((r) => {
    const meta = list[r.idx];
    const domRec = domById[meta.id] || null;
    const manifoldUsed = resolveManifoldKey(domRec, scopeCfg, cliManifold);
    const slopRec = extSlopById[meta.id] || extSlopById[meta.name] || autoSlopById[meta.id] || null;
    const s = scoreArtifact10D(
      r.features,
      manifoldUsed,
      evalProfile,
      {
        microOscillationIndex: r.microOscillationIndex,
        lofiPatchRatio: r.lofiPatchRatio,
        allowLoFiSurface,
        slopStats: slopRec?.slopStats || r.slopStats || null,
        slopBlockPenalty: slopRec?.slopBlockPenalty || 0,
      },
      adaptiveRubric
    );
    const detectedTopology = domRec ? domRec.detectedTopology || null : null;
    const tasteEval = tasteLoaded.exists
      ? scoreTasteAffinity(r.features, s.quadrant, detectedTopology, tasteLoaded.data, evalProfile)
      : { affinity: 0, priorBonus: 0, confidence: 0, distLiked10D: null, distRejected10D: null };
    return {
      ...meta,
      width: r.width,
      height: r.height,
      dhash: r.dhash,
      features: r.features,
      evalProfile,
      manifoldUsed,
      detectedTopology,
      ...s,
      slopGatePass: slopRec ? Boolean(slopRec.slopGatePass) : true,
      slopBlockPenalty: slopRec ? Number(slopRec.slopBlockPenalty || 0) : 0,
      slopBlockCounts: slopRec?.counts || summarizeSlopBlocks([]),
      slopBlocks: slopRec?.blocks || [],
      slopStats: slopRec?.slopStats || r.slopStats || null,
      tasteAffinity: tasteEval.affinity,
      tastePriorBonus: tasteEval.priorBonus,
      tasteConfidence: tasteEval.confidence,
    };
  });

  // Deduplication check
  const kept = [], duplicates = [];
  for (const it of scored) {
    const dup = kept.find((k) => hamming(k.dhash, it.dhash) <= 9);
    if (dup) duplicates.push({ name: it.name, duplicateOf: dup.name });
    else kept.push(it);
  }

  // Standardized 10D pairwise diversity + per-item novelty bonus
  const mean = Array(D).fill(0), std = Array(D).fill(0);
  for (const it of scored) for (let d = 0; d < D; d++) mean[d] += it.features[d] / scored.length;
  for (const it of scored) for (let d = 0; d < D; d++) std[d] += (it.features[d] - mean[d]) ** 2 / scored.length;
  for (let d = 0; d < D; d++) std[d] = Math.sqrt(std[d]) || 1;
  const Z = scored.map((it) => it.features.map((v, d) => (v - mean[d]) / std[d]));

  let pairSum = 0, pairCnt = 0;
  for (let a = 0; a < Z.length; a++) {
    for (let b = a + 1; b < Z.length; b++) {
      pairSum += Math.hypot(...Z[a].map((v, d) => v - Z[b][d]));
      pairCnt++;
    }
  }
  const pairwise10D = pairCnt ? +(pairSum / pairCnt).toFixed(3) : 0;

  // Cross-run 10D winner-dna cooldown vectors (exclude current run folder)
  const inferredRoot = cwdFlag ? path.resolve(cwdFlag) : path.resolve(rendersDir, '..', '..', '..');
  const cooldownData = scanCooldownStyles(inferredRoot);
  const currentSlug = path.basename(path.resolve(rendersDir, '..', '..'));
  const priorWinners = (cooldownData.winnerDnaVectors || []).filter((w) => w.slug !== currentSlug && Array.isArray(w.features) && w.features.length === 10);
  const cdThresh = ANCHOR.cooldownVectorThreshold10D || 1.35;

  // Per-item intrinsic curiosity / novelty + DOM craft fusion + cross-run cooldown check
  scored.forEach((it, idx) => {
    const distToMean = Math.hypot(...Z[idx]);
    let novelty = clamp((distToMean / 4.2) * 100, 0, 100);
    let minWinnerDist10D = null;
    let closestPriorWinner = null;
    for (const pw of priorWinners) {
      const dist = standardizedDist10D(it.features, pw.features);
      if (minWinnerDist10D === null || dist < minWinnerDist10D) {
        minWinnerDist10D = dist;
        closestPriorWinner = `${pw.slug}/${pw.bestId}`;
      }
    }
    const cooldownPenalty = minWinnerDist10D !== null && minWinnerDist10D < cdThresh ? +((cdThresh - minWinnerDist10D) * 18).toFixed(1) : 0;
    novelty = clamp(novelty - cooldownPenalty, 0, 100);

    const domRec = domById[it.id] || null;
    const motRec = motionById[it.id] || null;
    it.rDomCraft = domRec ? domRec.rDomCraft : null;
    it.rMotionCraft = motRec ? motRec.rMotionCraft : null;
    it.domFloorPass = (domRec ? domRec.domFloorPass : true) && (motRec ? motRec.motionFloorPass !== false : true);
    const cw = profileCfg.craftWeights || { pixel: 0.65, dom: 0.35, motion: 0.20 };
    if (domRec && motRec) {
      const mW = cw.motion ?? 0.20;
      const rem = 1 - mW;
      const pW = rem * (cw.pixel ?? 0.65);
      const dW = rem * (cw.dom ?? 0.35);
      it.rCraftComposite = +(pW * it.rPixel + dW * domRec.rDomCraft + mW * motRec.rMotionCraft).toFixed(1);
    } else if (domRec) {
      it.rCraftComposite = +((cw.pixel ?? 0.65) * it.rPixel + (cw.dom ?? 0.35) * domRec.rDomCraft).toFixed(1);
    } else if (motRec) {
      it.rCraftComposite = +(0.70 * it.rPixel + 0.30 * motRec.rMotionCraft).toFixed(1);
    } else {
      it.rCraftComposite = it.rPixel;
    }
    it.rNovelty = +novelty.toFixed(1);
    it.minWinnerDist10D = minWinnerDist10D;
    it.closestPriorWinner = closestPriorWinner;
    it.cooldownPenalty = cooldownPenalty;
    if (refDna && Array.isArray(refDna.features10D?.vector) && refDna.features10D.vector.length === 10) {
      const refDist = standardizedDist10D(it.features, refDna.features10D.vector);
      const refMode = refDna.mode || 'inspire';
      const minSafe = Number(refDna.antiCloneGuard?.minDist10D ?? 1.35);
      let refAlignment = 'sweet-spot';
      if (refMode === 'avoid') {
        refAlignment = refDist < minSafe ? 'avoid-too-close' : 'avoid-pass';
      } else {
        if (refDist < minSafe * 0.78) refAlignment = 'clone-warning';
        else if (refDist > 4.2) refAlignment = 'diverged';
      }
      it.refDist10D = refDist;
      it.refAlignment = refAlignment;
    }
    it.isDuplicate = duplicates.some((d) => d.name === it.name);
  });

  // Batch Tail-Escape Score (0..100) + Missing Quadrants Curiosity Gradient
  const meanHueEnt = scored.reduce((s, i) => s + i.features[8], 0) / scored.length;
  const stdOf = (arr) => { const m = arr.reduce((a, b) => a + b, 0) / arr.length; return Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / arr.length); };
  const lumStdAcross = stdOf(scored.map((i) => i.features[0]));
  const warmStdAcross = stdOf(scored.map((i) => i.features[3]));
  const passRate = scored.filter((i) => i.rPixel >= 65).length / scored.length;

  const spreadPts = clamp((pairwise10D - 2.8) / 1.9, 0, 1) * 35;
  const huePts = profileCfg.preferCalmAchromatic
    ? 22.0
    : clamp((meanHueEnt - 0.55) / 0.95, 0, 1) * 25;
  const terrPts = profileCfg.preferCalmAchromatic
    ? clamp((lumStdAcross / 0.20) * 15 + (scored.filter((i) => i.domFloorPass).length / scored.length) * 8, 0, 23)
    : clamp((lumStdAcross / 0.26) * 12 + (warmStdAcross / 0.09) * 8, 0, 20);
  const qualPts = (profileCfg.pixelGuardrailOnly
    ? scored.filter((i) => i.rCraftComposite >= 75 && i.domFloorPass).length / scored.length
    : passRate) * 20;
  const pixelTailEscape = +clamp(spreadPts + huePts + terrPts + qualPts, 0, 100).toFixed(1);
  const hasTopologySignal = Boolean(domAudit && typeof domAudit.epochTopologyDiversity === 'number' && scored.length >= 2);
  const epochTopologyDiversity = hasTopologySignal ? domAudit.epochTopologyDiversity : null;
  const topoWeight = profileCfg.requireTopologyDivergence ? (ANCHOR.topologyDefaults?.tailEscapeTopologyWeight ?? 0.25) : 0;
  const tailEscapeScore = hasTopologySignal && topoWeight > 0
    ? +((1 - topoWeight) * pixelTailEscape + topoWeight * (epochTopologyDiversity * 100)).toFixed(1)
    : pixelTailEscape;

  const quadrants = {};
  for (const it of scored) quadrants[it.quadrant] = (quadrants[it.quadrant] || 0) + 1;
  const topologies = {};
  for (const it of scored) if (it.detectedTopology) topologies[it.detectedTopology] = (topologies[it.detectedTopology] || 0) + 1;
  const targetQuads = profileCfg.preferCalmAchromatic
    ? ['stark-monochrome-light', 'stark-monochrome-dark']
    : ['photographic-multi-hue', 'vivid-chromatic', 'stark-monochrome-light', 'stark-monochrome-dark'];
  const missingQuadrants = targetQuads.filter((q) => (quadrants[q] || 0) / scored.length < 0.12);
  if ((quadrants['warm-single-hue-risk'] || 0) / scored.length > 0.30) {
    missingQuadrants.unshift('ESCAPE-WARM-SINGLE-HUE-SLOP (too many cream/vermilion/amber artifacts!)');
  }
  if (profileCfg.requireTopologyDivergence && (topologies['editorial-split'] || 0) >= 2 && (topologies['editorial-split'] || 0) / scored.length > 0.5) {
    missingQuadrants.unshift('ESCAPE-2COL-SPLIT-GRAVITY (diversify beyond editorial-split into interleave/poster/showcase/workspace!)');
  }

  const report = {
    schemaVersion: 'gestalt-score-v4.5',
    evalProfile,
    tasteProfileApplied: Boolean(tasteLoaded.exists && (tasteLoaded.data.profiles?.[evalProfile]?.choices || 0) > 0),
    count: scored.length,
    uniqueCount: kept.length,
    duplicateCount: duplicates.length,
    avgRPixel: +(scored.reduce((s, i) => s + i.rPixel, 0) / scored.length).toFixed(1),
    avgRDomCraft: domAudit ? domAudit.avgRDomCraft : null,
    avgRCraftComposite: +(scored.reduce((s, i) => s + i.rCraftComposite, 0) / scored.length).toFixed(1),
    pixelTailEscape,
    epochTopologyDiversity,
    tailEscapeScore,
    needsMoreDivergence: tailEscapeScore < ANCHOR.convergence.minTailEscape,
    pairwiseDiversity10D: pairwise10D,
    meanHueEntropy: +meanHueEnt.toFixed(3),
    quadrants,
    topologies,
    missingQuadrants,
    duplicates,
    slopGatePass: scored.every((i) => i.slopGatePass !== false),
    slopGateSummary: {
      ...summarizeSlopBlocks(scored.flatMap((i) => i.slopBlocks || [])),
      failedImageCount: scored.filter((i) => i.slopGatePass === false).length,
      avgSlopBlockPenalty: +(scored.reduce((s, i) => s + (i.slopBlockPenalty || 0), 0) / Math.max(1, scored.length)).toFixed(1),
    },
    refDna: refDna
      ? {
          source: refDna.source,
          mode: refDna.mode || 'inspire',
          quadrant: refDna.quadrant,
          avgRefDist10D: +(scored.reduce((s, i) => s + (i.refDist10D ?? 0), 0) / scored.length).toFixed(3),
          cloneWarnings: scored.filter((i) => i.refAlignment === 'clone-warning').map((i) => i.id),
          sweetSpotCount: scored.filter((i) => i.refAlignment === 'sweet-spot' || i.refAlignment === 'avoid-pass').length,
        }
      : null,
    items: scored,
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  const topoSummary = epochTopologyDiversity !== null ? ` | TopoDiv=${Math.round(epochTopologyDiversity * 100)}%` : '';
  console.log(
    `[SCORE] ${scored.length} img(s) (${kept.length} unique) | Avg R_pixel=${report.avgRPixel}/100 | Tail-Escape=${tailEscapeScore}/100${topoSummary} (${report.needsMoreDivergence ? 'NEEDS MORE DIVERGENCE' : 'PASS'}) | HueEnt=${report.meanHueEntropy} | Missing=${JSON.stringify(missingQuadrants)}`
  );
}

// ---------------------------------------------------------------------------
// 4. --advantage: Tri-Axis Calibrated Reward + Style Dropper DOM Organ Tokens + Human Judge Mode
// ---------------------------------------------------------------------------
async function extractDomOrganTokens(browser, variantsDir, organRequests) {
  if (!variantsDir || !fs.existsSync(variantsDir) || !organRequests.length) return {};
  const targets = prepareVariantTargets(variantsDir, []);
  const routeById = {};
  for (const t of targets) {
    routeById[t.id] = t.url ? t.url : `/variants/${t.relPath}`;
  }
  const validReqs = organRequests.filter((r) => routeById[r.variantId]).map((r) => ({ ...r, route: routeById[r.variantId] }));
  if (!validReqs.length) return {};

  const workerHtml = `<!doctype html><html><body style="margin:0;background:#111"><script>
    const REQS = ${JSON.stringify(validReqs)};
    function sampleOrgan(win, box2d) {
      const doc = win.document;
      const vw = 1440, vh = 900;
      const [y1, x1, y2, x2] = box2d || [120, 80, 520, 620];
      const cx = Math.max(20, Math.min(vw - 20, Math.round(((x1 + x2) / 2000) * vw)));
      const cy = Math.max(20, Math.min(vh - 20, Math.round(((y1 + y2) / 2000) * vh)));
      let target = doc.elementFromPoint(cx, cy) || doc.querySelector('h1, section, main') || doc.body;
      let container = target;
      while (container && container !== doc.body && !['SECTION', 'ARTICLE', 'HEADER', 'MAIN', 'DIV'].includes(container.tagName)) {
        container = container.parentElement;
      }
      container = container || target;
      const headEl = container.querySelector('h1, h2, h3') || doc.querySelector('h1, h2') || target;
      const bodyEl = container.querySelector('p, li') || doc.querySelector('p') || target;
      const ctaEl = container.querySelector('button, a') || doc.querySelector('button, a');
      const csC = win.getComputedStyle(container);
      const csH = win.getComputedStyle(headEl);
      const csB = win.getComputedStyle(bodyEl);
      const csBtn = ctaEl ? win.getComputedStyle(ctaEl) : null;
      let resolvedBg = csC.backgroundColor;
      let walkEl = container;
      while (walkEl && (resolvedBg === 'rgba(0, 0, 0, 0)' || resolvedBg === 'transparent')) {
        walkEl = walkEl.parentElement;
        if (walkEl) resolvedBg = win.getComputedStyle(walkEl).backgroundColor;
      }
      if (!resolvedBg || resolvedBg === 'rgba(0, 0, 0, 0)') resolvedBg = 'rgb(255, 255, 255)';
      return {
        sampledTag: container.tagName.toLowerCase(),
        displayFont: csH.fontFamily.split(',')[0].replace(/["']/g, '').trim(),
        displaySize: csH.fontSize,
        displayWeight: csH.fontWeight,
        displayTracking: csH.letterSpacing,
        displayLineHeight: csH.lineHeight,
        bodySize: csB.fontSize,
        inkColor: csH.color,
        surfaceBg: resolvedBg,
        containerPadding: csC.padding,
        containerGap: csC.gap,
        borderRadius: csC.borderRadius,
        ctaBg: csBtn ? csBtn.backgroundColor : null,
        ctaRadius: csBtn ? csBtn.borderRadius : null
      };
    }
    function runOne(req) {
      return new Promise((resolve) => {
        const f = document.createElement('iframe');
        f.style.cssText = 'border:0;position:fixed;left:0;top:0;width:1440px;height:900px;';
        f.width = '1440'; f.height = '900';
        const timer = setTimeout(() => { f.remove(); resolve(null); }, 10000);
        f.onload = () => {
          setTimeout(() => {
            clearTimeout(timer);
            try {
              const tok = sampleOrgan(f.contentWindow, req.box_2d);
              f.remove();
              resolve({ key: req.key, tokens: tok });
            } catch { f.remove(); resolve(null); }
          }, 250);
        };
        f.src = req.route;
        document.body.appendChild(f);
      });
    }
    (async () => {
      try {
        const out = {};
        for (const r of REQS) {
          const hit = await runOne(r);
          if (hit && hit.tokens) out[hit.key] = hit.tokens;
        }
        await fetch('/__done', { method: 'POST', body: JSON.stringify(out) });
      } catch (e) {
        await fetch('/__fail', { method: 'POST', body: String(e) });
      }
    })();
  </script></body></html>`;

  try {
    return await runChromeDomServerJob(browser, variantsDir, workerHtml, {}, 45000);
  } catch {
    return {};
  }
}

function boxIoU(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length < 4 || b.length < 4) return 0;
  const [ay1, ax1, ay2, ax2] = a;
  const [by1, bx1, by2, bx2] = b;
  const ix1 = Math.max(ax1, bx1), iy1 = Math.max(ay1, by1);
  const ix2 = Math.min(ax2, bx2), iy2 = Math.min(ay2, by2);
  const iw = Math.max(0, ix2 - ix1), ih = Math.max(0, iy2 - iy1);
  const inter = iw * ih;
  if (inter <= 0) return 0;
  const areaA = Math.max(1, (ax2 - ax1) * (ay2 - ay1));
  const areaB = Math.max(1, (bx2 - bx1) * (by2 - by1));
  return inter / (areaA + areaB - inter);
}

function mergeJuryBoxes(boxEntries) {
  const clusters = [];
  for (const entry of boxEntries) {
    const hit = clusters.find((c) => boxIoU(c.box_2d, entry.box_2d) >= 0.38);
    if (hit) {
      hit.votes += 1;
      hit.trustSum = +(hit.trustSum + entry.weight).toFixed(3);
      if (!hit.criticModels.includes(entry.criticModel)) hit.criticModels.push(entry.criticModel);
      hit.box_2d = hit.box_2d.map((v, idx) => Math.round((v * (hit.votes - 1) + entry.box_2d[idx]) / hit.votes));
    } else {
      clusters.push({
        ...entry.box,
        box_2d: [...entry.box_2d],
        votes: 1,
        trustSum: +entry.weight.toFixed(3),
        criticModels: [entry.criticModel],
      });
    }
  }
  return clusters.sort((a, b) => b.trustSum - a.trustSum);
}

// Each critic must cast exactly one explicit floor vote for every expected image.
function indexEvaluations(expected, entries, context) {
  const identifiers = new Map();
  for (const keys of expected) {
    const id = keys[0];
    // The lineup's own names take precedence over an original image with the same name.
    for (const [priority, key] of keys.entries()) {
      if (typeof key !== 'string') continue;
      const prior = identifiers.get(key);
      if (!prior || priority < prior.priority) identifiers.set(key, { id, priority });
      else if (priority === prior.priority && id !== prior.id) prior.id = null;
    }
  }
  const votes = new Map();
  for (const [key, vote] of entries) {
    const id = identifiers.get(key)?.id;
    if (!id) throw new Error(`${context}: unknown or ambiguous image "${key}"`);
    if (votes.has(id)) throw new Error(`${context}: duplicate evaluation for ${id}`);
    if (typeof vote?.floor_pass !== 'boolean') {
      throw new Error(`${context}: floor_pass for ${id} must be a JSON boolean`);
    }
    votes.set(id, vote);
  }
  const missing = expected.map(([id]) => id).filter((id) => !votes.has(id));
  if (missing.length) throw new Error(`${context}: missing evaluations for ${missing.join(', ')}`);
  return votes;
}

async function cmdAdvantage() {
  const scorePath = path.resolve(getFlag('--advantage'));
  const criticPaths = [...getMultiValues('--critic'), ...getMultiValues('--critics')].map((p) => path.resolve(p));
  if (!criticPaths.length && (argv.includes('--critic') || argv.includes('--critics'))) {
    throw new Error('--critic/--critics requires a critic file');
  }
  const domFlag = getFlag('--dom', null);
  const motionFlag = getFlag('--motion', null);
  const variantsFlag = getFlag('--variants', null);
  const rendersDir = path.resolve(getFlag('--renders'));
  const outDir = path.resolve(getFlag('--out'));
  const historyPath = getFlag('--history', null);
  const feedbackFlag = getFlag('--feedback', null);
  const scopeFlag = getFlag('--scope', null);
  const cliProfile = getFlag('--profile', null);
  const tasteFlag = getFlag('--taste', null);
  const slopGateFlag = getFlag('--slop-gate', null);
  if (slopGateFlag && !fs.existsSync(path.resolve(slopGateFlag))) {
    throw new Error(`Slop-gate report not found: ${path.resolve(slopGateFlag)}`);
  }
  const externalSlopGate = slopGateFlag ? readJsonClean(path.resolve(slopGateFlag)) : null;
  const extSlopById = {};
  if (externalSlopGate && Array.isArray(externalSlopGate.items)) {
    for (const si of externalSlopGate.items) {
      if (si?.id) extSlopById[si.id] = si;
      if (si?.name) extSlopById[si.name] = si;
    }
  }
  const studioFeedback = feedbackFlag && fs.existsSync(path.resolve(feedbackFlag)) ? readJsonClean(path.resolve(feedbackFlag)) : null;
  const scopeCfg = scopeFlag && fs.existsSync(path.resolve(scopeFlag)) ? readJsonClean(path.resolve(scopeFlag)) : null;
  const tasteLoaded = loadTasteProfile(tasteFlag);
  const epoch = Number(getFlag('--epoch', '0'));
  const browser = findBrowser();

  const scoreData = readJsonClean(scorePath);
  const evalProfile = resolveEvalProfile(scopeCfg, cliProfile || scoreData.evalProfile || null);
  const profileCfg = getEvalProfileConfig(evalProfile);
  const adaptiveRubric = resolveAdaptiveRubric(scopeCfg, getFlag('--rubric', null));
  const v48Def = ANCHOR.v48RubricDefaults || {
    adaptiveRewardWeightsByProfile: {
      'editorial-showcase': { craft: 0.30, tail: 0.15, critic: 0.55 },
      'product-ui': { craft: 0.35, tail: 0.10, critic: 0.55 },
      'system-polish': { craft: 0.50, tail: 0.05, critic: 0.45 },
    },
    criticFormulaV48: { visceral: 0.30, uxFramework: 0.25, domainCraft: 0.15, rubric: 0.10, antiSlopOrBoredom: 0.20 },
    criticFormulaV48NoDomain: { visceral: 0.35, uxFramework: 0.25, rubric: 0.20, antiSlopOrBoredom: 0.20 },
    criticFormulaAdaptiveFallback: { rubric: 0.65, antiSlop: 0.35 },
    boredomSlopWeight: 0.85,
  };
  const domData = domFlag && fs.existsSync(path.resolve(domFlag)) ? readJsonClean(path.resolve(domFlag)) : null;
  const motionData = motionFlag && fs.existsSync(path.resolve(motionFlag)) ? readJsonClean(path.resolve(motionFlag)) : null;
  const domById = domData ? Object.fromEntries((domData.items || []).map((x) => [x.id, x])) : {};
  const motionById = motionData ? Object.fromEntries((motionData.items || []).map((x) => [x.id, x])) : {};
  const variantsDir = variantsFlag ? path.resolve(variantsFlag) : null;

  // Multi-Critic Ensemble Jury + Human-Anchor Auto-Trust Weighting (v4.1)
  const anchorBaseline = ANCHOR.anchorSlopBaseline ?? 12.0;
  const expectedVotes = scoreData.items.map((item) => [item.name, item.id]);
  const juryPanel = criticPaths.map((cp, idx) => {
    const cData = readJsonClean(cp);
    const model = cData.critic_model || path.basename(cp, '.json') || `critic-${idx + 1}`;
    const anchors = cData.humanAnchors || [];
    const evals = cData.evaluations;
    if (!Array.isArray(evals)) throw new Error(`${cp}: expected an evaluations array`);
    const votes = indexEvaluations(expectedVotes, evals.map((ev) => [ev?.source ?? ev?.id, ev]), cp);
    const parsedAnchors = anchors.map((a, aIdx) => {
      if (a && a.floor_pass !== undefined && typeof a.floor_pass !== 'boolean') {
        throw new Error(`${cp}: humanAnchors[${aIdx}].floor_pass must be a JSON boolean`);
      }
      return {
        raw: a,
        slop: requireFiniteScore(a?.slop_reading, anchorBaseline, `${cp}: humanAnchors[${aIdx}].slop_reading`),
        rubric: requireFiniteScore(a?.rubric_score, 75, `${cp}: humanAnchors[${aIdx}].rubric_score`),
      };
    });
    const parsedEvalSlops = evals.map((e, eIdx) =>
      requireFiniteScore(e?.slop_reading, 50, `${cp}: evaluations[${eIdx}].slop_reading`)
    );
    const hAvgSlop = parsedAnchors.length
      ? +(parsedAnchors.reduce((s, a) => s + a.slop, 0) / parsedAnchors.length).toFixed(1)
      : null;
    const hAvgRubric = parsedAnchors.length
      ? +(parsedAnchors.reduce((s, a) => s + a.rubric, 0) / parsedAnchors.length).toFixed(1)
      : null;
    const cAvgSlop = parsedEvalSlops.length
      ? +(parsedEvalSlops.reduce((s, v) => s + v, 0) / parsedEvalSlops.length).toFixed(1)
      : null;
    const sShift = hAvgSlop !== null ? +(hAvgSlop - anchorBaseline).toFixed(1) : 0;
    const hRecall = parsedAnchors.length
      ? +(
          parsedAnchors.filter(
            (a) =>
              String(a.raw?.ai_vs_human_guess || '').toLowerCase().includes('human') ||
              (a.slop <= 25 && a.rubric >= 70)
          ).length / parsedAnchors.length
        ).toFixed(2)
      : null;

    let rawTrust = 0.60;
    const isHumanJudge = model === 'human-designer' || /^human[-_]/i.test(model);
    if (isHumanJudge) {
      rawTrust = 1.65;
    } else if (anchors.length > 0) {
      const sepBonus = cAvgSlop !== null ? clamp((cAvgSlop - hAvgSlop) / 35, -0.30, 0.35) : 0;
      const anchorSlopPen = Math.max(0, (hAvgSlop - 32) / 85);
      rawTrust = +clamp(0.25 + 0.38 * (hRecall ?? 0.5) + 0.25 * ((hAvgRubric ?? 75) / 100) + sepBonus - anchorSlopPen, 0.12, 1.25).toFixed(3);
    }

    return {
      model,
      file: path.basename(cp),
      isHumanJudge,
      humanAnchorCount: anchors.length,
      humanAvgSlop: hAvgSlop,
      humanAvgRubric: hAvgRubric,
      candidateAvgSlop: cAvgSlop,
      slopShift: sShift,
      humanRecallRate: hRecall,
      rawTrust,
      weight: 0,
      votes,
    };
  });

  const totalTrust = juryPanel.reduce((s, j) => s + j.rawTrust, 0) || 1;
  for (const j of juryPanel) j.weight = +(j.rawTrust / totalTrust).toFixed(3);

  const criticData = juryPanel.length > 0 ? juryPanel[0] : null;
  const humanAvgSlop = juryPanel.some((j) => j.humanAvgSlop !== null)
    ? +(
        juryPanel.filter((j) => j.humanAvgSlop !== null).reduce((s, j) => s + j.humanAvgSlop * j.weight, 0) /
        (juryPanel.filter((j) => j.humanAvgSlop !== null).reduce((s, j) => s + j.weight, 0) || 1)
      ).toFixed(1)
    : null;
  const slopShift = juryPanel.length
    ? +(juryPanel.reduce((s, j) => s + j.slopShift * j.weight, 0)).toFixed(1)
    : 0;
  const criticHumanRecallRate = juryPanel.some((j) => j.humanRecallRate !== null)
    ? +(
        juryPanel.filter((j) => j.humanRecallRate !== null).reduce((s, j) => s + j.humanRecallRate * j.weight, 0) /
        (juryPanel.filter((j) => j.humanRecallRate !== null).reduce((s, j) => s + j.weight, 0) || 1)
      ).toFixed(2)
    : null;

  const judgeMode =
    juryPanel.length > 1
      ? `ensemble-jury-${juryPanel.length}x`
      : juryPanel.length === 1
      ? juryPanel[0].isHumanJudge
        ? 'human-judge'
        : 'calibrated-ai-critic'
      : 'deterministic-human-prep';

  const merged = scoreData.items.map((it) => {
    const domRec = domById[it.id] || null;
    const motRec = motionById[it.id] || null;
    const domFloorPass =
      (domRec ? Boolean(domRec.domFloorPass) : it.domFloorPass !== false) &&
      (motRec ? motRec.motionFloorPass !== false : true);
    const rDomCraft = domRec ? domRec.rDomCraft : typeof it.rDomCraft === 'number' ? it.rDomCraft : null;
    const rMotionCraft = motRec ? motRec.rMotionCraft : typeof it.rMotionCraft === 'number' ? it.rMotionCraft : null;

    const cw = profileCfg.craftWeights || { pixel: 0.65, dom: 0.35, motion: 0.20 };
    const defaultRw = profileCfg.rewardWeights || { craft: 0.35, tail: 0.25, critic: 0.40 };
    const adaptiveRw =
      (v48Def.adaptiveRewardWeightsByProfile && v48Def.adaptiveRewardWeightsByProfile[evalProfile]) ||
      v48Def.adaptiveRewardWeights ||
      defaultRw;
    let rCraftComposite = it.rPixel;
    if (rDomCraft !== null && rMotionCraft !== null) {
      const mW = cw.motion ?? 0.20;
      const rem = 1 - mW;
      rCraftComposite = +(rem * (cw.pixel ?? 0.65) * it.rPixel + rem * (cw.dom ?? 0.35) * rDomCraft + mW * rMotionCraft).toFixed(1);
    } else if (rDomCraft !== null) {
      rCraftComposite = +((cw.pixel ?? 0.65) * it.rPixel + (cw.dom ?? 0.35) * rDomCraft).toFixed(1);
    } else if (rMotionCraft !== null) {
      rCraftComposite = +(0.70 * it.rPixel + 0.30 * rMotionCraft).toFixed(1);
    }
    const rTailItem = +(0.6 * scoreData.tailEscapeScore + 0.4 * it.rNovelty).toFixed(1);

    const activeVotes = [];
    for (const j of juryPanel) {
      const ev = j.votes.get(it.name);
      const rawSlop = requireFiniteScore(ev.slop_reading, 50, `${j.file}: ${it.name} slop_reading`);
      const calSlop = +clamp(rawSlop - j.slopShift, 0, 100).toFixed(1);
      const rub = requireFiniteScore(ev.rubric_score, 50, `${j.file}: ${it.name} rubric_score`);
      const visceral = parseFiniteScore(ev.visceral_score);
      const uxFw = parseFiniteScore(ev.ux_framework_score);
      const domainCraft = parseFiniteScore(ev.domain_craft_score);
      const boredom = parseFiniteScore(ev.boredom_risk);
      const hasV48Complete = visceral !== null && uxFw !== null && boredom !== null;
      const boredomW = v48Def.boredomSlopWeight ?? 0.85;
      const effectiveSlopOrBoredom = boredom !== null ? Math.max(calSlop, boredom * boredomW) : calSlop;
      let rCrit;
      if (hasV48Complete) {
        if (domainCraft !== null) {
          const w = v48Def.criticFormulaV48 || { visceral: 0.30, uxFramework: 0.25, domainCraft: 0.15, rubric: 0.10, antiSlopOrBoredom: 0.20 };
          rCrit = +(w.visceral * visceral + w.uxFramework * uxFw + w.domainCraft * domainCraft + w.rubric * rub + w.antiSlopOrBoredom * (100 - effectiveSlopOrBoredom)).toFixed(1);
        } else {
          const w = v48Def.criticFormulaV48NoDomain || { visceral: 0.35, uxFramework: 0.25, rubric: 0.20, antiSlopOrBoredom: 0.20 };
          rCrit = +(w.visceral * visceral + w.uxFramework * uxFw + w.rubric * rub + w.antiSlopOrBoredom * (100 - effectiveSlopOrBoredom)).toFixed(1);
        }
      } else if (adaptiveRubric) {
        const w = v48Def.criticFormulaAdaptiveFallback || { rubric: 0.65, antiSlop: 0.35 };
        rCrit = +(w.rubric * rub + w.antiSlop * (100 - effectiveSlopOrBoredom)).toFixed(1);
      } else {
        rCrit = +(0.55 * (100 - effectiveSlopOrBoredom) + 0.45 * rub).toFixed(1);
      }
      activeVotes.push({
        model: j.model,
        weight: j.weight,
        floorPass: ev.floor_pass,
        rawSlop,
        calibratedSlop: calSlop,
        rubric: rub,
        visceralScore: visceral,
        uxFrameworkScore: uxFw,
        domainCraftScore: domainCraft,
        boredomRisk: boredom,
        hasV48Complete,
        rCritic: rCrit,
        ev,
      });
    }

    const allVotesHaveV48 = activeVotes.length > 0 && activeVotes.every((v) => v.hasV48Complete);
    const legacyCriticFallback = Boolean(adaptiveRubric) && !allVotesHaveV48;
    const rw = adaptiveRubric && allVotesHaveV48 ? adaptiveRw : defaultRw;

    let rawSlopReading = null;
    let calibratedSlop = null;
    let rubric = null;
    let visceralScore = null;
    let uxFrameworkScore = null;
    let domainCraftScore = null;
    let boredomRisk = null;
    let rCritic = null;
    let interCriticStd = 0;
    let criticFloorPass = true;
    let reward = 0;
    let posOrgans = [];
    let negMasks = [];

    if (activeVotes.length > 0) {
      const wSum = activeVotes.reduce((s, v) => s + v.weight, 0) || 1;
      rawSlopReading = +(activeVotes.reduce((s, v) => s + v.rawSlop * v.weight, 0) / wSum).toFixed(1);
      calibratedSlop = +(activeVotes.reduce((s, v) => s + v.calibratedSlop * v.weight, 0) / wSum).toFixed(1);
      rubric = +(activeVotes.reduce((s, v) => s + v.rubric * v.weight, 0) / wSum).toFixed(1);
      const visVotes = activeVotes.filter((v) => v.visceralScore !== null);
      if (visVotes.length) {
        const vw = visVotes.reduce((s, v) => s + v.weight, 0) || 1;
        visceralScore = +(visVotes.reduce((s, v) => s + v.visceralScore * v.weight, 0) / vw).toFixed(1);
      }
      const uxVotes = activeVotes.filter((v) => v.uxFrameworkScore !== null);
      if (uxVotes.length) {
        const uw = uxVotes.reduce((s, v) => s + v.weight, 0) || 1;
        uxFrameworkScore = +(uxVotes.reduce((s, v) => s + v.uxFrameworkScore * v.weight, 0) / uw).toFixed(1);
      }
      const domVotes = activeVotes.filter((v) => v.domainCraftScore !== null);
      if (domVotes.length) {
        const dw = domVotes.reduce((s, v) => s + v.weight, 0) || 1;
        domainCraftScore = +(domVotes.reduce((s, v) => s + v.domainCraftScore * v.weight, 0) / dw).toFixed(1);
      }
      const bVotes = activeVotes.filter((v) => v.boredomRisk !== null);
      if (bVotes.length) {
        const bw = bVotes.reduce((s, v) => s + v.weight, 0) || 1;
        boredomRisk = +(bVotes.reduce((s, v) => s + v.boredomRisk * v.weight, 0) / bw).toFixed(1);
      }
      rCritic = +(activeVotes.reduce((s, v) => s + v.rCritic * v.weight, 0) / wSum).toFixed(1);
      const floorVoteWeight = activeVotes.reduce((s, v) => s + (v.floorPass ? v.weight : 0), 0) / wSum;
      criticFloorPass = floorVoteWeight >= 0.5;

      if (activeVotes.length > 1) {
        const meanUnw = activeVotes.reduce((s, v) => s + v.rCritic, 0) / activeVotes.length;
        interCriticStd = +Math.sqrt(activeVotes.reduce((s, v) => s + (v.rCritic - meanUnw) ** 2, 0) / activeVotes.length).toFixed(2);
      }

      const floorPassTmp = criticFloorPass && domFloorPass;
      reward = !floorPassTmp
        ? 0.0
        : +((rw.craft ?? 0.35) * rCraftComposite + (rw.tail ?? 0.25) * rTailItem + (rw.critic ?? 0.40) * rCritic).toFixed(1);

      const rawPosEntries = [];
      const rawNegEntries = [];
      for (const v of activeVotes) {
        for (const o of v.ev.positive_organs || []) {
          if (o && Array.isArray(o.box_2d)) rawPosEntries.push({ box: o, box_2d: o.box_2d, criticModel: v.model, weight: v.weight });
        }
        for (const m of v.ev.slop_masks || []) {
          if (m && Array.isArray(m.box_2d)) rawNegEntries.push({ box: m, box_2d: m.box_2d, criticModel: v.model, weight: v.weight });
        }
      }
      posOrgans = mergeJuryBoxes(rawPosEntries).slice(0, 2);
      negMasks = mergeJuryBoxes(rawNegEntries).slice(0, 3);
    } else {
      // Deterministic / Human-Judge Prep Mode (when --critic/--critics omitted)
      const estSlop = +clamp(100 - (0.55 * rCraftComposite + 0.45 * (rDomCraft ?? it.rPixel)), 4, 95).toFixed(1);
      rawSlopReading = estSlop;
      calibratedSlop = estSlop;
      rubric = rDomCraft ?? it.rPixel;
      const detCraftW = profileCfg.pixelGuardrailOnly ? 0.85 : 0.70;
      reward = !domFloorPass ? 0.0 : +(detCraftW * rCraftComposite + (1 - detCraftW) * rTailItem).toFixed(1);
      if (domFloorPass && rCraftComposite >= 72) {
        posOrgans = [
          {
            box_2d: [80, 60, 560, 640],
            category: 'TYPOGRAPHY_COMPOSITION',
            label: `${it.id} hero system`,
            dna: `CraftComposite=${rCraftComposite} (${it.quadrant})`,
          },
        ];
      }
    }

    const floorPass = criticFloorPass && domFloorPass;

    // Respect --slop-gate / score.json slop-block detections (penalize & gate unresolved critical slop blocks)
    const extSlopRec = extSlopById[it.id] || extSlopById[it.name] || null;
    const slopBlocks = extSlopRec ? (extSlopRec.blocks || []) : (Array.isArray(it.slopBlocks) ? it.slopBlocks : []);
    const slopCounts = extSlopRec?.counts || (slopBlocks.length ? summarizeSlopBlocks(slopBlocks) : (it.slopBlockCounts || summarizeSlopBlocks([])));
    const slopCriticalCount = slopCounts?.bySeverity?.critical || 0;
    const slopMajorCount = slopCounts?.bySeverity?.major || 0;
    const slopBlockPenalty = extSlopRec ? Number(extSlopRec.slopBlockPenalty || 0) : Number(it.slopBlockPenalty || 0);
    const slopGatePass = extSlopRec
      ? Boolean(extSlopRec.slopGatePass)
      : (it.slopGatePass === false ? false : slopCriticalCount === 0);
    const scoreAlreadyPen = Number(it.slopBlockPenalty || 0);
    const extraSlopDelta = Math.max(0, slopBlockPenalty - scoreAlreadyPen);
    const slopRewardPenalty = !slopGatePass
      ? +Math.min(25, Math.max(extraSlopDelta * 0.7, slopCriticalCount * 10 + Math.max(0, slopMajorCount - 1) * 4)).toFixed(1)
      : (extraSlopDelta > 0 ? +Math.min(12, extraSlopDelta * 0.5).toFixed(1) : 0);

    const tasteEval = tasteLoaded.exists
      ? scoreTasteAffinity(it.features, it.quadrant, it.detectedTopology || (domRec ? domRec.detectedTopology || null : null), tasteLoaded.data, evalProfile)
      : { affinity: it.tasteAffinity ?? 0, priorBonus: it.tastePriorBonus ?? 0, confidence: it.tasteConfidence ?? 0 };
    const appliedTasteBonus = floorPass && slopGatePass && tasteEval.priorBonus ? tasteEval.priorBonus : 0;
    const rewardWithTaste = floorPass ? +clamp(reward - slopRewardPenalty + appliedTasteBonus, 0, 100).toFixed(1) : reward;

    return {
      id: it.id,
      source: it.name,
      path: it.path,
      quadrant: it.quadrant,
      detectedTopology: it.detectedTopology || (domRec ? domRec.detectedTopology || null : null),
      manifoldUsed: it.manifoldUsed || 'editorial-landing',
      evalProfile,
      features: it.features,
      floorPass,
      domFloorPass,
      slopGatePass,
      slopBlockPenalty,
      slopRewardPenalty,
      slopCriticalCount,
      slopMajorCount,
      slopBlocks,
      rawSlopReading,
      slopReading: calibratedSlop,
      anchorMargin: humanAvgSlop !== null ? +(rawSlopReading - humanAvgSlop).toFixed(1) : null,
      rubricScore: rubric,
      ...(visceralScore !== null ? { visceralScore } : {}),
      ...(uxFrameworkScore !== null ? { uxFrameworkScore } : {}),
      ...(domainCraftScore !== null ? { domainCraftScore } : {}),
      ...(boredomRisk !== null ? { boredomRisk } : {}),
      ...(adaptiveRubric ? { platformFramework: adaptiveRubric.platformFramework, legacyCriticFallback } : {}),
      rewardWeightsUsed: rw,
      rPixel: it.rPixel,
      rDomCraft,
      rMotionCraft,
      rCraftComposite,
      rTail: rTailItem,
      rCritic,
      tasteAffinity: tasteEval.affinity,
      tastePriorBonus: appliedTasteBonus,
      interCriticStd,
      juryBreakdown: activeVotes.map(({ ev, ...rest }) => rest),
      reward: rewardWithTaste,
      domIssues: domRec ? domRec.domIssues : [],
      motionIssues: motRec ? motRec.motionIssues : [],
      positiveOrgans: posOrgans,
      slopMasks: negMasks,
    };
  });

  // Optional Human-in-the-Loop RLHF Steering from --studio feedback (--feedback studio-feedback.json)
  if (studioFeedback) {
    const winSet = new Set(Array.isArray(studioFeedback.winners) ? studioFeedback.winners : []);
    const pruneSet = new Set(Array.isArray(studioFeedback.pruned) ? studioFeedback.pruned : []);
    for (const m of merged) {
      let hBoost = 0;
      let hTag = null;
      if (winSet.has(m.id) && m.floorPass) { hBoost = 6.0; hTag = 'winner'; }
      else if (pruneSet.has(m.id)) { hBoost = -8.0; hTag = 'pruned'; }
      if (hBoost !== 0) {
        m.rewardBeforeHuman = m.reward;
        m.reward = +clamp(m.reward + hBoost, 0, 100).toFixed(1);
        m.humanFeedbackBoost = hBoost;
        m.humanTag = hTag;
      }
      if (studioFeedback.notesById && studioFeedback.notesById[m.id]) {
        m.humanNote = studioFeedback.notesById[m.id];
      }
    }
  }

  // GRPO Group-Relative Advantage: A(x) = R(x) - mean(R)
  const meanR = merged.reduce((s, m) => s + m.reward, 0) / Math.max(1, merged.length);
  const stdR = Math.sqrt(merged.reduce((s, m) => s + (m.reward - meanR) ** 2, 0) / Math.max(1, merged.length)) || 1;
  for (const m of merged) {
    m.advantage = +(m.reward - meanR).toFixed(2);
    m.zAdvantage = +((m.reward - meanR) / stdR).toFixed(2);
  }
  merged.sort((a, b) => b.reward - a.reward);

  // Extract Style Dropper +A DOM CSS Organ Tokens from positive-advantage (or top) candidates
  const organReqs = [];
  for (const m of merged) {
    if (m.advantage >= 0 || m === merged[0]) {
      m.positiveOrgans.forEach((o, idx) => {
        organReqs.push({ key: `${m.id}#${idx}`, variantId: m.id, box_2d: o.box_2d });
      });
    }
  }
  const tokenMap = await extractDomOrganTokens(browser, variantsDir, organReqs);
  for (const m of merged) {
    m.organTokens = [];
    m.positiveOrgans = m.positiveOrgans.map((o, idx) => {
      const tok = tokenMap[`${m.id}#${idx}`] || null;
      if (tok) m.organTokens.push(tok);
      return tok ? { ...o, organTokens: tok } : o;
    });
  }

  const best = merged[0] || { reward: 0, slopReading: 100, floorPass: false, domFloorPass: false };
  const v48Thresholds = {
    minVisceralScore: ANCHOR.convergence?.v48MinVisceralScore ?? 84,
    minUxFrameworkScore: ANCHOR.convergence?.v48MinUxFrameworkScore ?? 82,
    maxBoredomRisk: ANCHOR.convergence?.v48MaxBoredomRisk ?? 22,
  };
  const epochLegacyCriticFallback =
    Boolean(adaptiveRubric) && (merged.length === 0 || Boolean(best.legacyCriticFallback) || merged.some((m) => m.legacyCriticFallback));
  const v48GatePass = !adaptiveRubric
    ? true
    : !epochLegacyCriticFallback &&
      typeof best.visceralScore === 'number' &&
      typeof best.uxFrameworkScore === 'number' &&
      typeof best.boredomRisk === 'number' &&
      best.visceralScore >= v48Thresholds.minVisceralScore &&
      best.uxFrameworkScore >= v48Thresholds.minUxFrameworkScore &&
      best.boredomRisk <= v48Thresholds.maxBoredomRisk;
  const slopGateOk = best.slopGatePass !== false && (best.slopCriticalCount || 0) === 0;
  const converged =
    best.humanTag !== 'pruned' && Boolean(best.floorPass && best.domFloorPass) &&
    slopGateOk &&
    v48GatePass &&
    best.reward >= ANCHOR.convergence.minBestReward &&
    best.slopReading <= ANCHOR.convergence.maxSlopReading &&
    scoreData.tailEscapeScore >= ANCHOR.convergence.minTailEscape;

  // Crop credit-assignment regions (positive_organs + slop_masks)
  const posBoxes = [];
  const negBoxes = [];
  for (const m of merged) {
    if (m.advantage >= 0 || m === merged[0] || criticData) {
      for (const o of m.positiveOrgans) posBoxes.push({ source: m.source, variantId: m.id, advantage: m.advantage, ...o });
    }
    for (const s of m.slopMasks) negBoxes.push({ source: m.source, variantId: m.id, advantage: m.advantage, ...s });
  }

  let creditWallPath = null;
  if (posBoxes.length > 0 || negBoxes.length > 0) {
    fs.mkdirSync(path.join(outDir, 'crops', 'positive'), { recursive: true });
    fs.mkdirSync(path.join(outDir, 'crops', 'slop-masks'), { recursive: true });
    fs.mkdirSync(path.join(outDir, 'marked'), { recursive: true });

    const sources = new Set([...posBoxes.map((b) => b.source), ...negBoxes.map((b) => b.source)]);
    const fileMap = {}, srcRoutes = {};
    let idx = 0;
    for (const s of sources) {
      const abs = path.isAbsolute(s) ? s : path.join(rendersDir, s);
      if (fs.existsSync(abs)) {
        const route = `/src/${idx++}${path.extname(abs)}`;
        fileMap[route] = abs;
        srcRoutes[s] = route;
      }
    }

    const job = {
      srcRoutes,
      pos: posBoxes.filter((b) => srcRoutes[b.source]).map((b, i) => ({ id: `POS-${String(i + 1).padStart(2, '0')}`, ...b })),
      neg: negBoxes.filter((b) => srcRoutes[b.source]).map((b, i) => ({ id: `SLOP-${String(i + 1).padStart(2, '0')}`, ...b })),
    };

    const workerHtml = `<!doctype html><html><body><script>
      const JOB=${JSON.stringify(job)};
      function load(src){return new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=src;});}
      function px(box,w,h){const [y1,x1,y2,x2]=box;const x=Math.max(0,Math.round(x1/1000*w)),y=Math.max(0,Math.round(y1/1000*h));return {x,y,w:Math.max(8,Math.min(w-x,Math.round((x2-x1)/1000*w))),h:Math.max(8,Math.min(h-y,Math.round((y2-y1)/1000*h)))};}
      (async()=>{
        try{
          const loaded={}; for(const [n,r] of Object.entries(JOB.srcRoutes)) loaded[n]=await load(r);
          const cropOne=(b)=>{const im=loaded[b.source],r=px(b.box_2d,im.naturalWidth,im.naturalHeight),c=document.createElement('canvas');c.width=r.w;c.height=r.h;c.getContext('2d').drawImage(im,r.x,r.y,r.w,r.h,0,0,r.w,r.h);return {...b,pixelBox:r,dataUrl:c.toDataURL('image/png')};};
          const posRes=JOB.pos.map(cropOne), negRes=JOB.neg.map(cropOne);
          const marked=[];
          for(const [n,im] of Object.entries(loaded)){
            const c=document.createElement('canvas');c.width=im.naturalWidth;c.height=im.naturalHeight;const ctx=c.getContext('2d');ctx.drawImage(im,0,0);
            const draw=(box,col,tag,dash)=>{const r=px(box,c.width,c.height);ctx.save();ctx.strokeStyle=col;ctx.lineWidth=Math.max(4,Math.round(c.width*.0045));if(dash)ctx.setLineDash([12,8]);ctx.strokeRect(r.x,r.y,r.w,r.h);ctx.setLineDash([]);ctx.fillStyle=col;ctx.globalAlpha=.1;ctx.fillRect(r.x,r.y,r.w,r.h);ctx.globalAlpha=1;const fs=Math.max(18,Math.round(c.width*.02));ctx.font='700 '+fs+'px ui-monospace,monospace';const tw=ctx.measureText(tag).width;const lx=Math.min(c.width-tw-20,Math.max(4,r.x)),ly=r.y>=fs+14?r.y-fs-12:r.y+4;ctx.fillStyle=col;ctx.fillRect(lx,ly,tw+18,fs+10);ctx.fillStyle='#09090b';ctx.fillText(tag,lx+9,ly+fs+2);ctx.restore();};
            JOB.pos.filter(x=>x.source===n).forEach(x=>draw(x.box_2d,'#10B981',x.id+' +A',false));
            JOB.neg.filter(x=>x.source===n).forEach(x=>draw(x.box_2d,'#EF4444',x.id+' SLOP',true));
            marked.push({source:n,dataUrl:c.toDataURL('image/png')});
          }
          await fetch('/done',{method:'POST',body:JSON.stringify({posRes,negRes,marked})});
        }catch(e){await fetch('/fail',{method:'POST',body:String(e&&e.stack||e)});}
      })();
    </script></body></html>`;

    const res = await runChromeCanvasJob(browser, workerHtml, fileMap, 60000);
    const save = (url, dest) => { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, Buffer.from(url.replace(/^data:image\/\w+;base64,/, ''), 'base64')); };

    const cardHtml = (items, isNeg) => items.map((it) => {
      const dest = path.join(outDir, 'crops', isNeg ? 'slop-masks' : 'positive', `${it.id}__${path.basename(it.source, path.extname(it.source))}.png`);
      save(it.dataUrl, dest);
      const tok = it.organTokens
        ? `<div class="tok">${it.organTokens.displayFont} · ${it.organTokens.displaySize}/${it.organTokens.displayWeight} · ink ${it.organTokens.inkColor} · bg ${it.organTokens.surfaceBg}</div>`
        : '';
      return `<div class="c ${isNeg ? 'neg' : ''}"><div class="m"><span>${it.id} · ${it.category || (isNeg ? 'SLOP' : 'ORGAN')}</span><span>A=${it.advantage >= 0 ? '+' : ''}${it.advantage}</span></div><div class="t"><img src="${it.dataUrl}"></div><div class="l">${it.label || ''}</div><div class="d">${it.dna || it.diagnosis || ''}</div>${tok}</div>`;
    }).join('');

    for (const mk of res.marked) save(mk.dataUrl, path.join(outDir, 'marked', `${path.basename(mk.source, path.extname(mk.source))}__marked.png`));

    const wallHtml = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
      *{box-sizing:border-box;margin:0;padding:0}body{width:1680px;background:#0b0c0f;color:#f4f4f5;font-family:system-ui,sans-serif;padding:34px}
      h1{font-size:26px;font-weight:800;margin-bottom:6px}.sub{font-family:ui-monospace,monospace;font-size:13px;color:#a1a1aa;margin-bottom:24px}
      h2{font-family:ui-monospace,monospace;font-size:13px;letter-spacing:.1em;color:#10B981;margin:18px 0 12px}h2.n{color:#EF4444}
      .g{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.c{background:#15161c;border:1px solid #272730;border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px}
      .c.neg{border-color:#7f1d1d;background:#1a1012}.m{display:flex;justify-content:space-between;font-family:ui-monospace,monospace;font-size:11.5px;color:#10B981;font-weight:700}.c.neg .m{color:#EF4444}
      .t{background:#09090b;border-radius:6px;height:190px;display:flex;align-items:center;justify-content:center;padding:6px}.t img{max-width:100%;max-height:100%;object-fit:contain}
      .l{font-size:13.5px;font-weight:700}.d{font-size:12px;color:#a1a1aa;line-height:1.4}
      .tok{font-family:ui-monospace,monospace;font-size:11px;color:#6ee7b7;background:#091914;border:1px solid #134e4a;padding:6px 8px;border-radius:6px}
    </style></head><body>
      <h1>GESTALT-RL v4.2 EPOCH ${epoch} — STYLE DROPPER &amp; CREDIT WALL (${judgeMode.toUpperCase()})</h1>
      <div class="sub">Mean R=${meanR.toFixed(1)} · Best=${best.id} (R=${best.reward}, CalibratedSlop=${best.slopReading}, SlopShift=${slopShift}) · Tail-Escape=${scoreData.tailEscapeScore}/100 · Converged=${converged}</div>
      <h2>POSITIVE ADVANTAGE ORGANS &amp; DOM TOKENS (+A · RETAIN &amp; AMPLIFY)</h2><div class="g">${cardHtml(res.posRes, false)}</div>
      ${res.negRes.length ? `<h2 class="n">NEGATIVE SLOP MASKS (-A · SUPPRESS IN NEXT EPOCH)</h2><div class="g">${cardHtml(res.negRes, true)}</div>` : ''}
    </body></html>`;

    const wh = path.join(outDir, 'credit-wall.html');
    creditWallPath = path.join(outDir, 'credit-wall.png');
    fs.writeFileSync(wh, wallHtml, 'utf8');
    const rows = Math.ceil(res.posRes.length / 3) + Math.ceil(res.negRes.length / 3);
    screenshotHtml(browser, wh, creditWallPath, 1680, Math.max(700, Math.min(4800, 240 + rows * 360)), 3000);
  }

  const calibration = {
    judgeMode,
    jurySize: juryPanel.length,
    anchorBaseline,
    humanAvgSlop,
    slopShift,
    criticHumanRecallRate,
    juryWeights: juryPanel.map((j) => ({
      model: j.model,
      file: j.file,
      weight: j.weight,
      rawTrust: j.rawTrust,
      slopShift: j.slopShift,
      humanRecallRate: j.humanRecallRate,
      humanAvgSlop: j.humanAvgSlop,
      candidateAvgSlop: j.candidateAvgSlop,
    })),
  };

  let nextEpochMix = null;
  if (studioFeedback) {
    const byId = Object.fromEntries(merged.map((m) => [m.id, m]));
    const palDonor = studioFeedback.paletteDonor ? byId[studioFeedback.paletteDonor] || null : null;
    const topoDonor = studioFeedback.topologyDonor ? byId[studioFeedback.topologyDonor] || null : null;
    const winItems = (studioFeedback.winners || []).map((id) => byId[id]).filter(Boolean);
    const pruneItems = (studioFeedback.pruned || []).map((id) => byId[id]).filter(Boolean);
    const parts = [];
    if (winItems.length) parts.push(`RETAIN WINNERS: ${winItems.map((w) => `${w.id} (R=${w.reward}, topo=${w.detectedTopology})`).join(', ')}.`);
    if (palDonor) {
      const tok = (palDonor.organTokens || [])[0];
      parts.push(`PALETTE DONOR: ${palDonor.id} (quad=${palDonor.quadrant}${tok ? `, bg=${tok.surfaceBg}, ink=${tok.inkColor}, font=${tok.displayFont}` : ''}).`);
    }
    if (topoDonor) parts.push(`TOPOLOGY DONOR: ${topoDonor.id} (topology=${topoDonor.detectedTopology}).`);
    if (pruneItems.length) parts.push(`PRUNE / SUPPRESS: ${pruneItems.map((p) => p.id).join(', ')}.`);
    if (studioFeedback.globalDirective) parts.push(`HUMAN DIRECTIVE: ${studioFeedback.globalDirective}`);
    const noteLines = Object.entries(studioFeedback.notesById || {}).filter(([, v]) => String(v || '').trim()).map(([k, v]) => `[${k}] ${v}`);
    if (noteLines.length) parts.push(`PINPOINT NOTES: ${noteLines.join(' | ')}`);
    nextEpochMix = {
      schemaVersion: 'gestalt-next-epoch-mix-v4.3',
      fromEpoch: epoch,
      targetEpoch: epoch + 1,
      winners: studioFeedback.winners || [],
      pruned: studioFeedback.pruned || [],
      paletteDonor: palDonor ? { id: palDonor.id, quadrant: palDonor.quadrant, organTokens: palDonor.organTokens || [] } : null,
      topologyDonor: topoDonor ? { id: topoDonor.id, detectedTopology: topoDonor.detectedTopology } : null,
      notesById: studioFeedback.notesById || {},
      globalDirective: studioFeedback.globalDirective || '',
      directorMixPrompt: parts.join(' '),
    };
  }

  const epochReport = {
    schemaVersion: 'gestalt-epoch-v4.5',
    epoch,
    evalProfile,
    judgeMode,
    calibration,
    meanReward: +meanR.toFixed(1),
    bestReward: best.reward,
    bestId: best.id,
    bestSlopReading: best.slopReading,
    tailEscapeScore: scoreData.tailEscapeScore,
    slopGatePass: slopGateOk,
    v48GatePass,
    legacyCriticFallback: epochLegacyCriticFallback,
    ...(adaptiveRubric ? { v48ConvergenceThresholds: v48Thresholds } : {}),
    converged,
    missingQuadrants: scoreData.missingQuadrants,
    creditWallPath,
    humanFeedbackApplied: Boolean(studioFeedback),
    tasteProfileApplied: Boolean(tasteLoaded.exists && (tasteLoaded.data.profiles?.[evalProfile]?.choices || 0) >= (ANCHOR.tasteProfileDefaults?.minChoicesForPrior ?? 2)),
    nextEpochMix,
    ranked: merged,
  };

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'epoch-report.json'), JSON.stringify(epochReport, null, 2));
  if (nextEpochMix) {
    fs.writeFileSync(path.join(outDir, 'next-epoch-mix.json'), JSON.stringify(nextEpochMix, null, 2));
    console.log(`[RLHF MIX] Studio feedback applied -> ${path.join(outDir, 'next-epoch-mix.json')}`);
  }

  // Persist winner-dna.json at the run root (<runDir>/winner-dna.json) for 10D cross-run cooldowns
  const runDirGuess = path.basename(outDir) === 'eval' ? path.resolve(outDir, '..', '..') : path.resolve(outDir, '..');
  if (fs.existsSync(path.join(runDirGuess, 'rl-config.json')) || path.basename(path.dirname(runDirGuess)) === '.gestalt') {
    const winnerPath = path.join(runDirGuess, 'winner-dna.json');
    if (best.humanTag !== 'pruned' && best.floorPass && best.domFloorPass && Array.isArray(best.features)) {
      const winnerDna = {
        schemaVersion: 'gestalt-winner-dna-v4.2',
        updatedAt: new Date().toISOString(),
        slug: path.basename(runDirGuess),
        epoch,
        bestId: best.id,
        quadrant: best.quadrant,
        detectedTopology: best.detectedTopology || null,
        manifoldUsed: best.manifoldUsed || 'editorial-landing',
        reward: best.reward,
        rCraftComposite: best.rCraftComposite,
        features: best.features,
        organTokens: best.organTokens || [],
      };
      fs.writeFileSync(winnerPath, JSON.stringify(winnerDna, null, 2), 'utf8');
    } else if (studioFeedback?.pruned?.length && fs.existsSync(winnerPath)) {
      const previous = readJsonClean(winnerPath);
      if (previous.epoch === epoch && studioFeedback.pruned.includes(previous.bestId)) fs.unlinkSync(winnerPath);
    }
  }

  if (historyPath) {
    const absHist = path.resolve(historyPath);
    const hist = fs.existsSync(absHist) ? readJsonClean(absHist) : { epochs: [] };
    hist.epochs = hist.epochs.filter((e) => e.epoch !== epoch);
    hist.epochs.push({
      epoch,
      judgeMode,
      meanReward: epochReport.meanReward,
      bestReward: epochReport.bestReward,
      bestId: epochReport.bestId,
      bestSlopReading: epochReport.bestSlopReading,
      tailEscapeScore: epochReport.tailEscapeScore,
      converged,
    });
    hist.epochs.sort((a, b) => a.epoch - b.epoch);
    fs.writeFileSync(absHist, JSON.stringify(hist, null, 2));
  }

  console.log(
    `[RL EPOCH ${epoch}] Mode=${judgeMode} | Mean R=${epochReport.meanReward} | Best=${best.id} (R=${best.reward}, Slop=${best.slopReading}) | Tail-Escape=${scoreData.tailEscapeScore} | Converged=${converged}`
  );
}

// ---------------------------------------------------------------------------
// 5. --squint: 180px Mobile Feed Silhouette Check Strip
// ---------------------------------------------------------------------------
function cmdSquint() {
  const imgs = getMultiValues('--squint').map((p) => path.resolve(p))
    .flatMap((p) => fs.statSync(p).isDirectory() ? listRenderCandidates(p) : [p]);
  const outPath = path.resolve(getFlag('--out'));
  if (!imgs.length) throw new Error('Usage: --squint <rendersDir | images...> --out <squint.png>');
  const browser = findBrowser();
  const labels = 'ABCDEFGHIJKLMNOP';
  const cards = imgs.map((abs, i) => {
    const b64 = fs.readFileSync(abs).toString('base64');
    const ext = path.extname(abs).slice(1).toLowerCase();
    return `<figure><figcaption>${labels[i] || i + 1}</figcaption><img src="data:image/${ext === 'jpg' ? 'jpeg' : ext};base64,${b64}"></figure>`;
  });
  const width = Math.max(460, imgs.length * 212 + 48);
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0;padding:0}body{width:${width}px;height:340px;overflow:hidden;background:#0e0e11;color:#e4e4e7;font-family:ui-monospace,monospace;padding:24px}.hdr{font-size:12px;color:#a1a1aa;letter-spacing:.08em;margin-bottom:14px}.row{display:flex;gap:28px}figure{width:180px;display:flex;flex-direction:column;gap:8px}figcaption{font-size:13px;font-weight:700;text-align:center}img{width:180px;max-height:245px;object-fit:contain;border-radius:6px;border:1px solid #2b2b33}</style></head><body><div class="hdr">SQUINT TEST — 180PX MOBILE FEED SILHOUETTE CHECK</div><div class="row">${cards.join('')}</div></body></html>`;
  const tmp = outPath.replace(/\.png$/i, '.html');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(tmp, html, 'utf8');
  screenshotHtml(browser, tmp, outPath, width, 340, 2500);
  console.log(`[OK] Squint strip (${imgs.length} candidate(s)) -> ${outPath}`);
}

// ---------------------------------------------------------------------------
// 6. --blind & --unblind: True Blind Anonymization + Human-Anchored Turing Lineup
// ---------------------------------------------------------------------------
function seededShuffle(arr, seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) h = Math.imul(h ^ seedStr.charCodeAt(i), 16777619);
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function cmdBlind() {
  const rendersDir = path.resolve(getFlag('--blind'));
  const outDir = path.resolve(getFlag('--out'));
  const prefix = getFlag('--prefix', 'B');
  const seed = getFlag('--seed', path.basename(outDir));
  const anchorCategory = getFlag('--anchor-category', null);
  const anchorCount = Math.max(1, Number(getFlag('--anchor-count', 3)) || 3);
  const cwd = path.resolve(getFlag('--cwd', process.cwd()));
  const scopePath = getFlag('--scope', null);
  const scopeCfg = scopePath && fs.existsSync(path.resolve(scopePath)) ? readJsonClean(path.resolve(scopePath)) : null;
  const adaptiveRubric = resolveAdaptiveRubric(scopeCfg, getFlag('--rubric', null));
  let anchorPaths = getMultiValues('--anchors').map((p) => path.resolve(p));
  if (!anchorPaths.length && anchorCategory) {
    const scanned = scanTuringAnchors(cwd);
    const pool = (scanned.byCategory && scanned.byCategory[anchorCategory]) || allScannedAnchors(scanned);
    anchorPaths = seededShuffle(pool, `${seed}:anchors`).slice(0, anchorCount);
  }

  const candFiles = listRenderCandidates(rendersDir)
    .map((f) => ({ kind: 'candidate', id: path.basename(f, path.extname(f)), source: path.basename(f), absPath: f }));

  const anchorFiles = anchorPaths.map((f) => ({
    kind: 'human_anchor',
    id: `HUMAN__${path.basename(f, path.extname(f))}`,
    source: path.basename(f),
    absPath: f,
  }));

  const combined = seededShuffle([...candFiles, ...anchorFiles], seed);
  if (!combined.length) throw new Error(`No render images found in ${rendersDir}`);

  fs.mkdirSync(outDir, { recursive: true });
  const mapPath = path.join(outDir, 'blind-map.json');
  const previous = fs.existsSync(mapPath) ? readJsonClean(mapPath).items : {};
  const mapping = {};
  combined.forEach((item, idx) => {
    const ext = path.extname(item.absPath).toLowerCase();
    const blindId = `${prefix}${String(idx + 1).padStart(2, '0')}`;
    const dest = path.join(outDir, `${blindId}${ext}`);
    fs.copyFileSync(item.absPath, dest);
    mapping[blindId] = {
      kind: item.kind,
      id: item.id,
      source: item.source,
      blindFile: `${blindId}${ext}`,
      originalPath: item.absPath,
    };
  });

  const juryModelsRaw = getFlag('--jury', '');
  const juryModels = juryModelsRaw
    ? juryModelsRaw.split(',').map((s) => s.trim()).filter(Boolean)
    : [];
  const blindIds = Object.keys(mapping);
  const batchesOf3 = [];
  for (let i = 0; i < blindIds.length; i += 3) batchesOf3.push(blindIds.slice(i, i + 3));

  const currentFiles = new Set(Object.values(mapping).map((item) => fs.realpathSync.native(path.join(outDir, item.blindFile))));
  for (const [id, { blindFile }] of Object.entries(previous || {})) {
    if (!blindFile || path.basename(blindFile) !== blindFile || !/\.(png|jpe?g|webp)$/i.test(blindFile)) continue;
    const previousPath = path.join(outDir, blindFile);
    if (path.parse(blindFile).name === id && fs.existsSync(previousPath) && !currentFiles.has(fs.realpathSync.native(previousPath))) {
      fs.rmSync(previousPath);
    }
  }
  fs.writeFileSync(mapPath, JSON.stringify({ prefix, seed, count: combined.length, batchesOf3, items: mapping }, null, 2), 'utf8');

  if (juryModels.length > 0) {
    const juryPlan = {
      schemaVersion: adaptiveRubric ? 'gestalt-jury-dispatch-v4.8' : 'gestalt-jury-dispatch-v4.1',
      blindDir: outDir,
      blindMapPath: mapPath,
      batchesOf3,
      ...(adaptiveRubric ? {
        platformFramework: adaptiveRubric.platformFramework,
        rubricAxes: adaptiveRubric.rubricAxes,
        promptSpecificTraps: adaptiveRubric.promptSpecificTraps,
        criticPromptBlock: adaptiveRubric.criticPromptBlock,
      } : {}),
      critics: juryModels.map((m, idx) => ({
        criticIndex: idx + 1,
        model: m,
        suggestedBatchOutPrefix: `jury-${m.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`,
        unblindOutPath: path.join(path.dirname(outDir), `critic-${m.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.json`),
      })),
    };
    fs.writeFileSync(path.join(outDir, 'jury-dispatch.json'), JSON.stringify(juryPlan, null, 2), 'utf8');
  }
  console.log(
    `[BLIND] Anonymized ${candFiles.length} candidate(s) + ${anchorFiles.length} human anchor(s) -> ${outDir} (${mapPath})${juryModels.length ? ` | Jury=[${juryModels.join(', ')}]` : ''}`
  );
}

function cmdUnblind() {
  const mapPath = path.resolve(getFlag('--unblind'));
  const batches = getMultiValues('--batches').map((p) => path.resolve(p));
  const outPath = path.resolve(getFlag('--out'));
  const criticModel = getFlag('--critic-model', 'morph/morph-kimik3');
  if (!batches.length) throw new Error('Usage: --unblind <blind-map.json> --batches <b1.json> [...] --out <critic.json>');

  const mapData = readJsonClean(mapPath);
  const itemsMap = mapData.items || mapData;
  const expected = Object.entries(itemsMap).map(([id, meta]) => {
    const source = typeof meta === 'string' ? `${meta}.png` : meta.source;
    const blindFile = meta.blindFile ?? id + path.extname(source);
    return [id, blindFile, source];
  });
  if (!expected.length) throw new Error('Blind map contains no images');
  const entries = batches.flatMap((file) => {
    const batch = readJsonClean(file);
    if (Object.hasOwn(batch, 'evaluations')) {
      if (!Array.isArray(batch.evaluations)) throw new Error(`${file}: expected an evaluations array`);
      return batch.evaluations.map((ev) => [ev?.blind_id ?? ev?.source ?? ev?.id, ev]);
    }
    return Object.entries(batch);
  });
  const votes = indexEvaluations(expected, entries, 'Blind jury');

  const evaluations = [];
  const humanAnchors = [];

  for (const [blindId, meta] of Object.entries(itemsMap)) {
    const ev = votes.get(blindId);
    const isObj = typeof meta === 'object' && meta !== null;
    const kind = isObj ? meta.kind || 'candidate' : 'candidate';
    const source = isObj ? meta.source : `${meta}.png`;
    const id = isObj ? meta.id : meta;
    const normBox = (arr) =>
      (arr || [])
        .map((x) => (typeof x === 'string' ? { box_2d: [0, 0, 1000, 1000], category: 'NOTE', label: id, dna: x, diagnosis: x } : x))
        .filter((x) => x && Array.isArray(x.box_2d) && x.box_2d.length === 4);

    const parsedVisceral = parseFiniteScore(ev.visceral_score);
    const parsedUx = parseFiniteScore(ev.ux_framework_score);
    const parsedDomainCraft = parseFiniteScore(ev.domain_craft_score);
    const parsedBoredom = parseFiniteScore(ev.boredom_risk);
    const record = {
      source,
      id,
      blind_id: blindId,
      kind,
      floor_pass: ev.floor_pass,
      floor_reason: ev.floor_reason || '',
      slop_reading: requireFiniteScore(ev.slop_reading, 50, `Blind jury ${blindId} slop_reading`),
      rubric_score: requireFiniteScore(ev.rubric_score, 50, `Blind jury ${blindId} rubric_score`),
      ...(parsedVisceral !== null ? { visceral_score: parsedVisceral } : {}),
      ...(parsedUx !== null ? { ux_framework_score: parsedUx } : {}),
      ...(parsedDomainCraft !== null ? { domain_craft_score: parsedDomainCraft } : {}),
      ...(parsedBoredom !== null ? { boredom_risk: parsedBoredom } : {}),
      ...(ev.platform_ux_notes ? { platform_ux_notes: String(ev.platform_ux_notes) } : {}),
      ai_vs_human_guess: ev.ai_vs_human_guess || null,
      verdict: ev.verdict || '',
      positive_organs: normBox(ev.positive_organs).slice(0, 1),
      slop_masks: normBox(ev.slop_masks).slice(0, 1),
      all_positive_organs: ev.positive_organs || [],
      all_slop_masks: ev.slop_masks || [],
    };

    if (kind === 'human_anchor') humanAnchors.push(record);
    else evaluations.push(record);
  }

  const avg = (arr, k) => (arr.length ? +(arr.reduce((s, x) => s + x[k], 0) / arr.length).toFixed(1) : null);
  const turingSummary = {
    humanAnchorCount: humanAnchors.length,
    humanAvgSlop: avg(humanAnchors, 'slop_reading'),
    humanAvgRubric: avg(humanAnchors, 'rubric_score'),
    candidateCount: evaluations.length,
    candidateAvgSlop: avg(evaluations, 'slop_reading'),
    candidateBestSlop: evaluations.length ? Math.min(...evaluations.map((e) => e.slop_reading)) : null,
    candidateAvgRubric: avg(evaluations, 'rubric_score'),
    turingSlopGap:
      humanAnchors.length && evaluations.length
        ? +(Math.min(...evaluations.map((e) => e.slop_reading)) - avg(humanAnchors, 'slop_reading')).toFixed(1)
        : null,
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(
    outPath,
    JSON.stringify({ critic_model: criticModel, turingSummary, humanAnchors, evaluations }, null, 2),
    'utf8'
  );
  console.log(
    `[UNBLIND] ${evaluations.length} candidate(s) (Best Slop=${turingSummary.candidateBestSlop}, Avg=${turingSummary.candidateAvgSlop}) | ${humanAnchors.length} Human Anchor(s) (Avg Slop=${turingSummary.humanAvgSlop}) | Turing Gap=${turingSummary.turingSlopGap} -> ${outPath}`
  );
}

// ---------------------------------------------------------------------------
// 0. --probe-env: Zero-Dependency Full Machine Environment & Image-Gen Discovery
//    Security invariant: NEVER read, print, or store raw secret/API key values!
// ---------------------------------------------------------------------------
function whichBinary(binName) {
  const isWin = os.platform() === 'win32';
  const res = spawnSync(isWin ? 'where' : 'which', [binName], {
    encoding: 'utf8',
    timeout: 2500,
    windowsHide: true,
  });
  if (res.status !== 0 || !res.stdout) return null;
  const first = res.stdout
    .split(/\r?\n/)
    .map((s) => s.trim())
    .find(Boolean);
  return first || null;
}

function probeUrlHead(urlStr, timeoutMs = 2200) {
  return new Promise((resolve) => {
    try {
      const req = https.request(urlStr, { method: 'HEAD', timeout: timeoutMs }, (res) => {
        res.resume();
        resolve({ reachable: res.statusCode >= 200 && res.statusCode < 500, status: res.statusCode });
      });
      req.on('timeout', () => {
        req.destroy();
        resolve({ reachable: false, status: null, error: 'timeout' });
      });
      req.on('error', (err) => resolve({ reachable: false, status: null, error: err.code || err.message }));
      req.end();
    } catch (err) {
      resolve({ reachable: false, status: null, error: err.message });
    }
  });
}

function scanImageGenSkills(cwd) {
  const homes = getCandidateHomes();
  const roots = [...new Set([
    ...homes.flatMap((h) => [
      path.join(h, '.agents', 'skills'),
      path.join(h, '.claude', 'skills'),
    ]),
    path.join(cwd, 'skills'),
    path.join(cwd, '.agents', 'skills'),
    path.join(cwd, '.claude', 'skills'),
  ])];
  const kw = /(image[-_ ]?gen|generate[-_ ]?image|imagen|nano[-_ ]?banana|flux|dall[-_ ]?e|gpt[-_ ]?image|fal\.ai|\bfal\b|replicate|recraft|ideogram|comfyui|stable[-_ ]?diffusion|midjourney|text[-_ ]?to[-_ ]?image)/i;
  const seen = new Set();
  const hits = [];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    let entries = [];
    try {
      entries = fs.readdirSync(root, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      if (/^gestalt-/i.test(e.name)) continue;
      const skillDir = path.join(root, e.name);
      const skillMd = path.join(skillDir, 'SKILL.md');
      let snippet = '';
      if (fs.existsSync(skillMd)) {
        try {
          snippet = fs.readFileSync(skillMd, 'utf8').slice(0, 1200);
        } catch {}
      }
      if (kw.test(e.name) || kw.test(snippet)) {
        const key = path.resolve(skillDir);
        if (seen.has(key)) continue;
        seen.add(key);
        const descMatch = /^description:\s*(.+)$/im.exec(snippet);
        hits.push({
          tier: 'local_skill',
          name: e.name,
          path: key,
          description: descMatch ? descMatch[1].trim().slice(0, 180) : null,
        });
      }
    }
  }
  return hits;
}

function scanMcpImageServerNames(cwd) {
  const homes = getCandidateHomes();
  const cfgPaths = [...new Set([
    ...homes.flatMap((h) => [
      path.join(h, '.claude.json'),
      path.join(h, '.claude', 'settings.json'),
      path.join(h, '.cursor', 'mcp.json'),
      path.join(h, '.gemini', 'settings.json'),
      path.join(h, '.config', 'opencode', 'opencode.json'),
    ]),
    path.join(cwd, '.mcp.json'),
  ])];
  const kw = /(image|imagen|flux|fal|replicate|recraft|ideogram|comfy|dalle|stability|midjourney|banana|diffusion)/i;
  const found = [];
  const seen = new Set();
  for (const p of cfgPaths) {
    if (!fs.existsSync(p)) continue;
    try {
      const raw = readJsonClean(p);
      const servers = raw.mcpServers || raw.servers || raw.mcp || {};
      if (servers && typeof servers === 'object') {
        for (const serverName of Object.keys(servers)) {
          if (kw.test(serverName) && !seen.has(serverName)) {
            seen.add(serverName);
            found.push({ tier: 'mcp_config', serverName, configSource: path.basename(p) });
          }
        }
      }
    } catch {}
  }
  return found;
}

function scanDotEnvKeyNames(cwd) {
  // Reads ONLY variable names that have a non-empty RHS; NEVER stores or logs values.
  const present = new Set();
  for (const fname of ['.env', '.env.local']) {
    const p = path.join(cwd, fname);
    if (!fs.existsSync(p)) continue;
    try {
      const lines = fs.readFileSync(p, 'utf8').split(/\r?\n/);
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eq = trimmed.indexOf('=');
        if (eq <= 0) continue;
        const key = trimmed.slice(0, eq).replace(/^export\s+/, '').trim();
        const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
        if (key && val.length > 0) present.add(`${key}@${fname}`);
      }
    } catch {}
  }
  return present;
}

function scanImageGenApiKeys(cwd) {
  // Presence-only check! Values are NEVER read beyond boolean non-empty check.
  const dotEnvPresent = scanDotEnvKeyNames(cwd);
  const specs = [
    { id: 'google-imagen-gemini', provider: 'Google Gemini / Imagen', envVars: ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GENAI_API_KEY'] },
    { id: 'openai-gpt-image', provider: 'OpenAI gpt-image-1', envVars: ['OPENAI_API_KEY'] },
    { id: 'fal-ai', provider: 'fal.ai (Flux / Recraft / Ideogram)', envVars: ['FAL_KEY', 'FAL_API_KEY'] },
    { id: 'replicate', provider: 'Replicate', envVars: ['REPLICATE_API_TOKEN'] },
    { id: 'bfl-flux', provider: 'Black Forest Labs FLUX', envVars: ['BFL_API_KEY'] },
    { id: 'recraft', provider: 'Recraft v3', envVars: ['RECRAFT_API_KEY'] },
    { id: 'ideogram', provider: 'Ideogram', envVars: ['IDEOGRAM_API_KEY'] },
    { id: 'stability', provider: 'Stability AI', envVars: ['STABILITY_API_KEY'] },
    { id: 'openrouter', provider: 'OpenRouter (Image-capable models)', envVars: ['OPENROUTER_API_KEY'] },
    { id: 'together', provider: 'Together AI (FLUX)', envVars: ['TOGETHER_API_KEY'] },
    { id: 'fireworks', provider: 'Fireworks AI', envVars: ['FIREWORKS_API_KEY'] },
    { id: 'huggingface', provider: 'Hugging Face Inference', envVars: ['HF_TOKEN', 'HUGGINGFACE_TOKEN'] },
  ];
  const detected = [];
  for (const s of specs) {
    const sources = [];
    for (const v of s.envVars) {
      if (typeof process.env[v] === 'string' && process.env[v].trim().length > 0) sources.push(`env:${v}`);
      if (dotEnvPresent.has(`${v}@.env`)) sources.push(`.env:${v}`);
      if (dotEnvPresent.has(`${v}@.env.local`)) sources.push(`.env.local:${v}`);
    }
    if (sources.length) {
      detected.push({ tier: 'env_api_key', id: s.id, provider: s.provider, sources, available: true });
    }
  }
  return { detected, checkedCount: specs.length };
}

function scanLocalImageClis() {
  const cliNames = ['mflux', 'mflux-generate', 'sd', 'comfy', 'flux', 'diffusionkit-cli', 'drawthings'];
  const clis = [];
  for (const name of cliNames) {
    const loc = whichBinary(name);
    if (loc) clis.push({ tier: 'local_cli', name, path: loc });
  }
  const homes = getCandidateHomes();
  const dirSpecs = [
    ...(process.env.COMFYUI_PATH ? [{ name: 'ComfyUI', dir: process.env.COMFYUI_PATH }] : []),
    ...homes.flatMap((h) => [
      { name: 'ComfyUI', dir: path.join(h, 'ComfyUI') },
      { name: 'stable-diffusion-webui', dir: path.join(h, 'stable-diffusion-webui') },
      { name: 'stable-diffusion-webui-forge', dir: path.join(h, 'stable-diffusion-webui-forge') },
    ]),
  ];
  const seenDirs = new Set();
  for (const d of dirSpecs) {
    if (d.dir && fs.existsSync(d.dir)) {
      const resolved = path.resolve(d.dir);
      if (seenDirs.has(resolved)) continue;
      seenDirs.add(resolved);
      clis.push({ tier: 'local_install_dir', name: d.name, path: resolved });
    }
  }
  return clis;
}

function scanLocalFonts() {
  const homes = getCandidateHomes();
  const localApp = process.env.LOCALAPPDATA || '';
  const fontDirs = [...new Set([
    'C:\\Windows\\Fonts',
    localApp ? path.join(localApp, 'Microsoft', 'Windows', 'Fonts') : '',
    '/System/Library/Fonts',
    '/Library/Fonts',
    '/usr/share/fonts',
    '/usr/local/share/fonts',
    ...homes.flatMap((h) => [
      path.join(h, 'Library', 'Fonts'),
      path.join(h, '.local', 'share', 'fonts'),
    ]),
  ].filter((d) => d && fs.existsSync(d)))];

  const names = [];
  for (const dir of fontDirs) {
    try {
      for (const f of walkFiles(dir, ['.ttf', '.otf', '.ttc', '.woff', '.woff2'])) {
        names.push(path.basename(f));
      }
    } catch {}
  }
  const joined = names.join('\n');
  const checks = {
    cjk: [
      { family: 'Pretendard', match: /pretendard/i },
      { family: 'Noto Sans KR/CJK', match: /noto[-_ ]?(sans|serif)[-_ ]?(kr|cjk)/i },
      { family: 'Malgun Gothic', match: /malgun/i },
      { family: 'Apple SD Gothic Neo', match: /applesdgothic/i },
      { family: 'Nanum', match: /nanum/i },
    ],
    latin: [
      { family: 'Inter', match: /\binter[-_.]/i },
      { family: 'Segoe UI', match: /segoeui/i },
      { family: 'Helvetica / Neue', match: /helvetica/i },
      { family: 'SF Pro', match: /sf-?pro/i },
      { family: 'Georgia', match: /georgia/i },
    ],
    mono: [
      { family: 'JetBrains Mono', match: /jetbrainsmono/i },
      { family: 'Cascadia Mono/Code', match: /cascadia/i },
      { family: 'Consolas', match: /consola/i },
      { family: 'Fira Code', match: /firacode/i },
      { family: 'Menlo', match: /menlo/i },
    ],
  };
  const found = {};
  for (const [group, list] of Object.entries(checks)) {
    found[group] = list.filter((c) => c.match.test(joined)).map((c) => c.family);
  }
  return {
    scannedDirs: fontDirs.length,
    totalFontFiles: names.length,
    cjkReady: found.cjk.length > 0,
    detectedFamilies: found,
  };
}

function scanMediaTools() {
  const candidates = [
    { name: 'imagemagick', bins: os.platform() === 'win32' ? ['magick'] : ['magick', 'convert'] },
    { name: 'ffmpeg', bins: ['ffmpeg'] },
    { name: 'rembg', bins: ['rembg'] },
    { name: 'resvg', bins: ['resvg'] },
    { name: 'svgo', bins: ['svgo'] },
    { name: 'python', bins: ['python', 'python3'] },
  ];
  const detected = {};
  for (const c of candidates) {
    let loc = null;
    for (const b of c.bins) {
      loc = whichBinary(b);
      if (loc) break;
    }
    if (loc) detected[c.name] = loc;
  }
  if (detected.python) {
    const pilCheck = spawnSync(detected.python, ['-c', 'import PIL; print(PIL.__version__)'], {
      encoding: 'utf8',
      timeout: 2500,
      windowsHide: true,
    });
    if (pilCheck.status === 0) detected.pythonPillow = pilCheck.stdout.trim();
  }
  return detected;
}

function scanTuringAnchors(cwd) {
  const homes = getCandidateHomes();
  const searchDirs = [
    path.join(cwd, '.gestalt', 'anchors'),
    path.join(cwd, '.gestalt', 'slop-audit', 'human-pro'),
    path.join(cwd, 'anchors'),
    path.join(path.dirname(cwd), 'human-pro'),
    path.join(path.dirname(cwd), 'ctrld', '.gestalt', 'slop-audit', 'human-pro'),
    ...homes.flatMap((h) => [
      path.join(h, '.config', 'gestalt', 'anchors'),
      path.join(h, '.gestalt', 'anchors'),
    ]),
  ];
  const seen = new Set();
  const seenKey = new Set();
  const files = [];
  const byCategory = {};
  for (const d of searchDirs) {
    const absBase = path.resolve(d);
    for (const f of walkFiles(d, ['.png', '.jpg', '.jpeg', '.webp'])) {
      const r = path.resolve(f);
      const rel = path.relative(absBase, r).replace(/\\/g, '/');
      const parts = rel.split('/');
      const cat = parts.length > 1 ? parts[0].toLowerCase() : 'general';
      const dedupKey = `${cat}/${path.basename(r).toLowerCase()}`;
      if (!seen.has(r) && !seenKey.has(dedupKey)) {
        seen.add(r);
        seenKey.add(dedupKey);
        files.push(r);
        if (!byCategory[cat]) byCategory[cat] = [];
        byCategory[cat].push(r);
      }
    }
  }
  const categoryCounts = Object.fromEntries(Object.entries(byCategory).map(([k, v]) => [k, v.length]));
  return {
    blindTuringReady: files.length >= 2,
    count: files.length,
    categoryCounts,
    byCategory,
    anchorPaths: files.slice(0, 30),
  };
}

// anchorPaths is a 30-item preview; byCategory holds every scanned anchor.
function allScannedAnchors(scan) {
  return Object.values(scan?.byCategory || {}).flat();
}

function scanCooldownStyles(cwd) {
  const gestaltRoot = path.join(cwd, '.gestalt');
  const recentRuns = [];
  const winnerDnaVectors = [];
  const styleTokens = new Set();
  if (fs.existsSync(gestaltRoot)) {
    let entries = [];
    try {
      entries = fs.readdirSync(gestaltRoot, { withFileTypes: true });
    } catch {}
    for (const e of entries) {
      if (!e.isDirectory() || e.name === 'anchors' || e.name === 'slop-audit') continue;
      const runDir = path.join(gestaltRoot, e.name);
      const cfgPath = path.join(runDir, 'rl-config.json');
      const dnaPath = path.join(runDir, 'winner-dna.json');
      let bestId = null;
      let styleFamily = null;
      if (fs.existsSync(cfgPath)) {
        try {
          const cfg = readJsonClean(cfgPath);
          if (Array.isArray(cfg.cooldownStyles)) cfg.cooldownStyles.forEach((s) => styleTokens.add(s));
          if (cfg.winningStyle) styleFamily = cfg.winningStyle;
        } catch {}
      }
      if (fs.existsSync(dnaPath)) {
        try {
          const dna = readJsonClean(dnaPath);
          if (Array.isArray(dna.features) && dna.features.length === 10) {
            winnerDnaVectors.push({
              slug: e.name,
              bestId: dna.bestId || null,
              quadrant: dna.quadrant || null,
              reward: dna.reward ?? null,
              features: dna.features,
            });
            bestId = dna.bestId || bestId;
          }
        } catch {}
      }
      const epochReports = walkFiles(runDir, ['.json']).filter((f) => path.basename(f) === 'epoch-report.json');
      if (epochReports.length) {
        try {
          const latest = readJsonClean(epochReports[epochReports.length - 1]);
          bestId = latest.bestId || bestId;
          if (bestId && /riso|overprint|halftone/i.test(bestId)) styleTokens.add('risograph-halftone-overprint');
          if (bestId && /dither|ascii|bitmap|crt|scanline|ink[-_]?paper|lo[-_]?fi/i.test(bestId)) styleTokens.add('lofi-dither-ascii-retro');
          if (bestId && /obsidian|dark|machined/i.test(bestId)) styleTokens.add('dark-obsidian-macro');
          if (bestId && /manual|swiss|sheet/i.test(bestId)) styleTokens.add('swiss-technical-manual');
          if (bestId && /wavefield|chromatic/i.test(bestId)) styleTokens.add('chromatic-contour-editorial');
        } catch {}
      }
      recentRuns.push({ slug: e.name, bestId, styleFamily });
    }
  }
  return {
    recentRunCount: recentRuns.length,
    recentRuns: recentRuns.slice(-8),
    suggestedCooldownStyles: [...styleTokens],
    cooldownVectorThreshold10D: ANCHOR.cooldownVectorThreshold10D || 1.35,
    winnerDnaVectors: winnerDnaVectors.slice(-12),
  };
}

function scanPlaybook(cwd) {
  const localPath = path.join(cwd, '.gestalt', 'playbook.json');
  const globalPath = getCandidateHomes()
    .map((h) => path.join(h, '.config', 'gestalt', 'playbook.json'))
    .find((p) => fs.existsSync(p)) || null;
  const hasLocal = fs.existsSync(localPath);
  const hasGlobal = Boolean(globalPath && path.resolve(globalPath) !== path.resolve(localPath));

  if (!hasLocal && !hasGlobal) {
    return { exists: false, scope: 'project', path: localPath, totalActiveInsights: 0, domains: {}, activePlaybookInsights: [] };
  }
  try {
    const byRuleId = new Map();
    const archivedIds = new Set();
    if (hasGlobal) {
      const gpb = readJsonClean(globalPath);
      for (const r of Array.isArray(gpb.activeInsights) ? gpb.activeInsights : []) {
        if (r && r.ruleId) byRuleId.set(r.ruleId, { ...r, _scope: 'global' });
      }
      for (const r of gpb.archived || []) if (r?.ruleId) archivedIds.add(r.ruleId);
    }
    if (hasLocal) {
      const lpb = readJsonClean(localPath);
      for (const r of lpb.archived || []) {
        if (r?.ruleId) {
          byRuleId.delete(r.ruleId);
          archivedIds.add(r.ruleId);
        }
      }
      for (const r of Array.isArray(lpb.activeInsights) ? lpb.activeInsights : []) {
        if (r && r.ruleId) byRuleId.set(r.ruleId, { ...r, _scope: 'project' });
      }
    }
    const active = [...byRuleId.values()];
    const domains = {};
    for (const r of active) domains[r.domain || 'general'] = (domains[r.domain || 'general'] || 0) + 1;
    const scope = hasLocal && hasGlobal ? 'merged' : hasLocal ? 'project' : 'global';
    return {
      exists: true,
      scope,
      path: hasLocal ? localPath : globalPath,
      ...(hasLocal && hasGlobal ? { globalPath } : {}),
      totalActiveInsights: active.length,
      archivedCount: [...archivedIds].filter((id) => !byRuleId.has(id)).length,
      domains,
      activePlaybookInsights: active.slice(0, 10),
    };
  } catch {
    return { exists: false, scope: hasLocal ? 'project' : 'global', path: hasLocal ? localPath : globalPath, totalActiveInsights: 0, domains: {}, activePlaybookInsights: [] };
  }
}

async function cmdProbeEnv() {
  const cwd = path.resolve(getFlag('--cwd', process.cwd()));
  const outPath = getFlag('--out', null);
  const offline = argv.includes('--offline');
  const skipSmoke = argv.includes('--no-smoke');

  // 1. Renderer discovery + optional 1s smoke screenshot
  const browsers = findAllBrowsers();
  let smokePass = null;
  let smokeError = null;
  if (browsers.length && !skipSmoke) {
    const tmpBase = path.join(os.tmpdir(), `gestalt-smoke-${process.pid}-${Date.now()}`);
    const tmpHtml = `${tmpBase}.html`;
    const tmpPng = `${tmpBase}.png`;
    try {
      fs.writeFileSync(tmpHtml, '<!doctype html><html><body style="margin:0;width:64px;height:64px;background:#10b981"></body></html>', 'utf8');
      screenshotHtml(browsers[0], tmpHtml, tmpPng, 64, 64, 500);
      const buf = fs.readFileSync(tmpPng);
      smokePass = buf.length > 64 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    } catch (err) {
      smokePass = false;
      smokeError = err.message;
    } finally {
      try { fs.unlinkSync(tmpHtml); } catch {}
      try { fs.unlinkSync(tmpPng); } catch {}
    }
  }

  // 2. Image generators (Tiers 2-4 deterministic; Tier 1 merged by agent at gestalt-init)
  const userImgCfg = loadUserImageProvidersConfig(cwd, { probeOnly: true });
  const strictCustom = Boolean(userImgCfg && (userImgCfg.mode === 'strict' || userImgCfg.configError));
  const localSkills = strictCustom ? [] : scanImageGenSkills(cwd);
  const mcpConfigs = strictCustom ? [] : scanMcpImageServerNames(cwd);
  const apiKeys = strictCustom ? { detected: [], checkedCount: 0 } : scanImageGenApiKeys(cwd);
  const localClis = strictCustom ? [] : scanLocalImageClis();
  const grokLogin = strictCustom ? null : detectGrokCliLogin();
  const cliLogins = grokLogin && grokLogin.bin
    ? [{
        tier: 'cli_login',
        id: GROK_CLI_PROVIDER_ID,
        provider: 'Grok Build CLI image_gen',
        path: grokLogin.bin,
        available: grokLogin.available,
        credentialSource: grokLogin.credentialSource,
        ...(grokLogin.available ? {} : { reason: grokLogin.reason }),
        aspectRatios: GROK_CLI_ASPECTS.map((a) => a[0]),
        invoke: 'gestalt-rl.mjs --gen-image --provider grok-cli (or --gen-assets auto fallback)',
      }]
    : [];
  const customRouters = userImgCfg
    ? userImgCfg.providers.map((p) => ({
        tier: 'custom_router',
        id: p.id,
        label: p.label,
        baseUrl: p.displayBaseUrl,
        models: p.models,
        credentialSource: p.credMeta,
        available: p.credPresent,
      }))
    : [];
  const machineDefaults = loadMachineDefaults(cwd);

  // 3. Typography & Webfont reachability
  const fonts = scanLocalFonts();
  let webFonts = { skipped: true };
  if (!offline) {
    const [googleFonts, jsdelivr] = await Promise.all([
      probeUrlHead('https://fonts.googleapis.com/css2?family=Inter:wght@400&display=swap'),
      probeUrlHead('https://cdn.jsdelivr.net/'),
    ]);
    webFonts = {
      reachable: Boolean(googleFonts.reachable || jsdelivr.reachable),
      googleFonts,
      jsdelivr,
    };
  }

  // 4. Media tools, Turing anchors, Cross-run cooldowns, Critic defaults
  const mediaTools = scanMediaTools();
  const turingAnchors = scanTuringAnchors(cwd);
  const cooldown = scanCooldownStyles(cwd);
  const playbook = scanPlaybook(cwd);
  const tasteLoaded = loadTasteProfile();
  const tasteSummary = {
    exists: tasteLoaded.exists,
    path: tasteLoaded.path,
    totalChoices: tasteLoaded.data.totalChoices || 0,
    domainProfiles: tasteLoaded.data.domainProfiles || {},
    profiles: Object.fromEntries(
      Object.entries(tasteLoaded.data.profiles || {}).map(([k, v]) => [
        k,
        {
          choices: v.choices || 0,
          likedCount: v.likedCount || 0,
          rejectedCount: v.rejectedCount || 0,
          likedTraits: (v.likedTraits || []).slice(-10),
          bannedTraits: (v.bannedTraits || []).slice(-10),
          preferredTopologies: v.preferredTopologies || {},
          avoidedTopologies: v.avoidedTopologies || {},
          preferredQuadrants: v.preferredQuadrants || {},
          avoidedQuadrants: v.avoidedQuadrants || {},
        },
      ])
    ),
  };

  const report = {
    schemaVersion: 'gestalt-env-v4.5',
    probedAt: new Date().toISOString(),
    platform: { os: os.platform(), arch: os.arch(), node: process.version, cwd },
    renderer: {
      ready: browsers.length > 0 && smokePass !== false,
      primary: browsers[0] || null,
      allDetected: browsers,
      smokeTestPassed: smokePass,
      smokeError,
    },
    imageGenerators: {
      deterministicCount: customRouters.filter((x) => x.available).length + localSkills.length + mcpConfigs.length + apiKeys.detected.length + localClis.length + cliLogins.filter((x) => x.available).length,
      mode: userImgCfg?.configError ? 'error' : (userImgCfg ? userImgCfg.mode : 'auto'),
      configPath: userImgCfg ? userImgCfg.configPath : null,
      ...(userImgCfg?.configError ? { configError: userImgCfg.configError } : {}),
      agentSelfCheckNote: userImgCfg?.configError
        ? `image-providers.json failed validation (${userImgCfg.configError}); built-in fallback disabled (fail-closed) until fixed.`
        : strictCustom
          ? 'Strict image provider allowlist active from image-providers.json; only listed customRouters will be used.'
          : 'Merge live native subagents (e.g. image-generator) and active session MCP image tools as Tier 1 in rl-config.json.',
      customRouters,
      localSkills,
      mcpConfigs,
      apiKeys: apiKeys.detected,
      checkedApiKeyProviders: apiKeys.checkedCount,
      localClis,
      cliLogins,
    },
    machineDefaults,
    typography: {
      ...fonts,
      webFonts,
    },
    mediaTools,
    turingAnchors,
    referenceSourceCounts: Object.fromEntries(Object.entries(ANCHOR.referenceSources || {})
      .map(([cat, list]) => [cat, Array.isArray(list) ? list.length : 0])),
    antiClaudeSlopGrammar: ANCHOR.antiClaudeSlopGrammar || [],
    cooldown,
    playbook,
    tasteProfile: tasteSummary,
    criticDefaults: {
      preferredModel: 'morph/morph-kimik3',
      maxImagesPerBatch: 3,
      sequentialBatchesOnly: true,
      humanJudgeSupported: true,
      note: 'Keep Kimi K3 vision critic calls <= 3-4 PNGs sequentially to stay below 24,290 uncached input TPM limit, or omit --critic in --advantage for Human Judge mode.',
    },
  };

  if (outPath) {
    const absOut = path.resolve(outPath);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, JSON.stringify(report, null, 2), 'utf8');
  }
  console.log(JSON.stringify(report, null, 2));
}

// ---------------------------------------------------------------------------
// 7. --distill: Continual Playbook Distillation (Stale Rule GC) + Trajectory Export
// ---------------------------------------------------------------------------
function simpleHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
}

function cmdDistill() {
  const runDir = path.resolve(getFlag('--distill'));
  const gestaltRoot = path.dirname(runDir);
  const playbookPath = path.resolve(getFlag('--playbook', path.join(gestaltRoot, 'playbook.json')));
  const trajPath = path.resolve(getFlag('--trajectories', path.join(gestaltRoot, 'trajectories.jsonl')));
  const slug = path.basename(runDir);

  const cfgPath = path.join(runDir, 'rl-config.json');
  const cfg = fs.existsSync(cfgPath) ? readJsonClean(cfgPath) : {};
  const domain = getFlag('--domain', cfg.domain || (cfg.scopeBudget && cfg.scopeBudget.format) || 'web');

  const epochDirs = fs
    .readdirSync(runDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^epoch-\d+$/i.test(e.name))
    .map((e) => ({ epoch: Number(e.name.split('-')[1]), dir: path.join(runDir, e.name) }))
    .sort((a, b) => a.epoch - b.epoch);

  if (!epochDirs.length) throw new Error(`No epoch-* directories found in ${runDir}`);

  const epochsLoaded = [];
  for (const ed of epochDirs) {
    const repPath = fs.existsSync(path.join(ed.dir, 'eval', 'epoch-report.json'))
      ? path.join(ed.dir, 'eval', 'epoch-report.json')
      : path.join(ed.dir, 'epoch-report.json');
    if (fs.existsSync(repPath)) {
      epochsLoaded.push({ epoch: ed.epoch, dir: ed.dir, report: readJsonClean(repPath) });
    }
  }
  if (!epochsLoaded.length) throw new Error(`No epoch-report.json found under ${runDir}`);

  const newTrajectories = [];
  const candidateInsights = [];
  const pbDefaults = ANCHOR.playbookDefaults || { maxActivePerDomain: 5, minDeltaRewardForLesson: 8.0, staleAfterRuns: 10 };

  // 1) Within-epoch GRPO preference pairs (Winner +A vs Loser -A)
  for (const ep of epochsLoaded) {
    const ranked = ep.report.ranked || [];
    if (ranked.length >= 2) {
      const win = ranked[0];
      const lose = ranked[ranked.length - 1];
      const delta = +(win.reward - lose.reward).toFixed(1);
      if (delta >= 3.0) {
        const pairId = simpleHash(`${slug}:e${ep.epoch}:${win.id}:${lose.id}`);
        newTrajectories.push({
          pairHash: pairId,
          type: 'grpo_within_epoch_preference',
          distilledAt: new Date().toISOString(),
          slug,
          domain,
          epoch: ep.epoch,
          deltaReward: delta,
          chosen: {
            id: win.id,
            quadrant: win.quadrant,
            reward: win.reward,
            rCraftComposite: win.rCraftComposite ?? win.rPixel,
            organTokens: win.organTokens || [],
          },
          rejected: {
            id: lose.id,
            quadrant: lose.quadrant,
            reward: lose.reward,
            domIssues: lose.domIssues || [],
            slopMasks: lose.slopMasks || [],
          },
        });
      }
      if (win.floorPass && (win.organTokens || []).length > 0) {
        const tok = win.organTokens[0];
        candidateInsights.push({
          ruleId: `organ-${domain}-${win.quadrant}`,
          domain,
          sourceSlug: slug,
          kind: 'positive_organ_pattern',
          deltaReward: Math.max(delta, 8.0),
          rule: `[${win.quadrant}] Pair ${tok.displayFont} (${tok.displaySize}/${tok.displayWeight}) on ${tok.surfaceBg} with strict <=2-section restraint (R=${win.reward}).`,
          updatedAt: new Date().toISOString(),
        });
      }
    }
  }

  // 2) Cross-epoch surgical repair trajectories (Epoch t -> Epoch t+1)
  for (let i = 0; i + 1 < epochsLoaded.length; i++) {
    const prev = epochsLoaded[i];
    const next = epochsLoaded[i + 1];
    const prevById = Object.fromEntries((prev.report.ranked || []).map((x) => [x.id, x]));
    for (const cur of next.report.ranked || []) {
      const old = prevById[cur.id] || (prev.report.ranked || []).find((x) => cur.id.startsWith(x.id.split('_').slice(0, 2).join('_')));
      if (!old) continue;
      const dR = +(cur.reward - old.reward).toFixed(1);
      const floorFlip = !old.floorPass && cur.floorPass;
      if (dR >= pbDefaults.minDeltaRewardForLesson || floorFlip) {
        const pairId = simpleHash(`${slug}:repair:${prev.epoch}->${next.epoch}:${cur.id}`);
        const resolvedIssues = (old.domIssues || []).map((x) => x.code).join(', ') || 'slop-mask-suppression';
        newTrajectories.push({
          pairHash: pairId,
          type: 'cross_epoch_surgical_repair',
          distilledAt: new Date().toISOString(),
          slug,
          domain,
          fromEpoch: prev.epoch,
          toEpoch: next.epoch,
          variantId: cur.id,
          deltaReward: dR,
          floorFlip,
          resolvedIssues,
          beforeReward: old.reward,
          afterReward: cur.reward,
        });
        candidateInsights.push({
          ruleId: `repair-${domain}-${simpleHash(resolvedIssues)}`,
          domain,
          sourceSlug: slug,
          kind: 'surgical_repair_lesson',
          deltaReward: dR,
          rule: `Avoid [${resolvedIssues}] in ${domain}; surgical fix lifted ${cur.id} by +${dR} R (${old.reward} -> ${cur.reward}).`,
          updatedAt: new Date().toISOString(),
        });
      }
    }
  }

  // Fallback high-craft insight if single-epoch high-reward run
  const finalBest = epochsLoaded[epochsLoaded.length - 1].report.ranked?.[0];
  if (!candidateInsights.length && finalBest && finalBest.reward >= 75) {
    candidateInsights.push({
      ruleId: `craft-${domain}-${finalBest.quadrant}`,
      domain,
      sourceSlug: slug,
      kind: 'verified_craft_anchor',
      deltaReward: +(finalBest.reward - (epochsLoaded[epochsLoaded.length - 1].report.meanReward || 70)).toFixed(1),
      rule: `In ${domain}, ${finalBest.quadrant} candidate "${finalBest.id}" achieved R=${finalBest.reward} with domFloorPass=${finalBest.domFloorPass}.`,
      updatedAt: new Date().toISOString(),
    });
  }

  // Append deduplicated JSONL trajectories
  fs.mkdirSync(path.dirname(trajPath), { recursive: true });
  const existingHashes = new Set();
  if (fs.existsSync(trajPath)) {
    for (const line of fs.readFileSync(trajPath, 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      try { const obj = JSON.parse(line); if (obj.pairHash) existingHashes.add(obj.pairHash); } catch {}
    }
  }
  let appendedTraj = 0;
  for (const t of newTrajectories) {
    if (existingHashes.has(t.pairHash)) continue;
    fs.appendFileSync(trajPath, JSON.stringify(t) + '\n', 'utf8');
    existingHashes.add(t.pairHash);
    appendedTraj++;
  }

  // Update Playbook with Stale Rule Garbage Collection (max N active per domain)
  // Seed first local distillation from global ~/.config/gestalt/playbook.json so global insights are not masked
  const globalPlaybookPath = getCandidateHomes()
    .map((h) => path.join(h, '.config', 'gestalt', 'playbook.json'))
    .find((p) => fs.existsSync(p) && path.resolve(p) !== path.resolve(playbookPath)) || null;
  const pb = fs.existsSync(playbookPath)
    ? readJsonClean(playbookPath)
    : globalPlaybookPath
      ? readJsonClean(globalPlaybookPath)
      : { schemaVersion: 'gestalt-playbook-v4', runCounter: 0, activeInsights: [], archived: [] };
  pb.runCounter = Number(pb.runCounter || 0) + 1;
  pb.updatedAt = new Date().toISOString();

  const byRuleId = new Map();
  for (const r of pb.activeInsights || []) byRuleId.set(r.ruleId, r);
  for (const c of candidateInsights) {
    byRuleId.set(c.ruleId, { ...c, lastVerifiedRun: pb.runCounter });
  }

  const allMerged = [...byRuleId.values()];
  const activeNext = [];
  const archivedNext = [...(pb.archived || [])];
  const grouped = {};
  for (const r of allMerged) {
    const dom = r.domain || 'general';
    grouped[dom] = grouped[dom] || [];
    grouped[dom].push(r);
  }
  for (const [dom, list] of Object.entries(grouped)) {
    const fresh = [];
    for (const item of list) {
      const age = pb.runCounter - Number(item.lastVerifiedRun || pb.runCounter);
      if (age > pbDefaults.staleAfterRuns) {
        archivedNext.push({ ...item, archivedReason: 'stale-age-gc', archivedAt: pb.updatedAt });
      } else {
        fresh.push(item);
      }
    }
    fresh.sort((a, b) => (b.deltaReward || 0) - (a.deltaReward || 0));
    const cap = pbDefaults.maxActivePerDomain || 5;
    activeNext.push(...fresh.slice(0, cap));
    for (const overflow of fresh.slice(cap)) {
      archivedNext.push({ ...overflow, archivedReason: `domain-cap-${cap}`, archivedAt: pb.updatedAt });
    }
  }

  pb.activeInsights = activeNext;
  pb.archived = archivedNext.slice(-50);
  fs.mkdirSync(path.dirname(playbookPath), { recursive: true });
  fs.writeFileSync(playbookPath, JSON.stringify(pb, null, 2), 'utf8');

  console.log(
    `[DISTILL] Run="${slug}" (domain=${domain}) | +${appendedTraj} trajectory pair(s) -> ${trajPath} | Active Playbook=${pb.activeInsights.length} (Archived=${pb.archived.length}) -> ${playbookPath}`
  );
}

// ---------------------------------------------------------------------------
// 8. --gen-image: Turnkey Zero-Dep Multi-Provider HTTPS Image Generation + Auto-Failover
//    Security invariant: Reads env/.env keys into local scope only; NEVER logs secret values!
// ---------------------------------------------------------------------------
function resolveRuntimeSecret(cwd, envNames) {
  for (const k of envNames) {
    if (typeof process.env[k] === 'string' && process.env[k].trim().length > 0) {
      return { keyName: k, source: 'env', value: process.env[k].trim() };
    }
  }
  for (const fname of ['.env.local', '.env']) {
    const p = path.join(cwd, fname);
    if (!fs.existsSync(p)) continue;
    try {
      for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
        const t = line.trim();
        if (!t || t.startsWith('#')) continue;
        const eq = t.indexOf('=');
        if (eq <= 0) continue;
        const k = t.slice(0, eq).replace(/^export\s+/, '').trim();
        const v = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
        if (envNames.includes(k) && v.length > 0) return { keyName: k, source: fname, value: v };
      }
    } catch {}
  }
  return null;
}

function getCandidateHomes() {
  const homes = [];
  try { const h = os.homedir(); if (h) homes.push(h); } catch {}
  try { const h2 = os.userInfo().homedir; if (h2 && !homes.includes(h2)) homes.push(h2); } catch {}
  return homes;
}

function loadMachineDefaults(cwd) {
  const candidates = [
    path.join(cwd, '.gestalt', 'defaults.json'),
    ...getCandidateHomes().map((h) => path.join(h, '.config', 'gestalt', 'defaults.json')),
  ];
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) return { exists: false, path: null, roleRouting: null };
  try {
    const doc = JSON.parse(fs.readFileSync(found, 'utf8'));
    return {
      exists: true,
      path: found,
      roleRouting: doc.roleRouting || null,
      defaultMaxEpochs: doc.maxEpochs ?? null,
    };
  } catch {
    return { exists: false, path: found, roleRouting: null };
  }
}

// BlockList also recognizes IPv4-mapped IPv6 addresses.
const localAddresses = new BlockList();
for (const [network, prefix] of [['127.0.0.0', 8], ['10.0.0.0', 8], ['172.16.0.0', 12],
  ['192.168.0.0', 16], ['169.254.0.0', 16]]) localAddresses.addSubnet(network, prefix);
localAddresses.addAddress('::1', 'ipv6');
localAddresses.addSubnet('fc00::', 7, 'ipv6');
localAddresses.addSubnet('fe80::', 10, 'ipv6');

const reservedAddresses = new BlockList();
for (const [network, prefix] of [['0.0.0.0', 8], ['100.64.0.0', 10], ['192.0.0.0', 24],
  ['192.0.2.0', 24], ['192.88.99.0', 24], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]]) reservedAddresses.addSubnet(network, prefix);
for (const [network, prefix] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16],
  ['3fff::', 20]]) reservedAddresses.addSubnet(network, prefix, 'ipv6');
const globalIPv6 = new BlockList();
globalIPv6.addSubnet('2000::', 3, 'ipv6');

function isLocalAddress(address) {
  const family = isIP(address);
  return family !== 0 && localAddresses.check(address, family === 6 ? 'ipv6' : 'ipv4');
}

function isPublicAddress(address) {
  const family = isIP(address);
  return (family === 4 || (family === 6 && globalIPv6.check(address, 'ipv6'))) &&
    !isLocalAddress(address) && !reservedAddresses.check(address, family === 6 ? 'ipv6' : 'ipv4');
}

function isPrivateOrLoopbackHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  return isLocalAddress(host) || host === 'localhost' || /\.(localhost|internal|local)$/.test(host);
}

// Validate the exact DNS answers handed to the socket. IP literals bypass Node's lookup hook.
function addressOptions(url, allowed) {
  if (!allowed) return {};
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const blocked = () => new Error('Image request blocked by network address policy');
  if (isIP(host) && !allowed(host)) throw blocked();
  return {
    agent: false,
    lookup(hostname, options, callback) {
      dns.lookup(hostname, options, (err, result, family) => {
        if (err) return callback(err);
        const addresses = options.all ? result.map((r) => r.address) : [result];
        if (!addresses.length || !addresses.every(allowed)) return callback(blocked());
        callback(null, result, family);
      });
    },
  };
}

function validateAndSanitizeRouterUrl(rawUrl, { allowPlaintextHttp = false, sourceLabel = 'image-providers.json' } = {}) {
  let u;
  try {
    u = new URL(String(rawUrl));
  } catch {
    throw new Error(`Invalid router baseUrl in ${sourceLabel}`);
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') {
    throw new Error(`Unsupported router URL scheme "${u.protocol}" in ${sourceLabel} (only https: and trusted http: allowed)`);
  }
  if (u.username || u.password || u.search || u.hash) {
    throw new Error(`Router baseUrl in ${sourceLabel} must not contain userinfo, query parameters, or fragments`);
  }
  if (u.protocol === 'http:' && !allowPlaintextHttp && !isPrivateOrLoopbackHost(u.hostname)) {
    throw new Error(`Plaintext http:// router "${u.origin}" in ${sourceLabel} requires loopback/private host or explicit "allowPlaintextHttp": true`);
  }
  const cleanPath = u.pathname.replace(/\/+$/, '');
  return `${u.origin}${cleanPath}`;
}

function redactSecrets(text, secrets = []) {
  let out = String(text ?? '');
  for (const s of secrets) {
    if (typeof s === 'string' && s.length > 0) {
      out = out.split(s).join('<REDACTED>');
    }
  }
  out = out.replace(/(Bearer\s+|Key\s+)[^\s"',;)]+/gi, '$1<REDACTED>');
  out = out.replace(/([?&](?:key|api_key|token)=)[^&\s"',;)]+/gi, '$1<REDACTED>');
  out = out.replace(/\b(?:sk|fr|ih|ghp|gho|AIza)[-_A-Za-z0-9]{12,}\b/g, '<REDACTED>');
  return out;
}

function resolveImagesGenerationsUrl(baseUrl) {
  const trimmed = String(baseUrl || '').replace(/\/+$/, '');
  const u = new URL(trimmed);
  if (/\/images\/generations$/i.test(u.pathname)) return trimmed;
  if (!u.pathname || u.pathname === '/') return `${trimmed}/v1/images/generations`;
  return `${trimmed}/images/generations`;
}

function loadUserImageProvidersConfig(cwd, { probeOnly = false } = {}) {
  const homes = getCandidateHomes();
  const userConfigPath = homes.map((h) => path.join(h, '.config', 'gestalt', 'image-providers.json')).find((p) => fs.existsSync(p)) || null;
  const projectConfigPath = path.join(cwd, '.gestalt', 'image-providers.json');
  const hasProjectConfig = fs.existsSync(projectConfigPath) && (!userConfigPath || path.resolve(projectConfigPath) !== path.resolve(userConfigPath));

  if (!userConfigPath && !hasProjectConfig) return null;

  const makeConfigError = (cfgPath, message) => ({
    configPath: cfgPath,
    mode: 'strict',
    configError: message,
    providers: [],
  });

  const parsePolicyFile = (filePath) => {
    let cfg;
    try {
      cfg = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch {
      return { error: `Invalid JSON in ${filePath}` };
    }
    if (!cfg || typeof cfg !== 'object' || !Array.isArray(cfg.providers)) {
      return { error: `Missing required "providers" array in ${filePath}` };
    }
    const mode = cfg.mode === undefined ? 'prepend' : String(cfg.mode).toLowerCase();
    if (mode !== 'strict' && mode !== 'prepend') {
      return { error: `Invalid mode in ${filePath} (expected "strict" or "prepend")` };
    }
    return { cfg, mode, error: null };
  };

  // Load ~/.pi/agent/models.json and auth.json in memory only (never logged)
  let piModels = null;
  let piAuth = null;
  for (const h of homes) {
    const mp = path.join(h, '.pi', 'agent', 'models.json');
    if (!piModels && fs.existsSync(mp)) {
      try { piModels = JSON.parse(fs.readFileSync(mp, 'utf8')); } catch {}
    }
    const ap = path.join(h, '.pi', 'agent', 'auth.json');
    if (!piAuth && fs.existsSync(ap)) {
      try { piAuth = JSON.parse(fs.readFileSync(ap, 'utf8')); } catch {}
    }
  }
  const dotEnvPresent = probeOnly ? scanDotEnvKeyNames(cwd) : null;

  const resolveEnvVarCandidate = (envName) => {
    if (probeOnly) {
      if (typeof process.env[envName] === 'string' && process.env[envName].trim().length > 0) {
        return { present: true, value: null, source: `env:${envName}` };
      }
      if (dotEnvPresent.has(`${envName}@.env`)) {
        return { present: true, value: null, source: `.env:${envName}` };
      }
      if (dotEnvPresent.has(`${envName}@.env.local`)) {
        return { present: true, value: null, source: `.env.local:${envName}` };
      }
      return null;
    }
    const cred = resolveRuntimeSecret(cwd, [envName]);
    if (cred) return { present: true, value: cred.value, source: `${cred.source}:${cred.keyName}` };
    return null;
  };

  let effectiveMode = 'prepend';
  const userProviders = [];
  if (userConfigPath) {
    const parsed = parsePolicyFile(userConfigPath);
    if (parsed.error) return makeConfigError(userConfigPath, parsed.error);
    effectiveMode = parsed.mode;
    for (const raw of parsed.cfg.providers) {
      if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id.trim()) {
        return makeConfigError(userConfigPath, `Each provider entry in ${userConfigPath} must be an object with "id"`);
      }
      if ('allowPlaintextHttp' in raw && typeof raw.allowPlaintextHttp !== 'boolean') {
        return makeConfigError(userConfigPath, 'allowPlaintextHttp must be a boolean');
      }
      if (raw.models !== undefined && (!Array.isArray(raw.models) || !raw.models.length ||
          !raw.models.every((m) => typeof m === 'string' && m.trim()))) {
        return makeConfigError(userConfigPath, 'models must be a nonempty list of model names');
      }
      let baseUrl = raw.baseUrl || null;
      let secret = null;
      let secretPresent = false;
      let credMeta = null;

      if (raw.piProvider && piModels?.providers?.[raw.piProvider]) {
        const pp = piModels.providers[raw.piProvider];
        if (!baseUrl && pp.baseUrl) baseUrl = pp.baseUrl;
        if (typeof pp.apiKey === 'string' && pp.apiKey.trim() && !pp.apiKey.trim().startsWith('!')) {
          const trimmedKey = pp.apiKey.trim();
          const envHit = /^[A-Za-z_][A-Za-z0-9_]*$/.test(trimmedKey) && resolveEnvVarCandidate(trimmedKey);
          if (envHit) {
            secretPresent = true;
            secret = envHit.value;
            credMeta = `pi-models-env:${raw.piProvider}:${envHit.source}`;
          } else if (!/^[A-Z_][A-Z0-9_]*$/.test(trimmedKey)) {
            secretPresent = true;
            if (!probeOnly) secret = trimmedKey;
            credMeta = `pi-models:${raw.piProvider}`;
          }
        }
      }
      if (!secretPresent && raw.piProvider && piAuth?.[raw.piProvider]) {
        const ae = piAuth[raw.piProvider];
        const rawAk = ae.key || ae.apiKey || ae.api_key || ae.token || '';
        if (typeof rawAk === 'string' && rawAk.trim() && !rawAk.trim().startsWith('!')) {
          secretPresent = true;
          if (!probeOnly) secret = rawAk.trim();
          credMeta = `pi-auth:${raw.piProvider}`;
        }
      }
      if (!secretPresent && Array.isArray(raw.envVars) && raw.envVars.length) {
        for (const name of raw.envVars) {
          const envHit = resolveEnvVarCandidate(name);
          if (envHit) {
            secretPresent = true;
            secret = envHit.value;
            credMeta = envHit.source;
            break;
          }
        }
      }
      let safeBaseUrl = null;
      if (baseUrl) {
        try {
          safeBaseUrl = validateAndSanitizeRouterUrl(baseUrl, {
            allowPlaintextHttp: raw.allowPlaintextHttp === true,
            sourceLabel: userConfigPath,
          });
        } catch (err) {
          return makeConfigError(userConfigPath, err.message);
        }
      }
      userProviders.push({
        id: String(raw.id).toLowerCase(),
        label: raw.label || raw.id,
        type: raw.type || 'openai-compatible',
        baseUrl: safeBaseUrl,
        displayBaseUrl: safeBaseUrl,
        allowPlaintextHttp: raw.allowPlaintextHttp === true,
        models: Array.isArray(raw.models) && raw.models.length ? raw.models : ['gpt-image-1'],
        supportsTransparentBg: Array.isArray(raw.supportsTransparentBg) ? raw.supportsTransparentBg : [],
        credPresent: Boolean(safeBaseUrl && secretPresent),
        credMeta,
        _secret: probeOnly ? null : secret,
      });
    }
  }

  let finalProviders = userProviders;
  let configPath = userConfigPath;
  if (hasProjectConfig) {
    const proj = parsePolicyFile(projectConfigPath);
    if (proj.error) return makeConfigError(projectConfigPath, proj.error);
    const byId = new Map(userProviders.map((p) => [p.id, p]));
    const selected = [];
    for (const raw of proj.cfg.providers) {
      if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id.trim()) {
        return makeConfigError(projectConfigPath, `Each provider entry in ${projectConfigPath} must be an object with "id"`);
      }
      if (['baseUrl', 'piProvider', 'envVars', 'allowPlaintextHttp'].some((key) => key in raw)) {
        return makeConfigError(
          projectConfigPath,
          `Project config ${projectConfigPath} cannot define baseUrl, piProvider, or envVars (credential redirection blocked); register router origins in ~/.config/gestalt/image-providers.json and reference approved IDs/models only.`
        );
      }
      const id = String(raw.id).toLowerCase();
      const approved = byId.get(id);
      if (!approved) {
        return makeConfigError(
          projectConfigPath,
          `Project config ${projectConfigPath} references unregistered router id "${id}"; register it in ~/.config/gestalt/image-providers.json first.`
        );
      }
      const models = raw.models === undefined ? approved.models : raw.models;
      if (!Array.isArray(models) || !models.length || !models.every((m) => approved.models.includes(m))) {
        return makeConfigError(projectConfigPath, 'Project models must be a nonempty subset of the registered router models');
      }
      selected.push({ ...approved, models });
    }
    finalProviders = selected;
    if (effectiveMode !== 'strict') effectiveMode = proj.mode;
    configPath = userConfigPath ? `${userConfigPath} + ${projectConfigPath}` : projectConfigPath;
  }

  return {
    configPath,
    mode: effectiveMode,
    configError: null,
    providers: finalProviders,
  };
}

const MAX_IMAGE_BYTES = 32 * 1024 * 1024;
function decodeProviderImage(value) {
  if (typeof value !== 'string' || value.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4) {
    throw new Error('Invalid or oversized base64 image');
  }
  const buffer = Buffer.from(value, 'base64');
  if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) throw new Error('Invalid or oversized base64 image');
  return buffer;
}

const REDIRECT_STATUS = new Set([301, 302, 303, 307, 308]);

async function imageRequest(url, { method, headers, payload, signal, maxBytes, allowed, download }) {
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Unsupported image request URL');
  }
  const transport = url.protocol === 'https:' ? https : http;
  const options = { method, headers, signal, ...addressOptions(url, allowed) };
  const response = await new Promise((resolve, reject) => {
    const req = transport.request(url, options, resolve);
    req.on('error', reject);
    req.end(payload);
  });
  const status = response.statusCode;
  const address = response.socket.remoteAddress;
  try {
    if (download && (status < 200 || status >= 300)) {
      return { status, location: response.headers.location };
    }
    if (Number(response.headers['content-length']) > maxBytes) throw new Error('Image response exceeds size limit');
    const chunks = [];
    let bytes = 0;
    for await (const chunk of response) {
      bytes += chunk.length;
      if (bytes > maxBytes) throw new Error('Image response exceeds size limit');
      chunks.push(chunk);
    }
    return { status, address, buffer: Buffer.concat(chunks, bytes) };
  } finally {
    response.destroy();
  }
}

async function httpsJsonRequest(urlStr, { method = 'POST', headers = {}, bodyObj = null,
  timeoutMs = 60000, redactValues = [], allowPlaintextHttp = false }) {
  const url = new URL(urlStr);
  const payload = bodyObj ? Buffer.from(JSON.stringify(bodyObj)) : null;
  try {
    const { status, address, buffer } = await imageRequest(url, {
      method, payload,
      headers: { 'Content-Type': 'application/json', ...(payload && { 'Content-Length': payload.length }), ...headers },
      signal: AbortSignal.timeout(timeoutMs),
      maxBytes: Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 1024 * 1024,
      allowed: url.protocol === 'http:' && !allowPlaintextHttp ? isLocalAddress : null,
    });
    const raw = buffer.toString('utf8');
    let json = null;
    try { json = JSON.parse(raw); } catch {}
    if (status >= 200 && status < 300) return { status, json, address };
    const message = json?.error?.code || json?.error?.type || json?.error?.message || json?.detail || json?.message || raw;
    throw new Error(`HTTP ${status}: ${redactSecrets(message, redactValues).slice(0, 180)}`);
  } catch (err) {
    throw new Error(redactSecrets(err.message, redactValues));
  }
}

async function httpsDownloadBuffer(urlStr, { allowPrivateOrigin = null, maxRedirects = 4,
  timeoutMs = 30000, maxBytes = MAX_IMAGE_BYTES } = {}) {
  const signal = AbortSignal.timeout(timeoutMs);
  let url;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    try { url = new URL(urlStr, url); } catch { throw new Error('Invalid image download URL'); }
    const allowed = url.origin === allowPrivateOrigin
      ? (address) => isLocalAddress(address) || isPublicAddress(address)
      : isPublicAddress;
    if (url.origin !== allowPrivateOrigin && isPrivateOrLoopbackHost(url.hostname)) {
      throw new Error('Image request blocked by network address policy');
    }
    const result = await imageRequest(url, { method: 'GET', signal, maxBytes, allowed, download: true });
    if (REDIRECT_STATUS.has(result.status) && result.location) {
      urlStr = result.location;
      continue;
    }
    if (!result.buffer) throw new Error(`Download HTTP ${result.status}`);
    return result.buffer;
  }
  throw new Error('Too many image redirects');
}

// ---------------------------------------------------------------------------
// 8b. --cutout: Zero-Dependency Foreground Cutout (rembg CLI -> Chrome Canvas Matte)
// ---------------------------------------------------------------------------
async function runCutoutPipeline(inputPath, outPath, opts = {}) {
  const absIn = path.resolve(inputPath);
  const absOut = path.resolve(outPath);
  if (!fs.existsSync(absIn)) throw new Error(`Cutout input image not found: ${absIn}`);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });

  const mode = String(opts.mode || 'auto').toLowerCase();
  const tolerance = Number(opts.tolerance ?? 34);
  const feather = Math.max(0, Math.min(4, Number(opts.feather ?? 2)));
  const trim = Boolean(opts.trim);
  const trimPad = Math.max(0, Math.min(48, Number(opts.trimPad ?? 8)));
  const deshadow = Boolean(opts.deshadow);

  // Tier 1: Local rembg CLI when installed and allowed
  if (mode !== 'canvas') {
    const rembgBin = whichBinary('rembg');
    if (rembgBin) {
      // rembg opens its output for writing before reading the input, so an in-place
      // cutout (absIn === absOut, as --gen-image --cutout does) would truncate the
      // source. Write to a sibling temp file and move it into place on success.
      const rembgOut = path.join(path.dirname(absOut), `.${path.basename(absOut, path.extname(absOut))}.rembg-${process.pid}-${Date.now()}.png`);
      const r = spawnSync(rembgBin, ['i', absIn, rembgOut], { encoding: 'utf8', timeout: 60000 });
      if (r.status === 0 && fs.existsSync(rembgOut) && fs.statSync(rembgOut).size > 256) {
        fs.renameSync(rembgOut, absOut);
        return { method: 'rembg', outPath: absOut, bytes: fs.statSync(absOut).size, opaquePct: null, warning: null };
      }
      fs.rmSync(rembgOut, { force: true });
      if (mode === 'rembg') {
        throw new Error(`rembg failed: ${(r.stderr || r.stdout || 'unknown error').slice(0, 200)}`);
      }
    } else if (mode === 'rembg') {
      throw new Error('rembg CLI not found on PATH; omit --mode rembg to use built-in canvas cutout.');
    }
  }

  // Tier 2: Built-in Zero-Dep Headless Chrome Canvas Adaptive Border Flood-Fill + Soft Feathering
  const browser = findBrowser();
  const ext = path.extname(absIn) || '.png';
  const route = `/src${ext}`;
  const workerHtml = `<!doctype html><html><body><script>
    const SRC = ${JSON.stringify(route)};
    const TOL = ${JSON.stringify(tolerance)};
    const FEATHER = ${JSON.stringify(feather)};
    const TRIM = ${JSON.stringify(trim)};
    const TRIM_PAD = ${JSON.stringify(trimPad)};
    const DESHADOW = ${JSON.stringify(deshadow)};
    function load(src){return new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('load '+src));i.src=src;});}
    (async()=>{
      try {
        const im = await load(SRC);
        const maxSide = 1800;
        const scale = Math.min(1, maxSide / Math.max(im.naturalWidth || 1, im.naturalHeight || 1));
        const W = Math.max(1, Math.round(im.naturalWidth * scale));
        const H = Math.max(1, Math.round(im.naturalHeight * scale));
        const c = document.createElement('canvas'); c.width = W; c.height = H;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(im, 0, 0, W, H);
        const imgData = ctx.getImageData(0, 0, W, H);
        const d = imgData.data;

        const N = W * H;

        // 1. Two-pass 3x3 box blur on RGB to suppress studio paper/sensor grain while preserving silhouette rims
        let curR = new Float32Array(N), curG = new Float32Array(N), curB = new Float32Array(N);
        for (let i = 0; i < N; i++) {
          const o = i * 4;
          curR[i] = d[o]; curG[i] = d[o + 1]; curB[i] = d[o + 2];
        }
        for (let pass = 0; pass < 2; pass++) {
          const nxtR = new Float32Array(N), nxtG = new Float32Array(N), nxtB = new Float32Array(N);
          for (let y = 0; y < H; y++) {
            const y0 = y > 0 ? y - 1 : 0, y2 = y < H - 1 ? y + 1 : H - 1;
            for (let x = 0; x < W; x++) {
              const x0 = x > 0 ? x - 1 : 0, x2 = x < W - 1 ? x + 1 : W - 1;
              let sr = 0, sg = 0, sb = 0;
              for (let yy = y0; yy <= y2; yy++) {
                const row = yy * W;
                for (let xx = x0; xx <= x2; xx++) {
                  const ii = row + xx;
                  sr += curR[ii]; sg += curG[ii]; sb += curB[ii];
                }
              }
              const idx = y * W + x;
              const cnt = (y2 - y0 + 1) * (x2 - x0 + 1);
              nxtR[idx] = sr / cnt; nxtG[idx] = sg / cnt; nxtB[idx] = sb / cnt;
            }
          }
          curR = nxtR; curG = nxtG; curB = nxtB;
        }

        // 2. Sample border perimeter & fit a 2D linear illumination plane (rejecting border shadow/object outliers)
        const borderSamples = [];
        const stepX = Math.max(1, Math.floor(W / 64));
        const stepY = Math.max(1, Math.floor(H / 64));
        const addBorder = (x, y) => {
          const idx = y * W + x;
          borderSamples.push({ u: x / W, v: y / H, r: curR[idx], g: curG[idx], b: curB[idx] });
        };
        for (let x = 0; x < W; x += stepX) { addBorder(x, 2); addBorder(x, H - 3); }
        for (let y = 0; y < H; y += stepY) { addBorder(2, y); addBorder(W - 3, y); }
        const med = (arr) => { const s = arr.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)] || 0; };
        const bgR = Math.round(med(borderSamples.map((p) => p.r)));
        const bgG = Math.round(med(borderSamples.map((p) => p.g)));
        const bgB = Math.round(med(borderSamples.map((p) => p.b)));

        const ranked = borderSamples
          .map((p) => ({ ...p, dist: Math.hypot(p.r - bgR, p.g - bgG, p.b - bgB) }))
          .sort((a, b) => a.dist - b.dist);
        const inliers = ranked.slice(0, Math.max(12, Math.floor(ranked.length * 0.72)));

        // Solve 3x3 normal equations for c0 + cu*u + cv*v per channel
        function fitPlane(pts, key) {
          let s1 = 0, su = 0, sv = 0, suu = 0, suv = 0, svv = 0, sy = 0, suy = 0, svy = 0;
          for (const p of pts) {
            const val = p[key];
            s1 += 1; su += p.u; sv += p.v;
            suu += p.u * p.u; suv += p.u * p.v; svv += p.v * p.v;
            sy += val; suy += p.u * val; svy += p.v * val;
          }
          const M = [
            [s1, su, sv, sy],
            [su, suu, suv, suy],
            [sv, suv, svv, svy],
          ];
          for (let i = 0; i < 3; i++) {
            let piv = i;
            for (let r = i + 1; r < 3; r++) if (Math.abs(M[r][i]) > Math.abs(M[piv][i])) piv = r;
            const tmp = M[i]; M[i] = M[piv]; M[piv] = tmp;
            const div = M[i][i] || 1e-6;
            for (let c = i; c < 4; c++) M[i][c] /= div;
            for (let r = 0; r < 3; r++) {
              if (r === i) continue;
              const f = M[r][i];
              for (let c = i; c < 4; c++) M[r][c] -= f * M[i][c];
            }
          }
          return [M[0][3], M[1][3], M[2][3]];
        }
        const pR = fitPlane(inliers, 'r');
        const pG = fitPlane(inliers, 'g');
        const pB = fitPlane(inliers, 'b');
        let resSum = 0;
        for (const p of inliers) {
          const er = pR[0] + pR[1] * p.u + pR[2] * p.v;
          const eg = pG[0] + pG[1] * p.u + pG[2] * p.v;
          const eb = pB[0] + pB[1] * p.u + pB[2] * p.v;
          resSum += Math.hypot(p.r - er, p.g - eg, p.b - eb);
        }
        const bgResidual = inliers.length ? resSum / inliers.length : 6;

        // 3. Denoised RGB Sobel gradient magnitude (catches luminance + chromatic edges without grain noise)
        const grad = new Float32Array(N);
        for (let y = 1; y < H - 1; y++) {
          for (let x = 1; x < W - 1; x++) {
            const idx = y * W + x;
            const gxR = -curR[idx - W - 1] + curR[idx - W + 1] - 2 * curR[idx - 1] + 2 * curR[idx + 1] - curR[idx + W - 1] + curR[idx + W + 1];
            const gyR = -curR[idx - W - 1] - 2 * curR[idx - W] - curR[idx - W + 1] + curR[idx + W - 1] + 2 * curR[idx + W] + curR[idx + W + 1];
            const gxG = -curG[idx - W - 1] + curG[idx - W + 1] - 2 * curG[idx - 1] + 2 * curG[idx + 1] - curG[idx + W - 1] + curG[idx + W + 1];
            const gyG = -curG[idx - W - 1] - 2 * curG[idx - W] - curG[idx - W + 1] + curG[idx + W - 1] + 2 * curG[idx + W] + curG[idx + W + 1];
            const gxB = -curB[idx - W - 1] + curB[idx - W + 1] - 2 * curB[idx - 1] + 2 * curB[idx + 1] - curB[idx + W - 1] + curB[idx + W + 1];
            const gyB = -curB[idx - W - 1] - 2 * curB[idx - W] - curB[idx - W + 1] + curB[idx + W - 1] + 2 * curB[idx + W] + curB[idx + W + 1];
            grad[idx] = Math.max(Math.hypot(gxR, gyR), Math.hypot(gxG, gyG), Math.hypot(gxB, gyB)) * 0.25;
          }
        }

        // Build smoothed left/right row profiles clamped to the fitted plane so curved studio sweeps (cyclorama bands)
        // match accurately at every height y without letting border shadows distort the reference
        const leftR = new Float32Array(H), leftG = new Float32Array(H), leftB = new Float32Array(H);
        const rightR = new Float32Array(H), rightG = new Float32Array(H), rightB = new Float32Array(H);
        const planeAt = (u, v) => [pR[0] + pR[1] * u + pR[2] * v, pG[0] + pG[1] * u + pG[2] * v, pB[0] + pB[1] * u + pB[2] * v];
        const sideMaxDev = Math.max(22, bgResidual * 3.2 + 12);
        for (let y = 0; y < H; y++) {
          const v = y / H;
          const [plr, plg, plb] = planeAt(0, v);
          const [prr, prg, prb] = planeAt(1, v);
          const li = y * W + Math.min(2, W - 1);
          const ri = y * W + Math.max(0, W - 3);
          const ld = Math.hypot(curR[li] - plr, curG[li] - plg, curB[li] - plb);
          const rd = Math.hypot(curR[ri] - prr, curG[ri] - prg, curB[ri] - prb);
          if (ld <= sideMaxDev) { leftR[y] = curR[li]; leftG[y] = curG[li]; leftB[y] = curB[li]; }
          else { leftR[y] = plr; leftG[y] = plg; leftB[y] = plb; }
          if (rd <= sideMaxDev) { rightR[y] = curR[ri]; rightG[y] = curG[ri]; rightB[y] = curB[ri]; }
          else { rightR[y] = prr; rightG[y] = prg; rightB[y] = prb; }
        }
        // Smooth vertical profiles (radius 8px) to remove any single-row jitter
        const smooth1D = (arr) => {
          const out = new Float32Array(H);
          const rad = Math.min(8, Math.floor(H / 20));
          for (let y = 0; y < H; y++) {
            const a = Math.max(0, y - rad), b = Math.min(H - 1, y + rad);
            let s = 0;
            for (let k = a; k <= b; k++) s += arr[k];
            out[y] = s / (b - a + 1);
          }
          return out;
        };
        const sLR = smooth1D(leftR), sLG = smooth1D(leftG), sLB = smooth1D(leftB);
        const sRR = smooth1D(rightR), sRG = smooth1D(rightG), sRB = smooth1D(rightB);

        const localTol = Math.max(10, Math.min(TOL * 0.72, bgResidual * 2.2 + 7));
        const brightGuard = Math.max(5.0, Math.min(10, TOL * 0.24));
        const shadowTol = Math.max(58, Math.min(125, TOL * 3.4));
        const stepTol = Math.max(5.0, Math.min(13, TOL * 0.28));
        const edgeBarrier = Math.max(3.6, Math.min(7.5, TOL * 0.16));

        const evalBg = (x, y) => {
          const u = x / W;
          return [
            sLR[y] * (1 - u) + sRR[y] * u,
            sLG[y] * (1 - u) + sRG[y] * u,
            sLB[y] * (1 - u) + sRB[y] * u,
          ];
        };
        const classifyBackdrop = (x, y, idx) => {
          const [er, eg, eb] = evalBg(x, y);
          const r = curR[idx], g = curG[idx], b = curB[idx];
          const dr = r - er, dg = g - eg, db = b - eb;
          const dist = Math.hypot(dr, dg, db);
          const lumDiff = 0.299 * dr + 0.587 * dg + 0.114 * db;
          // Bright highlight guard: stop before lit white highlights brighter than the row-matched studio backdrop
          if (lumDiff > brightGuard) return 0;
          if (dist <= localTol * 1.15 && grad[idx] <= edgeBarrier) return 1;
          // Smooth cast-shadow absorption: darker than local studio sweep, matching chroma (neutral shadow), low texture
          const chromaDiff = Math.hypot((r - g) - (er - eg), (g - b) - (eg - eb));
          const shTolEff = DESHADOW ? shadowTol * 1.45 : shadowTol;
          const shChrEff = DESHADOW ? 24 : 15;
          const shGradEff = DESHADOW ? edgeBarrier * 2.4 : edgeBarrier * 1.45;
          if (lumDiff < -3 && -lumDiff <= shTolEff && chromaDiff <= shChrEff && grad[idx] <= shGradEff) {
            return 2;
          }
          return 0;
        };

        const isBg = new Uint8Array(N);
        const queue = new Int32Array(N);
        let qh = 0, qt = 0;

        const trySeed = (x, y) => {
          const idx = y * W + x;
          if (isBg[idx]) return;
          if (classifyBackdrop(x, y, idx) > 0) { isBg[idx] = 1; queue[qt++] = idx; }
        };
        for (let x = 0; x < W; x++) { trySeed(x, 0); trySeed(x, H - 1); }
        for (let y = 0; y < H; y++) { trySeed(0, y); trySeed(W - 1, y); }

        while (qh < qt) {
          const idx = queue[qh++];
          const cx = idx % W, cy = (idx - cx) / W;
          const cr = curR[idx], cg = curG[idx], cb = curB[idx];
          const dirs = [[-1,0],[1,0],[0,-1],[0,1]];
          for (let k = 0; k < 4; k++) {
            const nx = cx + dirs[k][0], ny = cy + dirs[k][1];
            if (nx < 0 || nx >= W || ny < 0 || ny >= H) continue;
            const nIdx = ny * W + nx;
            if (isBg[nIdx]) continue;
            const cls = classifyBackdrop(nx, ny, nIdx);
            if (cls === 0) continue;
            const dStep = Math.hypot(curR[nIdx] - cr, curG[nIdx] - cg, curB[nIdx] - cb);
            if (dStep <= (cls === 2 ? stepTol * 1.35 : stepTol)) {
              isBg[nIdx] = 1;
              queue[qt++] = nIdx;
            }
          }
        }

        // 4. Thin shadow-rim filament cleanup: remove <=8px neutral-chroma fringes bracketed by background on opposite sides
        const radThin = Math.max(6, Math.round(Math.min(W, H) * 0.012));
        for (let pass = 0; pass < 3; pass++) {
          const toDrop = [];
          for (let y = 1; y < H - 1; y++) {
            for (let x = 1; x < W - 1; x++) {
              const idx = y * W + x;
              if (isBg[idx]) continue;
              const [er, eg, eb] = evalBg(x, y);
              const r = curR[idx], g = curG[idx], b = curB[idx];
              const lumDiff = 0.299 * (r - er) + 0.587 * (g - eg) + 0.114 * (b - eb);
              const chromaDiff = Math.hypot((r - g) - (er - eg), (g - b) - (eg - eb));
              if (lumDiff > brightGuard * 1.2 || -lumDiff > shadowTol || chromaDiff > 16) continue;
              let bgUp = false, bgDn = false, bgLt = false, bgRt = false;
              for (let k = 1; k <= radThin; k++) {
                if (!bgUp && (y - k < 0 || isBg[(y - k) * W + x])) bgUp = true;
                if (!bgDn && (y + k >= H || isBg[(y + k) * W + x])) bgDn = true;
                if (!bgLt && (x - k < 0 || isBg[y * W + (x - k)])) bgLt = true;
                if (!bgRt && (x + k >= W || isBg[y * W + (x + k)])) bgRt = true;
              }
              if ((bgUp && bgDn) || (bgLt && bgRt)) toDrop.push(idx);
            }
          }
          if (!toDrop.length) break;
          for (let k = 0; k < toDrop.length; k++) isBg[toDrop[k]] = 1;
        }

        // 4b. --deshadow: strip protruding bottom studio cast-shadow wedges outside the upper/mid subject silhouette
        if (DESHADOW) {
          let fgMinY = H, fgMaxY = 0;
          for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
              if (!isBg[y * W + x]) {
                if (y < fgMinY) fgMinY = y;
                if (y > fgMaxY) fgMaxY = y;
              }
            }
          }
          const fgH = Math.max(1, fgMaxY - fgMinY + 1);
          const coreEndY = fgMinY + Math.floor(fgH * 0.72);
          let coreMinX = W, coreMaxX = 0;
          for (let y = fgMinY; y <= coreEndY; y++) {
            for (let x = 0; x < W; x++) {
              if (!isBg[y * W + x]) {
                if (x < coreMinX) coreMinX = x;
                if (x > coreMaxX) coreMaxX = x;
              }
            }
          }
          const floorStartY = fgMinY + Math.floor(fgH * 0.66);
          const shQueue = new Int32Array(N);
          let sqh = 0, sqt = 0;
          const isFloorShadowPx = (x, y, idx, allowDeep = false) => {
            const [er, eg, eb] = evalBg(x, y);
            const r = curR[idx], g = curG[idx], b = curB[idx];
            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const lumDiff = lum - (0.299 * er + 0.587 * eg + 0.114 * eb);
            const chromaDiff = Math.hypot((r - g) - (er - eg), (g - b) - (eg - eb));
            if (allowDeep) {
              return lum > 36 && lumDiff < 10 && -lumDiff <= shadowTol * 2.4 && chromaDiff <= 32 && grad[idx] <= edgeBarrier * 1.65;
            }
            return lum > 68 && lumDiff < 8 && -lumDiff <= shadowTol * 1.8 && chromaDiff <= 30;
          };
          const footStartY = fgMinY + Math.floor(fgH * 0.84);
          for (let y = floorStartY; y <= fgMaxY; y++) {
            for (let x = 1; x < W - 1; x++) {
              const idx = y * W + x;
              if (isBg[idx]) continue;
              const outsideCore = x < coreMinX - 4 || x > coreMaxX + 4;
              const adjBg = isBg[idx - 1] || isBg[idx + 1] || (y > 0 && isBg[idx - W]) || (y < H - 1 && isBg[idx + W]);
              const footBorderShadow = y >= footStartY && adjBg && isFloorShadowPx(x, y, idx, true);
              if ((outsideCore && isFloorShadowPx(x, y, idx, false)) || footBorderShadow) {
                isBg[idx] = 1;
                shQueue[sqt++] = idx;
              }
            }
          }
          while (sqh < sqt) {
            const p = shQueue[sqh++];
            const px = p % W, py = (p - px) / W;
            const dirs = [[-1,0],[1,0],[0,-1],[0,1]];
            for (let k = 0; k < 4; k++) {
              const nx = px + dirs[k][0], ny = py + dirs[k][1];
              if (nx < 0 || nx >= W || ny < floorStartY || ny >= H) continue;
              const q = ny * W + nx;
              if (isBg[q]) continue;
              const deepOk = ny >= footStartY && isFloorShadowPx(nx, ny, q, true);
              if (deepOk || (isFloorShadowPx(nx, ny, q, false) && grad[q] <= edgeBarrier * 2.8)) {
                isBg[q] = 1;
                shQueue[sqt++] = q;
              }
            }
          }
          // Strip thin protruding horizontal contact-shadow lips along the bottom 12% of the foot
          const lipStartY = fgMinY + Math.floor(fgH * 0.88);
          const maxLipThick = Math.max(12, Math.round(fgH * 0.032));
          for (let pass = 0; pass < 2; pass++) {
            const dropLip = [];
            for (let x = 0; x < W; x++) {
              let runStart = -1;
              for (let y = lipStartY; y <= fgMaxY + 1; y++) {
                const solid = y <= fgMaxY && !isBg[y * W + x];
                if (solid && runStart < 0) runStart = y;
                else if (!solid && runStart >= 0) {
                  const runLen = y - runStart;
                  const topExposed = runStart > lipStartY && isBg[(runStart - 1) * W + x];
                  if (topExposed && runLen <= maxLipThick) {
                    for (let yy = runStart; yy < y; yy++) dropLip.push(yy * W + x);
                  }
                  runStart = -1;
                }
              }
            }
            if (!dropLip.length) break;
            for (let k = 0; k < dropLip.length; k++) isBg[dropLip[k]] = 1;
          }
        }

        // 5. Connected-component cleanup: drop tiny dust & low-contrast backdrop islands detached from main subject
        const visited = new Uint8Array(N);
        const minCompPx = Math.max(24, Math.floor(N * 0.002));
        const compBuf = new Int32Array(N);
        const components = [];
        for (let i = 0; i < N; i++) {
          if (isBg[i] || visited[i]) continue;
          let ch = 0, ct = 0, distSumC = 0, touchesBorder = false;
          visited[i] = 1;
          compBuf[ct++] = i;
          while (ch < ct) {
            const p = compBuf[ch++];
            const px = p % W, py = (p - px) / W;
            if (px <= 1 || px >= W - 2 || py <= 1 || py >= H - 2) touchesBorder = true;
            const [er, eg, eb] = evalBg(px, py);
            distSumC += Math.hypot(curR[p] - er, curG[p] - eg, curB[p] - eb);
            if (px > 0) { const q = p - 1; if (!isBg[q] && !visited[q]) { visited[q] = 1; compBuf[ct++] = q; } }
            if (px < W - 1) { const q = p + 1; if (!isBg[q] && !visited[q]) { visited[q] = 1; compBuf[ct++] = q; } }
            if (py > 0) { const q = p - W; if (!isBg[q] && !visited[q]) { visited[q] = 1; compBuf[ct++] = q; } }
            if (py < H - 1) { const q = p + W; if (!isBg[q] && !visited[q]) { visited[q] = 1; compBuf[ct++] = q; } }
          }
          const pixels = compBuf.slice(0, ct);
          components.push({ size: ct, meanBgDist: distSumC / Math.max(1, ct), touchesBorder, pixels });
        }
        const maxCompSize = components.reduce((m, c) => Math.max(m, c.size), 0);
        for (const comp of components) {
          const isTinyDust = comp.size < minCompPx;
          const isBackdropIsland = comp.size < maxCompSize * 0.22 && comp.meanBgDist < localTol * 1.45;
          const isBorderShadowStub = comp.touchesBorder && comp.size < maxCompSize * 0.18 && comp.meanBgDist < shadowTol * 0.7;
          if (isTinyDust || isBackdropIsland || isBorderShadowStub) {
            for (let k = 0; k < comp.pixels.length; k++) isBg[comp.pixels[k]] = 1;
          }
        }

        // 5. Compute foreground alpha with soft 1..FEATHER px edge ramp & gentle halo spill cleanup
        const distToBgPx = new Uint8Array(N);
        distToBgPx.fill(255);
        for (let i = 0; i < N; i++) if (isBg[i]) distToBgPx[i] = 0;
        for (let pass = 1; pass <= FEATHER + 1; pass++) {
          for (let y = 1; y < H - 1; y++) {
            for (let x = 1; x < W - 1; x++) {
              const idx = y * W + x;
              if (distToBgPx[idx] <= pass) continue;
              const minNb = Math.min(distToBgPx[idx-1], distToBgPx[idx+1], distToBgPx[idx-W], distToBgPx[idx+W]);
              if (minNb + 1 < distToBgPx[idx]) distToBgPx[idx] = minNb + 1;
            }
          }
        }

        let opaqueCount = 0;
        for (let i = 0; i < N; i++) {
          const o = i * 4;
          if (isBg[i]) {
            d[o + 3] = 0;
          } else if (FEATHER > 0 && distToBgPx[i] <= FEATHER) {
            const x = i % W, y = (i - x) / W;
            const [er, eg, eb] = evalBg(x, y);
            const ratio = distToBgPx[i] / (FEATHER + 0.55);
            const distBg = Math.hypot(d[o] - er, d[o+1] - eg, d[o+2] - eb);
            const colorFactor = Math.min(1, Math.max(0.2, distBg / Math.max(1, localTol)));
            const aNorm = Math.min(1, ratio * 0.72 + colorFactor * 0.42);
            const alpha = Math.round(255 * aNorm);
            // Mild edge color decontamination: pull semi-transparent border pixels away from studio backdrop tint
            if (aNorm > 0.08 && aNorm < 0.96) {
              const decontam = Math.min(0.45, (1 - aNorm) * 0.6);
              d[o] = Math.max(0, Math.min(255, Math.round(d[o] + (d[o] - er) * decontam)));
              d[o + 1] = Math.max(0, Math.min(255, Math.round(d[o + 1] + (d[o + 1] - eg) * decontam)));
              d[o + 2] = Math.max(0, Math.min(255, Math.round(d[o + 2] + (d[o + 2] - eb) * decontam)));
            }
            d[o + 3] = alpha;
            if (alpha > 32) opaqueCount++;
          } else {
            opaqueCount++;
          }
        }

        ctx.putImageData(imgData, 0, 0);
        let outW = W, outH = H, dataUrl = '';
        if (TRIM && opaqueCount > 0) {
          let minX = W, minY = H, maxX = 0, maxY = 0;
          for (let y = 0; y < H; y++) {
            const row = y * W;
            for (let x = 0; x < W; x++) {
              if (d[(row + x) * 4 + 3] > 20) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }
          if (maxX > minX && maxY > minY) {
            const sx = Math.max(0, minX - TRIM_PAD);
            const sy = Math.max(0, minY - TRIM_PAD);
            const sw = Math.min(W - sx, (maxX - minX + 1) + TRIM_PAD * 2);
            const sh = Math.min(H - sy, (maxY - minY + 1) + TRIM_PAD * 2);
            const tc = document.createElement('canvas');
            tc.width = sw; tc.height = sh;
            tc.getContext('2d').drawImage(c, sx, sy, sw, sh, 0, 0, sw, sh);
            outW = sw; outH = sh;
            dataUrl = tc.toDataURL('image/png');
          } else {
            dataUrl = c.toDataURL('image/png');
          }
        } else {
          dataUrl = c.toDataURL('image/png');
        }
        const opaquePct = +((opaqueCount / N) * 100).toFixed(1);
        await fetch('/done', { method: 'POST', body: JSON.stringify({ width: outW, height: outH, opaquePct, transparentPct: +(100 - opaquePct).toFixed(1), trimmed: Boolean(TRIM && (outW !== W || outH !== H)), bgRgb: [bgR, bgG, bgB], dataUrl }) });
      } catch (e) {
        await fetch('/fail', { method: 'POST', body: String((e && e.stack) || e) });
      }
    })();
  </script></body></html>`;

  const res = await runChromeCanvasJob(browser, workerHtml, { [route]: absIn }, 60000);
  const b64 = String(res.dataUrl || '').replace(/^data:image\/png;base64,/, '');
  const pngBuf = Buffer.from(b64, 'base64');
  fs.writeFileSync(absOut, pngBuf);
  let warning = null;
  if (res.opaquePct < 5) warning = `Very low opaque foreground (${res.opaquePct}%); lower --tolerance for better subject preservation.`;
  else if (res.opaquePct > 96) warning = `Minimal background removed (${res.transparentPct}% transparent); increase --tolerance or use uniform studio backdrop.`;
  return {
    method: 'chrome-canvas-matte',
    outPath: absOut,
    width: res.width,
    height: res.height,
    bytes: pngBuf.length,
    opaquePct: res.opaquePct,
    transparentPct: res.transparentPct,
    bgRgb: res.bgRgb,
    warning,
  };
}

async function cmdCutout() {
  const inputPath = getFlag('--cutout', null);
  const outPath = getFlag('--out', null);
  if (!inputPath || inputPath === 'true' || !outPath) {
    throw new Error('Usage: --cutout <inputImage> --out <output.png> [--mode auto|rembg|canvas] [--tolerance 34] [--feather 2]');
  }
  const mode = getFlag('--mode', 'auto');
  const tolerance = Number(getFlag('--tolerance', '34'));
  const feather = Number(getFlag('--feather', '2'));
  const trim = argv.includes('--trim');
  const deshadow = argv.includes('--deshadow');
  const res = await runCutoutPipeline(inputPath, outPath, { mode, tolerance, feather, trim, deshadow });
  console.log(
    `[CUTOUT] method=${res.method} | ${res.width || '?'}x${res.height || '?'} | opaque=${res.opaquePct ?? 'n/a'}% transparent=${res.transparentPct ?? 'n/a'}% | ${(res.bytes / 1024).toFixed(1)} KB -> ${res.outPath}`
  );
  if (res.warning) console.warn(`[CUTOUT WARN] ${res.warning}`);
}

const imageProviderKeys = {
  gemini: ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GENAI_API_KEY'],
  openai: ['OPENAI_API_KEY'],
  fal: ['FAL_KEY', 'FAL_API_KEY'],
  together: ['TOGETHER_API_KEY'],
  bfl: ['BFL_API_KEY'],
};

function modelRestriction(id, models, model) {
  if (!model) return null;
  if (models) return models.includes(model) ? null : `Model is outside the approved list for "${id}"`;
  return id === 'fal' || id === 'bfl' || id === GROK_CLI_PROVIDER_ID ? `Provider "${id}" does not support --model override` : null;
}

// ---------------------------------------------------------------------------
// CLI-login image providers (subscription/browser auth instead of API keys)
// ---------------------------------------------------------------------------
// Some agent CLIs ship a built-in image tool that runs on the user's existing
// browser login. Gestalt drives them headlessly. Credentials stay inside the CLI:
// the engine only checks that a login file exists, and never reads or forwards it.
const GROK_CLI_PROVIDER_ID = 'grok-cli';
const GROK_CLI_ASPECTS = [['1:1', 1], ['2:3', 2 / 3], ['3:2', 3 / 2], ['9:16', 9 / 16], ['16:9', 16 / 9]];

function nearestGrokAspect(width, height) {
  const r = Math.log(Math.max(1, width) / Math.max(1, height));
  let best = GROK_CLI_ASPECTS[0];
  for (const a of GROK_CLI_ASPECTS) {
    if (Math.abs(Math.log(a[1]) - r) < Math.abs(Math.log(best[1]) - r)) best = a;
  }
  return best[0];
}

function detectGrokCliLogin() {
  const bin = whichBinary('grok');
  if (!bin) return { available: false, bin: null, credentialSource: null };
  const loginFile = getCandidateHomes().some((h) => fs.existsSync(path.join(h, '.grok', 'auth.json')));
  if (loginFile) return { available: true, bin, credentialSource: 'cli-login:grok' };
  // The Grok CLI also honours XAI_API_KEY, but only from its own process environment
  // (it does not read project .env files), so only the inherited env counts here.
  if (typeof process.env.XAI_API_KEY === 'string' && process.env.XAI_API_KEY.trim()) {
    return { available: true, bin, credentialSource: 'cli-env:XAI_API_KEY' };
  }
  return { available: false, bin, credentialSource: null, reason: 'grok CLI found but not logged in (run `grok login`)' };
}

function parseGrokHeadlessJson(stdout) {
  const text = String(stdout || '').trim();
  try { return JSON.parse(text); } catch {}
  const start = text.lastIndexOf('\n{');
  if (start >= 0) {
    try { return JSON.parse(text.slice(start + 1)); } catch {}
  }
  return null;
}

function findGrokSessionImage({ sessionCwds, sessionId, fileStem }) {
  const roots = getCandidateHomes().map((h) => path.join(h, '.grok', 'sessions'));
  const encoded = [...new Set(sessionCwds.filter(Boolean).map((c) => encodeURIComponent(c)))];
  const matchIn = (dir) => {
    if (!fs.existsSync(dir)) return null;
    const hit = fs.readdirSync(dir).find((f) => f === fileStem || f.startsWith(`${fileStem}.`));
    return hit ? path.join(dir, hit) : null;
  };
  for (const root of roots) {
    for (const enc of encoded) {
      if (sessionId) {
        const hit = matchIn(path.join(root, enc, sessionId, 'images'));
        if (hit) return hit;
      }
      const cwdDir = path.join(root, enc);
      if (!fs.existsSync(cwdDir)) continue;
      for (const s of fs.readdirSync(cwdDir)) {
        const hit = matchIn(path.join(cwdDir, s, 'images'));
        if (hit) return hit;
      }
    }
  }
  return null;
}

function runGrokCliImage({ bin, prompt, width, height, timeoutMs }) {
  const aspect = nearestGrokAspect(width, height);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'gestalt-grok-'));
  const fileStem = `gestalt_${Date.now()}_${randomUUID().slice(0, 8)}`;
  try {
    const toolArgs = JSON.stringify({ prompt, aspect_ratio: aspect, filename: fileStem });
    const instruction = 'Call the image_gen tool exactly once with exactly these JSON arguments and nothing else: '
      + `${toolArgs}\nDo not change the prompt. Reply only with DONE or the error message.`;
    const r = spawnSync(bin, [
      '-p', instruction,
      '--tools', 'image_gen',
      '--reasoning-effort', 'low',
      '--max-turns', '4',
      '--disable-web-search',
      '--no-subagents',
      '--no-memory',
      '--always-approve',
      '--output-format', 'json',
    ], { cwd: work, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024, windowsHide: true });
    if (r.error) throw new Error(`grok CLI failed to run: ${r.error.code || r.error.message}`);
    const res = parseGrokHeadlessJson(r.stdout);
    if (r.status !== 0 || !res || res.is_error) {
      const detail = (res?.result || res?.text || r.stderr || r.stdout || `exit ${r.status}`).toString().trim();
      throw new Error(`grok CLI image_gen failed: ${detail.slice(0, 240)}`);
    }
    let realWork = work;
    try { realWork = fs.realpathSync(work); } catch {}
    const imgPath = findGrokSessionImage({
      sessionCwds: [res.cwd, realWork, work],
      sessionId: res.sessionId || res.session_id || null,
      fileStem,
    });
    if (!imgPath) {
      throw new Error(`grok CLI finished but no image_gen output was found (${String(res.result || res.text || '').trim().slice(0, 160)})`);
    }
    return { buffer: fs.readFileSync(imgPath), usedModel: `image_gen@${aspect}`, nativeTransparent: false };
  } finally {
    fs.rmSync(work, { recursive: true, force: true });
  }
}

function grokCliTimeoutMs() {
  const v = Number(process.env.GESTALT_GROK_CLI_TIMEOUT_MS);
  return Number.isFinite(v) && v >= 10000 ? v : 240000;
}

async function cmdGenImage() {
  const cwd = path.resolve(getFlag('--cwd', process.cwd()));
  const rawPrompt = getFlag('--prompt', getFlag('--gen-image', ''));
  const wantCutout = argv.includes('--cutout');
  const prompt = wantCutout && rawPrompt && rawPrompt !== 'true'
    ? `${rawPrompt}, isolated centered subject on clean uniform neutral studio background, crisp silhouette edges, no text, no frame`
    : rawPrompt;
  const transparentPrompt = wantCutout && rawPrompt && rawPrompt !== 'true'
    ? `${rawPrompt}, isolated centered subject on transparent background, crisp silhouette edges, no text, no frame`
    : rawPrompt;
  const outFlag = getFlag('--out', null);
  const requestedProvider = (getFlag('--provider', 'auto') || 'auto').toLowerCase();
  const requestedModel = getFlag('--model', null);
  const hasExplicitSize = getFlag('--size') !== null;
  const sizeStr = getFlag('--size', '1536x1024');
  const dryRun = argv.includes('--dry-run') || argv.includes('--list-providers');
  const { width, height } = parseSizeFlag(sizeStr, 1536, 1024);

  const userImgCfg = loadUserImageProvidersConfig(cwd, { probeOnly: dryRun });
  if (userImgCfg?.configError && !dryRun) {
    throw new Error(`Failed to parse ${userImgCfg.configPath}: ${userImgCfg.configError}`);
  }
  const customProviders = (userImgCfg?.providers || []).map((cp) => ({
    id: cp.id,
    label: cp.label,
    envVars: [],
    _custom: cp,
    models: cp.models,
    baseUrl: cp.displayBaseUrl,
    run: async (apiKey) => {
      const oaiSize = width > height ? '1536x1024' : width < height ? '1024x1536' : '1024x1024';
      const d3Size = width > height ? '1792x1024' : width < height ? '1024x1792' : '1024x1024';
      const tryModels = requestedModel ? [requestedModel] : cp.models;
      const modelErrors = [];
      const endpoint = resolveImagesGenerationsUrl(cp.baseUrl);
      const routerOrigin = cp.baseUrl ? new URL(cp.baseUrl).origin : null;
      for (const model of tryModels) {
        try {
          const supportsTrans = cp.supportsTransparentBg.includes(model);
          const useNativeTransparent = Boolean(wantCutout && supportsTrans);
          const reqSize = /(?:^|\/)gpt-image/i.test(model)
            ? oaiSize
            : /(?:^|\/)dall-e-3/i.test(model)
              ? d3Size
              : hasExplicitSize
                ? `${width}x${height}`
                : '1024x1024';
          const bodyObj = {
            model,
            prompt: useNativeTransparent ? transparentPrompt : prompt,
            n: 1,
            size: reqSize,
            ...(useNativeTransparent ? { background: 'transparent' } : {}),
          };
          const r = await httpsJsonRequest(endpoint, {
            headers: { Authorization: `Bearer ${apiKey}` },
            bodyObj,
            timeoutMs: 90000,
            allowPlaintextHttp: cp.allowPlaintextHttp,
            redactValues: [apiKey],
          });
          const d = r.json?.data?.[0];
          let buf = null;
          if (d?.b64_json) buf = decodeProviderImage(d.b64_json);
          else if (d?.url) buf = await httpsDownloadBuffer(d.url, { allowPrivateOrigin: isLocalAddress(r.address) ? routerOrigin : null });
          if (!buf) throw new Error('no image payload in response');
          return { buffer: buf, usedModel: model, nativeTransparent: useNativeTransparent };
        } catch (err) {
          modelErrors.push(`${model}: ${redactSecrets(err.message, [apiKey])}`);
        }
      }
      throw new Error(modelErrors.join(' ; '));
    },
  }));

  const builtinProviders = [
    {
      id: 'gemini',
      label: 'Google Imagen 3 / Gemini Image',
      envVars: imageProviderKeys.gemini,
      run: async (apiKey) => {
        const aspect = width > height ? '16:9' : width < height ? '3:4' : '1:1';
        if (requestedModel) {
          if (/^imagen/i.test(requestedModel)) {
            const r = await httpsJsonRequest(
              `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(requestedModel)}:predict?key=${encodeURIComponent(apiKey)}`,
              { bodyObj: { instances: [{ prompt }], parameters: { sampleCount: 1, aspectRatio: aspect } }, redactValues: [apiKey] }
            );
            const b64 = r.json?.predictions?.[0]?.bytesBase64Encoded;
            if (!b64) throw new Error(`Gemini model "${requestedModel}" returned no image`);
            return { buffer: decodeProviderImage(b64), usedModel: requestedModel, nativeTransparent: false };
          }
          const r2 = await httpsJsonRequest(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(requestedModel)}:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
              bodyObj: { contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } },
              redactValues: [apiKey],
            }
          );
          const parts = r2.json?.candidates?.[0]?.content?.parts || [];
          const imgPart = parts.find((p) => p.inlineData && p.inlineData.data);
          if (!imgPart) throw new Error(`Gemini model "${requestedModel}" returned no inlineData image`);
          return { buffer: decodeProviderImage(imgPart.inlineData.data), usedModel: requestedModel, nativeTransparent: false };
        }
        try {
          const r = await httpsJsonRequest(
            `https://generativelanguage.googleapis.com/v1beta/models/imagen-3.0-generate-002:predict?key=${encodeURIComponent(apiKey)}`,
            { bodyObj: { instances: [{ prompt }], parameters: { sampleCount: 1, aspectRatio: aspect } }, redactValues: [apiKey] }
          );
          const b64 = r.json?.predictions?.[0]?.bytesBase64Encoded;
          if (b64) return decodeProviderImage(b64);
        } catch {}
        const r2 = await httpsJsonRequest(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp-image-generation:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            bodyObj: {
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
            },
            redactValues: [apiKey],
          }
        );
        const parts = r2.json?.candidates?.[0]?.content?.parts || [];
        const imgPart = parts.find((p) => p.inlineData && p.inlineData.data);
        if (!imgPart) throw new Error('Gemini returned no inlineData image');
        return decodeProviderImage(imgPart.inlineData.data);
      },
    },
    {
      id: 'openai',
      label: 'OpenAI gpt-image-1 / dall-e-3',
      envVars: imageProviderKeys.openai,
      run: async (apiKey) => {
        const oaiSize = width > height ? '1536x1024' : width < height ? '1024x1536' : '1024x1024';
        if (requestedModel) {
          const supportsTrans = /^gpt-image/i.test(requestedModel);
          const r = await httpsJsonRequest('https://api.openai.com/v1/images/generations', {
            headers: { Authorization: `Bearer ${apiKey}` },
            bodyObj: {
              model: requestedModel,
              prompt: wantCutout && supportsTrans ? transparentPrompt : prompt,
              n: 1,
              size: supportsTrans ? oaiSize : '1024x1024',
              ...(wantCutout && supportsTrans ? { background: 'transparent' } : {}),
              ...(!supportsTrans ? { response_format: 'b64_json' } : {}),
            },
            redactValues: [apiKey],
          });
          const d = r.json?.data?.[0];
          const buf = d?.b64_json ? decodeProviderImage(d.b64_json) : (d?.url ? await httpsDownloadBuffer(d.url) : null);
          if (!buf) throw new Error(`OpenAI model "${requestedModel}" returned no image payload`);
          return { buffer: buf, usedModel: requestedModel, nativeTransparent: Boolean(wantCutout && supportsTrans) };
        }
        try {
          const r = await httpsJsonRequest('https://api.openai.com/v1/images/generations', {
            headers: { Authorization: `Bearer ${apiKey}` },
            bodyObj: {
              model: 'gpt-image-1',
              prompt: wantCutout ? transparentPrompt : prompt,
              n: 1,
              size: oaiSize,
              ...(wantCutout ? { background: 'transparent' } : {}),
            },
            redactValues: [apiKey],
          });
          const d = r.json?.data?.[0];
          if (d?.b64_json) return { buffer: decodeProviderImage(d.b64_json), usedModel: 'gpt-image-1', nativeTransparent: wantCutout };
          if (d?.url) return { buffer: await httpsDownloadBuffer(d.url), usedModel: 'gpt-image-1', nativeTransparent: wantCutout };
        } catch {}
        const d3Size = width > height ? '1792x1024' : width < height ? '1024x1792' : '1024x1024';
        const r2 = await httpsJsonRequest('https://api.openai.com/v1/images/generations', {
          headers: { Authorization: `Bearer ${apiKey}` },
          bodyObj: { model: 'dall-e-3', prompt, n: 1, size: d3Size, response_format: 'b64_json' },
          redactValues: [apiKey],
        });
        const b64 = r2.json?.data?.[0]?.b64_json;
        if (!b64) throw new Error('OpenAI returned no image payload');
        return { buffer: decodeProviderImage(b64), usedModel: 'dall-e-3', nativeTransparent: false };
      },
    },
    {
      id: 'fal',
      label: 'fal.ai FLUX 1.1 Pro',
      envVars: imageProviderKeys.fal,
      run: async (apiKey) => {
        if (requestedModel) throw new Error(`Provider "fal" does not support --model override ("${requestedModel}")`);
        const r = await httpsJsonRequest('https://fal.run/fal-ai/flux-pro/v1.1', {
          headers: { Authorization: `Key ${apiKey}` },
          bodyObj: { prompt, image_size: { width, height }, num_images: 1 },
          redactValues: [apiKey],
        });
        const url = r.json?.images?.[0]?.url;
        if (!url) throw new Error('fal.ai returned no image url');
        return await httpsDownloadBuffer(url);
      },
    },
    {
      id: 'together',
      label: 'Together AI FLUX.1',
      envVars: imageProviderKeys.together,
      run: async (apiKey) => {
        const model = requestedModel || 'black-forest-labs/FLUX.1-schnell-Free';
        const r = await httpsJsonRequest('https://api.together.xyz/v1/images/generations', {
          headers: { Authorization: `Bearer ${apiKey}` },
          bodyObj: {
            model,
            prompt,
            width: Math.min(1440, Math.round(width / 16) * 16),
            height: Math.min(1440, Math.round(height / 16) * 16),
            steps: 4,
            n: 1,
            response_format: 'b64_json',
          },
          redactValues: [apiKey],
        });
        const b64 = r.json?.data?.[0]?.b64_json;
        if (!b64) throw new Error('Together returned no b64_json');
        return { buffer: decodeProviderImage(b64), usedModel: model, nativeTransparent: false };
      },
    },
    {
      id: 'bfl',
      label: 'Black Forest Labs FLUX Pro 1.1',
      envVars: imageProviderKeys.bfl,
      run: async (apiKey) => {
        if (requestedModel) throw new Error(`Provider "bfl" does not support --model override ("${requestedModel}")`);
        const sub = await httpsJsonRequest('https://api.bfl.ml/v1/flux-pro-1.1', {
          headers: { 'X-Key': apiKey },
          bodyObj: { prompt, width: Math.round(width / 32) * 32, height: Math.round(height / 32) * 32 },
          redactValues: [apiKey],
        });
        const reqId = sub.json?.id;
        if (!reqId) throw new Error('BFL returned no task id');
        for (let poll = 0; poll < 25; poll++) {
          await new Promise((r) => setTimeout(r, 1500));
          const st = await httpsJsonRequest(`https://api.bfl.ml/v1/get_result?id=${encodeURIComponent(reqId)}`, {
            method: 'GET',
            headers: { 'X-Key': apiKey },
            redactValues: [apiKey],
          });
          if (st.json?.status === 'Ready' && st.json?.result?.sample) {
            return await httpsDownloadBuffer(st.json.result.sample);
          }
          if (st.json?.status === 'Error') throw new Error('BFL generation error');
        }
        throw new Error('BFL polling timeout');
      },
    },
  ];

  // CLI-login providers run after API-key providers: they need no key, but are slower
  // (one headless agent turn per image) and bound to the user's subscription quota.
  const cliLoginProviders = [
    {
      id: GROK_CLI_PROVIDER_ID,
      label: 'Grok Build CLI image_gen (browser login)',
      envVars: [],
      _cliLogin: () => detectGrokCliLogin(),
      run: async (_unused, login) => runGrokCliImage({
        bin: login.bin,
        prompt,
        width,
        height,
        timeoutMs: grokCliTimeoutMs(),
      }),
    },
  ];

  const providers = userImgCfg && (userImgCfg.mode === 'strict' || userImgCfg.configError)
    ? customProviders
    : [...customProviders, ...builtinProviders, ...cliLoginProviders];

  const resolvedChain = providers
    .filter((p) => requestedProvider === 'auto' || p.id === requestedProvider)
    .map((p) => {
      const restriction = modelRestriction(p.id, p.models, requestedModel);
      if (p._custom) {
        return {
          ...p, restriction,
          credPresent: p._custom.credPresent,
          credMeta: p._custom.credMeta,
          _secret: p._custom._secret,
        };
      }
      if (p._cliLogin) {
        const login = p._cliLogin();
        return {
          ...p, restriction,
          credPresent: login.available,
          credMeta: login.credentialSource,
          _secret: null,
          _login: login,
          ...(login.available ? {} : { _unavailableReason: login.reason || 'grok CLI not installed' }),
        };
      }
      const cred = resolveRuntimeSecret(cwd, p.envVars);
      return { ...p, restriction, credPresent: Boolean(cred), credMeta: cred ? `${cred.source}:${cred.keyName}` : null, _secret: cred ? cred.value : null };
    });

  const active = resolvedChain.filter((p) => p.credPresent && !p.restriction);
  if (dryRun) {
    console.log(
      JSON.stringify(
        {
          schemaVersion: 'gestalt-gen-image-v4.2',
          mode: 'dry-run',
          providerPolicy: userImgCfg?.configError ? 'error' : (userImgCfg ? userImgCfg.mode : 'auto'),
          configPath: userImgCfg ? userImgCfg.configPath : null,
          ...(userImgCfg?.configError ? { configError: userImgCfg.configError } : {}),
          requestedProvider,
          requestedModel: requestedModel || null,
          cutout: wantCutout,
          targetSize: { width, height },
          configuredCount: active.length,
          chain: resolvedChain.map((x) => ({
            id: x.id,
            label: x.label,
            ready: x.credPresent && !x.restriction,
            ...(x.restriction ? { reason: x.restriction } : x._unavailableReason ? { reason: x._unavailableReason } : {}),
            credentialSource: x.credMeta,
            ...(x.baseUrl ? { baseUrl: x.baseUrl } : {}),
            ...(x.models ? { models: x.models } : {}),
          })),
          fallbackNote:
            userImgCfg && (userImgCfg.mode === 'strict' || userImgCfg.configError)
              ? 'Strict image provider allowlist active (or config invalid); unlisted providers and Tier 1 fallback are blocked.'
              : 'When configuredCount === 0, Gestalt automatically uses Tier 1 session-native GenerateImage / MCP tools (optionally followed by --cutout) or local CLI (mflux/ComfyUI) discovered by --probe-env.',
        },
        null,
        2
      )
    );
    return;
  }

  if (!prompt || prompt === 'true' || !outFlag) {
    throw new Error('Usage: --gen-image --prompt "<prompt>" --out <path.png> [--provider auto|<custom>|gemini|openai|fal|together|bfl|grok-cli] [--model <id>] [--size 1536x1024] [--cutout] [--dry-run]');
  }

  if (!active.length) {
    const incompatible = resolvedChain.find((p) => p.restriction);
    if (incompatible) throw new Error(incompatible.restriction);
    throw new Error(
      `No image API key found in env/.env or image-providers.json, and no logged-in image CLI (e.g. \`grok login\`) for provider="${requestedProvider}".`
    );
  }

  const knownSecrets = active.map((x) => x._secret).filter(Boolean);
  const errors = [];
  for (const p of active) {
    try {
      const res = await p.run(p._secret, p._login);
      const imgBuf = Buffer.isBuffer(res) ? res : res.buffer;
      const usedModel = Buffer.isBuffer(res) ? null : res.usedModel;
      const nativeTransparent = Buffer.isBuffer(res) ? p.id === 'openai' : Boolean(res.nativeTransparent);
      const absOut = path.resolve(outFlag);
      fs.mkdirSync(path.dirname(absOut), { recursive: true });
      fs.writeFileSync(absOut, imgBuf);
      console.log(`[GEN-IMAGE] Provider=${p.id}${usedModel ? `/${usedModel}` : ''} (${p.credMeta}) | ${(imgBuf.length / 1024).toFixed(1)} KB -> ${absOut}`);
      if (wantCutout && !nativeTransparent) {
        const cutRes = await runCutoutPipeline(absOut, absOut, { mode: 'auto', tolerance: 34, feather: 2 });
        console.log(`[GEN-IMAGE CUTOUT] method=${cutRes.method} | opaque=${cutRes.opaquePct ?? 'n/a'}% -> ${absOut}`);
      }
      return;
    } catch (err) {
      errors.push(`${p.id}: ${redactSecrets(err.message, knownSecrets)}`);
    }
  }
  throw new Error(`All configured image providers failed -> ${redactSecrets(errors.join(' | '), knownSecrets)}`);
}

// ---------------------------------------------------------------------------
// 11. --steal-dna: Precision Reference DNA + Executable Taste Canvas Extractor
//     (Image / Video / URL / HTML / TSX -> ref-dna.json + optional Taste Canvas)
// ---------------------------------------------------------------------------
function escapeHtmlAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function slugifyTasteName(input) {
  return String(input || 'reference')
    .replace(/^https?:\/\//i, '')
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'reference';
}

function buildTasteRulesAndTokens({ raw, domOrganTokens, videoTiming, whitespaceTargetPct, recommendedManifold }) {
  const pal = raw.palette;
  const shares = Array.isArray(pal.areaShares) && pal.areaShares.length ? pal.areaShares : (pal.swatches || []).map((s) => ({
    hex: s.hex,
    sharePct: s.pct ?? 0,
    lum: Math.round((s.lum ?? 0.5) * 100),
    sat: Math.round((s.sat ?? 0) * 100),
  }));
  const top1 = shares[0] || { hex: pal.bg, sharePct: 55 };
  const accentShare = shares.find((s) => s.hex.toLowerCase() === String(pal.accent || '').toLowerCase());
  const isDark = pal.polarity === 'dark';
  const displayFont = domOrganTokens?.displayFont || (isDark ? 'Barlow Condensed' : 'Space Grotesk');
  const bodyFont = domOrganTokens?.bodyFont || 'Inter';
  const monoFont = domOrganTokens?.monoFont || 'IBM Plex Mono';

  const tasteTokens = {
    '--taste-ground': pal.bg,
    '--taste-surface': pal.surface,
    '--taste-ink': pal.ink,
    '--taste-ink-soft': pal.muted,
    '--taste-line': isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(17, 17, 17, 0.12)',
    '--taste-accent': pal.accent,
    '--taste-font-display': `"${displayFont}", "Space Grotesk", system-ui, sans-serif`,
    '--taste-font-body': `"${bodyFont}", "Inter", system-ui, sans-serif`,
    '--taste-font-mono': `"${monoFont}", ui-monospace, monospace`,
    '--taste-radius': domOrganTokens?.ctaRadius || domOrganTokens?.borderRadius || (isDark ? '2px' : '8px'),
    '--taste-ease': (domOrganTokens?.hoverDiffs?.[0]?.transition && /cubic-bezier|ease/.test(domOrganTokens.hoverDiffs[0].transition))
      ? domOrganTokens.hoverDiffs[0].transition
      : '140ms ease-out',
  };

  const rules = [];
  const accentNote = accentShare ? `${pal.accent} accent (${accentShare.sharePct}%)` : `${pal.accent} accent`;
  rules.push(
    `Ground ${pal.bg} (${top1.sharePct}%), surface ${pal.surface}, ink ${pal.ink}, ${accentNote}; ${isDark ? `${pal.darkPct ?? 70}% dark` : `${pal.lightPct ?? 70}% light`} field.`
  );
  if (domOrganTokens) {
    const hSize = domOrganTokens.displaySize || '48px';
    const hWeight = domOrganTokens.displayWeight || '600';
    const hTrack = domOrganTokens.displayTracking && domOrganTokens.displayTracking !== 'normal' ? `, tracking ${domOrganTokens.displayTracking}` : '';
    const bSize = domOrganTokens.bodySize || '15px';
    rules.push(`Type: ${displayFont} ${hWeight} at ${hSize}${hTrack}; body ${bodyFont} at ${bSize}; radius ${tasteTokens['--taste-radius']}.`);
  } else {
    rules.push(`Type: ${displayFont} display with tight -0.025em tracking paired with ${bodyFont} body (15/24) and ${monoFont} 11px labels.`);
  }
  const lumContrastPct = Math.round((raw.features?.[1] || 0.2) * 100);
  const clutterCapPct = Math.max(18, Math.min(55, Math.round((raw.features?.[9] || 0.25) * 100) + 8));
  rules.push(`Composition: keep ~${whitespaceTargetPct}% open breathing field, luminance spread ${lumContrastPct}%, and detail clutter <= ${clutterCapPct}%.`);

  if (videoTiming && videoTiming.cutCount > 0) {
    const blinkTxt = videoTiming.blinkCadenceMs ? `; blink/step pulse ~${videoTiming.blinkCadenceMs}ms` : '';
    rules.push(`Motion: ${videoTiming.cutCount} hard cuts (${videoTiming.minCutMs}-${videoTiming.maxCutMs}ms, median ${videoTiming.medianCutMs}ms)${blinkTxt}.`);
  } else if (domOrganTokens?.hoverDiffs?.length) {
    const hd = domOrganTokens.hoverDiffs[0];
    const changedKeys = Object.keys(hd.changes || {}).slice(0, 3).join('/');
    const dur = hd.transitionDuration || '140ms';
    rules.push(`States: interactive hover shifts ${changedKeys || 'color/bg'} in ${dur} with <= 4px displacement.`);
  } else {
    rules.push(`Hairlines: 1px structural rules at ${isDark ? '14% white' : '12% ink'}; keep accent fill under 18% of canvas area.`);
  }

  const trimmedRules = rules.slice(0, 6).map((r) => (r.length > 128 ? r.slice(0, 125).trimEnd() + '...' : r));
  const feels = isDark
    ? `high-contrast ${recommendedManifold} on dark ground (${pal.bg}) with disciplined ${pal.accent} signal accents`
    : `structured ${recommendedManifold} on ${pal.bg} ground with ~${whitespaceTargetPct}% breathing room and ${pal.accent} accent`;
  const avoid = isDark
    ? 'washed-out grey drop shadows, generic purple gradients, >2 simultaneous saturated accents, uncalibrated corner-stamp clutter'
    : 'muddy dark cards, ungrounded neon glows, decorative fraction/corner stamps, oversized border clutter';
  const swaps = domOrganTokens?.loadedWebFonts?.length
    ? `detected: ${domOrganTokens.loadedWebFonts.slice(0, 4).join(', ')} (swap non-free faces to closest open-license grotesque/serif)`
    : `display -> ${displayFont} (open-license swap); body -> ${bodyFont}; mono -> ${monoFont}`;

  return { tasteTokens, numericRules: trimmedRules, feels, swaps, avoid };
}

function buildTasteCanvasHtml({ dnaDoc, sourceRelFile, isVideo }) {
  const pal = dnaDoc.palette;
  const isDark = pal.polarity === 'dark';
  const tokens = dnaDoc.tasteTokens || {};
  const shares = Array.isArray(pal.areaShares) && pal.areaShares.length
    ? pal.areaShares
    : (pal.swatches || []).map((s, idx) => ({
        hex: s.hex,
        sharePct: s.pct ?? 10,
        lum: Math.round((s.lum ?? 0.5) * 100),
        sat: Math.round((s.sat ?? 0) * 100),
        role: idx === 0 ? 'ground' : idx === 1 ? 'ink' : 'swatch',
      }));
  const rulesBlock = (dnaDoc.numericRules || []).map((r, i) => `${i === 0 ? 'Rules:  - ' : '        - '}${r}`).join('\n');
  const rootCss = Object.entries(tokens).map(([k, v]) => `      ${k}: ${v};`).join('\n');
  const canvasThemeVars = isDark
    ? '--canvas: #141414; --canvas-ink: #929292; --canvas-ink-strong: #ededed; --canvas-panel: rgba(24,24,24,0.92); --canvas-line: rgba(255,255,255,0.12);'
    : '--canvas: #e9e9e7; --canvas-ink: #5a5a58; --canvas-ink-strong: #151514; --canvas-panel: rgba(255,255,255,0.92); --canvas-line: rgba(17,17,17,0.12);';

  const bandSegments = shares.slice(0, 8).map((s) => {
    const flex = Math.max(2, Number(s.sharePct) || 4);
    return `<div class="band-seg" style="flex:${flex};background:${escapeHtmlAttr(s.hex)}" title="${escapeHtmlAttr(s.hex)} (${s.sharePct}%)"></div>`;
  }).join('');

  const swatchCards = shares.slice(0, 8).map((s) => `
      <div class="sw-card">
        <div class="sw-chip" style="background:${escapeHtmlAttr(s.hex)}"></div>
        <div class="sw-hex">${escapeHtmlAttr(s.hex)}</div>
        <div class="sw-meta">${escapeHtmlAttr(s.role || 'tone')} · ${s.sharePct}%</div>
      </div>`).join('');

  const dispName = (dnaDoc.organTokens?.displayFont || (isDark ? 'Barlow Condensed' : 'Space Grotesk')).replace(/["']/g, '');
  const bodyName = (dnaDoc.organTokens?.bodyFont || 'Inter').replace(/["']/g, '');
  const monoName = (dnaDoc.organTokens?.monoFont || 'IBM Plex Mono').replace(/["']/g, '');
  const gFontsUrl = 'https://fonts.googleapis.com/css2?family=' +
    [dispName, bodyName, monoName]
      .filter((f, idx, arr) => f && arr.indexOf(f) === idx && !/system-ui|sans-serif|serif|monospace|arial|helvetica/i.test(f))
      .map((f) => encodeURIComponent(f).replace(/%20/g, '+') + ':wght@400;500;600;700')
      .join('&family=') + '&display=swap';

  const scaleRows = (Array.isArray(dnaDoc.organTokens?.typeScale) && dnaDoc.organTokens.typeScale.length >= 3)
    ? dnaDoc.organTokens.typeScale.slice(0, 5)
    : [
        { role: 'display', fontWeight: '700', fontSize: '44px', lineHeight: '46px', letterSpacing: '-0.025em', sample: 'Calibration Architecture' },
        { role: 'heading', fontWeight: '600', fontSize: '26px', lineHeight: '30px', letterSpacing: '-0.015em', sample: 'Signal Hierarchy System' },
        { role: 'lead', fontWeight: '500', fontSize: '18px', lineHeight: '26px', letterSpacing: '-0.01em', sample: 'Measured contrast and proportional rhythm.' },
        { role: 'body', fontWeight: '400', fontSize: '15px', lineHeight: '24px', letterSpacing: '0em', sample: 'Original copy reconstructed strictly from measured visual values.' },
        { role: 'caption', fontWeight: '500', fontSize: '11px', lineHeight: '16px', letterSpacing: '0.06em', sample: 'SPECIMEN SCALE · RATIO 1.62' },
      ];

  const scaleHtml = scaleRows.map((row) => `
      <div class="ts-row">
        <div class="ts-sample" style="font-family:${row.role === 'caption' ? 'var(--taste-font-mono)' : row.role === 'body' ? 'var(--taste-font-body)' : 'var(--taste-font-display)'};font-weight:${escapeHtmlAttr(row.fontWeight)};font-size:${escapeHtmlAttr(row.fontSize)};line-height:${escapeHtmlAttr(row.lineHeight)};letter-spacing:${escapeHtmlAttr(row.letterSpacing || '0')};">${escapeHtmlAttr(row.sample)}</div>
        <div class="ts-spec">${escapeHtmlAttr(row.role)} · ${escapeHtmlAttr(row.fontWeight)} · ${escapeHtmlAttr(row.fontSize)}/${escapeHtmlAttr(row.lineHeight)} · ${escapeHtmlAttr(row.letterSpacing || '0')}</div>
      </div>`).join('');

  const videoTiming = dnaDoc.videoTiming || null;
  const hoverDiffs = dnaDoc.organTokens?.hoverDiffs || [];
  const motionOrControlsTemplate = isVideo
    ? `  <template id="motion-cadence" data-name="Motion · cut rhythm and pulse loop" data-w="520" data-h="250">
    <style>
      :host { display: block; background: var(--taste-ground); color: var(--taste-ink); font-family: var(--taste-font-mono); padding: 20px; box-sizing: border-box; height: 100%; }
      .wrap { display: flex; flex-direction: column; gap: 14px; height: 100%; justify-content: space-between; }
      .bars { display: grid; grid-template-columns: repeat(12, 1fr); gap: 6px; align-items: end; height: 112px; padding: 12px; border: 1px solid var(--taste-line); background: var(--taste-surface); }
      .bar { background: var(--taste-accent); height: 22%; animation: pulse ${Math.max(400, Math.min(2400, (videoTiming?.medianCutMs || 900) * 2))}ms steps(4, end) infinite; }
      .bar:nth-child(odd) { animation-delay: 140ms; opacity: 0.72; }
      .bar:nth-child(3n) { animation-delay: 280ms; background: var(--taste-ink); }
      @keyframes pulse { 0%, 100% { height: 20%; } 45% { height: 92%; } 65% { height: 48%; } }
      .paused .bar { animation-play-state: paused; }
      @media (prefers-reduced-motion: reduce) { .bar { animation: none; height: 64%; } }
      .foot { display: flex; justify-content: space-between; align-items: center; font-size: 11px; color: var(--taste-ink-soft); }
      button { background: transparent; color: var(--taste-ink); border: 1px solid var(--taste-line); padding: 5px 10px; font: inherit; cursor: pointer; border-radius: var(--taste-radius); }
      button:focus-visible { outline: 2px solid var(--taste-accent); outline-offset: 2px; }
    </style>
    <div class="wrap" id="motionRoot">
      <div class="bars">${Array.from({ length: 12 }, () => '<span class="bar"></span>').join('')}</div>
      <div class="foot">
        <span>${videoTiming?.cutCount || 0} cuts · median ${videoTiming?.medianCutMs || 900}ms${videoTiming?.blinkCadenceMs ? ` · pulse ${videoTiming.blinkCadenceMs}ms` : ''}</span>
        <button type="button" id="toggleBtn">Pause</button>
      </div>
    </div>
  </template>
  <script>
    taste.setup('motion-cadence', (root) => {
      const wrap = root.getElementById('motionRoot');
      const btn = root.getElementById('toggleBtn');
      const onClick = () => {
        const paused = wrap.classList.toggle('paused');
        btn.textContent = paused ? 'Play' : 'Pause';
      };
      btn.addEventListener('click', onClick);
      return () => btn.removeEventListener('click', onClick);
    });
  </script>`
    : `  <template id="controls-states" data-name="Controls · primary, outline and focus states" data-w="520" data-h="210">
    <style>
      :host { display: block; background: var(--taste-ground); color: var(--taste-ink); font-family: var(--taste-font-body); padding: 24px; box-sizing: border-box; height: 100%; }
      .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; align-items: center; }
      .btn { font: 600 13px/1 var(--taste-font-body); padding: 11px 16px; border-radius: var(--taste-radius); border: 1px solid transparent; cursor: pointer; transition: var(--taste-ease); }
      .primary { background: var(--taste-accent); color: ${isDark ? '#0b0b0c' : '#ffffff'}; }
      .primary:hover { filter: brightness(1.08); transform: translateY(-1px); }
      .primary:active { transform: translateY(0); }
      .outline { background: transparent; color: var(--taste-ink); border-color: var(--taste-line); }
      .outline:hover { border-color: var(--taste-accent); color: var(--taste-accent); }
      .ghost { background: var(--taste-surface); color: var(--taste-ink); border-color: var(--taste-line); }
      .ghost:hover { border-color: var(--taste-ink-soft); }
      .btn:focus-visible { outline: 2px solid var(--taste-accent); outline-offset: 2px; }
      .note { margin-top: 16px; font: 500 11px/1.5 var(--taste-font-mono); color: var(--taste-ink-soft); }
    </style>
    <div class="grid">
      <button type="button" class="btn primary">Launch Studio</button>
      <button type="button" class="btn outline">Inspect Grid</button>
      <button type="button" class="btn ghost">Export Tokens</button>
    </div>
    <div class="note">${hoverDiffs.length ? `Measured hover delta on ${hoverDiffs.length} live control(s); transition ${escapeHtmlAttr(tokens['--taste-ease'])}.` : `Interactive states bound to --taste-accent, --taste-radius, and --taste-ease.`}</div>
  </template>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Taste Canvas · ${escapeHtmlAttr(dnaDoc.source)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="${escapeHtmlAttr(gFontsUrl)}" />
  <style>
    :root {
${rootCss}
      ${canvasThemeVars}
    }
    * { box-sizing: border-box; }
    html, body { margin: 0; height: 100%; overflow: hidden; background: var(--canvas); color: var(--canvas-ink-strong); font-family: system-ui, -apple-system, sans-serif; }
    #stage { position: fixed; inset: 0; overflow: hidden; cursor: grab; }
    #stage.panning { cursor: grabbing; }
    #world { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
    .tc-item { position: absolute; display: flex; flex-direction: column; gap: 6px; }
    .tc-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--canvas-ink); user-select: none; }
    .tc-name { background: none; border: 0; padding: 0; font: 500 12px/1.2 system-ui, sans-serif; color: var(--canvas-ink-strong); cursor: pointer; text-align: left; }
    .tc-name:hover { color: var(--taste-accent); }
    .tc-name:focus-visible { outline: 2px solid var(--taste-accent); outline-offset: 2px; border-radius: 3px; }
    .tc-handle { cursor: move; padding: 2px 6px; border: 1px solid var(--canvas-line); border-radius: 4px; font-size: 11px; color: var(--canvas-ink); }
    .tc-frame { border: 1px solid var(--canvas-line); overflow: hidden; box-shadow: 0 8px 28px rgba(0, 0, 0, ${isDark ? '0.45' : '0.08'}); background: var(--taste-ground); }
    .tc-hud { position: fixed; right: 16px; bottom: 16px; display: flex; gap: 6px; align-items: center; background: var(--canvas-panel); border: 1px solid var(--canvas-line); padding: 6px 8px; border-radius: 8px; font-size: 12px; backdrop-filter: blur(8px); }
    .tc-hud button { background: transparent; border: 1px solid var(--canvas-line); color: var(--canvas-ink-strong); padding: 4px 8px; border-radius: 5px; cursor: pointer; font-size: 12px; }
    .tc-hud button:focus-visible { outline: 2px solid var(--taste-accent); outline-offset: 1px; }
    body.solo { overflow: auto; display: grid; place-items: start; padding: 0; background: var(--taste-ground); }
    body.solo #stage { position: static; overflow: visible; cursor: default; }
    body.solo #world { position: static; transform: none !important; }
    body.solo .tc-item { position: static !important; }
    body.solo .tc-bar, body.solo .tc-hud { display: none; }
    body.solo .tc-frame { border: 0; box-shadow: none; }
  </style>
</head>
<body>
<!--
Feels:  ${dnaDoc.feels}
${rulesBlock}
Swaps:  ${dnaDoc.swaps}
Avoid:  ${dnaDoc.avoid}
Note:   ${sourceRelFile ? `${sourceRelFile} is the reference: not committed, remove it before sharing` : 'Measured directly from target.'}
-->
  <div id="stage"><div id="world"></div></div>
  <div class="tc-hud">
    <button type="button" id="zoomOut">-</button>
    <span id="zoomPct">100%</span>
    <button type="button" id="zoomIn">+</button>
    <button type="button" id="fitBtn">Fit</button>
    <button type="button" id="resetBtn">Reset</button>
  </div>

  <script>
    window.taste = {
      _setups: new Map(),
      setup(id, fn) { this._setups.set(id, fn); },
    };
  </script>

  ${sourceRelFile ? `<template id="source-ref" data-name="Source · ${escapeHtmlAttr(dnaDoc.source)}" data-w="420" data-h="300">
    <style>
      :host { display: flex; flex-direction: column; justify-content: space-between; background: var(--taste-ground); color: var(--taste-ink-soft); font: 500 11px/1.4 var(--taste-font-mono); padding: 14px; box-sizing: border-box; height: 100%; }
      img { width: 100%; height: 236px; object-fit: contain; display: block; border: 1px solid var(--taste-line); }
      .meta { margin-top: 8px; display: flex; justify-content: space-between; }
    </style>
    <img src="${escapeHtmlAttr(sourceRelFile)}" alt="Reference source" />
    <div class="meta"><span>${escapeHtmlAttr(dnaDoc.sourceType)} · ${dnaDoc.dimensions?.width || 0}×${dnaDoc.dimensions?.height || 0}</span><span>reference only</span></div>
  </template>` : ''}

  <template id="palette-bands" data-name="Palette · ${escapeHtmlAttr(pal.polarity)} ground and proportional shares" data-w="540" data-h="270">
    <style>
      :host { display: block; background: var(--taste-ground); color: var(--taste-ink); font-family: var(--taste-font-mono); padding: 20px; box-sizing: border-box; height: 100%; }
      .band { display: flex; width: 100%; height: 52px; border: 1px solid var(--taste-line); overflow: hidden; margin-bottom: 16px; }
      .band-seg { height: 100%; }
      .sw-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
      .sw-card { display: flex; flex-direction: column; gap: 4px; }
      .sw-chip { height: 22px; border: 1px solid var(--taste-line); }
      .sw-hex { font-size: 11px; font-weight: 600; color: var(--taste-ink); }
      .sw-meta { font-size: 10px; color: var(--taste-ink-soft); }
    </style>
    <div class="band">${bandSegments}</div>
    <div class="sw-grid">${swatchCards}</div>
  </template>

  <template id="fonts-specimen" data-name="Fonts · ${escapeHtmlAttr(dispName)} and ${escapeHtmlAttr(bodyName)}" data-w="520" data-h="270">
    <style>
      :host { display: block; background: var(--taste-ground); color: var(--taste-ink); padding: 20px; box-sizing: border-box; height: 100%; }
      .row { display: grid; grid-template-columns: 96px 1fr; gap: 14px; align-items: baseline; padding-bottom: 14px; margin-bottom: 14px; border-bottom: 1px solid var(--taste-line); }
      .row:last-child { border-bottom: 0; margin-bottom: 0; padding-bottom: 0; }
      .aa { font-family: var(--taste-font-display); font-size: 52px; font-weight: 700; line-height: 0.95; color: var(--taste-accent); letter-spacing: -0.03em; }
      .aa.body { font-family: var(--taste-font-body); font-size: 40px; color: var(--taste-ink); font-weight: 500; }
      .glyphs { font-family: var(--taste-font-display); font-size: 13px; letter-spacing: 0.03em; color: var(--taste-ink); }
      .glyphs.body { font-family: var(--taste-font-body); }
      .note { margin-top: 6px; font: 500 11px/1.4 var(--taste-font-mono); color: var(--taste-ink-soft); }
    </style>
    <div class="row">
      <div class="aa">Aa</div>
      <div>
        <div class="glyphs">ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789</div>
        <div class="note">${escapeHtmlAttr(dispName)} · 600/700 display headlines &amp; numerals</div>
      </div>
    </div>
    <div class="row">
      <div class="aa body">Aa</div>
      <div>
        <div class="glyphs body">The quick signal holds clarity at 15px across structured grids.</div>
        <div class="note">${escapeHtmlAttr(bodyName)} · 400/500 body copy · Mono: ${escapeHtmlAttr(monoName)}</div>
      </div>
    </div>
  </template>

  <template id="type-scale" data-name="Type scale · display down to technical label" data-w="640" data-h="320">
    <style>
      :host { display: block; background: var(--taste-ground); color: var(--taste-ink); padding: 20px; box-sizing: border-box; height: 100%; }
      .ts-row { display: grid; grid-template-columns: 1fr auto; gap: 16px; align-items: baseline; padding: 8px 0; border-bottom: 1px solid var(--taste-line); }
      .ts-row:last-child { border-bottom: 0; }
      .ts-sample { color: var(--taste-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .ts-spec { font: 500 10px/1.4 var(--taste-font-mono); color: var(--taste-ink-soft); white-space: nowrap; }
    </style>
    ${scaleHtml}
  </template>

  <template id="signature-study" data-name="Signature · focal geometry and tonal cadence" data-w="760" data-h="360">
    <style>
      :host { display: block; background: var(--taste-ground); color: var(--taste-ink); padding: 28px; box-sizing: border-box; height: 100%; font-family: var(--taste-font-body); }
      .sig-grid { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: 24px; height: 100%; align-items: stretch; }
      .sig-copy { display: flex; flex-direction: column; justify-content: space-between; }
      .sig-kicker { font: 600 11px/1 var(--taste-font-mono); letter-spacing: 0.08em; text-transform: uppercase; color: var(--taste-accent); }
      .sig-title { margin: 12px 0 0; font-family: var(--taste-font-display); font-size: 46px; font-weight: 700; line-height: 0.96; letter-spacing: -0.03em; color: var(--taste-ink); }
      .sig-sub { margin: 14px 0 0; font-size: 14px; line-height: 1.55; color: var(--taste-ink-soft); max-width: 36ch; }
      .sig-visual { position: relative; border: 1px solid var(--taste-line); background: var(--taste-surface); display: grid; place-items: center; overflow: hidden; border-radius: var(--taste-radius); }
      svg { width: 100%; height: 100%; display: block; }
    </style>
    <div class="sig-grid">
      <div class="sig-copy">
        <div>
          <div class="sig-kicker">Proportional Study</div>
          <h2 class="sig-title">Signal Field Meridian</h2>
          <p class="sig-sub">Reconstructed focal balance using measured luminance polarity, surface hierarchy, and disciplined accent geometry.</p>
        </div>
        <div style="display:flex;gap:12px;font:500 11px/1 var(--taste-font-mono);color:var(--taste-ink-soft);">
          <span>Field ${dnaDoc.whitespaceTargetPct}%</span>
          <span>Quad ${escapeHtmlAttr(dnaDoc.quadrant)}</span>
          <span>Manifold ${escapeHtmlAttr(dnaDoc.recommendedManifold)}</span>
        </div>
      </div>
      <div class="sig-visual">
        <svg viewBox="0 0 320 280" aria-label="Measured focal diagram">
          <defs>
            <linearGradient id="accentGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="${escapeHtmlAttr(pal.accent)}" stop-opacity="0.92" />
              <stop offset="100%" stop-color="${escapeHtmlAttr(pal.accent)}" stop-opacity="0.18" />
            </linearGradient>
          </defs>
          <g stroke="${isDark ? 'rgba(255,255,255,0.12)' : 'rgba(17,17,17,0.1)'}" stroke-width="1" fill="none">
            <circle cx="160" cy="140" r="108" />
            <circle cx="160" cy="140" r="72" />
            <circle cx="160" cy="140" r="36" />
            <line x1="20" y1="140" x2="300" y2="140" />
            <line x1="160" y1="20" x2="160" y2="260" />
          </g>
          <path d="M160 32 A108 108 0 0 1 268 140 L160 140 Z" fill="url(#accentGrad)" />
          <rect x="44" y="196" width="116" height="44" rx="4" fill="${escapeHtmlAttr(pal.bg)}" stroke="${escapeHtmlAttr(pal.accent)}" stroke-width="1.5" />
          <text x="58" y="223" fill="${escapeHtmlAttr(pal.ink)}" font-family="${escapeHtmlAttr(monoName)}, monospace" font-size="14" font-weight="700">98.4 / SYNC</text>
        </svg>
      </div>
    </div>
  </template>

${motionOrControlsTemplate}

  <template id="application-probe" data-name="Application · transfer test in the same voice" data-w="520" data-h="270">
    <style>
      :host { display: block; background: var(--taste-ground); color: var(--taste-ink); font-family: var(--taste-font-body); padding: 24px; box-sizing: border-box; height: 100%; }
      .card { border: 1px solid var(--taste-line); background: var(--taste-surface); border-radius: var(--taste-radius); padding: 20px; display: flex; flex-direction: column; gap: 14px; height: 100%; justify-content: space-between; }
      .top { display: flex; justify-content: space-between; align-items: baseline; }
      .title { margin: 0; font-family: var(--taste-font-display); font-size: 24px; font-weight: 700; letter-spacing: -0.02em; }
      .badge { font: 600 11px/1 var(--taste-font-mono); color: var(--taste-accent); border: 1px solid var(--taste-accent); padding: 4px 8px; border-radius: var(--taste-radius); }
      .rows { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; border-top: 1px solid var(--taste-line); border-bottom: 1px solid var(--taste-line); padding: 12px 0; }
      .kv-k { font: 500 10px/1.3 var(--taste-font-mono); color: var(--taste-ink-soft); text-transform: uppercase; letter-spacing: 0.05em; }
      .kv-v { font: 600 16px/1.3 var(--taste-font-display); color: var(--taste-ink); margin-top: 3px; }
      .actions { display: flex; gap: 10px; }
      .act { font: 600 12px/1 var(--taste-font-body); padding: 10px 14px; border-radius: var(--taste-radius); border: 1px solid var(--taste-line); background: transparent; color: var(--taste-ink); cursor: pointer; transition: var(--taste-ease); }
      .act.primary { background: var(--taste-accent); border-color: var(--taste-accent); color: ${isDark ? '#0b0b0c' : '#ffffff'}; }
      .act:focus-visible { outline: 2px solid var(--taste-accent); outline-offset: 2px; }
    </style>
    <div class="card">
      <div class="top">
        <h3 class="title">Acoustic Dispatch</h3>
        <span class="badge">LIVE CHANNEL</span>
      </div>
      <div class="rows">
        <div><div class="kv-k">Latency Window</div><div class="kv-v">14.2 ms</div></div>
        <div><div class="kv-k">Active Nodes</div><div class="kv-v">08 / 08</div></div>
      </div>
      <div class="actions">
        <button type="button" class="act primary">Confirm Route</button>
        <button type="button" class="act">Hold Queue</button>
      </div>
    </div>
  </template>

  <script>
    (() => {
      const stage = document.getElementById('stage');
      const world = document.getElementById('world');
      const params = new URLSearchParams(location.search);
      const soloId = params.get('solo');
      const templates = [...document.querySelectorAll('template[data-name]')];
      let scale = 1, tx = 48, ty = 48;
      const GAP = 36, MAX_ROW_W = 1780;

      function applyTransform() {
        world.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')';
        const zp = document.getElementById('zoomPct');
        if (zp) zp.textContent = Math.round(scale * 100) + '%';
      }

      function mountTemplate(tpl, x, y, solo) {
        const w = Number(tpl.dataset.w) || 460;
        const h = Number(tpl.dataset.h) || 0;
        const wrap = document.createElement('div');
        wrap.className = 'tc-item';
        wrap.dataset.id = tpl.id;
        wrap.style.left = x + 'px';
        wrap.style.top = y + 'px';

        const bar = document.createElement('div');
        bar.className = 'tc-bar';
        const nameBtn = document.createElement('button');
        nameBtn.type = 'button';
        nameBtn.className = 'tc-name';
        nameBtn.textContent = tpl.dataset.name;
        nameBtn.title = 'Click to copy piece name';
        nameBtn.addEventListener('click', () => {
          navigator.clipboard?.writeText(tpl.dataset.name).catch(() => {});
        });
        const handle = document.createElement('span');
        handle.className = 'tc-handle';
        handle.textContent = '::';
        bar.append(nameBtn, handle);

        const frame = document.createElement('div');
        frame.className = 'tc-frame';
        frame.style.width = w + 'px';
        if (h > 0) frame.style.height = h + 'px';

        const shadow = frame.attachShadow({ mode: 'open' });
        shadow.appendChild(tpl.content.cloneNode(true));
        const setupFn = window.taste._setups.get(tpl.id);
        if (typeof setupFn === 'function') setupFn(shadow);

        if (!solo) {
          handle.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            const sx = e.clientX, sy = e.clientY;
            const ox = parseFloat(wrap.style.left) || 0, oy = parseFloat(wrap.style.top) || 0;
            const move = (ev) => {
              wrap.style.left = (ox + (ev.clientX - sx) / scale) + 'px';
              wrap.style.top = (oy + (ev.clientY - sy) / scale) + 'px';
            };
            const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
            window.addEventListener('pointermove', move);
            window.addEventListener('pointerup', up);
          });
        }

        wrap.append(bar, frame);
        world.appendChild(wrap);
        return { w, h: h || frame.getBoundingClientRect().height || 260 };
      }

      if (soloId) {
        document.body.classList.add('solo');
        const hit = templates.find((t) => t.id === soloId);
        if (hit) mountTemplate(hit, 0, 0, true);
        return;
      }

      let cx = 0, cy = 0, rowH = 0;
      for (const tpl of templates) {
        const w = Number(tpl.dataset.w) || 460;
        const h = Number(tpl.dataset.h) || 260;
        if (cx > 0 && cx + w > MAX_ROW_W) { cx = 0; cy += rowH + GAP + 26; rowH = 0; }
        const x = tpl.dataset.x ? Number(tpl.dataset.x) : cx;
        const y = tpl.dataset.y ? Number(tpl.dataset.y) : cy;
        const dims = mountTemplate(tpl, x, y, false);
        cx += dims.w + GAP;
        rowH = Math.max(rowH, dims.h);
      }

      function fit() {
        const items = [...world.querySelectorAll('.tc-item')];
        if (!items.length) return;
        let maxX = 1, maxY = 1;
        for (const it of items) {
          const x = parseFloat(it.style.left) || 0;
          const y = parseFloat(it.style.top) || 0;
          const r = it.querySelector('.tc-frame');
          maxX = Math.max(maxX, x + (parseFloat(r.style.width) || 460));
          maxY = Math.max(maxY, y + (parseFloat(r.style.height) || 280) + 28);
        }
        scale = Math.min(1, Math.min((window.innerWidth - 96) / maxX, (window.innerHeight - 96) / maxY));
        tx = Math.round((window.innerWidth - maxX * scale) / 2);
        ty = Math.round((window.innerHeight - maxY * scale) / 2);
        applyTransform();
      }

      stage.addEventListener('pointerdown', (e) => {
        if (e.target !== stage && e.target !== world) return;
        stage.classList.add('panning');
        const sx = e.clientX, sy = e.clientY, ox = tx, oy = ty;
        const move = (ev) => { tx = ox + (ev.clientX - sx); ty = oy + (ev.clientY - sy); applyTransform(); };
        const up = () => { stage.classList.remove('panning'); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up);
      });
      stage.addEventListener('wheel', (e) => {
        e.preventDefault();
        if (e.ctrlKey || e.metaKey) {
          const next = Math.max(0.2, Math.min(2.5, scale * (e.deltaY > 0 ? 0.92 : 1.08)));
          tx = e.clientX - (e.clientX - tx) * (next / scale);
          ty = e.clientY - (e.clientY - ty) * (next / scale);
          scale = next;
        } else {
          tx -= e.deltaX;
          ty -= e.deltaY;
        }
        applyTransform();
      }, { passive: false });

      document.getElementById('zoomIn')?.addEventListener('click', () => { scale = Math.min(2.5, scale * 1.15); applyTransform(); });
      document.getElementById('zoomOut')?.addEventListener('click', () => { scale = Math.max(0.2, scale / 1.15); applyTransform(); });
      document.getElementById('fitBtn')?.addEventListener('click', fit);
      document.getElementById('resetBtn')?.addEventListener('click', () => { scale = 1; tx = 48; ty = 48; applyTransform(); });
      window.addEventListener('keydown', (e) => {
        if (e.key === '1') fit();
        else if (e.key === '0') { scale = 1; tx = 48; ty = 48; applyTransform(); }
      });
      fit();
    })();
  </script>
</body>
</html>
`;
}

async function extractVideoFramesAndTiming(browser, videoPath, tmpDir, fps = 10) {
  const framesDir = path.join(tmpDir, 'video-frames');
  fs.mkdirSync(framesDir, { recursive: true });
  const safeFps = Math.max(2, Math.min(15, Number(fps) || 10));
  const extract = spawnSync(
    'ffmpeg',
    ['-y', '-hide_banner', '-loglevel', 'error', '-i', videoPath, '-t', '20', '-vf', `fps=${safeFps},scale='min(960,iw)':-2`, path.join(framesDir, 'f-%03d.png')],
    { encoding: 'utf8', timeout: 45000 }
  );
  if (extract.error || extract.status !== 0) {
    throw new Error(`ffmpeg frame extraction failed (${extract.stderr || extract.error?.message || 'install ffmpeg to extract video DNA'})`);
  }
  const frameFiles = fs.readdirSync(framesDir).filter((f) => /^f-\d+\.png$/.test(f)).sort();
  if (!frameFiles.length) throw new Error(`No frames extracted from video: ${videoPath}`);

  // Build 2fps contact sheet via ffmpeg (max 25 tiles in 5x5 grid)
  const contactSheetPath = path.join(tmpDir, 'contact-sheet.png');
  const csStep = Math.max(1, Math.round(safeFps / 2));
  const csCount = Math.min(25, Math.ceil(frameFiles.length / csStep));
  const cols = Math.min(5, csCount);
  const rows = Math.max(1, Math.ceil(csCount / cols));
  spawnSync(
    'ffmpeg',
    ['-y', '-hide_banner', '-loglevel', 'error', '-i', videoPath, '-t', '20', '-vf', `fps=2,scale=320:-2,tile=${cols}x${rows}`, '-frames:v', '1', contactSheetPath],
    { encoding: 'utf8', timeout: 30000 }
  );

  // Sample up to 80 frames evenly for fast frame-diff & hero-frame selection in Chrome Canvas
  const stride = Math.max(1, Math.ceil(frameFiles.length / 80));
  const sampled = frameFiles.filter((_, idx) => idx % stride === 0);
  const fileMap = {};
  sampled.forEach((f, idx) => { fileMap[`/f${idx}.png`] = path.join(framesDir, f); });
  const effectiveStepMs = Math.round((1000 / safeFps) * stride);

  const timingWorker = `<!doctype html><html><body><script>
    function load(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('load ' + src)); i.src = src; }); }
    (async () => {
      try {
        const count = ${sampled.length};
        const W = 96, H = 54;
        const c = document.createElement('canvas'); c.width = W; c.height = H;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        let prev = null;
        const deltas = [];
        const activeDeltas = [];
        const changedActives = [];
        const activeHistDiffs = [];
        const activeFracs = [];
        const pairLums = [];
        const frameMeanLums = [];
        let bestIdx = 0, bestScore = -1;
        for (let idx = 0; idx < count; idx++) {
          const im = await load('/f' + idx + '.png');
          ctx.drawImage(im, 0, 0, W, H);
          const rawPx = ctx.getImageData(0, 0, W, H).data;
          const px = new Uint8ClampedArray(rawPx);
          const n = W * H;
          const lum = new Float32Array(n);
          const hist = new Float32Array(64);
          let lumSum = 0, satSum = 0, actSelf = 0;
          for (let i = 0; i < n; i++) {
            const r8 = px[i*4], g8 = px[i*4+1], b8 = px[i*4+2];
            const r = r8/255, g = g8/255, b = b8/255;
            const y = 0.2126*r + 0.7152*g + 0.0722*b;
            lum[i] = y; lumSum += y;
            const mx = Math.max(r,g,b), mn = Math.min(r,g,b);
            satSum += mx > 0 ? (mx - mn) / mx : 0;
            if (Math.max(r8, g8, b8) > 20) {
              const bi = ((r8 >> 6) << 4) | ((g8 >> 6) << 2) | (b8 >> 6);
              hist[bi] += 1;
              actSelf += 1;
            }
          }
          if (actSelf > 0) {
            for (let b = 0; b < 64; b++) hist[b] /= actSelf;
          }
          const meanL = lumSum / n;
          frameMeanLums.push(+meanL.toFixed(4));
          let varL = 0, edgeSum = 0;
          for (let i = 0; i < n; i++) varL += (lum[i] - meanL) ** 2;
          for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
            const k = y * W + x;
            edgeSum += Math.abs(lum[k+1] - lum[k-1]) + Math.abs(lum[k+W] - lum[k-W]);
          }
          const stdL = Math.sqrt(varL / n);
          const infoScore = stdL * 2.2 + (satSum / n) * 1.4 + (edgeSum / n) * 0.8 + (meanL > 0.04 ? 0.3 : 0);
          if (infoScore > bestScore) { bestScore = infoScore; bestIdx = idx; }
          if (prev) {
            let diff = 0, activeSum = 0, activeCnt = 0, changedCnt = 0;
            for (let i = 0; i < n; i++) {
              diff += Math.abs(lum[i] - prev.lum[i]);
              const r8 = px[i*4], g8 = px[i*4+1], b8 = px[i*4+2];
              const pr8 = prev.px[i*4], pg8 = prev.px[i*4+1], pb8 = prev.px[i*4+2];
              if (Math.max(r8, g8, b8) > 20 || Math.max(pr8, pg8, pb8) > 20) {
                const d = (Math.abs(r8 - pr8) + Math.abs(g8 - pg8) + Math.abs(b8 - pb8)) / 765;
                activeSum += d;
                activeCnt += 1;
                if (d >= 0.08) changedCnt += 1;
              }
            }
            let histL1 = 0;
            for (let b = 0; b < 64; b++) histL1 += Math.abs(hist[b] - prev.hist[b]);
            deltas.push(+(diff / n).toFixed(4));
            activeDeltas.push(activeCnt ? +(activeSum / activeCnt).toFixed(4) : 0);
            changedActives.push(activeCnt ? +(changedCnt / activeCnt).toFixed(4) : 0);
            activeHistDiffs.push(+(0.5 * histL1).toFixed(4));
            activeFracs.push(+(activeCnt / n).toFixed(4));
            pairLums.push(+((meanL + prev.meanL) / 2).toFixed(4));
          }
          prev = { lum, px, hist, meanL };
        }
        await fetch('/done', {
          method: 'POST',
          body: JSON.stringify({ bestIdx, deltas, activeDeltas, changedActives, activeHistDiffs, activeFracs, pairLums, frameMeanLums }),
        });
      } catch (e) { await fetch('/fail', { method: 'POST', body: String(e && e.stack || e) }); }
    })();
  </script></body></html>`;

  const analyzed = await runChromeCanvasJob(browser, timingWorker, fileMap, 45000);
  const deltas = analyzed.deltas || [];
  const activeDeltas = analyzed.activeDeltas || [];
  const changedActives = analyzed.changedActives || [];
  const activeHistDiffs = analyzed.activeHistDiffs || [];
  const activeFracs = analyzed.activeFracs || [];
  const pairLums = analyzed.pairLums || [];
  const frameMeanLums = [...(analyzed.frameMeanLums || [])].sort((a, b) => a - b);
  const medianFrameLuminance = frameMeanLums.length ? frameMeanLums[Math.floor(frameMeanLums.length / 2)] : 0.5;
  const darkUiMode = medianFrameLuminance < 0.22;

  const cutFrames = [];
  let flashPairs = 0;
  let prevWasFlash = false;
  for (let i = 0; i < deltas.length; i++) {
    const stdCut = deltas[i] >= 0.16;
    const isDarkPair = (pairLums[i] ?? 1) < 0.22 && (activeFracs[i] ?? 0) >= 0.04;
    const actD = activeDeltas[i] || 0;
    const chgA = changedActives[i] || 0;
    const histD = activeHistDiffs[i] || 0;
    const prevAct = i > 0 ? (activeDeltas[i - 1] || 0) : 0;
    const nextAct = i < activeDeltas.length - 1 ? (activeDeltas[i + 1] || 0) : 0;
    const localNeighborMax = Math.max(prevAct, nextAct);

    // Dark-UI adaptive cut detection prevents 65%+ black canvas grounds from diluting full-frame lum diff
    // while active-pixel RGB histogram L1 rejects smooth dark-canvas panning/zooming and rapid flashes.
    const darkPaletteCut = isDarkPair && actD >= 0.11 && chgA >= 0.50 && histD >= 0.22;
    const darkLineCut = isDarkPair && actD >= 0.09 && chgA >= 0.48 && histD >= 0.12 && actD >= 2.4 * Math.max(0.02, localNeighborMax);
    const darkMonoCut = isDarkPair && actD >= 0.20 && chgA >= 0.62 && actD >= 2.6 * Math.max(0.02, localNeighborMax);
    const isCut = stdCut || darkPaletteCut || darkLineCut || darkMonoCut;

    if (isCut) {
      if (!cutFrames.length || (i + 1) - cutFrames[cutFrames.length - 1] >= 2) {
        cutFrames.push(i + 1);
      }
    }
    const isFlash =
      (!isCut && deltas[i] >= 0.05 && deltas[i] < 0.16) ||
      (!isCut && isDarkPair && actD >= 0.10 && chgA >= 0.40 && histD < 0.22);
    if (isFlash && prevWasFlash) {
      flashPairs++;
    }
    prevWasFlash = isFlash;
  }
  const durationsMs = [];
  for (let i = 1; i < cutFrames.length; i++) {
    durationsMs.push((cutFrames[i] - cutFrames[i - 1]) * effectiveStepMs);
  }
  durationsMs.sort((a, b) => a - b);
  const medianCutMs = durationsMs.length ? durationsMs[Math.floor(durationsMs.length / 2)] : Math.round((frameFiles.length * 1000) / safeFps);
  const minCutMs = durationsMs.length ? durationsMs[0] : medianCutMs;
  const maxCutMs = durationsMs.length ? durationsMs[durationsMs.length - 1] : medianCutMs;
  const meanMotion = deltas.length ? +(deltas.reduce((a, b) => a + b, 0) / deltas.length).toFixed(4) : 0;
  const meanActiveDelta = activeDeltas.length ? +(activeDeltas.reduce((a, b) => a + b, 0) / activeDeltas.length).toFixed(4) : 0;

  return {
    heroFramePath: path.join(framesDir, sampled[analyzed.bestIdx || 0]),
    contactSheetPath: fs.existsSync(contactSheetPath) ? contactSheetPath : null,
    videoTiming: {
      fpsSampled: safeFps,
      totalFrames: frameFiles.length,
      durationSec: +(frameFiles.length / safeFps).toFixed(2),
      darkUiMode,
      medianFrameLuminance: +medianFrameLuminance.toFixed(4),
      cutThresholdMode: darkUiMode ? 'adaptive-dark-ui' : 'standard-0.16',
      cutCount: cutFrames.length,
      cutTimestampsMs: cutFrames.slice(0, 20).map((f) => f * effectiveStepMs),
      minCutMs,
      medianCutMs,
      maxCutMs,
      blinkCadenceMs: flashPairs >= 3 ? effectiveStepMs : null,
      meanFrameDelta: meanMotion,
      meanActiveDelta,
    },
  };
}

async function cmdStealDna() {
  const inputTarget = getFlag('--steal-dna');
  const outFlag = getFlag('--out', null);
  const canvasOutFlag = getFlag('--canvas-out', null);
  const gridOutFlag = getFlag('--grid', null);
  const mode = (getFlag('--mode', 'inspire') || 'inspire').toLowerCase();
  const minDist10D = Number(getFlag('--min-dist', '1.35'));
  const size = parseSizeFlag(getFlag('--size', '1440x900'), 1440, 900);
  const waitMs = Number(getFlag('--wait-ms', '2200'));
  const fpsFlag = Number(getFlag('--fps', '10'));
  if (!inputTarget || inputTarget === 'true') {
    throw new Error('Usage: --steal-dna <image|video|html|tsx|url> --out <ref-dna.json> [--canvas-out <dir>] [--grid <grid.png>] [--fps 10] [--mode inspire|avoid] [--min-dist 1.35] [--size 1440x900]');
  }

  const browser = findBrowser();
  const isUrl = /^https?:\/\//i.test(inputTarget);
  const absIn = isUrl ? inputTarget : path.resolve(inputTarget);
  const ext = isUrl ? '' : path.extname(absIn).toLowerCase();
  const isImage = !isUrl && ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif'].includes(ext);
  const isVideo = !isUrl && ['.mp4', '.mov', '.webm', '.mkv'].includes(ext);
  if (!isUrl && !fs.existsSync(absIn)) throw new Error(`Reference target not found: ${absIn}`);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gestalt-dna-'));
  let imgPath = absIn;
  let domOrganTokens = null;
  let videoTiming = null;
  let contactSheetTmpPath = null;
  let sourceType = isUrl ? 'url' : isImage ? 'image' : isVideo ? 'video' : ext.replace('.', '') || 'html';

  try {
    if (isVideo) {
      const vidRes = await extractVideoFramesAndTiming(browser, absIn, tmpDir, fpsFlag);
      imgPath = vidRes.heroFramePath;
      contactSheetTmpPath = vidRes.contactSheetPath;
      videoTiming = vidRes.videoTiming;
    } else if (!isImage) {
      let navUrl = absIn;
      if (!isUrl) {
        if (ext === '.jsx' || ext === '.tsx') {
          const targets = prepareVariantTargets(path.dirname(absIn), []);
          const hit = targets.find((t) => path.resolve(t.sourcePath) === absIn);
          if (!hit || !hit.htmlPath) throw new Error(`Failed to transpile JSX/TSX target: ${absIn}`);
          navUrl = pathToFileURL(path.resolve(hit.htmlPath)).href;
        } else {
          navUrl = pathToFileURL(absIn).href;
        }
      }
      imgPath = path.join(tmpDir, 'ref_capture.png');
      domOrganTokens = await withCdpPage(browser, async (send) => {
        await send('Emulation.setDeviceMetricsOverride', { width: size.width, height: size.height, deviceScaleFactor: 1, mobile: false });
        await send('Page.navigate', { url: navUrl });
        await new Promise((r) => setTimeout(r, Math.min(waitMs, 2800)));
        const evalRes = await send('Runtime.evaluate', {
          awaitPromise: true,
          returnByValue: true,
          expression: `(async () => {
            try { if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))]); } catch {}
            const h1 = document.querySelector('h1') || document.querySelector('h2') || document.body;
            const p = document.querySelector('p, li') || document.body;
            const mono = document.querySelector('code, pre, [class*="mono"]') || null;
            const btn = document.querySelector('button, a[class*="btn"], a[class*="cta"], a[href]') || null;
            const main = document.querySelector('main, section, article') || document.body;
            const csH = getComputedStyle(h1);
            const csP = getComputedStyle(p);
            const csM = mono ? getComputedStyle(mono) : null;
            const csB = btn ? getComputedStyle(btn) : null;
            const csMain = getComputedStyle(main);
            let bg = getComputedStyle(document.body).backgroundColor;
            if (!bg || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') bg = getComputedStyle(document.documentElement).backgroundColor;
            const loadedWebFonts = [];
            try {
              if (document.fonts) {
                for (const ff of document.fonts) {
                  if (ff.status === 'loaded') {
                    const fam = String(ff.family || '').replace(/["']/g, '').trim();
                    if (fam && !loadedWebFonts.includes(fam)) loadedWebFonts.push(fam);
                  }
                }
              }
            } catch {}
            const vw = window.innerWidth || 1440, vh = window.innerHeight || 900;
            const hRect = h1.getBoundingClientRect();
            const imgs = [...document.querySelectorAll('img')].map(el => {
              const r = el.getBoundingClientRect();
              const areaPct = (Math.max(0, r.width) * Math.max(0, r.height)) / Math.max(1, vw * vh);
              return { w: r.width, h: r.height, areaPct, x: r.left, y: r.top, z: parseInt(getComputedStyle(el).zIndex || '0', 10) || 0 };
            }).filter(x => x.w > 40 && x.h > 40);
            const hasFullBleedBg = imgs.some(i => i.areaPct >= 0.65);
            const hasSidebar = !!(document.querySelector('aside, nav') && document.querySelector('aside, nav').getBoundingClientRect().height > vh * 0.65 && document.querySelector('aside, nav').getBoundingClientRect().width < vw * 0.32);
            const displayFont = csH.fontFamily.split(',')[0].replace(/["']/g, '').trim();
            const bodyFont = csP.fontFamily.split(',')[0].replace(/["']/g, '').trim();
            const monoFont = csM ? csM.fontFamily.split(',')[0].replace(/["']/g, '').trim() : null;
            let detectedTopology = 'editorial-split';
            if (hasSidebar) detectedTopology = 'dense-app-workspace';
            else if (hasFullBleedBg) detectedTopology = 'full-bleed-poster';
            else if (imgs.some(i => hRect.width > 0 && !(hRect.right < i.x || i.x + i.w < hRect.left || hRect.bottom < i.y || i.y + i.h < hRect.top))) detectedTopology = 'typo-object-interleave';

            // Type scale digest
            const typeScale = [];
            const seenSig = new Set();
            const roleSelectors = [
              ['display', 'h1'],
              ['heading', 'h2'],
              ['subheading', 'h3'],
              ['body', 'p'],
              ['control', 'button, a[class*="btn"], a[class*="cta"]'],
              ['mono', 'code, pre, small'],
            ];
            for (const [role, sel] of roleSelectors) {
              const el = document.querySelector(sel);
              if (!el) continue;
              const cs = getComputedStyle(el);
              const sig = role + '|' + cs.fontSize + '|' + cs.fontWeight;
              if (seenSig.has(sig)) continue;
              seenSig.add(sig);
              const sample = (el.innerText || el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 48);
              if (!sample) continue;
              typeScale.push({
                role,
                fontFamily: cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(),
                fontWeight: cs.fontWeight,
                fontSize: cs.fontSize,
                lineHeight: cs.lineHeight,
                letterSpacing: cs.letterSpacing,
                color: cs.color,
                sample,
              });
            }

            // Root CSS custom properties
            const rootVars = {};
            try {
              const rs = getComputedStyle(document.documentElement);
              for (const sheet of document.styleSheets) {
                let rules;
                try { rules = sheet.cssRules; } catch { continue; }
                for (const rule of rules || []) {
                  if (rule.selectorText === ':root' && rule.style) {
                    for (const prop of rule.style) {
                      if (prop.startsWith('--') && Object.keys(rootVars).length < 24) {
                        rootVars[prop] = rs.getPropertyValue(prop).trim();
                      }
                    }
                  }
                }
              }
            } catch {}

            // Primary interactive controls for hover diff measurement
            const hoverTargets = [];
            const candidates = [...document.querySelectorAll('button, a[href], [role="button"]')];
            for (const el of candidates) {
              if (hoverTargets.length >= 4) break;
              const r = el.getBoundingClientRect();
              if (r.width < 28 || r.height < 18 || r.top < 0 || r.left < 0 || r.bottom > vh || r.right > vw) continue;
              const cs = getComputedStyle(el);
              if (cs.visibility === 'hidden' || Number(cs.opacity) < 0.2) continue;
              const idx = hoverTargets.length;
              el.setAttribute('data-gestalt-hover-probe', String(idx));
              hoverTargets.push({
                idx,
                tag: el.tagName.toLowerCase(),
                label: (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ').slice(0, 32),
                cx: Math.round(r.left + r.width / 2),
                cy: Math.round(r.top + r.height / 2),
                rest: {
                  color: cs.color,
                  backgroundColor: cs.backgroundColor,
                  borderColor: cs.borderColor,
                  transform: cs.transform,
                  boxShadow: cs.boxShadow,
                  opacity: cs.opacity,
                  transition: cs.transition,
                  transitionDuration: cs.transitionDuration,
                },
              });
            }

            return {
              title: document.title || null,
              displayFont,
              bodyFont,
              monoFont,
              loadedWebFonts: loadedWebFonts.slice(0, 8),
              displaySize: csH.fontSize,
              displayWeight: csH.fontWeight,
              displayTracking: csH.letterSpacing,
              displayLineHeight: csH.lineHeight,
              bodySize: csP.fontSize,
              inkColor: csH.color,
              surfaceBg: bg || 'rgb(255, 255, 255)',
              containerPadding: csMain.padding,
              borderRadius: csMain.borderRadius,
              ctaBg: csB ? csB.backgroundColor : null,
              ctaRadius: csB ? csB.borderRadius : null,
              detectedTopology,
              typeScale,
              rootVars,
              hoverTargets,
            };
          })()`,
        });

        const baseTokens = evalRes?.result?.value || null;
        const hoverDiffs = [];
        if (baseTokens && Array.isArray(baseTokens.hoverTargets) && baseTokens.hoverTargets.length) {
          for (const t of baseTokens.hoverTargets) {
            try {
              await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: t.cx, y: t.cy });
              await new Promise((r) => setTimeout(r, 180));
              const hovRes = await send('Runtime.evaluate', {
                returnByValue: true,
                expression: `(() => {
                  const el = document.querySelector('[data-gestalt-hover-probe="${t.idx}"]');
                  if (!el) return null;
                  const cs = getComputedStyle(el);
                  return { color: cs.color, backgroundColor: cs.backgroundColor, borderColor: cs.borderColor, transform: cs.transform, boxShadow: cs.boxShadow, opacity: cs.opacity, transition: cs.transition, transitionDuration: cs.transitionDuration };
                })()`,
              });
              const hov = hovRes?.result?.value;
              if (hov) {
                const changes = {};
                for (const k of ['color', 'backgroundColor', 'borderColor', 'transform', 'boxShadow', 'opacity']) {
                  if (hov[k] !== t.rest[k]) changes[k] = { rest: t.rest[k], hover: hov[k] };
                }
                if (Object.keys(changes).length) {
                  hoverDiffs.push({
                    tag: t.tag,
                    label: t.label,
                    transition: hov.transition !== 'all 0s ease 0s' ? hov.transition : t.rest.transition,
                    transitionDuration: hov.transitionDuration !== '0s' ? hov.transitionDuration : t.rest.transitionDuration,
                    changes,
                  });
                }
              }
            } catch {}
          }
          await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 }).catch(() => {});
          await new Promise((r) => setTimeout(r, 80));
          delete baseTokens.hoverTargets;
          baseTokens.hoverDiffs = hoverDiffs;
        }

        const shot = await send('Page.captureScreenshot', {
          format: 'png',
          clip: { x: 0, y: 0, width: size.width, height: size.height, scale: 1 },
        });
        fs.writeFileSync(imgPath, Buffer.from(shot.data, 'base64'));
        return baseTokens;
      }, 38000);
    }

    const wantGrid = Boolean(gridOutFlag || canvasOutFlag);
    const fileMap = { '/ref.png': imgPath };
    const workerHtml = `<!doctype html><html><body><script>
      function toHex(r, g, b) {
        return '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
      }
      function relLum(r, g, b) { return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; }
      function colorDist(a, b) { return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b); }
      function load(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('load ' + src)); i.src = src; }); }
      (async () => {
        try {
          const im = await load('/ref.png');
          const W = 160, H = 160;
          const c = document.createElement('canvas'); c.width = W; c.height = H;
          const ctx = c.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(im, 0, 0, W, H);
          const data = ctx.getImageData(0, 0, W, H).data;
          const N = W * H, lum = new Float32Array(N);
          let lumSum = 0, satSum = 0, warmSum = 0, chromCount = 0;
          const colorBins = new Uint32Array(216), hueBins = new Uint32Array(12);
          const palBins = new Map();
          const borderBins = new Map();
          for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
              const i = y * W + x;
              const R = data[i * 4], G = data[i * 4 + 1], B = data[i * 4 + 2];
              const r = R / 255, g = G / 255, b = B / 255;
              const yL = 0.299 * r + 0.587 * g + 0.114 * b;
              lum[i] = yL; lumSum += yL; warmSum += (r - b);
              const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
              const s = mx === 0 ? 0 : d / mx; satSum += s;
              colorBins[Math.min(5, Math.floor(r * 6)) * 36 + Math.min(5, Math.floor(g * 6)) * 6 + Math.min(5, Math.floor(b * 6))]++;
              if (s > 0.18 && mx > 0.12 && mn < 0.92) {
                chromCount++;
                let h = 0;
                if (d > 0) { if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0)); else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; }
                hueBins[Math.floor((h / 6) * 12) % 12]++;
              }
              const key = ((R >> 4) << 8) | ((G >> 4) << 4) | (B >> 4);
              let pb = palBins.get(key);
              if (!pb) { pb = { r: 0, g: 0, b: 0, n: 0, satSum: 0 }; palBins.set(key, pb); }
              pb.r += R; pb.g += G; pb.b += B; pb.n++; pb.satSum += s;
              if (x < 8 || x >= W - 8 || y < 8 || y >= H - 8) {
                let bb = borderBins.get(key);
                if (!bb) { bb = { r: 0, g: 0, b: 0, n: 0 }; borderBins.set(key, bb); }
                bb.r += R; bb.g += G; bb.b += B; bb.n++;
              }
            }
          }
          const meanLum = lumSum / N;
          let lumVar = 0; for (let i = 0; i < N; i++) { const d = lum[i] - meanLum; lumVar += d * d; }
          const lumStd = Math.sqrt(lumVar / N), meanSat = satSum / N, warmBias = warmSum / N;
          let colorEntropy = 0; for (let b = 0; b < 216; b++) if (colorBins[b] > 0) { const p = colorBins[b] / N; colorEntropy -= p * Math.log2(p); }
          let hueEntropy = 0; if (chromCount > 50) for (let b = 0; b < 12; b++) if (hueBins[b] > 0) { const p = hueBins[b] / chromCount; hueEntropy -= p * Math.log2(p); }
          let edgeSum = 0, flatCount = 0, strongEdges = 0, axisAligned = 0;
          for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
            const idx = y * W + x;
            const gx = -lum[idx - W - 1] + lum[idx - W + 1] - 2 * lum[idx - 1] + 2 * lum[idx + 1] - lum[idx + W - 1] + lum[idx + W + 1];
            const gy = -lum[idx - W - 1] - 2 * lum[idx - W] - lum[idx - W + 1] + lum[idx + W - 1] + 2 * lum[idx + W] + lum[idx + W + 1];
            const mag = Math.hypot(gx, gy); edgeSum += mag;
            if (mag < 0.08) flatCount++;
            if (mag > 0.35) { strongEdges++; const ax = Math.abs(gx), ay = Math.abs(gy); if (ax > 3.2 * ay || ay > 3.2 * ax) axisAligned++; }
          }
          const innerN = (W - 2) * (H - 2);
          const edgeDensity = edgeSum / innerN, flatBgRatio = flatCount / innerN, axisLineRatio = strongEdges > 20 ? axisAligned / strongEdges : 0.5;
          let busy = 0, totalB = 0;
          for (let by = 0; by < H; by += 8) for (let bx = 0; bx < W; bx += 8) {
            let bm = 0; for (let yy = 0; yy < 8; yy++) for (let xx = 0; xx < 8; xx++) bm += lum[(by + yy) * W + (bx + xx)]; bm /= 64;
            let bv = 0; for (let yy = 0; yy < 8; yy++) for (let xx = 0; xx < 8; xx++) { const d = lum[(by + yy) * W + (bx + xx)] - bm; bv += d * d; }
            if (Math.sqrt(bv / 64) > 0.11) busy++; totalB++;
          }

          // Deterministic luminance-quantile seeded 10-cluster sRGB k-means for accurate area-share palette
          const ks = Math.min(1, 200 / Math.max(im.naturalWidth, im.naturalHeight));
          const kw = Math.max(1, Math.round(im.naturalWidth * ks)), kh = Math.max(1, Math.round(im.naturalHeight * ks));
          const kc = document.createElement('canvas'); kc.width = kw; kc.height = kh;
          const kctx = kc.getContext('2d', { willReadFrequently: true });
          kctx.drawImage(im, 0, 0, kw, kh);
          const kpx = kctx.getImageData(0, 0, kw, kh).data;
          const pts = [];
          for (let i = 0; i < kpx.length; i += 4) if (kpx[i + 3] > 200) pts.push([kpx[i], kpx[i + 1], kpx[i + 2]]);
          const pLum = (p) => 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
          const sortedPts = [...pts].sort((a, b) => pLum(a) - pLum(b));
          const K = 10;
          let cs = Array.from({ length: K }, (_, i) => sortedPts.length ? [...sortedPts[Math.min(sortedPts.length - 1, Math.floor(((i + 0.5) / K) * sortedPts.length))]] : [128, 128, 128]);
          const lab = new Uint8Array(pts.length);
          for (let it = 0; it < 14; it++) {
            const sums = cs.map(() => [0, 0, 0, 0]);
            for (let i = 0; i < pts.length; i++) {
              const p = pts[i];
              let best = 0, bd = Infinity;
              for (let k = 0; k < K; k++) {
                const d = (p[0] - cs[k][0]) ** 2 + (p[1] - cs[k][1]) ** 2 + (p[2] - cs[k][2]) ** 2;
                if (d < bd) { bd = d; best = k; }
              }
              lab[i] = best;
              sums[best][0] += p[0]; sums[best][1] += p[1]; sums[best][2] += p[2]; sums[best][3]++;
            }
            cs = cs.map((c0, k) => sums[k][3] ? [sums[k][0] / sums[k][3], sums[k][1] / sums[k][3], sums[k][2] / sums[k][3]] : c0);
          }
          const kCounts = cs.map(() => 0);
          for (let i = 0; i < lab.length; i++) kCounts[lab[i]]++;
          const merged = [];
          cs.map((c0, k) => ({ c: c0, n: kCounts[k] })).sort((a, b) => b.n - a.n).forEach((e) => {
            const hit = merged.find((m) => Math.hypot(m.c[0] - e.c[0], m.c[1] - e.c[1], m.c[2] - e.c[2]) < 18);
            if (hit) hit.n += e.n; else if (e.n > 0) merged.push(e);
          });
          const kTotal = pts.length || 1;
          const lightPct = Math.round((pts.filter((p) => pLum(p) > 160).length / kTotal) * 100);
          const darkPct = Math.round((pts.filter((p) => pLum(p) < 60).length / kTotal) * 100);

          const sortedBins = [...palBins.values()].map(b => ({ r: b.r / b.n, g: b.g / b.n, b: b.b / b.n, n: b.n, sat: b.satSum / b.n, lum: relLum(b.r / b.n, b.g / b.n, b.b / b.n) })).sort((a, b) => b.n - a.n);
          const swatches = [];
          for (const cand of sortedBins) {
            if (swatches.every(sw => colorDist(sw, cand) > 28)) {
              swatches.push(cand);
              if (swatches.length >= 8) break;
            }
          }
          const topBorder = [...borderBins.values()].sort((a, b) => b.n - a.n)[0] || sortedBins[0];
          const bgObj = { r: topBorder.r / topBorder.n, g: topBorder.g / topBorder.n, b: topBorder.b / topBorder.n };
          const bgLum = relLum(bgObj.r, bgObj.g, bgObj.b);
          const inkCand = sortedBins.filter(c0 => c0.n >= N * 0.004).sort((a, b) => Math.abs(b.lum - bgLum) - Math.abs(a.lum - bgLum))[0] || (bgLum > 0.5 ? { r: 20, g: 20, b: 20 } : { r: 244, g: 244, b: 244 });
          const accentCand = sortedBins.filter(c0 => c0.n >= N * 0.002 && c0.sat >= 0.22 && c0.lum >= 0.14 && c0.lum <= 0.88).sort((a, b) => (b.sat * Math.log(b.n + 1)) - (a.sat * Math.log(a.n + 1)))[0] || swatches.find(s => colorDist(s, bgObj) > 45 && colorDist(s, inkCand) > 45) || inkCand;
          const surfaceCand = swatches.find(s => colorDist(s, bgObj) > 14 && colorDist(s, bgObj) < 90 && s.sat < 0.24) || { r: bgLum > 0.5 ? Math.max(0, bgObj.r - 12) : Math.min(255, bgObj.r + 14), g: bgLum > 0.5 ? Math.max(0, bgObj.g - 12) : Math.min(255, bgObj.g + 14), b: bgLum > 0.5 ? Math.max(0, bgObj.b - 12) : Math.min(255, bgObj.b + 14) };
          const mutedCand = { r: (bgObj.r * 0.45 + inkCand.r * 0.55), g: (bgObj.g * 0.45 + inkCand.g * 0.55), b: (bgObj.b * 0.45 + inkCand.b * 0.55) };

          const areaShares = merged.map((e, idx) => {
            const c0 = e.c;
            const mx = Math.max(c0[0], c0[1], c0[2]), mn = Math.min(c0[0], c0[1], c0[2]);
            const sat = mx > 0 ? Math.round(((mx - mn) / mx) * 100) : 0;
            const l = Math.round(pLum(c0) / 2.55);
            let role = 'tone';
            if (idx === 0) role = 'ground';
            else if (sat >= 35 && l >= 16 && l <= 88) role = 'accent';
            else if (Math.abs(l / 100 - bgLum) >= 0.45) role = 'ink';
            else role = 'surface';
            return { hex: toHex(c0[0], c0[1], c0[2]), sharePct: +((e.n / kTotal) * 100).toFixed(1), lum: l, sat, role };
          });

          let gridDataUrl = null;
          if (${wantGrid ? 'true' : 'false'}) {
            const gw = Math.min(1440, im.naturalWidth), gh = Math.round((gw / im.naturalWidth) * im.naturalHeight);
            const scaleRatio = im.naturalWidth / gw;
            const gc = document.createElement('canvas'); gc.width = gw; gc.height = gh;
            const gctx = gc.getContext('2d');
            gctx.drawImage(im, 0, 0, gw, gh);
            const stepOrig = im.naturalWidth > 1600 ? 200 : im.naturalWidth > 600 ? 100 : 50;
            gctx.font = '600 11px ui-monospace, monospace';
            for (let ox = stepOrig; ox < im.naturalWidth; ox += stepOrig) {
              const x = Math.round(ox / scaleRatio) + 0.5;
              gctx.strokeStyle = 'rgba(0,0,0,0.45)'; gctx.beginPath(); gctx.moveTo(x, 0); gctx.lineTo(x, gh); gctx.stroke();
              gctx.strokeStyle = 'rgba(255,255,255,0.45)'; gctx.setLineDash([4, 4]); gctx.beginPath(); gctx.moveTo(x, 0); gctx.lineTo(x, gh); gctx.stroke(); gctx.setLineDash([]);
              gctx.fillStyle = 'rgba(0,0,0,0.72)'; gctx.fillRect(x + 2, 4, 34, 15);
              gctx.fillStyle = '#fff'; gctx.fillText(String(ox), x + 5, 15);
            }
            for (let oy = stepOrig; oy < im.naturalHeight; oy += stepOrig) {
              const y = Math.round(oy / scaleRatio) + 0.5;
              gctx.strokeStyle = 'rgba(0,0,0,0.45)'; gctx.beginPath(); gctx.moveTo(0, y); gctx.lineTo(gw, y); gctx.stroke();
              gctx.strokeStyle = 'rgba(255,255,255,0.45)'; gctx.setLineDash([4, 4]); gctx.beginPath(); gctx.moveTo(0, y); gctx.lineTo(gw, y); gctx.stroke(); gctx.setLineDash([]);
              gctx.fillStyle = 'rgba(0,0,0,0.72)'; gctx.fillRect(4, y + 2, 34, 15);
              gctx.fillStyle = '#fff'; gctx.fillText(String(oy), 7, y + 13);
            }
            gctx.fillStyle = 'rgba(0,0,0,0.82)'; gctx.fillRect(6, gh - 24, 148, 18);
            gctx.fillStyle = '#fff'; gctx.fillText(im.naturalWidth + 'x' + im.naturalHeight + ' (step ' + stepOrig + 'px)', 10, gh - 11);
            gridDataUrl = gc.toDataURL('image/png');
          }

          await fetch('/done', { method: 'POST', body: JSON.stringify({
            width: im.naturalWidth,
            height: im.naturalHeight,
            features: [+meanLum.toFixed(4), +lumStd.toFixed(4), +meanSat.toFixed(4), +warmBias.toFixed(4), +colorEntropy.toFixed(4), +edgeDensity.toFixed(4), +axisLineRatio.toFixed(4), +flatBgRatio.toFixed(4), +hueEntropy.toFixed(4), +(busy / totalB).toFixed(4)],
            palette: {
              bg: toHex(bgObj.r, bgObj.g, bgObj.b),
              surface: toHex(surfaceCand.r, surfaceCand.g, surfaceCand.b),
              ink: toHex(inkCand.r, inkCand.g, inkCand.b),
              muted: toHex(mutedCand.r, mutedCand.g, mutedCand.b),
              accent: toHex(accentCand.r, accentCand.g, accentCand.b),
              polarity: bgLum >= 0.5 ? 'light' : 'dark',
              lightPct,
              darkPct,
              areaShares,
              swatches: swatches.slice(0, 6).map(s => ({ hex: toHex(s.r, s.g, s.b), pct: +((s.n / N) * 100).toFixed(1), sat: +s.sat.toFixed(2), lum: +s.lum.toFixed(2) })),
            },
            gridDataUrl,
          })});
        } catch (e) { await fetch('/fail', { method: 'POST', body: String(e && e.stack || e) }); }
      })();
    </script></body></html>`;

    const raw = await runChromeCanvasJob(browser, workerHtml, fileMap, 50000);
    const f = raw.features;
    const [meanLum, lumStd, meanSat, warmBias, colorEntropy, edgeDensity, axisLineRatio, flatBgRatio, hueEntropy, highFreqClutter] = f;
    let recommendedManifold = 'editorial-landing';
    if (domOrganTokens?.detectedTopology === 'dense-app-workspace') recommendedManifold = 'app-workspace';
    else if (domOrganTokens?.detectedTopology === 'full-bleed-poster') recommendedManifold = 'full-bleed-poster';
    else if (domOrganTokens?.detectedTopology === 'multi-device-showcase') recommendedManifold = 'mobile-showcase';
    else if (flatBgRatio < 0.45 && edgeDensity > 0.25) recommendedManifold = 'full-bleed-poster';
    else if (axisLineRatio > 0.62 && meanSat < 0.08) recommendedManifold = 'app-workspace';

    const pxEval = scoreArtifact10D(f, recommendedManifold);
    const whitespaceTargetPct = Math.round(clamp(flatBgRatio * 100, 18, 86));
    const typographicHint = domOrganTokens
      ? `Display: ${domOrganTokens.displayFont} (${domOrganTokens.displaySize}/${domOrganTokens.displayWeight}, tracking ${domOrganTokens.displayTracking}) | Body: ${domOrganTokens.bodyFont} (${domOrganTokens.bodySize})` + (domOrganTokens.monoFont ? ` | Mono: ${domOrganTokens.monoFont}` : '')
      : (raw.palette.polarity === 'dark'
          ? 'High-contrast dark ground: pair crisp Neo-Grotesk or tight Geometric Display (-0.035em tracking) with restrained 11px IBM Plex Mono metadata.'
          : 'Airy gallery ground: pair high-contrast Editorial Display Serif or tight Swiss Sans with generous breathing room and 11px technical metadata.');

    const { tasteTokens, numericRules, feels, swaps, avoid } = buildTasteRulesAndTokens({
      raw,
      domOrganTokens,
      videoTiming,
      whitespaceTargetPct,
      recommendedManifold,
    });

    const directorPromptSeed = mode === 'avoid'
      ? `[AVOID REFERENCE DNA] Steer AWAY from ${path.basename(inputTarget)} (quadrant=${pxEval.quadrant}, bg=${raw.palette.bg}, accent=${raw.palette.accent}). Maintain 10D distance >= ${minDist10D} and invert polarity/palette.`
      : `[REFERENCE DNA SEED — INSPIRE, DO NOT CLONE] Absorb craft & tonal discipline from ${isUrl ? inputTarget : path.basename(inputTarget)} (quadrant=${pxEval.quadrant}, manifold=${recommendedManifold}, polarity=${raw.palette.polarity}, whitespace≈${whitespaceTargetPct}%). Palette anchor: bg ${raw.palette.bg}, surface ${raw.palette.surface}, ink ${raw.palette.ink}, accent ${raw.palette.accent}. ${typographicHint}. NUMERIC RULES: ${numericRules.join(' | ')}. ANTI-CLONE RULE: Keep 10D visual distance between ${minDist10D} and 3.6 — invent a genuinely fresh spatial topology and domain composition rather than copying layout geometry.`;

    let savedGridPath = null;
    if (gridOutFlag && raw.gridDataUrl) {
      savedGridPath = path.resolve(gridOutFlag);
      fs.mkdirSync(path.dirname(savedGridPath), { recursive: true });
      fs.writeFileSync(savedGridPath, Buffer.from(raw.gridDataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'));
    }

    const dnaDoc = {
      schemaVersion: 'gestalt-ref-dna-v4.7',
      extractedAt: new Date().toISOString(),
      source: isUrl ? inputTarget : path.basename(absIn),
      sourceType,
      mode,
      dimensions: { width: raw.width, height: raw.height },
      quadrant: pxEval.quadrant,
      recommendedManifold,
      rPixelReference: pxEval.rPixel,
      whitespaceTargetPct,
      feels,
      numericRules,
      swaps,
      avoid,
      tasteTokens,
      features10D: {
        vector: f,
        named: { meanLum, lumStd, meanSat, warmBias, colorEntropy, edgeDensity, axisLineRatio, flatBgRatio, hueEntropy, highFreqClutter },
      },
      palette: raw.palette,
      organTokens: domOrganTokens,
      ...(videoTiming ? { videoTiming } : {}),
      ...(savedGridPath ? { gridPath: savedGridPath } : {}),
      antiCloneGuard: {
        mode,
        minDist10D,
        maxInspireDist10D: 3.8,
        rule: mode === 'avoid'
          ? `Candidate 10D distance to reference must be >= ${minDist10D}.`
          : `Sweet-spot 10D distance is [${minDist10D}, 3.8]: preserves mood/craft while blocking layout cloning.`,
      },
      directorPromptSeed,
    };

    let canvasIndexPath = null;
    if (canvasOutFlag) {
      const canvasDir = path.resolve(canvasOutFlag);
      fs.mkdirSync(canvasDir, { recursive: true });
      let sourceRelFile = null;
      if (isVideo && contactSheetTmpPath && fs.existsSync(contactSheetTmpPath)) {
        sourceRelFile = 'source.png';
        fs.copyFileSync(contactSheetTmpPath, path.join(canvasDir, sourceRelFile));
      } else if (fs.existsSync(imgPath)) {
        const srcExt = isImage ? ext : '.png';
        sourceRelFile = `source${srcExt}`;
        fs.copyFileSync(imgPath, path.join(canvasDir, sourceRelFile));
      }
      if (raw.gridDataUrl) {
        const gridPathInCanvas = path.join(canvasDir, 'grid.png');
        fs.writeFileSync(gridPathInCanvas, Buffer.from(raw.gridDataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'));
        dnaDoc.gridPath = dnaDoc.gridPath || gridPathInCanvas;
      }
      fs.writeFileSync(path.join(canvasDir, '.gitignore'), 'source.*\ngrid.png\n');
      canvasIndexPath = path.join(canvasDir, 'index.html');
      fs.writeFileSync(canvasIndexPath, buildTasteCanvasHtml({ dnaDoc, sourceRelFile, isVideo }));
      dnaDoc.tasteCanvasPath = canvasIndexPath;
    }

    if (outFlag) {
      const absOut = path.resolve(outFlag);
      fs.mkdirSync(path.dirname(absOut), { recursive: true });
      fs.writeFileSync(absOut, JSON.stringify(dnaDoc, null, 2));
      console.log(
        `[STEAL-DNA] ${dnaDoc.source} [${sourceType}] -> quad=${dnaDoc.quadrant} | manifold=${recommendedManifold} | R_ref=${pxEval.rPixel} | bg=${raw.palette.bg} ink=${raw.palette.ink} accent=${raw.palette.accent} | whitespace=${whitespaceTargetPct}%` +
        (videoTiming ? ` | cuts=${videoTiming.cutCount} (med ${videoTiming.medianCutMs}ms)` : '') +
        (canvasIndexPath ? ` | canvas=${canvasIndexPath}` : '') +
        ` -> ${absOut}`
      );
    } else {
      console.log(JSON.stringify(dnaDoc, null, 2));
    }
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

// ---------------------------------------------------------------------------
// 11b. --pick-color & --crop-image: Precision Pixel Inspection Helpers
// ---------------------------------------------------------------------------
async function cmdPickColor() {
  const imgArg = getFlag('--pick-color');
  const idx = argv.indexOf('--pick-color');
  const coords = [];
  for (let i = idx + 2; i < argv.length && !argv[i].startsWith('--'); i++) {
    const m = /^(\d+),(\d+)$/.exec(argv[i].trim());
    if (m) coords.push({ x: Number(m[1]), y: Number(m[2]) });
  }
  if (!imgArg || !coords.length) {
    throw new Error('Usage: --pick-color <image> <x,y> [x2,y2 ...]');
  }
  const absImg = path.resolve(imgArg);
  if (!fs.existsSync(absImg)) throw new Error(`Image not found: ${absImg}`);
  const browser = findBrowser();
  const workerHtml = `<!doctype html><html><body><script>
    const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('load')); i.src = src; });
    (async () => {
      try {
        const im = await load('/img');
        const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(im, 0, 0);
        const pts = ${JSON.stringify(coords)};
        const out = pts.map(({ x, y }) => {
          const cx = Math.max(0, Math.min(im.naturalWidth - 1, x));
          const cy = Math.max(0, Math.min(im.naturalHeight - 1, y));
          const d = ctx.getImageData(cx, cy, 1, 1).data;
          const hex = '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
          const lum = Math.round((0.2126 * d[0] + 0.7152 * d[1] + 0.0722 * d[2]) / 2.55);
          const mx = Math.max(d[0], d[1], d[2]), mn = Math.min(d[0], d[1], d[2]);
          const sat = mx ? Math.round(((mx - mn) / mx) * 100) : 0;
          return { x: cx, y: cy, hex, rgb: 'rgb(' + d[0] + ', ' + d[1] + ', ' + d[2] + ')', lum, sat };
        });
        await fetch('/done', { method: 'POST', body: JSON.stringify({ width: im.naturalWidth, height: im.naturalHeight, samples: out }) });
      } catch (e) { await fetch('/fail', { method: 'POST', body: String(e && e.stack || e) }); }
    })();
  </script></body></html>`;
  const res = await runChromeCanvasJob(browser, workerHtml, { '/img': absImg }, 30000);
  console.log(JSON.stringify(res, null, 2));
}

async function cmdCropImage() {
  const imgArg = getFlag('--crop-image');
  const idx = argv.indexOf('--crop-image');
  const boxArg = argv[idx + 2];
  const outFlag = getFlag('--out', null);
  const zoom = Math.max(1, Math.min(8, Number(getFlag('--zoom', '4'))));
  const m = boxArg && /^(\d+),(\d+),(\d+),(\d+)$/.exec(boxArg.trim());
  if (!imgArg || !m || !outFlag) {
    throw new Error('Usage: --crop-image <image> <x,y,w,h> --out <out.png> [--zoom 4]');
  }
  const absImg = path.resolve(imgArg);
  if (!fs.existsSync(absImg)) throw new Error(`Image not found: ${absImg}`);
  const box = { x: Number(m[1]), y: Number(m[2]), w: Number(m[3]), h: Number(m[4]) };
  const browser = findBrowser();
  const workerHtml = `<!doctype html><html><body><script>
    const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('load')); i.src = src; });
    (async () => {
      try {
        const im = await load('/img');
        const b = ${JSON.stringify(box)}, z = ${zoom};
        const sx = Math.max(0, Math.min(im.naturalWidth - 1, b.x));
        const sy = Math.max(0, Math.min(im.naturalHeight - 1, b.y));
        const sw = Math.max(1, Math.min(im.naturalWidth - sx, b.w));
        const sh = Math.max(1, Math.min(im.naturalHeight - sy, b.h));
        const c = document.createElement('canvas'); c.width = sw * z; c.height = sh * z;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(im, sx, sy, sw, sh, 0, 0, c.width, c.height);
        await fetch('/done', { method: 'POST', body: JSON.stringify({ width: c.width, height: c.height, dataUrl: c.toDataURL('image/png') }) });
      } catch (e) { await fetch('/fail', { method: 'POST', body: String(e && e.stack || e) }); }
    })();
  </script></body></html>`;
  const res = await runChromeCanvasJob(browser, workerHtml, { '/img': absImg }, 30000);
  const absOut = path.resolve(outFlag);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  fs.writeFileSync(absOut, Buffer.from(res.dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'));
  console.log(`[CROP] ${path.basename(absImg)} (${box.x},${box.y},${box.w},${box.h} @ ${zoom}x -> ${res.width}x${res.height}) -> ${absOut}`);
}

// ---------------------------------------------------------------------------
// 11c. parseTasteCanvas & --taste-canvas: Stage 1 Rollout Auto-Injection
// ---------------------------------------------------------------------------
function resolveTasteCanvasFile(inputPath) {
  const abs = path.resolve(inputPath);
  if (!fs.existsSync(abs)) {
    throw new Error(`Taste canvas not found: ${abs}`);
  }
  if (fs.statSync(abs).isDirectory()) {
    const idx = path.join(abs, 'index.html');
    if (!fs.existsSync(idx)) {
      throw new Error(`Taste canvas index.html not found inside directory: ${abs}`);
    }
    return idx;
  }
  return abs;
}

function parseTasteCanvasHeader(html) {
  const headerMatch = html.match(/<!--([\s\S]*?Rules:[\s\S]*?)-->/);
  if (!headerMatch) return null;
  const hText = headerMatch[1];
  let section = null;
  const feelsParts = [];
  const swapsParts = [];
  const avoidParts = [];
  const numericRules = [];

  for (const rawLine of hText.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const mFeels = /^Feels:\s*(.*)$/i.exec(line);
    if (mFeels) {
      section = 'feels';
      if (mFeels[1].trim()) feelsParts.push(mFeels[1].trim());
      continue;
    }
    const mRules = /^Rules:\s*(.*)$/i.exec(line);
    if (mRules) {
      section = 'rules';
      const rest = mRules[1].trim();
      if (rest) {
        numericRules.push(rest.replace(/^-\s+/, '').trim());
      }
      continue;
    }
    const mSwaps = /^Swaps:\s*(.*)$/i.exec(line);
    if (mSwaps) {
      section = 'swaps';
      if (mSwaps[1].trim()) swapsParts.push(mSwaps[1].trim());
      continue;
    }
    const mAvoid = /^Avoid:\s*(.*)$/i.exec(line);
    if (mAvoid) {
      section = 'avoid';
      if (mAvoid[1].trim()) avoidParts.push(mAvoid[1].trim());
      continue;
    }
    if (/^Note:\s*/i.test(line)) {
      section = 'note';
      continue;
    }
    if (section === 'rules' && /^-\s+/.test(line)) {
      numericRules.push(line.replace(/^-\s+/, '').trim());
    } else if (section === 'feels') {
      feelsParts.push(line);
    } else if (section === 'swaps') {
      swapsParts.push(line);
    } else if (section === 'avoid') {
      avoidParts.push(line.replace(/^-\s+/, '').trim());
    }
  }

  return {
    raw: hText,
    feels: feelsParts.join(' ').trim() || null,
    numericRules,
    swaps: swapsParts.join(' ').trim() || null,
    avoid: avoidParts.join('; ').trim() || null,
  };
}

function parseTasteCanvas(inputPath) {
  const absFile = resolveTasteCanvasFile(inputPath);
  const html = fs.readFileSync(absFile, 'utf8');

  const rootTokens = {};
  for (const rm of html.matchAll(/:root\s*\{([\s\S]*?)\}/g)) {
    const body = rm[1].replace(/\/\*[\s\S]*?\*\//g, '');
    for (const vm of body.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
      const key = vm[1].trim();
      // Exclude infinite-canvas viewer chrome variables (--canvas, --canvas-*)
      if (key === '--canvas' || key.startsWith('--canvas-')) continue;
      rootTokens[key] = vm[2].trim();
    }
  }
  const rootTokenKeys = Object.keys(rootTokens);
  const tasteTokenCount = rootTokenKeys.filter((k) => k.startsWith('--taste-')).length;
  if (!rootTokenKeys.length) {
    throw new Error(`Taste canvas "${absFile}" defines zero :root CSS custom properties.`);
  }

  const header = parseTasteCanvasHeader(html);
  if (!header || !header.numericRules.length) {
    throw new Error(`Taste canvas "${absFile}" is missing a header comment with numeric Rules.`);
  }

  const pieces = [];
  for (const tm of html.matchAll(/<template\b([^>]*)>/gi)) {
    const attrs = tm[1];
    const id = (attrs.match(/\bid="([^"]+)"/i) || [])[1] || '';
    const name = (attrs.match(/\bdata-name="([^"]+)"/i) || [])[1] || '';
    const w = Number((attrs.match(/\bdata-w="(\d+)"/i) || [])[1] || 0);
    const h = Number((attrs.match(/\bdata-h="(\d+)"/i) || [])[1] || 0);
    if (id || name) pieces.push({ id, name, ...(w ? { w } : {}), ...(h ? { h } : {}) });
  }

  const rootCssBlock = `:root {\n${rootTokenKeys.map((k) => `  ${k}: ${rootTokens[k]};`).join('\n')}\n}`;
  const relSource = path.relative(process.cwd(), absFile);
  const sourceLabel = relSource && !relSource.startsWith('..') && !path.isAbsolute(relSource)
    ? relSource
    : path.join(path.basename(path.dirname(absFile)), path.basename(absFile));

  const promptLines = [
    '[TASTE CANVAS INJECTION — STAGE 1 ROLLOUT]',
    `Source: ${sourceLabel} (${pieces.length} piece(s))`,
    ...(header.feels ? [`Feels: ${header.feels}`] : []),
    '',
    'MANDATORY :root TOKENS (inherit role tokens directly; preserve polarity and contrast discipline):',
    rootCssBlock,
    '',
    'MANDATORY NUMERIC RULES:',
    ...header.numericRules.map((r, i) => `${i + 1}. ${r}`),
    ...(header.swaps ? ['', `Swaps: ${header.swaps}`] : []),
    ...(header.avoid ? [`Avoid: ${header.avoid}`] : []),
    'Anti-Clone Guard: Absorb tokens, spacing ratios, and motion rhythm into a fresh domain layout with original CSS/SVG/Canvas visuals; never reference or crop source.*.',
    'Focus-Ring Hygiene: Suppress pointer-triggered outlines on custom controls (especially focusable <svg> dials/sliders via outline-none on <svg>) and scope accessible :focus-visible cues to the interactive thumb/control surface without overlapping labels or clipping inside overflow: hidden.',
    'Loading & Skeleton Hygiene: Match exact loaded grid/column/card count and heights during reload (keep CLS <= 0.10), mirror surface polarity and border radii, never flash blank screens, bare "Loading..." text, or premature empty/offline/error states before initial fetch settles, and respect prefers-reduced-motion on shimmer/pulse animations.',
  ];

  return {
    schemaVersion: 'gestalt-taste-canvas-inject-v1',
    source: sourceLabel,
    rootTokenCount: rootTokenKeys.length,
    tasteTokenCount,
    rootTokens,
    rootCssBlock,
    feels: header.feels,
    numericRules: header.numericRules,
    swaps: header.swaps,
    avoid: header.avoid,
    pieces,
    builderPromptBlock: promptLines.join('\n'),
  };
}

function cmdTasteCanvas() {
  const target = getFlag('--taste-canvas', null);
  const format = String(getFlag('--format', 'json') || 'json').toLowerCase();
  const outFlag = getFlag('--out', null);
  if (!target || target === 'true') {
    throw new Error('Usage: --taste-canvas <tasteDir|index.html> [--format json|prompt] [--out <file>]');
  }
  const parsed = parseTasteCanvas(target);
  const rendered = format === 'prompt' ? parsed.builderPromptBlock : JSON.stringify(parsed, null, 2);
  if (outFlag) {
    const absOut = path.resolve(outFlag);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, rendered + '\n', 'utf8');
    console.log(`[TASTE-CANVAS] Exported ${parsed.rootTokenCount} :root token(s) + ${parsed.numericRules.length} numeric rule(s) (${format}) -> ${absOut}`);
  } else {
    console.log(rendered);
  }
}

// ---------------------------------------------------------------------------
// 11d. --check-canvas: Deterministic Taste Canvas Verification & 1:1 Solo Shots
// ---------------------------------------------------------------------------
async function cmdCheckCanvas() {
  const htmlArg = getFlag('--check-canvas');
  const outFlag = getFlag('--out', null);
  if (!htmlArg || htmlArg === 'true') {
    throw new Error('Usage: --check-canvas <taste/slug/index.html> [--out <shotsDir>]');
  }
  const absFile = path.resolve(htmlArg);
  if (!fs.existsSync(absFile)) throw new Error(`Taste canvas not found: ${absFile}`);
  const dir = path.dirname(absFile);
  const html = fs.readFileSync(absFile, 'utf8');
  const problems = [];
  const warnings = [];

  // 1. Header comment contract (Feels / Rules / Swaps / Avoid)
  const headerMatch = html.match(/<!--([\s\S]*?Rules:[\s\S]*?)-->/);
  if (!headerMatch) {
    problems.push('Missing machine-readable header comment with Feels / Rules / Swaps / Avoid.');
  } else {
    const hText = headerMatch[1];
    if (!/Feels:/i.test(hText)) problems.push('Header comment missing "Feels:" line.');
    if (!/Avoid:/i.test(hText)) warnings.push('Header comment missing "Avoid:" line.');
    const ruleLines = hText
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => /^(?:Rules:\s*)?-\s+/.test(l))
      .map((l) => l.replace(/^(?:Rules:\s*)?-\s+/, '').trim());
    if (ruleLines.length < 3 || ruleLines.length > 6) {
      problems.push(`Rules count must be 3-6 (found ${ruleLines.length}).`);
    }
    for (const r of ruleLines) {
      if (r.length > 130) problems.push(`Rule exceeds 130 chars (${r.length}): "${r.slice(0, 60)}..."`);
      if (!/\d/.test(r)) problems.push(`Rule lacks a measured number/ratio: "${r}"`);
      if (/\b(?:x|y|left|top)\s*[:=]\s*\d{2,}\s*(?:px)?\b/i.test(r)) {
        problems.push(`Rule pins absolute coordinates instead of proportions: "${r}"`);
      }
    }
  }

  // 2. :root token count
  const rootMatch = html.match(/:root\s*\{([\s\S]*?)\}/);
  const tasteVars = rootMatch ? [...rootMatch[1].matchAll(/(--taste-[a-z0-9-]+)\s*:/gi)].map((m) => m[1]) : [];
  if (tasteVars.length < 4) {
    problems.push(`:root must define >= 4 --taste-* role variables (found ${tasteVars.length}).`);
  }

  // 3. Template inventory, widths, duplicates, placeholders, reduced-motion, and copyright isolation
  const templates = [];
  const seenIds = new Set();
  const seenHeadlines = new Map();
  const picExt = /\.(png|jpe?g|webp|gif|avif|heic|tiff?|bmp|mp4|mov|webm)$/i;
  const localImgRefs = (str) =>
    [...str.matchAll(/(?:src=|url\()\s*["']?([^"')\s>]+)|['"]([^'"\s]+\.(?:png|jpe?g|webp|gif|avif))['"]/gi)]
      .map((m) => m[1] || m[2])
      .filter((u) => u && picExt.test(u) && !/^(https?:|data:)/i.test(u));

  for (const m of html.matchAll(/<template\b([^>]*)>([\s\S]*?)<\/template>/gi)) {
    const attrs = m[1];
    const body = m[2];
    const id = (attrs.match(/\bid="([^"]+)"/i) || [])[1] || '';
    const name = (attrs.match(/\bdata-name="([^"]+)"/i) || [])[1] || '';
    const w = Number((attrs.match(/\bdata-w="(\d+)"/i) || [])[1] || 0);
    if (!id) problems.push(`Template "${name || 'unnamed'}" is missing an id attribute.`);
    else if (seenIds.has(id)) problems.push(`Duplicate template id: "${id}".`);
    else seenIds.add(id);

    const isLayout = /^Layout\b/i.test(name);
    const isSig = /^Signature\b/i.test(name);
    if (w > 720 && !isLayout && !(isSig && w <= 960)) {
      problems.push(`Piece "${id}" width (${w}px) exceeds 720px limit (Signature max 960px).`);
    }
    if (/\b(lorem ipsum|placeholder|todo:)\b/i.test(body)) {
      problems.push(`Piece "${id}" contains placeholder text (Lorem ipsum / TODO).`);
    }
    if (/@keyframes\b/i.test(body) && !/prefers-reduced-motion/i.test(body)) {
      problems.push(`Animated piece "${id}" is missing @media (prefers-reduced-motion: reduce).`);
    }
    const refs = localImgRefs(body);
    if (refs.length && !/^Source\b/i.test(name)) {
      problems.push(`Piece "${id}" references local raster file(s) (${refs.join(', ')}): only "Source · ..." may reference source.*.`);
    }
    for (const hm of body.matchAll(/<(?:h1|h2|h3)\b[^>]*>([^<]{8,})<\/(?:h1|h2|h3)>/gi)) {
      const hNorm = hm[1].trim().toLowerCase().replace(/\s+/g, ' ');
      if (seenHeadlines.has(hNorm)) {
        warnings.push(`Duplicate headline "${hm[1].trim()}" in "${id}" and "${seenHeadlines.get(hNorm)}".`);
      } else {
        seenHeadlines.set(hNorm, id);
      }
    }
    templates.push({ id, name, w });
  }

  for (const sm of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    const refs = localImgRefs(sm[1]);
    if (refs.length) {
      problems.push(`Script loads local raster file(s) (${refs.join(', ')}): pieces must draw visuals in CSS/SVG/Canvas, never crop source.*.`);
    }
  }

  const hasPiece = (re) => templates.some((t) => re.test(t.name));
  if (!hasPiece(/^Palette\b/i)) problems.push('Missing required "Palette · ..." piece.');
  if (!hasPiece(/^Fonts?\b/i)) problems.push('Missing required "Fonts · ..." piece.');
  if (!hasPiece(/^Type\s*scale\b/i)) problems.push('Missing required "Type scale · ..." piece.');
  if (!hasPiece(/^Signature\b/i)) problems.push('Missing required "Signature · ..." piece.');
  if (!hasPiece(/^Application\b/i)) problems.push('Missing required "Application · ..." piece.');

  // 4. Copyright isolation beside index.html
  const dirEntries = fs.readdirSync(dir);
  const keptSources = dirEntries.filter((n) => /^source\.[a-z0-9]+$/i.test(n));
  const extraRasters = dirEntries.filter((n) => picExt.test(n) && !/^source\.[a-z0-9]+$/i.test(n) && n !== 'grid.png');
  if (keptSources.length) {
    const giPath = path.join(dir, '.gitignore');
    const giText = fs.existsSync(giPath) ? fs.readFileSync(giPath, 'utf8') : '';
    if (!/source\.\*|source\./.test(giText)) {
      problems.push('Add a .gitignore beside index.html containing "source.*" so reference files are never committed.');
    }
  }
  if (extraRasters.length) {
    problems.push(`Unexpected raster file(s) beside index.html (${extraRasters.join(', ')}): keep only source.<ext> (and optional grid.png).`);
  }

  // 5. Headless Chrome runtime verification + ?solo=<id> 2x PNG shots
  const shots = [];
  const shotsDir = outFlag ? path.resolve(outFlag) : null;
  if (shotsDir) fs.mkdirSync(shotsDir, { recursive: true });
  const browser = findBrowser();
  const fileUrl = pathToFileURL(absFile).href;
  await withCdpPage(browser, async (send, consoleErrors) => {
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: fileUrl });
    const deadlineMain = Date.now() + 14000;
    let rt = { mounted: 0, failedFonts: [] };
    let completeSince = null;
    let lastMounted = -1;
    while (Date.now() < deadlineMain) {
      await new Promise((r) => setTimeout(r, 250));
      let runtimeCheck = null;
      try {
        runtimeCheck = await send('Runtime.evaluate', {
          awaitPromise: true,
          returnByValue: true,
          expression: `(async () => {
            if (location.href === 'about:blank') return { ready: false, complete: false, mounted: 0, failedFonts: [] };
            const mountedNow = document.querySelectorAll('.tc-item').length;
            if (mountedNow === 0 && document.readyState !== 'complete') return { ready: false, complete: false, mounted: 0, failedFonts: [] };
            try { if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))]); } catch {}
            const mounted = document.querySelectorAll('.tc-item').length;
            const failedFonts = [];
            let fontsLoading = false;
            try {
              for (const f of document.fonts || []) {
                if (f.status === 'loading') fontsLoading = true;
                if (f.status === 'error') failedFonts.push(f.family);
              }
            } catch {}
            return { ready: document.readyState === 'complete' || mounted > 0, complete: document.readyState === 'complete' && !fontsLoading, mounted, failedFonts: [...new Set(failedFonts)] };
          })()`,
        });
      } catch {
        continue;
      }
      const val = runtimeCheck?.result?.value;
      if (val && val.ready) {
        rt = val;
        if (val.mounted >= templates.length) break;
        if (val.complete) {
          if (val.mounted !== lastMounted) {
            lastMounted = val.mounted;
            completeSince = Date.now();
          } else if (completeSince && Date.now() - completeSince >= 1200) {
            break;
          }
        }
      }
    }
    if (rt.mounted !== templates.length) {
      problems.push(`Mounted ${rt.mounted} piece(s) but found ${templates.length} <template> declarations.`);
    }
    if (rt.failedFonts.length) warnings.push(`Unloaded fonts: ${rt.failedFonts.join(', ')}`);
    for (const err of [...new Set(consoleErrors || [])]) {
      problems.push(`Console error: ${err}`);
    }

    if (shotsDir) {
      for (const tpl of templates) {
        const vw = Math.max(tpl.w || 460, 320);
        await send('Emulation.setDeviceMetricsOverride', { width: vw, height: 900, deviceScaleFactor: 2, mobile: false });
        const soloUrl = `${fileUrl}?solo=${encodeURIComponent(tpl.id)}`;
        await send('Page.navigate', { url: soloUrl });
        let box = null;
        const deadlineSolo = Date.now() + 6000;
        while (Date.now() < deadlineSolo) {
          await new Promise((r) => setTimeout(r, 180));
          let boxRes = null;
          try {
            boxRes = await send('Runtime.evaluate', {
              awaitPromise: true,
              returnByValue: true,
              expression: `(async () => {
                if (document.readyState === 'loading') return null;
                const p = new URLSearchParams(location.search);
                if (p.get('solo') !== ${JSON.stringify(tpl.id)}) return null;
                const el = document.querySelector('.tc-frame');
                if (!el) return null;
                try { if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 500))]); } catch {}
                const r = el.getBoundingClientRect();
                if (r.width <= 0 || r.height <= 0) return null;
                return { x: Math.max(0, r.x), y: Math.max(0, r.y), width: Math.ceil(r.width), height: Math.ceil(r.height) };
              })()`,
            });
          } catch {
            continue;
          }
          box = boxRes?.result?.value || null;
          if (box) break;
        }
        if (box && box.height > 900) {
          await send('Emulation.setDeviceMetricsOverride', { width: vw, height: box.height, deviceScaleFactor: 2, mobile: false });
          await new Promise((r) => setTimeout(r, 250));
          const box2 = await send('Runtime.evaluate', {
            returnByValue: true,
            expression: `(() => { const r = document.querySelector('.tc-frame').getBoundingClientRect(); return { x: Math.max(0, r.x), y: Math.max(0, r.y), width: Math.ceil(r.width), height: Math.ceil(r.height) }; })()`,
          });
          box = box2?.result?.value || box;
        }
        if (box && box.width > 0 && box.height > 0) {
          const shot = await send('Page.captureScreenshot', {
            format: 'png',
            clip: { x: box.x, y: box.y, width: box.width, height: box.height, scale: 1 },
          });
          const outPng = path.join(shotsDir, `${tpl.id}.png`);
          fs.writeFileSync(outPng, Buffer.from(shot.data, 'base64'));
          shots.push(outPng);
        }
      }
    }
  }, 55000);

  const report = {
    schemaVersion: 'gestalt-check-canvas-v1',
    file: absFile,
    pass: problems.length === 0,
    pieceCount: templates.length,
    tasteVarCount: tasteVars.length,
    problems,
    warnings,
    shots,
  };
  console.log(JSON.stringify(report, null, 2));
  if (problems.length > 0) process.exitCode = 1;
}

// ---------------------------------------------------------------------------
// 12. --gen-assets: Batch Asset Planner & Synthesizer from Art Director Specs
// ---------------------------------------------------------------------------
function posixCommand(args) {
  if (process.platform === 'win32') return null;
  return args.map((arg) => "'" + arg.replaceAll("'", `'"'"'`) + "'").join(' ');
}

async function cmdGenAssets() {
  const inputTarget = getFlag('--gen-assets');
  const outDirFlag = getFlag('--out', null);
  const dryRun = argv.includes('--dry-run');
  const forceCutoutTrim = argv.includes('--cutout-trim');
  const providerFlag = (getFlag('--provider', 'auto') || 'auto').toLowerCase();
  const modelFlag = getFlag('--model', null);
  const cwd = path.resolve(getFlag('--cwd', process.cwd()));

  if (!inputTarget || inputTarget === 'true' || !outDirFlag) {
    throw new Error('Usage: --gen-assets <specsDir|spec-report.json> --out <assetsDir> [--provider auto|gemini|openai|fal|together|bfl|grok-cli] [--cutout-trim] [--dry-run]');
  }

  const absIn = path.resolve(inputTarget);
  const absOutDir = path.resolve(outDirFlag);
  fs.mkdirSync(absOutDir, { recursive: true });

  let specFiles = [];
  if (fs.statSync(absIn).isDirectory()) {
    specFiles = walkFiles(absIn, ['.json']).filter((f) => path.basename(f) !== 'spec-report.json' && path.basename(f) !== 'assets-manifest.json');
  } else {
    const doc = readJsonClean(absIn);
    if (Array.isArray(doc.selectedIds) && Array.isArray(doc.results)) {
      const baseDir = path.dirname(absIn);
      const selectedSet = new Set(doc.selectedIds);
      specFiles = doc.results
        .filter((r) => selectedSet.has(r.id) && r.file)
        .map((r) => path.join(baseDir, r.file))
        .filter((p) => fs.existsSync(p));
    } else {
      specFiles = [absIn];
    }
  }
  if (!specFiles.length) throw new Error(`No spec JSON files found from ${absIn}`);

  // Collect & deduplicate all required raster/cutout assets across specs
  const byFile = new Map();
  for (const sf of specFiles) {
    const spec = readJsonClean(sf);
    const list = Array.isArray(spec.assetManifest) ? spec.assetManifest : [];
    for (const a of list) {
      if (!a || typeof a !== 'object') continue;
      const t = String(a.type || '').toLowerCase();
      if (!/(?:image|photo|raster|3d|render|cutout|illustration)/i.test(t)) continue;
      const rawRel = String(a.path || a.file || a.id || '').trim();
      if (!rawRel) continue;
      const fileName = path.basename(rawRel);
      const needsCutout = Boolean(a.cutout === true || t.includes('cutout') || /cutout/i.test(fileName));
      const needsTrim = Boolean(forceCutoutTrim || a.trim === true || needsCutout);
      if (!byFile.has(fileName)) {
        byFile.set(fileName, {
          fileName,
          outPath: path.join(absOutDir, fileName),
          type: t,
          needsCutout,
          needsTrim,
          size: a.size || (needsCutout ? '1024x1024' : '1536x1024'),
          prompt: a.prompt || a.description || `Editorial high-craft visual asset for ${spec.id || fileName}`,
          referencedBy: [spec.id || path.basename(sf, '.json')],
        });
      } else {
        const prev = byFile.get(fileName);
        if (!prev.referencedBy.includes(spec.id)) prev.referencedBy.push(spec.id);
      }
    }
  }

  // Check available API providers (respecting image-providers.json strict mode)
  const userImgCfg = loadUserImageProvidersConfig(cwd, { probeOnly: true });
  if (userImgCfg?.configError) {
    throw new Error(`Failed to parse ${userImgCfg.configPath}: ${userImgCfg.configError}`);
  }
  const customReady = (userImgCfg?.providers || [])
    .filter((p) => p.credPresent && !modelRestriction(p.id, p.models, modelFlag) && (providerFlag === 'auto' || p.id === providerFlag))
    .map((p) => p.id);
  const strictCustom = userImgCfg?.mode === 'strict';
  const builtinReady = strictCustom ? [] : Object.keys(imageProviderKeys).filter((id) =>
    (providerFlag === 'auto' || id === providerFlag) && !modelRestriction(id, null, modelFlag) &&
    resolveRuntimeSecret(cwd, imageProviderKeys[id]));
  const grokLogin = strictCustom || !(providerFlag === 'auto' || providerFlag === GROK_CLI_PROVIDER_ID)
    ? null
    : detectGrokCliLogin();
  const cliLoginReady = grokLogin?.available && !modelRestriction(GROK_CLI_PROVIDER_ID, null, modelFlag) ? [GROK_CLI_PROVIDER_ID] : [];
  const readyProviders = [...customReady, ...builtinReady, ...cliLoginReady];
  const onlyCliLogin = readyProviders.length > 0 && readyProviders.every((id) => id === GROK_CLI_PROVIDER_ID);
  const strictBlocked = strictCustom && readyProviders.length === 0;
  const explicitCustom = userImgCfg?.providers.find((p) => p.id === providerFlag);
  const restriction = modelRestriction(providerFlag, explicitCustom?.models, modelFlag);
  const scriptSelf = path.resolve(process.argv[1]);

  const items = [];
  let cachedCount = 0, generatedCount = 0, pendingCount = 0, blockedCount = 0;

  for (const job of byFile.values()) {
    const exists = fs.existsSync(job.outPath) && fs.statSync(job.outPath).size > 256;
    if (exists) {
      cachedCount++;
      items.push({ ...job, status: 'cached', bytes: fs.statSync(job.outPath).size });
      continue;
    }
    if (strictBlocked || restriction) {
      blockedCount++;
      items.push({
        ...job,
        status: 'blocked',
        executionTier: strictBlocked ? 'blocked-by-strict-policy' : 'unsupported-model',
        blockedReason: restriction || `Provider "${providerFlag}" is not ready or not allowed under strict image-providers policy (${userImgCfg.configPath}).`,
        suggestedCli: null,
        postCutoutCli: null,
      });
      continue;
    }
    const genArgs = [scriptSelf, '--gen-image', '--cwd', cwd, `--prompt=${job.prompt}`, `--size=${job.size}`,
      `--provider=${providerFlag}`, '--out', job.outPath];
    if (modelFlag) genArgs.push(`--model=${modelFlag}`);
    if (job.needsCutout) genArgs.push('--cutout');
    if (dryRun || readyProviders.length === 0) {
      pendingCount++;
      const cutoutArgs = [process.execPath, scriptSelf, '--cutout', job.outPath, '--out', job.outPath];
      if (job.needsTrim) cutoutArgs.push('--trim');
      items.push({
        ...job,
        status: 'pending',
        executionTier: readyProviders.length === 0
          ? 'tier-1-session-native-generate-image'
          : onlyCliLogin ? 'tier-3-cli-login' : 'tier-2-api',
        suggestedArgv: [process.execPath, ...genArgs],
        suggestedCli: posixCommand([process.execPath, ...genArgs]),
        postCutoutArgv: job.needsCutout ? cutoutArgs : null,
        postCutoutCli: job.needsCutout ? posixCommand(cutoutArgs) : null,
      });
      continue;
    }

    // Execute real batch synthesis via --gen-image subprocess + optional --cutout --trim
    // A CLI-login fallback runs one headless agent turn per image, so allow it more time.
    const genTimeout = cliLoginReady.length ? Math.max(120000, grokCliTimeoutMs() + 30000) : 120000;
    const r = spawnSync(process.execPath, genArgs, { encoding: 'utf8', timeout: genTimeout });
    if (r.status === 0 && fs.existsSync(job.outPath)) {
      if (job.needsCutout && job.needsTrim) {
        await runCutoutPipeline(job.outPath, job.outPath, { mode: 'auto', tolerance: 34, feather: 2, trim: true });
      }
      generatedCount++;
      items.push({ ...job, status: 'generated', bytes: fs.statSync(job.outPath).size });
    } else {
      pendingCount++;
      items.push({ ...job, status: 'failed', error: redactSecrets((r.stderr || r.stdout || 'gen-image failed').trim()).slice(0, 240) });
    }
  }

  const manifest = {
    schemaVersion: 'gestalt-assets-manifest-v4.3',
    generatedAt: new Date().toISOString(),
    source: absIn,
    outDir: absOutDir,
    cwd,
    dryRun,
    providerPolicy: userImgCfg ? userImgCfg.mode : 'auto',
    readyApiProviders: readyProviders.filter((id) => id !== GROK_CLI_PROVIDER_ID),
    readyCliLoginProviders: cliLoginReady,
    summary: {
      total: items.length,
      cached: cachedCount,
      generated: generatedCount,
      pending: pendingCount,
      blocked: blockedCount,
      cutoutsPlanned: items.filter((i) => i.needsCutout).length,
    },
    items,
  };

  const manifestPath = path.join(absOutDir, 'assets-manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  console.log(`[GEN-ASSETS] ${items.length} asset(s) (cached=${cachedCount}, generated=${generatedCount}, pending=${pendingCount}, blocked=${blockedCount}, cutouts=${manifest.summary.cutoutsPlanned}) | providers=[${readyProviders.join(',') || (strictBlocked ? 'blocked-by-strict-policy' : 'none->use-tier1')}] -> ${manifestPath}`);
}

// ---------------------------------------------------------------------------
// 13. --studio: Zero-Dependency Local Interactive Gestalt Studio (Live Canvas + Style Mix/Fork)
// ---------------------------------------------------------------------------
function collectStudioEpochs(runDir) {
  const absRun = path.resolve(runDir);
  if (!fs.existsSync(absRun)) throw new Error(`Studio runDir not found: ${absRun}`);

  const discoverOne = (label, dirPath) => {
    const rendersDir = path.join(dirPath, 'renders');
    const variantsDir = path.join(dirPath, 'variants');
    const scorePath = path.join(dirPath, 'score.json');
    const domPath = path.join(dirPath, 'dom-audit.json');
    const reportPath = path.join(dirPath, 'eval', 'epoch-report.json');
    const creditWallPath = path.join(dirPath, 'eval', 'credit-wall.png');
    const squintPath = path.join(dirPath, 'squint.png');

    const score = fs.existsSync(scorePath) ? readJsonClean(scorePath) : null;
    const dom = fs.existsSync(domPath) ? readJsonClean(domPath) : null;
    const report = fs.existsSync(reportPath) ? readJsonClean(reportPath) : null;
    const domById = Object.fromEntries((dom?.items || []).map((x) => [x.id, x]));
    const scoreById = Object.fromEntries((score?.items || []).map((x) => [x.id, x]));
    const rankById = Object.fromEntries((report?.ranked || []).map((x) => [x.id, x]));

    const targets = fs.existsSync(variantsDir) ? prepareVariantTargets(variantsDir, []) : [];
    const targetById = Object.fromEntries(targets.map((t) => [t.id, t]));

    const ids = new Set([
      ...Object.keys(rankById),
      ...Object.keys(scoreById),
      ...Object.keys(domById),
      ...Object.keys(targetById),
    ]);
    if (fs.existsSync(rendersDir)) {
      for (const f of walkFiles(rendersDir, ['.png', '.jpg', '.jpeg', '.webp'])) {
        const rel = path.relative(rendersDir, f).replace(/\\/g, '/');
        if (rel.includes('/') || rel.startsWith('squint') || rel.startsWith('credit-wall')) continue;
        ids.add(path.basename(f, path.extname(f)));
      }
    }

    const items = [...ids].map((id) => {
      const rk = rankById[id] || null;
      const sc = scoreById[id] || null;
      const dm = domById[id] || null;
      const tg = targetById[id] || null;
      const desktopPng = fs.existsSync(path.join(rendersDir, `${id}.png`)) ? path.join(rendersDir, `${id}.png`) : null;
      const mobilePng = fs.existsSync(path.join(rendersDir, 'mobile', `${id}__mobile.png`)) ? path.join(rendersDir, 'mobile', `${id}__mobile.png`) : null;
      return {
        id,
        format: tg?.format || 'png',
        htmlPath: tg?.htmlPath || null,
        sourcePath: tg?.sourcePath || null,
        desktopPng,
        mobilePng,
        reward: rk?.reward ?? null,
        advantage: rk?.advantage ?? null,
        slop: rk?.slopReading ?? null,
        rubric: rk?.rubricScore ?? null,
        rPixel: rk?.rPixel ?? sc?.rPixel ?? null,
        rDomCraft: rk?.rDomCraft ?? dm?.rDomCraft ?? null,
        topology: rk?.detectedTopology ?? sc?.detectedTopology ?? dm?.detectedTopology ?? 'unknown',
        quadrant: rk?.quadrant ?? sc?.quadrant ?? 'unknown',
        organTokens: rk?.organTokens || [],
        positiveOrgans: (rk?.positiveOrgans || []).slice(0, 3),
        slopMasks: (rk?.slopMasks || []).slice(0, 3),
      };
    });

    items.sort((a, b) => (b.reward ?? b.rPixel ?? 0) - (a.reward ?? a.rPixel ?? 0));

    return {
      label,
      dirPath,
      variantsDir: fs.existsSync(variantsDir) ? variantsDir : null,
      rendersDir: fs.existsSync(rendersDir) ? rendersDir : null,
      meanReward: report?.meanReward ?? null,
      bestReward: report?.bestReward ?? null,
      bestId: report?.bestId ?? items[0]?.id ?? null,
      bestSlop: report?.bestSlopReading ?? null,
      tailEscape: report?.tailEscapeScore ?? score?.tailEscapeScore ?? null,
      topoDiv: score?.epochTopologyDiversity ?? dom?.epochTopologyDiversity ?? null,
      judgeMode: report?.judgeMode ?? 'deterministic',
      creditWallPng: fs.existsSync(creditWallPath) ? creditWallPath : null,
      squintPng: fs.existsSync(squintPath) ? squintPath : null,
      items,
    };
  };

  const epochDirs = fs
    .readdirSync(absRun, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^epoch-\d+$/i.test(d.name))
    .map((d) => d.name)
    .sort((a, b) => Number(a.replace(/\D+/g, '')) - Number(b.replace(/\D+/g, '')));

  if (epochDirs.length > 0) {
    return epochDirs.map((name) => discoverOne(name, path.join(absRun, name)));
  }
  return [discoverOne(path.basename(absRun), absRun)];
}

function buildStudioHtml(studioState, { liveMode = true } = {}) {
  const safeJson = JSON.stringify(studioState).replace(/</g, '\\u003c');
  const escHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>OpenGestalt Studio — ${escHtml(studioState.slug)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Space+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #0b0c0e;
      --surface: #121418;
      --card: #16181d;
      --border: rgba(255,255,255,0.09);
      --border-hi: rgba(255,255,255,0.22);
      --ink: #f1f3f5;
      --muted: #8b909a;
      --pos: #4ade80;
      --neg: #fb7185;
      --accent: #e5ff4d;
      --blue: #60a5fa;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      min-height: 100vh; background: var(--bg); color: var(--ink);
      font-family: 'Space Grotesk', sans-serif; -webkit-font-smoothing: antialiased;
    }
    .topbar {
      position: sticky; top: 0; z-index: 30;
      display: flex; align-items: center; justify-content: space-between; gap: 16px;
      padding: 14px 28px;
      background: rgba(11,12,14,0.92); backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--border);
    }
    .brand-group { display: flex; align-items: center; gap: 14px; }
    .logo {
      font-weight: 700; font-size: 14px; letter-spacing: -0.02em;
      display: flex; align-items: center; gap: 8px;
    }
    .logo-dot { width: 9px; height: 9px; border-radius: 50%; background: var(--accent); display: inline-block; }
    .slug {
      font-family: 'IBM Plex Mono', monospace; font-size: 11px; color: var(--muted);
      padding: 3px 8px; border-radius: 4px; border: 1px solid var(--border);
    }
    .pill-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .tab-btn {
      background: transparent; color: var(--muted); border: 1px solid var(--border);
      padding: 6px 12px; border-radius: 6px; cursor: pointer;
      font-family: 'IBM Plex Mono', monospace; font-size: 11px; letter-spacing: 0.04em;
    }
    .tab-btn.active { background: #22252d; color: var(--ink); border-color: var(--border-hi); }

    .kpi-strip {
      display: flex; align-items: center; justify-content: space-between; gap: 20px;
      padding: 12px 28px; border-bottom: 1px solid var(--border);
      background: #0e1013;
      font-family: 'IBM Plex Mono', monospace; font-size: 11px; color: var(--muted);
    }
    .kpis { display: flex; gap: 26px; flex-wrap: wrap; }
    .kpis strong { color: var(--ink); font-weight: 600; margin-left: 6px; }
    .kpis .hi { color: var(--pos); }

    .canvas {
      padding: 24px 28px 116px;
      max-width: 1680px; margin: 0 auto;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 22px;
    }
    @media (max-width: 980px) { .grid { grid-template-columns: 1fr; } }

    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      overflow: hidden;
      display: flex; flex-direction: column;
      transition: border-color 0.15s ease;
    }
    .card.is-winner { border-color: var(--pos); box-shadow: 0 0 0 1px rgba(74,222,128,0.25); }
    .card.is-pruned { opacity: 0.56; border-color: rgba(251,113,133,0.45); }

    .card-head {
      padding: 12px 16px;
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      border-bottom: 1px solid var(--border);
      background: #13151a;
    }
    .card-title { font-size: 14px; font-weight: 600; letter-spacing: -0.01em; display: flex; align-items: center; gap: 8px; }
    .topo-tag {
      font-family: 'IBM Plex Mono', monospace; font-size: 10px; color: var(--blue);
      background: rgba(96,165,250,0.1); border: 1px solid rgba(96,165,250,0.25);
      padding: 2px 7px; border-radius: 4px;
    }
    .metrics { display: flex; gap: 10px; font-family: 'IBM Plex Mono', monospace; font-size: 11px; }
    .m-r { color: var(--ink); font-weight: 600; }
    .m-pos { color: var(--pos); }
    .m-neg { color: var(--neg); }
    .m-dim { color: var(--muted); }

    .viewport {
      position: relative;
      width: 100%;
      aspect-ratio: 16 / 10;
      background: #090a0c;
      overflow: hidden;
      display: flex; align-items: center; justify-content: center;
    }
    .viewport img {
      width: 100%; height: 100%; object-fit: cover; object-position: top center; display: block;
    }
    .viewport.mobile-mode img {
      width: auto; height: 94%; border-radius: 18px; border: 2px solid #2b2f38;
      box-shadow: 0 20px 44px rgba(0,0,0,0.55);
    }
    .iframe-scaler {
      position: absolute; top: 0; left: 0;
      width: 1440px; height: 900px;
      transform-origin: top left;
      border: 0; background: #fff;
    }

    .card-foot {
      padding: 12px 16px;
      border-top: 1px solid var(--border);
      display: flex; flex-direction: column; gap: 10px;
    }
    .actions { display: flex; gap: 7px; flex-wrap: wrap; }
    .act-btn {
      background: #1d2027; color: #c7ccd6; border: 1px solid var(--border);
      padding: 5px 10px; border-radius: 6px; cursor: pointer;
      font-family: 'IBM Plex Mono', monospace; font-size: 11px;
    }
    .act-btn.on-win { background: rgba(74,222,128,0.16); color: var(--pos); border-color: rgba(74,222,128,0.45); }
    .act-btn.on-pal { background: rgba(229,255,77,0.16); color: var(--accent); border-color: rgba(229,255,77,0.45); }
    .act-btn.on-top { background: rgba(96,165,250,0.16); color: var(--blue); border-color: rgba(96,165,250,0.45); }
    .act-btn.on-pru { background: rgba(251,113,133,0.16); color: var(--neg); border-color: rgba(251,113,133,0.45); }
    .note-input {
      width: 100%; background: #0e1014; color: var(--ink);
      border: 1px solid var(--border); border-radius: 6px;
      padding: 7px 10px; font-family: 'IBM Plex Mono', monospace; font-size: 11px;
    }
    .note-input:focus { outline: none; border-color: var(--border-hi); }

    .single-sheet {
      background: var(--card); border: 1px solid var(--border); border-radius: 12px;
      padding: 18px; text-align: center;
    }
    .single-sheet img { max-width: 100%; border-radius: 8px; }

    /* Floating Style-Mix & Fork Dock */
    .dock {
      position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%); z-index: 40;
      width: min(1140px, calc(100vw - 32px));
      background: rgba(18,20,24,0.95); backdrop-filter: blur(14px);
      border: 1px solid var(--border-hi); border-radius: 12px;
      padding: 12px 16px;
      display: flex; align-items: center; justify-content: space-between; gap: 14px;
      box-shadow: 0 24px 60px rgba(0,0,0,0.65);
    }
    .dock-summary {
      display: flex; gap: 14px; align-items: center; flex-wrap: wrap;
      font-family: 'IBM Plex Mono', monospace; font-size: 11px; color: var(--muted);
    }
    .dock-pill { color: var(--ink); background: #20232b; padding: 4px 8px; border-radius: 5px; }
    .dock-input {
      flex: 1; min-width: 200px;
      background: #0d0f12; color: var(--ink); border: 1px solid var(--border);
      border-radius: 6px; padding: 8px 10px; font-family: 'Space Grotesk', sans-serif; font-size: 13px;
    }
    .save-btn {
      background: var(--accent); color: #0b0c0e; border: none;
      padding: 9px 16px; border-radius: 7px; font-weight: 700; cursor: pointer;
      font-family: 'IBM Plex Mono', monospace; font-size: 11px; letter-spacing: 0.04em;
      white-space: nowrap;
    }
    .status-toast { font-family: 'IBM Plex Mono', monospace; font-size: 11px; color: var(--pos); }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand-group">
      <div class="logo"><span class="logo-dot"></span> OPENGESTALT STUDIO</div>
      <span class="slug" id="slug-label"></span>
      <div class="pill-row" id="epoch-tabs"></div>
    </div>
    <div class="pill-row" id="mode-tabs">
      <button class="tab-btn active" data-mode="desktop">Desktop</button>
      <button class="tab-btn" data-mode="live">Live Interactive</button>
      <button class="tab-btn" data-mode="mobile">Mobile 390px</button>
      <button class="tab-btn" data-mode="compare">Compare Epochs</button>
      <button class="tab-btn" data-mode="squint">Squint</button>
      <button class="tab-btn" data-mode="credit">Credit Wall</button>
    </div>
  </header>

  <div class="kpi-strip">
    <div class="kpis" id="kpi-bar"></div>
    <div id="live-badge">${liveMode ? 'LIVE LOCAL SERVER · POST /api/feedback READY' : 'STANDALONE EXPORT · DOWNLOAD FEEDBACK JSON'}</div>
  </div>

  <main class="canvas" id="canvas"></main>

  <div class="dock">
    <div class="dock-summary" id="dock-summary"></div>
    <input class="dock-input" id="global-directive" placeholder="Next-epoch director fork note (e.g. 'Keep basalt interleave + darker moss scrim')..." />
    <span class="status-toast" id="save-toast"></span>
    <button class="tab-btn" id="copy-mix-btn">COPY MIX PROMPT</button>
    <button class="save-btn" id="save-btn">SAVE FORK / MIX JSON</button>
  </div>

  <script>
    const STATE = ${safeJson};
    const LIVE_MODE = ${liveMode ? 'true' : 'false'};
    let curEpochIdx = Math.max(0, STATE.epochs.length - 1);
    let curMode = 'desktop';
    const feedback = {
      schemaVersion: 'gestalt-studio-feedback-v4.3',
      slug: STATE.slug,
      winners: [],
      pruned: [],
      paletteDonor: null,
      topologyDonor: null,
      notesById: {},
      globalDirective: '',
    };

    document.getElementById('slug-label').textContent = STATE.slug;

    function toggleIn(arr, id) {
      const i = arr.indexOf(id);
      if (i >= 0) arr.splice(i, 1); else arr.push(id);
    }

    function renderTabs() {
      const et = document.getElementById('epoch-tabs');
      et.innerHTML = '';
      STATE.epochs.forEach((ep, idx) => {
        const b = document.createElement('button');
        b.className = 'tab-btn' + (idx === curEpochIdx ? ' active' : '');
        b.textContent = ep.label + (ep.meanReward != null ? ' (R ' + ep.meanReward + ')' : '');
        b.onclick = () => { curEpochIdx = idx; renderAll(); };
        et.appendChild(b);
      });
      document.querySelectorAll('#mode-tabs .tab-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.mode === curMode);
        b.onclick = () => { curMode = b.dataset.mode; renderAll(); };
      });
    }

    function renderKpis(ep) {
      const kb = document.getElementById('kpi-bar');
      const parts = [
        ['EPOCH', ep.label],
        ['VARIANTS', ep.items.length],
        ['MEAN R', ep.meanReward != null ? ep.meanReward : 'n/a'],
        ['BEST R', ep.bestReward != null ? ep.bestReward + ' (' + ep.bestId + ')' : 'n/a'],
        ['BEST SLOP', ep.bestSlop != null ? ep.bestSlop : 'n/a'],
        ['TAIL-ESCAPE', ep.tailEscape != null ? ep.tailEscape + '/100' : 'n/a'],
        ['TOPO DIV', ep.topoDiv != null ? Math.round(ep.topoDiv * 100) + '%' : 'n/a'],
      ];
      kb.innerHTML = parts.map(([k, v]) => '<span>' + k + '<strong>' + v + '</strong></span>').join('');
    }

    function renderDock() {
      const ds = document.getElementById('dock-summary');
      ds.innerHTML =
        '<span class="dock-pill">WIN: ' + (feedback.winners.join(', ') || 'none') + '</span>' +
        '<span class="dock-pill">PALETTE: ' + (feedback.paletteDonor || 'auto') + '</span>' +
        '<span class="dock-pill">TOPO: ' + (feedback.topologyDonor || 'auto') + '</span>' +
        '<span class="dock-pill">PRUNE: ' + (feedback.pruned.length) + '</span>';
    }

    function scaleIframes() {
      document.querySelectorAll('.viewport').forEach((vp) => {
        const fr = vp.querySelector('iframe.iframe-scaler');
        if (!fr) return;
        const sc = vp.clientWidth / 1440;
        fr.style.transform = 'scale(' + sc + ')';
      });
    }

    function renderCanvas(ep) {
      const root = document.getElementById('canvas');
      if (curMode === 'compare') {
        if (STATE.epochs.length < 2) {
          root.innerHTML = '<div class="single-sheet">Need at least 2 epochs to compare before vs after.</div>';
          return;
        }
        const epFirst = curEpochIdx > 0 ? STATE.epochs[curEpochIdx - 1] : STATE.epochs[0];
        const epLast = curEpochIdx > 0 ? ep : STATE.epochs[STATE.epochs.length - 1];
        const prevMap = Object.fromEntries(epFirst.items.map((x) => [x.id, x]));
        const wrap = document.createElement('div');
        wrap.style.cssText = 'display:flex;flex-direction:column;gap:20px;';
        epLast.items.forEach((it) => {
          const old = prevMap[it.id];
          const dR = old && old.reward != null && it.reward != null ? +(it.reward - old.reward).toFixed(1) : null;
          const dS = old && old.slop != null && it.slop != null ? +(it.slop - old.slop).toFixed(1) : null;
          const row = document.createElement('div');
          row.className = 'card';
          row.innerHTML =
            '<div class="card-head">' +
              '<div class="card-title">' + it.id + ' <span class="topo-tag">' + it.topology + '</span></div>' +
              '<div class="metrics">' +
                '<span class="' + (dR != null && dR >= 0 ? 'm-pos' : 'm-neg') + '">ΔR ' + (dR != null ? (dR >= 0 ? '+' : '') + dR : 'n/a') + '</span>' +
                '<span class="' + (dS != null && dS <= 0 ? 'm-pos' : 'm-neg') + '">ΔSlop ' + (dS != null ? (dS > 0 ? '+' : '') + dS : 'n/a') + '</span>' +
              '</div>' +
            '</div>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:12px;">' +
              '<div><div style="font-family:IBM Plex Mono;font-size:11px;color:#8b909a;margin-bottom:6px;">' + epFirst.label + ' · R ' + (old?.reward ?? '-') + ' · Slop ' + (old?.slop ?? '-') + '</div><div class="viewport">' + (old?.desktopUrl ? '<img src="' + old.desktopUrl + '" />' : '') + '</div></div>' +
              '<div><div style="font-family:IBM Plex Mono;font-size:11px;color:#4ade80;margin-bottom:6px;">' + epLast.label + ' · R ' + (it.reward ?? '-') + ' · Slop ' + (it.slop ?? '-') + '</div><div class="viewport">' + (it.desktopUrl ? '<img src="' + it.desktopUrl + '" />' : '') + '</div></div>' +
            '</div>';
          wrap.appendChild(row);
        });
        root.innerHTML = '';
        root.appendChild(wrap);
        return;
      }
      if (curMode === 'squint') {
        root.innerHTML = ep.squintUrl
          ? '<div class="single-sheet"><img src="' + ep.squintUrl + '" alt="Squint contact sheet" /></div>'
          : '<div class="single-sheet">No squint.png found for ' + ep.label + '</div>';
        return;
      }
      if (curMode === 'credit') {
        root.innerHTML = ep.creditWallUrl
          ? '<div class="single-sheet"><img src="' + ep.creditWallUrl + '" alt="Credit wall" /></div>'
          : '<div class="single-sheet">No credit-wall.png found for ' + ep.label + '</div>';
        return;
      }

      const grid = document.createElement('div');
      grid.className = 'grid';
      ep.items.forEach((it) => {
        const card = document.createElement('article');
        card.className = 'card'
          + (feedback.winners.includes(it.id) ? ' is-winner' : '')
          + (feedback.pruned.includes(it.id) ? ' is-pruned' : '');

        const advStr = it.advantage != null ? ((it.advantage >= 0 ? '+' : '') + it.advantage) : 'n/a';
        const advCls = it.advantage != null ? (it.advantage >= 0 ? 'm-pos' : 'm-neg') : 'm-dim';
        let mediaHtml = '';
        if (curMode === 'live' && it.liveUrl) {
          mediaHtml = '<iframe class="iframe-scaler" src="' + it.liveUrl + '" loading="lazy"></iframe>';
        } else if (curMode === 'mobile' && it.mobileUrl) {
          mediaHtml = '<img src="' + it.mobileUrl + '" alt="' + it.id + ' mobile" />';
        } else if (it.desktopUrl) {
          mediaHtml = '<img src="' + it.desktopUrl + '" alt="' + it.id + '" />';
        } else {
          mediaHtml = '<div style="color:#666;font-family:IBM Plex Mono;font-size:12px;">No render available</div>';
        }

        card.innerHTML =
          '<div class="card-head">' +
            '<div class="card-title">' + it.id + ' <span class="topo-tag">' + it.topology + '</span></div>' +
            '<div class="metrics">' +
              '<span class="m-r">R ' + (it.reward ?? it.rPixel ?? '-') + '</span>' +
              '<span class="' + advCls + '">A ' + advStr + '</span>' +
              '<span class="m-dim">Slop ' + (it.slop ?? '-') + '</span>' +
              '<span class="m-dim">DOM ' + (it.rDomCraft ?? '-') + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="viewport ' + (curMode === 'mobile' ? 'mobile-mode' : '') + '">' + mediaHtml + '</div>' +
          '<div class="card-foot">' +
            '<div class="actions">' +
              '<button class="act-btn ' + (feedback.winners.includes(it.id) ? 'on-win' : '') + '" data-act="win">★ Winner</button>' +
              '<button class="act-btn ' + (feedback.paletteDonor === it.id ? 'on-pal' : '') + '" data-act="pal">Palette Donor</button>' +
              '<button class="act-btn ' + (feedback.topologyDonor === it.id ? 'on-top' : '') + '" data-act="top">Topology Donor</button>' +
              '<button class="act-btn ' + (feedback.pruned.includes(it.id) ? 'on-pru' : '') + '" data-act="pru">✕ Prune</button>' +
            '</div>' +
            '<input class="note-input" placeholder="Pinpoint edit note for ' + it.id + '..." value="' + (feedback.notesById[it.id] || '').replace(/"/g, '&quot;') + '" />' +
          '</div>';

        card.querySelector('[data-act="win"]').onclick = () => { toggleIn(feedback.winners, it.id); renderAll(); };
        card.querySelector('[data-act="pal"]').onclick = () => { feedback.paletteDonor = feedback.paletteDonor === it.id ? null : it.id; renderAll(); };
        card.querySelector('[data-act="top"]').onclick = () => { feedback.topologyDonor = feedback.topologyDonor === it.id ? null : it.id; renderAll(); };
        card.querySelector('[data-act="pru"]').onclick = () => { toggleIn(feedback.pruned, it.id); renderAll(); };
        card.querySelector('.note-input').oninput = (e) => { feedback.notesById[it.id] = e.target.value; };
        grid.appendChild(card);
      });
      root.innerHTML = '';
      root.appendChild(grid);
      requestAnimationFrame(scaleIframes);
    }

    function renderAll() {
      const ep = STATE.epochs[curEpochIdx];
      renderTabs();
      renderKpis(ep);
      renderCanvas(ep);
      renderDock();
    }

    window.addEventListener('resize', scaleIframes);
    document.getElementById('global-directive').oninput = (e) => { feedback.globalDirective = e.target.value; };
    function buildMixPromptText() {
      const ep = STATE.epochs[curEpochIdx];
      const lines = ['[GESTALT STUDIO MIX DIRECTIVE · ' + STATE.slug + ' · ' + ep.label + ']'];
      if (feedback.winners.length) lines.push('Winners to retain: ' + feedback.winners.join(', '));
      if (feedback.paletteDonor) lines.push('Palette Donor: ' + feedback.paletteDonor);
      if (feedback.topologyDonor) lines.push('Topology Donor: ' + feedback.topologyDonor);
      if (feedback.pruned.length) lines.push('Pruned (avoid): ' + feedback.pruned.join(', '));
      if (feedback.globalDirective) lines.push('Directive: ' + feedback.globalDirective);
      const notes = Object.entries(feedback.notesById).filter(([,v]) => String(v||'').trim()).map(([k,v]) => k + ': ' + v);
      if (notes.length) lines.push('Notes: ' + notes.join(' | '));
      return lines.join('\n');
    }
    document.getElementById('copy-mix-btn').onclick = async () => {
      const txt = buildMixPromptText();
      try { await navigator.clipboard.writeText(txt); } catch {}
      document.getElementById('save-toast').textContent = 'COPIED MIX PROMPT';
    };
    document.getElementById('save-btn').onclick = async () => {
      const payload = { ...feedback, epoch: STATE.epochs[curEpochIdx].label, savedAt: new Date().toISOString() };
      const toast = document.getElementById('save-toast');
      if (LIVE_MODE) {
        try {
          const r = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
          const j = await r.json();
          toast.textContent = 'SAVED -> ' + (j.file || 'studio-feedback.json');
          return;
        } catch (err) {
          toast.textContent = 'ERR: ' + err.message;
        }
      }
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'studio-feedback.json';
      a.click();
      toast.textContent = 'DOWNLOADED studio-feedback.json';
    };

    renderAll();
  </script>
</body>
</html>`;
}

async function cmdStudio() {
  const runDirFlag = getFlag('--studio');
  const port = Number(getFlag('--port', '4173'));
  const exportOnly = argv.includes('--export-only');
  const outFlag = getFlag('--out', null);
  if (!runDirFlag || runDirFlag === 'true') {
    throw new Error('Usage: --studio <runDir> [--port 4173] [--out <studio.html>] [--export-only]');
  }

  const absRun = path.resolve(runDirFlag);
  const rawEpochs = collectStudioEpochs(absRun);
  const slug = path.basename(absRun);

  if (exportOnly) {
    const outPath = path.resolve(outFlag || path.join(absRun, 'studio.html'));
    const outDir = path.dirname(outPath);
    const rel = (p) => (p ? path.relative(outDir, p).replace(/\\/g, '/') : null);
    const state = {
      slug,
      epochs: rawEpochs.map((ep) => ({
        ...ep,
        creditWallUrl: rel(ep.creditWallPng),
        squintUrl: rel(ep.squintPng),
        items: ep.items.map((it) => ({
          ...it,
          desktopUrl: rel(it.desktopPng),
          mobileUrl: rel(it.mobilePng),
          liveUrl: rel(it.htmlPath),
        })),
      })),
    };
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(outPath, buildStudioHtml(state, { liveMode: false }), 'utf8');
    console.log(`[STUDIO EXPORT] ${rawEpochs.length} epoch(s), ${rawEpochs.reduce((s, e) => s + e.items.length, 0)} variant(s) -> ${outPath}`);
    return;
  }

  // Live local zero-dependency Studio server
  const epochMap = Object.fromEntries(rawEpochs.map((ep) => [ep.label, ep]));
  const state = {
    slug,
    epochs: rawEpochs.map((ep) => ({
      label: ep.label,
      meanReward: ep.meanReward,
      bestReward: ep.bestReward,
      bestId: ep.bestId,
      bestSlop: ep.bestSlop,
      tailEscape: ep.tailEscape,
      topoDiv: ep.topoDiv,
      judgeMode: ep.judgeMode,
      creditWallUrl: ep.creditWallPng ? `/epoch/${encodeURIComponent(ep.label)}/file/eval/credit-wall.png` : null,
      squintUrl: ep.squintPng ? `/epoch/${encodeURIComponent(ep.label)}/file/squint.png` : null,
      items: ep.items.map((it) => ({
        id: it.id,
        format: it.format,
        reward: it.reward,
        advantage: it.advantage,
        slop: it.slop,
        rubric: it.rubric,
        rPixel: it.rPixel,
        rDomCraft: it.rDomCraft,
        topology: it.topology,
        quadrant: it.quadrant,
        desktopUrl: it.desktopPng ? `/epoch/${encodeURIComponent(ep.label)}/file/renders/${encodeURIComponent(path.basename(it.desktopPng))}` : null,
        mobileUrl: it.mobilePng ? `/epoch/${encodeURIComponent(ep.label)}/file/renders/mobile/${encodeURIComponent(path.basename(it.mobilePng))}` : null,
        liveUrl: it.htmlPath && ep.variantsDir ? `/epoch/${encodeURIComponent(ep.label)}/live/${path.relative(ep.variantsDir, it.htmlPath).replace(/\\/g, '/')}` : null,
      })),
    })),
  };

  const studioHtml = buildStudioHtml(state, { liveMode: true });
  const feedbackPath = path.join(absRun, 'studio-feedback.json');

  const server = http.createServer((req, res) => {
    const reqUrl = (req.url || '/').split('?')[0];
    if (req.method === 'GET' && (reqUrl === '/' || reqUrl === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(studioHtml);
      return;
    }
    if (req.method === 'GET' && reqUrl === '/api/state') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(state, null, 2));
      return;
    }
    if (req.method === 'POST' && reqUrl === '/api/feedback') {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        try {
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          fs.writeFileSync(feedbackPath, JSON.stringify(body, null, 2), 'utf8');
          console.log(`[STUDIO FEEDBACK] Saved -> ${feedbackPath}`);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, file: feedbackPath }));
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
      return;
    }
    const m = /^\/epoch\/([^/]+)\/(file|live)\/(.+)$/.exec(reqUrl);
    if (req.method === 'GET' && m) {
      const ep = epochMap[decodeURIComponent(m[1])];
      if (!ep) { res.writeHead(404); res.end('Epoch not found'); return; }
      const baseRoot = m[2] === 'live' ? (ep.variantsDir || ep.dirPath) : ep.dirPath;
      const safeRel = decodeURIComponent(m[3]).replace(/^\/+/, '');
      const fullPath = path.resolve(baseRoot, safeRel);
      if (!fullPath.startsWith(path.resolve(baseRoot)) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
        res.writeHead(404); res.end('Not found'); return;
      }
      const ext = path.extname(fullPath).toLowerCase();
      const mime = ext === '.html' ? 'text/html; charset=utf-8'
        : ext === '.png' ? 'image/png'
        : ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg'
        : ext === '.webp' ? 'image/webp'
        : ext === '.svg' ? 'image/svg+xml'
        : ext === '.css' ? 'text/css'
        : ext === '.js' ? 'application/javascript'
        : 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': mime });
      fs.createReadStream(fullPath).pipe(res);
      return;
    }
    res.writeHead(404); res.end('Not found');
  });

  await new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      console.log(`[GESTALT STUDIO] Live at http://127.0.0.1:${addr.port} | run=${slug} | epochs=${rawEpochs.length} | feedback=${feedbackPath}`);
      resolve();
    });
  });
}

// ---------------------------------------------------------------------------
// 13. --install-skills: Cross-Harness Skill Symlink & Global Anchor Bootstrap
// ---------------------------------------------------------------------------
function copyDirSafeSync(src, dst) {
  const st = fs.lstatSync(src);
  if (st.isSymbolicLink()) {
    fs.symlinkSync(fs.readlinkSync(src), dst);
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

function safeRealpath(p) {
  try { return fs.realpathSync(p); } catch { return path.resolve(p); }
}

function sameFileIdentity(statA, statB) {
  return Boolean(statA && statB && statA.dev === statB.dev && statA.ino === statB.ino && statA.ino !== 0);
}

function installPathFlag(name) {
  const value = getFlag(name);
  if (value === null && !argv.includes(name)) return null;
  if (!value?.trim() || value.startsWith('--')) throw new Error(`Missing path for ${name}`);
  return value;
}

function canonicalTarget(target) {
  try { return fs.realpathSync(target); } catch (err) {
    if (err.code !== 'ENOENT' || fs.lstatSync(target, { throwIfNoEntry: false })) throw err;
    return path.join(canonicalTarget(path.dirname(target)), path.basename(target));
  }
}

function finishInstallTransaction(dir) {
  // Backups exist only after staging succeeded. A missing destination means the swap was interrupted.
  const backups = path.join(dir, 'backups');
  const backupStat = fs.lstatSync(backups, { throwIfNoEntry: false });
  if (backupStat) {
    if (!backupStat.isDirectory()) throw new Error(`Invalid installer backup directory: ${backups}`);
    for (const name of fs.readdirSync(backups)) {
      if (!name.startsWith('gestalt-')) throw new Error(`Unexpected entry in ${backups}`);
      const dst = path.join(path.dirname(dir), name);
      if (!fs.lstatSync(dst, { throwIfNoEntry: false })) fs.renameSync(path.join(backups, name), dst);
    }
  }
  fs.rmSync(dir, { recursive: true, force: true });
}

function beginInstallTransaction(target) {
  fs.mkdirSync(target, { recursive: true });
  const dir = fs.mkdtempSync(path.join(target, `.gestalt-install-${process.pid}-`));
  try {
    const abandoned = [];
    for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
      const match = /^\.gestalt-install-(\d+)-[A-Za-z0-9]{6}$/.exec(entry.name);
      if (!entry.isDirectory() || !match || entry.name === path.basename(dir)) continue;
      try { process.kill(Number(match[1]), 0); } catch (err) {
        if (err.code !== 'ESRCH') throw err;
        abandoned.push(path.join(target, entry.name));
        continue;
      }
      throw new Error(`Another installer is using ${target}. Retry when it finishes.`);
    }
    for (const old of abandoned) {
      const marker = path.join(old, 'transaction-v1');
      if (fs.lstatSync(marker, { throwIfNoEntry: false })?.isFile() &&
          fs.readFileSync(marker, 'utf8') === 'OpenGestalt installer') finishInstallTransaction(old);
    }
    fs.writeFileSync(path.join(dir, 'transaction-v1'), 'OpenGestalt installer');
    fs.mkdirSync(path.join(dir, 'backups'));
    return dir;
  } catch (err) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw err;
  }
}

function cmdInstallSkills() {
  const dryRun = argv.includes('--dry-run');
  const useCopy = argv.includes('--copy');
  const forceReplace = argv.includes('--force');
  const anchorsSrcFlag = installPathFlag('--anchors-dir');
  const targetsFlag = installPathFlag('--targets');
  const sourceFlag = installPathFlag('--source');

  const scriptDir = path.resolve(import.meta.dirname);
  const rawSkillsRoot = sourceFlag
    ? path.resolve(sourceFlag)
    : path.resolve(scriptDir, '..', '..');
  if (!fs.existsSync(rawSkillsRoot)) {
    throw new Error(`Skills source root not found: ${rawSkillsRoot}`);
  }
  const skillsRoot = safeRealpath(rawSkillsRoot);

  // Follow symlinks when enumerating sibling gestalt-* skills (supports mixed copy+symlink checkouts)
  const skillEntries = [];
  for (const name of fs.readdirSync(skillsRoot).sort()) {
    if (!name.startsWith('gestalt-')) continue;
    const full = path.join(skillsRoot, name);
    let st = null;
    try { st = fs.statSync(full); } catch { continue; }
    if (!st.isDirectory()) continue;
    if (!fs.existsSync(path.join(full, 'SKILL.md'))) continue;
    const realSrc = safeRealpath(full);
    skillEntries.push({ name, src: realSrc, stat: fs.statSync(realSrc) });
  }
  if (!skillEntries.length) {
    throw new Error(`No gestalt-* skill directories found under ${skillsRoot}`);
  }
  const expectedCore = ['gestalt-init', 'gestalt-rollout', 'gestalt-reward', 'gestalt-update', 'gestalt-send'];
  const foundNames = new Set(skillEntries.map((s) => s.name));
  const missingCore = expectedCore.filter((k) => !foundNames.has(k));

  const homes = getCandidateHomes();
  const primaryHome = homes.length ? homes[homes.length - 1] : null;
  const targetDirs = new Set();

  if (targetsFlag) {
    for (const target of targetsFlag.split(',')) {
      if (!target.trim()) throw new Error('Empty path in --targets');
      targetDirs.add(path.resolve(target.trim()));
    }
  } else {
    if (!homes.length) {
      throw new Error('Could not resolve user home directory; pass explicit --targets <dir1,dir2>');
    }
    for (const h of homes) {
      targetDirs.add(path.join(h, '.agents', 'skills'));
      try {
        for (const ent of fs.readdirSync(h, { withFileTypes: true })) {
          const full = path.join(h, ent.name);
          let isDir = ent.isDirectory();
          if (!isDir && ent.isSymbolicLink()) {
            try { isDir = fs.statSync(full).isDirectory(); } catch {}
          }
          if (!isDir) continue;
          if (/^\.(?:claude|codex)(?:_[A-Za-z0-9-]+)?$/.test(ent.name) || ent.name === '.gemini') {
            targetDirs.add(path.join(full, 'skills'));
          }
        }
      } catch {}
    }
  }

  const canonicalDirs = [...new Set([...targetDirs].map(canonicalTarget))].sort();
  for (const target of canonicalDirs) {
    for (const { src } of skillEntries) {
      if (target === src || target.startsWith(src + path.sep)) throw new Error('Install target is inside a source skill');
    }
  }

  function planTarget(tDir) {
    const ops = [];
    for (const sk of skillEntries) {
      const dst = path.join(tDir, sk.name);

      // Canonical self-check (catches symlinked alias of skillsRoot too)
      if (tDir === skillsRoot || dst === sk.src) {
        ops.push({ skill: sk.name, src: sk.src, dst, action: 'skip-self' });
        continue;
      }

      const existingLstat = fs.lstatSync(dst, { throwIfNoEntry: false });
      if (existingLstat) {
        let existingReal = null;
        let existingStat = null;
        try { existingReal = fs.realpathSync(dst); existingStat = fs.statSync(dst); } catch {}

        if (existingLstat.isSymbolicLink()) {
          if (!useCopy && existingReal === sk.src) {
            ops.push({ skill: sk.name, src: sk.src, dst, action: 'up-to-date' });
            continue;
          }
          ops.push({
            skill: sk.name,
            src: sk.src,
            dst,
            replaceSymlink: true,
            action: useCopy ? 'replace-symlink-with-copy' : 'replace-symlink',
          });
          continue;
        }

        // Real path (non-symlink) exists at dst: check filesystem identity to protect source checkout
        if (existingReal === sk.src || sameFileIdentity(existingStat, sk.stat)) {
          ops.push({ skill: sk.name, src: sk.src, dst, action: 'skip-self' });
          continue;
        }
        if (skillEntries.some(({ src }) => src === dst || src.startsWith(dst + path.sep))) {
          ops.push({ skill: sk.name, action: 'skip-self' });
          continue;
        }
        if (!forceReplace) {
          ops.push({
            skill: sk.name,
            src: sk.src,
            dst,
            action: 'skip-existing-dir',
            warning: 'Existing real path preserved (pass --force to replace)',
          });
          continue;
        }
        ops.push({
          skill: sk.name,
          src: sk.src,
          dst,
          replaceReal: true,
          action: useCopy ? 'replace-dir-with-copy' : 'replace-dir-with-symlink',
        });
        continue;
      }

      ops.push({
        skill: sk.name,
        src: sk.src,
        dst,
        action: useCopy ? 'copied' : 'symlinked',
      });
    }
    return ops;
  }

  const installed = [];
  for (const target of canonicalDirs) {
    const transaction = dryRun ? null : beginInstallTransaction(target);
    try {
      const ops = planTarget(target);
      for (const op of ops) {
        if (dryRun || op.action.startsWith('skip-') || op.action === 'up-to-date') continue;
        const stage = path.join(transaction, 'stage');
        if (useCopy) copyDirSafeSync(op.src, stage);
        else fs.symlinkSync(op.src, stage, 'dir');
        if (op.replaceReal || (op.replaceSymlink && useCopy)) {
          fs.renameSync(op.dst, path.join(transaction, 'backups', op.skill));
        }
        fs.renameSync(stage, op.dst);
      }
      installed.push({ targetDir: target, ops: ops.map(({ skill, action, warning }) =>
        ({ skill, action, ...(warning ? { warning } : {}) })) });
    } finally {
      if (transaction) finishInstallTransaction(transaction);
    }
  }

  let anchorSync = null;
  if (anchorsSrcFlag) {
    if (!primaryHome) {
      throw new Error('Could not resolve user home directory for ~/.config/gestalt/anchors');
    }
    const srcDir = safeRealpath(path.resolve(anchorsSrcFlag));
    if (!fs.existsSync(srcDir)) throw new Error(`Anchors source directory not found: ${srcDir}`);
    const dstDir = path.join(primaryHome, '.config', 'gestalt', 'anchors');
    const imgs = walkFiles(srcDir, ['.png', '.jpg', '.jpeg', '.webp']).sort();

    // Detect basename collisions across subdirectories before writing any file
    const baseCounts = new Map();
    for (const f of imgs) {
      const k = path.basename(f).toLowerCase();
      baseCounts.set(k, (baseCounts.get(k) || 0) + 1);
    }
    const plannedAnchors = [];
    const seenDest = new Set();
    for (const f of imgs) {
      const base = path.basename(f);
      let destName = baseCounts.get(base.toLowerCase()) > 1
        ? path.relative(srcDir, f).replace(/[\\/]+/g, '__')
        : base;
      if (destName.includes('..') || path.isAbsolute(destName)) {
        throw new Error(`Unsafe anchor filename derived from ${f}`);
      }
      if (seenDest.has(destName.toLowerCase())) {
        throw new Error(`Anchor destination filename collision for "${destName}" in ${srcDir}`);
      }
      seenDest.add(destName.toLowerCase());
      const src = fs.realpathSync(f);
      const relative = path.relative(srcDir, src);
      if (relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative) || !fs.statSync(src).isFile()) {
        throw new Error(`Anchor source is not a file inside --anchors-dir: ${f}`);
      }
      plannedAnchors.push({ src, destName });
    }

    if (!dryRun) fs.mkdirSync(dstDir, { recursive: true });
    const canonicalDstDir = fs.existsSync(dstDir) ? safeRealpath(dstDir) : path.resolve(dstDir);
    let copied = 0;
    const skippedSymlinks = [];
    for (const a of plannedAnchors) {
      const out = path.join(canonicalDstDir, a.destName);
      if (path.dirname(out) !== canonicalDstDir) {
        throw new Error(`Anchor destination escaped target directory: ${out}`);
      }
      let outLstat = null;
      try { outLstat = fs.lstatSync(out); } catch {}
      if (outLstat && outLstat.isSymbolicLink()) {
        skippedSymlinks.push(a.destName);
        continue;
      }
      if (a.src !== out) {
        if (!dryRun) fs.copyFileSync(a.src, out);
        copied++;
      }
    }
    anchorSync = {
      sourceDir: srcDir,
      targetDir: canonicalDstDir,
      count: copied,
      ...(skippedSymlinks.length ? { skippedSymlinks } : {}),
    };
  }

  console.log(
    JSON.stringify(
      {
        schemaVersion: 'gestalt-install-skills-v1',
        dryRun,
        mode: useCopy ? 'copy' : 'symlink',
        force: forceReplace,
        skillsRoot,
        skills: skillEntries.map((s) => s.name),
        ...(missingCore.length ? { warning: `Missing expected core skills: ${missingCore.join(', ')}` } : {}),
        targetsCount: installed.length,
        targets: installed,
        anchorSync,
      },
      null,
      2
    )
  );
}

// ---------------------------------------------------------------------------
// 13. --checkpoint: Inline Human Branching Sheet + T3 ask_question Payload
// ---------------------------------------------------------------------------
function checkpointRenders(rendersDir, manifest = readRenderManifest(rendersDir)) {
  const renders = new Map();
  for (const file of listRenderCandidates(rendersDir, manifest)) {
    const id = path.parse(file).name;
    if (manifest || !/^checkpoint/i.test(id)) renders.set(id, file);
  }
  return renders;
}

async function cmdCheckpoint() {
  const epochDir = path.resolve(getFlag('--checkpoint'));
  const outDir = path.resolve(getFlag('--out', path.join(epochDir, 'checkpoint')));
  const runDir = getFlag('--run', null) ? path.resolve(getFlag('--run')) : path.dirname(epochDir);
  const cliProfile = getFlag('--profile', null);

  const cfgPath = path.join(runDir, 'rl-config.json');
  const scopeCfg = fs.existsSync(cfgPath) ? readJsonClean(cfgPath) : null;
  const scorePath = path.join(epochDir, 'score.json');
  const domPath = path.join(epochDir, 'dom-audit.json');
  const evalReportPath = fs.existsSync(path.join(epochDir, 'eval', 'epoch-report.json'))
    ? path.join(epochDir, 'eval', 'epoch-report.json')
    : path.join(epochDir, 'epoch-report.json');
  const scoreData = fs.existsSync(scorePath) ? readJsonClean(scorePath) : null;
  const domData = fs.existsSync(domPath) ? readJsonClean(domPath) : null;
  const evalReport = fs.existsSync(evalReportPath) ? readJsonClean(evalReportPath) : null;
  const rendersDir = path.join(epochDir, 'renders');
  if (!fs.existsSync(rendersDir)) throw new Error(`Renders directory not found: ${rendersDir}`);

  const evalProfile = resolveEvalProfile(scopeCfg, cliProfile || evalReport?.evalProfile || scoreData?.evalProfile || null);
  const domById = domData ? Object.fromEntries((domData.items || []).map((x) => [x.id, x])) : {};
  const scoreById = scoreData ? Object.fromEntries((scoreData.items || []).map((x) => [x.id, x])) : {};

  const manifest = readRenderManifest(rendersDir);
  const renders = checkpointRenders(rendersDir, manifest);
  const mobileFiles = new Map((manifest || []).filter((item) => item.mobilePngPath)
    .map((item) => [path.win32.parse(item.pngPath).name, path.win32.basename(item.mobilePngPath)]));
  const ranked = evalReport?.ranked?.length ? evalReport.ranked : [...(scoreData?.items || [])]
    .sort((a, b) => (b.rCraftComposite ?? b.rPixel ?? 0) - (a.rCraftComposite ?? a.rPixel ?? 0));
  const orderedIds = [...new Set([...ranked.map((row) => row.id), ...renders.keys()])].filter((id) => renders.has(id));
  if (!orderedIds.length) throw new Error(`No rendered candidates found in ${rendersDir}`);

  const evalById = evalReport ? Object.fromEntries((evalReport.ranked || []).map((x) => [x.id, x])) : {};
  const approachById = {};
  const specReportPath = path.join(epochDir, 'spec-report.json');
  if (fs.existsSync(specReportPath)) {
    try {
      const sr = readJsonClean(specReportPath);
      for (const r of sr.results || []) {
        if (r?.id && r.approach) {
          approachById[r.id] = {
            id: r.approach,
            label: r.approachLabel || r.approach,
            method: r.approachMethod || null,
            hypothesis: r.approachHypothesis || null,
            tradeoff: r.approachTradeoff || null,
          };
        }
      }
    } catch {}
  }
  const specsDir = path.join(epochDir, 'specs');
  if (fs.existsSync(specsDir)) {
    for (const sf of walkFiles(specsDir, ['.json'])) {
      try {
        const sp = readJsonClean(sf);
        const info = parseSpecApproach(sp);
        const sid = sp.id || path.basename(sf, '.json');
        if (info && !approachById[sid]) approachById[sid] = info;
      } catch {}
    }
  }
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const candidates = [];
  const fileMap = {};

  for (let i = 0; i < orderedIds.length; i++) {
    const id = orderedIds[i];
    const letter = letters[i] || `C${i + 1}`;
    const sc = scoreById[id] || {};
    const ev = evalById[id] || {};
    const dm = domById[id] || {};
    const app = approachById[id] || null;
    const candidatePath = renders.get(id);
    const mobileNames = manifest ? [mobileFiles.get(id)] : [`${id}__mobile.png`, `${id}.png`];
    const mobileCandidate = mobileNames.filter(Boolean).map((name) => path.join(rendersDir, 'mobile', name))
      .find((file) => fs.existsSync(file));
    const route = `/cand/${candidates.length}${path.extname(candidatePath)}`;
    fileMap[route] = candidatePath;
    candidates.push({
      letter,
      id,
      route,
      renderPath: path.resolve(candidatePath),
      mobileRenderPath: mobileCandidate || null,
      topology: ev.detectedTopology || sc.detectedTopology || dm.detectedTopology || 'auto',
      ...(app ? {
        approach: app.id,
        approachLabel: app.label,
        ...(app.method ? { approachMethod: app.method } : {}),
        ...(app.hypothesis ? { approachHypothesis: app.hypothesis } : {}),
        ...(app.tradeoff ? { approachTradeoff: app.tradeoff } : {}),
      } : {}),
      quadrant: ev.quadrant || sc.quadrant || 'unknown',
      rPixel: ev.rPixel ?? sc.rPixel ?? null,
      rDomCraft: ev.rDomCraft ?? sc.rDomCraft ?? dm.rDomCraft ?? null,
      rCraftComposite: ev.rCraftComposite ?? sc.rCraftComposite ?? null,
      reward: ev.reward ?? null,
      slopReading: ev.slopReading ?? null,
      tasteAffinity: ev.tasteAffinity ?? sc.tasteAffinity ?? 0,
      domFloorPass: ev.domFloorPass ?? sc.domFloorPass ?? dm.domFloorPass ?? true,
    });
  }
  if (!candidates.length) throw new Error(`Could not resolve render PNGs for candidates in ${rendersDir}`);

  const browser = findBrowser();
  fs.mkdirSync(outDir, { recursive: true });
  const sheetPath = path.join(outDir, 'checkpoint-sheet.png');
  const cols = candidates.length <= 2 ? candidates.length : 2;
  const rows = Math.ceil(candidates.length / cols);
  const tileW = 680;
  const tileImgH = 425;
  const tileHeadH = 54;
  const pad = 24;
  const headerH = 74;
  const canvasW = pad * (cols + 1) + cols * tileW;
  const canvasH = headerH + pad * (rows + 1) + rows * (tileImgH + tileHeadH);

  const epochMatch = path.basename(epochDir).match(/epoch-(\d+)/i);
  const epochNum = epochMatch ? Number(epochMatch[1]) : 0;

  const workerHtml = `<!doctype html><html><body style="margin:0"><script>
    const CANDS = ${JSON.stringify(candidates)};
    const CFG = ${JSON.stringify({ cols, rows, tileW, tileImgH, tileHeadH, pad, headerH, canvasW, canvasH, evalProfile, epochNum })};
    function load(src){return new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('load '+src));i.src=src;});}
    (async()=>{
      try{
        const c=document.createElement('canvas'); c.width=CFG.canvasW; c.height=CFG.canvasH;
        const ctx=c.getContext('2d');
        ctx.fillStyle='#0d0f14'; ctx.fillRect(0,0,c.width,c.height);
        ctx.fillStyle='#f4f4f5'; ctx.font='700 22px system-ui,sans-serif';
        ctx.fillText('GESTALT HUMAN CHECKPOINT · EPOCH '+CFG.epochNum+' · PROFILE: '+CFG.evalProfile.toUpperCase(), CFG.pad, 36);
        ctx.fillStyle='#9ca3af'; ctx.font='500 13px ui-monospace,monospace';
        ctx.fillText('Pick a direction (A/B/C/D), mix palette + layout, or reject all to re-diverge — your choice trains ~/.config/gestalt/taste-profile.json', CFG.pad, 58);

        for(let i=0;i<CANDS.length;i++){
          const it=CANDS[i];
          const col=i%CFG.cols, row=Math.floor(i/CFG.cols);
          const x=CFG.pad+col*(CFG.tileW+CFG.pad);
          const y=CFG.headerH+CFG.pad+row*(CFG.tileImgH+CFG.tileHeadH+CFG.pad);
          ctx.fillStyle='#161922'; ctx.fillRect(x,y,CFG.tileW,CFG.tileImgH+CFG.tileHeadH);
          ctx.strokeStyle='#2b3040'; ctx.lineWidth=1.5; ctx.strokeRect(x,y,CFG.tileW,CFG.tileImgH+CFG.tileHeadH);
          // Badge
          ctx.fillStyle='#10b981'; ctx.fillRect(x+12,y+12,30,30);
          ctx.fillStyle='#06130e'; ctx.font='800 18px ui-monospace,monospace';
          ctx.fillText(it.letter, x+21, y+33);
          ctx.fillStyle='#f4f4f5'; ctx.font='700 15px system-ui,sans-serif';
          ctx.fillText(it.id, x+52, y+27);
          const metaParts=[];
          if(it.approach) metaParts.push('approach:'+it.approach);
          metaParts.push(it.topology, it.quadrant);
          if(it.rDomCraft!==null) metaParts.push('DOM='+it.rDomCraft);
          if(it.rPixel!==null) metaParts.push('PX='+it.rPixel);
          if(it.reward!==null) metaParts.push('R='+it.reward);
          if(it.tasteAffinity) metaParts.push('Taste='+(it.tasteAffinity>0?'+':'')+it.tasteAffinity);
          ctx.fillStyle='#9ca3af'; ctx.font='500 11.5px ui-monospace,monospace';
          ctx.fillText(metaParts.join(' · '), x+52, y+45);

          const im=await load(it.route);
          const boxX=x+8, boxY=y+CFG.tileHeadH, boxW=CFG.tileW-16, boxH=CFG.tileImgH-8;
          ctx.fillStyle='#090b0f'; ctx.fillRect(boxX,boxY,boxW,boxH);
          const scale=Math.min(boxW/im.naturalWidth, boxH/im.naturalHeight);
          const dw=Math.round(im.naturalWidth*scale), dh=Math.round(im.naturalHeight*scale);
          const dx=boxX+Math.round((boxW-dw)/2), dy=boxY+Math.round((boxH-dh)/2);
          ctx.drawImage(im, dx, dy, dw, dh);
        }
        await fetch('/done',{method:'POST',body:JSON.stringify({dataUrl:c.toDataURL('image/png')})});
      }catch(e){await fetch('/fail',{method:'POST',body:String(e&&e.stack||e)});}
    })();
  </script></body></html>`;

  const res = await runChromeCanvasJob(browser, workerHtml, fileMap, 60000);
  fs.writeFileSync(sheetPath, Buffer.from(res.dataUrl.replace(/^data:image\/\w+;base64,/, ''), 'base64'));

  const distinctApproaches = [...new Set(candidates.map((c) => c.approach).filter(Boolean))];
  const hasMultiApproach = distinctApproaches.length >= 2;
  const options = candidates.map((c, idx) => {
    const scoreTag = c.reward !== null ? `R=${c.reward}` : `Craft=${c.rCraftComposite ?? c.rPixel ?? '-'}`;
    const prefix = idx === 0 ? '(Recommended) ' : '';
    const appTag = c.approach ? `[${c.approach}] ` : '';
    return `${prefix}[${c.letter}] ${c.id} — ${appTag}${c.topology} · ${c.quadrant} (${scoreTag}, DOM=${c.rDomCraft ?? '-'})`;
  });
  if (hasMultiApproach) {
    options.push('Hybridize approaches across candidates (combine strengths from two methods in Other)');
  }
  options.push('Mix elements across candidates (specify palette/layout in Other)');
  options.push('Reject all & re-diverge in a new direction');

  const inlineLines = [
    `![Epoch ${epochNum} Checkpoint Sheet](${sheetPath})`,
    ...candidates.map((c) => {
      const appStr = c.approach ? `approach=\`${c.approach}\`${c.approachTradeoff ? ` (${c.approachTradeoff})` : ''} · ` : '';
      return `- **[${c.letter}] \`${c.id}\`** (${appStr}\`${c.topology}\` · \`${c.quadrant}\` · DOM=${c.rDomCraft ?? '-'} · PX=${c.rPixel ?? '-'})\n  ![${c.letter}: ${c.id}](${c.renderPath})`;
    }),
  ];

  const payload = {
    schemaVersion: 'gestalt-checkpoint-v1',
    createdAt: new Date().toISOString(),
    epoch: epochNum,
    evalProfile,
    runDir,
    checkpointSheet: sheetPath,
    ...(distinctApproaches.length ? { approachesCovered: distinctApproaches } : {}),
    candidates: candidates.map(({ route, ...rest }) => rest),
    inlineMarkdown: inlineLines.join('\n'),
    askQuestionPayload: {
      question: hasMultiApproach
        ? `Epoch ${epochNum} 시안(접근법 ${distinctApproaches.length}종) 중 어떤 접근법·방향으로 분기할까요? (profile: ${evalProfile})`
        : `Epoch ${epochNum} 시안 중 어떤 방향으로 분기(또는 진행)할까요? (profile: ${evalProfile})`,
      is_multi_select: false,
      options,
    },
    recordChoiceTemplate: `node skills/gestalt-send/scripts/gestalt-rl.mjs --record-choice --checkpoint-file "${path.join(outDir, 'checkpoint.json')}" --run "${runDir}" --epoch ${epochNum} --profile ${evalProfile} --pick <id> --reject <other_ids>${hasMultiApproach ? ' [--pick-approach <a1> --reject-approach <a2> --hybrid-approach <a1,a2>]' : ''} --tags-like <trait1,trait2> --tags-dislike <trait3>`,
  };

  const jsonPath = path.join(outDir, 'checkpoint.json');
  fs.writeFileSync(jsonPath, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`[CHECKPOINT] Epoch ${epochNum} (${evalProfile}) · ${candidates.length} candidate(s) -> ${sheetPath} | ${jsonPath}`);
}

// ---------------------------------------------------------------------------
// 14. --record-choice: Persist Human Branch Decision -> studio-feedback.json
//                      + Incrementally Evolve ~/.config/gestalt/taste-profile.json
// ---------------------------------------------------------------------------
// Each writer owns a uniquely named claim. A crashed writer's claim can be
// removed by name without ever unlinking a newer writer's lock.
async function withChoiceLock(file, action) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const prefix = '.' + path.basename(file) + '.choice-lock-';
  const deadline = Date.now() + 10000;
  for (;;) {
    const claim = fs.mkdtempSync(path.join(dir, prefix + process.pid + '-'));
    try {
      let busy = false;
      for (const name of fs.readdirSync(dir)) {
        if (!name.startsWith(prefix) || name === path.basename(claim)) continue;
        const match = /^(\d+)-[a-zA-Z0-9]{6}$/.exec(name.slice(prefix.length));
        if (!match) continue;
        try { process.kill(Number(match[1]), 0); } catch (err) {
          if (err.code !== 'ESRCH') throw err;
          try { fs.rmdirSync(path.join(dir, name)); } catch (cleanupError) {
            if (cleanupError.code !== 'ENOENT') throw cleanupError;
          }
          continue;
        }
        busy = true;
        break;
      }
      if (!busy) return await action();
    } finally {
      fs.rmdirSync(claim);
    }
    if (Date.now() >= deadline) throw new Error(`Choice file is busy, retry: ${file}`);
    await new Promise((resolve) => setTimeout(resolve, 10 + Math.random() * 40));
  }
}

function writeChoiceJson(file, data) {
  const tmp = file + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { flag: 'wx', mode: 0o600 });
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

async function cmdRecordChoice() {
  const runDir = fs.realpathSync(path.resolve(getFlag('--run', getFlag('--record-choice', '.'))));
  const epoch = Number(getFlag('--epoch', '0'));
  if (!Number.isSafeInteger(epoch) || epoch < 0) throw new Error('Expected a nonnegative integer for --epoch');
  const list = (flag) => [...new Set(getFlag(flag, '').split(',').map((s) => s.trim()).filter(Boolean))].sort();
  const traits = (flag) => [...new Set(list(flag).map(sanitizeTraitToken).filter(Boolean))].sort();
  const picks = list('--pick');
  const explicitRejects = list('--reject');
  const explicitPickApproaches = traits('--pick-approach');
  const explicitRejectApproaches = traits('--reject-approach');
  const explicitHybridApproaches = traits('--hybrid-approach');
  const mixPalette = getFlag('--mix-palette', null);
  const mixTopology = getFlag('--mix-topology', null);
  const note = getFlag('--note', '');
  const likedTraits = traits('--tags-like');
  const bannedTraits = traits('--tags-dislike');
  const positive = [...new Set([...picks, mixPalette, mixTopology].filter(Boolean))];
  const positiveApproachesExplicit = [...new Set([...explicitPickApproaches, ...explicitHybridApproaches])].sort();
  for (const app of positiveApproachesExplicit) {
    if (explicitRejectApproaches.includes(app)) {
      throw new Error(`Cannot both select/hybridize and reject approach "${app}"`);
    }
  }
  if (!positive.length && !explicitRejects.length) throw new Error('Choose a candidate to pick, mix or reject');
  const tasteFlag = getFlag('--taste', null);

  const cfgPath = path.join(runDir, 'rl-config.json');
  const scopeCfg = fs.existsSync(cfgPath) ? readJsonClean(cfgPath) : null;
  const epochDir = path.join(runDir, `epoch-${epoch}`);
  const scorePath = path.join(epochDir, 'score.json');
  const evalPath = fs.existsSync(path.join(epochDir, 'eval', 'epoch-report.json'))
    ? path.join(epochDir, 'eval', 'epoch-report.json')
    : path.join(epochDir, 'epoch-report.json');
  const scoreData = fs.existsSync(scorePath) ? readJsonClean(scorePath) : null;
  const evalData = fs.existsSync(evalPath) ? readJsonClean(evalPath) : null;

  const checkpointFlag = getFlag('--checkpoint-file', null);
  const checkpointPath = checkpointFlag || path.join(epochDir, 'checkpoint', 'checkpoint.json');
  let checkpoint = null;
  if (checkpointFlag || fs.existsSync(checkpointPath)) {
    checkpoint = readJsonClean(checkpointPath);
    if (!Array.isArray(checkpoint?.candidates) || (checkpoint.epoch != null && checkpoint.epoch !== epoch)) {
      throw new Error('Invalid candidate list or epoch in checkpoint');
    }
  }
  const cliProfile = getFlag('--profile');
  if (cliProfile && checkpoint?.evalProfile && cliProfile !== checkpoint.evalProfile) {
    throw new Error('Requested profile differs from the displayed checkpoint');
  }
  const evalProfile = resolveEvalProfile(scopeCfg,
    cliProfile || checkpoint?.evalProfile || evalData?.evalProfile || scoreData?.evalProfile);
  const domain = getFlag('--domain') || scopeCfg?.domain || scopeCfg?.scopeBudget?.category || evalProfile;
  const itemMap = new Map();
  for (const it of [...(scoreData?.items || []), ...(evalData?.ranked || []), ...(checkpoint?.candidates || [])]) {
    const prev = itemMap.get(it.id);
    itemMap.set(it.id, {
      id: it.id, features: it.features ?? prev?.features,
      quadrant: it.quadrant ?? prev?.quadrant, topology: it.topology ?? it.detectedTopology ?? prev?.topology,
      approach: it.approach ?? prev?.approach ?? null,
    });
  }
  const rendersDir = path.join(epochDir, 'renders');
  let allIds = [...itemMap.keys()];
  if (checkpoint) allIds = checkpoint.candidates.map((it) => it.id);
  else if (fs.existsSync(rendersDir)) allIds = [...checkpointRenders(rendersDir).keys()];
  const candidates = new Set(allIds);
  for (const id of [...positive, ...explicitRejects]) {
    if (!candidates.has(id)) throw new Error(`Unknown candidate "${id}" in epoch ${epoch}`);
    if (positive.includes(id) && explicitRejects.includes(id)) throw new Error(`Cannot both select and reject "${id}"`);
  }
  const rejects = explicitRejects.length ? explicitRejects : [...candidates].filter((id) => !positive.includes(id)).sort();
  const derivedPickedApproaches = [...new Set(positive.map((id) => itemMap.get(id)?.approach).filter(Boolean))];
  const pickedApproaches = [...new Set([...explicitPickApproaches, ...derivedPickedApproaches])].filter((a) => !explicitRejectApproaches.includes(a)).sort();
  const hybridApproaches = [...explicitHybridApproaches].sort();
  const positiveApproachSet = new Set([...pickedApproaches, ...hybridApproaches]);
  const derivedRejectedApproaches = [...new Set(rejects.map((id) => itemMap.get(id)?.approach).filter((a) => a && !positiveApproachSet.has(a)))];
  const rejectedApproaches = [...new Set([...explicitRejectApproaches, ...derivedRejectedApproaches])].sort();
  const hasApproachChoice = Boolean(pickedApproaches.length || rejectedApproaches.length || hybridApproaches.length);

  const paletteDonor = mixPalette || picks[0] || null;
  const topologyDonor = mixTopology || picks[0] || null;
  const choicePayload = [
    runDir, epoch, evalProfile, sanitizeTraitToken(domain) || 'general', picks, rejects, paletteDonor, topologyDonor, likedTraits, bannedTraits,
  ];
  if (hasApproachChoice) choicePayload.push(pickedApproaches, rejectedApproaches, hybridApproaches);
  const choiceId = createHash('sha256').update(JSON.stringify(choicePayload)).digest('hex');

  const fbPath = canonicalTarget(path.join(runDir, 'studio-feedback.json'));
  const tastePath = canonicalTarget(tasteProfilePaths(tasteFlag).find((p) => fs.existsSync(p)) || getPrimaryTasteProfilePath(tasteFlag));
  if (fbPath === tastePath) throw new Error('Feedback and taste profile need distinct file paths');
  const item = (id) => itemMap.get(id) || { id };
  const taste = await withChoiceLock(tastePath, () => withChoiceLock(fbPath, () => {
    const data = fs.existsSync(tastePath) ? readJsonClean(tastePath) : createEmptyTasteProfile();
    const existingFb = fs.existsSync(fbPath) ? readJsonClean(fbPath) : {};
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid taste profile');
    const recorded = data.recordedChoices ??= [];
    if (!Array.isArray(recorded)) throw new Error('Invalid recordedChoices in taste profile');
    let index = recorded.indexOf(choiceId);
    if (index < 0) {
      updateTasteProfileFromChoice(data, {
        evalProfile, domain, pickedItems: positive.map(item), rejectedItems: rejects.map(item), likedTraits, bannedTraits,
      });
      data.updatedAt = new Date().toISOString();
      index = recorded.push(choiceId) - 1;
      writeChoiceJson(tastePath, data);
    }

    // A retry can finish a feedback write interrupted after the taste commit.
    // Earlier decisions must not displace the latest choice in this run.
    if (existingFb.epoch > epoch || (existingFb.epoch === epoch && recorded.indexOf(existingFb.choiceId) > index)) return data;
    if (existingFb.choiceId === choiceId && (!note || note === existingFb.globalDirective)) return data;
    const notesById = { ...(existingFb.notesById || {}) };
    if (note) for (const id of picks) notesById[id] = note;
    writeChoiceJson(fbPath, {
      schemaVersion: 'gestalt-studio-feedback-v4.5', updatedAt: new Date().toISOString(), choiceId,
      epoch, evalProfile, winners: picks, pruned: rejects, paletteDonor, topologyDonor,
      ...(hasApproachChoice ? { pickedApproaches, rejectedApproaches, hybridApproaches } : {}),
      globalDirective: note || existingFb.globalDirective || '', notesById,
    });
    return data;
  }));
  const prof = taste.profiles[evalProfile];
  const receipt = {
    schemaVersion: 'gestalt-choice-receipt-v1',
    feedbackPath: fbPath,
    tasteProfilePath: tastePath,
    evalProfile,
    domain,
    picked: picks,
    rejected: rejects,
    ...(hasApproachChoice ? { pickedApproaches, rejectedApproaches, hybridApproaches } : {}),
    likedTraitsAdded: likedTraits,
    bannedTraitsAdded: bannedTraits,
    profileSummary: {
      choices: prof.choices,
      likedCount: prof.likedCount,
      rejectedCount: prof.rejectedCount,
      likedTraits: prof.likedTraits,
      bannedTraits: prof.bannedTraits,
      hasLikedCentroid10D: Boolean(prof.likedCentroid10D),
      hasRejectedCentroid10D: Boolean(prof.rejectedCentroid10D),
    },
    readyToContribute: (taste.totalChoices || 0) >= 1,
  };
  console.log(JSON.stringify(receipt, null, 2));
}

// ---------------------------------------------------------------------------
// 15. --prepare-contribution: Privacy-Sanitized Opt-In Upstream Preset Export
// ---------------------------------------------------------------------------
function sanitizeRuleTextForUpstream(raw) {
  const s = String(raw || '').trim();
  if (!s || !auditUpstreamPrivacy(s).passed) return null;
  const hasHost = /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\b/i.test(s);
  const hasPath = /(?:\/[A-Za-z0-9._-]+){2,}/.test(s);
  if (hasHost || hasPath || /<(?:path|url|email|internal-host|ip|redacted-secret)>/.test(s)) return null;
  return s.slice(0, 180);
}

function auditUpstreamPrivacy(serializedJson) {
  const checks = [
    { id: 'unix-home-path', re: /\/(?:home|Users|var|etc|tmp)\/[A-Za-z0-9._-]+/ },
    { id: 'windows-path', re: /[A-Za-z]:\\[A-Za-z0-9._\\-]+/ },
    { id: 'url-leak', re: /https?:\/\/[^\s"']+/i },
    { id: 'internal-domain', re: /\b[a-z0-9-]+\.(?:internal|local|lan|corp)\b/i },
    { id: 'ipv4-leak', re: /\b(?:\d{1,3}\.){3}\d{1,3}\b/ },
    { id: 'email-leak', re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/ },
    { id: 'secret-token', re: /\b(?:sk-[A-Za-z0-9_-]{12,}|gh[po]_[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{20,}|Bearer\s+[A-Za-z0-9._-]{16,})\b/ },
  ];
  const violations = [];
  for (const c of checks) {
    const m = serializedJson.match(c.re);
    if (m) violations.push({ rule: c.id });
  }
  return { passed: violations.length === 0, checkedRules: checks.map((c) => c.id), violations };
}

function cmdPrepareContribution() {
  const tasteFlag = getFlag('--taste', null);
  const playbookFlag = getFlag('--playbook', null);
  const outDir = path.resolve(getFlag('--out', path.join(process.cwd(), '.gestalt', 'contribution')));
  const filterProfile = getFlag('--profile', null);
  const filterDomain = getFlag('--domain', null);
  const upstreamRepo = getFlag('--repo', ANCHOR.tasteProfileDefaults?.upstreamRepo || 'Heoooooon/opengestalt');
  if (!/^[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9_.-]+$/.test(upstreamRepo)) {
    throw new Error('Expected --repo owner/repository');
  }
  const applyToRepo = getFlag('--apply-to-repo', null);

  const tasteLoaded = loadTasteProfile(tasteFlag);
  if (!tasteLoaded.exists || Number(tasteLoaded.data.totalChoices || 0) === 0) {
    throw new Error(`No local taste choices recorded yet at ${tasteLoaded.path}. Run --record-choice after a human checkpoint first.`);
  }

  const profilesOut = {};
  for (const [pKey, pVal] of Object.entries(tasteLoaded.data.profiles || {})) {
    if (!Object.hasOwn(ANCHOR.evaluationProfiles, pKey) || (filterProfile && pKey !== filterProfile)) continue;
    if (!pVal || Number(pVal.choices || 0) === 0) continue;
    profilesOut[pKey] = {
      sampleChoices: Number(pVal.choices || 0),
      likedSamples: Number(pVal.likedCount || 0),
      rejectedSamples: Number(pVal.rejectedCount || 0),
      likedCentroid10D: Array.isArray(pVal.likedCentroid10D) ? pVal.likedCentroid10D.map((v) => +Number(v).toFixed(3)) : null,
      rejectedCentroid10D: Array.isArray(pVal.rejectedCentroid10D) ? pVal.rejectedCentroid10D.map((v) => +Number(v).toFixed(3)) : null,
      preferredQuadrants: pVal.preferredQuadrants || {},
      avoidedQuadrants: pVal.avoidedQuadrants || {},
      preferredTopologies: pVal.preferredTopologies || {},
      avoidedTopologies: pVal.avoidedTopologies || {},
      likedTraits: (pVal.likedTraits || []).map(sanitizeTraitToken).filter(Boolean),
      bannedTraits: (pVal.bannedTraits || []).map(sanitizeTraitToken).filter(Boolean),
    };
  }
  if (!Object.keys(profilesOut).length) {
    throw new Error(`No matching taste profile entries found${filterProfile ? ` for --profile ${filterProfile}` : ''}.`);
  }

  // Optional sanitized playbook lessons (strip project slugs, paths, URLs, secrets)
  const sanitizedLessons = [];
  let droppedLessons = 0;
  const pbCandidates = playbookFlag
    ? [path.resolve(playbookFlag)]
    : [path.join(process.cwd(), '.gestalt', 'playbook.json'), ...getCandidateHomes().map((h) => path.join(h, '.config', 'gestalt', 'playbook.json'))];
  const seenRuleTexts = new Set();
  for (const pbPath of pbCandidates) {
    if (!fs.existsSync(pbPath)) continue;
    try {
      const pb = readJsonClean(pbPath);
      for (const r of Array.isArray(pb.activeInsights) ? pb.activeInsights : []) {
        const dom = sanitizeTraitToken(r.domain || 'general') || 'general';
        if (filterDomain && dom !== sanitizeTraitToken(filterDomain)) continue;
        const cleanRule = sanitizeRuleTextForUpstream(r.rule);
        if (!cleanRule || seenRuleTexts.has(cleanRule)) {
          droppedLessons++;
          continue;
        }
        seenRuleTexts.add(cleanRule);
        sanitizedLessons.push({
          domain: dom,
          kind: sanitizeTraitToken(r.kind || 'lesson') || 'lesson',
          deltaReward: +Number(r.deltaReward || 0).toFixed(1),
          rule: cleanRule,
        });
      }
    } catch {}
  }

  const domainMap = {};
  for (const [k, v] of Object.entries(tasteLoaded.data.domainProfiles || {})) {
    const cleanDom = sanitizeTraitToken(k);
    if (cleanDom && ANCHOR.evaluationProfiles?.[v]) domainMap[cleanDom] = v;
  }

  const primaryProfile = filterProfile || Object.keys(profilesOut)[0];
  const rawPresetSlug = getFlag('--preset-name', `${primaryProfile}-${sanitizeTraitToken(filterDomain || 'community') || 'community'}`);
  const presetSlug = sanitizeTraitToken(rawPresetSlug) || `${primaryProfile}-community`;

  const preset = {
    schemaVersion: 'gestalt-community-taste-v1',
    presetId: presetSlug,
    generatedAt: new Date().toISOString().slice(0, 10),
    upstreamRepo,
    domainProfiles: domainMap,
    profiles: profilesOut,
    generalizedLessons: sanitizedLessons.slice(0, 12),
  };

  const serialized = JSON.stringify(preset, null, 2);
  const presetAudit = auditUpstreamPrivacy(serialized);
  const prTitle = `feat(taste): contribute ${presetSlug} taste preset`;
  const summaryMd = `# OpenGestalt Opt-In Taste Contribution Preview

- **Target Repo**: \`${upstreamRepo}\`
- **Preset ID**: \`${presetSlug}\`
- **Target Path**: \`community/taste-presets/${presetSlug}.json\`
- **Privacy Audit**: \`PASSED\` (checked: ${presetAudit.checkedRules.join(', ')}; dropped un-sanitizable lessons: ${droppedLessons})

## Included Profiles
${Object.entries(profilesOut)
  .map(
    ([k, v]) =>
      `- **\`${k}\`**: ${v.sampleChoices} human checkpoint choice(s) | liked traits: \`${v.likedTraits.join(', ') || 'none'}\` | banned traits: \`${v.bannedTraits.join(', ') || 'none'}\``
  )
  .join('\n')}

## Exact Sanitized JSON Payload
\`\`\`json
${serialized}
\`\`\`

## Opt-In PR Steps (Only If You Approve)
\`\`\`bash
# 1. From the generated bundle directory, copy the reviewed JSON into your clone:
cp community-taste-preset.json /path/to/opengestalt/community/taste-presets/${presetSlug}.json

# 2. Review diff, branch, commit, and open PR:
git -C /path/to/opengestalt checkout -b contrib/taste-${presetSlug}
git -C /path/to/opengestalt add community/taste-presets/${presetSlug}.json
git -C /path/to/opengestalt commit -m "${prTitle}"
git -C /path/to/opengestalt push -u origin HEAD
gh pr create --repo ${upstreamRepo} --title "${prTitle}" --body-file CONTRIBUTION_SUMMARY.md
\`\`\`
`;
  const summaryAudit = auditUpstreamPrivacy(summaryMd);
  const privacyAudit = {
    passed: presetAudit.passed && summaryAudit.passed,
    checkedRules: presetAudit.checkedRules,
    violations: [
      ...presetAudit.violations.map((v) => ({ ...v, artifact: 'preset' })),
      ...summaryAudit.violations.map((v) => ({ ...v, artifact: 'summary' })),
    ],
  };
  fs.mkdirSync(outDir, { recursive: true });
  const auditPath = path.join(outDir, 'privacy-audit.json');
  fs.writeFileSync(auditPath, JSON.stringify({ ...privacyAudit, droppedLessonsCount: droppedLessons }, null, 2), 'utf8');
  if (!privacyAudit.passed) {
    const findings = privacyAudit.violations.map((v) => `${v.artifact}/${v.rule}`).join(', ');
    throw new Error(`Privacy audit FAILED closed (${findings}); inspect ${auditPath}`);
  }
  const presetPath = path.join(outDir, 'community-taste-preset.json');
  const summaryPath = path.join(outDir, 'CONTRIBUTION_SUMMARY.md');
  fs.writeFileSync(presetPath, serialized + '\n', 'utf8');
  fs.writeFileSync(summaryPath, summaryMd, 'utf8');

  let appliedRepoPath = null;
  if (applyToRepo) {
    const repoRoot = path.resolve(applyToRepo);
    const contribSubdir = ANCHOR.tasteProfileDefaults?.contributionDir || 'community/taste-presets';
    const destDir = path.join(repoRoot, contribSubdir);
    fs.mkdirSync(destDir, { recursive: true });
    const candidateDest = path.resolve(destDir, `${presetSlug}.json`);
    if (path.dirname(candidateDest) !== path.resolve(destDir)) {
      throw new Error(`Unsafe preset destination path: ${candidateDest}`);
    }
    appliedRepoPath = candidateDest;
    fs.writeFileSync(appliedRepoPath, serialized + '\n', 'utf8');
  }

  console.log(
    JSON.stringify(
      {
        schemaVersion: 'gestalt-contribution-bundle-v1',
        presetId: presetSlug,
        presetPath,
        summaryPath,
        auditPath,
        appliedRepoPath,
        privacyAudit,
        profilesIncluded: Object.keys(profilesOut),
        lessonsIncluded: preset.generalizedLessons.length,
        droppedLessons,
      },
      null,
      2
    )
  );
}

function cmdRefSources() {
  const category = getFlag('--category', null);
  const cwd = path.resolve(getFlag('--cwd', process.cwd()));
  const rouletteN = Number(getFlag('--roulette', 0)) || 0;
  const seed = getFlag('--seed', new Date().toISOString().slice(0, 10));
  const avoidRaw = getFlag('--avoid-lineages', '');
  const avoidSet = new Set(avoidRaw ? avoidRaw.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) : []);
  const withNotes = argv.includes('--notes');
  const refs = ANCHOR.referenceSources || {};
  const anchors = scanTuringAnchors(cwd);
  const selectedAnchors = category
    ? (anchors.byCategory && anchors.byCategory[category]) || anchors.byCategory?.general || []
    : anchors.byCategory || {};

  // Lineages without a categories list apply everywhere; otherwise only to the listed categories.
  const allLineages = Array.isArray(ANCHOR.referenceLineages) ? ANCHOR.referenceLineages : [];
  const fitsCategory = (lin) => !category || !Array.isArray(lin.categories) || !lin.categories.length || lin.categories.includes(category);
  const categoryLineages = allLineages.filter(fitsCategory);
  const lineagePool = categoryLineages.length ? categoryLineages : allLineages;
  const anchorPaths = allScannedAnchors(anchors);
  let rouletteLineages = null;
  if (rouletteN > 0 && lineagePool.length > 0) {
    const eligible = lineagePool.filter((l) => !avoidSet.has(l.id.toLowerCase()));
    const pool = eligible.length >= rouletteN ? eligible : lineagePool;
    rouletteLineages = seededShuffle(pool, `roulette:${category || 'all'}:${seed}`)
      .slice(0, Math.min(rouletteN, pool.length))
      .map((lin, idx) => ({
        slot: idx + 1,
        ...lin,
        resolvedAnchors: (lin.anchorHints || [])
          .map((hint) => anchorPaths.find((p) => path.basename(p).toLowerCase() === hint.toLowerCase()))
          .filter(Boolean),
      }));
  }

  // Sources tagged with lineages are offered wherever those lineages apply (e.g. poster sources under
  // full-bleed-poster). After a roulette draw, only untagged sources and those of drawn lineages remain.
  // Each drawn lineage contributes at most --per-lineage sources (seeded, 0 = all) so output stays bounded.
  const poolIds = new Set(lineagePool.map((l) => l.id));
  const perLineageRaw = getFlag('--per-lineage', null);
  const perLineageParsed = perLineageRaw === null ? 6 : Number(perLineageRaw);
  const perLineage = Number.isFinite(perLineageParsed) && perLineageParsed >= 0 ? Math.floor(perLineageParsed) : 6;
  const pickForDraw = (list) => {
    if (!rouletteLineages) return list;
    const chosen = new Set(list.filter((src) => !Array.isArray(src.lineages)));
    for (const lin of rouletteLineages) {
      const members = list.filter((src) => Array.isArray(src.lineages) && src.lineages.includes(lin.id));
      const picks = perLineage ? seededShuffle(members, `sources:${lin.id}:${seed}`).slice(0, perLineage) : members;
      for (const src of picks) chosen.add(src);
    }
    return list.filter((src) => chosen.has(src));
  };
  const shape = (src) => {
    if (withNotes || !('notes' in src)) return src;
    const { notes, ...rest } = src;
    return rest;
  };
  let selectedRefs;
  if (category) {
    const own = refs[category] || refs['editorial-landing'] || [];
    const borrowed = categoryLineages.length
      ? Object.entries(refs)
        .filter(([cat]) => cat !== category)
        .flatMap(([, list]) => list)
        .filter((src) => Array.isArray(src.lineages) && src.lineages.some((id) => poolIds.has(id)))
      : [];
    const seen = new Set();
    const merged = [...own, ...borrowed].filter((src) => {
      const key = `${src.name}|${src.url}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    selectedRefs = { [category]: pickForDraw(merged).map(shape) };
  } else {
    selectedRefs = Object.fromEntries(Object.entries(refs).map(([cat, list]) => [cat, pickForDraw(list).map(shape)]));
  }

  console.log(
    JSON.stringify(
      {
        schemaVersion: 'gestalt-ref-sources-v3',
        category: category || 'all',
        referenceSources: selectedRefs,
        notesIncluded: withNotes,
        sourcesPerLineage: rouletteLineages ? perLineage || 'all' : null,
        referenceLineages: rouletteLineages || lineagePool,
        rouletteApplied: Boolean(rouletteLineages),
        avoidedLineages: Array.from(avoidSet),
        antiClaudeSlopGrammar: ANCHOR.antiClaudeSlopGrammar || [],
        localHumanProAnchors: selectedAnchors,
        manifold: category && ANCHOR.categoryManifolds ? ANCHOR.categoryManifolds[category] || null : null,
      },
      null,
      2
    )
  );
}

async function cmdExportSwiftUI() {
  const { extractSwiftUITokens, renderSwiftUITokensCode } = await import('./lib/swiftui-bridge.mjs');
  const inputPath = getFlag('--export-swiftui', null) || getFlag('--in', null);
  if (!inputPath || inputPath === 'true') {
    throw new Error('Usage: --export-swiftui <design.html|taste-canvas|tokens.json> [--name <TypeName>] [--forgekit] [--appearance auto|dark|light] [--format swift|json] [--out <Tokens.swift>]');
  }
  const name = getFlag('--name', null);
  const appearance = getFlag('--appearance', 'auto');
  const forgekit = argv.includes('--forgekit');
  const outFlag = getFlag('--out', null);
  const defaultFormat = (outFlag && outFlag.toLowerCase().endsWith('.json')) ? 'json' : 'swift';
  const format = String(getFlag('--format', defaultFormat) || defaultFormat).toLowerCase();

  const spec = extractSwiftUITokens(inputPath, { name, appearance });
  const swiftCode = renderSwiftUITokensCode(spec, { forgekit });
  const payload = format === 'json'
    ? JSON.stringify({ ...spec, forgekit, swiftCode }, null, 2) + '\n'
    : swiftCode;

  if (outFlag) {
    const absOut = path.resolve(outFlag);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, payload, 'utf8');
    console.log(
      JSON.stringify({
        ok: true,
        output: absOut,
        format,
        typeName: spec.typeName,
        styleId: spec.styleId,
        isDark: spec.isDark,
        surfaceIsMaterial: spec.surfaceIsMaterial,
        forgekit,
        colors: {
          background: spec.colors.background.hex,
          surface: spec.colors.surface.hex,
          inkPrimary: spec.colors.inkPrimary.hex,
          accent: spec.colors.accent.hex,
          onAccent: spec.colors.onAccent.hex,
        },
        wcag: spec.wcag,
      }, null, 2)
    );
  } else {
    process.stdout.write(payload);
  }
}

async function cmdCompareNative() {
  const { compareNativeCapture } = await import('./lib/swiftui-bridge.mjs');
  const pos = getMultiValues('--compare-native');
  const prototypePath = getFlag('--prototype', null) || pos[0];
  const nativePath = getFlag('--native', null) || pos[1];
  if (!prototypePath || !nativePath) {
    throw new Error('Usage: --compare-native --prototype <proto.png> --native <sim.png> [--out <report.json>] [--diff-out <diff.png>] [--min-score 65] [--max-palette-delta 45] [--no-ignore-safe-areas] [--strict]');
  }
  const outFlag = getFlag('--out', null);
  const diffOut = getFlag('--diff-out', null);
  const minScoreRaw = getFlag('--min-score', null);
  const maxPalRaw = getFlag('--max-palette-delta', null);
  const ignoreSafeAreas = !argv.includes('--no-ignore-safe-areas');
  const strict = argv.includes('--strict');

  const report = compareNativeCapture(prototypePath, nativePath, {
    diffOut,
    ignoreSafeAreas,
    minScore: minScoreRaw !== null ? Number(minScoreRaw) : undefined,
    maxPaletteDelta: maxPalRaw !== null ? Number(maxPalRaw) : undefined,
  });

  if (outFlag) {
    const absOut = path.resolve(outFlag);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }
  console.log(JSON.stringify(report, null, 2));
  if (strict && !report.pass) {
    process.exit(1);
  }
}

async function cmdPortfolioGuard() {
  const { runPortfolioGuard } = await import('./lib/portfolio-guard.mjs');
  const pos = getMultiValues('--portfolio-guard');
  const candidatePath = getFlag('--candidate', null) || pos[0];
  const portfolioPath = getFlag('--portfolio', null) || pos[1];
  if (!candidatePath || !portfolioPath) {
    throw new Error('Usage: --portfolio-guard --candidate <png-or-dir> --portfolio <dir> [--kind auto|icon|screenshot] [--exclude <slug1,slug2>] [--min-dhash-dist 6] [--min-palette-dist 14] [--max-edge-sim 0.82] [--top 5] [--max-per-app 3] [--out <report.json>] [--strict] [--fail-on-warn]');
  }
  const kind = getFlag('--kind', 'auto');
  const exclude = getFlag('--exclude', '');
  const outFlag = getFlag('--out', null);
  const strict = argv.includes('--strict');
  const failOnWarn = argv.includes('--fail-on-warn');
  const numFlag = (name) => {
    const v = getFlag(name, null);
    return v !== null ? Number(v) : undefined;
  };

  const report = runPortfolioGuard(candidatePath, portfolioPath, {
    kind,
    exclude,
    minDHashDist: numFlag('--min-dhash-dist'),
    minPaletteDist: numFlag('--min-palette-dist'),
    maxEdgeSim: numFlag('--max-edge-sim'),
    warnRisk: numFlag('--warn-risk'),
    blockRisk: numFlag('--block-risk'),
    top: numFlag('--top'),
    maxPerApp: numFlag('--max-per-app'),
  });

  if (outFlag) {
    const absOut = path.resolve(outFlag);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }
  console.log(JSON.stringify(report, null, 2));
  if (strict && report.verdict === 'BLOCK') {
    process.exit(1);
  }
  if (failOnWarn && report.verdict !== 'PASS') {
    process.exit(1);
  }
}

async function cmdAuditIcon() {
  const { runIconAudit } = await import('./lib/icon-audit.mjs');
  const target = getFlag('--audit-icon', null) || getFlag('--in', null);
  if (!target || target === 'true') {
    throw new Error('Usage: --audit-icon <icon.png|dir> [--portfolio <dir> --exclude <slug>] [--out <icon-audit.json>] [--out-sheet <icon-audit-sheet.png>] [--strict]');
  }
  const portfolio = getFlag('--portfolio', null);
  const exclude = getFlag('--exclude', '');
  const outFlag = getFlag('--out', null);
  const outSheet = getFlag('--out-sheet', null);
  const strict = argv.includes('--strict');

  const report = runIconAudit(target, {
    portfolio,
    exclude,
    outSheet,
  });

  if (outFlag) {
    const absOut = path.resolve(outFlag);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }
  console.log(JSON.stringify(report, null, 2));
  if (strict && !report.pass) {
    process.exit(1);
  }
}

async function cmdPortfolioMap() {
  const { analyzePortfolioWhitespace } = await import('./lib/portfolio-map.mjs');
  const portfolioDir = getFlag('--portfolio-map', null) || getFlag('--portfolio', null);
  if (!portfolioDir || portfolioDir === 'true') {
    throw new Error('Usage: --portfolio-map <portfolioDir> [--kind both|icon|screenshot] [--exclude <slug1,slug2>] [--format json|prompt] [--out <file>]');
  }
  const kind = getFlag('--kind', 'both');
  const exclude = getFlag('--exclude', '');
  const format = String(getFlag('--format', 'json') || 'json').toLowerCase();
  const outFlag = getFlag('--out', null);

  const report = analyzePortfolioWhitespace(portfolioDir, { kind, exclude });
  const rendered = format === 'prompt'
    ? (report.directorPromptBlock || '[No portfolio assets found]')
    : JSON.stringify(report, null, 2);

  if (outFlag) {
    const absOut = path.resolve(outFlag);
    fs.mkdirSync(path.dirname(absOut), { recursive: true });
    fs.writeFileSync(absOut, rendered + '\n', 'utf8');
  }
  console.log(rendered);
}

async function cmdEvalEpoch() {
  const { runEvalEpoch } = await import('./lib/eval-epoch.mjs');
  const epochDir = getFlag('--eval-epoch', null);
  if (!epochDir || epochDir === 'true') {
    throw new Error('Usage: --eval-epoch <epochDir> [--scope <rl-config.json>] [--profile auto|<evalProfile>] [--size WxH] [--multi-view] [--full-page] [--mobile-size 390x844] [--portfolio <dir> --exclude <slug>] [--skip-check-code] [--skip-render] [--skip-dom] [--skip-slop-gate] [--skip-checkpoint] [--out <epoch-report.json>] [--strict]');
  }
  const strict = argv.includes('--strict');
  const { report } = runEvalEpoch(epochDir, {
    enginePath: path.join(import.meta.dirname, 'gestalt-rl.mjs'),
    scope: getFlag('--scope', null),
    profile: getFlag('--profile', 'auto'),
    size: getFlag('--size', null),
    multiView: argv.includes('--multi-view'),
    fullPage: argv.includes('--full-page'),
    mobileSize: getFlag('--mobile-size', null),
    waitMs: getFlag('--wait-ms', null),
    portfolio: getFlag('--portfolio', null),
    exclude: getFlag('--exclude', ''),
    skipCheckCode: argv.includes('--skip-check-code'),
    skipRender: argv.includes('--skip-render'),
    skipDom: argv.includes('--skip-dom'),
    skipSlopGate: argv.includes('--skip-slop-gate'),
    skipCheckpoint: argv.includes('--skip-checkpoint'),
    out: getFlag('--out', null),
  });
  console.log(JSON.stringify(report, null, 2));
  if (strict && !report.overallPass) {
    process.exit(1);
  }
}

(async () => {
  try {
    if (argv.includes('--probe-env')) await cmdProbeEnv();
    else if (argv.includes('--auto-rubric')) await cmdAutoRubric();
    else if (argv.includes('--ref-sources')) cmdRefSources();
    else if (argv.includes('--install-skills')) cmdInstallSkills();
    else if (argv.includes('--validate-spec')) cmdValidateSpec();
    else if (argv.includes('--render')) await cmdRender();
    else if (argv.includes('--check-code')) cmdCheckCode();
    else if (argv.includes('--audit-dom')) await cmdAuditDom();
    else if (argv.includes('--audit-motion')) await cmdAuditMotion();
    else if (argv.includes('--score')) await cmdScore();
    else if (argv.includes('--advantage')) await cmdAdvantage();
    else if (argv.includes('--slop-gate')) await cmdSlopGate();
    else if (argv.includes('--checkpoint')) await cmdCheckpoint();
    else if (argv.includes('--record-choice')) await cmdRecordChoice();
    else if (argv.includes('--prepare-contribution')) cmdPrepareContribution();
    else if (argv.includes('--squint')) cmdSquint();
    else if (argv.includes('--blind')) cmdBlind();
    else if (argv.includes('--unblind')) cmdUnblind();
    else if (argv.includes('--distill')) cmdDistill();
    else if (argv.includes('--gen-image')) await cmdGenImage();
    else if (argv.includes('--cutout')) await cmdCutout();
    else if (argv.includes('--steal-dna')) await cmdStealDna();
    else if (argv.includes('--pick-color')) await cmdPickColor();
    else if (argv.includes('--crop-image')) await cmdCropImage();
    else if (argv.includes('--check-canvas')) await cmdCheckCanvas();
    else if (argv.includes('--taste-canvas')) cmdTasteCanvas();
    else if (argv.includes('--gen-assets')) await cmdGenAssets();
    else if (argv.includes('--studio')) await cmdStudio();
    else if (argv.includes('--export-swiftui')) await cmdExportSwiftUI();
    else if (argv.includes('--compare-native')) await cmdCompareNative();
    else if (argv.includes('--portfolio-guard')) await cmdPortfolioGuard();
    else if (argv.includes('--portfolio-map')) await cmdPortfolioMap();
    else if (argv.includes('--audit-icon')) await cmdAuditIcon();
    else if (argv.includes('--eval-epoch')) await cmdEvalEpoch();
    else {
      console.log(`Gestalt-RL v4.10 Engine Usage:
  node gestalt-rl.mjs --probe-env [--cwd <dir>] [--out <env.json>] [--offline] [--no-smoke]
  node gestalt-rl.mjs --auto-rubric --prompt "<prompt>" [--format <fmt>] [--profile auto|editorial-showcase|product-ui|system-polish] [--platform auto|ios-liquid-glass|android-material-3|desktop-pro-tool|instrument-console|web-editorial-launch|presentation-deck|brand-guidelines] [--portfolio <dir> --exclude <slug>] [--domain-axis "<label>::<criteria>"] [--approaches <a1,a2,a3>] [--min-approaches <N>] [--rubric-overrides <overrides.json>] [--scope <rl-config.json>] [--merge-scope <rl-config.json>] [--out <eval-rubric.json>]
  node gestalt-rl.mjs --validate-spec <specFileOrDir> [--scope <rl-config.json>] [--rubric <eval-rubric.json>] [--profile editorial-showcase|product-ui|system-polish] [--taste <taste-profile.json>] [--taste-canvas <dir|index.html>] [--select-top <N>] [--min-approaches <N>] [--require-approach-diversity] [--out <spec-report.json>]
  node gestalt-rl.mjs --taste-canvas <dir|index.html> [--format json|prompt] [--out <file>]
  node gestalt-rl.mjs --check-code <file1|dir> [file2 ...] [--scope <rl-config.json>] [--rubric <eval-rubric.json>] [--profile <evalProfile>] [--strict-ux]
  node gestalt-rl.mjs --render <variantsDir> --out <rendersDir> [--urls <u1> ...] [--full-page] [--size WxH] [--multi-view] [--mobile-size 390x844]
  node gestalt-rl.mjs --audit-dom <variantsDir> --out <dom-audit.json> [--urls <u1> ...] [--scope <rl-config.json>] [--rubric <eval-rubric.json>] [--desktop-size 1440x900] [--mobile-size 390x844]
  node gestalt-rl.mjs --audit-motion <variantsDir> --out <motion-audit.json> [--strips-dir <dir>] [--urls <u1> ...] [--duration-ms 1200]
  node gestalt-rl.mjs --score <rendersDir> [--dom <dom-audit.json>] [--motion <motion-audit.json>] [--slop-gate <slop-gate.json>] [--marks <vision-marks.json>] [--scope <rl-config.json>] [--rubric <eval-rubric.json>] [--profile <evalProfile>] [--manifold <key>|--category <key>] [--taste <taste-profile.json>] [--cwd <dir>] --out <score.json>
  node gestalt-rl.mjs --slop-gate <rendersDir | img1 img2 ...> [--marks <vision-marks.json>] [--out <slop-gate.json>] [--out-sheet <slop-marking-sheet.png>] [--profile <evalProfile>] [--scope <rl-config.json>] [--max-major <N>] [--strict]
  node gestalt-rl.mjs --ref-sources [--category presentation-deck|brand-guidelines|editorial-landing|full-bleed-poster|...] [--roulette <N> --avoid-lineages <ids> --seed <seed> --per-lineage 6] [--notes] [--cwd <dir>]
  node gestalt-rl.mjs --blind <rendersDir> --out <blindDir> [--scope <rl-config.json>] [--rubric <eval-rubric.json>] [--anchors <human1.png> ...] [--anchor-category <cat> --anchor-count 3] [--jury <m1,m2,...>] [--prefix B]
  node gestalt-rl.mjs --unblind <blind-map.json> --batches <b1.json> [...] [--critic-model <name>] --out <critic.json>
  node gestalt-rl.mjs --advantage <score.json> [--critics <c1.json> <c2.json> ...] [--dom <dom-audit.json>] [--motion <motion-audit.json>] [--slop-gate <slop-gate.json>] [--scope <rl-config.json>] [--rubric <eval-rubric.json>] [--profile <evalProfile>] [--feedback <studio-feedback.json>] [--taste <taste-profile.json>] [--variants <variantsDir>] --renders <rendersDir> --out <epochDir> [--history rl-history.json] [--epoch 0]
  node gestalt-rl.mjs --checkpoint <epochDir> [--run <runDir>] [--profile <evalProfile>] [--out <checkpointDir>]
  node gestalt-rl.mjs --record-choice --run <runDir> --epoch <t> [--checkpoint-file <checkpoint.json>] [--pick <id1,id2>] [--reject <id3,id4>] [--pick-approach <a1,a2>] [--reject-approach <a3>] [--hybrid-approach <a1,a2>] [--mix-palette <id>] [--mix-topology <id>] [--note "<text>"] [--profile <evalProfile>] [--domain <domain>] [--tags-like <t1,t2>] [--tags-dislike <t3>] [--taste <taste-profile.json>]
  node gestalt-rl.mjs --prepare-contribution [--taste <taste-profile.json>] [--playbook <playbook.json>] [--profile <evalProfile>] [--domain <domain>] [--preset-name <slug>] [--repo Heoooooon/opengestalt] [--apply-to-repo <repoDir>] [--out <dir>]
  node gestalt-rl.mjs --gen-image --prompt "<prompt>" --out <img.png> [--provider auto|<custom>|gemini|openai|fal|together|bfl|grok-cli] [--model <id>] [--size 1536x1024] [--cutout] [--dry-run]
  node gestalt-rl.mjs --install-skills [--source <skillsDir>] [--targets <dir1,dir2>] [--anchors-dir <human-pro-dir>] [--copy] [--force] [--dry-run]
  node gestalt-rl.mjs --cutout <inputImg> --out <output.png> [--mode auto|rembg|canvas] [--tolerance 34] [--feather 2] [--trim] [--deshadow]
  node gestalt-rl.mjs --steal-dna <image|video|html|tsx|url> --out <ref-dna.json> [--canvas-out <dir>] [--grid <grid.png>] [--fps 10] [--mode inspire|avoid] [--min-dist 1.35] [--size 1440x900]
  node gestalt-rl.mjs --check-canvas <taste/slug/index.html> [--out <shotsDir>]
  node gestalt-rl.mjs --pick-color <image> <x,y> [x2,y2 ...]
  node gestalt-rl.mjs --crop-image <image> <x,y,w,h> --out <out.png> [--zoom 4]
  node gestalt-rl.mjs --gen-assets <specsDir|spec-report.json> --out <assetsDir> [--provider auto|<custom>] [--model <id>] [--cutout-trim] [--dry-run]
  node gestalt-rl.mjs --studio <runDir> [--port 4173] [--out <studio.html>] [--export-only]
  node gestalt-rl.mjs --squint <rendersDir | images...> --out <squint.png>
  node gestalt-rl.mjs --distill <runDir> [--playbook <playbook.json>] [--trajectories <trajectories.jsonl>] [--domain <domain>]
  node gestalt-rl.mjs --export-swiftui <design.html|taste-canvas|tokens.json> [--name <TypeName>] [--forgekit] [--appearance auto|dark|light] [--format swift|json] [--out <Tokens.swift>]
  node gestalt-rl.mjs --compare-native --prototype <proto.png> --native <sim.png> [--out <report.json>] [--diff-out <diff.png>] [--min-score 65] [--max-palette-delta 45] [--no-ignore-safe-areas] [--strict]
  node gestalt-rl.mjs --portfolio-guard --candidate <png-or-dir> --portfolio <dir> [--kind auto|icon|screenshot] [--exclude <slug1,slug2>] [--min-dhash-dist 6] [--min-palette-dist 14] [--max-edge-sim 0.82] [--top 5] [--max-per-app 3] [--out <report.json>] [--strict] [--fail-on-warn]
  node gestalt-rl.mjs --portfolio-map <portfolioDir> [--kind both|icon|screenshot] [--exclude <slug1,slug2>] [--format json|prompt] [--out <portfolio-map.json>]
  node gestalt-rl.mjs --audit-icon <icon.png|dir> [--portfolio <dir> --exclude <slug>] [--out <icon-audit.json>] [--out-sheet <icon-audit-sheet.png>] [--strict]
  node gestalt-rl.mjs --eval-epoch <epochDir> [--scope <rl-config.json>] [--profile auto|<evalProfile>] [--size WxH] [--multi-view] [--full-page] [--mobile-size 390x844] [--portfolio <dir> --exclude <slug>] [--skip-check-code] [--skip-render] [--skip-dom] [--skip-slop-gate] [--skip-checkpoint] [--out <epoch-report.json>] [--strict]`);
      process.exit(1);
    }
  } catch (err) {
    console.error(`[FAIL] ${err.message}`);
    process.exit(1);
  }
})();
