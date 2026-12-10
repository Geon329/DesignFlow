/**
 * Zero-dependency PNG decoder/encoder, perceptual color math (sRGB/OKLab/HSL/WCAG),
 * and image similarity primitives (64-bit dHash, OKLab palette k-means, Sobel edge grids)
 * for OpenGestalt (--export-swiftui, --compare-native, --portfolio-guard).
 */

import fs from 'node:fs';
import zlib from 'node:zlib';

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Precompute IEEE 802.3 CRC32 table for PNG encoding.
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function unfilterScanlines(raw, width, height, bpp, stride) {
  const out = new Uint8Array(height * stride);
  let srcOff = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[srcOff++];
    const rowStart = y * stride;
    const prevStart = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const byte = raw[srcOff++];
      const a = x >= bpp ? out[rowStart + x - bpp] : 0;
      const b = y > 0 ? out[prevStart + x] : 0;
      const c = (x >= bpp && y > 0) ? out[prevStart + x - bpp] : 0;
      let val;
      if (filter === 0) val = byte;
      else if (filter === 1) val = (byte + a) & 0xff;
      else if (filter === 2) val = (byte + b) & 0xff;
      else if (filter === 3) val = (byte + ((a + b) >>> 1)) & 0xff;
      else if (filter === 4) val = (byte + paethPredictor(a, b, c)) & 0xff;
      else throw new Error(`Unsupported PNG filter type ${filter}`);
      out[rowStart + x] = val;
    }
  }
  return out;
}

function sampleBits(row, bitOffset, bitDepth) {
  const byteIdx = bitOffset >>> 3;
  const bitInByte = bitOffset & 7;
  const shift = 8 - bitDepth - bitInByte;
  const mask = (1 << bitDepth) - 1;
  return (row[byteIdx] >>> shift) & mask;
}

function expandToRgba(unfiltered, width, height, colorType, bitDepth, palette, trns) {
  const rgba = new Uint8Array(width * height * 4);
  const channels = colorType === 0 ? 1 : colorType === 2 ? 3 : colorType === 3 ? 1 : colorType === 4 ? 2 : 4;
  const stride = Math.ceil((width * channels * bitDepth) / 8);
  const maxVal = (1 << bitDepth) - 1;

  for (let y = 0; y < height; y++) {
    const rowOff = y * stride;
    const row = unfiltered.subarray(rowOff, rowOff + stride);
    for (let x = 0; x < width; x++) {
      const dst = (y * width + x) * 4;
      if (colorType === 6) {
        if (bitDepth === 8) {
          const s = x * 4;
          rgba[dst] = row[s];
          rgba[dst + 1] = row[s + 1];
          rgba[dst + 2] = row[s + 2];
          rgba[dst + 3] = row[s + 3];
        } else {
          const s = x * 8;
          rgba[dst] = row[s];
          rgba[dst + 1] = row[s + 2];
          rgba[dst + 2] = row[s + 4];
          rgba[dst + 3] = row[s + 6];
        }
      } else if (colorType === 2) {
        let r, g, b;
        if (bitDepth === 8) {
          const s = x * 3;
          r = row[s]; g = row[s + 1]; b = row[s + 2];
        } else {
          const s = x * 6;
          r = row[s]; g = row[s + 2]; b = row[s + 4];
        }
        let a = 255;
        if (trns && trns.length >= 6) {
          const tr = (trns[0] << 8) | trns[1];
          const tg = (trns[2] << 8) | trns[3];
          const tb = (trns[4] << 8) | trns[5];
          const sr = bitDepth === 16 ? ((row[x * 6] << 8) | row[x * 6 + 1]) : r;
          const sg = bitDepth === 16 ? ((row[x * 6 + 2] << 8) | row[x * 6 + 3]) : g;
          const sb = bitDepth === 16 ? ((row[x * 6 + 4] << 8) | row[x * 6 + 5]) : b;
          if (sr === tr && sg === tg && sb === tb) a = 0;
        }
        rgba[dst] = r; rgba[dst + 1] = g; rgba[dst + 2] = b; rgba[dst + 3] = a;
      } else if (colorType === 3) {
        const idx = bitDepth === 8 ? row[x] : sampleBits(row, x * bitDepth, bitDepth);
        const pOff = idx * 3;
        rgba[dst] = palette ? (palette[pOff] ?? 0) : 0;
        rgba[dst + 1] = palette ? (palette[pOff + 1] ?? 0) : 0;
        rgba[dst + 2] = palette ? (palette[pOff + 2] ?? 0) : 0;
        rgba[dst + 3] = (trns && idx < trns.length) ? trns[idx] : 255;
      } else if (colorType === 0) {
        let rawVal;
        if (bitDepth === 8) rawVal = row[x];
        else if (bitDepth === 16) rawVal = (row[x * 2] << 8) | row[x * 2 + 1];
        else rawVal = sampleBits(row, x * bitDepth, bitDepth);
        const g8 = bitDepth === 16 ? (rawVal >>> 8) : Math.round((rawVal / maxVal) * 255);
        let a = 255;
        if (trns && trns.length >= 2) {
          const tg = (trns[0] << 8) | trns[1];
          if (rawVal === tg) a = 0;
        }
        rgba[dst] = g8; rgba[dst + 1] = g8; rgba[dst + 2] = g8; rgba[dst + 3] = a;
      } else if (colorType === 4) {
        if (bitDepth === 8) {
          const s = x * 2;
          rgba[dst] = row[s]; rgba[dst + 1] = row[s]; rgba[dst + 2] = row[s]; rgba[dst + 3] = row[s + 1];
        } else {
          const s = x * 4;
          rgba[dst] = row[s]; rgba[dst + 1] = row[s]; rgba[dst + 2] = row[s]; rgba[dst + 3] = row[s + 2];
        }
      } else {
        throw new Error(`Unsupported PNG color type ${colorType}`);
      }
    }
  }
  return rgba;
}

const ADAM7_PASSES = [
  { x0: 0, y0: 0, dx: 8, dy: 8 },
  { x0: 4, y0: 0, dx: 8, dy: 8 },
  { x0: 0, y0: 4, dx: 4, dy: 8 },
  { x0: 2, y0: 0, dx: 4, dy: 4 },
  { x0: 0, y0: 2, dx: 2, dy: 4 },
  { x0: 1, y0: 0, dx: 2, dy: 2 },
  { x0: 0, y0: 1, dx: 1, dy: 2 },
];

/**
 * Decode a PNG buffer or file path into RGBA pixels `{ width, height, data }`.
 */
export function decodePng(input) {
  const buf = Buffer.isBuffer(input) ? input : fs.readFileSync(input);
  if (buf.length < 24 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    const hint = typeof input === 'string' ? ` (${input})` : '';
    throw new Error(`Not a valid PNG image${hint}`);
  }

  let width = 0;
  let height = 0;
  let bitDepth = 8;
  let colorType = 6;
  let interlace = 0;
  let palette = null;
  let trns = null;
  const idats = [];

  let off = 8;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.subarray(off + 4, off + 8).toString('ascii');
    const dataStart = off + 8;
    const dataEnd = dataStart + len;
    if (dataEnd > buf.length) break;

    if (type === 'IHDR') {
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colorType = buf[dataStart + 9];
      interlace = buf[dataStart + 12];
    } else if (type === 'PLTE') {
      palette = buf.subarray(dataStart, dataEnd);
    } else if (type === 'tRNS') {
      trns = buf.subarray(dataStart, dataEnd);
    } else if (type === 'IDAT') {
      idats.push(buf.subarray(dataStart, dataEnd));
    } else if (type === 'IEND') {
      break;
    }
    off = dataEnd + 4; // skip CRC
  }

  if (!width || !height || !idats.length) {
    throw new Error('Malformed PNG: missing IHDR or IDAT chunks');
  }

  const raw = zlib.inflateSync(Buffer.concat(idats));
  const channels = colorType === 0 ? 1 : colorType === 2 ? 3 : colorType === 3 ? 1 : colorType === 4 ? 2 : 4;
  const bpp = Math.max(1, Math.ceil((channels * bitDepth) / 8));

  if (interlace === 0) {
    const stride = Math.ceil((width * channels * bitDepth) / 8);
    const unfiltered = unfilterScanlines(raw, width, height, bpp, stride);
    const data = expandToRgba(unfiltered, width, height, colorType, bitDepth, palette, trns);
    return { width, height, data };
  }

  if (interlace === 1) {
    const out = new Uint8Array(width * height * 4);
    let rawOff = 0;
    for (const pass of ADAM7_PASSES) {
      const pw = Math.ceil((width - pass.x0) / pass.dx);
      const ph = Math.ceil((height - pass.y0) / pass.dy);
      if (pw <= 0 || ph <= 0) continue;
      const stride = Math.ceil((pw * channels * bitDepth) / 8);
      const passBytes = ph * (stride + 1);
      const slice = raw.subarray(rawOff, rawOff + passBytes);
      rawOff += passBytes;
      const unfiltered = unfilterScanlines(slice, pw, ph, bpp, stride);
      const passRgba = expandToRgba(unfiltered, pw, ph, colorType, bitDepth, palette, trns);
      for (let py = 0; py < ph; py++) {
        const dy = pass.y0 + py * pass.dy;
        for (let px = 0; px < pw; px++) {
          const dx = pass.x0 + px * pass.dx;
          const srcIdx = (py * pw + px) * 4;
          const dstIdx = (dy * width + dx) * 4;
          out[dstIdx] = passRgba[srcIdx];
          out[dstIdx + 1] = passRgba[srcIdx + 1];
          out[dstIdx + 2] = passRgba[srcIdx + 2];
          out[dstIdx + 3] = passRgba[srcIdx + 3];
        }
      }
    }
    return { width, height, data: out };
  }

  throw new Error(`Unsupported PNG interlace method ${interlace}`);
}

function makeChunk(type, payload) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(payload.length, 0);
  const crcInput = Buffer.concat([typeBuf, payload]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, payload, crcBuf]);
}

/**
 * Encode an RGBA Uint8Array `{ width, height, data }` into a standard 8-bit RGBA PNG Buffer.
 */
export function encodePng(width, height, data) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const scanlines = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    const dst = y * (stride + 1);
    scanlines[dst] = 0; // filter: None
    const src = y * stride;
    scanlines.set(data.subarray(src, src + stride), dst + 1);
  }
  const compressed = zlib.deflateSync(scanlines, { level: 6 });
  return Buffer.concat([
    PNG_SIG,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Area-averaged / bilinear resize with optional normalized crop `{ top, bottom, left, right }`.
 */
export function resizeRgba(img, dstW, dstH, crop = null) {
  const left = crop ? Math.max(0, Math.min(0.45, crop.left || 0)) : 0;
  const right = crop ? Math.max(0, Math.min(0.45, crop.right || 0)) : 0;
  const top = crop ? Math.max(0, Math.min(0.45, crop.top || 0)) : 0;
  const bottom = crop ? Math.max(0, Math.min(0.45, crop.bottom || 0)) : 0;

  const sx0 = Math.floor(img.width * left);
  const sx1 = Math.max(sx0 + 1, Math.floor(img.width * (1 - right)));
  const sy0 = Math.floor(img.height * top);
  const sy1 = Math.max(sy0 + 1, Math.floor(img.height * (1 - bottom)));
  const cw = sx1 - sx0;
  const ch = sy1 - sy0;

  const out = new Uint8Array(dstW * dstH * 4);
  const scaleX = cw / dstW;
  const scaleY = ch / dstH;

  if (scaleX >= 1.5 || scaleY >= 1.5) {
    // Box area-averaging for crisp alias-free downscaling
    for (let y = 0; y < dstH; y++) {
      const yStart = sy0 + Math.floor(y * scaleY);
      const yEnd = Math.min(sy1, Math.max(yStart + 1, sy0 + Math.ceil((y + 1) * scaleY)));
      for (let x = 0; x < dstW; x++) {
        const xStart = sx0 + Math.floor(x * scaleX);
        const xEnd = Math.min(sx1, Math.max(xStart + 1, sx0 + Math.ceil((x + 1) * scaleX)));
        let r = 0, g = 0, b = 0, a = 0, count = 0;
        for (let py = yStart; py < yEnd; py++) {
          let idx = (py * img.width + xStart) * 4;
          for (let px = xStart; px < xEnd; px++) {
            r += img.data[idx];
            g += img.data[idx + 1];
            b += img.data[idx + 2];
            a += img.data[idx + 3];
            count++;
            idx += 4;
          }
        }
        const dst = (y * dstW + x) * 4;
        out[dst] = Math.round(r / count);
        out[dst + 1] = Math.round(g / count);
        out[dst + 2] = Math.round(b / count);
        out[dst + 3] = Math.round(a / count);
      }
    }
  } else {
    // Bilinear sampling for upscaling or near-1:1
    for (let y = 0; y < dstH; y++) {
      const fy = sy0 + (y + 0.5) * scaleY - 0.5;
      const y0 = Math.max(sy0, Math.min(sy1 - 1, Math.floor(fy)));
      const y1 = Math.min(sy1 - 1, y0 + 1);
      const wy = Math.max(0, Math.min(1, fy - y0));
      for (let x = 0; x < dstW; x++) {
        const fx = sx0 + (x + 0.5) * scaleX - 0.5;
        const x0 = Math.max(sx0, Math.min(sx1 - 1, Math.floor(fx)));
        const x1 = Math.min(sx1 - 1, x0 + 1);
        const wx = Math.max(0, Math.min(1, fx - x0));
        const i00 = (y0 * img.width + x0) * 4;
        const i10 = (y0 * img.width + x1) * 4;
        const i01 = (y1 * img.width + x0) * 4;
        const i11 = (y1 * img.width + x1) * 4;
        const dst = (y * dstW + x) * 4;
        for (let c = 0; c < 4; c++) {
          const topV = img.data[i00 + c] * (1 - wx) + img.data[i10 + c] * wx;
          const botV = img.data[i01 + c] * (1 - wx) + img.data[i11 + c] * wx;
          out[dst + c] = Math.round(topV * (1 - wy) + botV * wy);
        }
      }
    }
  }
  return { width: dstW, height: dstH, data: out };
}

// ---------------------------------------------------------------------------
// Perceptual color math: sRGB, HSL, OKLab, WCAG 2.1 contrast, CSS parsing
// ---------------------------------------------------------------------------

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function srgbToLinear(u8) {
  const v = clamp(u8 / 255, 0, 1);
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

export function relativeLuminance(r, g, b) {
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function contrastRatio(c1, c2) {
  const l1 = relativeLuminance(c1.r, c1.g, c1.b);
  const l2 = relativeLuminance(c2.r, c2.g, c2.b);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

export function rgbToOklab(r, g, b) {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);

  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

  return {
    L: 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  };
}

export function oklabDistance(c1, c2) {
  const dL = c1.L - c2.L;
  const da = c1.a - c2.a;
  const db = c1.b - c2.b;
  return Math.sqrt(dL * dL + da * da + db * db);
}

/**
 * Chroma-weighted OKLab distance: balances OKLab a/b gamut width (~0.25) against L (0..1)
 * so dark chromatic hues (e.g. deep emerald vs neutral charcoal) separate reliably.
 */
export function oklabPerceptualDistance(c1, c2) {
  const dL = c1.L - c2.L;
  const da = (c1.a - c2.a) * 2.0;
  const db = (c1.b - c2.b) * 2.0;
  return Math.sqrt(dL * dL + da * da + db * db);
}

export function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
  }
  return { h, s, l };
}

export function hslToRgb(h, s, l) {
  const hn = (((h % 360) + 360) % 360) / 360;
  if (s === 0) {
    const v = Math.round(clamp(l, 0, 1) * 255);
    return { r: v, g: v, b: v };
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t) => {
    let tn = t;
    if (tn < 0) tn += 1;
    if (tn > 1) tn -= 1;
    if (tn < 1 / 6) return p + (q - p) * 6 * tn;
    if (tn < 1 / 2) return q;
    if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
    return p;
  };
  return {
    r: Math.round(clamp(hue2rgb(hn + 1 / 3), 0, 1) * 255),
    g: Math.round(clamp(hue2rgb(hn), 0, 1) * 255),
    b: Math.round(clamp(hue2rgb(hn - 1 / 3), 0, 1) * 255),
  };
}

export function hueDistance(h1, h2) {
  const d = Math.abs(h1 - h2) % 360;
  return d > 180 ? 360 - d : d;
}

export function rgbToHex(r, g, b) {
  const to2 = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0').toUpperCase();
  return `#${to2(r)}${to2(g)}${to2(b)}`;
}

export function rgbToSwiftHexLiteral(r, g, b) {
  return `0x${rgbToHex(r, g, b).slice(1)}`;
}

const NAMED_COLORS = {
  white: { r: 255, g: 255, b: 255, a: 1 },
  black: { r: 0, g: 0, b: 0, a: 1 },
  transparent: { r: 0, g: 0, b: 0, a: 0 },
  red: { r: 255, g: 0, b: 0, a: 1 },
  green: { r: 0, g: 128, b: 0, a: 1 },
  blue: { r: 0, g: 0, b: 255, a: 1 },
  ivory: { r: 255, g: 255, b: 240, a: 1 },
  cream: { r: 255, g: 253, b: 208, a: 1 },
};

export function parseCssColor(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (NAMED_COLORS[s]) return { ...NAMED_COLORS[s] };

  // #RGB, #RGBA, #RRGGBB, #RRGGBBAA
  const hexMatch = s.match(/^#([0-9a-f]{3,8})$/i);
  if (hexMatch) {
    const h = hexMatch[1];
    if (h.length === 3 || h.length === 4) {
      const r = parseInt(h[0] + h[0], 16);
      const g = parseInt(h[1] + h[1], 16);
      const b = parseInt(h[2] + h[2], 16);
      const a = h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1;
      return { r, g, b, a };
    }
    if (h.length === 6 || h.length === 8) {
      const r = parseInt(h.slice(0, 2), 16);
      const g = parseInt(h.slice(2, 4), 16);
      const b = parseInt(h.slice(4, 6), 16);
      const a = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
      return { r, g, b, a };
    }
  }

  // rgb(...) / rgba(...)
  const rgbMatch = s.match(/^rgba?\(\s*([\d.]+%?)\s*[,\s]\s*([\d.]+%?)\s*[,\s]\s*([\d.]+%?)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
  if (rgbMatch) {
    const parseCh = (v) => v.endsWith('%') ? Math.round((parseFloat(v) / 100) * 255) : Math.round(parseFloat(v));
    const aRaw = rgbMatch[4];
    const a = aRaw === undefined ? 1 : (aRaw.endsWith('%') ? parseFloat(aRaw) / 100 : parseFloat(aRaw));
    return {
      r: clamp(parseCh(rgbMatch[1]), 0, 255),
      g: clamp(parseCh(rgbMatch[2]), 0, 255),
      b: clamp(parseCh(rgbMatch[3]), 0, 255),
      a: clamp(Number.isFinite(a) ? a : 1, 0, 1),
    };
  }

  // hsl(...) / hsla(...)
  const hslMatch = s.match(/^hsla?\(\s*([\d.-]+)(?:deg)?\s*[,\s]\s*([\d.]+)%\s*[,\s]\s*([\d.]+)%(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/);
  if (hslMatch) {
    const { r, g, b } = hslToRgb(parseFloat(hslMatch[1]), parseFloat(hslMatch[2]) / 100, parseFloat(hslMatch[3]) / 100);
    const aRaw = hslMatch[4];
    const a = aRaw === undefined ? 1 : (aRaw.endsWith('%') ? parseFloat(aRaw) / 100 : parseFloat(aRaw));
    return { r, g, b, a: clamp(Number.isFinite(a) ? a : 1, 0, 1) };
  }

  return null;
}

// ---------------------------------------------------------------------------
// Perceptual signatures: 64-bit dHash, OKLab palette clustering, Sobel grids
// ---------------------------------------------------------------------------

/**
 * 64-bit horizontal difference hash (9x8 grayscale comparison).
 */
export function computeDHash64(img, crop = null) {
  const small = resizeRgba(img, 9, 8, crop);
  let bits = 0n;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const i0 = (y * 9 + x) * 4;
      const i1 = (y * 9 + x + 1) * 4;
      const g0 = 0.299 * small.data[i0] + 0.587 * small.data[i0 + 1] + 0.114 * small.data[i0 + 2];
      const g1 = 0.299 * small.data[i1] + 0.587 * small.data[i1 + 1] + 0.114 * small.data[i1 + 2];
      bits = (bits << 1n) | (g0 > g1 ? 1n : 0n);
    }
  }
  return {
    bits,
    hex: bits.toString(16).padStart(16, '0'),
  };
}

export function hammingDistance64(a, b) {
  let x = (typeof a === 'bigint' ? a : a.bits) ^ (typeof b === 'bigint' ? b : b.bits);
  let dist = 0;
  while (x > 0n) {
    dist += Number(x & 1n);
    x >>= 1n;
  }
  return dist;
}

/**
 * Deterministic OKLab k-means palette extraction + border background + chromatic accent.
 */
export function computePaletteSignature(img, crop = null, k = 7) {
  const sample = resizeRgba(img, 64, 64, crop);
  const n = sample.width * sample.height;
  const pixels = new Array(n);
  let lumSum = 0;
  let lumSqSum = 0;
  let chromaCount = 0;

  for (let i = 0; i < n; i++) {
    const off = i * 4;
    const r = sample.data[off];
    const g = sample.data[off + 1];
    const b = sample.data[off + 2];
    const lab = rgbToOklab(r, g, b);
    const hsl = rgbToHsl(r, g, b);
    const lum = relativeLuminance(r, g, b);
    lumSum += lum;
    lumSqSum += lum * lum;
    if (hsl.s >= 0.22 && hsl.l >= 0.12 && hsl.l <= 0.88) chromaCount++;
    pixels[i] = { r, g, b, lab, hsl, lum };
  }

  const meanLuminance = lumSum / n;
  const luminanceStd = Math.sqrt(Math.max(0, lumSqSum / n - meanLuminance * meanLuminance));

  // Sample border ring (2px margin) to estimate canvas background reliably
  const borderPixels = [];
  for (let y = 0; y < sample.height; y++) {
    for (let x = 0; x < sample.width; x++) {
      if (x < 3 || x >= sample.width - 3 || y < 3 || y >= sample.height - 3) {
        borderPixels.push(pixels[y * sample.width + x]);
      }
    }
  }
  // Pick median-like border color via coarse 16-level RGB bucket mode
  const bgBuckets = new Map();
  for (const p of borderPixels) {
    const key = `${p.r >> 4},${p.g >> 4},${p.b >> 4}`;
    const entry = bgBuckets.get(key) || { r: 0, g: 0, b: 0, count: 0 };
    entry.r += p.r; entry.g += p.g; entry.b += p.b; entry.count++;
    bgBuckets.set(key, entry);
  }
  const topBg = [...bgBuckets.values()].sort((a, b) => b.count - a.count)[0];
  const bgRgb = {
    r: Math.round(topBg.r / topBg.count),
    g: Math.round(topBg.g / topBg.count),
    b: Math.round(topBg.b / topBg.count),
  };
  const bgColor = {
    hex: rgbToHex(bgRgb.r, bgRgb.g, bgRgb.b),
    rgb: bgRgb,
    oklab: rgbToOklab(bgRgb.r, bgRgb.g, bgRgb.b),
    hsl: rgbToHsl(bgRgb.r, bgRgb.g, bgRgb.b),
    luminance: relativeLuminance(bgRgb.r, bgRgb.g, bgRgb.b),
  };

  // Deterministic farthest-point initialization in OKLab
  const centroids = [bgColor.oklab];
  for (let ci = 1; ci < k; ci++) {
    let bestIdx = 0;
    let bestDist = -1;
    for (let i = 0; i < n; i += 3) {
      let minD = Infinity;
      for (const c of centroids) {
        const d = oklabDistance(pixels[i].lab, c);
        if (d < minD) minD = d;
      }
      if (minD > bestDist) {
        bestDist = minD;
        bestIdx = i;
      }
    }
    centroids.push({ ...pixels[bestIdx].lab });
  }

  const assign = new Uint8Array(n);
  for (let iter = 0; iter < 8; iter++) {
    const acc = centroids.map(() => ({ L: 0, a: 0, b: 0, r: 0, g: 0, bb: 0, count: 0 }));
    for (let i = 0; i < n; i++) {
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < centroids.length; c++) {
        const d = oklabDistance(pixels[i].lab, centroids[c]);
        if (d < bestD) { bestD = d; best = c; }
      }
      assign[i] = best;
      const a = acc[best];
      a.L += pixels[i].lab.L;
      a.a += pixels[i].lab.a;
      a.b += pixels[i].lab.b;
      a.r += pixels[i].r;
      a.g += pixels[i].g;
      a.bb += pixels[i].b;
      a.count++;
    }
    for (let c = 0; c < centroids.length; c++) {
      if (acc[c].count > 0) {
        centroids[c] = {
          L: acc[c].L / acc[c].count,
          a: acc[c].a / acc[c].count,
          b: acc[c].b / acc[c].count,
        };
      }
    }
  }

  const finalAcc = centroids.map(() => ({ r: 0, g: 0, b: 0, count: 0 }));
  for (let i = 0; i < n; i++) {
    const a = finalAcc[assign[i]];
    a.r += pixels[i].r;
    a.g += pixels[i].g;
    a.b += pixels[i].b;
    a.count++;
  }

  const clusters = finalAcc
    .filter((a) => a.count > 0)
    .map((a) => {
      const rgb = {
        r: Math.round(a.r / a.count),
        g: Math.round(a.g / a.count),
        b: Math.round(a.b / a.count),
      };
      const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
      const oklab = rgbToOklab(rgb.r, rgb.g, rgb.b);
      const chroma = Math.sqrt(oklab.a * oklab.a + oklab.b * oklab.b);
      return {
        hex: rgbToHex(rgb.r, rgb.g, rgb.b),
        rgb,
        oklab,
        hsl,
        chroma: Number(chroma.toFixed(4)),
        share: Number((a.count / n).toFixed(4)),
        isChromatic: hsl.s >= 0.22 && chroma >= 0.032 && hsl.l >= 0.06 && hsl.l <= 0.92,
      };
    })
    .sort((a, b) => b.share - a.share);

  // Choose primary chromatic accent distinct from background
  const accentCandidates = clusters
    .filter((c) => c.isChromatic && c.share >= 0.004 && oklabPerceptualDistance(c.oklab, bgColor.oklab) >= 0.05)
    .map((c) => ({
      ...c,
      bgDelta: oklabPerceptualDistance(c.oklab, bgColor.oklab),
      score: c.chroma * (0.35 + Math.min(0.65, c.share * 4)) * (0.4 + oklabPerceptualDistance(c.oklab, bgColor.oklab)),
    }))
    .sort((a, b) => b.score - a.score);

  const accentColor = accentCandidates[0] || null;
  const isDark = bgColor.luminance < 0.22 || (bgColor.luminance < 0.30 && meanLuminance < 0.22);

  return {
    bgColor,
    accentColor,
    clusters,
    meanLuminance: Number(meanLuminance.toFixed(4)),
    luminanceStd: Number(luminanceStd.toFixed(4)),
    chromaticRatio: Number((chromaCount / n).toFixed(4)),
    isDark,
  };
}

/**
 * Perceptual palette distance between two signatures (0 = identical, ~100 = maximally distinct).
 */
export function paletteSignatureDistance(sigA, sigB) {
  const bgDist = oklabPerceptualDistance(sigA.bgColor.oklab, sigB.bgColor.oklab);

  const weightedMinDist = (from, to) => {
    let total = 0;
    let wSum = 0;
    for (const c of from) {
      let minD = Infinity;
      for (const t of to) {
        const d = oklabPerceptualDistance(c.oklab, t.oklab);
        if (d < minD) minD = d;
      }
      total += minD * c.share;
      wSum += c.share;
    }
    return wSum > 0 ? total / wSum : 0;
  };
  const clusterDist = 0.5 * (
    weightedMinDist(sigA.clusters, sigB.clusters) +
    weightedMinDist(sigB.clusters, sigA.clusters)
  );

  let accentDist = 0;
  let accentHueDelta = null;
  if (sigA.accentColor && sigB.accentColor) {
    accentDist = oklabPerceptualDistance(sigA.accentColor.oklab, sigB.accentColor.oklab);
    accentHueDelta = Math.round(hueDistance(sigA.accentColor.hsl.h, sigB.accentColor.hsl.h));
  } else if (sigA.accentColor || sigB.accentColor) {
    accentDist = 0.20;
  }

  // Scale chroma-weighted OKLab distance (~0..0.34 typical distinct range) into 0..100
  const combinedLab = 0.42 * bgDist + 0.38 * clusterDist + 0.20 * accentDist;
  const normalized = clamp((combinedLab / 0.34) * 100, 0, 100);
  return {
    distance: Number(normalized.toFixed(1)),
    bgLabDistance: Number(bgDist.toFixed(4)),
    clusterLabDistance: Number(clusterDist.toFixed(4)),
    accentLabDistance: Number(accentDist.toFixed(4)),
    accentHueDelta,
  };
}

/**
 * Compute an L2-normalized Sobel edge energy grid + whitespace ratio.
 */
export function computeEdgeGrid(img, cols = 8, rows = 16, crop = null) {
  const w = cols * 12;
  const h = rows * 12;
  const small = resizeRgba(img, w, h, crop);
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    gray[i] = (0.299 * small.data[o] + 0.587 * small.data[o + 1] + 0.114 * small.data[o + 2]) / 255;
  }

  const cells = new Float64Array(cols * rows);
  const cellW = w / cols;
  const cellH = h / rows;
  let quietPixels = 0;
  let totalInner = 0;

  for (let y = 1; y < h - 1; y++) {
    const gyIdx = Math.min(rows - 1, Math.floor(y / cellH));
    for (let x = 1; x < w - 1; x++) {
      const gx =
        -gray[(y - 1) * w + (x - 1)] + gray[(y - 1) * w + (x + 1)]
        - 2 * gray[y * w + (x - 1)] + 2 * gray[y * w + (x + 1)]
        - gray[(y + 1) * w + (x - 1)] + gray[(y + 1) * w + (x + 1)];
      const gy =
        -gray[(y - 1) * w + (x - 1)] - 2 * gray[(y - 1) * w + x] - gray[(y - 1) * w + (x + 1)]
        + gray[(y + 1) * w + (x - 1)] + 2 * gray[(y + 1) * w + x] + gray[(y + 1) * w + (x + 1)];
      const mag = Math.sqrt(gx * gx + gy * gy);
      const gxIdx = Math.min(cols - 1, Math.floor(x / cellW));
      cells[gyIdx * cols + gxIdx] += mag;
      if (mag < 0.06) quietPixels++;
      totalInner++;
    }
  }

  let normSq = 0;
  for (let i = 0; i < cells.length; i++) normSq += cells[i] * cells[i];
  const norm = Math.sqrt(normSq) || 1;
  const vector = Array.from(cells, (v) => v / norm);

  return {
    cols,
    rows,
    vector,
    edgeEnergy: Number((norm / (cols * rows)).toFixed(4)),
    whitespaceRatio: Number((quietPixels / Math.max(1, totalInner)).toFixed(4)),
  };
}

export function cosineSimilarity(a, b) {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return clamp(dot / (Math.sqrt(na) * Math.sqrt(nb)), 0, 1);
}

/**
 * Mean-centered Pearson correlation clamped to [0, 1].
 * Eliminates the ~0.60 positive-vector baseline inflation of raw cosine on edge-energy grids.
 */
export function pearsonCorrelation(a, b) {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let meanA = 0;
  let meanB = 0;
  for (let i = 0; i < len; i++) {
    meanA += a[i];
    meanB += b[i];
  }
  meanA /= len;
  meanB /= len;
  let num = 0;
  let denA = 0;
  let denB = 0;
  for (let i = 0; i < len; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    num += da * db;
    denA += da * da;
    denB += db * db;
  }
  if (denA === 0 || denB === 0) return 0;
  return clamp(num / Math.sqrt(denA * denB), 0, 1);
}

/**
 * Render a 3-panel visual diff PNG: [Prototype | Native | Perceptual Delta Heatmap].
 */
export function renderSideBySideDiffPng(protoImg, nativeImg, opts = {}) {
  const panelW = opts.panelWidth || 260;
  const aspect = protoImg.height / Math.max(1, protoImg.width);
  const panelH = Math.round(clamp(panelW * aspect, 180, 620));
  const gap = 8;
  const totalW = panelW * 3 + gap * 2;
  const totalH = panelH;

  const p = resizeRgba(protoImg, panelW, panelH, opts.protoCrop || null);
  const n = resizeRgba(nativeImg, panelW, panelH, opts.nativeCrop || null);

  const out = new Uint8Array(totalW * totalH * 4);
  // Dark neutral separator fill
  for (let i = 0; i < out.length; i += 4) {
    out[i] = 24; out[i + 1] = 26; out[i + 2] = 30; out[i + 3] = 255;
  }

  for (let y = 0; y < panelH; y++) {
    for (let x = 0; x < panelW; x++) {
      const s = (y * panelW + x) * 4;
      // Left: prototype
      const d0 = (y * totalW + x) * 4;
      out[d0] = p.data[s]; out[d0 + 1] = p.data[s + 1]; out[d0 + 2] = p.data[s + 2]; out[d0 + 3] = 255;
      // Center: native
      const d1 = (y * totalW + panelW + gap + x) * 4;
      out[d1] = n.data[s]; out[d1 + 1] = n.data[s + 1]; out[d1 + 2] = n.data[s + 2]; out[d1 + 3] = 255;
      // Right: OKLab delta heatmap (dark slate -> amber -> crimson)
      const labP = rgbToOklab(p.data[s], p.data[s + 1], p.data[s + 2]);
      const labN = rgbToOklab(n.data[s], n.data[s + 1], n.data[s + 2]);
      const delta = clamp(oklabDistance(labP, labN) / 0.35, 0, 1);
      const d2 = (y * totalW + (panelW + gap) * 2 + x) * 4;
      if (delta < 0.5) {
        const t = delta * 2;
        out[d2] = Math.round(18 + t * (245 - 18));
        out[d2 + 1] = Math.round(24 + t * (158 - 24));
        out[d2 + 2] = Math.round(38 + t * (11 - 38));
      } else {
        const t = (delta - 0.5) * 2;
        out[d2] = Math.round(245 + t * (239 - 245));
        out[d2 + 1] = Math.round(158 + t * (45 - 158));
        out[d2 + 2] = Math.round(11 + t * (68 - 11));
      }
      out[d2 + 3] = 255;
    }
  }

  return encodePng(totalW, totalH, out);
}
