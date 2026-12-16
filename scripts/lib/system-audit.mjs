import fs from 'node:fs';
import path from 'node:path';
import { buildRedesignBrief } from './hypotheses.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function buildSystemTokensCss({
  brandAccent = '#2454dc',
  polarity = 'dual',
  fontDisplay = 'Cormorant Garamond',
  fontBody = 'Cormorant Garamond',
  fontUi = 'Inter',
  captionAlign = 'left',
  sectionPadY = 64,
  containerMaxPx = 1140,
  shelfGapPx = 48,
  surfaceProgression = [],
}) {
  const bandTokens = (Array.isArray(surfaceProgression) && surfaceProgression.length
    ? surfaceProgression.slice(0, 8)
    : [{ bgHex: '#ffffff' }, { bgHex: '#f6f7f9' }]
  )
    .map((b, i) => `  --bg-band-${i + 1}: ${b.bgHex || '#ffffff'};`)
    .join('\n');

  const lightSurface = `/* DesignFlow v0.14.0 — 3-Tier Design Token, Typography, Hierarchy & Whitespace Architecture */
:root {
  /* Tier 1: Primitive Tokens */
  --p-neutral-0: #ffffff;
  --p-neutral-50: #f6f7f9;
  --p-neutral-200: #e5e7eb;
  --p-neutral-500: #5e6572;
  --p-neutral-900: #16181d;
  --p-neutral-950: #0c0e13;
  --p-brand-500: ${brandAccent};
  --p-brand-600: #1d4ed8;
  --p-danger-600: #dc2626;
  --p-danger-700: #b91c1c;
  --p-success-600: #15803d;
  --p-space-1: 4px;
  --p-space-2: 8px;
  --p-space-3: 12px;
  --p-space-4: 16px;
  --p-space-6: 24px;
  --p-space-8: 32px;
  --p-radius-sm: 6px;
  --p-radius-md: 10px;
  --p-radius-lg: 14px;

  /* Tier 2: Semantic Tokens (Light Surface) */
  --bg-canvas: var(--p-neutral-50);
  --bg-surface: var(--p-neutral-0);
  --bg-elevated: var(--p-neutral-0);
  --ink-primary: var(--p-neutral-900);
  --ink-muted: var(--p-neutral-500);
  --border-subtle: var(--p-neutral-200);
  --action-primary: var(--p-brand-500);
  --action-primary-hover: var(--p-brand-600);
  --action-primary-ink: var(--p-neutral-0);
  --action-danger: var(--p-danger-600);
  --action-danger-hover: var(--p-danger-700);
  --action-danger-ink: var(--p-neutral-0);
  --focus-ring: var(--p-brand-500);

  /* Typography Pairing, Hierarchy & Whitespace Tokens */
  --font-display: "${fontDisplay}", "Georgia", serif;
  --font-body: "${fontBody}", "Georgia", serif;
  --font-ui: "${fontUi}", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --caption-align: ${captionAlign};
  --section-pad-y: ${Math.max(24, Number(sectionPadY) || 64)}px;
  --container-max: ${Math.max(720, Number(containerMaxPx) || 1140)}px;
  --shelf-gap: ${Math.max(20, Number(shelfGapPx) || 48)}px;
${bandTokens}

  /* Tier 3: Component Tokens */
  --btn-radius: var(--p-radius-sm);
  --btn-pad-y: 10px;
  --btn-pad-x: var(--p-space-4);
  --card-radius: var(--p-radius-md);
  --card-pad: var(--p-space-6);
  --input-radius: var(--p-radius-sm);
}`;

  const darkBlock =
    polarity === 'dual' || polarity === 'dark'
      ? `\n\n[data-theme="dark"] {
  --bg-canvas: #0b0d12;
  --bg-surface: #141821;
  --bg-elevated: #1c222e;
  --ink-primary: #f4f5f8;
  --ink-muted: #9ca3af;
  --border-subtle: #2b3242;
  --action-primary: #60a5fa;
  --action-primary-hover: #93c5fd;
  --action-primary-ink: #0b0d12;
  --action-danger: #f87171;
  --action-danger-hover: #fca5a5;
  --action-danger-ink: #0b0d12;
  --focus-ring: #93c5fd;
}\n\n@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --bg-canvas: #0b0d12;
    --bg-surface: #141821;
    --bg-elevated: #1c222e;
    --ink-primary: #f4f5f8;
    --ink-muted: #9ca3af;
    --border-subtle: #2b3242;
    --action-primary: #60a5fa;
    --action-primary-hover: #93c5fd;
    --action-primary-ink: #0b0d12;
    --action-danger: #f87171;
    --action-danger-hover: #fca5a5;
    --action-danger-ink: #0b0d12;
    --focus-ring: #93c5fd;
  }
}`
      : '';

  const componentCss = `\n\n/* Component Variant × State Matrix + Gestalt Proximity */
.btn { display:inline-flex; align-items:center; justify-content:center; min-height:44px; padding:var(--btn-pad-y) var(--btn-pad-x); border-radius:var(--btn-radius); border:1px solid var(--border-subtle); background:var(--bg-surface); color:var(--ink-primary); cursor:pointer; transition:background-color 150ms ease, border-color 150ms ease, opacity 150ms ease, transform 100ms ease; }
.btn:hover:not(:disabled) { border-color:var(--ink-primary); }
.btn:active:not(:disabled) { transform:scale(0.98); }
.btn:focus-visible { outline:2px solid var(--focus-ring); outline-offset:2px; }
.btn:disabled { opacity:0.45; cursor:not-allowed; }
.btn-primary { background:var(--action-primary); color:var(--action-primary-ink); border-color:var(--action-primary); }
.btn-primary:hover:not(:disabled) { background:var(--action-primary-hover); }
.btn-danger { background:transparent; color:var(--action-danger); border-color:var(--action-danger); }
.btn-danger:hover:not(:disabled) { background:var(--action-danger); color:var(--action-danger-ink); }
.input { min-height:44px; padding:10px var(--p-space-3); border-radius:var(--input-radius); border:1px solid var(--border-subtle); background:var(--bg-surface); color:var(--ink-primary); }
.input:focus-visible { outline:2px solid var(--focus-ring); outline-offset:1px; }
.input:invalid, .input[aria-invalid="true"] { border-color:var(--action-danger); }
.card { background:var(--bg-surface); border:1px solid var(--border-subtle); border-radius:var(--card-radius); padding:var(--card-pad); }
.field { display:flex; flex-direction:column; gap:var(--p-space-1); margin-bottom:var(--p-space-4); }
`;
  return lightSurface + darkBlock + componentCss;
}

export async function runSystemBlueprint({
  blueprintPath = null,
  liveBlueprintPath = null,
  topic = null,
  fontDisplay = null,
  fontBody = null,
  fontUi = null,
  captionAlign = null,
  sectionPadY = null,
  brandAccent = '#2454dc',
  polarity = 'dual',
  profile = 'task-tool',
  outDir,
  runChromeScreenshotFromHtml,
  escapeHtml,
  ensureDir,
}) {
  ensureDir(outDir);
  let resolvedAccent = brandAccent;
  let resolvedPolarity = polarity;
  if (blueprintPath && fs.existsSync(path.resolve(blueprintPath))) {
    try {
      const refBp = JSON.parse(fs.readFileSync(path.resolve(blueprintPath), 'utf8'));
      if (refBp?.colorShare?.[2]?.hex && resolvedAccent === '#2454dc') resolvedAccent = refBp.colorShare[2].hex;
      if (refBp?.polarity && polarity === 'auto') resolvedPolarity = refBp.polarity === 'dark' ? 'dark' : 'dual';
    } catch {}
  }

  let liveGrammar = null;
  if (liveBlueprintPath && fs.existsSync(path.resolve(liveBlueprintPath))) {
    try {
      const liveBp = JSON.parse(fs.readFileSync(path.resolve(liveBlueprintPath), 'utf8'));
      liveGrammar = liveBp?.fullPageDesignGrammar || null;
    } catch {}
  }

  const resolvedDisplayFont = fontDisplay || liveGrammar?.fontPairingPlan?.displayFont || 'Cormorant Garamond';
  const resolvedBodyFont = fontBody || liveGrammar?.fontPairingPlan?.bodyFont || 'Cormorant Garamond';
  const resolvedUiFont = fontUi || liveGrammar?.fontPairingPlan?.navFont || 'Inter';
  const resolvedCaptionAlign = captionAlign || liveGrammar?.typographyHierarchy?.cardCaptionAlign || 'left';
  const resolvedPadY = Number(sectionPadY) || liveGrammar?.whitespacePlan?.medianSectionPadY || 64;
  const resolvedContainerMax = liveGrammar?.whitespacePlan?.maxContainerWidthPx || 1140;
  const resolvedSurfaceProgression = Array.isArray(liveGrammar?.surfaceProgression) ? liveGrammar.surfaceProgression : [];

  const typographyPlan = {
    displayFont: resolvedDisplayFont,
    bodyFont: resolvedBodyFont,
    uiFont: resolvedUiFont,
    h1Px: liveGrammar?.typographyHierarchy?.h1Px || 40,
    h2Px: liveGrammar?.typographyHierarchy?.h2MedianPx || 22,
    bodyPx: liveGrammar?.typographyHierarchy?.bodyMedianPx || 18,
    captionTitlePx: liveGrammar?.typographyHierarchy?.captionTitlePx || 17,
    captionSubPx: liveGrammar?.typographyHierarchy?.captionSubPx || 16,
    captionAlign: resolvedCaptionAlign,
    romanItalicPairing: Boolean(liveGrammar?.typographyHierarchy?.hasRomanItalicCaptionPairing ?? true),
    navStyle: `${liveGrammar?.typographyHierarchy?.navTextTransform || 'uppercase'} (${liveGrammar?.typographyHierarchy?.navLetterSpacingPx ?? 2}px tracking)`,
  };
  const resolvedShelfGap = Math.max(
    20,
    Number(liveGrammar?.whitespacePlan?.shelfGapPx || (profile === 'narrative-funnel' ? 48 : 32))
  );
  const whitespacePlan = {
    containerMaxPx: resolvedContainerMax,
    sectionPadY: resolvedPadY,
    shelfGapPx: resolvedShelfGap,
    surfaceProgression: resolvedSurfaceProgression,
  };
  const resolvedTopic = topic || `${profile} design architecture`;
  const designGrammarPromptBlock = [
    `## Topic & Design Grammar Plan (${resolvedTopic})`,
    `- Fonts: Display="${resolvedDisplayFont}", Body="${resolvedBodyFont}", UI/Nav="${resolvedUiFont}"`,
    `- Hierarchy: Heading=${liveGrammar?.typographyHierarchy?.sectionHeadingAlign || 'center'}, CardCaption=${resolvedCaptionAlign} (Roman+Italic=${typographyPlan.romanItalicPairing}), Nav=${typographyPlan.navStyle}`,
    `- Whitespace: containerMax=${resolvedContainerMax}px, sectionPadY=${resolvedPadY}px, shelfGap=${resolvedShelfGap}px`,
    resolvedSurfaceProgression.length
      ? `- Band Progression: ${resolvedSurfaceProgression.slice(0, 8).map((b) => `${b.selectorHint}(${b.bgHex})`).join(' -> ')}`
      : '- Band Progression: crisp light canvas alternating soft tonal breather and deep footer',
  ].join('\n');

  const cssContent = buildSystemTokensCss({
    brandAccent: resolvedAccent,
    polarity: resolvedPolarity,
    fontDisplay: resolvedDisplayFont,
    fontBody: resolvedBodyFont,
    fontUi: resolvedUiFont,
    captionAlign: resolvedCaptionAlign,
    sectionPadY: resolvedPadY,
    containerMaxPx: resolvedContainerMax,
    shelfGapPx: resolvedShelfGap,
    surfaceProgression: resolvedSurfaceProgression,
  });
  const cssPath = path.join(outDir, 'system-tokens.css');
  fs.writeFileSync(cssPath, cssContent, 'utf8');

  const bp = {
    schemaVersion: 'designflow-system-blueprint-v1',
    profile,
    topic: resolvedTopic,
    polarity: resolvedPolarity,
    brandAccent: resolvedAccent,
    typographyPlan,
    whitespacePlan,
    designGrammarPromptBlock,
    tiers: {
      primitive: ['--p-neutral-*', '--p-brand-*', '--p-danger-*', '--p-space-1..8 (4px)', '--p-radius-sm..lg'],
      semantic: ['--bg-canvas', '--bg-surface', '--bg-elevated', '--ink-primary', '--ink-muted', '--border-subtle', '--action-primary', '--action-danger', '--focus-ring'],
      grammar: ['--font-display', '--font-body', '--font-ui', '--caption-align', '--section-pad-y', '--container-max', '--bg-band-1..N'],
      component: ['.btn (primary|secondary|ghost|danger × hover/active/focus-visible/disabled)', '.input (focus-visible|invalid|disabled)', '.card (unified --card-radius)', '.field (gap-inner < gap-outer)'],
    },
    cssPath,
  };
  const jsonPath = path.join(outDir, 'system-blueprint.json');
  fs.writeFileSync(jsonPath, JSON.stringify(bp, null, 2), 'utf8');

  const boardPath = path.join(outDir, 'system-blueprint-board.png');
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
    ${cssContent}
    * { box-sizing:border-box; }
    body { margin:0; padding:28px 34px; background:#0D1017; color:#F3F4F6; font-family:-apple-system, "Segoe UI", sans-serif; }
    .top { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:1px solid #262C38; padding-bottom:14px; margin-bottom:20px; }
    .tag { font-size:12px; letter-spacing:0.08em; color:#6EE7B7; font-weight:700; text-transform:uppercase; }
    h1 { margin:6px 0 0; font-size:23px; }
    .cols { display:grid; grid-template-columns:1fr 1fr; gap:18px; }
    .panel { background:#141821; border:1px solid #262C38; border-radius:10px; padding:18px; }
    .panel h2 { margin:0 0 12px; font-size:15px; color:#93C5FD; }
    .swatches { display:grid; grid-template-columns:repeat(4, 1fr); gap:8px; margin-bottom:14px; }
    .sw { border-radius:6px; padding:10px; font-family:Consolas, monospace; font-size:11px; border:1px solid rgba(255,255,255,0.12); }
    .preview-light { background:#f6f7f9; color:#16181d; border-radius:8px; padding:16px; display:flex; flex-direction:column; gap:12px; }
    .preview-dark { background:#0b0d12; color:#f4f5f8; border-radius:8px; padding:16px; border:1px solid #2b3242; display:flex; flex-direction:column; gap:12px; margin-top:12px; }
    .row { display:flex; gap:10px; flex-wrap:wrap; align-items:center; }
  </style></head><body>
    <div class="top">
      <div><div class="tag">DesignFlow v0.9.0 · 3-Tier Design System & Component State Blueprint (${escapeHtml(resolvedPolarity)})</div><h1>Primitive → Semantic → Component Tokens</h1></div>
      <div style="font-size:12px;color:#9CA3AF;">Accent: ${escapeHtml(resolvedAccent)} · Output: system-tokens.css</div>
    </div>
    <div class="cols">
      <div class="panel">
        <h2>Semantic Surface & Action Palette</h2>
        <div class="swatches">
          <div class="sw" style="background:#f6f7f9;color:#111;">--bg-canvas</div>
          <div class="sw" style="background:#ffffff;color:#111;">--bg-surface</div>
          <div class="sw" style="background:${escapeHtml(resolvedAccent)};color:#fff;">--action-primary</div>
          <div class="sw" style="background:#dc2626;color:#fff;">--action-danger</div>
        </div>
        <div class="preview-light">
          <strong style="font-size:14px;">Component Matrix (Light)</strong>
          <div class="row">
            <button class="btn btn-primary" type="button">Primary</button>
            <button class="btn" type="button">Secondary</button>
            <button class="btn btn-danger" type="button">삭제 (Danger)</button>
            <button class="btn btn-primary" type="button" disabled>Disabled</button>
          </div>
        </div>
      </div>
      <div class="panel">
        <h2>Dark Polarity Parity (Elevated Surfaces)</h2>
        <div class="swatches">
          <div class="sw" style="background:#0b0d12;color:#fff;">--bg-canvas</div>
          <div class="sw" style="background:#141821;color:#fff;">--bg-surface</div>
          <div class="sw" style="background:#1c222e;color:#fff;">--bg-elevated</div>
          <div class="sw" style="background:#60a5fa;color:#111;">--action-dark</div>
        </div>
        <div class="preview-dark" data-theme="dark">
          <strong style="font-size:14px;">Component Matrix (Dark Parity)</strong>
          <div class="row">
            <button class="btn btn-primary" type="button">Primary</button>
            <button class="btn" type="button">Secondary</button>
            <button class="btn btn-danger" type="button">삭제 (Danger)</button>
            <button class="btn btn-primary" type="button" disabled>Disabled</button>
          </div>
        </div>
      </div>
    </div>
  </body></html>`;
  runChromeScreenshotFromHtml(html, boardPath, { width: 1440, height: 820, virtualTimeMs: 1400 });
  console.log(`[SYSTEM-BLUEPRINT] polarity=${resolvedPolarity} | accent=${resolvedAccent} -> ${cssPath}`);
  console.log(JSON.stringify({ schemaVersion: bp.schemaVersion, jsonPath, cssPath, boardPath, blueprint: bp }, null, 2));
  return bp;
}

export async function runAuditSystem({
  targetArg,
  profile = 'task-tool',
  checkDark = false,
  strict = false,
  outDir,
  withStaticServer,
  withCdpPage,
  runChromeScreenshotFromHtml,
  fileToDataUri,
  escapeHtml,
  ensureDir,
}) {
  ensureDir(outDir);
  const desktopPng = path.join(outDir, 'desktop-system.png');
  const darkPng = path.join(outDir, 'dark-parity.png');

  const sysResult = await withStaticServer(targetArg, async (entryUrl) => {
    return await withCdpPage(entryUrl, async ({ send, evalJs, capturePng }) => {
      await capturePng(desktopPng);

      const lightAudit = await evalJs(`(() => {
        const isVisible = (el) => {
          if (!el) return false;
          if (el.closest('[hidden], dialog:not([open]), details:not([open]) > :not(summary)')) return false;
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
          const r = el.getBoundingClientRect();
          return r.width > 1 && r.height > 1;
        };
        const parseRgb = (cssColor) => {
          const m = (cssColor || '').match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
          if (!m) return null;
          const a = m[4] === undefined ? 1 : Number(m[4]);
          if (a < 0.08) return null;
          return [Number(m[1]), Number(m[2]), Number(m[3]), a];
        };
        const rgbDist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        const relLum = ([r, g, b]) => {
          const f = (c) => {
            const s = c / 255;
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          };
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        const contrastRatio = (fg, bg) => {
          const l1 = relLum(fg), l2 = relLum(bg);
          return Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
        };
        window.__dfContrast = { parseRgb, contrastRatio };

        // 1. 3-Tier Semantic Token Architecture & Input/Dark CSS scanning
        const PRIMITIVE_RE = /^--(p-|color-(?:blue|red|green|gray|grey|slate|zinc|neutral|amber|indigo|emerald)-\\d+|blue-|red-|gray-|grey-|slate-|hex-)/i;
        const SEMANTIC_RE = /^--(bg|surface|paper|canvas|ink|text|fg|border|line|action|accent|primary|secondary|danger|error|success|warn|focus|btn|card|input|modal|drawer|nav|space|gap|pad|radius|font|type|shadow|plumb|gain|loss|chart|muted|brand|section|container|caption|shelf)/i;
        let primitiveVarCount = 0;
        let semanticVarCount = 0;
        let chainedVarCount = 0;
        let primitiveUsages = 0;
        let semanticUsages = 0;
        let totalRules = 0;
        let hasInvalidCss = false;
        let hasDarkThemeCss = false;
        let hasDarkClassSelector = false;

        const scanRules = (rules, mediaText = '') => {
          if (!rules) return;
          if (/prefers-color-scheme\\s*:\\s*dark/i.test(mediaText)) hasDarkThemeCss = true;
          for (const rule of Array.from(rules)) {
            if (rule.type === 1) {
              totalRules++;
              const sel = (rule.selectorText || '').trim();
              if (/(\\[data-theme=["']?dark|\\.dark\\b|\\[data-surface=["']?dark)/i.test(sel)) {
                hasDarkThemeCss = true;
                if (/\\.dark\\b/.test(sel)) hasDarkClassSelector = true;
              }
              if (/(:invalid|\\[aria-invalid|\\.invalid\\b|\\.is-invalid\\b|\\.field-error\\b)/i.test(sel)) {
                hasInvalidCss = true;
              }
              const isRoot = /(^|,)\\s*(:root|html|\\[data-theme)\\b/i.test(sel);
              if (isRoot && rule.style) {
                for (const p of Array.from(rule.style)) {
                  if (!p || !p.startsWith('--')) continue;
                  const val = rule.style.getPropertyValue(p) || '';
                  if (val.includes('var(--')) chainedVarCount++;
                  if (PRIMITIVE_RE.test(p)) primitiveVarCount++;
                  else if (SEMANTIC_RE.test(p)) semanticVarCount++;
                }
              } else if (rule.style && rule.style.cssText) {
                const refs = rule.style.cssText.match(/var\\(--[a-z0-9_-]+/gi) || [];
                for (const r of refs) {
                  const name = r.slice(4);
                  if (PRIMITIVE_RE.test(name)) primitiveUsages++;
                  else semanticUsages++;
                }
              }
            } else if (rule.cssRules) {
              const mt = (rule.conditionText || (rule.media && rule.media.mediaText) || '');
              try { scanRules(rule.cssRules, mt); } catch {}
            }
          }
        };
        for (const sheet of Array.from(document.styleSheets || [])) {
          try { scanRules(sheet.cssRules, ''); } catch {}
        }

        // 2. Component Variant x State Matrix & Destructive Guard
        const primaryBtns = [];
        const destructiveBtns = [];
        const filledBgClusters = [];
        const PRIMARY_TXT_RE = /(저장|추가|생성|등록|시작|기록|예약|save|create|add|submit|reserve)/i;
        const DESTRUCTIVE_TXT_RE = /^(삭제|영구\\s*삭제|초기화|탈퇴|해지|폐기|전체\\s*삭제|delete|remove|destroy|reset\\s+all|wipe)$/i;
        let nonNavBtnCount = 0;

        document.querySelectorAll('button, a.btn, a.button, [role="button"], input[type="submit"]').forEach((el) => {
          if (!isVisible(el)) return;
          const label = (el.tagName === 'INPUT' ? (el.value || '') : (el.textContent || '')).replace(/\\s+/g, ' ').trim();
          const cs = getComputedStyle(el);
          const bg = parseRgb(cs.backgroundColor);
          if (!el.closest('header nav, .tabs, .mobile-tabbar, .bottom-nav')) {
            nonNavBtnCount++;
            if (bg && bg[3] > 0.7 && (bg[0] < 235 || bg[1] < 235 || bg[2] < 235)) {
              filledBgClusters.push(bg);
            }
          }
          if (bg && DESTRUCTIVE_TXT_RE.test(label) || el.matches('.btn-danger, .danger, [data-danger]')) {
            if (bg) destructiveBtns.push({ label, bg });
          } else if (bg && PRIMARY_TXT_RE.test(label)) {
            primaryBtns.push({ label, bg });
          }
        });

        let destructiveLooksLikePrimary = false;
        for (const d of destructiveBtns) {
          for (const p of primaryBtns) {
            if (d.bg[3] > 0.7 && p.bg[3] > 0.7 && rgbDist(d.bg, p.bg) < 20) {
              destructiveLooksLikePrimary = true;
            }
          }
        }
        let flatButtonVariants = false;
        if (nonNavBtnCount >= 4 && filledBgClusters.length === nonNavBtnCount) {
          const baseBg = filledBgClusters[0];
          if (filledBgClusters.every((b) => rgbDist(b, baseBg) < 12)) flatButtonVariants = true;
        }

        // Disabled state live check (existing disabled button or temporary cloned probe)
        let missingDisabledState = false;
        const probeBtn = document.querySelector('main button, button.pri, button.primary, button.btn, button');
        if (probeBtn && isVisible(probeBtn)) {
          const csEn = getComputedStyle(probeBtn);
          const existingDis = document.querySelector('button[disabled]');
          let csDis;
          let clone = null;
          if (existingDis && isVisible(existingDis)) {
            csDis = getComputedStyle(existingDis);
          } else {
            clone = probeBtn.cloneNode(true);
            clone.disabled = true;
            clone.setAttribute('aria-hidden', 'true');
            clone.style.position = 'fixed';
            clone.style.left = '-9999px';
            (probeBtn.parentElement || document.body).appendChild(clone);
            csDis = getComputedStyle(clone);
          }
          const disOp = parseFloat(csDis.opacity);
          const enOp = parseFloat(csEn.opacity);
          const sameOpacity = disOp >= Math.min(0.95, enOp) - 0.05;
          const sameBg = csDis.backgroundColor === csEn.backgroundColor;
          const sameCol = csDis.color === csEn.color;
          const sameFilter = csDis.filter === csEn.filter;
          const notAllowedCursor = csDis.cursor === 'not-allowed';
          if (sameOpacity && sameBg && sameCol && sameFilter && !notAllowedCursor) {
            missingDisabledState = true;
          }
          if (clone) clone.remove();
        }

        const visibleInputCount = Array.from(document.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]), select, textarea')).filter(isVisible).length;

        // 3. Gestalt Law of Proximity & Card Radius Consistency
        let proximityViolations = 0;
        const formGroups = [];
        document.querySelectorAll('label[for]').forEach((lbl) => {
          if (!isVisible(lbl)) return;
          const inp = document.getElementById(lbl.getAttribute('for'));
          if (!inp || !isVisible(inp)) return;
          const lr = lbl.getBoundingClientRect();
          const ir = inp.getBoundingClientRect();
          if (ir.top >= lr.bottom - 2 && Math.abs(ir.left - lr.left) < 120) {
            formGroups.push({ lr, ir });
          }
        });
        for (let i = 1; i < formGroups.length; i++) {
          const prev = formGroups[i - 1], cur = formGroups[i];
          const gapFromPrev = cur.lr.top - prev.ir.bottom;
          const gapToOwn = cur.ir.top - cur.lr.bottom;
          if (gapFromPrev >= 0 && gapToOwn > gapFromPrev + 4 && gapToOwn > 8) {
            proximityViolations++;
          }
        }

        let inconsistentCardRadius = false;
        const cardParentMap = new Map();
        document.querySelectorAll('.card, .panel, article').forEach((c) => {
          if (!isVisible(c) || !c.parentElement) return;
          const rad = parseFloat(getComputedStyle(c).borderTopLeftRadius) || 0;
          const arr = cardParentMap.get(c.parentElement) || [];
          arr.push(rad);
          cardParentMap.set(c.parentElement, arr);
        });
        for (const radii of cardParentMap.values()) {
          if (radii.length >= 3 && Math.max(...radii) - Math.min(...radii) > 8) {
            inconsistentCardRadius = true;
          }
        }

        // 4. Unprotected Text-on-Media Guard
        let unprotectedTextOnMediaCount = 0;
        const mediaRects = Array.from(document.querySelectorAll('img, video'))
          .filter((m) => isVisible(m) && parseFloat(getComputedStyle(m).opacity) > 0.4)
          .map((m) => ({ el: m, r: m.getBoundingClientRect() }))
          .filter(({ r }) => r.width >= 120 && r.height >= 90);
        if (mediaRects.length) {
          document.querySelectorAll('h1, h2, h3, p').forEach((txtEl) => {
            if (!isVisible(txtEl) || !(txtEl.textContent || '').trim()) return;
            const tr = txtEl.getBoundingClientRect();
            const tArea = Math.max(1, tr.width * tr.height);
            for (const m of mediaRects) {
              if (txtEl.contains(m.el) || m.el.contains(txtEl)) continue;
              const ix = Math.max(0, Math.min(tr.right, m.r.right) - Math.max(tr.left, m.r.left));
              const iy = Math.max(0, Math.min(tr.bottom, m.r.bottom) - Math.max(tr.top, m.r.top));
              if ((ix * iy) / tArea > 0.5) {
                let protectedTxt = false;
                let cur = txtEl;
                while (cur && cur !== document.body) {
                  const cs = getComputedStyle(cur);
                  const bg = parseRgb(cs.backgroundColor);
                  if ((bg && bg[3] >= 0.25) || (cs.backgroundImage && cs.backgroundImage !== 'none') || (cs.backdropFilter && cs.backdropFilter !== 'none') || (cs.textShadow && cs.textShadow !== 'none') || (cs.mixBlendMode && cs.mixBlendMode !== 'normal')) {
                    protectedTxt = true;
                    break;
                  }
                  if (cur.contains(m.el)) break;
                  cur = cur.parentElement;
                }
                if (!protectedTxt && m.el.parentElement) {
                  const scrim = Array.from(m.el.parentElement.children).some((sib) => {
                    if (sib === m.el || sib === txtEl || sib.contains(txtEl)) return false;
                    const cs = getComputedStyle(sib);
                    const bg = parseRgb(cs.backgroundColor);
                    const sr = sib.getBoundingClientRect();
                    return sr.width > 80 && sr.height > 80 && ((bg && bg[3] >= 0.2) || (cs.backgroundImage && cs.backgroundImage !== 'none'));
                  });
                  if (scrim) protectedTxt = true;
                }
                if (!protectedTxt) unprotectedTextOnMediaCount++;
              }
            }
          });
        }

        return {
          tokens: { primitiveVarCount, semanticVarCount, chainedVarCount, primitiveUsages, semanticUsages, totalRules },
          components: {
            destructiveLooksLikePrimary,
            flatButtonVariants,
            missingDisabledState,
            visibleInputCount,
            hasInvalidCss,
            proximityViolations,
            inconsistentCardRadius,
          },
          artSafety: { unprotectedTextOnMediaCount },
          hasDarkThemeCss,
          hasDarkClassSelector,
        };
      })()`);

      let polarityParity = {
        tested: false,
        hasDarkThemeCss: lightAudit.hasDarkThemeCss,
        darkBodyContrast: null,
        darkCardContrastMin: null,
        darkCardFailures: 0,
      };

      if (checkDark || lightAudit.hasDarkThemeCss) {
        polarityParity.tested = true;
        await send('Emulation.setEmulatedMedia', {
          features: [{ name: 'prefers-color-scheme', value: 'dark' }],
        });
        await evalJs(`(() => {
          window.__dfPrevTheme = document.documentElement.getAttribute('data-theme');
          window.__dfPrevHadDark = document.documentElement.classList.contains('dark');
          document.documentElement.setAttribute('data-theme', 'dark');
          if (${lightAudit.hasDarkClassSelector ? 'true' : 'false'}) document.documentElement.classList.add('dark');
          return true;
        })()`);
        await sleep(220);
        await capturePng(darkPng);

        const darkStats = await evalJs(`(() => {
          const { parseRgb, contrastRatio } = window.__dfContrast;
          const bodyBg = parseRgb(getComputedStyle(document.body).backgroundColor) || parseRgb(getComputedStyle(document.documentElement).backgroundColor) || [255, 255, 255, 1];
          const bodyFg = parseRgb(getComputedStyle(document.body).color) || [0, 0, 0, 1];
          const darkBodyContrast = contrastRatio(bodyFg, bodyBg);
          let darkCardContrastMin = null;
          let darkCardFailures = 0;
          document.querySelectorAll('.card, .panel, main section').forEach((c) => {
            const cs = getComputedStyle(c);
            const r = c.getBoundingClientRect();
            if (cs.display === 'none' || r.width < 40 || r.height < 30) return;
            const bg = parseRgb(cs.backgroundColor) || bodyBg;
            const fg = parseRgb(cs.color) || bodyFg;
            const cr = contrastRatio(fg, bg);
            if (darkCardContrastMin === null || cr < darkCardContrastMin) darkCardContrastMin = cr;
            if (cr < 4.0) darkCardFailures++;
          });
          return { darkBodyContrast, darkCardContrastMin, darkCardFailures };
        })()`);

        polarityParity = { ...polarityParity, ...darkStats };

        await evalJs(`(() => {
          if (window.__dfPrevTheme === null) document.documentElement.removeAttribute('data-theme');
          else document.documentElement.setAttribute('data-theme', window.__dfPrevTheme);
          if (!window.__dfPrevHadDark) document.documentElement.classList.remove('dark');
          return true;
        })()`);
        await send('Emulation.setEmulatedMedia', { features: [] });
      }

      return { ...lightAudit, polarityParity };
    }, { width: 1440, height: 900, timeoutMs: 45000, settleMs: 1100 });
  });

  const violations = [];
  const criticalViolations = [];
  let deductions = 0;
  const addViolation = (code, penalty, detail, isCritical = false) => {
    deductions += penalty;
    const item = { code, penalty, detail, severity: isCritical ? 'critical' : 'warning' };
    violations.push(item);
    if (isCritical) criticalViolations.push(item);
  };

  const { tokens, components, artSafety, polarityParity } = sysResult;
  if (tokens.semanticVarCount === 0 && tokens.totalRules >= 5) {
    addViolation('SYS_NO_SEMANTIC_TOKENS', 15, `0 semantic CSS tokens found across ${tokens.totalRules} CSS rules`, true);
  } else if (profile === 'task-tool' && tokens.semanticVarCount < 3 && tokens.totalRules >= 5) {
    addViolation('SYS_NO_SEMANTIC_TOKENS', 10, `Only ${tokens.semanticVarCount} semantic CSS token(s) found (< 3 minimum)`, false);
  }
  if (tokens.primitiveUsages >= 6 && tokens.primitiveUsages > tokens.semanticUsages) {
    addViolation('SYS_PRIMITIVE_LEAK_TO_COMPONENTS', 8, `Primitive palette tokens referenced ${tokens.primitiveUsages}x vs semantic ${tokens.semanticUsages}x`, false);
  }

  if (components.destructiveLooksLikePrimary) {
    addViolation('SYS_DESTRUCTIVE_LOOKS_LIKE_PRIMARY', 15, 'Destructive button shares identical filled color with Primary CTA', true);
  }
  if (components.flatButtonVariants) {
    addViolation('SYS_FLAT_BUTTON_VARIANTS', 10, '4+ non-nav buttons share identical filled styling without variant hierarchy', false);
  }
  if (profile === 'task-tool' && components.missingDisabledState) {
    addViolation('SYS_MISSING_DISABLED_STATE', 10, 'button:disabled shows no visual opacity/color/cursor differentiation', false);
  }
  if (profile === 'task-tool' && components.visibleInputCount >= 2 && !components.hasInvalidCss) {
    addViolation('SYS_MISSING_INPUT_ERROR_STATE', 8, `${components.visibleInputCount} visible inputs lack :invalid / [aria-invalid] error styling`, false);
  }
  if (components.proximityViolations > 0) {
    addViolation('SYS_PROXIMITY_LAW_VIOLATION', 10, `${components.proximityViolations} form label(s) sit closer to prior field than their own input`, false);
  }
  if (components.inconsistentCardRadius) {
    addViolation('SYS_INCONSISTENT_CARD_RADIUS', 8, 'Sibling cards under same container vary border-radius by > 8px', false);
  }
  if (artSafety.unprotectedTextOnMediaCount > 0) {
    addViolation('ART_TEXT_ON_MEDIA_UNPROTECTED', 10, `${artSafety.unprotectedTextOnMediaCount} text block(s) overlap raw media without scrim, backdrop, or shadow`, false);
  }
  if (polarityParity.tested && ((polarityParity.darkBodyContrast !== null && polarityParity.darkBodyContrast < 4.2) || polarityParity.darkCardFailures > 0)) {
    addViolation('SYS_DARK_MODE_CONTRAST_COLLAPSE', 20, `Dark mode contrast collapsed (body=${polarityParity.darkBodyContrast}:1, cardFailures=${polarityParity.darkCardFailures})`, true);
  }

  const rSystem = Math.max(0, Math.min(100, 100 - deductions));
  const systemPass = rSystem >= 85 && criticalViolations.length === 0;
  const targetLabel = path.basename(path.resolve(targetArg));
  const redesignBrief = buildRedesignBrief({ auditType: 'system', targetLabel, profile, violations });

  const badgeHtml = violations.length
    ? violations.map((v) => `<div class="v ${v.severity}"><b>${escapeHtml(v.code)} (-${v.penalty})</b><span>${escapeHtml(v.detail)}</span></div>`).join('')
    : '<div class="v ok"><b>ALL DESIGN SYSTEM, COMPONENT & POLARITY GATES PASSED</b><span>Semantic tokens, variant hierarchy, proximity law & polarity contrast verified</span></div>';

  const hypoHtml = redesignBrief.hypotheses.length
    ? redesignBrief.hypotheses
        .map((h) => `<div class="h"><b>가설 ${escapeHtml(h.slot)} · ${escapeHtml(h.code)}</b><span>${escapeHtml(h.hypothesis)}</span></div>`)
        .join('')
    : '<div class="h"><b>상태 양호</b><span>토큰 계층·컴포넌트 변형·근접성 규칙이 일관되게 유지되고 있습니다.</span></div>';

  const viewsHtml = polarityParity.tested && fs.existsSync(darkPng)
    ? `<div class="views two"><div class="shot"><img src="${fileToDataUri(desktopPng)}" /><div class="cap">LIGHT / DEFAULT 1440×900</div></div><div class="shot"><img src="${fileToDataUri(darkPng)}" /><div class="cap">DARK POLARITY (${polarityParity.darkBodyContrast}:1)</div></div></div>`
    : `<div class="views one"><div class="shot"><img src="${fileToDataUri(desktopPng)}" /><div class="cap">SYSTEM OVERVIEW 1440×900</div></div></div>`;

  const sheetPath = path.join(outDir, 'system-audit-sheet.png');
  const sheetHtml = `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
    * { box-sizing:border-box; }
    body { margin:0; padding:24px 28px; background:#0D1017; color:#F3F4F6; font-family:-apple-system, "Segoe UI", sans-serif; }
    .hdr { display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #262C38; padding-bottom:12px; margin-bottom:16px; }
    .score { font-family:Consolas, monospace; font-size:18px; font-weight:700; color:${systemPass ? '#34D399' : '#F87171'}; }
    .metrics { display:grid; grid-template-columns:repeat(6, 1fr); gap:10px; margin-bottom:14px; }
    .m { background:#141821; border:1px solid #262C38; border-radius:7px; padding:10px 12px; }
    .ml { font-size:11px; color:#9CA3AF; }
    .mv { font-size:16px; font-weight:700; margin-top:3px; font-family:Consolas, monospace; }
    .views.two { display:grid; grid-template-columns:1fr 1fr; gap:14px; margin-bottom:14px; }
    .views.one { display:grid; grid-template-columns:1fr; margin-bottom:14px; }
    .shot { background:#141821; border:1px solid #262C38; border-radius:8px; padding:9px; }
    .shot img { width:100%; max-height:360px; object-fit:contain; display:block; border-radius:4px; background:#0B0E14; }
    .cap { margin-top:5px; font-size:11px; color:#9CA3AF; font-family:Consolas, monospace; }
    .bottom { display:grid; grid-template-columns:1.1fr 0.9fr; gap:14px; align-items:start; }
    .vlist { display:flex; flex-direction:column; gap:7px; }
    .v { padding:8px 11px; border-radius:7px; border:1px solid #374151; background:#141821; font-size:12px; display:flex; flex-direction:column; gap:2px; }
    .v.critical { border-color:#EF4444; background:#231318; }
    .v.warning { border-color:#F59E0B; background:#211B11; }
    .v.ok { border-color:#10B981; background:#10221C; }
    .v b, .h b { font-family:Consolas, monospace; color:#F9FAFB; font-size:12px; }
    .v span, .h span { color:#D1D5DB; font-size:12px; line-height:1.42; }
    .brief { background:#111726; border:1px solid #293548; border-radius:8px; padding:12px; display:flex; flex-direction:column; gap:8px; }
    .brief-title { font-size:11px; letter-spacing:0.06em; color:#6EE7B7; font-weight:700; }
    .h { display:flex; flex-direction:column; gap:2px; padding-top:4px; border-top:1px solid #1E293B; }
    .task { font-size:12px; color:#93C5FD; border-top:1px solid #1E293B; padding-top:6px; }
  </style></head><body>
    <div class="hdr">
      <div><div style="font-size:12px;color:#9CA3AF;">DESIGNFLOW v0.9.0 · CDP 3-TIER DESIGN SYSTEM, COMPONENT MATRIX & POLARITY AUDIT (${escapeHtml(profile)})</div><div style="font-size:15px;font-weight:600;margin-top:3px;">${escapeHtml(targetLabel)}</div></div>
      <div class="score">systemPass=${systemPass} · R_sys=${rSystem}/100</div>
    </div>
    <div class="metrics">
      <div class="m"><div class="ml">Semantic / Prim Vars</div><div class="mv">${tokens.semanticVarCount} / ${tokens.primitiveVarCount}</div></div>
      <div class="m"><div class="ml">Disabled State</div><div class="mv">${components.missingDisabledState ? 'NONE' : 'OK'}</div></div>
      <div class="m"><div class="ml">Danger Isolation</div><div class="mv">${components.destructiveLooksLikePrimary ? 'CLASH' : 'OK'}</div></div>
      <div class="m"><div class="ml">Proximity Errors</div><div class="mv">${components.proximityViolations}</div></div>
      <div class="m"><div class="ml">Media Contrast Miss</div><div class="mv">${artSafety.unprotectedTextOnMediaCount}</div></div>
      <div class="m"><div class="ml">Dark Parity</div><div class="mv">${polarityParity.tested ? `${polarityParity.darkBodyContrast}:1` : 'N/A'}</div></div>
    </div>
    ${viewsHtml}
    <div class="bottom">
      <div class="vlist">${badgeHtml}</div>
      <div class="brief">
        <div class="brief-title">ANMOK TOP-2 REDESIGN HYPOTHESES</div>
        ${hypoHtml}
        <div class="task"><b>검증 과제:</b> ${escapeHtml(redesignBrief.verificationTask)}</div>
      </div>
    </div>
  </body></html>`;
  runChromeScreenshotFromHtml(sheetHtml, sheetPath, { width: 1560, height: 1000, virtualTimeMs: 1800 });

  const report = {
    schemaVersion: 'designflow-system-audit-v1',
    target: targetArg,
    profile,
    systemPass,
    rSystem,
    ...sysResult,
    violations,
    criticalViolations,
    redesignBrief,
    paths: {
      desktopPng,
      ...(polarityParity.tested ? { darkPng } : {}),
      sheetPath,
    },
  };
  const outJson = path.join(outDir, 'system-audit.json');
  fs.writeFileSync(outJson, JSON.stringify(report, null, 2), 'utf8');
  console.log(`[AUDIT-SYS] systemPass=${systemPass} | R_sys=${rSystem}/100 | SemVars=${tokens.semanticVarCount} | Disabled=${components.missingDisabledState ? 'MISSING' : 'OK'} | Dark=${polarityParity.tested ? `${polarityParity.darkBodyContrast}:1` : 'N/A'} -> ${sheetPath}`);
  console.log(JSON.stringify(report, null, 2));

  if (strict && !systemPass) {
    process.exit(1);
  }
  return report;
}
