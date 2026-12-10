/**
 * OpenGestalt iOS App Icon Audit (--audit-icon):
 * Real-world mobile icon QA in pure Node.js (zero npm dependencies, zero Chrome):
 *  - App Store format & opaque alpha check (flags transparent pixels Apple rejects)
 *  - iOS continuous-curvature squircle clipping audit (|u|^4.6 + |v|^4.6 <= 1)
 *  - Multi-scale legibility at 60x60 (Home), 40x40 (Spotlight), 29x29 (Settings)
 *  - iOS 18+ Tinted Monochrome mode luminance-separation check (catches isoluminant collapse)
 *  - Wallpaper rim contrast across Light, Dark, Sky, and Sunset Home Screen backdrops
 *  - Optional --portfolio integration (Guideline 4.3 sibling icon collision guard)
 *  - Pure-Node visual contact sheet PNG (--out-sheet) showing every context side by side
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  clamp,
  computeEdgeGrid,
  computePaletteSignature,
  contrastRatio,
  decodePng,
  encodePng,
  oklabPerceptualDistance,
  relativeLuminance,
  resizeRgba,
  rgbToHex,
  rgbToOklab,
} from './png-utils.mjs';
import { runPortfolioGuard } from './portfolio-guard.mjs';

const SQUIRCLE_N = 4.6;

function squircleRadius(u, v) {
  return Math.pow(Math.abs(u), SQUIRCLE_N) + Math.pow(Math.abs(v), SQUIRCLE_N);
}

/**
 * Compute smooth anti-aliased squircle mask coverage [0..1] for pixel (x, y) in w x h.
 */
function squircleAlpha(x, y, size) {
  let inside = 0;
  const sub = 4;
  for (let sy = 0; sy < sub; sy++) {
    const py = (y + (sy + 0.5) / sub) / size;
    const v = py * 2 - 1;
    for (let sx = 0; sx < sub; sx++) {
      const px = (x + (sx + 0.5) / sub) / size;
      const u = px * 2 - 1;
      if (squircleRadius(u, v) <= 1.0) inside++;
    }
  }
  return inside / (sub * sub);
}

function measureSquircleClipping(img, bgOklab) {
  const s = 128;
  const small = resizeRgba(img, s, s);
  const gray = new Float32Array(s * s);
  for (let i = 0; i < s * s; i++) {
    const o = i * 4;
    gray[i] = (0.299 * small.data[o] + 0.587 * small.data[o + 1] + 0.114 * small.data[o + 2]) / 255;
  }

  let totalEdge = 0;
  let clippedEdge = 0;
  let safeRimEdge = 0;
  let clippedFgPixels = 0;
  let totalOutsidePixels = 0;

  for (let y = 1; y < s - 1; y++) {
    const v = ((y + 0.5) / s) * 2 - 1;
    for (let x = 1; x < s - 1; x++) {
      const u = ((x + 0.5) / s) * 2 - 1;
      const sr = squircleRadius(u, v);
      const gx =
        -gray[(y - 1) * s + (x - 1)] + gray[(y - 1) * s + (x + 1)]
        - 2 * gray[y * s + (x - 1)] + 2 * gray[y * s + (x + 1)]
        - gray[(y + 1) * s + (x - 1)] + gray[(y + 1) * s + (x + 1)];
      const gy =
        -gray[(y - 1) * s + (x - 1)] - 2 * gray[(y - 1) * s + x] - gray[(y - 1) * s + (x + 1)]
        + gray[(y + 1) * s + (x - 1)] + 2 * gray[(y + 1) * s + x] + gray[(y + 1) * s + (x + 1)];
      const mag = Math.sqrt(gx * gx + gy * gy);
      totalEdge += mag;

      if (sr > 1.0) {
        clippedEdge += mag;
        totalOutsidePixels++;
        const o = (y * s + x) * 4;
        const lab = rgbToOklab(small.data[o], small.data[o + 1], small.data[o + 2]);
        if (oklabPerceptualDistance(lab, bgOklab) > 0.10) {
          clippedFgPixels++;
        }
      } else if (sr > 0.86) {
        safeRimEdge += mag;
      }
    }
  }

  const edgeOutsideRatio = totalEdge > 0 ? clippedEdge / totalEdge : 0;
  const edgeNearRimRatio = totalEdge > 0 ? safeRimEdge / totalEdge : 0;
  const fgClippedRatio = totalOutsidePixels > 0 ? clippedFgPixels / totalOutsidePixels : 0;

  return {
    edgeOutsideRatio: Number(edgeOutsideRatio.toFixed(4)),
    edgeNearRimRatio: Number(edgeNearRimRatio.toFixed(4)),
    fgClippedRatio: Number(fgClippedRatio.toFixed(4)),
    pass: edgeOutsideRatio < 0.08 && fgClippedRatio < 0.14,
  };
}

function measureTintedReadiness(thumb60) {
  const n = thumb60.width * thumb60.height;
  const lums = [];
  for (let y = 0; y < thumb60.height; y++) {
    const v = ((y + 0.5) / thumb60.height) * 2 - 1;
    for (let x = 0; x < thumb60.width; x++) {
      const u = ((x + 0.5) / thumb60.width) * 2 - 1;
      if (squircleRadius(u, v) > 0.96) continue;
      const o = (y * thumb60.width + x) * 4;
      const lum = relativeLuminance(thumb60.data[o], thumb60.data[o + 1], thumb60.data[o + 2]);
      lums.push(lum);
    }
  }
  lums.sort((a, b) => a - b);
  const p10 = lums[Math.floor(lums.length * 0.10)] ?? 0;
  const p90 = lums[Math.floor(lums.length * 0.90)] ?? 0;
  const p05 = lums[Math.floor(lums.length * 0.05)] ?? 0;
  const p95 = lums[Math.floor(lums.length * 0.95)] ?? 0;
  const achromaticContrast = (p95 + 0.05) / (p05 + 0.05);
  const dynamicSpread = p90 - p10;

  // Measure grayscale edge energy (simulating iOS 18 monochrome tinting)
  const grayRgba = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const g = Math.round(0.2126 * thumb60.data[o] + 0.7152 * thumb60.data[o + 1] + 0.0722 * thumb60.data[o + 2]);
    grayRgba[o] = g; grayRgba[o + 1] = g; grayRgba[o + 2] = g; grayRgba[o + 3] = 255;
  }
  const grayEdge = computeEdgeGrid({ width: thumb60.width, height: thumb60.height, data: grayRgba }, 6, 6);

  return {
    achromaticContrast: Number(achromaticContrast.toFixed(2)),
    luminanceSpreadP10ToP90: Number(dynamicSpread.toFixed(4)),
    monochromeEdgeEnergy: grayEdge.edgeEnergy,
    pass: achromaticContrast >= 2.0 && grayEdge.edgeEnergy >= 0.04,
  };
}

function measureWallpaperRimContrast(thumb60) {
  let rSum = 0, gSum = 0, bSum = 0, count = 0;
  for (let y = 0; y < thumb60.height; y++) {
    const v = ((y + 0.5) / thumb60.height) * 2 - 1;
    for (let x = 0; x < thumb60.width; x++) {
      const u = ((x + 0.5) / thumb60.width) * 2 - 1;
      const sr = squircleRadius(u, v);
      if (sr >= 0.76 && sr <= 0.96) {
        const o = (y * thumb60.width + x) * 4;
        rSum += thumb60.data[o];
        gSum += thumb60.data[o + 1];
        bSum += thumb60.data[o + 2];
        count++;
      }
    }
  }
  const rim = count > 0
    ? { r: Math.round(rSum / count), g: Math.round(gSum / count), b: Math.round(bSum / count) }
    : { r: 128, g: 128, b: 128 };
  const rimLab = rgbToOklab(rim.r, rim.g, rim.b);

  const wallpapers = {
    light: { r: 242, g: 244, b: 247 },
    dark: { r: 16, g: 20, b: 28 },
    sky: { r: 207, g: 227, b: 245 },
    sunset: { r: 223, g: 114, b: 72 },
  };
  const contrasts = {};
  for (const [name, wp] of Object.entries(wallpapers)) {
    contrasts[name] = {
      wcagContrast: Number(contrastRatio(rim, wp).toFixed(2)),
      oklabDistance: Number(oklabPerceptualDistance(rimLab, rgbToOklab(wp.r, wp.g, wp.b)).toFixed(4)),
    };
  }
  return {
    rimHex: rgbToHex(rim.r, rim.g, rim.b),
    contrasts,
    blendsOnLight: contrasts.light.wcagContrast < 1.15 && contrasts.light.oklabDistance < 0.06,
    blendsOnDark: contrasts.dark.wcagContrast < 1.15 && contrasts.dark.oklabDistance < 0.06,
  };
}

// ---------------------------------------------------------------------------
// Pure-Node Contact Sheet Renderer (860 x 356 PNG)
// ---------------------------------------------------------------------------

function fillRect(buf, w, h, x0, y0, rw, rh, [r, g, b, a = 255]) {
  const ex = Math.min(w, x0 + rw);
  const ey = Math.min(h, y0 + rh);
  for (let y = Math.max(0, y0); y < ey; y++) {
    for (let x = Math.max(0, x0); x < ex; x++) {
      const o = (y * w + x) * 4;
      buf[o] = r; buf[o + 1] = g; buf[o + 2] = b; buf[o + 3] = a;
    }
  }
}

function fillGradientRect(buf, w, h, x0, y0, rw, rh, topRgb, botRgb) {
  const ex = Math.min(w, x0 + rw);
  const ey = Math.min(h, y0 + rh);
  for (let y = Math.max(0, y0); y < ey; y++) {
    const t = rh > 1 ? (y - y0) / (rh - 1) : 0;
    const r = Math.round(topRgb[0] * (1 - t) + botRgb[0] * t);
    const g = Math.round(topRgb[1] * (1 - t) + botRgb[1] * t);
    const b = Math.round(topRgb[2] * (1 - t) + botRgb[2] * t);
    for (let x = Math.max(0, x0); x < ex; x++) {
      const o = (y * w + x) * 4;
      buf[o] = r; buf[o + 1] = g; buf[o + 2] = b; buf[o + 3] = 255;
    }
  }
}

function blitSquircle(dstBuf, dstW, dstH, iconImg, dx, dy, size, mode = 'normal') {
  const scaled = resizeRgba(iconImg, size, size);
  for (let y = 0; y < size; y++) {
    const ty = dy + y;
    if (ty < 0 || ty >= dstH) continue;
    const v = ((y + 0.5) / size) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const tx = dx + x;
      if (tx < 0 || tx >= dstW) continue;
      const u = ((x + 0.5) / size) * 2 - 1;
      const sOff = (y * size + x) * 4;
      const dOff = (ty * dstW + tx) * 4;
      let r = scaled.data[sOff];
      let g = scaled.data[sOff + 1];
      let b = scaled.data[sOff + 2];

      if (mode === 'clip-diag') {
        const sr = squircleRadius(u, v);
        if (sr > 1.0) {
          // Highlight area clipped by iOS squircle in translucent crimson
          r = Math.round(r * 0.45 + 239 * 0.55);
          g = Math.round(g * 0.45 + 68 * 0.55);
          b = Math.round(b * 0.45 + 68 * 0.55);
        } else if (sr > 0.96) {
          // Crisp cyan squircle boundary guide
          r = 56; g = 217; b = 245;
        }
        dstBuf[dOff] = r; dstBuf[dOff + 1] = g; dstBuf[dOff + 2] = b; dstBuf[dOff + 3] = 255;
        continue;
      }

      const mask = squircleAlpha(x, y, size);
      if (mask <= 0) continue;

      if (mode === 'tinted') {
        // Simulate iOS 18+ monochrome tinted icon over smoked dark glass
        const lum = clamp((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255, 0, 1);
        const mapped = Math.pow(lum, 0.85);
        r = Math.round(20 + mapped * 145);
        g = Math.round(28 + mapped * 195);
        b = Math.round(40 + mapped * 215);
      }

      const a = mask * (scaled.data[sOff + 3] / 255);
      dstBuf[dOff] = Math.round(r * a + dstBuf[dOff] * (1 - a));
      dstBuf[dOff + 1] = Math.round(g * a + dstBuf[dOff + 1] * (1 - a));
      dstBuf[dOff + 2] = Math.round(b * a + dstBuf[dOff + 2] * (1 - a));
      dstBuf[dOff + 3] = 255;
    }
  }
}

export function renderIconAuditSheetPng(iconImg) {
  const W = 900;
  const H = 356;
  const buf = new Uint8Array(W * H * 4);
  fillRect(buf, W, H, 0, 0, W, H, [18, 20, 26, 255]);

  // Top Row: 5 context panels (each 168x196 with 10px gap, 10px outer margin)
  const panelW = 168;
  const panelH = 196;
  const gap = 10;
  const padX = 10;
  const topY = 12;
  const iconSz = 132;
  const iconOffX = Math.floor((panelW - iconSz) / 2);
  const iconOffY = Math.floor((panelH - iconSz) / 2);

  // 1. Light wallpaper
  fillGradientRect(buf, W, H, padX + 0 * (panelW + gap), topY, panelW, panelH, [242, 246, 252], [220, 232, 246]);
  blitSquircle(buf, W, H, iconImg, padX + 0 * (panelW + gap) + iconOffX, topY + iconOffY, iconSz, 'normal');

  // 2. Dark midnight wallpaper
  fillGradientRect(buf, W, H, padX + 1 * (panelW + gap), topY, panelW, panelH, [16, 20, 32], [9, 11, 18]);
  blitSquircle(buf, W, H, iconImg, padX + 1 * (panelW + gap) + iconOffX, topY + iconOffY, iconSz, 'normal');

  // 3. Vibrant sunset wallpaper
  fillGradientRect(buf, W, H, padX + 2 * (panelW + gap), topY, panelW, panelH, [238, 126, 78], [134, 62, 148]);
  blitSquircle(buf, W, H, iconImg, padX + 2 * (panelW + gap) + iconOffX, topY + iconOffY, iconSz, 'normal');

  // 4. iOS 18+ Tinted Monochrome mode
  fillGradientRect(buf, W, H, padX + 3 * (panelW + gap), topY, panelW, panelH, [24, 30, 42], [12, 16, 24]);
  blitSquircle(buf, W, H, iconImg, padX + 3 * (panelW + gap) + iconOffX, topY + iconOffY, iconSz, 'tinted');

  // 5. Squircle clipping diagnostic overlay
  fillRect(buf, W, H, padX + 4 * (panelW + gap), topY, panelW, panelH, [28, 30, 36, 255]);
  blitSquircle(buf, W, H, iconImg, padX + 4 * (panelW + gap) + iconOffX, topY + iconOffY, iconSz, 'clip-diag');

  // Bottom Row: Real-scale 60px (Home), 40px (Spotlight), 29px (Settings) on Light & Dark strips
  const botY = 222;
  const botH = 120;
  const halfW = 435;

  // Light scale strip
  fillGradientRect(buf, W, H, padX, botY, halfW, botH, [244, 246, 249], [230, 236, 244]);
  blitSquircle(buf, W, H, iconImg, padX + 60, botY + 30, 60, 'normal');
  blitSquircle(buf, W, H, iconImg, padX + 185, botY + 40, 40, 'normal');
  blitSquircle(buf, W, H, iconImg, padX + 290, botY + 46, 29, 'normal');
  blitSquircle(buf, W, H, iconImg, padX + 365, botY + 50, 20, 'normal');

  // Dark scale strip
  const rightX = padX + halfW + 10;
  fillGradientRect(buf, W, H, rightX, botY, halfW, botH, [18, 22, 32], [10, 12, 18]);
  blitSquircle(buf, W, H, iconImg, rightX + 60, botY + 30, 60, 'normal');
  blitSquircle(buf, W, H, iconImg, rightX + 185, botY + 40, 40, 'normal');
  blitSquircle(buf, W, H, iconImg, rightX + 290, botY + 46, 29, 'normal');
  blitSquircle(buf, W, H, iconImg, rightX + 365, botY + 50, 20, 'normal');

  return encodePng(W, H, buf);
}

/**
 * Audit a single App Icon PNG for App Store & real iOS Home Screen readiness.
 */
export function auditSingleIcon(iconPath, opts = {}) {
  const absPath = path.resolve(iconPath);
  if (!fs.existsSync(absPath)) {
    throw new Error(`Icon PNG not found: ${absPath}`);
  }
  const img = decodePng(absPath);
  const totalPixels = img.width * img.height;

  // 1. Format & Alpha channel check (Apple rejects transparent icons)
  let transparentCount = 0;
  for (let i = 3; i < img.data.length; i += 4) {
    if (img.data[i] < 252) transparentCount++;
  }
  const transparentRatio = transparentCount / Math.max(1, totalPixels);
  const isSquare = img.width === img.height;
  const meetsAppStoreResolution = img.width >= 1024 && img.height >= 1024;
  const hasTransparency = transparentRatio > 0.001;

  // 2. Palette & 60/40/29 downscale legibility
  const palette = computePaletteSignature(img, null, 7);
  const thumb128 = resizeRgba(img, 128, 128);
  const thumb60 = resizeRgba(img, 60, 60);
  const thumb40 = resizeRgba(img, 40, 40);
  const thumb29 = resizeRgba(img, 29, 29);

  const edge128 = computeEdgeGrid(thumb128, 6, 6);
  const edge60 = computeEdgeGrid(thumb60, 6, 6);
  const edge40 = computeEdgeGrid(thumb40, 6, 6);
  const edge29 = computeEdgeGrid(thumb29, 6, 6);

  const bgRgb = palette.bgColor.rgb;
  const bgLab = palette.bgColor.oklab;
  let bestContrast = 1.0;
  let fgHex = palette.bgColor.hex;
  for (const c of palette.clusters) {
    if (c.share < 0.02) continue;
    if (oklabPerceptualDistance(c.oklab, bgLab) < 0.04) continue;
    const cr = contrastRatio(c.rgb, bgRgb);
    if (cr > bestContrast) {
      bestContrast = cr;
      fgHex = c.hex;
    }
  }
  const legibility60Pass = bestContrast >= 2.2 && edge60.edgeEnergy >= 0.04;
  const legibility29Pass = bestContrast >= 2.2 && edge29.edgeEnergy >= 0.025;

  // 3. Squircle clipping audit
  const squircle = measureSquircleClipping(img, bgLab);

  // 4. iOS 18+ Tinted monochrome readiness
  const tintedMode = measureTintedReadiness(thumb60);

  // 5. Wallpaper contrast audit
  const wallpaper = measureWallpaperRimContrast(thumb60);

  // 6. Optional portfolio collision guard
  let portfolio = null;
  if (opts.portfolio) {
    const pg = runPortfolioGuard(absPath, opts.portfolio, {
      kind: 'icon',
      exclude: opts.exclude || '',
      top: 3,
    });
    const cand = pg.candidates[0];
    portfolio = {
      verdict: cand.verdict,
      scannedApps: pg.portfolioUniqueSlugs,
      maxCollisionRisk: cand.maxCollisionRisk,
      closestMatches: cand.closestMatches.map((m) => ({
        slug: m.slug,
        verdict: m.verdict,
        collisionRisk: m.collisionRisk,
        dHashDistance: m.dHashDistance,
        paletteDistance: m.paletteDistance,
      })),
    };
  }

  // Issues & Composite Score (0..100)
  const issues = [];
  let score = 100;

  if (!isSquare) {
    issues.push({ severity: 'critical', rule: 'non-square-icon', note: `Icon is ${img.width}x${img.height}; App Store requires 1:1 square (1024x1024).` });
    score -= 35;
  }
  if (hasTransparency) {
    issues.push({ severity: 'critical', rule: 'alpha-channel-present', note: `Found ${(transparentRatio * 100).toFixed(2)}% transparent pixels; App Store rejects icons with alpha transparency.` });
    score -= 35;
  }
  if (!meetsAppStoreResolution) {
    issues.push({ severity: img.width < 120 ? 'critical' : 'major', rule: 'low-resolution-icon', note: `Icon is ${img.width}x${img.height}; export at 1024x1024 for App Store submission.` });
    score -= img.width < 120 ? 30 : 12;
  }
  if (!squircle.pass) {
    issues.push({
      severity: squircle.edgeOutsideRatio >= 0.14 ? 'critical' : 'major',
      rule: 'squircle-corner-clip',
      note: `${(squircle.edgeOutsideRatio * 100).toFixed(1)}% of edge detail falls outside the iOS squircle mask; inset the motif cleanly inside the safe area.`,
    });
    score -= squircle.edgeOutsideRatio >= 0.14 ? 22 : 12;
  }
  if (!legibility60Pass) {
    issues.push({
      severity: 'critical',
      rule: 'low-contrast-60px',
      note: `Weak 60x60 Home Screen silhouette (contrast ${bestContrast.toFixed(2)}:1, edge energy ${edge60.edgeEnergy}).`,
    });
    score -= 28;
  } else if (bestContrast < 3.0) {
    issues.push({
      severity: 'minor',
      rule: 'moderate-contrast-60px',
      note: `60x60 foreground/background contrast is ${bestContrast.toFixed(2)}:1; >= 3.0:1 reads crisper on small screens.`,
    });
    score -= 6;
  }
  if (!legibility29Pass) {
    issues.push({
      severity: 'major',
      rule: 'collapse-at-29px',
      note: `Icon loses crispness at 29x29 Settings/Notification scale (edge energy ${edge29.edgeEnergy}). Simplify fine strokes.`,
    });
    score -= 10;
  }
  if (!tintedMode.pass) {
    issues.push({
      severity: 'major',
      rule: 'isoluminant-tinted-collapse',
      note: `Low monochrome luminance separation (${tintedMode.achromaticContrast}:1); icon risks disappearing in iOS 18+ Tinted Home Screen mode.`,
    });
    score -= 14;
  }
  if (wallpaper.blendsOnLight) {
    issues.push({
      severity: 'minor',
      rule: 'light-wallpaper-blend',
      note: `Rim (${wallpaper.rimHex}) blends into light wallpapers (${wallpaper.contrasts.light.wcagContrast}:1); consider a subtle edge tone or border.`,
    });
    score -= 4;
  }
  if (wallpaper.blendsOnDark) {
    issues.push({
      severity: 'minor',
      rule: 'dark-wallpaper-blend',
      note: `Rim (${wallpaper.rimHex}) blends into dark midnight wallpapers (${wallpaper.contrasts.dark.wcagContrast}:1); a subtle inner rim highlight improves separation.`,
    });
    score -= 3;
  }
  if (portfolio && portfolio.verdict === 'BLOCK') {
    issues.push({
      severity: 'critical',
      rule: 'portfolio-icon-collision',
      note: `High Guideline 4.3 collision risk (${portfolio.maxCollisionRisk}/100) with existing app "${portfolio.closestMatches[0]?.slug}".`,
    });
    score -= 30;
  } else if (portfolio && portfolio.verdict === 'WARN') {
    issues.push({
      severity: 'major',
      rule: 'portfolio-icon-overlap',
      note: `Visual overlap warning (${portfolio.maxCollisionRisk}/100) with existing app "${portfolio.closestMatches[0]?.slug}".`,
    });
    score -= 10;
  }

  const iconScore = clamp(Math.round(score), 0, 100);
  const criticalCount = issues.filter((i) => i.severity === 'critical').length;
  const majorCount = issues.filter((i) => i.severity === 'major').length;
  const verdict = criticalCount > 0 || iconScore < 60 ? 'FAIL' : (majorCount > 0 || iconScore < 80 ? 'WARN' : 'PASS');

  let sheetPath = null;
  if (opts.outSheet) {
    const absSheet = path.resolve(opts.outSheet);
    fs.mkdirSync(path.dirname(absSheet), { recursive: true });
    fs.writeFileSync(absSheet, renderIconAuditSheetPng(img));
    sheetPath = absSheet;
  }

  return {
    schemaVersion: 'gestalt-icon-audit-v1',
    path: absPath,
    name: path.basename(absPath),
    size: `${img.width}x${img.height}`,
    iconScore,
    verdict,
    pass: verdict !== 'FAIL',
    checks: {
      format: {
        isSquare,
        meetsAppStoreResolution,
        hasTransparency,
        transparentRatio: Number(transparentRatio.toFixed(5)),
      },
      palette: {
        backgroundHex: palette.bgColor.hex,
        foregroundHex: fgHex,
        accentHex: palette.accentColor?.hex || null,
        isDark: palette.isDark,
      },
      squircle,
      scales: {
        contrast60px: Number(bestContrast.toFixed(2)),
        edgeEnergy128px: edge128.edgeEnergy,
        edgeEnergy60px: edge60.edgeEnergy,
        edgeEnergy40px: edge40.edgeEnergy,
        edgeEnergy29px: edge29.edgeEnergy,
        legibility60Pass,
        legibility29Pass,
      },
      tintedMode,
      wallpaper,
      ...(portfolio ? { portfolio } : {}),
    },
    issues,
    ...(sheetPath ? { contactSheetPath: sheetPath } : {}),
  };
}

/**
 * Audit a single icon PNG or a directory of candidate icon PNGs.
 */
export function runIconAudit(targetPath, opts = {}) {
  const abs = path.resolve(targetPath);
  if (!fs.existsSync(abs)) {
    throw new Error(`Icon audit target not found: ${abs}`);
  }
  if (fs.statSync(abs).isFile()) {
    return auditSingleIcon(abs, opts);
  }
  const pngs = fs.readdirSync(abs)
    .filter((f) => f.toLowerCase().endsWith('.png') && !/(sheet|diff|audit)\.png$/i.test(f))
    .sort()
    .map((f) => path.join(abs, f));
  if (!pngs.length) {
    throw new Error(`No icon PNG files found in directory: ${abs}`);
  }
  const items = pngs.map((file, idx) => {
    const itemSheet = opts.outSheet
      ? (pngs.length === 1
        ? opts.outSheet
        : path.join(path.dirname(path.resolve(opts.outSheet)), `${path.basename(file, '.png')}__audit-sheet.png`))
      : null;
    return auditSingleIcon(file, { ...opts, outSheet: itemSheet || undefined });
  });
  const anyFail = items.some((i) => i.verdict === 'FAIL');
  const anyWarn = items.some((i) => i.verdict === 'WARN');
  return {
    schemaVersion: 'gestalt-icon-audit-batch-v1',
    targetDir: abs,
    count: items.length,
    verdict: anyFail ? 'FAIL' : (anyWarn ? 'WARN' : 'PASS'),
    pass: !anyFail,
    bestId: [...items].sort((a, b) => b.iconScore - a.iconScore)[0]?.name || null,
    items,
  };
}
