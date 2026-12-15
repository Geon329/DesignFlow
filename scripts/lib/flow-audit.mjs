import fs from 'node:fs';
import path from 'node:path';
import { buildRedesignBrief } from './hypotheses.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseFlowStepsInput(stepsRaw) {
  if (!stepsRaw) return [];
  const trimmed = String(stepsRaw).trim();
  const maybePath = path.resolve(trimmed);
  if (fs.existsSync(maybePath) && fs.statSync(maybePath).isFile()) {
    const parsed = JSON.parse(fs.readFileSync(maybePath, 'utf8'));
    if (Array.isArray(parsed)) return parsed;
    if (Array.isArray(parsed?.scenarioTemplate?.steps)) return parsed.scenarioTemplate.steps;
    if (Array.isArray(parsed?.steps)) return parsed.steps;
  }
  return trimmed
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((title) => ({ title }));
}

function classifyStepKind(title = '', idx = 0, total = 1) {
  if (idx === 0 && /(진입|열기|랜딩|홈|start|open|entry|land)/i.test(title)) return 'entry';
  if (/(입력|작성|선택|필터|검색|type|fill|input|search|filter|select)/i.test(title)) return 'input';
  if (/(저장|등록|제출|완료|확인|예약|submit|save|commit|create|apply)/i.test(title)) return 'commit';
  if (/(닫기|취소|되돌|복원|뒤로|undo|back|close|cancel|escape|recover)/i.test(title)) return 'recover';
  return idx === total - 1 ? 'commit' : 'navigate';
}

export async function runFlowBlueprint({
  intent = 'Multi-step core user task',
  stepsRaw = '',
  profile = 'task-tool',
  outDir,
  runChromeScreenshotFromHtml,
  escapeHtml,
  ensureDir,
}) {
  ensureDir(outDir);
  const rawList = parseFlowStepsInput(stepsRaw);
  if (!rawList.length) {
    throw new Error('Usage: --flow-blueprint --steps <csvOrJsonFile> [--profile task-tool|narrative-funnel] [--intent <text>] --out <dir>');
  }

  const maxStepBudget = profile === 'narrative-funnel' ? 4 : 5;
  const normalizedSteps = rawList.map((raw, idx) => {
    const title = typeof raw === 'string' ? raw : (raw.title || raw.label || `Step ${idx + 1}`);
    const kind = raw.kind || classifyStepKind(title, idx, rawList.length);
    const action = raw.action || (kind === 'input' ? 'type' : kind === 'recover' ? 'key' : 'click');
    return {
      step: idx + 1,
      title,
      kind,
      action,
      selector: raw.selector || null,
      text: raw.text || null,
      value: raw.value || null,
      key: raw.key || (action === 'key' ? 'Escape' : null),
      expect: raw.expect || null,
    };
  });

  const exceedsStepBudget = normalizedSteps.length > maxStepBudget + 1;
  const blueprint = {
    schemaVersion: 'designflow-flow-blueprint-v1',
    profile,
    intent,
    budgets: {
      maxStepBudget,
      maxFittsId: 6.2,
      forbidDeadClicks: true,
      wayfindingRequired: profile === 'task-tool',
      preserveFilterAndScrollOnBack: true,
    },
    exceedsStepBudget,
    steps: normalizedSteps,
    scenarioTemplate: {
      intent,
      steps: normalizedSteps.map((s) => ({
        action: s.action,
        ...(s.selector ? { selector: s.selector } : {}),
        ...(s.text ? { text: s.text } : {}),
        ...(s.value ? { value: s.value } : {}),
        ...(s.key ? { key: s.key } : {}),
        ...(s.expect ? { expect: s.expect } : {}),
        title: s.title,
      })),
    },
  };

  const jsonPath = path.join(outDir, 'flow-blueprint.json');
  fs.writeFileSync(jsonPath, JSON.stringify(blueprint, null, 2), 'utf8');

  const boardPath = path.join(outDir, 'flow-blueprint-board.png');
  const cardsHtml = normalizedSteps
    .map(
      (s) => `<div class="step">
        <div class="num">0${s.step} · ${escapeHtml(s.kind.toUpperCase())}</div>
        <div class="title">${escapeHtml(s.title)}</div>
        <div class="meta">action: ${escapeHtml(s.action)}${s.selector ? ` · ${escapeHtml(s.selector)}` : ''}</div>
      </div>`
    )
    .join('');

  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
    * { box-sizing:border-box; }
    body { margin:0; padding:32px 36px; background:#0D1017; color:#F3F4F6; font-family:-apple-system, "Segoe UI", sans-serif; }
    .top { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:1px solid #262C38; padding-bottom:14px; margin-bottom:24px; }
    .tag { font-size:12px; letter-spacing:0.08em; color:#6EE7B7; font-weight:700; text-transform:uppercase; }
    h1 { margin:6px 0 0; font-size:24px; }
    .meta-bar { display:flex; gap:10px; font-size:12px; color:#9CA3AF; }
    .meta-bar span { background:#161B24; border:1px solid #283040; padding:5px 10px; border-radius:6px; }
    .flow { display:grid; grid-template-columns:repeat(${Math.min(5, Math.max(1, normalizedSteps.length))}, minmax(0, 1fr)); gap:14px; }
    .step { background:#141821; border:1px solid #2A3344; border-radius:10px; padding:16px; display:flex; flex-direction:column; gap:8px; }
    .num { font-family:Consolas, monospace; font-size:11px; color:#93C5FD; font-weight:700; }
    .title { font-size:15px; font-weight:600; color:#F9FAFB; line-height:1.4; }
    .meta { font-family:Consolas, monospace; font-size:11px; color:#9CA3AF; }
    .foot { margin-top:24px; border-top:1px solid #262C38; padding-top:12px; display:flex; justify-content:space-between; font-size:12px; color:#9CA3AF; }
  </style></head><body>
    <div class="top">
      <div><div class="tag">DesignFlow v0.9.0 · Multi-Step User Flow Blueprint (${escapeHtml(profile)})</div><h1>${escapeHtml(intent)}</h1></div>
      <div class="meta-bar">
        <span>Steps: ${normalizedSteps.length} / Budget ${maxStepBudget}</span>
        <span>Max Fitts ID: 6.2</span>
        <span>Dead Clicks: 0 Allowed</span>
      </div>
    </div>
    <div class="flow">${cardsHtml}</div>
    <div class="foot">
      <span>Contracts: Wayfinding Active State · Back/Dismiss Context Restore · Non-Empty DOM Recovery</span>
      <span>Output: flow-blueprint.json</span>
    </div>
  </body></html>`;
  runChromeScreenshotFromHtml(html, boardPath, { width: 1440, height: 720, virtualTimeMs: 1400 });
  console.log(`[FLOW-BLUEPRINT] steps=${normalizedSteps.length}/${maxStepBudget} | exceedsBudget=${exceedsStepBudget} -> ${boardPath}`);
  console.log(JSON.stringify({ schemaVersion: blueprint.schemaVersion, jsonPath, boardPath, blueprint }, null, 2));
  return blueprint;
}

export async function runAuditFlow({
  targetArg,
  flowArg = null,
  profile = 'task-tool',
  archetype = null,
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
  const effectiveArchetype = archetype || (profile === 'narrative-funnel' ? 'portfolio-immersion' : 'task-tool');
  let scenarioSteps = null;
  let scenarioIntent = 'Exploratory Multi-Step User Journey';
  if (flowArg) {
    const flowPath = path.resolve(flowArg);
    if (!fs.existsSync(flowPath)) throw new Error(`Flow scenario file not found: ${flowArg}`);
    const parsed = JSON.parse(fs.readFileSync(flowPath, 'utf8'));
    scenarioIntent = parsed.intent || scenarioIntent;
    scenarioSteps = Array.isArray(parsed)
      ? parsed
      : (parsed?.scenarioTemplate?.steps || parsed?.steps || []);
    if (!Array.isArray(scenarioSteps) || !scenarioSteps.length) {
      throw new Error(`No executable steps found in flow scenario: ${flowArg}`);
    }
  }

  const flowResult = await withStaticServer(targetArg, async (entryUrl) => {
    return await withCdpPage(entryUrl, async ({ send, evalJs, capturePng }) => {
      // Helpers installed in page context
      await evalJs(`(() => {
        window.__dfSnap = () => {
          const openDialogs = Array.from(document.querySelectorAll('dialog[open], [role="dialog"], [data-drawer], .modal.open, .drawer.open')).filter((el) => {
            if (el.tagName === 'DIALOG' && !el.hasAttribute('open')) return false;
            const cs = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0 && r.width > 30 && r.height > 30;
          }).length;
          const textSig = (document.body.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 700);
          const classSig = Array.from(document.querySelectorAll('main, header, nav, section, article, [role="tabpanel"], dialog, [data-drawer], details, body > div'))
            .slice(0, 35)
            .map((el) => (el.id || el.tagName) + ':' + (el.className || '') + ':' + (el.hasAttribute('hidden') ? 'H' : 'V') + ':' + (el.hasAttribute('open') ? 'O' : 'C'))
            .join('|');
          const ariaSig = Array.from(document.querySelectorAll('[aria-current], [aria-selected], [aria-expanded], [aria-pressed], input, select'))
            .slice(0, 25)
            .map((el) => (el.id || el.tagName) + '=' + (el.value ?? '') + ':' + (el.getAttribute('aria-current') || el.getAttribute('aria-selected') || el.getAttribute('aria-expanded') || el.getAttribute('aria-pressed') || ''))
            .join('|');
          return {
            url: location.href,
            scrollY: Math.round(window.scrollY || 0),
            textSig,
            classSig,
            ariaSig,
            openDialogCount: openDialogs,
            textLen: (document.body.innerText || '').trim().length,
          };
        };
        window.__dfIsVis = (el) => {
          if (!el) return false;
          if (el.closest('[hidden], dialog:not([open]), details:not([open]) > :not(summary)')) return false;
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
          const r = el.getBoundingClientRect();
          return r.width > 2 && r.height > 2;
        };
        return true;
      })()`);

      // 1. Wayfinding check on initial page + L1 alien dashboard widget check (for portfolio-immersion)
      const wayfinding = await evalJs(`(() => {
        const navItems = Array.from(document.querySelectorAll('header nav a, header nav button, header [role="tab"], .tabs .tab, .top nav a')).filter((el) => window.__dfIsVis(el));
        if (navItems.length < 3) return { applicable: false, navCount: navItems.length, hasActive: true };
        const sigs = navItems.map((el) => {
          const cs = getComputedStyle(el);
          const hasAttr = Boolean(
            el.getAttribute('aria-current') ||
            el.getAttribute('aria-selected') === 'true' ||
            el.getAttribute('aria-pressed') === 'true' ||
            /\\b(active|is-active|current|selected)\\b/i.test(el.className || '')
          );
          return {
            hasAttr,
            style: [cs.color, cs.backgroundColor, cs.borderBottomColor, cs.fontWeight].join('|'),
          };
        });
        const attrActive = sigs.some((s) => s.hasAttr);
        const styleCounts = new Map();
        sigs.forEach((s) => styleCounts.set(s.style, (styleCounts.get(s.style) || 0) + 1));
        const styleActive = styleCounts.size >= 2;
        return { applicable: true, navCount: navItems.length, hasActive: attrActive || styleActive };
      })()`);

      const alienDashboardWidgets = effectiveArchetype === 'portfolio-immersion'
        ? await evalJs(`(() => {
            const bad = [];
            document.querySelectorAll('main table, main .stat-row, main [data-kpi], main input[type="range"], main input[type="search"]').forEach((el) => {
              if (el.closest('dialog, [hidden], [data-drawer]')) return;
              if (window.__dfIsVis(el)) bad.push(el.tagName + '.' + (el.className || ''));
            });
            return bad;
          })()`)
        : [];

      const executedSteps = [];
      let prevX = 720;
      let prevY = 450;
      let maxFittsId = 0;
      let deadClickCount = 0;
      let stepFailureCount = 0;
      let brokenBackCount = 0;
      let preOverlayScrollY = null;
      let maxScrollReturnDeltaPx = 0;
      let preOverlayAnchorText = null;
      let anchorChecksTotal = 0;
      let anchorChecksPassed = 0;

      const captureStepShot = async (idx) => {
        if (idx >= 5) return null;
        const p = path.join(outDir, `step-${idx + 1}.png`);
        await capturePng(p);
        return p;
      };

      const checkExpect = async (expectObj) => {
        if (!expectObj) return { ok: true, reason: null };
        return await evalJs(`(() => {
          const exp = ${JSON.stringify(expectObj)};
          if (exp.selectorVisible) {
            const el = document.querySelector(exp.selectorVisible);
            if (!el || !window.__dfIsVis(el)) return { ok: false, reason: 'Selector not visible: ' + exp.selectorVisible };
          }
          if (exp.textIncludes) {
            const txt = (document.body.innerText || '');
            if (!txt.includes(exp.textIncludes)) return { ok: false, reason: 'Missing expected text: ' + exp.textIncludes };
          }
          if (exp.urlIncludes) {
            if (!location.href.includes(exp.urlIncludes)) return { ok: false, reason: 'URL missing: ' + exp.urlIncludes };
          }
          return { ok: true, reason: null };
        })()`);
      };

      const runSingleAction = async (stepSpec, idx) => {
        const action = stepSpec.action || 'click';
        const label = stepSpec.title || stepSpec.text || stepSpec.selector || action;
        const before = await evalJs('window.__dfSnap()');

        if (action === 'scroll') {
          const scrollPct = typeof stepSpec.scrollPct === 'number' ? stepSpec.scrollPct : null;
          const scrollYVal = typeof stepSpec.scrollY === 'number' ? stepSpec.scrollY : null;
          await evalJs(`(() => {
            const docH = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
            const vh = window.innerHeight || 900;
            const maxS = Math.max(0, docH - vh);
            const sy = ${scrollYVal !== null ? scrollYVal : `Math.round(maxS * ${scrollPct ?? 0.35})`};
            window.scrollTo({ top: sy, left: 0, behavior: 'instant' });
            if (typeof window.__ceilingUpdateScrollMotion === 'function') window.__ceilingUpdateScrollMotion(sy);
            return Math.round(window.scrollY || 0);
          })()`);
          await sleep(280);
          const expRes = await checkExpect(stepSpec.expect);
          if (!expRes.ok) stepFailureCount++;
          const shotPath = await captureStepShot(idx);
          executedSteps.push({
            step: idx + 1,
            label,
            action,
            status: expRes.ok ? 'pass' : 'fail',
            detail: expRes.reason,
            deadClick: false,
            fittsId: 0,
            shotPath,
          });
          return;
        }

        if (action === 'wait') {
          await sleep(Math.min(3000, Math.max(80, Number(stepSpec.ms) || 350)));
          const expRes = await checkExpect(stepSpec.expect);
          if (!expRes.ok) stepFailureCount++;
          const shotPath = await captureStepShot(idx);
          executedSteps.push({
            step: idx + 1,
            label,
            action,
            status: expRes.ok ? 'pass' : 'fail',
            detail: expRes.reason,
            deadClick: false,
            fittsId: 0,
            shotPath,
          });
          return;
        }

        if (action === 'back') {
          await evalJs('(() => { window.history.back(); return true; })()');
          await sleep(320);
          const after = await evalJs('window.__dfSnap()');
          const restored = after.textLen > 0;
          if (!restored) brokenBackCount++;
          const shotPath = await captureStepShot(idx);
          executedSteps.push({
            step: idx + 1,
            label,
            action,
            status: restored ? 'pass' : 'fail',
            deadClick: false,
            fittsId: 0,
            shotPath,
          });
          return;
        }

        if (action === 'key') {
          const keyName = stepSpec.key || 'Escape';
          const vk = keyName === 'Escape' ? 27 : keyName === 'Enter' ? 13 : 9;
          await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: keyName, code: keyName, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
          await send('Input.dispatchKeyEvent', { type: 'keyUp', key: keyName, code: keyName, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
          await sleep(260);
          const after = await evalJs('window.__dfSnap()');
          const expRes = await checkExpect(stepSpec.expect);
          const ok = expRes.ok && (after.textLen > 0);
          if (keyName === 'Escape' && before.openDialogCount > 0 && after.openDialogCount >= before.openDialogCount) {
            brokenBackCount++;
          }
          if (before.openDialogCount > 0 && after.openDialogCount === 0 && preOverlayScrollY !== null) {
            const delta = Math.abs(after.scrollY - preOverlayScrollY);
            if (delta > maxScrollReturnDeltaPx) maxScrollReturnDeltaPx = delta;
            preOverlayScrollY = null;
          }
          if (!ok) stepFailureCount++;
          const shotPath = await captureStepShot(idx);
          executedSteps.push({
            step: idx + 1,
            label,
            action,
            status: ok ? 'pass' : 'fail',
            detail: expRes.reason,
            deadClick: false,
            fittsId: 0,
            shotPath,
          });
          return;
        }

        // Locate target for click / type / select
        const located = await evalJs(`(() => {
          const spec = ${JSON.stringify({ selector: stepSpec.selector || null, text: stepSpec.text || null, beforeOpenDialogs: before.openDialogCount || 0 })};
          let el = null;
          if (spec.selector) {
            const cands = Array.from(document.querySelectorAll(spec.selector));
            el = cands.find((c) => window.__dfIsVis(c)) || cands[0] || null;
          }
          if (!el && spec.text) {
            const normText = spec.text.replace(/\\s+/g, ' ').trim();
            const cands = Array.from(document.querySelectorAll('button, a, [role="button"], [role="tab"], summary, input, label')).filter((c) => window.__dfIsVis(c));
            el = cands.find((c) => ((c.textContent || c.getAttribute('placeholder') || c.getAttribute('aria-label') || '').replace(/\\s+/g, ' ').trim().includes(normText))) || null;
          }
          if (!el) return { found: false };
          if (spec.beforeOpenDialogs === 0) {
            el.scrollIntoView({ block: 'center', behavior: 'instant' });
          }
          const r = el.getBoundingClientRect();
          const anchorScope = el.closest('article, figure, [data-work-card], #selected-works');
          const headingNear = anchorScope ? anchorScope.querySelector('h2, h3, .work-title, [data-work-title]') : null;
          return {
            found: true,
            tag: el.tagName,
            type: el.getAttribute('type') || '',
            scrollBeforeClick: Math.round(window.scrollY || 0),
            anchorText: headingNear ? (headingNear.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 40) : null,
            cx: Math.round(r.left + r.width * 0.5),
            cy: Math.round(r.top + r.height * 0.5),
            w: Math.round(r.width),
            h: Math.round(r.height),
          };
        })()`);

        if (!located.found) {
          stepFailureCount++;
          executedSteps.push({
            step: idx + 1,
            label,
            action,
            status: 'fail',
            detail: `Target not found (${stepSpec.selector || stepSpec.text})`,
            deadClick: false,
            fittsId: 0,
            shotPath: null,
          });
          return;
        }

        const dist = Math.hypot(located.cx - prevX, located.cy - prevY);
        const effW = Math.max(12, Math.min(located.w, located.h));
        const fittsId = Number(Math.log2(dist / effW + 1).toFixed(2));
        if (fittsId > maxFittsId) maxFittsId = fittsId;
        prevX = located.cx;
        prevY = located.cy;

        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: located.cx, y: located.cy, button: 'none' });
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: located.cx, y: located.cy, button: 'left', clickCount: 1 });
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: located.cx, y: located.cy, button: 'left', clickCount: 1 });

        if (action === 'type' && stepSpec.value !== undefined && stepSpec.value !== null) {
          await sleep(80);
          await send('Input.insertText', { text: String(stepSpec.value) });
        }
        await sleep(320);

        const after = await evalJs('window.__dfSnap()');
        if (before.openDialogCount === 0 && after.openDialogCount > 0) {
          preOverlayScrollY = located.scrollBeforeClick ?? before.scrollY;
          preOverlayAnchorText = located.anchorText || null;
          if (preOverlayAnchorText && preOverlayAnchorText.length >= 2) {
            anchorChecksTotal++;
            const anchorHit = await evalJs(`(() => {
              const dlg = Array.from(document.querySelectorAll('dialog[open], [role="dialog"], [data-drawer]')).find((d) => window.__dfIsVis(d));
              if (!dlg) return false;
              const needle = ${JSON.stringify(preOverlayAnchorText.split(/\\s+/).filter((w) => w.length >= 2)[0] || '')};
              if (!needle) return true;
              return (dlg.innerText || '').includes(needle);
            })()`);
            if (anchorHit) anchorChecksPassed++;
          }
        } else if (before.openDialogCount > 0 && after.openDialogCount === 0 && preOverlayScrollY !== null) {
          const delta = Math.abs(after.scrollY - preOverlayScrollY);
          if (delta > maxScrollReturnDeltaPx) maxScrollReturnDeltaPx = delta;
          preOverlayScrollY = null;
          preOverlayAnchorText = null;
        }
        const responseObserved =
          after.url !== before.url ||
          Math.abs(after.scrollY - before.scrollY) > 8 ||
          after.textSig !== before.textSig ||
          after.classSig !== before.classSig ||
          after.ariaSig !== before.ariaSig ||
          after.openDialogCount !== before.openDialogCount;

        const isDeadClick = action === 'click' && !stepSpec.allowNoOp && !responseObserved;
        if (isDeadClick) deadClickCount++;

        const expRes = await checkExpect(stepSpec.expect);
        if (!expRes.ok) stepFailureCount++;

        const shotPath = await captureStepShot(idx);
        executedSteps.push({
          step: idx + 1,
          label,
          action,
          status: !isDeadClick && expRes.ok ? 'pass' : 'fail',
          detail: isDeadClick ? 'Click produced zero observable URL/scroll/DOM/dialog state change' : expRes.reason,
          deadClick: isDeadClick,
          fittsId,
          shotPath,
        });
      };

      if (scenarioSteps) {
        for (let i = 0; i < scenarioSteps.length; i++) {
          await runSingleAction(scenarioSteps[i], i);
        }
      } else {
        // Auto-Discovery Exploratory Flow: 1. Nav/tab transition -> 2. Primary/Interactive trigger -> 3. Back/Escape recovery
        const autoTargets = await evalJs(`(() => {
          const isExternal = (el) => {
            if (el.tagName !== 'A') return false;
            const href = el.getAttribute('href') || '';
            if (!href) return false;
            if (el.getAttribute('target') === '_blank') return true;
            return /^https?:\\/\\//i.test(href) && !href.startsWith(location.origin);
          };
          const navLinks = Array.from(document.querySelectorAll('header nav a, header nav button, header [role="tab"], .tabs a, .tabs button')).filter((el) => {
            if (!window.__dfIsVis(el) || isExternal(el)) return false;
            if (el.matches('.nav-brand, .brand, .logo, [aria-label*="home" i]')) return false;
            const href = (el.getAttribute('href') || '').trim();
            if (href === '#' || href === '#top') return false;
            if (href.startsWith('#')) {
              const target = document.getElementById(href.slice(1));
              if (target && Math.abs(target.getBoundingClientRect().top) < 120) return false;
            }
            const active = Boolean(el.getAttribute('aria-current') || el.getAttribute('aria-selected') === 'true' || /\\b(active|is-active|current|selected)\\b/i.test(el.className || ''));
            return !active;
          });
          const primaryCtrls = Array.from(document.querySelectorAll('[data-open-dialog], [data-open-drawer], button.pri, button.primary, .btn-primary, details > summary, main button')).filter((el) => {
            if (!window.__dfIsVis(el) || isExternal(el)) return false;
            const txt = (el.textContent || '').trim();
            return !/(로그아웃|logout|닫기|close)/i.test(txt);
          });
          const navSel = navLinks[0] ? (navLinks[0].id ? '#' + navLinks[0].id : null) : null;
          const navText = navLinks[0] ? (navLinks[0].textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 24) : null;
          const priSel = primaryCtrls[0] ? (primaryCtrls[0].id ? '#' + primaryCtrls[0].id : null) : null;
          const priText = primaryCtrls[0] ? (primaryCtrls[0].textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 24) : null;
          return { navSel, navText, priSel, priText };
        })()`);

        let stepIdx = 0;
        const startSnap = await evalJs('window.__dfSnap()');
        const initialShot = await captureStepShot(stepIdx++);
        executedSteps.push({
          step: 1,
          label: '초기 화면 진입 (Landing)',
          action: 'entry',
          status: startSnap.textLen > 0 ? 'pass' : 'fail',
          deadClick: false,
          fittsId: 0,
          shotPath: initialShot,
        });

        if (autoTargets.navSel || autoTargets.navText) {
          await runSingleAction({
            action: 'click',
            selector: autoTargets.navSel,
            text: autoTargets.navText,
            title: `내비게이션 전환 (${autoTargets.navText || autoTargets.navSel})`,
          }, stepIdx++);
        }
        if (autoTargets.priSel || autoTargets.priText) {
          await runSingleAction({
            action: 'click',
            selector: autoTargets.priSel,
            text: autoTargets.priText,
            title: `핵심 컨트롤 실행 (${autoTargets.priText || autoTargets.priSel})`,
          }, stepIdx++);
        }

        const midSnap = await evalJs('window.__dfSnap()');
        if (midSnap.openDialogCount > 0) {
          await runSingleAction({ action: 'key', key: 'Escape', title: 'Esc 닫기 · 문맥 복원' }, stepIdx++);
        } else if (midSnap.url !== startSnap.url) {
          await runSingleAction({ action: 'back', title: '뒤로가기(history.back) 복원' }, stepIdx++);
        }
      }

      return {
        mode: scenarioSteps ? 'scenario' : 'auto-discovery',
        archetype: effectiveArchetype,
        intent: scenarioIntent,
        wayfinding,
        alienDashboardWidgets,
        executedSteps,
        metrics: {
          stepCount: executedSteps.length,
          passedSteps: executedSteps.filter((s) => s.status === 'pass').length,
          deadClickCount,
          stepFailureCount,
          brokenBackCount,
          maxFittsId,
          scrollReturnDeltaPx: maxScrollReturnDeltaPx,
          anchorContinuityPass: anchorChecksTotal === 0 || anchorChecksPassed === anchorChecksTotal,
        },
      };
    }, { width: 1440, height: 900, timeoutMs: 48000, settleMs: 1100 });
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

  const { wayfinding, executedSteps, metrics, alienDashboardWidgets = [] } = flowResult;
  if (profile === 'task-tool' && wayfinding.applicable && !wayfinding.hasActive) {
    addViolation('FLOW_MISSING_WAYFINDING_STATE', 10, `${wayfinding.navCount} nav tabs lack an active state indicator`, false);
  }
  if (effectiveArchetype === 'portfolio-immersion' && alienDashboardWidgets.length > 0) {
    addViolation('FLOW_ALIEN_DASHBOARD_POLLUTION', 20, `Portfolio L1 canvas contains alien SaaS/dashboard controls: ${alienDashboardWidgets.slice(0, 4).join(', ')}`, true);
  }
  if (metrics.scrollReturnDeltaPx > 28) {
    addViolation('FLOW_SCROLL_CONTEXT_LOST', 20, `Closing overlay lost scroll context by ${metrics.scrollReturnDeltaPx}px (> 28px tolerance)`, true);
  }
  if (effectiveArchetype === 'portfolio-immersion' && !metrics.anchorContinuityPass) {
    addViolation('FLOW_ANCHOR_DISCONTINUITY', 10, 'Opened detail overlay did not preserve the clicked work title/context', false);
  }
  if (metrics.stepFailureCount > 0) {
    addViolation('FLOW_STEP_FAILURE', 25, `${metrics.stepFailureCount} scenario step(s) failed expectation or target lookup`, true);
  }
  if (metrics.deadClickCount > 0) {
    addViolation('FLOW_DEAD_CLICK_STEP', 20, `${metrics.deadClickCount} click step(s) produced zero URL/scroll/DOM/dialog state change`, true);
  }
  if (metrics.brokenBackCount > 0) {
    addViolation('FLOW_BROKEN_BACK_RESTORATION', 15, `${metrics.brokenBackCount} dismiss/back step(s) failed to close dialog or restore DOM`, true);
  }
  if (metrics.maxFittsId > 6.2) {
    addViolation('FLOW_HIGH_FITTS_FRICTION', 10, `Max Fitts Index of Difficulty ID=${metrics.maxFittsId} (> 6.2 threshold)`, false);
  }
  if (flowResult.mode === 'scenario' && metrics.stepCount > 6) {
    addViolation('FLOW_EXCESSIVE_STEP_COUNT', 10, `Scenario requires ${metrics.stepCount} steps (> 6 max step budget)`, false);
  }

  const rFlow = Math.max(0, Math.min(100, 100 - deductions));
  const flowPass = rFlow >= 85 && criticalViolations.length === 0;
  const targetLabel = path.basename(path.resolve(targetArg));
  const redesignBrief = buildRedesignBrief({ auditType: 'flow', targetLabel, profile, violations });

  const stepShots = executedSteps.filter((s) => s.shotPath);
  const stripHtml = stepShots
    .map((s) => `<div class="shot"><img src="${fileToDataUri(s.shotPath)}" /><div class="cap">${s.step}. ${escapeHtml(s.label)} [${s.status.toUpperCase()}${s.fittsId ? ` · ID:${s.fittsId}` : ''}]</div></div>`)
    .join('');

  const badgeHtml = violations.length
    ? violations.map((v) => `<div class="v ${v.severity}"><b>${escapeHtml(v.code)} (-${v.penalty})</b><span>${escapeHtml(v.detail)}</span></div>`).join('')
    : '<div class="v ok"><b>ALL USER FLOW & USABILITY WALKTHROUGH CHECKS PASSED</b><span>Zero dead clicks, active wayfinding intact, clean context restoration</span></div>';

  const hypoHtml = redesignBrief.hypotheses.length
    ? redesignBrief.hypotheses
        .map((h) => `<div class="h"><b>가설 ${escapeHtml(h.slot)} · ${escapeHtml(h.code)}</b><span>${escapeHtml(h.hypothesis)}</span></div>`)
        .join('')
    : '<div class="h"><b>상태 양호</b><span>다단계 과업 완수율 100% 및 피츠 이동 마찰 기준을 충족합니다.</span></div>';

  const sheetPath = path.join(outDir, 'flow-audit-sheet.png');
  const sheetHtml = `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
    * { box-sizing:border-box; }
    body { margin:0; padding:24px 28px; background:#0D1017; color:#F3F4F6; font-family:-apple-system, "Segoe UI", sans-serif; }
    .hdr { display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #262C38; padding-bottom:12px; margin-bottom:16px; }
    .score { font-family:Consolas, monospace; font-size:18px; font-weight:700; color:${flowPass ? '#34D399' : '#F87171'}; }
    .metrics { display:grid; grid-template-columns:repeat(6, 1fr); gap:10px; margin-bottom:14px; }
    .m { background:#141821; border:1px solid #262C38; border-radius:7px; padding:10px 12px; }
    .ml { font-size:11px; color:#9CA3AF; }
    .mv { font-size:16px; font-weight:700; margin-top:3px; font-family:Consolas, monospace; }
    .strip { display:grid; grid-template-columns:repeat(${Math.max(1, stepShots.length)}, minmax(0, 1fr)); gap:10px; margin-bottom:14px; }
    .shot { background:#141821; border:1px solid #262C38; border-radius:8px; padding:8px; }
    .shot img { width:100%; max-height:220px; object-fit:contain; display:block; border-radius:4px; background:#fff; }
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
      <div><div style="font-size:12px;color:#9CA3AF;">DESIGNFLOW v0.9.0 · CDP MULTI-STEP USER FLOW & SYNTHETIC USABILITY AUDIT (${escapeHtml(flowResult.mode)} · ${escapeHtml(profile)})</div><div style="font-size:15px;font-weight:600;margin-top:3px;">${escapeHtml(targetLabel)} — ${escapeHtml(flowResult.intent)}</div></div>
      <div class="score">flowPass=${flowPass} · R_flow=${rFlow}/100</div>
    </div>
    <div class="metrics">
      <div class="m"><div class="ml">Steps Passed</div><div class="mv">${metrics.passedSteps}/${metrics.stepCount}</div></div>
      <div class="m"><div class="ml">Dead Clicks</div><div class="mv">${metrics.deadClickCount}</div></div>
      <div class="m"><div class="ml">Step Failures</div><div class="mv">${metrics.stepFailureCount}</div></div>
      <div class="m"><div class="ml">Max Fitts ID</div><div class="mv">${metrics.maxFittsId}</div></div>
      <div class="m"><div class="ml">Wayfinding Active</div><div class="mv">${wayfinding.hasActive ? 'YES' : 'NO'}</div></div>
      <div class="m"><div class="ml">Back/Esc Errors</div><div class="mv">${metrics.brokenBackCount}</div></div>
    </div>
    <div class="strip">${stripHtml}</div>
    <div class="bottom">
      <div class="vlist">${badgeHtml}</div>
      <div class="brief">
        <div class="brief-title">ANMOK TOP-2 REDESIGN HYPOTHESES</div>
        ${hypoHtml}
        <div class="task"><b>검증 과제:</b> ${escapeHtml(redesignBrief.verificationTask)}</div>
      </div>
    </div>
  </body></html>`;
  runChromeScreenshotFromHtml(sheetHtml, sheetPath, { width: 1560, height: 920, virtualTimeMs: 1800 });

  const report = {
    schemaVersion: 'designflow-flow-audit-v1',
    target: targetArg,
    profile,
    flowPass,
    rFlow,
    ...flowResult,
    violations,
    criticalViolations,
    redesignBrief,
    paths: {
      sheetPath,
      stepShots: stepShots.map((s) => s.shotPath),
    },
  };
  const outJson = path.join(outDir, 'flow-audit.json');
  fs.writeFileSync(outJson, JSON.stringify(report, null, 2), 'utf8');
  console.log(`[AUDIT-FLOW] flowPass=${flowPass} | R_flow=${rFlow}/100 | Steps=${metrics.passedSteps}/${metrics.stepCount} | DeadClicks=${metrics.deadClickCount} | MaxFittsID=${metrics.maxFittsId} -> ${sheetPath}`);
  console.log(JSON.stringify(report, null, 2));

  if (strict && !flowPass) {
    process.exit(1);
  }
  return report;
}
