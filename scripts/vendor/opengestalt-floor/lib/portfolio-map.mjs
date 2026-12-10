/**
 * OpenGestalt Portfolio Visual Occupancy Map (--portfolio-map & --auto-rubric --portfolio):
 * Proactively scans an existing shipped app portfolio to map occupied dark/light polarities
 * and 12-sector hue corridors BEFORE Epoch 0 starts, emitting concrete open color corridors
 * and avoid guardrails for Stage 0 Art Directors (proactive App Store 4.3 prevention).
 *
 * Pure Node.js, zero npm dependencies.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  computePaletteSignature,
  decodePng,
  hueDistance,
} from './png-utils.mjs';
import { discoverPortfolioAssets } from './portfolio-guard.mjs';

const HUE_SECTORS = [
  { index: 0, range: '0-30', name: 'Crimson / Vermilion', centerHue: 15, sampleLightAccent: '#C63928', sampleDarkAccent: '#F06A5A' },
  { index: 1, range: '30-60', name: 'Terracotta / Amber', centerHue: 45, sampleLightAccent: '#C26724', sampleDarkAccent: '#EFA24C' },
  { index: 2, range: '60-90', name: 'Ochre / Brass Gold', centerHue: 75, sampleLightAccent: '#9A821E', sampleDarkAccent: '#DEC454' },
  { index: 3, range: '90-120', name: 'Olive / Chartreuse', centerHue: 105, sampleLightAccent: '#557E26', sampleDarkAccent: '#9AD459' },
  { index: 4, range: '120-150', name: 'Emerald / Forest', centerHue: 135, sampleLightAccent: '#1B7448', sampleDarkAccent: '#4ED08A' },
  { index: 5, range: '150-180', name: 'Jade / Teal', centerHue: 165, sampleLightAccent: '#137A72', sampleDarkAccent: '#48D2C6' },
  { index: 6, range: '180-210', name: 'Cyan / Cerulean', centerHue: 195, sampleLightAccent: '#1475A3', sampleDarkAccent: '#52C4F2' },
  { index: 7, range: '210-240', name: 'Cobalt / Ultramarine', centerHue: 225, sampleLightAccent: '#2552C2', sampleDarkAccent: '#6E9CFF' },
  { index: 8, range: '240-270', name: 'Indigo / Iris', centerHue: 255, sampleLightAccent: '#4945BC', sampleDarkAccent: '#9490FF' },
  { index: 9, range: '270-300', name: 'Violet / Plum', centerHue: 285, sampleLightAccent: '#7A3BA8', sampleDarkAccent: '#C580F5' },
  { index: 10, range: '300-330', name: 'Magenta / Berry', centerHue: 315, sampleLightAccent: '#AC3274', sampleDarkAccent: '#F075B8' },
  { index: 11, range: '330-360', name: 'Rose / Coral', centerHue: 345, sampleLightAccent: '#C43855', sampleDarkAccent: '#F5748E' },
];

function sectorForHue(h) {
  const norm = ((h % 360) + 360) % 360;
  return Math.min(11, Math.floor(norm / 30));
}

function classifyOccupancy(count, total) {
  if (count === 0) return 'OPEN';
  const share = count / Math.max(1, total);
  if (share >= 0.16 || count >= 6) return 'CROWDED';
  if (share >= 0.08 || count >= 3) return 'OCCUPIED';
  return 'LOW';
}

function parseExclude(exclude) {
  if (!exclude) return [];
  if (Array.isArray(exclude)) {
    return exclude.flatMap((x) => String(x).split(',')).map((s) => s.trim()).filter(Boolean);
  }
  return String(exclude).split(',').map((s) => s.trim()).filter(Boolean);
}

/**
 * Scan a portfolio directory and compute visual occupancy + open whitespace directions.
 */
export function analyzePortfolioWhitespace(portfolioPath, opts = {}) {
  const absRoot = path.resolve(portfolioPath);
  if (!fs.existsSync(absRoot)) {
    throw new Error(`Portfolio path not found: ${absRoot}`);
  }
  const kind = String(opts.kind || 'both').toLowerCase();
  if (!['icon', 'screenshot', 'both'].includes(kind)) {
    throw new Error(`Invalid --kind "${kind}". Expected icon, screenshot, or both.`);
  }
  const excludeTerms = parseExclude(opts.exclude);

  // Discover 1 canonical representative per app slug per asset type for fast Stage 0 scanning
  const iconAssets = (kind === 'icon' || kind === 'both')
    ? discoverPortfolioAssets(absRoot, 'icon', excludeTerms, { maxPerApp: 1 })
    : [];
  const screenAssets = (kind === 'screenshot' || kind === 'both')
    ? discoverPortfolioAssets(absRoot, 'screenshot', excludeTerms, { maxPerApp: 1 })
    : [];

  // Aggregate per-app visual profile (combining screenshot primary + icon when both exist)
  const bySlug = new Map();
  const ingestAsset = (asset, assetKind) => {
    try {
      const img = decodePng(asset.path);
      const aspect = img.height / Math.max(1, img.width);
      const crop = (assetKind === 'screenshot' && aspect >= 1.55)
        ? { top: 0.065, bottom: 0.045, left: 0, right: 0 }
        : null;
      const sig = computePaletteSignature(img, crop, 7);
      const prev = bySlug.get(asset.slug) || { slug: asset.slug, sources: [] };
      prev.sources.push({
        kind: assetKind,
        relPath: asset.relPath,
        isDark: sig.isDark,
        bgHex: sig.bgColor.hex,
        bgHsl: sig.bgColor.hsl,
        accentHex: sig.accentColor?.hex || null,
        accentHsl: sig.accentColor?.hsl || null,
      });
      // Prefer screenshot for UI polarity/background if present, fall back to icon
      if (assetKind === 'screenshot' || !prev.primary) {
        prev.primary = {
          kind: assetKind,
          isDark: sig.isDark,
          bgHex: sig.bgColor.hex,
          bgHsl: sig.bgColor.hsl,
          accentHex: sig.accentColor?.hex || null,
          accentHsl: sig.accentColor?.hsl || null,
        };
      }
      // Capture chromatic accent from icon if screenshot had an achromatic UI
      if (!prev.primary.accentHsl && sig.accentColor) {
        prev.primary.accentHex = sig.accentColor.hex;
        prev.primary.accentHsl = sig.accentColor.hsl;
      }
      bySlug.set(asset.slug, prev);
    } catch {
      // Skip unreadable PNGs cleanly
    }
  };

  for (const a of iconAssets) ingestAsset(a, 'icon');
  for (const a of screenAssets) ingestAsset(a, 'screenshot');

  const apps = [...bySlug.values()].sort((a, b) => a.slug.localeCompare(b.slug));
  const totalApps = apps.length;

  let darkCount = 0;
  let lightCount = 0;
  const accentSectors = HUE_SECTORS.map((s) => ({ ...s, count: 0, apps: [] }));
  const bgChromaticSectors = HUE_SECTORS.map((s) => ({ ...s, count: 0, apps: [] }));
  const bgAchromatic = { darkNeutral: [], lightNeutral: [] };
  const comboBuckets = new Map();

  for (const app of apps) {
    const p = app.primary;
    if (!p) continue;
    if (p.isDark) darkCount++;
    else lightCount++;

    let bgLabel;
    if (p.bgHsl.s >= 0.22 && p.bgHsl.l >= 0.06 && p.bgHsl.l <= 0.92) {
      const idx = sectorForHue(p.bgHsl.h);
      bgChromaticSectors[idx].count++;
      bgChromaticSectors[idx].apps.push(app.slug);
      bgLabel = `${p.isDark ? 'dark' : 'light'}-${HUE_SECTORS[idx].name.split(' / ')[0].toLowerCase()}`;
    } else if (p.isDark) {
      bgAchromatic.darkNeutral.push(app.slug);
      bgLabel = 'dark-neutral';
    } else {
      bgAchromatic.lightNeutral.push(app.slug);
      bgLabel = 'light-neutral';
    }

    let accentLabel = 'achromatic';
    if (p.accentHsl) {
      const idx = sectorForHue(p.accentHsl.h);
      accentSectors[idx].count++;
      accentSectors[idx].apps.push(app.slug);
      accentLabel = HUE_SECTORS[idx].name.split(' / ')[0].toLowerCase();
    }

    const comboKey = `${bgLabel} + ${accentLabel}`;
    const bucket = comboBuckets.get(comboKey) || { combo: comboKey, count: 0, apps: [], sampleBgHex: p.bgHex, sampleAccentHex: p.accentHex };
    bucket.count++;
    if (bucket.apps.length < 6) bucket.apps.push(app.slug);
    comboBuckets.set(comboKey, bucket);
  }

  const darkRatio = totalApps > 0 ? Number((darkCount / totalApps).toFixed(3)) : 0.5;
  const lightRatio = totalApps > 0 ? Number((lightCount / totalApps).toFixed(3)) : 0.5;
  const recommendedPolarity =
    totalApps < 2 ? 'balanced' :
    darkRatio >= 0.62 ? 'light' :
    darkRatio <= 0.38 ? 'dark' :
    'balanced';

  const hueOccupancy = accentSectors.map((s, i) => {
    const combinedCount = s.count + Math.round(bgChromaticSectors[i].count * 0.5);
    return {
      sector: s.index,
      range: s.range,
      name: s.name,
      centerHue: s.centerHue,
      accentCount: s.count,
      chromaticBgCount: bgChromaticSectors[i].count,
      occupancyScore: combinedCount,
      sharePct: totalApps > 0 ? Number(((s.count / totalApps) * 100).toFixed(1)) : 0,
      status: classifyOccupancy(s.count, totalApps),
      sampleApps: [...new Set([...s.apps, ...bgChromaticSectors[i].apps])].slice(0, 5),
      suggestedAccentHex: recommendedPolarity === 'dark' ? s.sampleDarkAccent : s.sampleLightAccent,
    };
  });

  // Select top 3 open/least-occupied hue corridors spaced >= 60 degrees apart for genuine Stage 0 diversity
  const sortedByOpen = [...hueOccupancy].sort((a, b) =>
    a.occupancyScore - b.occupancyScore ||
    a.accentCount - b.accentCount ||
    a.sector - b.sector
  );
  const openCorridors = [];
  for (const cand of sortedByOpen) {
    if (openCorridors.length >= 3) break;
    if (openCorridors.every((picked) => hueDistance(picked.centerHue, cand.centerHue) >= 60)) {
      openCorridors.push(cand);
    }
  }
  for (const cand of sortedByOpen) {
    if (openCorridors.length >= 3) break;
    if (!openCorridors.some((p) => p.sector === cand.sector)) {
      openCorridors.push(cand);
    }
  }

  // Crowded sectors & recurring background+accent clusters to avoid
  const crowdedSectors = [...hueOccupancy]
    .filter((s) => s.accentCount >= 2 || s.status === 'CROWDED' || s.status === 'OCCUPIED')
    .sort((a, b) => b.occupancyScore - a.occupancyScore || b.accentCount - a.accentCount)
    .slice(0, 4);

  const crowdedCombos = [...comboBuckets.values()]
    .filter((c) => c.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  // Build concise, actionable Stage 0 Art Director prompt guardrails
  const promptGuardrails = [];
  if (totalApps > 0) {
    if (recommendedPolarity === 'light') {
      promptGuardrails.push(
        `Portfolio polarity is ${Math.round(darkRatio * 100)}% dark (${darkCount}/${totalApps} apps) — bias Epoch 0 toward daylight, warm-paper, or bright translucent light canvases to stand out.`
      );
    } else if (recommendedPolarity === 'dark') {
      promptGuardrails.push(
        `Portfolio polarity is ${Math.round(lightRatio * 100)}% light (${lightCount}/${totalApps} apps) — bias Epoch 0 toward deep nocturnal, anodized dark, or jewel-toned dark canvases.`
      );
    } else {
      promptGuardrails.push(
        `Portfolio polarity is balanced (${darkCount} dark / ${lightCount} light across ${totalApps} apps) — diverge cleanly across both light and dark candidates.`
      );
    }
    if (openCorridors.length) {
      promptGuardrails.push(
        `Prefer under-occupied accent hue corridors: ${openCorridors.map((c) => `${c.name} (${c.range} deg, e.g. ${c.suggestedAccentHex}, currently ${c.accentCount} app(s))`).join('; ')}.`
      );
    }
    if (crowdedCombos.length) {
      promptGuardrails.push(
        `Avoid repeating crowded portfolio palette pairs: ${crowdedCombos.slice(0, 3).map((c) => `"${c.combo}" (${c.count} apps: ${c.apps.slice(0, 3).join(', ')})`).join('; ')}.`
      );
    }
  }

  const directorPromptBlock = promptGuardrails.length
    ? [
        '## Portfolio Differentiation Contract (Proactive App Store 4.3 Guard)',
        `Scanned ${totalApps} existing portfolio app(s) (${iconAssets.length} icon(s), ${screenAssets.length} primary screenshot(s)) at ${path.basename(absRoot)}.`,
        ...promptGuardrails.map((g) => `- ${g}`),
        '- Before committing to a final Epoch 0 winner, verify both app icon and primary screenshot against --portfolio-guard --strict.',
      ].join('\n')
    : '';

  return {
    schemaVersion: 'gestalt-portfolio-map-v1',
    portfolioRoot: absRoot,
    kind,
    excluded: excludeTerms,
    scannedApps: totalApps,
    scannedIcons: iconAssets.length,
    scannedScreenshots: screenAssets.length,
    polarity: {
      darkCount,
      lightCount,
      darkRatio,
      lightRatio,
      recommendedPolarity,
      darkNeutralBgCount: bgAchromatic.darkNeutral.length,
      lightNeutralBgCount: bgAchromatic.lightNeutral.length,
    },
    hueOccupancy,
    recommendedWhitespace: {
      recommendedPolarity,
      openCorridors: openCorridors.map((c) => ({
        name: c.name,
        range: c.range,
        accentCount: c.accentCount,
        status: c.status,
        suggestedAccentHex: c.suggestedAccentHex,
      })),
      crowdedSectors: crowdedSectors.map((c) => ({
        name: c.name,
        range: c.range,
        accentCount: c.accentCount,
        status: c.status,
        sampleApps: c.sampleApps,
      })),
      crowdedCombos,
      promptGuardrails,
    },
    directorPromptBlock,
  };
}
