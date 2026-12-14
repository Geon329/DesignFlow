import fs from 'node:fs';
import path from 'node:path';
import { buildRedesignBrief } from './hypotheses.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function collectLocalBundleSource(targetArg) {
  if (/^https?:\/\//i.test(targetArg)) return '';
  let abs;
  try {
    abs = path.resolve(targetArg);
    if (!fs.existsSync(abs)) return '';
  } catch {
    return '';
  }
  const rootDir = fs.statSync(abs).isDirectory() ? abs : path.dirname(abs);
  const files = [];
  const walk = (dir, depth) => {
    if (depth > 2 || files.length >= 24) return;
    let ents = [];
    try {
      ents = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of ents) {
      if (files.length >= 24) break;
      if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === '.ceiling' || ent.name === 'fonts') continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(full, depth + 1);
      } else if (ent.isFile() && /\.(html?|js|mjs|css)$/i.test(ent.name)) {
        try {
          const st = fs.statSync(full);
          if (st.size <= 450 * 1024) files.push(full);
        } catch {}
      }
    }
  };
  walk(rootDir, 0);
  files.sort((a, b) => a.split(path.sep).length - b.split(path.sep).length);

  let totalBytes = 0;
  const chunks = [];
  for (const f of files.slice(0, 18)) {
    try {
      const txt = fs.readFileSync(f, 'utf8');
      totalBytes += txt.length;
      if (totalBytes > 1400 * 1024) break;
      chunks.push(txt);
    } catch {}
  }
  return chunks.join('\n');
}

/**
 * DesignFlow v0.8.0 — Live Interaction, State Design, Mobile Ergonomics & Deep A11y Gate (--audit-interaction)
 */
export async function runAuditInteraction({
  targetArg,
  profile = 'task-tool',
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
  const desktopPng = path.join(outDir, 'desktop-interaction.png');
  const mobilePng = path.join(outDir, 'mobile-ergonomics.png');
  const localBundleSource = collectLocalBundleSource(targetArg);
  const isRemoteTarget = /^https?:\/\//i.test(targetArg);

  const ixResult = await withStaticServer(targetArg, async (entryUrl) => {
    return await withCdpPage(entryUrl, async ({ send, evalJs, capturePng }) => {
      await capturePng(desktopPng);

      // 1. Collect interactive hover targets, CSS transitions, landmarks, status badges, and initial state hooks
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2, button: 'none' });
      await sleep(80);

      const initialScan = await evalJs(`(async () => {
        const isVisible = (el) => {
          if (!el) return false;
          if (el.closest('[hidden], dialog:not([open]), details:not([open]) > :not(summary)')) return false;
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
          const r = el.getBoundingClientRect();
          return r.width > 2 && r.height > 2;
        };
        const styleSig = (el) => {
          const cs = getComputedStyle(el);
          return [
            cs.backgroundColor,
            cs.color,
            cs.borderTopColor,
            cs.borderBottomColor,
            cs.opacity,
            cs.transform,
            cs.boxShadow,
            cs.textDecorationLine,
            cs.outlineColor,
          ].join('|');
        };
        window.__dfStyleSig = styleSig;
        window.__dfIsVisible = isVisible;

        const targets = [];
        document.querySelectorAll('button, a.btn, a.button, [role="button"], header nav a').forEach((el) => {
          if (targets.length >= 4 || !isVisible(el)) return;
          const r = el.getBoundingClientRect();
          if (r.top < 0 || r.bottom > 900 || r.left < 0 || r.right > 1440) return;
          targets.push({
            idx: targets.length,
            label: (el.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 28) || el.tagName,
            cx: Math.round(r.left + r.width * 0.5),
            cy: Math.round(r.top + r.height * 0.5),
            restSig: styleSig(el),
          });
        });
        window.__dfIxTargets = [];
        let tid = 0;
        document.querySelectorAll('button, a.btn, a.button, [role="button"], header nav a').forEach((el) => {
          if (tid >= 4 || !isVisible(el)) return;
          const r = el.getBoundingClientRect();
          if (r.top < 0 || r.bottom > 900 || r.left < 0 || r.right > 1440) return;
          window.__dfIxTargets.push(el);
          tid++;
        });

        let sluggishOrLayoutTransitions = 0;
        document.querySelectorAll('button, a, input, select, [role="button"], .drawer, [data-drawer]').forEach((el) => {
          if (!isVisible(el)) return;
          const cs = getComputedStyle(el);
          const props = (cs.transitionProperty || '').toLowerCase();
          const durs = (cs.transitionDuration || '0s').split(',').map((d) => {
            const s = d.trim();
            return s.endsWith('ms') ? parseFloat(s) : (parseFloat(s) || 0) * 1000;
          });
          const maxDur = durs.length ? Math.max(...durs) : 0;
          if (maxDur > 600 || (maxDur > 0 && /\\b(width|height|top|left|right|bottom|margin|padding)\\b/.test(props))) {
            sluggishOrLayoutTransitions++;
          }
        });

        const hasMainLandmark = Boolean(document.querySelector('main, [role="main"]'));
        let colorOnlyStatusCount = 0;
        document.querySelectorAll('.badge, .status, .delta, .change, [data-status], .positive, .negative').forEach((el) => {
          if (!isVisible(el)) return;
          const txt = (el.textContent || '').replace(/\\s+/g, ' ').trim();
          const hasAria = Boolean((el.getAttribute('aria-label') || '').trim() || el.querySelector('[aria-label], svg title'));
          if (!txt && !hasAria) {
            colorOnlyStatusCount++;
          } else if (el.matches('.positive, .negative, .delta, .change') && /^[0-9.,%원$€]+$/.test(txt) && !hasAria) {
            colorOnlyStatusCount++;
          }
        });

        // Dialog / Drawer trigger discovery
        const hasDialogContainer = Boolean(document.querySelector('dialog, [role="dialog"], [data-drawer], .modal, .drawer'));
        let trigger = document.querySelector('[aria-controls], [data-open-dialog], [data-open-drawer], [data-modal-target], button[data-action*="open"], button[data-action*="add"]');
        if (!trigger && hasDialogContainer) {
          const candidates = Array.from(document.querySelectorAll('main button, button')).filter((b) => isVisible(b) && !b.closest('header nav, .chip-row'));
          trigger = candidates[0] || null;
        }
        window.__dfDialogTrigger = trigger && isVisible(trigger) ? trigger : null;
        let triggerRect = null;
        if (window.__dfDialogTrigger) {
          const tr = window.__dfDialogTrigger.getBoundingClientRect();
          triggerRect = {
            cx: Math.round(tr.left + tr.width * 0.5),
            cy: Math.round(tr.top + tr.height * 0.5),
            label: (window.__dfDialogTrigger.textContent || '').replace(/\\s+/g, ' ').trim().slice(0, 32),
          };
        }

        // State matrix DOM & script capability discovery
        const inlineScripts = Array.from(document.scripts || []).map((s) => s.textContent || '').join('\\n');
        let remoteScripts = '';
        if (${isRemoteTarget ? 'true' : 'false'}) {
          const srcs = Array.from(document.scripts || [])
            .map((s) => s.src)
            .filter((u) => u && u.startsWith(location.origin))
            .slice(0, 6);
          const texts = await Promise.all(srcs.map((u) => fetch(u).then((r) => (r.ok ? r.text() : '')).catch(() => '')));
          remoteScripts = texts.join('\\n');
        }
        const fullHtml = document.documentElement.outerHTML || '';
        const hasEmptyDom = Boolean(document.querySelector('[data-state="empty"], .empty-state, .empty-card, .empty, [data-empty]'));
        const hasLoadingDom = Boolean(document.querySelector('[data-state="loading"], .loading-state, .skeleton, [aria-busy="true"]'));
        const hasErrorDom = Boolean(document.querySelector('[data-state="error"], .error-state, [role="alert"]'));
        const hasFeedbackLiveRegion = Boolean(document.querySelector('[aria-live], [role="status"], [role="alert"], .toast, [data-undo], #notif'));
        const hasStateSetter = typeof window.__designflowSetState === 'function';

        return {
          targets,
          sluggishOrLayoutTransitions,
          hasMainLandmark,
          colorOnlyStatusCount,
          hasDialogContainer,
          triggerRect,
          inlineAndRemoteSource: inlineScripts + '\\n' + remoteScripts + '\\n' + fullHtml,
          stateHooks: {
            empty: hasEmptyDom,
            loading: hasLoadingDom,
            error: hasErrorDom,
            feedbackLiveRegion: hasFeedbackLiveRegion,
            hasRuntimeSetter: hasStateSetter,
          },
        };
      })()`);

      const combinedSource = [localBundleSource, initialScan.inlineAndRemoteSource].filter(Boolean).join('\n');
      initialScan.stateHooks.empty =
        initialScan.stateHooks.empty ||
        /(emptyState|empty-state|empty-card|class=["'][^"']*\bempty\b|데이터가\s*없|항목이\s*없|내역이\s*없|품목이\s*없|계좌가\s*없|기록이\s*없|결과가\s*없|자료가\s*아직\s*없|no\s+results|zero\s+state)/i.test(combinedSource);
      initialScan.stateHooks.loading =
        initialScan.stateHooks.loading ||
        /(class=["'][^"']*\bskeleton\b|loading-state|aria-busy=["']true["']|불러오는\s*중|동기화\s*중|조회\s*중)/i.test(combinedSource);
      initialScan.stateHooks.error =
        initialScan.stateHooks.error ||
        /(error-state|errorState|role=["']alert["']|다시\s*시도|다시\s*불러오기|재시도|불러오지\s*못했|오류가\s*발생)/i.test(combinedSource);
      delete initialScan.inlineAndRemoteSource;

      // 2. Real CDP Hover Affordance Probe
      let hoverRespondedCount = 0;
      for (const t of initialScan.targets) {
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: t.cx, y: t.cy, button: 'none' });
        await sleep(160);
        const changed = await evalJs(`(() => {
          const el = window.__dfIxTargets[${t.idx}];
          if (!el) return false;
          return window.__dfStyleSig(el) !== ${JSON.stringify(t.restSig)};
        })()`);
        if (changed) hoverRespondedCount++;
      }
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2, button: 'none' });
      await sleep(60);

      // 3. Live Keyboard Tab Focus Probe
      await evalJs(`(() => { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); return true; })()`);
      let keyboardFocusableCount = 0;
      let visibleFocusRingCount = 0;
      for (let i = 0; i < 3; i++) {
        await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
        await sleep(60);
        const focusInfo = await evalJs(`(() => {
          const ae = document.activeElement;
          if (!ae || ae === document.body || ae === document.documentElement) return { focused: false, ring: false };
          const cs = getComputedStyle(ae);
          const hasOutline = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
          const hasShadow = cs.boxShadow && cs.boxShadow !== 'none';
          return { focused: true, ring: Boolean(hasOutline || hasShadow) };
        })()`);
        if (focusInfo.focused) keyboardFocusableCount++;
        if (focusInfo.ring) visibleFocusRingCount++;
      }

      // 4. Live Modal / Drawer Probe (Open -> Tab trap check -> Escape -> Focus restore)
      const dialogAudit = {
        tested: false,
        opened: false,
        focusEscapedDialog: false,
        escapeClosedDialog: null,
        focusRestoredToTrigger: null,
      };
      if (initialScan.triggerRect) {
        dialogAudit.tested = true;
        const { cx, cy } = initialScan.triggerRect;
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy, button: 'none' });
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', clickCount: 1 });
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx, y: cy, button: 'left', clickCount: 1 });
        await sleep(220);

        const opened = await evalJs(`(() => {
          const findOpenDialog = () => {
            const cands = Array.from(document.querySelectorAll('dialog[open], [role="dialog"], [data-drawer], .modal.open, .drawer.open'));
            return cands.find((el) => {
              if (el.tagName === 'DIALOG' && !el.hasAttribute('open')) return false;
              const cs = getComputedStyle(el);
              if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
              const r = el.getBoundingClientRect();
              return r.width > 40 && r.height > 40;
            }) || null;
          };
          window.__dfFindOpenDialog = findOpenDialog;
          return Boolean(findOpenDialog());
        })()`);

        if (opened) {
          dialogAudit.opened = true;
          for (let step = 0; step < 6; step++) {
            await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
            await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, nativeVirtualKeyCode: 9 });
            await sleep(50);
            const escaped = await evalJs(`(() => {
              const dlg = window.__dfFindOpenDialog();
              if (!dlg) return false;
              const ae = document.activeElement;
              if (!ae || ae === document.body || ae === document.documentElement) return false;
              return !dlg.contains(ae);
            })()`);
            if (escaped) {
              dialogAudit.focusEscapedDialog = true;
              break;
            }
          }

          await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
          await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27, nativeVirtualKeyCode: 27 });
          await sleep(220);

          const postEscape = await evalJs(`(() => {
            const stillOpen = Boolean(window.__dfFindOpenDialog());
            const restored = document.activeElement === window.__dfDialogTrigger;
            return { stillOpen, restored };
          })()`);
          dialogAudit.escapeClosedDialog = !postEscape.stillOpen;
          dialogAudit.focusRestoredToTrigger = postEscape.stillOpen ? false : postEscape.restored;
        }
      }

      // 5. Runtime State Transitions (if window.__designflowSetState is exposed)
      const capturedStates = [];
      if (initialScan.stateHooks.hasRuntimeSetter) {
        for (const st of ['empty', 'loading', 'error']) {
          await evalJs(`(() => { window.__designflowSetState(${JSON.stringify(st)}); return true; })()`);
          await sleep(180);
          const stateShot = path.join(outDir, `state-${st}.png`);
          await capturePng(stateShot);
          const metrics = await evalJs(`(() => {
            const textLen = (document.body.innerText || '').trim().length;
            const visibleSvgs = Array.from(document.querySelectorAll('svg')).filter((s) => window.__dfIsVisible(s)).length;
            const overflowX = Math.max(0, Math.round(document.documentElement.scrollWidth - document.documentElement.clientWidth));
            return { textLen, visibleSvgs, overflowX };
          })()`);
          capturedStates.push({ state: st, path: stateShot, ...metrics });
        }
        await evalJs(`(() => { window.__designflowSetState('default'); return true; })()`);
        await sleep(120);
      }

      // 6. Mobile Ergonomics (390x844 touch target >= 44px, crowding & thumb-zone reach)
      await send('Emulation.setDeviceMetricsOverride', {
        width: 390,
        height: 844,
        deviceScaleFactor: 1,
        mobile: true,
      });
      await sleep(320);
      await capturePng(mobilePng);

      const mobileTelemetry = await evalJs(`(() => {
        const overflowX = Math.max(0, Math.round(document.documentElement.scrollWidth - document.documentElement.clientWidth));
        const controls = [];
        let primaryCtaRect = null;
        document.querySelectorAll('button, a.btn, a.button, input:not([type="hidden"]), select, [role="button"], [role="tab"], .mobile-tabbar a, .mobile-tabbar button, .bottom-nav a, .bottom-nav button').forEach((el) => {
          if (!window.__dfIsVisible(el) || el.closest('p, li.prose-link')) return;
          const r = el.getBoundingClientRect();
          if (r.top < 0 || r.top > 844) return;
          const info = {
            tag: el.tagName,
            label: (el.textContent || el.getAttribute('aria-label') || '').replace(/\\s+/g, ' ').trim().slice(0, 24),
            left: r.left,
            top: r.top,
            right: r.right,
            bottom: r.bottom,
            w: Math.round(r.width),
            h: Math.round(r.height),
          };
          controls.push(info);
          const cs = getComputedStyle(el);
          const bg = cs.backgroundColor || '';
          const m = bg.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([\\d.]+))?\\)/);
          if (m) {
            const red = Number(m[1]) / 255, grn = Number(m[2]) / 255, blu = Number(m[3]) / 255;
            const alpha = m[4] === undefined ? 1 : Number(m[4]);
            const max = Math.max(red, grn, blu), min = Math.min(red, grn, blu);
            const sat = max === 0 ? 0 : (max - min) / max;
            const lum = 0.2126 * red + 0.7152 * grn + 0.0722 * blu;
            if (!el.closest('header, nav, .mobile-tabbar, .bottom-nav') && alpha > 0.75 && (sat > 0.22 || lum < 0.16)) {
              if (!primaryCtaRect) primaryCtaRect = info;
            }
          }
        });

        const undersized = controls.filter((c) => c.w < 44 || c.h < 44);
        let crowdedPairs = 0;
        for (let i = 0; i < undersized.length; i++) {
          for (let j = i + 1; j < undersized.length; j++) {
            const a = undersized[i], b = undersized[j];
            const dx = Math.max(0, Math.max(a.left - b.right, b.left - a.right));
            const dy = Math.max(0, Math.max(a.top - b.bottom, b.top - a.bottom));
            if (Math.hypot(dx, dy) < 4) crowdedPairs++;
          }
        }

        const hasBottomStickyBar = Boolean(document.querySelector('.mobile-tabbar, .bottom-nav, [data-mobile-dock]'));
        const primaryCtaHardReach = Boolean(
          primaryCtaRect &&
          primaryCtaRect.top + primaryCtaRect.h * 0.5 < 140 &&
          primaryCtaRect.left + primaryCtaRect.w * 0.5 < 180 &&
          !hasBottomStickyBar
        );

        return {
          mobileOverflowX: overflowX,
          totalControls: controls.length,
          undersizedCount: undersized.length,
          undersizedSamples: undersized.slice(0, 5).map((u) => u.label + '(' + u.w + 'x' + u.h + ')'),
          primaryCtaUndersized: Boolean(primaryCtaRect && (primaryCtaRect.w < 44 || primaryCtaRect.h < 44)),
          primaryCtaCriticalSmall: Boolean(primaryCtaRect && (primaryCtaRect.w < 40 || primaryCtaRect.h < 40)),
          crowdedPairs,
          primaryCtaHardReach,
        };
      })()`);

      return {
        ixd: {
          testedControlsCount: initialScan.targets.length,
          hoverRespondedCount,
          sluggishOrLayoutTransitions: initialScan.sluggishOrLayoutTransitions,
        },
        a11y: {
          hasMainLandmark: initialScan.hasMainLandmark,
          keyboardFocusableCount,
          visibleFocusRingCount,
          colorOnlyStatusCount: initialScan.colorOnlyStatusCount,
          dialogAudit,
        },
        stateDesign: {
          hooks: initialScan.stateHooks,
          capturedStates,
        },
        mobileErgonomics: mobileTelemetry,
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

  const { ixd, a11y, stateDesign, mobileErgonomics } = ixResult;
  if (ixd.testedControlsCount >= 2 && ixd.hoverRespondedCount === 0) {
    addViolation('IXD_ZERO_HOVER_AFFORDANCE', 15, `0/${ixd.testedControlsCount} above-the-fold controls changed style on real hover`, true);
  }
  if (ixd.sluggishOrLayoutTransitions > 0) {
    addViolation('IXD_SLUGGISH_OR_LAYOUT_TRANSITION', 8, `${ixd.sluggishOrLayoutTransitions} control(s) animate layout properties or exceed 600ms transition`, false);
  }

  if (!a11y.hasMainLandmark) {
    addViolation('A11Y_MISSING_MAIN_LANDMARK', 8, 'Missing <main> or role="main" landmark', false);
  }
  if (a11y.keyboardFocusableCount === 0 || (a11y.keyboardFocusableCount > 0 && a11y.visibleFocusRingCount === 0)) {
    addViolation('A11Y_KEYBOARD_FOCUS_BROKEN', 15, `Tab focused=${a11y.keyboardFocusableCount}, visibleFocusRing=${a11y.visibleFocusRingCount}`, true);
  }
  if (a11y.colorOnlyStatusCount > 0) {
    addViolation('A11Y_COLOR_ONLY_STATUS', 10, `${a11y.colorOnlyStatusCount} status/delta indicator(s) convey meaning by color alone`, false);
  }
  if (a11y.dialogAudit.opened) {
    if (a11y.dialogAudit.focusEscapedDialog) {
      addViolation('A11Y_MODAL_FOCUS_ESCAPE', 15, 'Tab focus escaped open dialog/drawer back into background DOM', true);
    }
    if (a11y.dialogAudit.escapeClosedDialog === false) {
      addViolation('A11Y_MODAL_NO_ESCAPE_CLOSE', 15, 'Escape key failed to dismiss open dialog/drawer', true);
    }
    if (a11y.dialogAudit.escapeClosedDialog === true && a11y.dialogAudit.focusRestoredToTrigger === false) {
      addViolation('A11Y_MODAL_NO_FOCUS_RESTORE', 10, 'Focus did not restore back to dialog trigger on close', false);
    }
  }

  const coveredEdgeStates = ['empty', 'loading', 'error'].filter(
    (s) => stateDesign.hooks[s] || stateDesign.capturedStates.some((c) => c.state === s && (c.textLen > 0 || c.visibleSvgs > 0))
  );
  if (profile === 'task-tool') {
    if (coveredEdgeStates.length === 0) {
      addViolation('STATE_ZERO_EDGE_STATES', 15, 'No empty/loading/error edge-state views or hooks detected for task-tool', true);
    } else if (coveredEdgeStates.length === 1) {
      addViolation('STATE_INCOMPLETE_EDGE_MATRIX', 8, `Only 1/3 edge states detected (${coveredEdgeStates.join(', ')})`, false);
    }
    if (!stateDesign.hooks.feedbackLiveRegion) {
      addViolation('STATE_MISSING_FEEDBACK_LIVE_REGION', 10, 'Missing aria-live / role="status" / toast / undo feedback hook', false);
    }
  }

  if (mobileErgonomics.mobileOverflowX > 0) {
    addViolation('MOBILE_HORIZONTAL_OVERFLOW', 15, `390x844 horizontal overflow=${mobileErgonomics.mobileOverflowX}px`, true);
  }
  if (mobileErgonomics.undersizedCount >= 3 || mobileErgonomics.primaryCtaUndersized) {
    const crit = mobileErgonomics.undersizedCount >= 4 || mobileErgonomics.primaryCtaCriticalSmall;
    addViolation('MOBILE_TOUCH_TARGET_LT_44', 15, `${mobileErgonomics.undersizedCount} controls < 44x44px (${mobileErgonomics.undersizedSamples.join(', ')})`, crit);
  }
  if (mobileErgonomics.crowdedPairs > 0) {
    addViolation('MOBILE_TOUCH_CROWDING', 8, `${mobileErgonomics.crowdedPairs} pair(s) of undersized controls spaced < 4px apart`, false);
  }
  if (mobileErgonomics.primaryCtaHardReach) {
    addViolation('MOBILE_PRIMARY_CTA_HARD_REACH', 8, 'Primary CTA sits in top-left hard-reach zone without sticky bottom action bar', false);
  }

  const rInteraction = Math.max(0, Math.min(100, 100 - deductions));
  const interactionPass = rInteraction >= 85 && criticalViolations.length === 0;
  const targetLabel = path.basename(path.resolve(targetArg));
  const redesignBrief = buildRedesignBrief({ auditType: 'interaction', targetLabel, profile, violations });

  const badgeHtml = violations.length
    ? violations.map((v) => `<div class="v ${v.severity}"><b>${escapeHtml(v.code)} (-${v.penalty})</b><span>${escapeHtml(v.detail)}</span></div>`).join('')
    : '<div class="v ok"><b>ALL INTERACTION, STATE & ERGONOMIC GATES PASSED</b><span>Hover IxD, Escape & focus restore, 3/3 edge states, and >=44px mobile ergonomics verified</span></div>';

  const hypoHtml = redesignBrief.hypotheses.length
    ? redesignBrief.hypotheses
        .map((h) => `<div class="h"><b>가설 ${escapeHtml(h.slot)} · ${escapeHtml(h.code)}</b><span>${escapeHtml(h.hypothesis)}</span></div>`)
        .join('')
    : '<div class="h"><b>상태 양호</b><span>현재 상태 매트릭스·모달 키보드 동선·터치 타깃 규격을 유지하세요.</span></div>';

  const statesRowHtml = stateDesign.capturedStates.length
    ? `<div class="states-row">${stateDesign.capturedStates
        .map((s) => `<div class="shot"><img src="${fileToDataUri(s.path)}" /><div class="cap">STATE: ${escapeHtml(s.state.toUpperCase())}</div></div>`)
        .join('')}</div>`
    : '';

  const modalSummary = a11y.dialogAudit.opened
    ? `${a11y.dialogAudit.escapeClosedDialog ? 'ESC✓' : 'ESC✕'} / ${a11y.dialogAudit.focusRestoredToTrigger ? 'RET✓' : 'RET✕'}`
    : (a11y.dialogAudit.tested ? 'NO_OPEN' : 'N/A');

  const sheetPath = path.join(outDir, 'interaction-audit-sheet.png');
  const sheetHtml = `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
    * { box-sizing:border-box; }
    body { margin:0; padding:24px 28px; background:#0D1017; color:#F3F4F6; font-family:-apple-system, "Segoe UI", sans-serif; }
    .hdr { display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #262C38; padding-bottom:12px; margin-bottom:16px; }
    .score { font-family:Consolas, monospace; font-size:18px; font-weight:700; color:${interactionPass ? '#34D399' : '#F87171'}; }
    .metrics { display:grid; grid-template-columns:repeat(6, 1fr); gap:10px; margin-bottom:14px; }
    .m { background:#141821; border:1px solid #262C38; border-radius:7px; padding:10px 12px; }
    .ml { font-size:11px; color:#9CA3AF; }
    .mv { font-size:16px; font-weight:700; margin-top:3px; font-family:Consolas, monospace; }
    .views { display:grid; grid-template-columns:1.55fr 0.65fr; gap:14px; margin-bottom:12px; }
    .states-row { display:grid; grid-template-columns:repeat(3, 1fr); gap:12px; margin-bottom:12px; }
    .shot { background:#141821; border:1px solid #262C38; border-radius:8px; padding:9px; }
    .shot img { width:100%; height:auto; display:block; border-radius:4px; background:#0B0E14; }
    .views .shot img { max-height:440px; object-fit:contain; }
    .states-row .shot img { max-height:210px; object-fit:contain; }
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
      <div><div style="font-size:12px;color:#9CA3AF;">DESIGNFLOW v0.8.1 · CDP INTERACTION, STATE MATRIX, MOBILE ERGONOMICS & DEEP A11Y AUDIT (${escapeHtml(profile)})</div><div style="font-size:15px;font-weight:600;margin-top:3px;">${escapeHtml(targetLabel)}</div></div>
      <div class="score">interactionPass=${interactionPass} · R_ix=${rInteraction}/100</div>
    </div>
    <div class="metrics">
      <div class="m"><div class="ml">Hover Affordance</div><div class="mv">${ixd.hoverRespondedCount}/${ixd.testedControlsCount}</div></div>
      <div class="m"><div class="ml">Tab Focus Rings</div><div class="mv">${a11y.visibleFocusRingCount}/3</div></div>
      <div class="m"><div class="ml">Modal Esc / Restore</div><div class="mv">${escapeHtml(modalSummary)}</div></div>
      <div class="m"><div class="ml">Edge States (E/L/Err)</div><div class="mv">${coveredEdgeStates.length}/3</div></div>
      <div class="m"><div class="ml">Mobile Targets &lt;44px</div><div class="mv">${mobileErgonomics.undersizedCount}</div></div>
      <div class="m"><div class="ml">Mobile Overflow X</div><div class="mv">${mobileErgonomics.mobileOverflowX}px</div></div>
    </div>
    <div class="views">
      <div class="shot"><img src="${fileToDataUri(desktopPng)}" /><div class="cap">DESKTOP 1440×900</div></div>
      <div class="shot"><img src="${fileToDataUri(mobilePng)}" /><div class="cap">MOBILE ERGONOMICS 390×844</div></div>
    </div>
    ${statesRowHtml}
    <div class="bottom">
      <div class="vlist">${badgeHtml}</div>
      <div class="brief">
        <div class="brief-title">ANMOK TOP-2 REDESIGN HYPOTHESES</div>
        ${hypoHtml}
        <div class="task"><b>검증 과제:</b> ${escapeHtml(redesignBrief.verificationTask)}</div>
      </div>
    </div>
  </body></html>`;
  runChromeScreenshotFromHtml(sheetHtml, sheetPath, { width: 1560, height: stateDesign.capturedStates.length ? 1240 : 1020, virtualTimeMs: 1800 });

  const report = {
    schemaVersion: 'designflow-interaction-audit-v1',
    target: targetArg,
    profile,
    interactionPass,
    rInteraction,
    coveredEdgeStates,
    ...ixResult,
    violations,
    criticalViolations,
    redesignBrief,
    paths: {
      desktopPng,
      mobilePng,
      sheetPath,
      stateShots: stateDesign.capturedStates.map((s) => ({ state: s.state, path: s.path })),
    },
  };
  const outJson = path.join(outDir, 'interaction-audit.json');
  fs.writeFileSync(outJson, JSON.stringify(report, null, 2), 'utf8');
  console.log(`[AUDIT-IX] interactionPass=${interactionPass} | R_ix=${rInteraction}/100 | Hover=${ixd.hoverRespondedCount}/${ixd.testedControlsCount} | States=${coveredEdgeStates.length}/3 | Mobile<44=${mobileErgonomics.undersizedCount} -> ${sheetPath}`);
  console.log(JSON.stringify(report, null, 2));

  if (strict && !interactionPass) {
    process.exit(1);
  }
  return report;
}
