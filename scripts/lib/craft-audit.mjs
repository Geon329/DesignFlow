import fs from 'node:fs';
import path from 'node:path';
import { buildRedesignBrief } from './hypotheses.mjs';

/**
 * DesignFlow v0.8.0 — Visual & Linguistic Craft Gate (--audit-craft)
 * Measures Typography & CJK Typesetting, UX Writing, Iconography Consistency,
 * and Design System Token / Spatial Rhythm Hygiene via Chrome CDP.
 */
export async function runAuditCraft({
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
  const desktopPng = path.join(outDir, 'desktop-craft.png');

  const craftTelemetry = await withStaticServer(targetArg, async (entryUrl) => {
    return await withCdpPage(entryUrl, async ({ evalJs, capturePng }) => {
      await capturePng(desktopPng);
      return await evalJs(`(() => {
        const isVisible = (el) => {
          if (!el) return false;
          if (el.closest('[hidden], dialog:not([open]), details:not([open]) > :not(summary)')) return false;
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
          const r = el.getBoundingClientRect();
          return r.width > 1 && r.height > 1;
        };
        const directText = (el) => {
          let txt = '';
          for (const n of Array.from(el.childNodes || [])) {
            if (n.nodeType === 3) txt += n.textContent || '';
          }
          return txt.replace(/\\s+/g, ' ').trim();
        };

        // 1. Typography & Micro-Typography
        const fontSet = new Set();
        const sizeBuckets = new Set();
        let bodyFontSize = parseFloat(getComputedStyle(document.body).fontSize) || 15;
        let maxH1Size = 0;
        let cjkBlocksCount = 0;
        let cjkKeepAllMissingCount = 0;
        let overwideProseCount = 0;
        let tightLineHeightCount = 0;

        document.querySelectorAll('h1,h2,h3,h4,p,li,td,th,a,button,span,label,figcaption,blockquote,dd,strong').forEach((el) => {
          if (!isVisible(el)) return;
          const own = directText(el);
          const full = (el.textContent || '').replace(/\\s+/g, ' ').trim();
          if (!full) return;
          const cs = getComputedStyle(el);
          const fsPx = parseFloat(cs.fontSize) || 14;
          if (own.length >= 2 || el.children.length === 0) {
            const ff = ((cs.fontFamily || '').split(',')[0] || '').replace(/['"]/g, '').trim().toLowerCase();
            if (ff) fontSet.add(ff);
            sizeBuckets.add(Math.round(fsPx / 2) * 2);
          }
          if (el.tagName === 'H1' && fsPx > maxH1Size) maxH1Size = fsPx;

          const hangulChars = own.match(/[가-힣]/g);
          if (hangulChars && hangulChars.length >= 8 && /\\s/.test(own) && el.matches('p,li,td,div,span,blockquote,figcaption,dd')) {
            cjkBlocksCount++;
            if (cs.wordBreak !== 'keep-all') cjkKeepAllMissingCount++;
          }
          const r = el.getBoundingClientRect();
          if (el.matches('p, .prose p') && (full.length >= 80 || /[가-힣]/.test(full) && full.length >= 45)) {
            if (fsPx < 24 && r.width / Math.max(10, fsPx) > 62) overwideProseCount++;
          }
          if (el.matches('p, li, blockquote, dd') && full.length >= 40 && fsPx <= 20) {
            const lhPx = cs.lineHeight === 'normal' ? fsPx * 1.2 : (parseFloat(cs.lineHeight) || fsPx * 1.2);
            if (lhPx / Math.max(10, fsPx) < 1.35) tightLineHeightCount++;
          }
        });

        let numericCellsCount = 0;
        let nonTabularNumericCount = 0;
        document.querySelectorAll('table tbody td, .stat-value, [data-kpi], .num').forEach((el) => {
          if (!isVisible(el)) return;
          const txt = (el.textContent || '').trim();
          if (!/\\d[\\d,.%원$€¥]{2,}/.test(txt)) return;
          numericCellsCount++;
          const cs = getComputedStyle(el);
          const fvn = (cs.fontVariantNumeric || '').toLowerCase();
          const ffs = (cs.fontFeatureSettings || '').toLowerCase();
          const ff = (cs.fontFamily || '').toLowerCase();
          if (!fvn.includes('tabular-nums') && !ffs.includes('tnum') && !/mono|consolas|courier|menlo|jetbrains/.test(ff)) {
            nonTabularNumericCount++;
          }
        });

        const h1ToBodyRatio = maxH1Size ? Number((maxH1Size / Math.max(10, bodyFontSize)).toFixed(2)) : null;

        // 2. UX Writing & Content Design
        const vagueCtaLabels = [];
        let vaguePrimaryCta = false;
        const VAGUE_CTA_RE = /^(확인|제출|클릭|여기|버튼|ok|submit|click\\s*here|learn\\s*more|go|button|action)$/i;
        document.querySelectorAll('button, a.btn, a.button, [role="button"], input[type="submit"]').forEach((el) => {
          if (!isVisible(el)) return;
          const rawLabel = el.tagName === 'INPUT' ? (el.value || '') : (el.textContent || '');
          const label = rawLabel.replace(/\\s+/g, ' ').trim();
          if (!label || !VAGUE_CTA_RE.test(label)) return;
          vagueCtaLabels.push(label);
          const bg = getComputedStyle(el).backgroundColor || '';
          if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') vaguePrimaryCta = true;
        });

        const placeholderLeaks = [];
        const PLACEHOLDER_RE = /(lorem\\s+ipsum|\\bTODO\\b|\\bTBD\\b|\\bFIXME\\b|placeholder\\s+text|sample\\s+title|card\\s+title\\s*\\d)/gi;
        const bodyText = (document.body.innerText || '').slice(0, 18000);
        let pm;
        while ((pm = PLACEHOLDER_RE.exec(bodyText)) !== null && placeholderLeaks.length < 6) {
          placeholderLeaks.push(pm[0]);
        }

        let deadEndStateCopyCount = 0;
        document.querySelectorAll('[data-state="empty"], .empty-state, [data-state="error"], .error-state').forEach((el) => {
          if (!isVisible(el)) return;
          const txt = (el.textContent || '').replace(/\\s+/g, ' ').trim();
          const hasAction = Boolean(el.querySelector('button, a[href], [role="button"]'));
          if (txt.length <= 4 && !hasAction) deadEndStateCopyCount++;
        });

        // 3. Art Direction & Iconography
        const strokeWidths = [];
        const uiStrokeWidths = [];
        const opticalRatios = [];
        const unlabeledIconButtons = [];
        document.querySelectorAll('svg').forEach((svg) => {
          if (!isVisible(svg)) return;
          const r = svg.getBoundingClientRect();
          if (r.width < 10 || r.width > 48 || r.height < 10 || r.height > 48) return;
          const vbW = (svg.viewBox && svg.viewBox.baseVal && svg.viewBox.baseVal.width) || r.width;
          const scale = r.width / Math.max(1, vbW);
          const maxDim = Math.max(r.width, r.height);
          const els = [svg, ...Array.from(svg.querySelectorAll('path,line,circle,rect,polyline,polygon'))];
          for (const node of els) {
            const cs = getComputedStyle(node);
            const sw = parseFloat(node.getAttribute('stroke-width') || cs.strokeWidth);
            const strokeVal = node.getAttribute('stroke') || cs.stroke;
            if (strokeVal && strokeVal !== 'none' && Number.isFinite(sw) && sw > 0) {
              const renderedSw = Number((sw * scale).toFixed(2));
              strokeWidths.push(renderedSw);
              if (maxDim >= 16 && maxDim <= 24) uiStrokeWidths.push(renderedSw);
              opticalRatios.push(Number((renderedSw / Math.max(1, maxDim)).toFixed(4)));
            }
          }
        });
        document.querySelectorAll('button, a[href], [role="button"]').forEach((el) => {
          if (!isVisible(el)) return;
          if (!el.querySelector('svg')) return;
          const txt = (el.textContent || '').replace(/\\s+/g, ' ').trim();
          if (txt.length > 0) return;
          const hasA11y =
            (el.getAttribute('aria-label') || '').trim() ||
            (el.getAttribute('aria-labelledby') || '').trim() ||
            (el.getAttribute('title') || '').trim() ||
            (el.querySelector('svg title')?.textContent || '').trim();
          if (!hasA11y) unlabeledIconButtons.push(el.tagName + (el.id ? '#' + el.id : ''));
        });

        // 4. Design System & Token Hygiene
        const rootVars = new Set();
        let varUsageCount = 0;
        let hardcodedColorCount = 0;
        let fluidSpacingRuleCount = 0;
        const FLUID_SPACE_RE = /(?:padding(?:-(?:top|right|bottom|left))?|(?:row-|column-)?gap)\\s*:[^;]*(?:clamp\\(|[\\d.]+(?:vw|vh|vmin|vmax|cqw|%)|var\\(--plumb)/gi;
        const rawStyleText = Array.from(document.querySelectorAll('style')).map((s) => s.textContent || '').join('\\n');
        const rawFluidMatches = rawStyleText.match(FLUID_SPACE_RE);
        if (rawFluidMatches) fluidSpacingRuleCount += rawFluidMatches.length;

        const classifyTokens = { colorTokens: 0, spaceTokens: 0, typeTokens: 0, radiusTokens: 0 };
        const walkRules = (rules) => {
          if (!rules) return;
          for (const rule of Array.from(rules)) {
            if (rule.type === 1) {
              const sel = (rule.selectorText || '').trim();
              const isRoot = /(^|,)\\s*(:root|html)\\b/i.test(sel);
              const cssText = rule.style ? rule.style.cssText : '';
              if (isRoot && rule.style) {
                for (const p of Array.from(rule.style)) {
                  if (p && p.startsWith('--')) rootVars.add(p);
                }
              } else if (cssText) {
                const vars = cssText.match(/var\\(--[a-z0-9_-]+/gi);
                if (vars) varUsageCount += vars.length;
                const hexes = cssText.match(/#[0-9a-f]{3,8}\\b|rgba?\\([^)]+\\)|hsla?\\([^)]+\\)/gi);
                if (hexes) hardcodedColorCount += hexes.length;
                const cssomFluid = cssText.match(FLUID_SPACE_RE);
                if (cssomFluid) fluidSpacingRuleCount += cssomFluid.length;
              }
            } else if (rule.cssRules) {
              try { walkRules(rule.cssRules); } catch {}
            }
          }
        };
        for (const sheet of Array.from(document.styleSheets || [])) {
          try { walkRules(sheet.cssRules); } catch {}
        }
        rootVars.forEach((v) => {
          if (/--(bg|surface|paper|ink|text|fg|color|accent|primary|brand|border|line)/i.test(v)) classifyTokens.colorTokens++;
          else if (/--(space|gap|pad|margin|indent)/i.test(v)) classifyTokens.spaceTokens++;
          else if (/--(font|type|text-size|leading|lh)/i.test(v)) classifyTokens.typeTokens++;
          else if (/--(radius|round|corner)/i.test(v)) classifyTokens.radiusTokens++;
        });
        const totalColorExpr = varUsageCount + hardcodedColorCount;
        const tokenAdoptionPct = totalColorExpr ? Math.round((varUsageCount * 100) / totalColorExpr) : (rootVars.size > 0 ? 100 : 0);

        const spacingSamples = [];
        const FINE_ALLOWED = new Set([0, 1, 2, 6, 10, 14]);
        document.querySelectorAll('main, section, header, nav, article, aside, .card, .panel, form, ul').forEach((el) => {
          if (!isVisible(el) || spacingSamples.length >= 40) return;
          const cs = getComputedStyle(el);
          [cs.paddingTop, cs.paddingBottom, cs.paddingLeft, cs.paddingRight, cs.rowGap, cs.columnGap].forEach((val) => {
            const px = Math.round(parseFloat(val));
            if (Number.isFinite(px) && px > 0 && px <= 160) spacingSamples.push(px);
          });
        });
        const offGridSamples = spacingSamples.filter((px) => !FINE_ALLOWED.has(px) && px % 4 !== 0);
        const offGridSpacingRatio = spacingSamples.length ? Number((offGridSamples.length / spacingSamples.length).toFixed(2)) : 0;

        // 5. Truncated Edge-Crop Media & Editorial Section Whitespace Rhythm
        const truncatedStripImages = [];
        document.querySelectorAll('main img, section img, figure img').forEach((img) => {
          if (!isVisible(img)) return;
          if (img.getAttribute('data-decorative-divider') === 'true') return;
          const r = img.getBoundingClientRect();
          if (r.width < 320 || r.height <= 0) return;
          const natW = Number(img.naturalWidth || 0);
          const natH = Number(img.naturalHeight || 0);
          const renRatio = r.width / Math.max(1, r.height);
          const natRatio = natW > 0 && natH > 0 ? natW / natH : 0;
          const isTruncatedRender = renRatio >= 5.0 && r.height < 220;
          const isTruncatedNatural = natRatio >= 5.0 && natH > 0 && natH < 220;
          if (isTruncatedRender || isTruncatedNatural) {
            truncatedStripImages.push({
              src: (img.getAttribute('src') || '').slice(0, 80),
              rendered: Math.round(r.width) + 'x' + Math.round(r.height),
              natural: natW + 'x' + natH,
            });
          }
        });

        const sectionPadYSamples = [];
        document.querySelectorAll('section').forEach((sec) => {
          if (!isVisible(sec)) return;
          const r = sec.getBoundingClientRect();
          if (r.height < 180) return;
          const cs = getComputedStyle(sec);
          const pad = Math.round(((parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0)) * 0.5);
          sectionPadYSamples.push(pad);
        });
        sectionPadYSamples.sort((a, b) => a - b);
        const medianSectionPadY = sectionPadYSamples.length
          ? sectionPadYSamples[Math.floor(sectionPadYSamples.length / 2)]
          : null;

        return {
          mediaIntegrity: {
            truncatedStripImages,
            sectionCount: sectionPadYSamples.length,
            medianSectionPadY,
          },
          typography: {
            fontFamilies: Array.from(fontSet).slice(0, 10),
            fontFamilyCount: fontSet.size,
            distinctFontSizeCount: sizeBuckets.size,
            h1ToBodyRatio,
            cjkBlocksCount,
            cjkKeepAllMissingCount,
            overwideProseCount,
            tightLineHeightCount,
            numericCellsCount,
            nonTabularNumericCount,
          },
          writing: {
            vagueCtaLabels,
            vaguePrimaryCta,
            placeholderLeaks,
            deadEndStateCopyCount,
          },
          iconography: {
            strokeWidthMin: strokeWidths.length ? Math.min(...strokeWidths) : null,
            strokeWidthMax: strokeWidths.length ? Math.max(...strokeWidths) : null,
            strokeSamples: strokeWidths.length,
            uiStrokeMin: uiStrokeWidths.length ? Math.min(...uiStrokeWidths) : null,
            uiStrokeMax: uiStrokeWidths.length ? Math.max(...uiStrokeWidths) : null,
            uiStrokeSamples: uiStrokeWidths.length,
            opticalRatioMin: opticalRatios.length ? Math.min(...opticalRatios) : null,
            opticalRatioMax: opticalRatios.length ? Math.max(...opticalRatios) : null,
            unlabeledIconButtons,
          },
          designSystem: {
            rootVarCount: rootVars.size,
            ...classifyTokens,
            varUsageCount,
            hardcodedColorCount,
            tokenAdoptionPct,
            spacingSamplesCount: spacingSamples.length,
            offGridSpacingRatio,
            fluidSpacingRuleCount,
            fluidSpacingExempt: fluidSpacingRuleCount >= 2,
          },
        };
      })()`);
    }, { width: 1440, height: 900, timeoutMs: 35000, settleMs: 1100 });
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

  const t = craftTelemetry.typography;
  const w = craftTelemetry.writing;
  const ic = craftTelemetry.iconography;
  const ds = craftTelemetry.designSystem;
  const mi = craftTelemetry.mediaIntegrity || { truncatedStripImages: [], sectionCount: 0, medianSectionPadY: null };

  if (mi.truncatedStripImages && mi.truncatedStripImages.length > 0) {
    const sample = mi.truncatedStripImages[0];
    addViolation(
      'ASSET_TRUNCATED_EDGE_CROP',
      20,
      `${mi.truncatedStripImages.length} half-cropped strip image(s) detected (e.g. ${sample.src} rendered=${sample.rendered}, natural=${sample.natural})`,
      true
    );
  }
  if (profile === 'narrative-funnel' && mi.sectionCount >= 3 && mi.medianSectionPadY !== null && mi.medianSectionPadY < 40) {
    addViolation(
      'WHITESPACE_CRAMPED_SECTIONS',
      8,
      `Editorial median vertical section padding is ${mi.medianSectionPadY}px (< 40px breather rhythm)`,
      false
    );
  }

  if (t.fontFamilyCount >= 4) {
    addViolation('TYPO_FONT_CHAOS', 10, `fontFamilyCount=${t.fontFamilyCount} (${t.fontFamilies.slice(0, 4).join(', ')})`, false);
  }
  if (t.cjkBlocksCount >= 2 && t.cjkKeepAllMissingCount / t.cjkBlocksCount > 0.5) {
    addViolation('TYPO_CJK_MISSING_KEEP_ALL', 10, `${t.cjkKeepAllMissingCount}/${t.cjkBlocksCount} Korean text blocks lack word-break: keep-all`, false);
  }
  if (t.overwideProseCount >= 1) {
    addViolation('TYPO_MEASURE_TOO_WIDE', 10, `${t.overwideProseCount} prose paragraph(s) exceed 62ch optimal reading measure`, false);
  }
  if (t.tightLineHeightCount >= 1) {
    addViolation('TYPO_TIGHT_LINE_HEIGHT', 8, `${t.tightLineHeightCount} long body block(s) have line-height < 1.35`, false);
  }
  if (t.numericCellsCount >= 4 && t.nonTabularNumericCount >= 4) {
    addViolation('TYPO_MISSING_TABULAR_NUMS', 8, `${t.nonTabularNumericCount}/${t.numericCellsCount} numeric KPI/table cells lack tabular-nums`, false);
  }
  if (t.distinctFontSizeCount >= 11) {
    addViolation('TYPO_SCALE_FRAGMENTATION', 8, `${t.distinctFontSizeCount} uncoordinated font-size buckets detected`, false);
  }
  if (t.h1ToBodyRatio !== null && t.h1ToBodyRatio < 1.5) {
    addViolation('TYPO_WEAK_HEADING_SCALE', 10, `h1/body size ratio=${t.h1ToBodyRatio}x (< 1.5x)`, false);
  }

  if (w.vagueCtaLabels.length > 0) {
    const crit = w.vagueCtaLabels.length >= 2 || w.vaguePrimaryCta;
    addViolation('WRITING_VAGUE_CTA_LABEL', 12, `Vague CTA labels: ${w.vagueCtaLabels.join(', ')}`, crit);
  }
  if (w.placeholderLeaks.length > 0) {
    addViolation('WRITING_PLACEHOLDER_LEAK', 25, `Unfinished placeholder text: ${w.placeholderLeaks.join(', ')}`, true);
  }
  if (w.deadEndStateCopyCount > 0) {
    addViolation('WRITING_DEAD_END_STATE_COPY', 8, `${w.deadEndStateCopyCount} empty/error block(s) lack descriptive copy & recovery CTA`, false);
  }

  const hasUiStrokeMismatch =
    ic.uiStrokeSamples >= 3 && ic.uiStrokeMax !== null && ic.uiStrokeMin !== null && ic.uiStrokeMax - ic.uiStrokeMin >= 1.15;
  const hasOpticalRatioMismatch =
    ic.uiStrokeSamples < 3 &&
    ic.strokeSamples >= 3 &&
    ic.opticalRatioMax !== null &&
    ic.opticalRatioMin !== null &&
    ic.opticalRatioMax / Math.max(0.01, ic.opticalRatioMin) >= 2.2;
  if (hasUiStrokeMismatch || hasOpticalRatioMismatch) {
    addViolation(
      'ICON_STROKE_INCONSISTENCY',
      10,
      hasUiStrokeMismatch
        ? `UI icon stroke-width spans ${ic.uiStrokeMin}px..${ic.uiStrokeMax}px`
        : `Optical icon stroke ratio spans ${ic.opticalRatioMin}..${ic.opticalRatioMax}`,
      false
    );
  }
  if (ic.unlabeledIconButtons.length > 0) {
    addViolation('ICON_UNLABELED_BUTTON', 15, `${ic.unlabeledIconButtons.length} icon-only button(s) missing accessible label (${ic.unlabeledIconButtons.slice(0, 3).join(', ')})`, true);
  }

  if (ds.rootVarCount === 0 && ds.hardcodedColorCount >= 8) {
    addViolation('SYSTEM_ZERO_DESIGN_TOKENS', 15, `0 :root CSS tokens vs ${ds.hardcodedColorCount} hardcoded color literals`, ds.hardcodedColorCount >= 10);
  }
  if (!ds.fluidSpacingExempt && ds.spacingSamplesCount >= 8 && ds.offGridSpacingRatio > 0.45) {
    addViolation('SYSTEM_CHAOTIC_SPACING', 8, `offGridSpacingRatio=${ds.offGridSpacingRatio} (${ds.spacingSamplesCount} samples break 4px rhythm)`, false);
  }

  const rCraft = Math.max(0, Math.min(100, 100 - deductions));
  const craftPass = rCraft >= 85 && criticalViolations.length === 0;
  const targetLabel = path.basename(path.resolve(targetArg));
  const redesignBrief = buildRedesignBrief({ auditType: 'craft', targetLabel, profile, violations });

  const badgeHtml = violations.length
    ? violations.map((v) => `<div class="v ${v.severity}"><b>${escapeHtml(v.code)} (-${v.penalty})</b><span>${escapeHtml(v.detail)}</span></div>`).join('')
    : '<div class="v ok"><b>ALL CRAFT & TOKEN BUDGETS PASSED</b><span>CJK typesetting, clear CTA copy, unified SVG icons & :root tokens verified</span></div>';

  const hypoHtml = redesignBrief.hypotheses.length
    ? redesignBrief.hypotheses
        .map((h) => `<div class="h"><b>가설 ${escapeHtml(h.slot)} · ${escapeHtml(h.code)}</b><span>${escapeHtml(h.hypothesis)}</span></div>`)
        .join('')
    : '<div class="h"><b>상태 양호</b><span>현재 서체·문구·아이콘·토큰 규격을 유지한 채 실사용자 과업만 확인하세요.</span></div>';

  const sheetPath = path.join(outDir, 'craft-audit-sheet.png');
  const sheetHtml = `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
    * { box-sizing:border-box; }
    body { margin:0; padding:24px 28px; background:#0D1017; color:#F3F4F6; font-family:-apple-system, "Segoe UI", sans-serif; }
    .hdr { display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #262C38; padding-bottom:12px; margin-bottom:16px; }
    .score { font-family:Consolas, monospace; font-size:18px; font-weight:700; color:${craftPass ? '#34D399' : '#F87171'}; }
    .metrics { display:grid; grid-template-columns:repeat(6, 1fr); gap:10px; margin-bottom:14px; }
    .m { background:#141821; border:1px solid #262C38; border-radius:7px; padding:10px 12px; }
    .ml { font-size:11px; color:#9CA3AF; }
    .mv { font-size:16px; font-weight:700; margin-top:3px; font-family:Consolas, monospace; }
    .body-grid { display:grid; grid-template-columns:1.15fr 0.85fr; gap:16px; align-items:start; }
    .shot { background:#141821; border:1px solid #262C38; border-radius:8px; padding:10px; }
    .shot img { width:100%; height:auto; display:block; border-radius:4px; background:#fff; }
    .vlist { display:flex; flex-direction:column; gap:8px; margin-bottom:12px; }
    .v { padding:9px 12px; border-radius:7px; border:1px solid #374151; background:#141821; font-size:12px; display:flex; flex-direction:column; gap:3px; }
    .v.critical { border-color:#EF4444; background:#231318; }
    .v.warning { border-color:#F59E0B; background:#211B11; }
    .v.ok { border-color:#10B981; background:#10221C; }
    .v b, .h b { font-family:Consolas, monospace; color:#F9FAFB; font-size:12px; }
    .v span, .h span { color:#D1D5DB; font-size:12px; line-height:1.45; }
    .brief { background:#111726; border:1px solid #293548; border-radius:8px; padding:12px; display:flex; flex-direction:column; gap:8px; }
    .brief-title { font-size:11px; letter-spacing:0.06em; color:#6EE7B7; font-weight:700; }
    .h { display:flex; flex-direction:column; gap:2px; padding-top:4px; border-top:1px solid #1E293B; }
    .task { font-size:12px; color:#93C5FD; border-top:1px solid #1E293B; padding-top:6px; }
  </style></head><body>
    <div class="hdr">
      <div><div style="font-size:12px;color:#9CA3AF;">DESIGNFLOW v0.8.1 · CDP CRAFT, TYPOGRAPHY, WRITING & TOKEN AUDIT (${escapeHtml(profile)})</div><div style="font-size:15px;font-weight:600;margin-top:3px;">${escapeHtml(targetLabel)}</div></div>
      <div class="score">craftPass=${craftPass} · R_craft=${rCraft}/100</div>
    </div>
    <div class="metrics">
      <div class="m"><div class="ml">Fonts / Sizes</div><div class="mv">${t.fontFamilyCount} / ${t.distinctFontSizeCount}</div></div>
      <div class="m"><div class="ml">CJK keep-all Miss</div><div class="mv">${t.cjkKeepAllMissingCount}/${t.cjkBlocksCount}</div></div>
      <div class="m"><div class="ml">Non-Tabular Nums</div><div class="mv">${t.nonTabularNumericCount}/${t.numericCellsCount}</div></div>
      <div class="m"><div class="ml">Vague / Dummy Copy</div><div class="mv">${w.vagueCtaLabels.length} / ${w.placeholderLeaks.length}</div></div>
      <div class="m"><div class="ml">Unlabeled Icons</div><div class="mv">${ic.unlabeledIconButtons.length}</div></div>
      <div class="m"><div class="ml">:root Tokens / Adopt</div><div class="mv">${ds.rootVarCount} / ${ds.tokenAdoptionPct}%</div></div>
    </div>
    <div class="body-grid">
      <div class="shot"><img src="${fileToDataUri(desktopPng)}" /></div>
      <div>
        <div class="vlist">${badgeHtml}</div>
        <div class="brief">
          <div class="brief-title">ANMOK TOP-2 REDESIGN HYPOTHESES</div>
          ${hypoHtml}
          <div class="task"><b>검증 과제:</b> ${escapeHtml(redesignBrief.verificationTask)}</div>
        </div>
      </div>
    </div>
  </body></html>`;
  runChromeScreenshotFromHtml(sheetHtml, sheetPath, { width: 1560, height: 1000, virtualTimeMs: 1800 });

  const report = {
    schemaVersion: 'designflow-craft-audit-v1',
    target: targetArg,
    profile,
    craftPass,
    rCraft,
    ...craftTelemetry,
    violations,
    criticalViolations,
    redesignBrief,
    paths: {
      desktopPng,
      sheetPath,
    },
  };
  const outJson = path.join(outDir, 'craft-audit.json');
  fs.writeFileSync(outJson, JSON.stringify(report, null, 2), 'utf8');
  console.log(`[AUDIT-CRAFT] craftPass=${craftPass} | R_craft=${rCraft}/100 | Fonts=${t.fontFamilyCount} | RootVars=${ds.rootVarCount} | VagueCTA=${w.vagueCtaLabels.length} | UnlabeledIcons=${ic.unlabeledIconButtons.length} -> ${sheetPath}`);
  console.log(JSON.stringify(report, null, 2));

  if (strict && !craftPass) {
    process.exit(1);
  }
  return report;
}
