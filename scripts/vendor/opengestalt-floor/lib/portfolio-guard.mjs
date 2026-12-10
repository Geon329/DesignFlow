/**
 * OpenGestalt Portfolio Guard (--portfolio-guard):
 * Cross-checks candidate app screenshots or icons against a portfolio of existing
 * shipped designs to prevent App Store Guideline 4.3 template/reskin collisions
 * and 4th-order cross-project RL mode collapse.
 *
 * Pure Node.js, zero npm dependencies.
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  clamp,
  computeDHash64,
  computeEdgeGrid,
  computePaletteSignature,
  contrastRatio,
  cosineSimilarity,
  decodePng,
  hammingDistance64,
  oklabDistance,
  paletteSignatureDistance,
  pearsonCorrelation,
  resizeRgba,
} from './png-utils.mjs';

const SKIP_DIRS = new Set([
  '.git',
  '.build',
  'DerivedData',
  'node_modules',
  'build',
  '.swiftpm',
  'Pods',
  'Carthage',
  '.gestalt',
]);

const SKIP_FILE_RE = /(checkpoint|contact[-_]?sheet|slop[-_]?marking|diff|squint|grid)\.png$/i;

function readPngDimensions(filePath) {
  try {
    const fd = fs.openSync(filePath, 'r');
    const hdr = Buffer.alloc(24);
    const bytesRead = fs.readSync(fd, hdr, 0, 24, 0);
    fs.closeSync(fd);
    if (bytesRead < 24) return null;
    if (hdr[0] !== 0x89 || hdr[1] !== 0x50 || hdr[2] !== 0x4e || hdr[3] !== 0x47) return null;
    const width = hdr.readUInt32BE(16);
    const height = hdr.readUInt32BE(20);
    return { width, height };
  } catch {
    return null;
  }
}

function inferAppSlug(filePath, rootDir) {
  const rel = path.relative(rootDir, filePath).split(path.sep);
  const appsIdx = rel.indexOf('apps');
  if (appsIdx !== -1 && appsIdx + 1 < rel.length) {
    return rel[appsIdx + 1];
  }
  // Fallback: parent folder name if nested, otherwise filename stem
  if (rel.length >= 2 && !['raw', 'framed', 'screenshots', 'icons', 'renders'].includes(rel[0].toLowerCase())) {
    return rel[0];
  }
  return path.basename(filePath, path.extname(filePath));
}

function isExcluded(filePath, slug, rootDir, excludeTerms) {
  if (!excludeTerms.length) return false;
  const rel = path.relative(rootDir, filePath).toLowerCase();
  const slugLower = slug.toLowerCase();
  const baseLower = path.basename(filePath, path.extname(filePath)).toLowerCase();
  return excludeTerms.some((term) => {
    const t = term.toLowerCase();
    return slugLower === t || baseLower === t || rel.includes(`/${t}/`) || rel.startsWith(`${t}/`);
  });
}

function walkPngs(dir, out = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (e.name.startsWith('.') && e.name !== '.well-known') continue;
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name)) continue;
      if (e.name.endsWith('.xcodeproj') || e.name.endsWith('.xcworkspace') || e.name.endsWith('.app')) continue;
      walkPngs(path.join(dir, e.name), out);
    } else if (e.isFile() && e.name.toLowerCase().endsWith('.png')) {
      if (SKIP_FILE_RE.test(e.name)) continue;
      out.push(path.join(dir, e.name));
    }
  }
  return out;
}

function isIconPath(filePath, dims) {
  const norm = filePath.replace(/\\/g, '/').toLowerCase();
  const isSquare = dims && Math.abs(dims.width / Math.max(1, dims.height) - 1) <= 0.08;
  if (norm.includes('appicon.appiconset/')) return Boolean(isSquare && dims.width >= 120);
  if (/(^|\/)(app)?icon[-_0-9a-z]*\.png$/i.test(norm)) return Boolean(isSquare && dims.width >= 120);
  return Boolean(isSquare && dims.width >= 256 && dims.width <= 2048 && !norm.includes('screenshot'));
}

function isScreenshotPath(filePath, dims) {
  const norm = filePath.replace(/\\/g, '/').toLowerCase();
  if (norm.includes('.xcassets/') || norm.includes('appicon.appiconset/')) return false;
  if (/(^|\/)(app)?icon[-_0-9a-z]*\.png$/i.test(norm)) return false;
  if (!dims || dims.width < 200 || dims.height < 200) return false;
  const aspect = dims.height / Math.max(1, dims.width);
  // Exclude square app icons unless explicitly inside screenshots/renders folder
  if (Math.abs(aspect - 1) <= 0.08 && !/screenshot|render|capture|screen/i.test(norm)) return false;
  return true;
}

/**
 * Discover portfolio assets cleanly for either flat folders or multi-app monorepos.
 */
export function discoverPortfolioAssets(portfolioPath, kind, excludeTerms = [], opts = {}) {
  const absRoot = path.resolve(portfolioPath);
  if (!fs.existsSync(absRoot)) {
    throw new Error(`Portfolio path not found: ${absRoot}`);
  }
  const allPngs = fs.statSync(absRoot).isFile() ? [absRoot] : walkPngs(absRoot);
  const maxPerApp = Number.isFinite(opts.maxPerApp) ? opts.maxPerApp : 3;

  const matched = [];
  for (const file of allPngs) {
    const slug = inferAppSlug(file, absRoot);
    if (isExcluded(file, slug, absRoot, excludeTerms)) continue;
    const dims = readPngDimensions(file);
    if (!dims) continue;
    if (kind === 'icon') {
      if (!isIconPath(file, dims)) continue;
    } else {
      if (!isScreenshotPath(file, dims)) continue;
    }
    matched.push({
      path: file,
      relPath: path.relative(absRoot, file) || path.basename(file),
      slug,
      width: dims.width,
      height: dims.height,
    });
  }

  if (kind === 'icon') {
    // Keep 1 canonical largest icon per app slug when multiple sizes exist in an app folder
    const bySlug = new Map();
    for (const item of matched) {
      const prev = bySlug.get(item.slug);
      const priority = (x) =>
        (x.relPath.includes('AppIcon.appiconset') ? 10000 : 0) +
        (x.width === 1024 ? 5000 : x.width);
      if (!prev || priority(item) > priority(prev)) {
        bySlug.set(item.slug, item);
      }
    }
    return [...bySlug.values()].sort((a, b) => a.slug.localeCompare(b.slug));
  }

  // For screenshots in multi-app repos, prefer primary / raw / ko or en locale shots and cap per app
  const bySlug = new Map();
  for (const item of matched) {
    const arr = bySlug.get(item.slug) || [];
    arr.push(item);
    bySlug.set(item.slug, arr);
  }
  const out = [];
  for (const [slug, items] of [...bySlug.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    // Prioritize raw simulator captures / primary home screens (01_*, home, raw/) over framed duplicates
    items.sort((a, b) => {
      const rank = (x) => {
        const p = x.relPath.toLowerCase();
        let score = 0;
        if (p.includes('/raw/')) score += 40;
        if (p.includes('/framed/')) score -= 15;
        if (/(^|\/)(01[-_]|home|main|hero|overview)/.test(p)) score += 20;
        if (/\/(en-us|en|ko)\//.test(p)) score += 10;
        if (p.includes('ipad')) score -= 10;
        return score;
      };
      return rank(b) - rank(a) || a.relPath.localeCompare(b.relPath);
    });
    const limit = bySlug.size > 5 ? maxPerApp : items.length;
    out.push(...items.slice(0, limit));
  }
  return out;
}

function extractVisualFingerprint(filePath, kind) {
  const img = decodePng(filePath);
  const aspect = img.height / Math.max(1, img.width);
  // Trim iOS status bar / home indicator slightly on tall screenshots so shared system chrome doesn't inflate similarity
  const crop = (kind === 'screenshot' && aspect >= 1.55)
    ? { top: 0.065, bottom: 0.045, left: 0, right: 0 }
    : null;
  const dHash = computeDHash64(img, crop);
  const palette = computePaletteSignature(img, crop, 7);
  const edgeCols = kind === 'icon' ? 8 : 8;
  const edgeRows = kind === 'icon' ? 8 : 16;
  const edge = computeEdgeGrid(img, edgeCols, edgeRows, crop);

  let iconLegibility = null;
  if (kind === 'icon') {
    const thumb = resizeRgba(img, 60, 60);
    const thumbEdge = computeEdgeGrid(thumb, 6, 6);
    const bgRgb = palette.bgColor.rgb;
    const bgLab = palette.bgColor.oklab;
    // Measure max perceptual contrast of significant foreground cluster (>= 3% area) vs border background
    let bestContrast = 1.0;
    let bestFgHex = palette.bgColor.hex;
    for (const c of palette.clusters) {
      if (c.share < 0.025) continue;
      if (oklabDistance(c.oklab, bgLab) < 0.04) continue;
      const cr = contrastRatio(c.rgb, bgRgb);
      if (cr > bestContrast) {
        bestContrast = cr;
        bestFgHex = c.hex;
      }
    }
    const readableAt60px = bestContrast >= 2.2 && thumbEdge.edgeEnergy >= 0.03;
    iconLegibility = {
      contrastAt60px: Number(bestContrast.toFixed(2)),
      foregroundHex: bestFgHex,
      backgroundHex: palette.bgColor.hex,
      edgeEnergyAt60px: thumbEdge.edgeEnergy,
      pass: readableAt60px,
      ...(readableAt60px
        ? {}
        : { warning: `Low 60x60 home-screen icon legibility (contrast ${bestContrast.toFixed(2)}:1, edge energy ${thumbEdge.edgeEnergy}).` }),
    };
  }

  return {
    width: img.width,
    height: img.height,
    dHash,
    palette,
    edge,
    iconLegibility,
  };
}

function evaluatePair(candFp, portFp, portItem, kind, thresholds) {
  const dHashDist = hammingDistance64(candFp.dHash, portFp.dHash);
  const dHashSim = 1 - dHashDist / 64;
  // Baseline-centered similarity: random unrelated images average ~28-32 Hamming bits
  const dHashCloseness = clamp((28 - dHashDist) / 28, 0, 1);
  const pal = paletteSignatureDistance(candFp.palette, portFp.palette);
  const palCloseness = clamp(1 - pal.distance / 45, 0, 1);
  const edgeCos = cosineSimilarity(candFp.edge.vector, portFp.edge.vector);
  const edgeCorr = pearsonCorrelation(candFp.edge.vector, portFp.edge.vector);
  const samePolarity = candFp.palette.isDark === portFp.palette.isDark;

  // Baseline-centered Guideline 4.3 collision risk (0..100; ~0-25 unrelated, ~55-74 similar, >=76 clone)
  let risk = (0.36 * dHashCloseness + 0.36 * palCloseness + 0.28 * edgeCorr) * 100;
  // Synergy bonus ONLY when BOTH palette and spatial structure align
  if (samePolarity && palCloseness >= 0.65 && edgeCorr >= 0.50) {
    risk += 10;
  }
  if (dHashDist <= thresholds.minDHashDist) {
    risk = Math.max(risk, 86);
  }
  const collisionRisk = clamp(Math.round(risk), 0, 100);

  const reasons = [];
  let verdict = 'PASS';

  const blockHit =
    dHashDist <= thresholds.minDHashDist ||
    (pal.distance <= thresholds.minPaletteDist && edgeCorr >= thresholds.maxEdgeSim) ||
    collisionRisk >= thresholds.blockRisk;

  const warnHit =
    dHashDist <= thresholds.minDHashDist + 4 ||
    (pal.distance <= thresholds.minPaletteDist + 4 && edgeCorr >= 0.35) ||
    edgeCorr >= Math.min(0.92, thresholds.maxEdgeSim + 0.14) ||
    collisionRisk >= thresholds.warnRisk;

  if (blockHit) verdict = 'BLOCK';
  else if (warnHit) verdict = 'WARN';

  if (dHashDist <= thresholds.minDHashDist + 4) {
    reasons.push(`perceptual dHash too close (${dHashDist}/64 bits)`);
  }
  if (pal.distance <= thresholds.minPaletteDist + 4) {
    reasons.push(
      `palette overlaps (distance ${pal.distance}/100, bg ${candFp.palette.bgColor.hex} vs ${portFp.palette.bgColor.hex}` +
      (pal.accentHueDelta !== null ? `, accent delta ${pal.accentHueDelta} deg)` : ')')
    );
  }
  if (edgeCorr >= thresholds.maxEdgeSim) {
    reasons.push(`layout/silhouette edge grid closely matches (correlation ${edgeCorr.toFixed(2)})`);
  }

  return {
    slug: portItem.slug,
    path: portItem.path,
    relPath: portItem.relPath,
    verdict,
    collisionRisk,
    dHashDistance: dHashDist,
    dHashSimilarity: Number(dHashSim.toFixed(3)),
    paletteDistance: pal.distance,
    bgLabDistance: pal.bgLabDistance,
    accentHueDelta: pal.accentHueDelta,
    edgeGridCosine: Number(edgeCos.toFixed(3)),
    edgeGridCorrelation: Number(edgeCorr.toFixed(3)),
    samePolarity,
    portfolioPalette: {
      backgroundHex: portFp.palette.bgColor.hex,
      accentHex: portFp.palette.accentColor?.hex || null,
      isDark: portFp.palette.isDark,
    },
    reasons,
  };
}

function buildRecommendations(candFp, topMatches, kind) {
  const recs = [];
  const worst = topMatches[0];
  if (!worst || worst.verdict === 'PASS') return recs;

  if (worst.paletteDistance <= 20) {
    recs.push(
      `Differentiate background/canvas polarity or tone from "${worst.slug}" (currently ${candFp.palette.bgColor.hex} vs ${worst.portfolioPalette.backgroundHex}).`
    );
  }
  if (worst.accentHueDelta !== null && worst.accentHueDelta < 35) {
    recs.push(
      `Rotate primary accent hue by >= 45 deg away from "${worst.slug}" (${worst.portfolioPalette.accentHex}).`
    );
  }
  if (worst.edgeGridCorrelation >= 0.65 || worst.dHashDistance <= 10) {
    recs.push(
      kind === 'icon'
        ? `Alter primary icon silhouette/composition so it reads unmistakably distinct from "${worst.slug}" at 60x60.`
        : `Break structural wireframe symmetry (header/card rhythm) relative to "${worst.slug}" to avoid Guideline 4.3 template clustering.`
    );
  }
  if (candFp.iconLegibility && !candFp.iconLegibility.pass) {
    recs.push(candFp.iconLegibility.warning);
  }
  return recs;
}

/**
 * Run portfolio-wide visual differentiation guard against one candidate PNG or a directory of candidates.
 */
export function runPortfolioGuard(candidatePath, portfolioPath, opts = {}) {
  const absCandidate = path.resolve(candidatePath);
  if (!fs.existsSync(absCandidate)) {
    throw new Error(`Candidate path not found: ${absCandidate}`);
  }

  const candidateFiles = fs.statSync(absCandidate).isDirectory()
    ? walkPngs(absCandidate)
    : [absCandidate];
  if (!candidateFiles.length) {
    throw new Error(`No PNG files found under candidate path: ${absCandidate}`);
  }

  // Resolve kind ('auto' infers from first candidate dimensions)
  let kind = (opts.kind || 'auto').toLowerCase();
  if (kind === 'auto') {
    const firstDims = readPngDimensions(candidateFiles[0]);
    if (!firstDims) throw new Error(`Candidate is not a valid PNG: ${candidateFiles[0]}`);
    const ratio = firstDims.width / Math.max(1, firstDims.height);
    kind = Math.abs(ratio - 1) <= 0.08 ? 'icon' : 'screenshot';
  }
  if (kind !== 'icon' && kind !== 'screenshot') {
    throw new Error(`Invalid --kind "${kind}". Expected auto, icon, or screenshot.`);
  }

  const excludeTerms = Array.isArray(opts.exclude)
    ? opts.exclude.flatMap((x) => String(x).split(',')).map((s) => s.trim()).filter(Boolean)
    : String(opts.exclude || '').split(',').map((s) => s.trim()).filter(Boolean);

  const thresholds = {
    minDHashDist: Number.isFinite(opts.minDHashDist) ? opts.minDHashDist : 6,
    minPaletteDist: Number.isFinite(opts.minPaletteDist) ? opts.minPaletteDist : 14,
    maxEdgeSim: Number.isFinite(opts.maxEdgeSim) ? opts.maxEdgeSim : (kind === 'icon' ? 0.68 : 0.66),
    warnRisk: Number.isFinite(opts.warnRisk) ? opts.warnRisk : 56,
    blockRisk: Number.isFinite(opts.blockRisk) ? opts.blockRisk : 76,
  };
  const topK = Number.isFinite(opts.top) ? Math.max(1, opts.top) : 5;

  const portfolioItems = discoverPortfolioAssets(portfolioPath, kind, excludeTerms, {
    maxPerApp: opts.maxPerApp,
  });

  // Decode & fingerprint every portfolio asset ONCE
  const portfolioFingerprints = [];
  const decodeErrors = [];
  for (const item of portfolioItems) {
    try {
      portfolioFingerprints.push({
        item,
        fp: extractVisualFingerprint(item.path, kind),
      });
    } catch (err) {
      decodeErrors.push({ path: item.path, error: err.message });
    }
  }

  const candidateReports = [];
  let overallVerdict = 'PASS';

  for (const candFile of candidateFiles) {
    const absFile = path.resolve(candFile);
    const candFp = extractVisualFingerprint(absFile, kind);
    const matches = [];

    for (const entry of portfolioFingerprints) {
      if (path.resolve(entry.item.path) === absFile) continue;
      matches.push(evaluatePair(candFp, entry.fp, entry.item, kind, thresholds));
    }

    matches.sort((a, b) =>
      b.collisionRisk - a.collisionRisk ||
      a.dHashDistance - b.dHashDistance ||
      a.paletteDistance - b.paletteDistance
    );

    const closest = matches.slice(0, topK);
    const worst = closest[0] || null;
    let verdict = worst ? worst.verdict : 'PASS';
    if (verdict === 'PASS' && candFp.iconLegibility && !candFp.iconLegibility.pass) {
      verdict = 'WARN';
    }

    if (verdict === 'BLOCK') overallVerdict = 'BLOCK';
    else if (verdict === 'WARN' && overallVerdict === 'PASS') overallVerdict = 'WARN';

    candidateReports.push({
      candidate: absFile,
      name: path.basename(absFile),
      size: `${candFp.width}x${candFp.height}`,
      palette: {
        backgroundHex: candFp.palette.bgColor.hex,
        accentHex: candFp.palette.accentColor?.hex || null,
        isDark: candFp.palette.isDark,
      },
      dHash: candFp.dHash.hex,
      ...(candFp.iconLegibility ? { iconLegibility: candFp.iconLegibility } : {}),
      verdict,
      maxCollisionRisk: worst ? worst.collisionRisk : 0,
      minDHashDistance: matches.length ? Math.min(...matches.map((m) => m.dHashDistance)) : 64,
      minPaletteDistance: matches.length ? Math.min(...matches.map((m) => m.paletteDistance)) : 100,
      closestMatches: closest,
      recommendations: buildRecommendations(candFp, closest, kind),
    });
  }

  return {
    schemaVersion: 'gestalt-portfolio-guard-v1',
    kind,
    portfolioRoot: path.resolve(portfolioPath),
    excluded: excludeTerms,
    portfolioScannedCount: portfolioFingerprints.length,
    portfolioUniqueSlugs: new Set(portfolioFingerprints.map((e) => e.item.slug)).size,
    decodeErrorsCount: decodeErrors.length,
    thresholds,
    verdict: overallVerdict,
    pass: overallVerdict !== 'BLOCK',
    candidates: candidateReports,
  };
}
