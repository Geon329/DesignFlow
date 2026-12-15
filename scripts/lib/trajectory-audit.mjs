import fs from 'node:fs';
import path from 'node:path';
import { buildRedesignBrief } from './hypotheses.mjs';

export const BEAT_PROGRESS_STOPS = [0, 0.06, 0.15, 0.28, 0.44, 0.62, 0.80, 0.96];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Self-contained async browser probe script (safe for CDP Runtime.evaluate and Playwright page.evaluate).
 * Sweeps the entire 0% -> 100% document trajectory instead of isolated hero snapshots.
 */
export function getBrowserTrajectoryProbeScript({ sampleCount = 21 } = {}) {
  const nStops = Math.max(8, Math.min(41, Number(sampleCount) || 21));
  return `(async () => {
    const waitFrame = (ms = 65) => new Promise((res) => requestAnimationFrame(() => setTimeout(res, ms)));
    const vw = window.innerWidth || document.documentElement.clientWidth || 1440;
    const vh = window.innerHeight || 900;
    const barba = document.querySelector('.barba-container');
    const measureDocH = () => Math.max(
      document.documentElement ? document.documentElement.scrollHeight : 0,
      document.body ? document.body.scrollHeight : 0,
      barba ? Math.round(barba.getBoundingClientRect().height) : 0,
      vh
    );
    const initialDocH = measureDocH();
    const maxScroll = Math.max(0, initialDocH - vh);

    const parseRgb = (cssColor) => {
      if (!cssColor || cssColor === 'transparent') return null;
      const m = /rgba?\\(\\s*(\\d+)\\s*,\\s*(\\d+)\\s*,\\s*(\\d+)(?:\\s*,\\s*([\\d.]+))?\\s*\\)/i.exec(cssColor);
      if (!m) return null;
      return {
        r: Number(m[1]),
        g: Number(m[2]),
        b: Number(m[3]),
        a: m[4] !== undefined ? Number(m[4]) : 1,
      };
    };

    const isChromaticOrHeavyBlock = (c) => {
      if (!c || c.a < 0.42) return false;
      const max = Math.max(c.r, c.g, c.b);
      const min = Math.min(c.r, c.g, c.b);
      const sat = max - min;
      const lum = (0.299 * c.r + 0.587 * c.g + 0.114 * c.b);
      if (lum > 236 && sat < 24) return false;
      if (lum < 22 && sat < 18) return false;
      return sat >= 24 || (lum >= 22 && lum <= 140);
    };

    const isNearWhiteBlock = (c) => {
      if (!c || c.a < 0.8) return false;
      return c.r >= 240 && c.g >= 240 && c.b >= 240;
    };

    const isClippedHidden = (clipStr) => {
      if (!clipStr || clipStr === 'none') return false;
      const m = /inset\\(([^)]+)\\)/i.exec(clipStr);
      if (!m) return false;
      const parts = m[1].trim().split(/\\s+/);
      const top = parseFloat(parts[0]) || 0;
      if (parts.length === 1 && top >= 48) return true;
      if (parts.length >= 2) {
        const bottom = parts[2] ? parseFloat(parts[2]) || 0 : top;
        const left = parseFloat(parts[1]) || 0;
        const right = parts[3] ? parseFloat(parts[3]) || 0 : left;
        if (top + bottom >= 92 || left + right >= 92) return true;
      }
      return false;
    };

    // Container geometry telemetry
    const mainEl = document.querySelector('main') || barba || document.body;
    const mainRect = mainEl ? mainEl.getBoundingClientRect() : { left: 0, width: vw };
    const innerSections = Array.from(document.querySelectorAll('main > section, .barba-container > section, .barba-container > div'));
    let maxCenteredMargin = 0;
    innerSections.forEach((sec) => {
      const r = sec.getBoundingClientRect();
      const cs = getComputedStyle(sec);
      if (cs.display === 'none' || r.height < 40) return;
      const mx = Math.max(parseFloat(cs.marginLeft) || 0, parseFloat(cs.marginRight) || 0);
      if (mx > maxCenteredMargin && r.width < vw - 140) maxCenteredMargin = Math.max(maxCenteredMargin, mx);
    });
    const containerLayout = {
      viewportWidth: vw,
      viewportHeight: vh,
      docHeight: initialDocH,
      aspectRatioHeightToWidth: +(initialDocH / Math.max(1, vw)).toFixed(2),
      containerMode: maxCenteredMargin >= 110 && mainRect.width < vw - 120 ? 'centered-max-width' : 'full-bleed',
      maxWidthPx: Math.round(mainRect.width),
    };

    // Assign stable IDs to carrier / moving graphic elements and 2-layer occlusion elements
    const carrierNodes = Array.from(document.querySelectorAll('.snake-parallax-container, .pattern-snake, [data-snake-speed], [data-snake-back], [data-occlusion-front], [data-scroll-scrub], .pillar, .snake-inset, section img, section figure'));
    carrierNodes.forEach((el, idx) => {
      if (!el.dataset.dfTrackId) el.dataset.dfTrackId = 'tr-' + idx;
    });

    // Build candidate 2-layer parallax occlusion pairs ([data-snake-back] behind [data-occlusion-front])
    const occlusionPairs = [];
    const backNodes = Array.from(document.querySelectorAll('[data-snake-back], .pattern-snake'));
    const frontNodes = Array.from(document.querySelectorAll('[data-occlusion-front], figure.notched-media-stage, .work-swiper'));
    backNodes.forEach((bEl, bi) => {
      const br = bEl.getBoundingClientRect();
      if (br.height < 220) return;
      const bScope = bEl.closest('section, article, .story-band') || bEl.parentElement;
      frontNodes.forEach((fEl, fi) => {
        if (bEl === fEl || bEl.contains(fEl) || fEl.contains(bEl)) return;
        const fr = fEl.getBoundingClientRect();
        if (fr.width < 280 || fr.height < 180) return;
        const fScope = fEl.closest('section, article, .story-band') || fEl.parentElement;
        const sameSection = bScope && fScope && (bScope === fScope || bScope.contains(fScope) || fScope.contains(bScope));
        if (!sameSection) return;
        occlusionPairs.push({
          key: 'occ-' + bi + '-' + fi,
          backEl: bEl,
          frontEl: fEl,
          minOverlap: Infinity,
          maxOverlap: 0,
          minDeltaTop: Infinity,
          maxDeltaTop: -Infinity,
        });
      });
    });

    // Temporal At-Rest probe at y=0 (1100ms dwell without scrolling)
    const sampleCanvasSig = (cvs) => {
      try {
        if (!cvs || !cvs.width || !cvs.height) return null;
        const tc = document.createElement('canvas');
        tc.width = 8;
        tc.height = 8;
        const tctx = tc.getContext('2d');
        tctx.drawImage(cvs, 0, 0, 8, 8);
        return Array.from(tctx.getImageData(0, 0, 8, 8).data).reduce((acc, v, i) => acc + v * ((i % 7) + 1), 0);
      } catch {
        return null;
      }
    };
    const heroEl0 = document.querySelector('#hero, .pattern-component, main > section:first-child');
    const heroRect0 = heroEl0 ? heroEl0.getBoundingClientRect() : null;
    const heroViewportFillRatio = heroRect0 ? +(heroRect0.height / Math.max(1, vh)).toFixed(2) : 0;
    const heroVideo0 = document.querySelector('#hero video, .pattern-component video');
    const heroCanvas0 = document.querySelector('#hero canvas, .hero-cinema-canvas, [data-cinema-reel]');
    const vTime0 = heroVideo0 ? Number(heroVideo0.currentTime || 0) : null;
    const cSig0 = sampleCanvasSig(heroCanvas0);
    const cAttr0 = heroCanvas0 ? heroCanvas0.getAttribute('data-cinema-reel') : '';
    const hClass0 = heroEl0 ? String(heroEl0.className || '') : '';
    await waitFrame(1100);
    const vTime1 = heroVideo0 ? Number(heroVideo0.currentTime || 0) : null;
    const cSig1 = sampleCanvasSig(heroCanvas0);
    const cAttr1 = heroCanvas0 ? heroCanvas0.getAttribute('data-cinema-reel') : '';
    const hClass1 = heroEl0 ? String(heroEl0.className || '') : '';
    const heroVideoPlaying = Boolean(heroVideo0 && vTime1 !== null && vTime0 !== null && (vTime1 - vTime0 > 0.2 || !heroVideo0.paused));
    const heroCanvasActive = Boolean(
      heroCanvas0 &&
      (cAttr1 === 'active' || cAttr0 === 'active' || (cSig0 !== null && cSig1 !== null && Math.abs(cSig1 - cSig0) > 12))
    );
    const heroClassSwitched = hClass0 !== hClass1 && /cinema|started|revealed/i.test(hClass1);
    const heroAutonomousCinema = Boolean(heroVideoPlaying || heroCanvasActive || heroClassSwitched);

    const moveScrollTo = async (targetSy) => {
      const sy = Math.max(0, Math.min(maxScroll, Math.round(targetSy)));
      window.scrollTo({ top: sy, left: 0, behavior: 'instant' });
      if (typeof window.__ceilingUpdateScrollMotion === 'function') {
        window.__ceilingUpdateScrollMotion(sy);
      }
      await waitFrame(70);
      const actualWindowY = Math.round(window.scrollY || window.pageYOffset || 0);
      const barbaY = barba ? Math.round(-barba.getBoundingClientRect().top) : 0;
      const currentY = Math.max(actualWindowY, barbaY);
      if (Math.abs(currentY - sy) > Math.max(140, vh * 0.35)) {
        // Fallback dispatch wheel deltas in chunks for virtual smooth-scroll pages
        const delta = sy - currentY;
        const stepSize = delta >= 0 ? 320 : -320;
        const steps = Math.min(28, Math.ceil(Math.abs(delta) / 320));
        for (let s = 0; s < steps; s++) {
          const remaining = sy - Math.max(Math.round(window.scrollY || 0), barba ? Math.round(-barba.getBoundingClientRect().top) : 0);
          if (Math.abs(remaining) < 60) break;
          window.dispatchEvent(new WheelEvent('wheel', { deltaY: Math.sign(remaining) * Math.min(Math.abs(remaining), Math.abs(stepSize)), bubbles: true, cancelable: true }));
          await waitFrame(35);
        }
      }
      await waitFrame(55);
      return Math.max(Math.round(window.scrollY || 0), barba ? Math.round(-barba.getBoundingClientRect().top) : 0);
    };

    // Sample uniform stops across 0% -> 100%
    const pacingWave = [];
    const carrierSamples = new Map();
    const heroStates = [];
    const wordSlotSnapshots = [];
    const GW = 28;
    const GH = 16;

    const sampleViewport = (p, actualSy) => {
      const mediaRects = [];
      const graphicRects = [];
      const whiteCutoutRects = [];
      const textRects = [];
      let maxFontPx = 0;
      let interactiveCount = 0;
      let alienSaaSCount = 0;

      // Media elements (photographic img / video / active hero canvas)
      document.querySelectorAll('img, video, canvas').forEach((el) => {
        if (el.closest('dialog:not([open]), [hidden]')) return;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.22) return;
        if (isClippedHidden(cs.clipPath)) return;
        const r = el.getBoundingClientRect();
        if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) return;
        if (r.width < 64 || r.height < 48) return;
        if (el.tagName === 'CANVAS') {
          const isHeroCinemaCanvas = el.matches('#hero canvas, .hero-cinema-canvas, [data-cinema-reel="active"]');
          if (!isHeroCinemaCanvas || r.width < 320 || r.height < 240) return;
        }
        if (el.tagName === 'IMG') {
          const src = String(el.currentSrc || el.getAttribute('src') || '');
          if (/\\.svg(\\?|$)/i.test(src) || src.startsWith('data:image/svg')) return;
          if (!el.complete || (el.naturalWidth || 0) < 320) return;
        }
        mediaRects.push({ l: r.left, t: r.top, r: r.right, b: r.bottom });
      });

      // White cutout masks (pattern-gap etc.)
      document.querySelectorAll('.pattern-gap, [data-pattern-gap]').forEach((el) => {
        if (el.closest('dialog:not([open]), [hidden]')) return;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.5) return;
        const bg = parseRgb(cs.backgroundColor);
        if (!isNearWhiteBlock(bg)) return;
        const r = el.getBoundingClientRect();
        if (r.bottom <= 0 || r.top >= vh || r.width < 12 || r.height < 12) return;
        whiteCutoutRects.push({ l: r.left, t: r.top, r: r.right, b: r.bottom });
      });

      // Flat geometric color blocks
      document.querySelectorAll('div, span, a, section > div, figure').forEach((el) => {
        if (el.closest('dialog:not([open]), [hidden], header, nav')) return;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.35) return;
        if (isClippedHidden(cs.clipPath)) return;
        const r = el.getBoundingClientRect();
        if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) return;
        if (r.width < 28 || r.height < 16 || r.width * r.height > vw * vh * 0.96) return;
        const bg = parseRgb(cs.backgroundColor);
        if (!isChromaticOrHeavyBlock(bg)) return;
        // Skip small pill badges or bordered SaaS cards
        if ((parseFloat(cs.borderTopWidth) || 0) > 0 && r.height < 140) return;
        graphicRects.push({ l: r.left, t: r.top, r: r.right, b: r.bottom });
      });

      // Typography & visible text boxes
      document.querySelectorAll('h1, h2, h3, h4, p, li, a, button, span').forEach((el) => {
        if (el.closest('dialog:not([open]), [hidden], header, nav, svg')) return;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.2) return;
        const txt = (el.textContent || '').replace(/\\s+/g, ' ').trim();
        if (txt.length < 2) return;
        // Only count leaf-ish text containers or heading blocks
        if (el.tagName === 'DIV' || (el.tagName === 'SPAN' && el.children.length > 0 && el.closest('h1,h2,h3,p,a,button'))) return;
        const r = el.getBoundingClientRect();
        if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw || r.width < 8 || r.height < 8) return;
        const fs = parseFloat(cs.fontSize) || 16;
        if (fs > maxFontPx) maxFontPx = fs;
        if (r.width < vw * 0.92 && r.height < vh * 0.75) {
          textRects.push({ l: r.left, t: r.top, r: r.right, b: r.bottom });
        }
      });

      // Interactive controls & alien L1 SaaS widget count (in viewport)
      document.querySelectorAll('button, a[href], input, select, textarea, [role="tab"], [role="button"]').forEach((el) => {
        if (el.closest('dialog:not([open]), [hidden], header')) return;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.15) return;
        const r = el.getBoundingClientRect();
        if (r.bottom <= 0 || r.top >= vh || r.width < 8 || r.height < 8) return;
        interactiveCount++;
      });

      document.querySelectorAll('main input:not([type="hidden"]), main select, main table, main .stat-row, main [data-kpi], main [class*="kpi"], main [class*="calculator"], main [class*="estimator"]').forEach((el) => {
        if (el.closest('dialog, [hidden], [data-drawer]')) return;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.1) return;
        const r = el.getBoundingClientRect();
        if (r.bottom > 0 && r.top < vh && r.width > 12 && r.height > 12) alienSaaSCount++;
      });

      // 28x16 rasterized spatial occupancy (handles occlusion cleanly)
      let mediaCells = 0;
      let graphicCells = 0;
      let textCells = 0;
      const inAny = (arr, x, y) => {
        for (let k = 0; k < arr.length; k++) {
          const b = arr[k];
          if (x >= b.l && x <= b.r && y >= b.t && y <= b.b) return true;
        }
        return false;
      };
      for (let gy = 0; gy < GH; gy++) {
        const y = ((gy + 0.5) / GH) * vh;
        for (let gx = 0; gx < GW; gx++) {
          const x = ((gx + 0.5) / GW) * vw;
          if (inAny(graphicRects, x, y)) graphicCells++;
          else if (inAny(whiteCutoutRects, x, y)) { /* exposed negative gap */ }
          else if (inAny(mediaRects, x, y)) mediaCells++;
          else if (inAny(textRects, x, y)) textCells++;
        }
      }
      const totalCells = GW * GH;
      const mediaCoverage = +(mediaCells / totalCells).toFixed(3);
      const graphicBlockCoverage = +(graphicCells / totalCells).toFixed(3);
      const textDensity = +((textCells * 0.65) / totalCells).toFixed(3);
      const whitespaceRatio = +(Math.max(0, 1 - Math.min(0.98, mediaCoverage + graphicBlockCoverage + textDensity))).toFixed(3);

      // Track transforms across stops
      document.querySelectorAll('[data-df-track-id]').forEach((el) => {
        const id = el.dataset.dfTrackId;
        const cs = getComputedStyle(el);
        const tr = cs.transform || 'none';
        let ty = 0;
        let tx = 0;
        if (tr.startsWith('matrix(')) {
          const vals = tr.slice(7, -1).split(',').map(Number);
          if (vals.length === 6 && Number.isFinite(vals[5])) {
            tx = vals[4];
            ty = vals[5];
          }
        }
        const rect = el.getBoundingClientRect();
        if (!carrierSamples.has(id)) {
          carrierSamples.set(id, { tag: el.tagName.toLowerCase(), cls: String(el.className || '').slice(0, 48), minTy: ty, maxTy: ty, minTx: tx, maxTx: tx, minTop: rect.top, maxTop: rect.top, stops: 0 });
        }
        const st = carrierSamples.get(id);
        st.minTy = Math.min(st.minTy, ty);
        st.maxTy = Math.max(st.maxTy, ty);
        st.minTx = Math.min(st.minTx, tx);
        st.maxTx = Math.max(st.maxTx, tx);
        st.stops++;
      });

      const heroPattern = document.querySelector('.pattern-component, #hero, [data-mask-reveal]');
      if (p <= 0.2) {
        const heroCls = heroPattern ? String(heroPattern.className || '') : '';
        const maskAttr = heroPattern ? (heroPattern.getAttribute('data-mask-reveal') || '') : '';
        heroStates.push({
          p: +p.toFixed(3),
          scrollY: actualSy,
          graphicBlockCoverage,
          mediaCoverage,
          maskActive: /pattern-video-started|is-revealed/i.test(heroCls) || maskAttr === 'active',
        });
      }

      // Check kinetic keyword cadence candidate text
      const kineticCandidate = document.querySelector('[data-kinetic-word], .collective-word, .kinetic-word, .words-wrap');
      if (kineticCandidate) {
        wordSlotSnapshots.push((kineticCandidate.textContent || '').trim());
      }

      // Sample 2-layer parallax occlusion overlaps at each stop
      for (const pair of occlusionPairs) {
        const br = pair.backEl.getBoundingClientRect();
        const fr = pair.frontEl.getBoundingClientRect();
        const horizOverlap = Math.min(br.right, fr.right) - Math.max(br.left, fr.left);
        if (horizOverlap < 120) continue;
        const vertOverlap = Math.max(0, Math.min(br.bottom, fr.bottom) - Math.max(br.top, fr.top));
        const deltaTop = fr.top - br.top;
        pair.minOverlap = Math.min(pair.minOverlap, vertOverlap);
        pair.maxOverlap = Math.max(pair.maxOverlap, vertOverlap);
        pair.minDeltaTop = Math.min(pair.minDeltaTop, deltaTop);
        pair.maxDeltaTop = Math.max(pair.maxDeltaTop, deltaTop);
      }

      return {
        p: +p.toFixed(3),
        scrollY: actualSy,
        mediaCoverage,
        graphicBlockCoverage,
        textDensity,
        whitespaceRatio,
        maxFontSizePx: Math.round(maxFontPx || 16),
        displayRatio: +(Math.max(1, (maxFontPx || 16) / 16)).toFixed(2),
        interactiveControlCount: interactiveCount,
        alienSaaSWidgetCount: alienSaaSCount,
      };
    };

    for (let i = 0; i < ${nStops}; i++) {
      const p = i / (${nStops} - 1);
      const actualSy = await moveScrollTo(p * maxScroll);
      const sample = sampleViewport(p, actualSy);
      pacingWave.push(sample);
    }

    // Temporal dwell check near top manifesto for vertical rolling drum (620ms)
    await moveScrollTo(Math.min(maxScroll, Math.round(vh * 0.92)));
    const drumEl = document.querySelector('[data-kinetic-drum], .words-clip, .words-wrap');
    const kineticEl = document.querySelector('[data-kinetic-word], .collective-word, .kinetic-word');
    const drumTrackEl = drumEl ? (drumEl.querySelector('.drum-track, [data-drum-track]') || drumEl.firstElementChild || drumEl) : null;
    const readDrumTy = (node) => {
      if (!node) return 0;
      const tr = getComputedStyle(node).transform || '';
      if (tr.startsWith('matrix(')) {
        const vals = tr.slice(7, -1).split(',').map(Number);
        return Number.isFinite(vals[5]) ? vals[5] : 0;
      }
      return 0;
    };
    const drumChildCount = drumTrackEl ? drumTrackEl.children.length : 0;
    const drumOverflowHidden = drumEl ? (getComputedStyle(drumEl).overflowY === 'hidden' || getComputedStyle(drumEl).overflow === 'hidden') : false;
    const drumTy0 = readDrumTy(drumTrackEl);
    const kineticT0 = kineticEl ? (kineticEl.textContent || '').trim() : null;
    const kineticList = kineticEl ? (kineticEl.getAttribute('data-words') || '').split(',').map((s) => s.trim()).filter(Boolean) : [];
    await waitFrame(650);
    const drumTy1 = readDrumTy(drumTrackEl);
    const kineticT1 = kineticEl ? (kineticEl.textContent || '').trim() : null;
    const verticalRollingDrum = Boolean(
      drumOverflowHidden &&
      (drumChildCount >= 3 || Math.abs(drumTy1 - drumTy0) >= 4)
    );

    // Phase transitions extracted from trajectory
    const phaseTransitions = [];
    const maxHeroGraphic = heroStates.reduce((m, s) => Math.max(m, s.graphicBlockCoverage), 0);
    const minHeroGraphic = heroStates.reduce((m, s) => Math.min(m, s.graphicBlockCoverage), 1);
    const maxHeroMedia = heroStates.reduce((m, s) => Math.max(m, s.mediaCoverage), 0);
    const anyMaskFlag = heroStates.some((s) => s.maskActive);
    const firstHero = heroStates[0] || {};
    if (
      heroAutonomousCinema ||
      (maxHeroGraphic - minHeroGraphic >= 0.12 && (maxHeroMedia >= (firstHero.mediaCoverage || 0) + 0.08 || anyMaskFlag)) ||
      (firstHero.graphicBlockCoverage >= 0.25 && anyMaskFlag)
    ) {
      phaseTransitions.push({
        type: 'solid-to-media-mask-reveal',
        zone: 'hero (p=0.00..0.16)',
        detail: heroAutonomousCinema
          ? 'Hero monogram autonomously ignites live architectural cinema at y=0 (fill=' + heroViewportFillRatio + ')'
          : 'Hero solid color blocks drop ' + maxHeroGraphic + ' -> ' + minHeroGraphic + ' while media coverage rises to ' + maxHeroMedia,
      });
    }

    const uniqueWords = Array.from(new Set(wordSlotSnapshots.concat([kineticT0, kineticT1]).filter(Boolean)));
    if (kineticList.length >= 3 || uniqueWords.length >= 2) {
      phaseTransitions.push({
        type: 'kinetic-word-cadence',
        zone: 'manifesto (p=0.06..0.20)',
        detail: 'Detected kinetic word rotation (' + Math.max(kineticList.length, uniqueWords.length) + ' states)',
      });
    }

    const workPeak = pacingWave.find((s) => s.p >= 0.16 && s.p <= 0.55 && s.mediaCoverage >= 0.34);
    const breatherBeforeWork = pacingWave.find((s) => s.p >= 0.06 && s.p <= 0.32 && s.whitespaceRatio >= 0.45);
    if (workPeak && breatherBeforeWork) {
      phaseTransitions.push({
        type: 'full-bleed-work-stage',
        zone: 'showcase (p=' + workPeak.p + ')',
        detail: 'Quiet whitespace breather (' + breatherBeforeWork.whitespaceRatio + ') opens into high-media stage (' + workPeak.mediaCoverage + ')',
      });
    }

    // Cross-section parallax carriers
    const movingCarriers = [];
    carrierSamples.forEach((st, id) => {
      const spanY = +(st.maxTy - st.minTy).toFixed(1);
      const spanX = +(st.maxTx - st.minTx).toFixed(1);
      if (spanY >= 18 || spanX >= 18) {
        movingCarriers.push({ id, tag: st.tag, cls: st.cls, spanY, spanX });
      }
    });
    const snakeContainers = document.querySelectorAll('.snake-parallax-container, .pattern-snake, [data-snake-speed]').length;

    // Materiality profile (real high-res photos vs vector/procedural substitutes)
    let loadedHighResPhotoCount = 0;
    let svgOrVectorMediaCount = 0;
    const photoGradients = [];
    const seenPhotoSrc = new Set();
    const imgs = Array.from(document.querySelectorAll('img'));
    for (const img of imgs) {
      if (img.closest('dialog:not([open]), header')) continue;
      const src = String(img.currentSrc || img.getAttribute('src') || '');
      const r = img.getBoundingClientRect();
      if (r.width < 60 && r.height < 60 && !img.closest('#hero, .carousel-stage, .snake-inset, section')) continue;
      if (/\\.svg(\\?|$)/i.test(src) || src.startsWith('data:image/svg')) {
        svgOrVectorMediaCount++;
        continue;
      }
      if (img.complete && (img.naturalWidth || 0) >= 800 && (img.naturalHeight || 0) >= 400) {
        if (!seenPhotoSrc.has(src)) {
          seenPhotoSrc.add(src);
          loadedHighResPhotoCount++;
          try {
            const c = document.createElement('canvas');
            c.width = 48;
            c.height = 48;
            const ctx = c.getContext('2d');
            ctx.drawImage(img, 0, 0, 48, 48);
            const data = ctx.getImageData(0, 0, 48, 48).data;
            let gradSum = 0;
            let cnt = 0;
            for (let py = 0; py < 47; py++) {
              for (let px = 0; px < 47; px++) {
                const idx = (py * 48 + px) * 4;
                const rx = (py * 48 + px + 1) * 4;
                const by = ((py + 1) * 48 + px) * 4;
                const l0 = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
                const l1 = 0.299 * data[rx] + 0.587 * data[rx + 1] + 0.114 * data[rx + 2];
                const l2 = 0.299 * data[by] + 0.587 * data[by + 1] + 0.114 * data[by + 2];
                gradSum += Math.abs(l0 - l1) + Math.abs(l0 - l2);
                cnt += 2;
              }
            }
            photoGradients.push(+(gradSum / Math.max(1, cnt)).toFixed(2));
          } catch {
            // CORS external image verified by naturalWidth >= 800
          }
        }
      }
    }
    const videoCount = document.querySelectorAll('video').length;
    const largeInlineSvgs = Array.from(document.querySelectorAll('main svg, section svg')).filter((s) => {
      const r = s.getBoundingClientRect();
      return r.width >= 180 && r.height >= 140;
    }).length;
    svgOrVectorMediaCount += largeInlineSvgs;

    const meanPhotoGradient = photoGradients.length
      ? +(photoGradients.reduce((a, b) => a + b, 0) / photoGradients.length).toFixed(2)
      : (loadedHighResPhotoCount > 0 ? null : 0);

    const flatGraphicBlockTotal = document.querySelectorAll('.pillar, .seg-bar > div, .pattern-snake div, [data-color-block]').length;
    const materialityProfile = {
      loadedHighResPhotoCount,
      videoCount,
      svgOrVectorMediaCount,
      flatGraphicBlockTotal,
      meanPhotoGradient,
      requiresRealPhotoGraphicContrast: (loadedHighResPhotoCount + videoCount >= 3) && flatGraphicBlockTotal >= 4,
    };

    // Spatial Layer Topology v2: notched media stages & parallax occlusion pairs
    const notchedStageSet = new Set();
    document.querySelectorAll('.pattern-gap, [data-pattern-gap]').forEach((gapEl) => {
      if (gapEl.closest('dialog:not([open]), [hidden]')) return;
      const gcs = getComputedStyle(gapEl);
      if (gcs.display === 'none' || gcs.visibility === 'hidden' || parseFloat(gcs.opacity) < 0.5) return;
      const bg = parseRgb(gcs.backgroundColor);
      if (!isNearWhiteBlock(bg)) return;
      const gr = gapEl.getBoundingClientRect();
      if (gr.width < 24 || gr.height < 28) return;
      const host = gapEl.closest('figure, .work-swiper, .showcase-stage, [data-occlusion-front], .notched-media-stage, [data-snake-back], .pattern-snake, .pattern-component, .u-monogram, .arch-monogram');
      if (host) {
        const hr = host.getBoundingClientRect();
        if (hr.width >= 280 && hr.height >= 180) notchedStageSet.add(host);
      }
    });
    const parallaxOcclusionPairCount = occlusionPairs.filter((pair) => {
      if (!Number.isFinite(pair.minOverlap)) return false;
      const overlapDelta = pair.maxOverlap - pair.minOverlap;
      const topDelta = pair.maxDeltaTop - pair.minDeltaTop;
      return Math.max(overlapDelta, topDelta) >= 45 && pair.maxOverlap >= 60;
    }).length;

    // DOM Typography Contract v2
    const medianOf = (arr) => {
      if (!arr.length) return 0;
      const s = [...arr].sort((a, b) => a - b);
      const mid = Math.floor(s.length / 2);
      return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
    };
    const displaySizes = [];
    const sectionH2Sizes = [];
    const proseSizes = [];
    let maxFullWidthParagraphPx = 0;
    let maxFullWidthParagraphRatio = 0;
    const containerRefW = Math.max(320, mainRect.width || vw);
    document.querySelectorAll('main h1, main h2, footer h2, main p, footer p, .hero-title, [data-display-title]').forEach((el) => {
      if (el.closest('dialog, [hidden], header, nav')) return;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.15) return;
      const txt = (el.textContent || '').replace(/\\s+/g, ' ').trim();
      if (txt.length < 3) return;
      const r = el.getBoundingClientRect();
      if (r.width < 20 || r.height < 8) return;
      const fs = Math.round(parseFloat(cs.fontSize) || 16);
      if (el.matches('h1, .hero-title, [data-display-title]')) displaySizes.push(fs);
      if (el.matches('h2')) {
        displaySizes.push(fs);
        sectionH2Sizes.push(fs);
      }
      if (el.matches('p')) {
        const wRatio = +(r.width / containerRefW).toFixed(2);
        if (txt.length >= 24) proseSizes.push(fs);
        if (fs >= 28 && txt.length >= 40) {
          if (wRatio > maxFullWidthParagraphRatio) maxFullWidthParagraphRatio = wRatio;
          if (wRatio >= 0.72 && fs > maxFullWidthParagraphPx) maxFullWidthParagraphPx = fs;
        }
      }
    });

    // Chrome Restraint Contract v2: count visible boxed/filled buttons inside <main> and <footer>
    let l1BoxedButtonCount = 0;
    document.querySelectorAll('main button, main a.btn, main a.button, main [role="button"], footer button, footer a.btn, footer a.button, footer [role="button"], main .theme-toggle-btn, footer .theme-toggle-btn').forEach((el) => {
      if (el.closest('dialog, [hidden], [data-drawer], header, nav')) return;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.15) return;
      const r = el.getBoundingClientRect();
      if (r.width < 12 || r.height < 12) return;
      const bg = parseRgb(cs.backgroundColor);
      const hasFilledBg = Boolean(bg && bg.a >= 0.25);
      const bt = parseFloat(cs.borderTopWidth) || 0;
      const brW = parseFloat(cs.borderRightWidth) || 0;
      const bb = parseFloat(cs.borderBottomWidth) || 0;
      const bl = parseFloat(cs.borderLeftWidth) || 0;
      const hasAllBoxBorder = bt >= 1 && brW >= 1 && bb >= 1 && bl >= 1;
      const hasShadow = cs.boxShadow && cs.boxShadow !== 'none';
      if (hasFilledBg || hasAllBoxBorder || hasShadow) l1BoxedButtonCount++;
    });

    await moveScrollTo(0);

    return {
      schemaVersion: 'designflow-trajectory-v2',
      url: location.href,
      title: document.title || '',
      containerLayout,
      temporalAtRest: {
        heroViewportFillRatio,
        heroAutonomousCinema,
        verticalRollingDrum,
      },
      spatialLayerTopology: {
        notchedMediaStageCount: notchedStageSet.size,
        parallaxOcclusionPairCount,
      },
      domTypographyContract: {
        maxDisplayPx: displaySizes.length ? Math.max(...displaySizes) : 0,
        sectionHeadingMedianPx: medianOf(sectionH2Sizes),
        maxFullWidthParagraphPx,
        maxFullWidthParagraphRatio,
        proseMedianPx: medianOf(proseSizes),
      },
      chromeRestraintContract: {
        l1BoxedButtonCount,
      },
      pacingWave,
      phaseTransitions,
      crossSectionCarriers: {
        snakeContainerCount: snakeContainers,
        movingCarrierCount: movingCarriers.length,
        samples: movingCarriers.slice(0, 12),
      },
      materialityProfile,
    };
  })()`;
}

function interpolateWaveValue(wave, field, targetP) {
  if (!Array.isArray(wave) || wave.length === 0) return 0;
  if (wave.length === 1) return Number(wave[0]?.[field]) || 0;
  const sorted = [...wave].sort((a, b) => a.p - b.p);
  if (targetP <= sorted[0].p) return Number(sorted[0][field]) || 0;
  if (targetP >= sorted[sorted.length - 1].p) return Number(sorted[sorted.length - 1][field]) || 0;
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (targetP >= a.p && targetP <= b.p) {
      const span = Math.max(1e-6, b.p - a.p);
      const t = (targetP - a.p) / span;
      return (Number(a[field]) || 0) * (1 - t) + (Number(b[field]) || 0) * t;
    }
  }
  return Number(sorted[sorted.length - 1][field]) || 0;
}

function renderWaveformSvg(refWave, targetWave, { width = 760, height = 220 } = {}) {
  const padL = 42;
  const padR = 16;
  const padT = 18;
  const padB = 26;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const gridSteps = 21;
  const toPts = (wave, field, scale = 1) =>
    Array.from({ length: gridSteps }, (_, i) => {
      const p = i / (gridSteps - 1);
      const val = Math.max(0, Math.min(1, interpolateWaveValue(wave, field, p) * scale));
      const x = +(padL + p * innerW).toFixed(1);
      const y = +(padT + (1 - val) * innerH).toFixed(1);
      return `${x},${y}`;
    }).join(' ');

  const refMedia = toPts(refWave, 'mediaCoverage');
  const tgtMedia = targetWave ? toPts(targetWave, 'mediaCoverage') : null;
  const refGraphic = toPts(refWave, 'graphicBlockCoverage');
  const tgtGraphic = targetWave ? toPts(targetWave, 'graphicBlockCoverage') : null;
  const refWhite = toPts(refWave, 'whitespaceRatio');
  const tgtWhite = targetWave ? toPts(targetWave, 'whitespaceRatio') : null;

  return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" style="background:#0B0F17;border:1px solid #242C3D;border-radius:8px;display:block;width:100%;height:auto;">
    <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + innerH}" stroke="#334155" stroke-width="1"/>
    <line x1="${padL}" y1="${padT + innerH}" x2="${padL + innerW}" y2="${padT + innerH}" stroke="#334155" stroke-width="1"/>
    <line x1="${padL}" y1="${padT + innerH * 0.5}" x2="${padL + innerW}" y2="${padT + innerH * 0.5}" stroke="#1E293B" stroke-dasharray="4 4"/>
    <text x="6" y="${padT + 10}" fill="#94A3B8" font-size="10" font-family="Consolas,monospace">100%</text>
    <text x="12" y="${padT + innerH * 0.5 + 3}" fill="#94A3B8" font-size="10" font-family="Consolas,monospace">50%</text>
    <text x="18" y="${padT + innerH}" fill="#94A3B8" font-size="10" font-family="Consolas,monospace">0%</text>
    <text x="${padL}" y="${height - 6}" fill="#94A3B8" font-size="10" font-family="Consolas,monospace">0% (Hero)</text>
    <text x="${padL + innerW * 0.45}" y="${height - 6}" fill="#94A3B8" font-size="10" font-family="Consolas,monospace">50% (Mid)</text>
    <text x="${padL + innerW - 52}" y="${height - 6}" fill="#94A3B8" font-size="10" font-family="Consolas,monospace">100% (End)</text>
    <polyline fill="none" stroke="#38BDF8" stroke-width="2" stroke-dasharray="5 4" opacity="0.75" points="${refMedia}"/>
    <polyline fill="none" stroke="#F59E0B" stroke-width="2" stroke-dasharray="5 4" opacity="0.75" points="${refGraphic}"/>
    <polyline fill="none" stroke="#94A3B8" stroke-width="1.5" stroke-dasharray="3 3" opacity="0.55" points="${refWhite}"/>
    ${tgtMedia ? `<polyline fill="none" stroke="#34D399" stroke-width="2.6" points="${tgtMedia}"/>` : ''}
    ${tgtGraphic ? `<polyline fill="none" stroke="#FB7185" stroke-width="2.4" points="${tgtGraphic}"/>` : ''}
    ${tgtWhite ? `<polyline fill="none" stroke="#E2E8F0" stroke-width="1.6" opacity="0.7" points="${tgtWhite}"/>` : ''}
  </svg>`;
}

function collectBeatImages(dirPath) {
  if (!dirPath || !fs.existsSync(dirPath)) return [];
  return fs
    .readdirSync(dirPath)
    .filter((f) => /\.(png|jpg|jpeg|webp)$/i.test(f))
    .sort()
    .slice(0, 8)
    .map((f, idx) => ({
      p: BEAT_PROGRESS_STOPS[idx] ?? +(idx / 7).toFixed(2),
      path: path.join(dirPath, f),
    }));
}

async function capturePageTrajectoryAndBeats({ targetArg, samples, width, height, beatsDir, withStaticServer, withCdpPage }) {
  return await withStaticServer(targetArg, async (entryUrl) => {
    return await withCdpPage(
      entryUrl,
      async ({ evalJs, capturePng }) => {
        const traj = await evalJs(getBrowserTrajectoryProbeScript({ sampleCount: samples }));
        const maxScroll = Math.max(0, (traj?.containerLayout?.docHeight || height) - height);
        const beatShots = [];
        for (let i = 0; i < BEAT_PROGRESS_STOPS.length; i++) {
          const p = BEAT_PROGRESS_STOPS[i];
          const sy = Math.round(p * maxScroll);
          await evalJs(`(() => {
            window.scrollTo({ top: ${sy}, left: 0, behavior: 'instant' });
            if (typeof window.__ceilingUpdateScrollMotion === 'function') window.__ceilingUpdateScrollMotion(${sy});
            return true;
          })()`);
          await sleep(160);
          const shotPath = path.join(beatsDir, `beat_${String(i).padStart(2, '0')}.png`);
          await capturePng(shotPath);
          beatShots.push({ p, scrollY: sy, path: shotPath });
        }
        await evalJs(`(() => { window.scrollTo(0, 0); return true; })()`);
        return { trajectory: traj, beatShots };
      },
      { width, height, timeoutMs: 65000, settleMs: 1200 }
    );
  });
}

export async function runExtractTrajectory({
  urlArg = null,
  importJsonArg = null,
  shotsDirArg = null,
  samples = 21,
  width = 1440,
  height = 900,
  outDir,
  withStaticServer,
  withCdpPage,
  runChromeScreenshotFromHtml,
  fileToDataUri,
  escapeHtml,
  ensureDir,
}) {
  ensureDir(outDir);
  const beatsDir = path.join(outDir, 'beats');
  ensureDir(beatsDir);

  let trajectory = null;
  let beatShots = [];

  if (importJsonArg) {
    const absJson = path.resolve(importJsonArg);
    if (!fs.existsSync(absJson)) throw new Error(`Import trajectory JSON not found: ${importJsonArg}`);
    trajectory = JSON.parse(fs.readFileSync(absJson, 'utf8'));
    if (!Array.isArray(trajectory.pacingWave) || trajectory.pacingWave.length < 4) {
      throw new Error(`Imported JSON does not contain valid pacingWave (>= 4 points): ${absJson}`);
    }
    const sourceShots = shotsDirArg ? collectBeatImages(path.resolve(shotsDirArg)) : [];
    for (let i = 0; i < sourceShots.length; i++) {
      const dst = path.join(beatsDir, `beat_${String(i).padStart(2, '0')}${path.extname(sourceShots[i].path)}`);
      if (path.resolve(sourceShots[i].path) !== path.resolve(dst)) {
        fs.copyFileSync(sourceShots[i].path, dst);
      }
      beatShots.push({ p: sourceShots[i].p, path: dst });
    }
  } else if (urlArg) {
    const captured = await capturePageTrajectoryAndBeats({
      targetArg: urlArg,
      samples,
      width,
      height,
      beatsDir,
      withStaticServer,
      withCdpPage,
    });
    trajectory = captured.trajectory;
    beatShots = captured.beatShots;
  } else {
    throw new Error('Usage: --extract-trajectory (--url <urlOrHtml> | --import-json <probe.json> [--shots-dir <dir>]) --out <dir>');
  }

  const normalized = {
    schemaVersion: trajectory.schemaVersion || 'designflow-trajectory-v2',
    ...trajectory,
    beatShots: beatShots.map((b) => ({ p: b.p, path: b.path })),
  };

  const jsonPath = path.join(outDir, 'trajectory.json');
  fs.writeFileSync(jsonPath, JSON.stringify(normalized, null, 2), 'utf8');

  const stripHtml = beatShots.length
    ? beatShots
        .map(
          (b, i) => `<div class="shot"><img src="${fileToDataUri(b.path)}" /><div class="cap">B${i + 1} · p=${Math.round(b.p * 100)}%</div></div>`
        )
        .join('')
    : '<div class="shot"><div class="cap">No beat screenshots supplied (JSON-only wave)</div></div>';

  const waveSvg = renderWaveformSvg(normalized.pacingWave, null, { width: 1460, height: 210 });
  const transBadges = (normalized.phaseTransitions || []).length
    ? normalized.phaseTransitions
        .map((t) => `<span class="badge">${escapeHtml(t.type)} (${escapeHtml(t.zone)})</span>`)
        .join('')
    : '<span class="badge">none detected</span>';

  const sheetPath = path.join(outDir, 'trajectory-sheet.png');
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
    * { box-sizing:border-box; }
    body { margin:0; padding:22px 26px; background:#0D1017; color:#F3F4F6; font-family:-apple-system, "Segoe UI", sans-serif; }
    .hdr { display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #262C38; padding-bottom:10px; margin-bottom:14px; }
    .meta { display:flex; gap:10px; font-family:Consolas,monospace; font-size:12px; color:#93C5FD; }
    .strip { display:grid; grid-template-columns:repeat(${Math.max(1, beatShots.length)}, minmax(0, 1fr)); gap:8px; margin-bottom:14px; }
    .shot { background:#141821; border:1px solid #262C38; border-radius:7px; padding:6px; }
    .shot img { width:100%; height:118px; object-fit:cover; display:block; border-radius:4px; background:#fff; }
    .cap { margin-top:4px; font-size:11px; color:#9CA3AF; font-family:Consolas,monospace; }
    .badges { display:flex; flex-wrap:wrap; gap:8px; margin-top:10px; }
    .badge { background:#162032; border:1px solid #2E4266; border-radius:6px; padding:5px 10px; font-size:11px; font-family:Consolas,monospace; color:#BAE6FD; }
  </style></head><body>
    <div class="hdr">
      <div><div style="font-size:11px;color:#9CA3AF;letter-spacing:0.06em;">DESIGNFLOW v0.12.0 · CONTINUOUS SCROLL TRAJECTORY (${escapeHtml(normalized.schemaVersion)})</div><div style="font-size:15px;font-weight:600;margin-top:2px;">${escapeHtml(normalized.title || normalized.url)}</div></div>
      <div class="meta"><span>Container: ${escapeHtml(normalized.containerLayout?.containerMode)}</span><span>DocH: ${normalized.containerLayout?.docHeight}px</span><span>Photos: ${normalized.materialityProfile?.loadedHighResPhotoCount || 0}</span><span>Carriers: ${normalized.crossSectionCarriers?.movingCarrierCount || 0}</span></div>
    </div>
    <div class="strip">${stripHtml}</div>
    ${waveSvg}
    <div class="badges">${transBadges}</div>
  </body></html>`;
  runChromeScreenshotFromHtml(html, sheetPath, { width: 1580, height: 640, virtualTimeMs: 1800 });

  console.log(`[EXTRACT-TRAJECTORY] stops=${normalized.pacingWave.length} | transitions=${(normalized.phaseTransitions || []).length} | photos=${normalized.materialityProfile?.loadedHighResPhotoCount || 0} -> ${sheetPath}`);
  return { ...normalized, jsonPath, sheetPath };
}

export async function runAuditTrajectory({
  targetArg,
  referenceArg,
  archetype = 'auto',
  samples = 21,
  width = 1440,
  height = 900,
  strict = false,
  outDir,
  withStaticServer,
  withCdpPage,
  runChromeScreenshotFromHtml,
  fileToDataUri,
  escapeHtml,
  ensureDir,
}) {
  if (!targetArg || !referenceArg) {
    throw new Error('Usage: --audit-trajectory --target <htmlOrDirOrUrl> --reference <trajectory.json> [--archetype auto|portfolio-immersion|task-tool|technical-manual] [--strict] --out <dir>');
  }
  const absRef = path.resolve(referenceArg);
  if (!fs.existsSync(absRef)) throw new Error(`Reference trajectory JSON not found: ${referenceArg}`);
  const refTraj = JSON.parse(fs.readFileSync(absRef, 'utf8'));
  if (!Array.isArray(refTraj.pacingWave) || refTraj.pacingWave.length < 4) {
    throw new Error(`Invalid reference trajectory pacingWave in ${absRef}`);
  }

  ensureDir(outDir);
  const targetBeatsDir = path.join(outDir, 'target-beats');
  ensureDir(targetBeatsDir);

  const { trajectory: targetTraj, beatShots: targetShots } = await capturePageTrajectoryAndBeats({
    targetArg,
    samples,
    width,
    height,
    beatsDir: targetBeatsDir,
    withStaticServer,
    withCdpPage,
  });

  // Determine effective journey archetype
  const refMaxDisplay = Math.max(...refTraj.pacingWave.map((s) => Number(s.displayRatio) || 1));
  const refMeanAlien = refTraj.pacingWave.reduce((a, s) => a + (Number(s.alienSaaSWidgetCount) || 0), 0) / refTraj.pacingWave.length;
  const effectiveArchetype =
    archetype !== 'auto'
      ? archetype
      : (refMaxDisplay >= 2.5 && refMeanAlien < 0.25 ? 'portfolio-immersion' : 'task-tool');

  // Compare pacing waves over 21 uniform progress points
  const gridN = 21;
  let sumMediaMae = 0;
  let sumGraphicMae = 0;
  let sumWhiteMae = 0;
  for (let i = 0; i < gridN; i++) {
    const p = i / (gridN - 1);
    sumMediaMae += Math.abs(
      interpolateWaveValue(refTraj.pacingWave, 'mediaCoverage', p) -
      interpolateWaveValue(targetTraj.pacingWave, 'mediaCoverage', p)
    );
    sumGraphicMae += Math.abs(
      interpolateWaveValue(refTraj.pacingWave, 'graphicBlockCoverage', p) -
      interpolateWaveValue(targetTraj.pacingWave, 'graphicBlockCoverage', p)
    );
    sumWhiteMae += Math.abs(
      interpolateWaveValue(refTraj.pacingWave, 'whitespaceRatio', p) -
      interpolateWaveValue(targetTraj.pacingWave, 'whitespaceRatio', p)
    );
  }
  const mediaMae = +(sumMediaMae / gridN).toFixed(3);
  const graphicMae = +(sumGraphicMae / gridN).toFixed(3);
  const whitespaceMae = +(sumWhiteMae / gridN).toFixed(3);
  const meanWaveMae = +((mediaMae + graphicMae + whitespaceMae) / 3).toFixed(3);

  const tgtMaxDisplay = Math.max(...targetTraj.pacingWave.map((s) => Number(s.displayRatio) || 1));
  const displayScaleRetention = +(tgtMaxDisplay / Math.max(1, refMaxDisplay)).toFixed(2);
  const maxAlienSaaSWidgets = Math.max(...targetTraj.pacingWave.map((s) => Number(s.alienSaaSWidgetCount) || 0));
  const maxInteractiveSpike = Math.max(...targetTraj.pacingWave.map((s) => Number(s.interactiveControlCount) || 0));

  const violations = [];
  const criticalViolations = [];
  let deductions = 0;
  const addViolation = (code, penalty, detail, isCritical = false) => {
    deductions += penalty;
    const item = { code, penalty, detail, severity: isCritical ? 'critical' : 'warning' };
    violations.push(item);
    if (isCritical) criticalViolations.push(item);
  };

  if (meanWaveMae > 0.22) {
    addViolation(
      'TRAJECTORY_PACING_WAVE_DRIFT',
      18,
      `0->100% pacing curve MAE=${meanWaveMae} exceeds 0.22 (media=${mediaMae}, graphic=${graphicMae}, whitespace=${whitespaceMae})`,
      meanWaveMae > 0.28
    );
  }
  if (refMaxDisplay >= 2.5 && displayScaleRetention < 0.62) {
    addViolation(
      'TRAJECTORY_DISPLAY_SCALE_COLLAPSE',
      15,
      `Peak display ratio ${tgtMaxDisplay}x is only ${Math.round(displayScaleRetention * 100)}% of reference ${refMaxDisplay}x`,
      false
    );
  }

  const refTransTypes = (refTraj.phaseTransitions || []).map((t) => t.type);
  const tgtTransTypes = new Set((targetTraj.phaseTransitions || []).map((t) => t.type));
  const missingTransitions = refTransTypes.filter((t) => !tgtTransTypes.has(t));
  if (missingTransitions.length > 0) {
    addViolation(
      'TRAJECTORY_MISSING_PHASE_TRANSITION',
      20,
      `Missing reference phase transition(s): ${missingTransitions.join(', ')}`,
      missingTransitions.includes('solid-to-media-mask-reveal')
    );
  }

  if ((refTraj.crossSectionCarriers?.movingCarrierCount || 0) > 0 && (targetTraj.crossSectionCarriers?.movingCarrierCount || 0) === 0) {
    addViolation(
      'TRAJECTORY_MISSING_CARRIER_PARALLAX',
      15,
      'Reference drives cross-section scroll-linked parallax carriers, but target recorded 0 moving carriers',
      false
    );
  }

  // Materiality Entropy Lock (Fail-Closed when real photography is required)
  const refNeedsRealPhotos =
    Boolean(refTraj.materialityProfile?.requiresRealPhotoGraphicContrast) ||
    (refTraj.materialityProfile?.loadedHighResPhotoCount || 0) >= 3;
  const tgtPhotos = targetTraj.materialityProfile?.loadedHighResPhotoCount || 0;
  const tgtGrad = targetTraj.materialityProfile?.meanPhotoGradient;
  const tgtLargeSvgs = targetTraj.materialityProfile?.svgOrVectorMediaCount || 0;
  if (refNeedsRealPhotos && (tgtPhotos < 3 || (tgtGrad !== null && tgtGrad < 5.5) || (tgtLargeSvgs >= 2 && tgtPhotos === 0))) {
    addViolation(
      'TRAJECTORY_MATERIALITY_COLLAPSE',
      30,
      `Real photo materiality required (photos=${tgtPhotos}/3 min, avgGradient=${tgtGrad ?? 'n/a'}, largeVectors=${tgtLargeSvgs})`,
      true
    );
  }

  if (effectiveArchetype === 'portfolio-immersion' && (maxAlienSaaSWidgets > 0 || maxInteractiveSpike > 12)) {
    addViolation(
      'TRAJECTORY_ALIEN_SAAS_WIDGET',
      25,
      `Portfolio-immersion L1 canvas polluted with SaaS/dashboard controls (alienWidgets=${maxAlienSaaSWidgets}, controlSpike=${maxInteractiveSpike})`,
      true
    );
  }

  // v0.12.0 Trajectory-v2 Contracts (enforced conditionally when reference supplies these fields)
  const refTemporal = refTraj.temporalAtRest;
  const tgtTemporal = targetTraj.temporalAtRest || {};
  if (refTemporal) {
    const heroMissingFill = (refTemporal.heroViewportFillRatio || 0) >= 0.78 && (tgtTemporal.heroViewportFillRatio || 0) < 0.78;
    const heroMissingCinema = refTemporal.heroAutonomousCinema === true && tgtTemporal.heroAutonomousCinema !== true;
    const drumMissing = refTemporal.verticalRollingDrum === true && tgtTemporal.verticalRollingDrum !== true;
    if (heroMissingFill || heroMissingCinema || drumMissing) {
      addViolation(
        'TRAJECTORY_HERO_STATIC_OR_UNDERSIZED',
        28,
        `Temporal-at-rest contract failed (heroFill=${tgtTemporal.heroViewportFillRatio ?? 0}/${refTemporal.heroViewportFillRatio ?? 0}, autoCinema=${Boolean(tgtTemporal.heroAutonomousCinema)}, rollingDrum=${Boolean(tgtTemporal.verticalRollingDrum)})`,
        heroMissingFill || heroMissingCinema
      );
    }
  }

  const refTopology = refTraj.spatialLayerTopology;
  const tgtTopology = targetTraj.spatialLayerTopology || {};
  if (refTopology) {
    const minNotches = Math.min(2, refTopology.notchedMediaStageCount || 0);
    const minOcclusions = Math.min(2, refTopology.parallaxOcclusionPairCount || 0);
    if ((tgtTopology.notchedMediaStageCount || 0) < minNotches || (tgtTopology.parallaxOcclusionPairCount || 0) < minOcclusions) {
      addViolation(
        'TRAJECTORY_MISSING_LAYER_OCCLUSION',
        26,
        `2-layer parallax occlusion or notched media cutouts missing (notches=${tgtTopology.notchedMediaStageCount || 0}/${minNotches}, occlusions=${tgtTopology.parallaxOcclusionPairCount || 0}/${minOcclusions})`,
        true
      );
    }
  }

  const refTypo = refTraj.domTypographyContract;
  const tgtTypo = targetTraj.domTypographyContract || {};
  if (refTypo) {
    const displayFail = (refTypo.maxDisplayPx || 0) >= 72 && (tgtTypo.maxDisplayPx || 0) < Math.round(refTypo.maxDisplayPx * 0.75);
    const leadFail = (refTypo.maxFullWidthParagraphPx || 0) >= 42 &&
      ((tgtTypo.maxFullWidthParagraphPx || 0) < Math.round(refTypo.maxFullWidthParagraphPx * 0.75) ||
       ((refTypo.maxFullWidthParagraphRatio || 0) >= 0.78 && (tgtTypo.maxFullWidthParagraphRatio || 0) < 0.72));
    const proseFail = (refTypo.proseMedianPx || 0) >= 24 && (tgtTypo.proseMedianPx || 0) < Math.round(refTypo.proseMedianPx * 0.72);
    if (displayFail || leadFail || proseFail) {
      addViolation(
        'TRAJECTORY_TYPO_SCALE_MISMATCH',
        22,
        `DOM typography scale mismatch (max=${tgtTypo.maxDisplayPx || 0}/${refTypo.maxDisplayPx || 0}px, fullWidthLead=${tgtTypo.maxFullWidthParagraphPx || 0}px@${Math.round((tgtTypo.maxFullWidthParagraphRatio || 0) * 100)}%, prose=${tgtTypo.proseMedianPx || 0}/${refTypo.proseMedianPx || 0}px)`,
        leadFail || proseFail
      );
    }
  }

  const refChrome = refTraj.chromeRestraintContract;
  const tgtChrome = targetTraj.chromeRestraintContract || {};
  if (refChrome && refChrome.l1BoxedButtonCount === 0 && (tgtChrome.l1BoxedButtonCount || 0) > 0) {
    addViolation(
      'TRAJECTORY_BOXED_BUTTON_POLLUTION',
      20,
      `Reference L1 uses borderless editorial links (0 boxed buttons), but target rendered ${tgtChrome.l1BoxedButtonCount} boxed/filled button(s) on <main>/<footer>`,
      true
    );
  }

  const rTrajectory = Math.max(0, Math.min(100, 100 - deductions));
  const trajectoryPass = rTrajectory >= 85 && criticalViolations.length === 0;
  const targetLabel = path.basename(path.resolve(targetArg));
  const redesignBrief = buildRedesignBrief({
    auditType: 'trajectory',
    targetLabel,
    profile: effectiveArchetype === 'portfolio-immersion' ? 'narrative-funnel' : 'task-tool',
    violations,
  });

  // Side-by-side 0% -> 100% filmstrip diff + overlaid waveforms
  const refShots = (refTraj.beatShots || []).filter((b) => b.path && fs.existsSync(b.path));
  const refRowHtml = refShots.length
    ? refShots.map((b, i) => `<div class="shot"><img src="${fileToDataUri(b.path)}" /><div class="cap">REF B${i + 1} · ${Math.round(b.p * 100)}%</div></div>`).join('')
    : '<div class="shot"><div class="cap">Reference has no beat PNGs</div></div>';
  const tgtRowHtml = targetShots
    .map((b, i) => `<div class="shot"><img src="${fileToDataUri(b.path)}" /><div class="cap">OUR B${i + 1} · ${Math.round(b.p * 100)}%</div></div>`)
    .join('');

  const waveOverlaySvg = renderWaveformSvg(refTraj.pacingWave, targetTraj.pacingWave, { width: 920, height: 220 });
  const badgeHtml = violations.length
    ? violations.map((v) => `<div class="v ${v.severity}"><b>${escapeHtml(v.code)} (-${v.penalty})</b><span>${escapeHtml(v.detail)}</span></div>`).join('')
    : '<div class="v ok"><b>ALL CONTINUOUS TRAJECTORY & MATERIALITY GATES PASSED</b><span>0->100% wave alignment, phase transitions, real photo contrast & journey purity verified</span></div>';

  const sheetPath = path.join(outDir, 'trajectory-diff-sheet.png');
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
    * { box-sizing:border-box; }
    body { margin:0; padding:22px 26px; background:#0D1017; color:#F3F4F6; font-family:-apple-system, "Segoe UI", sans-serif; }
    .hdr { display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #262C38; padding-bottom:10px; margin-bottom:12px; }
    .score { font-family:Consolas, monospace; font-size:18px; font-weight:700; color:${trajectoryPass ? '#34D399' : '#F87171'}; }
    .row-lbl { font-family:Consolas, monospace; font-size:11px; color:#93C5FD; margin:8px 0 6px; letter-spacing:0.05em; }
    .strip { display:grid; grid-template-columns:repeat(8, minmax(0, 1fr)); gap:7px; margin-bottom:10px; }
    .shot { background:#141821; border:1px solid #262C38; border-radius:6px; padding:5px; }
    .shot img { width:100%; height:102px; object-fit:cover; display:block; border-radius:4px; background:#fff; }
    .cap { margin-top:4px; font-size:10px; color:#9CA3AF; font-family:Consolas,monospace; }
    .metrics { display:grid; grid-template-columns:repeat(6, 1fr); gap:8px; margin:10px 0 12px; }
    .m { background:#141821; border:1px solid #262C38; border-radius:6px; padding:8px 10px; }
    .ml { font-size:11px; color:#9CA3AF; }
    .mv { font-size:15px; font-weight:700; margin-top:2px; font-family:Consolas,monospace; }
    .bottom { display:grid; grid-template-columns:1.25fr 0.75fr; gap:14px; align-items:start; }
    .vlist { display:flex; flex-direction:column; gap:7px; }
    .v { padding:8px 11px; border-radius:7px; border:1px solid #374151; background:#141821; font-size:12px; display:flex; flex-direction:column; gap:2px; }
    .v.critical { border-color:#EF4444; background:#231318; }
    .v.warning { border-color:#F59E0B; background:#211B11; }
    .v.ok { border-color:#10B981; background:#10221C; }
    .v b { font-family:Consolas,monospace; color:#F9FAFB; font-size:12px; }
    .v span { color:#D1D5DB; font-size:11.5px; line-height:1.4; }
    .legend { font-family:Consolas,monospace; font-size:10.5px; color:#94A3B8; margin-top:6px; }
  </style></head><body>
    <div class="hdr">
      <div><div style="font-size:11px;color:#9CA3AF;letter-spacing:0.06em;">DESIGNFLOW v0.12.0 · CONTINUOUS 0%→100% TRAJECTORY DIFF (${escapeHtml(effectiveArchetype)})</div><div style="font-size:15px;font-weight:600;margin-top:2px;">${escapeHtml(targetLabel)} vs ${escapeHtml(refTraj.title || 'Reference')}</div></div>
      <div class="score">trajectoryPass=${trajectoryPass} · R_traj=${rTrajectory}/100</div>
    </div>
    <div class="row-lbl">REFERENCE FILMSTRIP (0% → 100%)</div>
    <div class="strip">${refRowHtml}</div>
    <div class="row-lbl">TARGET FILMSTRIP (0% → 100%)</div>
    <div class="strip">${tgtRowHtml}</div>
    <div class="metrics">
      <div class="m"><div class="ml">Wave MAE</div><div class="mv">${meanWaveMae}</div></div>
      <div class="m"><div class="ml">Hero Cinema / Fill</div><div class="mv">${tgtTemporal.heroAutonomousCinema ? 'LIVE' : 'STATIC'} · ${Math.round((tgtTemporal.heroViewportFillRatio || 0) * 100)}%</div></div>
      <div class="m"><div class="ml">Occ / Notches</div><div class="mv">${tgtTopology.parallaxOcclusionPairCount || 0}p / ${tgtTopology.notchedMediaStageCount || 0}n</div></div>
      <div class="m"><div class="ml">Lead / Prose</div><div class="mv">${tgtTypo.maxFullWidthParagraphPx || 0}px / ${tgtTypo.proseMedianPx || 0}px</div></div>
      <div class="m"><div class="ml">L1 Boxed Btns</div><div class="mv">${tgtChrome.l1BoxedButtonCount ?? 0}</div></div>
      <div class="m"><div class="ml">Photos / Alien</div><div class="mv">${tgtPhotos} / ${maxAlienSaaSWidgets}</div></div>
    </div>
    <div class="bottom">
      <div>${waveOverlaySvg}<div class="legend">Dashed: Reference (Cyan=Media, Amber=Graphic, Slate=White) | Solid: Target (Emerald=Media, Coral=Graphic, Light=White)</div></div>
      <div class="vlist">${badgeHtml}</div>
    </div>
  </body></html>`;
  runChromeScreenshotFromHtml(html, sheetPath, { width: 1680, height: 1080, virtualTimeMs: 2000 });

  const report = {
    schemaVersion: 'designflow-trajectory-audit-v2',
    target: targetArg,
    reference: referenceArg,
    effectiveArchetype,
    trajectoryPass,
    rTrajectory,
    waveDistances: { mediaMae, graphicMae, whitespaceMae, meanWaveMae },
    displayScaleRetention,
    maxAlienSaaSWidgets,
    maxInteractiveSpike,
    missingTransitions,
    targetSummary: {
      containerLayout: targetTraj.containerLayout,
      temporalAtRest: targetTraj.temporalAtRest,
      spatialLayerTopology: targetTraj.spatialLayerTopology,
      domTypographyContract: targetTraj.domTypographyContract,
      chromeRestraintContract: targetTraj.chromeRestraintContract,
      phaseTransitions: targetTraj.phaseTransitions,
      crossSectionCarriers: targetTraj.crossSectionCarriers,
      materialityProfile: targetTraj.materialityProfile,
    },
    violations,
    criticalViolations,
    redesignBrief,
    paths: {
      sheetPath,
      targetBeatShots: targetShots.map((b) => b.path),
    },
  };

  const outJson = path.join(outDir, 'trajectory-audit.json');
  fs.writeFileSync(outJson, JSON.stringify(report, null, 2), 'utf8');
  console.log(`[AUDIT-TRAJECTORY] trajectoryPass=${trajectoryPass} | R_traj=${rTrajectory}/100 | waveMAE=${meanWaveMae} | photos=${tgtPhotos} | alienWidgets=${maxAlienSaaSWidgets} -> ${sheetPath}`);
  console.log(JSON.stringify(report, null, 2));

  if (strict && !trajectoryPass) {
    throw new Error(`Trajectory gate failed (R_traj=${rTrajectory}/100): ${violations.map((v) => v.code).join(', ')}`);
  }
  return report;
}
