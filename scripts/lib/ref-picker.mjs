import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

/**
 * DesignFlow v0.10.1 — Genre-Diverse Gallery Parsers & Interactive Visual Reference Picker
 */

const TRACKING_QUERY_PARAMS = new Set([
  'ref',
  'via',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'source',
]);

const BLOCKED_LIVE_HOSTS = new Set([
  'minimal.gallery',
  'saaslandingpage.com',
  'saasinterface.com',
  'slpads.framer.website',
  'curated.design',
  'godly.website',
  'dark.design',
  'httpster.net',
  'deadsimplesites.com',
  'twitter.com',
  'x.com',
  'instagram.com',
  'linkedin.com',
  'facebook.com',
  'youtube.com',
  'gmpg.org',
  'w3.org',
  'gravatar.com',
  'wp.com',
  'wordpress.org',
]);

const DIRECTORY_SHOWCASE_HOSTS = new Set([
  'mobbin.com',
  'footer.design',
  'refero.design',
  'screenlane.com',
  'saasinterface.com',
  'awwwards.com',
  'siteinspire.com',
  'lapa.ninja',
  'land-book.com',
  'onepagelove.com',
  'dribbble.com',
  'behance.net',
  'pinterest.com',
  'layers.to',
  'cosmos.so',
  'godly.website',
  'curated.design',
  'minimal.gallery',
  'saaslandingpage.com',
  'dark.design',
  'httpster.net',
  'deadsimplesites.com',
  'x.com',
  'twitter.com',
]);

function normalizeHost(hostname = '') {
  return String(hostname).toLowerCase().replace(/^www\./, '');
}

function hostMatchesSet(host, set) {
  if (!host) return false;
  if (set.has(host)) return true;
  for (const entry of set) {
    if (host.endsWith(`.${entry}`)) return true;
  }
  return false;
}

export function cleanLiveUrl(rawUrl) {
  if (!rawUrl) return null;
  try {
    const u = new URL(String(rawUrl).trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const host = normalizeHost(u.hostname);
    if (!host || !host.includes('.') || hostMatchesSet(host, BLOCKED_LIVE_HOSTS)) return null;
    for (const key of [...u.searchParams.keys()]) {
      if (TRACKING_QUERY_PARAMS.has(key.toLowerCase())) {
        u.searchParams.delete(key);
      }
    }
    return u.toString();
  } catch {
    return null;
  }
}

export function inferLiveUrlFromFilename(imageUrl) {
  if (!imageUrl) return null;
  try {
    let base = '';
    try {
      base = path.basename(new URL(String(imageUrl)).pathname);
    } catch {
      base = path.basename(String(imageUrl));
    }
    const m = /^((?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+?)(?:_|-0\d-[a-z0-9]+)?\.(?:png|jpe?g|webp)$/i.exec(base);
    if (!m) return null;
    const domain = m[1];
    const parts = domain.split('.');
    const tld = parts[parts.length - 1] || '';
    const sld = parts[parts.length - 2] || '';
    if (!/^[a-z]{2,12}$/i.test(tld) || /^\d+$/.test(sld)) return null;
    return cleanLiveUrl(`https://${domain}/`);
  } catch {
    return null;
  }
}

export function isShowcaseOrDirectoryCandidate(item = {}) {
  const title = String(item?.title || '');
  if (/sponsor\b|billow sponsor|\bmobbin\b|footer\.design|design inspiration|showcase directory|landing page gallery/i.test(title)) {
    return true;
  }
  if (item?.liveUrl) {
    try {
      const host = normalizeHost(new URL(item.liveUrl).hostname);
      if (hostMatchesSet(host, DIRECTORY_SHOWCASE_HOSTS)) return true;
    } catch {}
  }
  return false;
}

export function extractLiveUrlFromMinimalDetailHtml(html) {
  const m = /href="(https?:\/\/[^"]+[?&]ref=minimal\.gallery[^"]*)"/i.exec(String(html || ''));
  return m ? cleanLiveUrl(decodeHtmlText(m[1])) : null;
}

export function extractLiveUrlFromSaasDetailHtml(html) {
  const re = /href="(https?:\/\/[^"]+)"/gi;
  let m;
  while ((m = re.exec(String(html || ''))) !== null) {
    const raw = decodeHtmlText(m[1]);
    if (/wp-content|wp-includes|fonts\.google|jsdelivr|cloudflare|stripe\.com/i.test(raw)) continue;
    const cleaned = cleanLiveUrl(raw);
    if (cleaned) return cleaned;
  }
  return null;
}

function sliceWithOffset(items, offset = 0, count = items.length) {
  if (!items.length || count <= 0) return [];
  const start = offset > 0 ? (offset >= items.length ? offset % items.length : offset) : 0;
  const take = Math.min(count, items.length);
  const out = [];
  for (let i = 0; i < take; i++) {
    out.push(items[(start + i) % items.length]);
  }
  return out;
}

function decodeHtmlText(str = '') {
  return String(str)
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—');
}

export function parseCuratedDesignHtml(html, count = 8, { offset = 0 } = {}) {
  const results = [];
  const seen = new Set();
  const re = /href="(\/sites\/s\/\d+\/)"[\s\S]{0,650}?<img[^>]+src="(https?:\/\/[^"]+)"[^>]*alt="([^"]*)"/gi;
  let m;
  while ((m = re.exec(String(html || ''))) !== null) {
    const [, relPath, rawImg, rawAlt] = m;
    if (seen.has(relPath)) continue;
    seen.add(relPath);
    const imageUrl = rawImg.replace(/([?&]width=)\d+/i, '$11200');
    const cleanAlt = decodeHtmlText(rawAlt)
      .replace(/^Screenshot of the\s+/i, '')
      .replace(/\s+website$/i, '')
      .trim();

    const liveUrl = inferLiveUrlFromFilename(imageUrl);

    results.push({
      title: cleanAlt || 'Curated Design',
      sourceUrl: `https://www.curated.design${relPath}`,
      ...(liveUrl ? { liveUrl } : {}),
      imageUrl,
      gallery: 'curated.design',
    });
  }
  return sliceWithOffset(results, offset, count);
}

export function parseSaasLandingPosts(posts, count = 8) {
  const results = [];
  const list = Array.isArray(posts) ? posts : [];
  for (const p of list) {
    const imageUrl = p?._embedded?.['wp:featuredmedia']?.[0]?.source_url;
    if (!imageUrl) continue;
    const rawTitle = String(p?.title?.rendered || '').replace(/<[^>]+>/g, '').trim();
    const title = decodeHtmlText(rawTitle) || 'SaaS Landing';
    const contentHtml = String(p?.content?.rendered || '');
    const outLinks = [...contentHtml.matchAll(/href="(https?:\/\/[^"]+)"/gi)]
      .map((x) => cleanLiveUrl(decodeHtmlText(x[1])))
      .filter(Boolean);
    const liveUrl = outLinks[0] || null;

    results.push({
      title,
      sourceUrl: p.link || 'https://saaslandingpage.com/',
      ...(liveUrl ? { liveUrl } : {}),
      imageUrl,
      gallery: 'saaslandingpage.com',
    });
    if (results.length >= count) break;
  }
  return results;
}

export function parseDarkDesignHtml(html, count = 12, { offset = 0 } = {}) {
  const unescaped = String(html || '').replace(/\\"/g, '"');
  const results = [];
  const seen = new Set();
  const re = /\{"id":"[^"]+","title":"([^"]+)","url":"(https?:\/\/[^"]+)","slug":"([^"]+)"[\s\S]{0,450}?"screenshot_url":"(https?:\/\/[^"]+)"/g;
  let m;
  while ((m = re.exec(unescaped)) !== null) {
    const [, rawTitle, rawUrl, , screenshotUrl] = m;
    const title = decodeHtmlText(rawTitle).trim();
    if (!screenshotUrl || seen.has(screenshotUrl)) continue;
    if (/sponsor-/i.test(screenshotUrl) || /\bsponsor\b/i.test(title)) continue;
    seen.add(screenshotUrl);
    const liveUrl = cleanLiveUrl(rawUrl);
    const item = {
      title: title || 'Dark Design',
      sourceUrl: 'https://www.dark.design/',
      ...(liveUrl ? { liveUrl } : {}),
      imageUrl: screenshotUrl,
      gallery: 'dark.design',
    };
    if (isShowcaseOrDirectoryCandidate(item)) continue;
    results.push(item);
  }
  return sliceWithOffset(results, offset, count);
}

export function parseHttpsterHtml(html, count = 12, { offset = 0 } = {}) {
  const results = [];
  const seen = new Set();
  const artRe = /<article class="Preview"[\s\S]{0,1200}?<\/article>/gi;
  let m;
  while ((m = artRe.exec(String(html || ''))) !== null) {
    const block = m[0];
    const imgMatch = /<img[^>]+src="(\/assets\/media\/[^"]+)"/i.exec(block);
    const titleMatch = /<a class="Preview__title" href="([^"]+)">([^<]+)<\/a>/i.exec(block);
    const extMatch = /<a class="Preview__ext"[^>]+href="(https?:\/\/[^"]+)"/i.exec(block);
    if (!imgMatch || !titleMatch) continue;
    const imageUrl = `https://httpster.net${imgMatch[1]}`;
    if (seen.has(imageUrl)) continue;
    seen.add(imageUrl);
    const sourceUrl = `https://httpster.net${titleMatch[1]}`;
    const title = decodeHtmlText(titleMatch[2]).trim() || 'Httpster Showcase';
    const liveUrl = extMatch ? cleanLiveUrl(decodeHtmlText(extMatch[1])) : null;
    const item = {
      title,
      sourceUrl,
      ...(liveUrl ? { liveUrl } : {}),
      imageUrl,
      gallery: 'httpster.net',
    };
    if (isShowcaseOrDirectoryCandidate(item)) continue;
    results.push(item);
  }
  return sliceWithOffset(results, offset, count);
}

export function parseDeadSimpleSitesHtml(html, count = 12, { offset = 0 } = {}) {
  const results = [];
  const seen = new Set();
  const cardRe = /<a href="(https?:\/\/[^"]+\?ref=deadsimplesites[^"]*)"[\s\S]{0,1800}?<\/a>/gi;
  let m;
  while ((m = cardRe.exec(String(html || ''))) !== null) {
    const block = m[0];
    const href = decodeHtmlText(m[1]);
    const imgMatch = /<img[^>]+src="(https?:\/\/[^"]+)"/i.exec(block);
    if (!imgMatch) continue;
    const imageUrl = imgMatch[1];
    if (seen.has(imageUrl)) continue;
    seen.add(imageUrl);
    const h3Match = /<h3[^>]*>([^<]+)<\/h3>/i.exec(block);
    const altMatch = /alt="Screenshot of ([^"]+)"/i.exec(block);
    const title = decodeHtmlText((h3Match?.[1] || altMatch?.[1] || 'Dead Simple Site')).trim();
    const liveUrl = cleanLiveUrl(href);
    const item = {
      title,
      sourceUrl: 'https://deadsimplesites.com/',
      ...(liveUrl ? { liveUrl } : {}),
      imageUrl,
      gallery: 'deadsimplesites.com',
    };
    if (isShowcaseOrDirectoryCandidate(item)) continue;
    results.push(item);
  }
  return sliceWithOffset(results, offset, count);
}

export function normalizeItemDedupeKeys(item = {}) {
  const keys = [];
  const imgKey = String(item?.imageUrl || '').trim();
  if (imgKey) keys.push(`img:${imgKey}`);
  const titleKey = String(item?.title || '').toLowerCase().replace(/[^a-z0-9가-힣]+/g, '');
  if (titleKey) keys.push(`title:${titleKey}`);
  if (item?.liveUrl) {
    try {
      const u = new URL(item.liveUrl);
      const pathNorm = u.pathname.replace(/\/+$/, '') || '/';
      keys.push(`live:${normalizeHost(u.hostname)}${pathNorm}`);
    } catch {}
  }
  return keys;
}

export function interleaveCandidates(buckets = [], count = 16, { excludeKeys = null } = {}) {
  const queues = buckets.map((b) => (Array.isArray(b) ? [...b] : []));
  const out = [];
  const seenKeys = new Set(excludeKeys || []);

  let progressed = true;
  while (out.length < count && progressed) {
    progressed = false;
    for (const q of queues) {
      while (q.length) {
        const item = q.shift();
        const keys = normalizeItemDedupeKeys(item);
        if (keys.some((k) => seenKeys.has(k))) {
          continue;
        }
        keys.forEach((k) => seenKeys.add(k));
        out.push(item);
        progressed = true;
        break;
      }
      if (out.length >= count) break;
    }
  }
  return out;
}

function escapeAttr(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderPickerHtml({ harvest, canLoadMore = false }) {
  const safeHarvest = {
    domain: harvest.domain || '',
    source: harvest.source || 'diverse',
    canLoadMore: Boolean(canLoadMore),
    items: (harvest.items || []).map((it) => ({
      index: it.index,
      id: it.id,
      title: it.title || it.id,
      gallery: it.gallery || 'local',
      sourceUrl: it.sourceUrl || '',
      liveUrl: it.liveUrl || '',
      relImg: `refs/${path.basename(it.localPath || `${it.id}.png`)}`,
      localPath: it.localPath || '',
    })),
  };
  const jsonPayload = JSON.stringify(safeHarvest).replace(/<\/script/gi, '<\\/script');

  return `<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>DesignFlow Stage 0 · 레퍼런스 피커</title>
  <style>
    :root {
      --bg: #0c0e13;
      --surface: #141821;
      --surface-elevated: #1b202c;
      --ink: #f3f4f6;
      --ink-muted: #9ca3af;
      --border: #272e3d;
      --space-blue: #2563eb;
      --space-soft: rgba(37, 99, 235, 0.18);
      --color-green: #10b981;
      --color-soft: rgba(16, 185, 129, 0.16);
      --avoid-rose: #f43f5e;
      --avoid-soft: rgba(244, 63, 94, 0.16);
      --cmp-amber: #f59e0b;
      --radius: 10px;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 20px 28px 104px;
      background: var(--bg);
      color: var(--ink);
      font-family: "Pretendard Variable", "Segoe UI", "Malgun Gothic", sans-serif;
      word-break: keep-all;
    }
    a { color: inherit; }
    button { font-family: inherit; cursor: pointer; }
    button:focus-visible, a:focus-visible, input:focus-visible { outline: 2px solid #60a5fa; outline-offset: 2px; }
    .topbar {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 14px;
      border-bottom: 1px solid var(--border);
      padding-bottom: 16px;
      margin-bottom: 18px;
    }
    .title-group h1 { margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.02em; }
    .title-group p { margin: 4px 0 0; font-size: 13px; color: var(--ink-muted); }
    .controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .chip {
      min-height: 36px;
      padding: 6px 12px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--ink-muted);
      font-size: 12px;
      font-weight: 600;
      transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
    }
    .chip:hover { color: var(--ink); border-color: #4b5563; }
    .chip[aria-pressed="true"] { background: var(--ink); color: var(--bg); border-color: var(--ink); }
    .grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 18px;
    }
    body.dense-lg .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    @media (max-width: 1120px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
    @media (max-width: 680px) { .grid, body.dense-lg .grid { grid-template-columns: 1fr; } }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      transition: border-color 140ms ease, opacity 140ms ease;
    }
    .card.is-space { border-color: var(--space-blue); box-shadow: 0 0 0 1px var(--space-blue); }
    .card.is-color { border-color: var(--color-green); box-shadow: 0 0 0 1px var(--color-green); }
    .card.is-space.is-color { border-color: #60a5fa; box-shadow: 0 0 0 2px #10b981; }
    .card.is-avoid { opacity: 0.5; border-color: var(--avoid-rose); }
    .thumb-btn {
      position: relative;
      display: block;
      width: 100%;
      aspect-ratio: 16 / 10;
      padding: 0;
      border: 0;
      background: #07090c;
      overflow: hidden;
      text-align: left;
    }
    .thumb-btn img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: top center;
      display: block;
    }
    .idx {
      position: absolute;
      top: 10px;
      left: 10px;
      background: rgba(12, 14, 19, 0.86);
      color: #fff;
      font-family: Consolas, monospace;
      font-size: 12px;
      font-weight: 700;
      padding: 4px 8px;
      border-radius: 6px;
      border: 1px solid rgba(255,255,255,0.16);
    }
    .zoom-hint {
      position: absolute;
      right: 10px;
      bottom: 10px;
      background: rgba(12, 14, 19, 0.8);
      color: #e5e7eb;
      font-size: 11px;
      padding: 3px 8px;
      border-radius: 6px;
      opacity: 0;
      transition: opacity 140ms ease;
    }
    .thumb-btn:hover .zoom-hint { opacity: 1; }
    .meta {
      padding: 12px 14px 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    .meta-title {
      font-size: 14px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .meta-right { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .gallery-tag {
      font-family: Consolas, monospace;
      font-size: 11px;
      color: var(--ink-muted);
      background: var(--surface-elevated);
      padding: 3px 7px;
      border-radius: 5px;
    }
    .live-link {
      font-size: 11px;
      text-decoration: none;
      padding: 4px 7px;
      border-radius: 5px;
      white-space: nowrap;
    }
    .live-link.live-real {
      color: #6ee7b7;
      background: rgba(16, 185, 129, 0.12);
      border: 1px solid rgba(16, 185, 129, 0.38);
      font-weight: 600;
    }
    .live-link.live-real:hover { background: rgba(16, 185, 129, 0.22); }
    .live-link.live-gallery {
      color: var(--ink-muted);
      border: 1px solid rgba(156, 163, 175, 0.25);
    }
    .live-link.live-gallery:hover { background: rgba(156, 163, 175, 0.12); color: var(--ink); }
    .chip-accent {
      background: rgba(37, 99, 235, 0.16);
      border-color: rgba(96, 165, 250, 0.45);
      color: #93c5fd;
    }
    .chip-accent:hover:not(:disabled) {
      background: rgba(37, 99, 235, 0.28);
      border-color: #60a5fa;
      color: #fff;
    }
    .chip:disabled { opacity: 0.5; cursor: not-allowed; }
    .roles {
      padding: 0 14px 14px;
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 6px;
    }
    .role-btn {
      min-height: 36px;
      border-radius: 7px;
      border: 1px solid var(--border);
      background: var(--surface-elevated);
      color: var(--ink-muted);
      font-size: 12px;
      font-weight: 600;
      padding: 4px 6px;
      transition: all 120ms ease;
    }
    .role-btn:hover { color: var(--ink); border-color: #6b7280; }
    .role-btn[data-role="space"].active { background: var(--space-soft); border-color: var(--space-blue); color: #93c5fd; }
    .role-btn[data-role="color"].active { background: var(--color-soft); border-color: var(--color-green); color: #6ee7b7; }
    .role-btn[data-role="avoid"].active { background: var(--avoid-soft); border-color: var(--avoid-rose); color: #fda4af; }
    .role-btn[data-role="cmp"].active { background: rgba(245, 158, 11, 0.16); border-color: var(--cmp-amber); color: #fcd34d; }

    .dock {
      position: fixed;
      left: 0; right: 0; bottom: 0;
      background: rgba(15, 18, 26, 0.96);
      border-top: 1px solid var(--border);
      padding: 12px 28px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      backdrop-filter: blur(8px);
      z-index: 20;
    }
    .dock-summary { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; font-size: 13px; }
    .pill { padding: 4px 10px; border-radius: 6px; font-size: 12px; font-weight: 600; background: var(--surface-elevated); border: 1px solid var(--border); }
    .pill.space { border-color: var(--space-blue); color: #93c5fd; }
    .pill.color { border-color: var(--color-green); color: #6ee7b7; }
    .pill.avoid { border-color: var(--avoid-rose); color: #fda4af; }
    .dock-actions { display: flex; align-items: center; gap: 8px; flex: 1; justify-content: flex-end; max-width: 680px; }
    .note-input {
      min-height: 44px;
      flex: 1;
      min-width: 180px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--ink);
      padding: 8px 12px;
      font-size: 13px;
    }
    .btn {
      min-height: 44px;
      padding: 8px 16px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface-elevated);
      color: var(--ink);
      font-size: 13px;
      font-weight: 600;
    }
    .btn-primary { background: var(--space-blue); border-color: var(--space-blue); color: #fff; }
    .btn-primary:hover { background: #1d4ed8; }
    .btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .status-toast { font-size: 12px; color: #6ee7b7; font-weight: 600; }

    dialog {
      width: min(1160px, 94vw);
      max-height: 92vh;
      border: 1px solid var(--border);
      border-radius: 12px;
      background: var(--surface);
      color: var(--ink);
      padding: 18px;
    }
    dialog::backdrop { background: rgba(5, 7, 11, 0.82); }
    .dlg-hdr { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 12px; }
    .dlg-body img { width: 100%; max-height: 68vh; object-fit: contain; display: block; border-radius: 8px; background: #07090c; }
    .cmp-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    @media (max-width: 820px) { .cmp-grid { grid-template-columns: 1fr; } }
    .cmp-col { background: var(--bg); border: 1px solid var(--border); border-radius: 8px; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
    .cmp-col img { width: 100%; max-height: 58vh; object-fit: contain; border-radius: 6px; }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="title-group">
      <h1>Stage 0 · 인터랙티브 레퍼런스 피커</h1>
      <p>전 장르(Source: ${escapeAttr(safeHarvest.source)})에서 수집한 시안을 크게 보고 <strong>공간 구도 · 색감/무드 · 피할 패턴</strong>을 클릭으로 확정하세요.</p>
    </div>
    <div class="controls" id="filterBar"></div>
  </header>

  <main>
    <div class="grid" id="refGrid"></div>
  </main>

  <div class="dock">
    <div class="dock-summary" id="dockSummary"></div>
    <div class="dock-actions">
      <input id="noteInput" class="note-input" type="text" placeholder="참고 포인트 메모 (예: [1] 히어로 비례만 참고)" />
      <button type="button" class="btn" id="copyBtn">JSON 복사</button>
      <button type="button" class="btn btn-primary" id="submitBtn">선택 확정하기</button>
    </div>
    <div class="status-toast" id="statusToast" role="status" aria-live="polite"></div>
  </div>

  <dialog id="lightboxDlg" aria-labelledby="lbTitle">
    <div class="dlg-hdr">
      <div><strong id="lbTitle"></strong> <span id="lbGallery" class="gallery-tag"></span></div>
      <div class="controls">
        <a id="lbLive" class="live-link" target="_blank" rel="noopener noreferrer">실제 사이트 ↗</a>
        <button type="button" class="chip" id="lbPrev">← 이전</button>
        <button type="button" class="chip" id="lbNext">다음 →</button>
        <button type="button" class="chip" id="lbClose">닫기 (Esc)</button>
      </div>
    </div>
    <div class="dlg-body"><img id="lbImg" alt="" /></div>
    <div class="controls" id="lbRoles" style="margin-top:12px;"></div>
  </dialog>

  <dialog id="compareDlg" aria-labelledby="cmpTitle">
    <div class="dlg-hdr">
      <strong id="cmpTitle">2장 나란히 비교</strong>
      <button type="button" class="chip" id="cmpClose">닫기 (Esc)</button>
    </div>
    <div class="cmp-grid" id="cmpGrid"></div>
  </dialog>

  <script id="harvestData" type="application/json">${jsonPayload}</script>
  <script>
    const DATA = JSON.parse(document.getElementById('harvestData').textContent);
    const state = {
      filter: 'ALL',
      denseLg: false,
      spaceRefId: DATA.items[0]?.id || null,
      colorRefId: null,
      avoidRefIds: new Set(),
      compareIds: [],
      lbIndex: 0,
    };

    const isHttp = location.protocol === 'http:' || location.protocol === 'https:';
    const toast = document.getElementById('statusToast');
    const noteInput = document.getElementById('noteInput');

    function setToast(msg, ok = true) {
      toast.style.color = ok ? '#6ee7b7' : '#fda4af';
      toast.textContent = msg;
    }

    function payload() {
      return {
        spaceRefId: state.spaceRefId,
        colorRefId: state.colorRefId,
        avoidRefIds: Array.from(state.avoidRefIds),
        note: noteInput.value.trim(),
      };
    }

    function toggleRole(id, role) {
      if (role === 'space') {
        state.spaceRefId = state.spaceRefId === id ? null : id;
        state.avoidRefIds.delete(id);
      } else if (role === 'color') {
        state.colorRefId = state.colorRefId === id ? null : id;
        state.avoidRefIds.delete(id);
      } else if (role === 'avoid') {
        if (state.avoidRefIds.has(id)) state.avoidRefIds.delete(id);
        else {
          state.avoidRefIds.add(id);
          if (state.spaceRefId === id) state.spaceRefId = null;
          if (state.colorRefId === id) state.colorRefId = null;
        }
      } else if (role === 'cmp') {
        const idx = state.compareIds.indexOf(id);
        if (idx >= 0) state.compareIds.splice(idx, 1);
        else {
          if (state.compareIds.length >= 2) state.compareIds.shift();
          state.compareIds.push(id);
        }
      }
      render();
    }

    function renderFilters() {
      const galleries = ['ALL', ...new Set(DATA.items.map((x) => x.gallery))];
      const bar = document.getElementById('filterBar');
      bar.innerHTML = '';
      galleries.forEach((g) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip';
        b.textContent = g === 'ALL' ? \`전체 (\${DATA.items.length})\` : g;
        b.setAttribute('aria-pressed', String(state.filter === g));
        b.onclick = () => { state.filter = g; render(); };
        bar.appendChild(b);
      });

      const denseBtn = document.createElement('button');
      denseBtn.type = 'button';
      denseBtn.className = 'chip';
      denseBtn.textContent = state.denseLg ? '3열 보기' : '2열 크게 보기';
      denseBtn.setAttribute('aria-pressed', String(state.denseLg));
      denseBtn.onclick = () => {
        state.denseLg = !state.denseLg;
        document.body.classList.toggle('dense-lg', state.denseLg);
        renderFilters();
      };
      bar.appendChild(denseBtn);

      if (state.compareIds.length === 2) {
        const cmpBtn = document.createElement('button');
        cmpBtn.type = 'button';
        cmpBtn.className = 'chip';
        cmpBtn.textContent = '선택 2장 비교하기';
        cmpBtn.setAttribute('aria-pressed', 'true');
        cmpBtn.onclick = openCompare;
        bar.appendChild(cmpBtn);
      }

      if (isHttp && DATA.canLoadMore) {
        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.id = 'loadMoreBtn';
        moreBtn.className = 'chip chip-accent';
        moreBtn.textContent = '+ 다른 시안 더 불러오기';
        moreBtn.onclick = loadMoreRefs;
        bar.appendChild(moreBtn);
      }
    }

    async function loadMoreRefs() {
      const btn = document.getElementById('loadMoreBtn');
      if (btn) { btn.disabled = true; btn.textContent = '불러오는 중...'; }
      try {
        const res = await fetch('/api/more', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ count: 8 }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || '추가 수집 실패');
        const nextItems = (data.harvest?.items || []).map((it) => ({
          index: it.index,
          id: it.id,
          title: it.title || it.id,
          gallery: it.gallery || 'local',
          sourceUrl: it.sourceUrl || '',
          liveUrl: it.liveUrl || '',
          relImg: it.relImg || ('refs/' + String(it.localPath || (it.id + '.png')).split(/[\\\\/]/).pop()),
          localPath: it.localPath || '',
        }));
        DATA.items = nextItems;
        render();
        const addedCount = Array.isArray(data.added) ? data.added.length : 0;
        setToast(addedCount > 0
          ? \`+\${addedCount}장 새 시안을 불러왔습니다 (총 \${DATA.items.length}장)\`
          : '추가로 가져올 수 있는 새 시안이 없습니다.', addedCount > 0);
      } catch (err) {
        setToast(err.message || '더 불러오기 오류', false);
        if (btn) { btn.disabled = false; btn.textContent = '+ 다른 시안 더 불러오기'; }
      }
    }

    function escapeSafe(str) {
      return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function renderGrid() {
      const grid = document.getElementById('refGrid');
      const items = DATA.items.filter((x) => state.filter === 'ALL' || x.gallery === state.filter);
      grid.innerHTML = '';
      items.forEach((it) => {
        const card = document.createElement('article');
        const isSpace = state.spaceRefId === it.id;
        const isColor = state.colorRefId === it.id;
        const isAvoid = state.avoidRefIds.has(it.id);
        const isCmp = state.compareIds.includes(it.id);
        card.className = 'card' + (isSpace ? ' is-space' : '') + (isColor ? ' is-color' : '') + (isAvoid ? ' is-avoid' : '');

        const hasReal = Boolean(it.liveUrl);
        const linkUrl = it.liveUrl || it.sourceUrl;
        let hostHint = '';
        if (hasReal) {
          try { hostHint = new URL(it.liveUrl).hostname.replace(/^www\\./, ''); } catch {}
        }
        const linkHtml = linkUrl
          ? \`<a class="live-link \${hasReal ? 'live-real' : 'live-gallery'}" href="\${escapeSafe(linkUrl)}" target="_blank" rel="noopener noreferrer" title="\${escapeSafe(hostHint || '갤러리 소개 페이지')}">\${hasReal ? '실제 사이트 ↗' : '갤러리 소개 ↗'}</a>\`
          : '';
        card.innerHTML = \`
          <button type="button" class="thumb-btn" aria-label="\${escapeSafe(it.title)} 크게 보기">
            <img src="\${escapeSafe(it.relImg)}" alt="\${escapeSafe(it.title)}" loading="lazy" />
            <span class="idx">[\${it.index}]</span>
            <span class="zoom-hint">클릭하여 크게 보기</span>
          </button>
          <div class="meta">
            <div class="meta-title" title="\${escapeSafe(it.title)}">\${escapeSafe(it.title)}</div>
            <div class="meta-right">
              <span class="gallery-tag">\${escapeSafe(it.gallery)}</span>
              \${linkHtml}
            </div>
          </div>
          <div class="roles">
            <button type="button" class="role-btn \${isSpace ? 'active' : ''}" data-role="space">공간 구도</button>
            <button type="button" class="role-btn \${isColor ? 'active' : ''}" data-role="color">색감·무드</button>
            <button type="button" class="role-btn \${isAvoid ? 'active' : ''}" data-role="avoid">피할 패턴</button>
            <button type="button" class="role-btn \${isCmp ? 'active' : ''}" data-role="cmp">비교</button>
          </div>
        \`;
        card.querySelector('.thumb-btn').onclick = () => openLightbox(it.index - 1);
        card.querySelectorAll('.role-btn').forEach((btn) => {
          btn.onclick = () => toggleRole(it.id, btn.dataset.role);
        });
        grid.appendChild(card);
      });
    }

    function renderDock() {
      const sItem = DATA.items.find((x) => x.id === state.spaceRefId);
      const cItem = DATA.items.find((x) => x.id === state.colorRefId);
      const summary = document.getElementById('dockSummary');
      summary.innerHTML = \`
        <span class="pill space">공간 구도: \${sItem ? \`[\${sItem.index}] \${escapeSafe(sItem.title)}\` : '미선택'}</span>
        <span class="pill color">색감·무드: \${cItem ? \`[\${cItem.index}] \${escapeSafe(cItem.title)}\` : '공간과 동일'}</span>
        \${state.avoidRefIds.size ? \`<span class="pill avoid">피할 패턴: \${state.avoidRefIds.size}개</span>\` : ''}
      \`;
      document.getElementById('submitBtn').disabled = !state.spaceRefId;
    }

    const lbDlg = document.getElementById('lightboxDlg');
    function openLightbox(idx) {
      state.lbIndex = (idx + DATA.items.length) % DATA.items.length;
      const it = DATA.items[state.lbIndex];
      document.getElementById('lbTitle').textContent = \`[\${it.index}] \${it.title}\`;
      document.getElementById('lbGallery').textContent = it.gallery;
      document.getElementById('lbImg').src = it.relImg;
      const live = document.getElementById('lbLive');
      const hasReal = Boolean(it.liveUrl);
      live.href = it.liveUrl || it.sourceUrl || '#';
      live.textContent = hasReal ? '실제 사이트 ↗' : '갤러리 소개 ↗';
      live.className = 'live-link ' + (hasReal ? 'live-real' : 'live-gallery');
      live.style.display = (it.liveUrl || it.sourceUrl) ? 'inline-block' : 'none';
      const roles = document.getElementById('lbRoles');
      roles.innerHTML = \`
        <button type="button" class="role-btn \${state.spaceRefId === it.id ? 'active' : ''}" data-role="space">공간 구도로 지정</button>
        <button type="button" class="role-btn \${state.colorRefId === it.id ? 'active' : ''}" data-role="color">색감·무드로 지정</button>
        <button type="button" class="role-btn \${state.avoidRefIds.has(it.id) ? 'active' : ''}" data-role="avoid">피할 패턴 추가/해제</button>
      \`;
      roles.querySelectorAll('.role-btn').forEach((b) => {
        b.onclick = () => { toggleRole(it.id, b.dataset.role); openLightbox(state.lbIndex); };
      });
      if (!lbDlg.open) lbDlg.showModal();
    }
    document.getElementById('lbPrev').onclick = () => openLightbox(state.lbIndex - 1);
    document.getElementById('lbNext').onclick = () => openLightbox(state.lbIndex + 1);
    document.getElementById('lbClose').onclick = () => lbDlg.close();

    const cmpDlg = document.getElementById('compareDlg');
    function openCompare() {
      const pair = state.compareIds.map((id) => DATA.items.find((x) => x.id === id)).filter(Boolean);
      if (pair.length < 2) return;
      const grid = document.getElementById('cmpGrid');
      grid.innerHTML = pair.map((it) => \`
        <div class="cmp-col">
          <div class="meta" style="padding:0;"><strong>[\${it.index}] \${it.title}</strong><span class="gallery-tag">\${it.gallery}</span></div>
          <img src="\${it.relImg}" alt="\${it.title}" />
          <div class="controls">
            <button type="button" class="role-btn \${state.spaceRefId === it.id ? 'active' : ''}" data-id="\${it.id}" data-role="space">공간 구도로 선택</button>
            <button type="button" class="role-btn \${state.colorRefId === it.id ? 'active' : ''}" data-id="\${it.id}" data-role="color">색감·무드로 선택</button>
          </div>
        </div>
      \`).join('');
      grid.querySelectorAll('.role-btn').forEach((b) => {
        b.onclick = () => { toggleRole(b.dataset.id, b.dataset.role); openCompare(); };
      });
      if (!cmpDlg.open) cmpDlg.showModal();
    }
    document.getElementById('cmpClose').onclick = () => cmpDlg.close();

    document.addEventListener('keydown', (e) => {
      if (lbDlg.open) {
        if (e.key === 'ArrowLeft') openLightbox(state.lbIndex - 1);
        else if (e.key === 'ArrowRight') openLightbox(state.lbIndex + 1);
      }
    });

    document.getElementById('copyBtn').onclick = async () => {
      try {
        await navigator.clipboard.writeText(JSON.stringify(payload(), null, 2));
        setToast('선택 JSON을 클립보드에 복사했습니다.');
      } catch {
        setToast('복사 권한이 없어 실패했습니다.', false);
      }
    };

    document.getElementById('submitBtn').onclick = async () => {
      if (!isHttp) {
        setToast('서버 모드(--pick-refs)에서 실행하면 selection.json이 자동 저장됩니다. 현재는 JSON 복사를 쓰세요.', false);
        return;
      }
      try {
        const res = await fetch('/api/selection', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload()),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || '저장 실패');
        setToast(\`확정 저장 완료: selection.json (\${data.selection.spaceRef?.title || ''})\`);
      } catch (err) {
        setToast(err.message || '저장 오류', false);
      }
    };

    async function hydrateExisting() {
      if (!isHttp) return;
      try {
        const res = await fetch('/api/harvest');
        if (!res.ok) return;
        const data = await res.json();
        if (data?.selection) {
          if (data.selection.spaceRefId) state.spaceRefId = data.selection.spaceRefId;
          if (data.selection.colorRefId) state.colorRefId = data.selection.colorRefId;
          if (Array.isArray(data.selection.avoidRefIds)) state.avoidRefIds = new Set(data.selection.avoidRefIds);
          if (data.selection.note) noteInput.value = data.selection.note;
          render();
        }
      } catch {}
    }

    function render() {
      renderFilters();
      renderGrid();
      renderDock();
    }
    render();
    hydrateExisting();
  </script>
</body>
</html>`;
}

export function writePickerAssets({ harvestDir, harvest, canLoadMore = false }) {
  const pickerPath = path.join(harvestDir, 'picker.html');
  fs.writeFileSync(pickerPath, renderPickerHtml({ harvest, canLoadMore }), 'utf8');
  return pickerPath;
}

const MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

export async function serveReferencePicker({
  harvestDir,
  port = 4174,
  wait = false,
  host = '127.0.0.1',
  onLoadMore = null,
}) {
  const absDir = path.resolve(harvestDir);
  const harvestJsonPath = path.join(absDir, 'harvest.json');
  if (!fs.existsSync(harvestJsonPath)) {
    throw new Error(`harvest.json not found in ${absDir}`);
  }
  let currentHarvest = JSON.parse(fs.readFileSync(harvestJsonPath, 'utf8'));
  const canLoadMore = typeof onLoadMore === 'function';
  const pickerPath = writePickerAssets({ harvestDir: absDir, harvest: currentHarvest, canLoadMore });
  const selectionPath = path.join(absDir, 'selection.json');
  let batchIndex = 1;

  let resolveWait = null;
  const waitPromise = wait ? new Promise((res) => { resolveWait = res; }) : null;

  const server = http.createServer((req, res) => {
    try {
      const reqPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (req.method === 'GET' && (reqPath === '/' || reqPath === '/picker.html')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(fs.readFileSync(pickerPath, 'utf8'));
        return;
      }
      if (req.method === 'GET' && reqPath === '/api/harvest') {
        const existingSelection = fs.existsSync(selectionPath)
          ? JSON.parse(fs.readFileSync(selectionPath, 'utf8'))
          : null;
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify({ harvest: currentHarvest, selection: existingSelection }));
        return;
      }
      if (req.method === 'POST' && reqPath === '/api/more') {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', async () => {
          try {
            if (!onLoadMore) {
              res.writeHead(501, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: false, error: '더 불러오기 핸들러가 연결되지 않았습니다.' }));
              return;
            }
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
            const requestedCount = Math.max(4, Math.min(16, Number(body.count) || 8));
            const added = await onLoadMore({
              harvest: currentHarvest,
              count: requestedCount,
              batchIndex,
            });
            batchIndex += 1;
            const addedList = Array.isArray(added) ? added : [];
            if (addedList.length > 0) {
              currentHarvest = {
                ...currentHarvest,
                items: [...(currentHarvest.items || []), ...addedList],
                count: (currentHarvest.items?.length || 0) + addedList.length,
                askQuestionPayload: {
                  question: 'Recognition Board에서 이번 프로젝트의 공간 비례/무드에 가장 가까운 레퍼런스 1~2개를 골라주세요.',
                  is_multi_select: true,
                  options: [...(currentHarvest.items || []), ...addedList].map(
                    (it) => `[${it.index}] ${it.title} (${it.gallery})`
                  ),
                },
              };
              fs.writeFileSync(harvestJsonPath, JSON.stringify(currentHarvest, null, 2), 'utf8');
              writePickerAssets({ harvestDir: absDir, harvest: currentHarvest, canLoadMore });
            }
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: true, added: addedList, harvest: currentHarvest }));
          } catch (err) {
            res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: false, error: err.message || '추가 수집 오류' }));
          }
        });
        return;
      }
      if (req.method === 'POST' && reqPath === '/api/selection') {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
            const byId = new Map((currentHarvest.items || []).map((it) => [it.id, it]));
            const spaceRef = byId.get(body.spaceRefId);
            if (!spaceRef) {
              res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
              res.end(JSON.stringify({ ok: false, error: '유효한 공간 구도 레퍼런스(spaceRefId)가 필요합니다.' }));
              return;
            }
            const colorRef = body.colorRefId ? (byId.get(body.colorRefId) || null) : spaceRef;
            const avoidRefs = Array.isArray(body.avoidRefIds)
              ? body.avoidRefIds.map((id) => byId.get(id)).filter(Boolean)
              : [];

            const liveUrlFlag = spaceRef.liveUrl ? ` --live-url "${spaceRef.liveUrl}"` : '';
            const nextCommand =
              `node scripts/ceiling-taste.mjs --decompile --space-ref "${spaceRef.localPath}"` +
              ` --color-ref "${colorRef.localPath}"` +
              ` --harvest-file "${harvestJsonPath}"${liveUrlFlag} --out .ceiling/stage1-decompile`;

            const selection = {
              schemaVersion: 'designflow-ref-selection-v1',
              selectedAt: new Date().toISOString(),
              harvestDir: absDir,
              spaceRefId: spaceRef.id,
              colorRefId: colorRef.id,
              avoidRefIds: avoidRefs.map((x) => x.id),
              note: String(body.note || '').trim(),
              spaceRef,
              colorRef,
              avoidRefs,
              nextCommand,
            };
            fs.writeFileSync(selectionPath, JSON.stringify(selection, null, 2), 'utf8');
            res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: true, selectionPath, selection }));
            if (wait && resolveWait) {
              const finish = resolveWait;
              resolveWait = null;
              setTimeout(() => {
                server.closeAllConnections?.();
                server.close(() => finish({ server, selection, selectionPath }));
              }, 80);
            }
          } catch (err) {
            res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ ok: false, error: err.message }));
          }
        });
        return;
      }
      if (req.method === 'GET' && reqPath.startsWith('/refs/')) {
        const refsRoot = path.resolve(absDir, 'refs');
        const targetFile = path.resolve(absDir, reqPath.replace(/^\/+/, ''));
        if (!targetFile.startsWith(refsRoot + path.sep) || !fs.existsSync(targetFile)) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const ext = path.extname(targetFile).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        fs.createReadStream(targetFile).pipe(res);
        return;
      }
      res.writeHead(404);
      res.end('Not found');
    } catch {
      res.writeHead(500);
      res.end('Server error');
    }
  });

  await new Promise((resolve) => server.listen(port, host, resolve));
  const actualPort = server.address().port;
  const url = `http://${host}:${actualPort}/`;
  console.log(`[PICK-REFS] Open ${url} in your browser to visually pick references -> saves ${selectionPath}`);

  if (wait) {
    const res = await waitPromise;
    return { ...res, url };
  }
  return { server, url, selectionPath, pickerPath };
}
