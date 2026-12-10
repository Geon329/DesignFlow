/**
 * OpenGestalt SwiftUI Bridge:
 *  1) --export-swiftui: Extract CSS :root tokens / Taste Canvas / JSON organTokens
 *     into idiomatic Swift 5.9 / iOS 17 SwiftUI DesignTokens (and optional --forgekit
 *     ForgeTheme + ForgeStylePack adapters), with automatic WCAG contrast checks.
 *  2) --compare-native: Compare an approved HTML prototype render PNG against a real
 *     iOS Simulator / device screenshot PNG (palette, polarity, layout edge grid,
 *     64-bit dHash, regional luminance drift, and optional 3-panel diff PNG).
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
  hslToRgb,
  hueDistance,
  oklabDistance,
  paletteSignatureDistance,
  parseCssColor,
  pearsonCorrelation,
  relativeLuminance,
  renderSideBySideDiffPng,
  resizeRgba,
  rgbToHex,
  rgbToHsl,
  rgbToOklab,
  rgbToSwiftHexLiteral,
} from './png-utils.mjs';

function toPascalCase(raw) {
  const cleaned = String(raw || 'Design')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim();
  if (!cleaned) return 'Design';
  const words = cleaned.split(/\s+/).map((w) => w.charAt(0).toUpperCase() + w.slice(1));
  let joined = words.join('');
  if (/^[0-9]/.test(joined)) joined = 'App' + joined;
  return joined;
}

function toCamelCase(pascal) {
  if (!pascal) return 'design';
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
}

function toKebabCase(raw) {
  return String(raw || 'design')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'design';
}

function resolveInputFile(inputPath) {
  const abs = path.resolve(inputPath);
  if (!fs.existsSync(abs)) {
    throw new Error(`Input path not found: ${abs}`);
  }
  if (fs.statSync(abs).isDirectory()) {
    const idx = path.join(abs, 'index.html');
    if (fs.existsSync(idx)) return idx;
    const html = fs.readdirSync(abs).find((f) => f.endsWith('.html'));
    if (html) return path.join(abs, html);
    throw new Error(`Directory "${abs}" contains no index.html or .html prototype.`);
  }
  return abs;
}

function extractCssVarBlock(cssText) {
  const tokens = {};
  const clean = cssText.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of clean.matchAll(/(--[a-z0-9-_]+)\s*:\s*([^;}\n]+)\s*;?/gi)) {
    const key = m[1].trim().toLowerCase();
    if (key === '--canvas' || key.startsWith('--canvas-')) continue;
    tokens[key] = m[2].trim();
  }
  return tokens;
}

function resolveCssVarValue(val, map, depth = 0) {
  if (!val || typeof val !== 'string' || depth > 5) return val;
  const m = val.match(/^var\(\s*(--[a-z0-9-_]+)(?:\s*,\s*([^)]+))?\s*\)$/i);
  if (!m) return val;
  const target = map[m[1].toLowerCase()];
  if (target) return resolveCssVarValue(target, map, depth + 1);
  return m[2] ? m[2].trim() : val;
}

function extractInlineStyleFallbacks(src) {
  const found = {};
  // Capture body / .shell / .phone background and color
  const bodyMatch = src.match(/(?:body|html|\.app|\.phone|\.shell)\s*\{([^}]*)\}/i);
  if (bodyMatch) {
    const body = bodyMatch[1];
    const bgHex = body.match(/background(?:-color)?\s*:\s*([^;]+)/i);
    if (bgHex) {
      const colorToken = bgHex[1].match(/(#[0-9a-f]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\))/i);
      if (colorToken) found.background = colorToken[1];
    }
    const fgHex = body.match(/(?:^|[;\s])color\s*:\s*([^;]+)/i);
    if (fgHex) {
      const colorToken = fgHex[1].match(/(#[0-9a-f]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\))/i);
      if (colorToken) found.ink = colorToken[1];
    }
    const ff = body.match(/font-family\s*:\s*([^;]+)/i);
    if (ff) found.fontFamily = ff[1].trim();
  }
  // Detect glassmorphism / blur surfaces
  found.usesMaterial = /backdrop-filter\s*:\s*blur\(/i.test(src) || /-webkit-backdrop-filter\s*:\s*blur\(/i.test(src);

  // Sample border-radius values
  const radii = [];
  for (const m of src.matchAll(/border-radius\s*:\s*(\d+(?:\.\d+)?)px/gi)) {
    const v = parseFloat(m[1]);
    if (v >= 2 && v <= 48) radii.push(v);
  }
  if (radii.length) {
    radii.sort((a, b) => a - b);
    found.medianRadius = radii[Math.floor(radii.length / 2)];
  }
  return found;
}

function findColorToken(tokens, patterns) {
  for (const pat of patterns) {
    for (const [key, rawVal] of Object.entries(tokens)) {
      if (!pat.test(key)) continue;
      const resolved = resolveCssVarValue(rawVal, tokens);
      const parsed = parseCssColor(resolved);
      if (parsed && parsed.a > 0.05) {
        return { key, raw: resolved, color: parsed };
      }
      // Handle linear-gradient(...) by extracting its first color stop
      if (/gradient\(/i.test(resolved)) {
        const stop = resolved.match(/(#[0-9a-f]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\))/i);
        if (stop) {
          const parsedStop = parseCssColor(stop[1]);
          if (parsedStop && parsedStop.a > 0.05) {
            return { key, raw: stop[1], color: parsedStop };
          }
        }
      }
    }
  }
  return null;
}

function findStringToken(tokens, patterns) {
  for (const pat of patterns) {
    for (const [key, rawVal] of Object.entries(tokens)) {
      if (pat.test(key)) return resolveCssVarValue(rawVal, tokens);
    }
  }
  return null;
}

function findPixelToken(tokens, patterns) {
  const s = findStringToken(tokens, patterns);
  if (!s) return null;
  const m = s.match(/(\d+(?:\.\d+)?)\s*px/i);
  if (m) return parseFloat(m[1]);
  const num = parseFloat(s);
  return Number.isFinite(num) ? num : null;
}

function inferFontDesign(fontStack) {
  if (!fontStack) return 'default';
  const s = fontStack.toLowerCase();
  if (/mono|courier|jetbrains|ibm plex mono|fira code|sf mono|menlo|consolas/.test(s)) return 'monospaced';
  if (/rounded|nunito|quicksand|fredoka|rubik|sf pro rounded/.test(s)) return 'rounded';
  if (/serif|georgia|garamond|playfair|instrument serif|newsreader|baskerville|times|fraunces/.test(s)) return 'serif';
  return 'default';
}

function compositeOver(fg, bg) {
  const a = clamp(fg.a ?? 1, 0, 1);
  if (a >= 0.999) return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
  return {
    r: Math.round(fg.r * a + bg.r * (1 - a)),
    g: Math.round(fg.g * a + bg.g * (1 - a)),
    b: Math.round(fg.b * a + bg.b * (1 - a)),
    a: 1,
  };
}

function blendColor(c1, c2, t) {
  return {
    r: Math.round(c1.r * (1 - t) + c2.r * t),
    g: Math.round(c1.g * (1 - t) + c2.g * t),
    b: Math.round(c1.b * (1 - t) + c2.b * t),
    a: 1,
  };
}

function shiftLightness(rgb, targetL, satScale = 1) {
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  const out = hslToRgb(hsl.h, clamp(hsl.s * satScale, 0, 1), clamp(targetL, 0.03, 0.98));
  return { ...out, a: 1 };
}

function chooseOnAccent(accentRgb) {
  const white = { r: 255, g: 255, b: 255, a: 1 };
  const darkInk = { r: 20, g: 23, b: 28, a: 1 };
  const crWhite = contrastRatio(white, accentRgb);
  const crDark = contrastRatio(darkInk, accentRgb);
  return crWhite >= crDark
    ? { color: white, contrast: Number(crWhite.toFixed(2)) }
    : { color: darkInk, contrast: Number(crDark.toFixed(2)) };
}

function ensureReadableAccent(accentRgb, bgRgb, minRatio = 3.0) {
  if (contrastRatio(accentRgb, bgRgb) >= minRatio) return accentRgb;
  const bgIsDark = relativeLuminance(bgRgb.r, bgRgb.g, bgRgb.b) < 0.25;
  const hsl = rgbToHsl(accentRgb.r, accentRgb.g, accentRgb.b);
  for (let step = 1; step <= 14; step++) {
    const candidateL = bgIsDark
      ? clamp(hsl.l + step * 0.045, 0.45, 0.85)
      : clamp(hsl.l - step * 0.045, 0.18, 0.50);
    const cand = { ...hslToRgb(hsl.h, clamp(hsl.s, 0.35, 0.92), candidateL), a: 1 };
    if (contrastRatio(cand, bgRgb) >= minRatio) return cand;
  }
  return accentRgb;
}

function buildCounterpartPalette(primary, primaryIsDark) {
  // Synthesize harmonious light/dark counterpart preserving hue identity
  if (primaryIsDark) {
    const lightBg = shiftLightness(primary.background, 0.96, 0.35);
    const lightSurface = { r: 255, g: 255, b: 255, a: 1 };
    const lightInk = shiftLightness(primary.background, 0.12, 0.25);
    const lightAccent = ensureReadableAccent(shiftLightness(primary.accent, 0.40, 0.95), lightBg, 3.8);
    return { background: lightBg, surface: lightSurface, ink: lightInk, accent: lightAccent };
  }
  const darkBg = shiftLightness(primary.background, 0.09, 0.35);
  const darkSurface = shiftLightness(primary.background, 0.15, 0.35);
  const darkInk = shiftLightness(primary.background, 0.94, 0.15);
  const darkAccent = ensureReadableAccent(shiftLightness(primary.accent, 0.64, 0.95), darkBg, 3.8);
  return { background: darkBg, surface: darkSurface, ink: darkInk, accent: darkAccent };
}

function parseJsonTokenSource(jsonObj) {
  const tokens = {};
  if (jsonObj.rootTokens && typeof jsonObj.rootTokens === 'object') {
    for (const [k, v] of Object.entries(jsonObj.rootTokens)) {
      tokens[k.toLowerCase()] = String(v);
    }
  }
  if (jsonObj.organTokens && typeof jsonObj.organTokens === 'object') {
    const ot = jsonObj.organTokens;
    if (ot.bg || ot.background) tokens['--bg'] = ot.bg || ot.background;
    if (ot.surface) tokens['--surface'] = ot.surface;
    if (ot.ink || ot.text) tokens['--ink'] = ot.ink || ot.text;
    if (ot.accent) tokens['--accent'] = ot.accent;
    if (ot.displayFont) tokens['--font-display'] = ot.displayFont;
    if (ot.bodyFont) tokens['--font-body'] = ot.bodyFont;
  }
  if (Array.isArray(jsonObj.palette) && jsonObj.palette.length >= 2) {
    if (!tokens['--bg'] && jsonObj.palette[0]?.hex) tokens['--bg'] = jsonObj.palette[0].hex;
    const chromatic = jsonObj.palette.find((c) => {
      const p = parseCssColor(c.hex);
      return p && rgbToHsl(p.r, p.g, p.b).s > 0.3;
    });
    if (!tokens['--accent'] && chromatic?.hex) tokens['--accent'] = chromatic.hex;
  }
  return tokens;
}

/**
 * Extract structured SwiftUI design tokens from an HTML prototype, Taste Canvas, CSS, or JSON file.
 */
export function extractSwiftUITokens(inputPath, opts = {}) {
  const absFile = resolveInputFile(inputPath);
  const rawContent = fs.readFileSync(absFile, 'utf8');
  const ext = path.extname(absFile).toLowerCase();

  let rootTokens = {};
  let darkTokens = {};
  let lightTokens = {};
  let fallbacks = { usesMaterial: false };

  if (ext === '.json') {
    rootTokens = parseJsonTokenSource(JSON.parse(rawContent));
  } else {
    // Parse :root blocks
    for (const rm of rawContent.matchAll(/:root\s*\{([\s\S]*?)\}/gi)) {
      Object.assign(rootTokens, extractCssVarBlock(rm[1]));
    }
    // Parse explicit dark / light theme overrides if present
    for (const dm of rawContent.matchAll(/(?:@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)\s*\{[\s\S]*?:root|\[data-theme=["']dark["']\]|\.dark)\s*\{([\s\S]*?)\}/gi)) {
      Object.assign(darkTokens, extractCssVarBlock(dm[1]));
    }
    for (const lm of rawContent.matchAll(/(?:@media\s*\(\s*prefers-color-scheme\s*:\s*light\s*\)\s*\{[\s\S]*?:root|\[data-theme=["']light["']\]|\.light)\s*\{([\s\S]*?)\}/gi)) {
      Object.assign(lightTokens, extractCssVarBlock(lm[1]));
    }
    fallbacks = extractInlineStyleFallbacks(rawContent);
  }

  // Fallback hex scan if a file has neither :root nor body color declarations
  const allHexColors = [];
  for (const hm of rawContent.matchAll(/#([0-9a-f]{6})\b/gi)) {
    const parsed = parseCssColor('#' + hm[1]);
    if (parsed) allHexColors.push(parsed);
  }

  const bgMatch = findColorToken(rootTokens, [
    /^--(taste-)?(bg|background)(-primary|-base|-canvas|-page|-main)?$/,
    /^--(taste-)?bg-top$/,
    /^--(taste-)?canvas-bg$/,
    /^--(taste-)?field$/,
    /^--(taste-)?paper$/,
    /bg|background/,
  ]);
  const bgTopMatch = findColorToken(rootTokens, [/^--(taste-)?bg-top$/, /^--(taste-)?background-top$/]);
  const bgBottomMatch = findColorToken(rootTokens, [/^--(taste-)?bg-bottom$/, /^--(taste-)?background-bottom$/, /^--(taste-)?bg-deep$/]);
  const surfaceMatch = findColorToken(rootTokens, [
    /^--(taste-)?(surface|card|panel|glass|elevated)(-primary|-bg|-1)?$/,
    /surface|card|panel|glass/,
  ]);
  const inkMatch = findColorToken(rootTokens, [
    /^--(taste-)?(ink|text|fg|foreground)(-primary|-main|-strong)?$/,
    /ink|text-primary|foreground/,
  ]);
  const inkSecondaryMatch = findColorToken(rootTokens, [
    /^--(taste-)?(ink|text|fg)-(secondary|muted|subtle|dim|2)$/,
    /^--(taste-)?(muted|secondary-text|subtext)$/,
    /muted|secondary/,
  ]);
  const accentMatch = findColorToken(rootTokens, [
    /^--(taste-)?(accent|primary|brand|highlight)(-primary|-main|-1)?$/,
    /accent|brand|primary/,
  ]);
  const accentAltMatch = findColorToken(rootTokens, [
    /^--(taste-)?(accent|brand|highlight)-(alt|2|secondary|bright|soft)$/,
    /^--(taste-)?secondary$/,
  ]);
  const hairlineMatch = findColorToken(rootTokens, [
    /^--(taste-)?(hairline|border|divider|line|rule|stroke)(-subtle)?$/,
    /border|hairline|divider/,
  ]);
  const positiveMatch = findColorToken(rootTokens, [/^--(taste-)?(positive|success|ok|good|green)$/]);
  const criticalMatch = findColorToken(rootTokens, [/^--(taste-)?(critical|danger|error|destructive|warn|red)$/]);

  // Resolve primary colors with sensible fallbacks
  const rawBg = bgMatch?.color || parseCssColor(fallbacks.background) || allHexColors[0] || { r: 247, g: 245, b: 240, a: 1 };
  const background = { r: rawBg.r, g: rawBg.g, b: rawBg.b, a: 1 };
  const detectedDark = relativeLuminance(background.r, background.g, background.b) < 0.24;
  const appearancePref = (opts.appearance || 'auto').toLowerCase();
  const isDark = appearancePref === 'dark' ? true : appearancePref === 'light' ? false : detectedDark;

  const backgroundTop = bgTopMatch ? compositeOver(bgTopMatch.color, background) : background;
  const backgroundBottom = bgBottomMatch
    ? compositeOver(bgBottomMatch.color, background)
    : (isDark ? blendColor(background, { r: 0, g: 0, b: 0, a: 1 }, 0.18) : blendColor(background, { r: 0, g: 0, b: 0, a: 1 }, 0.04));

  const surfaceRaw = surfaceMatch?.color;
  const surfaceIsMaterial = Boolean(
    fallbacks.usesMaterial || (surfaceRaw && surfaceRaw.a < 0.92 && surfaceRaw.a > 0.05)
  );
  const surface = surfaceRaw
    ? compositeOver(surfaceRaw, background)
    : (isDark ? blendColor(background, { r: 255, g: 255, b: 255, a: 1 }, 0.08) : { r: 255, g: 255, b: 255, a: 1 });

  let inkPrimary = inkMatch
    ? compositeOver(inkMatch.color, background)
    : (parseCssColor(fallbacks.ink) || (isDark ? { r: 244, g: 245, b: 247, a: 1 } : { r: 20, g: 23, b: 28, a: 1 }));
  // Guard WCAG readability if ink ended up colliding with background
  if (contrastRatio(inkPrimary, background) < 4.5) {
    inkPrimary = isDark ? { r: 244, g: 245, b: 247, a: 1 } : { r: 20, g: 23, b: 28, a: 1 };
  }

  const inkSecondary = inkSecondaryMatch
    ? compositeOver(inkSecondaryMatch.color, background)
    : blendColor(inkPrimary, background, 0.34);

  // Pick chromatic accent from tokens or fallback hex list
  const bgOklab = rgbToOklab(background.r, background.g, background.b);
  const fallbackChromatic = allHexColors.find((c) => {
    const h = rgbToHsl(c.r, c.g, c.b);
    return h.s >= 0.32 && h.l >= 0.18 && h.l <= 0.82 && oklabDistance(rgbToOklab(c.r, c.g, c.b), bgOklab) > 0.14;
  });
  const accent = accentMatch
    ? compositeOver(accentMatch.color, background)
    : (fallbackChromatic || (isDark ? { r: 94, g: 214, b: 173, a: 1 } : { r: 196, g: 77, b: 43, a: 1 }));
  const accentAlt = accentAltMatch
    ? compositeOver(accentAltMatch.color, background)
    : (isDark ? blendColor(accent, { r: 255, g: 255, b: 255, a: 1 }, 0.18) : blendColor(accent, { r: 0, g: 0, b: 0, a: 1 }, 0.16));

  const onAccentChoice = chooseOnAccent(accent);
  const hairline = hairlineMatch
    ? compositeOver(hairlineMatch.color, background)
    : blendColor(inkPrimary, background, 0.80);
  const positive = positiveMatch
    ? compositeOver(positiveMatch.color, background)
    : (isDark ? { r: 52, g: 211, b: 153, a: 1 } : { r: 22, g: 163, b: 74, a: 1 });
  const critical = criticalMatch
    ? compositeOver(criticalMatch.color, background)
    : (isDark ? { r: 248, g: 113, b: 113, a: 1 } : { r: 220, g: 38, b: 38, a: 1 });

  // Typography & shape inference
  const displayFontRaw = findStringToken(rootTokens, [/font-display|font-heading|font-serif|display-font/]) || fallbacks.fontFamily || '';
  const bodyFontRaw = findStringToken(rootTokens, [/font-body|font-sans|font-ui|font-main|body-font/]) || fallbacks.fontFamily || displayFontRaw;
  const monoFontRaw = findStringToken(rootTokens, [/font-mono|mono-font/]) || '';
  const fontDesign = inferFontDesign(bodyFontRaw);
  const displayFontDesign = inferFontDesign(displayFontRaw || bodyFontRaw);

  const cornerRadius = Math.round(clamp(
    findPixelToken(rootTokens, [/^--(taste-)?radius(-md|-base|-control|-sm)?$/, /radius/]) ?? fallbacks.medianRadius ?? 16,
    4,
    32
  ));
  const cardCornerRadius = Math.round(clamp(
    findPixelToken(rootTokens, [/^--(taste-)?radius-(card|lg|xl|panel)$/, /card-radius/]) ?? Math.min(28, cornerRadius + 4),
    6,
    36
  ));
  const spacingUnit = Math.round(clamp(
    findPixelToken(rootTokens, [/^--(taste-)?space(-unit|-base|-sm)?$/, /gap|spacing/]) ?? 8,
    4,
    16
  ));

  const shape = cornerRadius <= 12 ? 'crisp' : cornerRadius <= 24 ? 'soft' : 'pill';

  // Light / Dark pair for ForgeStylePack
  const primaryPalette = { background, surface, ink: inkPrimary, accent };
  let lightPalette;
  let darkPalette;
  let synthesizedCounterpart = true;

  if (isDark) {
    darkPalette = primaryPalette;
    if (Object.keys(lightTokens).length >= 2) {
      const mergedLight = { ...rootTokens, ...lightTokens };
      const lb = findColorToken(mergedLight, [/bg|background/])?.color;
      const ls = findColorToken(mergedLight, [/surface|card/])?.color;
      const li = findColorToken(mergedLight, [/ink|text/])?.color;
      const la = findColorToken(mergedLight, [/accent|primary/])?.color;
      if (lb && li) {
        lightPalette = {
          background: compositeOver(lb, { r: 255, g: 255, b: 255, a: 1 }),
          surface: ls ? compositeOver(ls, lb) : { r: 255, g: 255, b: 255, a: 1 },
          ink: compositeOver(li, lb),
          accent: la ? compositeOver(la, lb) : primaryPalette.accent,
        };
        synthesizedCounterpart = false;
      }
    }
    if (!lightPalette) lightPalette = buildCounterpartPalette(primaryPalette, true);
  } else {
    lightPalette = primaryPalette;
    if (Object.keys(darkTokens).length >= 2) {
      const mergedDark = { ...rootTokens, ...darkTokens };
      const db = findColorToken(mergedDark, [/bg|background/])?.color;
      const ds = findColorToken(mergedDark, [/surface|card/])?.color;
      const di = findColorToken(mergedDark, [/ink|text/])?.color;
      const da = findColorToken(mergedDark, [/accent|primary/])?.color;
      if (db && di) {
        darkPalette = {
          background: compositeOver(db, { r: 0, g: 0, b: 0, a: 1 }),
          surface: ds ? compositeOver(ds, db) : blendColor(db, { r: 255, g: 255, b: 255, a: 1 }, 0.08),
          ink: compositeOver(di, db),
          accent: da ? compositeOver(da, db) : primaryPalette.accent,
        };
        synthesizedCounterpart = false;
      }
    }
    if (!darkPalette) darkPalette = buildCounterpartPalette(primaryPalette, false);
  }

  const baseName = opts.name || path.basename(absFile, path.extname(absFile));
  const typeName = toPascalCase(baseName);
  const memberName = toCamelCase(typeName);
  const styleId = toKebabCase(typeName);

  const wcag = {
    inkOnBackground: Number(contrastRatio(inkPrimary, background).toFixed(2)),
    inkOnSurface: Number(contrastRatio(inkPrimary, surface).toFixed(2)),
    secondaryOnBackground: Number(contrastRatio(inkSecondary, background).toFixed(2)),
    onAccentContrast: onAccentChoice.contrast,
    accentOnBackground: Number(contrastRatio(accent, background).toFixed(2)),
  };

  return {
    schemaVersion: 'gestalt-swiftui-tokens-v1',
    source: path.basename(absFile),
    typeName,
    memberName,
    styleId,
    isDark,
    surfaceIsMaterial,
    synthesizedCounterpart,
    rootTokenCount: Object.keys(rootTokens).length,
    rootTokens,
    colors: {
      background: colorEntry(background),
      backgroundTop: colorEntry(backgroundTop),
      backgroundBottom: colorEntry(backgroundBottom),
      surface: colorEntry(surface),
      inkPrimary: colorEntry(inkPrimary),
      inkSecondary: colorEntry(inkSecondary),
      accent: colorEntry(accent),
      accentAlt: colorEntry(accentAlt),
      onAccent: colorEntry(onAccentChoice.color),
      hairline: colorEntry(hairline),
      positive: colorEntry(positive),
      critical: colorEntry(critical),
    },
    palettes: {
      light: {
        background: colorEntry(lightPalette.background),
        surface: colorEntry(lightPalette.surface),
        ink: colorEntry(lightPalette.ink),
        accent: colorEntry(lightPalette.accent),
      },
      dark: {
        background: colorEntry(darkPalette.background),
        surface: colorEntry(darkPalette.surface),
        ink: colorEntry(darkPalette.ink),
        accent: colorEntry(darkPalette.accent),
      },
    },
    typography: {
      fontDesign,
      displayFontDesign,
      rawDisplayFont: displayFontRaw || null,
      rawBodyFont: bodyFontRaw || null,
      rawMonoFont: monoFontRaw || null,
    },
    geometry: {
      shape,
      cornerRadius,
      cardCornerRadius,
      spacingUnit,
    },
    wcag,
  };
}

function colorEntry(rgb) {
  return {
    hex: rgbToHex(rgb.r, rgb.g, rgb.b),
    swiftHex: rgbToSwiftHexLiteral(rgb.r, rgb.g, rgb.b),
    r: rgb.r,
    g: rgb.g,
    b: rgb.b,
  };
}

/**
 * Render compilable Swift 5.9 / iOS 17 SwiftUI tokens (plus optional ForgeKit adapter).
 */
export function renderSwiftUITokensCode(spec, opts = {}) {
  const includeForgeKit = Boolean(opts.forgekit);
  const c = spec.colors;
  const g = spec.geometry;
  const t = spec.typography;
  const lp = spec.palettes.light;
  const dp = spec.palettes.dark;

  const lines = [
    `// Generated by OpenGestalt (--export-swiftui) from ${spec.source}`,
    `// Polarity: ${spec.isDark ? 'dark' : 'light'} | Shape: .${g.shape} | FontDesign: .${t.fontDesign} | WCAG Ink/Bg: ${spec.wcag.inkOnBackground}:1 | OnAccent: ${spec.wcag.onAccentContrast}:1`,
    'import SwiftUI',
  ];
  if (includeForgeKit) {
    lines.push('import ForgeKit');
  }
  lines.push(
    '',
    `public enum ${spec.typeName}Tokens {`,
    `  public static let styleID = "${spec.styleId}"`,
    `  public static let preferredColorScheme: ColorScheme = ${spec.isDark ? '.dark' : '.light'}`,
    `  public static let fontDesign: Font.Design = .${t.fontDesign}`,
    `  public static let displayFontDesign: Font.Design = .${t.displayFontDesign}`,
    `  public static let cornerRadius: CGFloat = ${g.cornerRadius}`,
    `  public static let cardCornerRadius: CGFloat = ${g.cardCornerRadius}`,
    `  public static let spacingUnit: CGFloat = ${g.spacingUnit}`,
    `  public static let surfaceIsMaterial: Bool = ${spec.surfaceIsMaterial ? 'true' : 'false'}`,
    '',
    '  // MARK: - Core Palette (sRGB)',
    `  public static let background = srgb(${c.background.swiftHex})`,
    `  public static let backgroundTop = srgb(${c.backgroundTop.swiftHex})`,
    `  public static let backgroundBottom = srgb(${c.backgroundBottom.swiftHex})`,
    `  public static let surface = srgb(${c.surface.swiftHex})`,
    `  public static let inkPrimary = srgb(${c.inkPrimary.swiftHex})`,
    `  public static let inkSecondary = srgb(${c.inkSecondary.swiftHex})`,
    `  public static let accent = srgb(${c.accent.swiftHex})`,
    `  public static let accentAlt = srgb(${c.accentAlt.swiftHex})`,
    `  public static let onAccent = srgb(${c.onAccent.swiftHex})`,
    `  public static let hairline = srgb(${c.hairline.swiftHex})`,
    `  public static let positive = srgb(${c.positive.swiftHex})`,
    `  public static let critical = srgb(${c.critical.swiftHex})`,
    '',
    '  public static func srgb(_ hex: UInt32, opacity: Double = 1.0) -> Color {',
    '    Color(',
    '      .sRGB,',
    '      red: Double((hex >> 16) & 0xFF) / 255.0,',
    '      green: Double((hex >> 8) & 0xFF) / 255.0,',
    '      blue: Double(hex & 0xFF) / 255.0,',
    '      opacity: opacity',
    '    )',
    '  }',
    '}'
  );

  if (includeForgeKit) {
    const shadowColor = spec.isDark ? c.accent.swiftHex : '0x000000';
    const shadowOpacity = spec.isDark ? '0.16' : '0.08';
    const shadowRadius = g.shape === 'crisp' ? 8 : 14;
    const shadowY = g.shape === 'crisp' ? 2 : 5;
    lines.push(
      '',
      '// MARK: - ForgeKit Adapters',
      '',
      'extension ForgeTheme {',
      `  public static let ${spec.memberName} = ForgeTheme(`,
      `    id: "${spec.styleId}",`,
      `    accent: ${spec.typeName}Tokens.accent,`,
      `    accentAlt: ${spec.typeName}Tokens.accentAlt,`,
      `    backgroundTop: ${spec.typeName}Tokens.backgroundTop,`,
      `    backgroundBottom: ${spec.typeName}Tokens.backgroundBottom,`,
      `    surface: ${spec.typeName}Tokens.surface,`,
      `    textPrimary: ${spec.typeName}Tokens.inkPrimary,`,
      `    textSecondary: ${spec.typeName}Tokens.inkSecondary,`,
      `    shape: .${g.shape},`,
      `    fontDesign: .${t.fontDesign},`,
      `    prefersDarkContent: ${spec.isDark ? 'false' : 'true'},`,
      `    onAccent: ${spec.typeName}Tokens.onAccent,`,
      `    hairline: ${spec.typeName}Tokens.hairline,`,
      `    positive: ${spec.typeName}Tokens.positive,`,
      `    critical: ${spec.typeName}Tokens.critical`,
      '  )',
      '}',
      '',
      'extension ForgeStylePack {',
      spec.synthesizedCounterpart
        ? `  /// Counterpart ${spec.isDark ? 'light' : 'dark'} palette was synthesized from the extracted ${spec.isDark ? 'dark' : 'light'} prototype.`
        : '  /// Both light and dark palettes were extracted directly from the prototype.',
      `  public static let ${spec.memberName} = ForgeStylePack(`,
      `    id: "${spec.styleId}",`,
      `    light: Palette(background: ${lp.background.swiftHex}, surface: ${lp.surface.swiftHex}, ink: ${lp.ink.swiftHex}, accent: ${lp.accent.swiftHex}),`,
      `    dark: Palette(background: ${dp.background.swiftHex}, surface: ${dp.surface.swiftHex}, ink: ${dp.ink.swiftHex}, accent: ${dp.accent.swiftHex}),`,
      `    fontDesign: .${t.fontDesign},`,
      `    cornerRadius: ${g.cornerRadius},`,
      `    shadow: Shadow(color: ${shadowColor}, opacity: ${shadowOpacity}, radius: ${shadowRadius}, y: ${shadowY}),`,
      `    symbolWeight: ${spec.isDark ? '.semibold' : '.regular'},`,
      `    symbolFill: ${spec.isDark ? 'true' : 'false'},`,
      `    surfaceIsMaterial: ${spec.surfaceIsMaterial ? 'true' : 'false'}`,
      '  )',
      '}'
    );
  }

  return lines.join('\n') + '\n';
}

// ---------------------------------------------------------------------------
// Native Screenshot Comparator (--compare-native)
// ---------------------------------------------------------------------------

function regionalLuminance(img, crop) {
  const sample = resizeRgba(img, 48, 96, crop);
  const bands = [
    { name: 'top', y0: 0, y1: 32 },
    { name: 'middle', y0: 32, y1: 64 },
    { name: 'bottom', y0: 64, y1: 96 },
  ];
  return bands.map((b) => {
    let sum = 0;
    let count = 0;
    for (let y = b.y0; y < b.y1; y++) {
      for (let x = 0; x < sample.width; x++) {
        const off = (y * sample.width + x) * 4;
        sum += relativeLuminance(sample.data[off], sample.data[off + 1], sample.data[off + 2]);
        count++;
      }
    }
    return { name: b.name, luminance: Number((sum / count).toFixed(4)) };
  });
}

/**
 * Compare an approved HTML prototype render PNG against a real iOS Simulator/device PNG.
 */
export function compareNativeCapture(prototypePath, nativePath, opts = {}) {
  const absProto = path.resolve(prototypePath);
  const absNative = path.resolve(nativePath);
  if (!fs.existsSync(absProto)) throw new Error(`Prototype PNG not found: ${absProto}`);
  if (!fs.existsSync(absNative)) throw new Error(`Native PNG not found: ${absNative}`);

  const protoImg = decodePng(absProto);
  const nativeImg = decodePng(absNative);

  const ignoreSafeAreas = opts.ignoreSafeAreas !== false;
  const protoAspect = protoImg.height / Math.max(1, protoImg.width);
  const nativeAspect = nativeImg.height / Math.max(1, nativeImg.width);
  // Apply safe-area trim only on tall mobile portraits when enabled
  const nativeCrop = (ignoreSafeAreas && nativeAspect >= 1.55)
    ? { top: 0.065, bottom: 0.045, left: 0, right: 0 }
    : null;
  const protoCrop = (ignoreSafeAreas && protoAspect >= 1.55)
    ? { top: 0.03, bottom: 0.02, left: 0, right: 0 }
    : null;

  const protoPal = computePaletteSignature(protoImg, protoCrop, 7);
  const nativePal = computePaletteSignature(nativeImg, nativeCrop, 7);
  const palDist = paletteSignatureDistance(protoPal, nativePal);

  const protoHash = computeDHash64(protoImg, protoCrop);
  const nativeHash = computeDHash64(nativeImg, nativeCrop);
  const dHashDist = hammingDistance64(protoHash, nativeHash);
  const dHashSim = 1 - dHashDist / 64;
  const dHashCloseness = clamp((28 - dHashDist) / 28, 0, 1);

  const protoEdge = computeEdgeGrid(protoImg, 8, 16, protoCrop);
  const nativeEdge = computeEdgeGrid(nativeImg, 8, 16, nativeCrop);
  const edgeCosine = cosineSimilarity(protoEdge.vector, nativeEdge.vector);
  const edgePearson = pearsonCorrelation(protoEdge.vector, nativeEdge.vector);
  const whitespaceDelta = Math.abs(protoEdge.whitespaceRatio - nativeEdge.whitespaceRatio);

  const polarityMatch = protoPal.isDark === nativePal.isDark;
  const blankScreen = nativePal.luminanceStd < 0.015 && nativeEdge.edgeEnergy < 0.015;
  const aspectDelta = Math.abs(protoAspect - nativeAspect);
  const aspectMismatch = aspectDelta > 0.6;

  // Scores (0..100) using baseline-centered perceptual structure correlation
  const paletteScore = clamp(Math.round(100 - palDist.distance), 0, 100);
  const structureScore = clamp(
    Math.round(
      (0.36 * dHashCloseness + 0.49 * edgePearson + 0.15 * clamp(1 - whitespaceDelta * 2.5, 0, 1)) * 100
    ),
    0,
    100
  );

  let rawFidelity = 0.52 * paletteScore + 0.48 * structureScore;
  if (!polarityMatch) rawFidelity -= 35;
  if (blankScreen) rawFidelity = Math.min(rawFidelity, 10);
  const fidelityScore = clamp(Math.round(rawFidelity), 0, 100);

  // Regional drift diagnostics
  const protoBands = regionalLuminance(protoImg, protoCrop);
  const nativeBands = regionalLuminance(nativeImg, nativeCrop);
  const regions = protoBands.map((pb, i) => {
    const nb = nativeBands[i];
    const delta = Number((nb.luminance - pb.luminance).toFixed(4));
    return {
      region: pb.name,
      prototypeLuminance: pb.luminance,
      nativeLuminance: nb.luminance,
      delta,
    };
  });

  const findings = [];
  if (blankScreen) {
    findings.push('CRITICAL: Native capture appears blank or nearly flat (check Simulator render timing or view lifecycle).');
  }
  if (!polarityMatch) {
    findings.push(
      `CRITICAL: Appearance polarity flipped (prototype is ${protoPal.isDark ? 'dark' : 'light'} bg ${protoPal.bgColor.hex}, native is ${nativePal.isDark ? 'dark' : 'light'} bg ${nativePal.bgColor.hex}).`
    );
  }
  if (palDist.bgLabDistance > 0.10) {
    findings.push(
      `Background color drifted (${protoPal.bgColor.hex} -> ${nativePal.bgColor.hex}, OKLab delta ${palDist.bgLabDistance}).`
    );
  }
  if (palDist.accentHueDelta !== null && palDist.accentHueDelta > 32) {
    findings.push(
      `Accent hue shifted ${palDist.accentHueDelta} deg (${protoPal.accentColor?.hex} -> ${nativePal.accentColor?.hex}).`
    );
  }
  if (edgePearson < 0.35) {
    findings.push(
      `Spatial layout density diverged (edge-grid correlation ${edgePearson.toFixed(2)}); check card hierarchy, section rhythm, or hero sizing.`
    );
  }
  for (const r of regions) {
    if (Math.abs(r.delta) >= 0.22) {
      findings.push(
        `${r.region} third luminance drifted ${r.delta > 0 ? '+' : ''}${Math.round(r.delta * 100)}% (${r.delta > 0 ? 'lighter' : 'darker'}) than prototype.`
      );
    }
  }
  if (aspectMismatch) {
    findings.push(
      `Viewport aspect ratio differs sharply (prototype ${protoImg.width}x${protoImg.height} vs native ${nativeImg.width}x${nativeImg.height}).`
    );
  }

  const minScore = Number.isFinite(opts.minScore) ? opts.minScore : 65;
  const maxPaletteDelta = Number.isFinite(opts.maxPaletteDelta) ? opts.maxPaletteDelta : 45;
  const pass = fidelityScore >= minScore && polarityMatch && !blankScreen && palDist.distance <= maxPaletteDelta;

  let diffPngPath = null;
  if (opts.diffOut) {
    const absDiff = path.resolve(opts.diffOut);
    fs.mkdirSync(path.dirname(absDiff), { recursive: true });
    const diffBuf = renderSideBySideDiffPng(protoImg, nativeImg, { protoCrop, nativeCrop });
    fs.writeFileSync(absDiff, diffBuf);
    diffPngPath = absDiff;
  }

  return {
    schemaVersion: 'gestalt-native-compare-v1',
    prototype: {
      path: absProto,
      size: `${protoImg.width}x${protoImg.height}`,
      isDark: protoPal.isDark,
      backgroundHex: protoPal.bgColor.hex,
      accentHex: protoPal.accentColor?.hex || null,
      dHash: protoHash.hex,
      whitespaceRatio: protoEdge.whitespaceRatio,
    },
    native: {
      path: absNative,
      size: `${nativeImg.width}x${nativeImg.height}`,
      isDark: nativePal.isDark,
      backgroundHex: nativePal.bgColor.hex,
      accentHex: nativePal.accentColor?.hex || null,
      dHash: nativeHash.hex,
      whitespaceRatio: nativeEdge.whitespaceRatio,
    },
    ignoreSafeAreas,
    metrics: {
      fidelityScore,
      paletteScore,
      structureScore,
      paletteDistance: palDist.distance,
      bgLabDistance: palDist.bgLabDistance,
      accentHueDelta: palDist.accentHueDelta,
      dHashDistance: dHashDist,
      dHashSimilarity: Number(dHashSim.toFixed(3)),
      edgeGridCosine: Number(edgeCosine.toFixed(3)),
      edgeGridCorrelation: Number(edgePearson.toFixed(3)),
      whitespaceDelta: Number(whitespaceDelta.toFixed(3)),
    },
    sanityChecks: {
      polarityMatch,
      blankScreen,
      aspectMismatch,
    },
    regions,
    findings,
    thresholds: { minScore, maxPaletteDelta },
    pass,
    ...(diffPngPath ? { diffPngPath } : {}),
  };
}
