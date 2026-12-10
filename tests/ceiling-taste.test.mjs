import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

const exec = promisify(execFile);
const cli = path.resolve(import.meta.dirname, '../scripts/ceiling-taste.mjs');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

function writePng(filePath, w, h, pixelFn) {
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    const rowStart = y * (1 + w * 4);
    raw[rowStart] = 0;
    for (let x = 0; x < w; x++) {
      const [r, g, b, a = 255] = pixelFn(x, y, w, h);
      const p = rowStart + 1 + x * 4;
      raw[p] = r;
      raw[p + 1] = g;
      raw[p + 2] = b;
      raw[p + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', zlib.deflateSync(raw)),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, png);
}

test('decompile extracts polarity, dominant colorShare, asymmetric quadrantMass, and blueprint overlay', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ceiling-dec-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const imgPath = path.join(root, 'asym.png');
  // Light off-white canvas (#F4F4F0) with a sharp asymmetric dark/red focal block in bottom-right
  writePng(imgPath, 240, 150, (x, y, w, h) => {
    if (x > w * 0.56 && x < w * 0.90 && y > h * 0.38 && y < h * 0.88) {
      if (y < h * 0.52) return [255, 36, 0, 255]; // vermilion accent
      return [14, 16, 22, 255]; // focal dark block
    }
    return [244, 244, 240, 255];
  });

  const outDir = path.join(root, 'out');
  await exec(process.execPath, [cli, '--decompile', '--space-ref', imgPath, '--out', outDir], { timeout: 30000 });

  const bpPath = path.join(outDir, 'blueprint.json');
  const overlayPath = path.join(outDir, 'blueprint-overlay.png');
  assert.ok(fs.existsSync(bpPath), 'blueprint.json must exist');
  assert.ok(fs.existsSync(overlayPath), 'blueprint-overlay.png must exist');

  const bp = JSON.parse(fs.readFileSync(bpPath, 'utf8'));
  assert.equal(bp.polarity, 'light');
  assert.ok(bp.colorShare[0].sharePct >= 65, `expected primary bg >= 65%, got ${bp.colorShare[0].sharePct}`);
  const qm = bp.spatialSkeleton.quadrantMass;
  assert.ok(qm.bottomRight > qm.topLeft * 2, `expected bottomRight (${qm.bottomRight}) >> topLeft (${qm.topLeft})`);
  assert.ok(bp.spatialSkeleton.quietZones.includes('topLeft'), 'expected topLeft to be flagged as quietZone');
});

test('keyframe-board builds comparison board, 10% ruler grids, and askQuestionPayload', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ceiling-kf-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const kfDir = path.join(root, 'keyframes');
  writePng(path.join(kfDir, 'kf_a.png'), 240, 150, (x, y, w, h) =>
    x > w * 0.5 && y > h * 0.35 ? [18, 20, 24, 255] : [245, 245, 242, 255]
  );
  writePng(path.join(kfDir, 'kf_b.png'), 240, 150, () => [20, 22, 28, 255]);

  const bpDir = path.join(root, 'bp');
  await exec(process.execPath, [cli, '--decompile', '--space-ref', path.join(kfDir, 'kf_a.png'), '--out', bpDir], { timeout: 30000 });

  const outDir = path.join(root, 'board');
  await exec(
    process.execPath,
    [cli, '--keyframe-board', '--keyframes', kfDir, '--blueprint', path.join(bpDir, 'blueprint.json'), '--out', outDir],
    { timeout: 30000 }
  );

  assert.ok(fs.existsSync(path.join(outDir, 'keyframe-board.png')));
  assert.ok(fs.existsSync(path.join(outDir, 'grids', 'kf_a__grid.png')));
  assert.ok(fs.existsSync(path.join(outDir, 'grids', 'kf_b__grid.png')));

  const report = JSON.parse(fs.readFileSync(path.join(outDir, 'keyframes-report.json'), 'utf8'));
  assert.equal(report.items.length, 2);
  assert.ok(report.askQuestionPayload.options.length >= 3);
  assert.ok(report.items[0].blueprintAlignment > report.items[1].blueprintAlignment, 'kf_a should align better with its own blueprint');
});

test('optical-diff distinguishes faithful layout from over-framed boxy HTML and renders 2x2 sheet', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ceiling-diff-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const targetPng = path.join(root, 'target.png');
  writePng(targetPng, 320, 200, (x, y, w, h) => {
    if (x > w * 0.55 && x < w * 0.90 && y > h * 0.25 && y < h * 0.80) return [17, 17, 17, 255];
    return [255, 255, 255, 255];
  });

  const cleanHtml = path.join(root, 'clean.html');
  fs.writeFileSync(
    cleanHtml,
    `<!doctype html><html><body style="margin:0;background:#fff;position:relative;width:100vw;height:100vh;">
      <div style="position:absolute;left:55%;top:25%;width:35%;height:55%;background:#111;"></div>
    </body></html>`
  );

  const boxyHtml = path.join(root, 'boxy.html');
  fs.writeFileSync(
    boxyHtml,
    `<!doctype html><html><body style="margin:0;background:#1a0b2e;color:#fff;padding:24px;display:grid;grid-template-columns:repeat(3,1fr);gap:16px;">
      ${Array.from({ length: 6 }, (_, i) => `<div style="border:2px solid #a855f7;border-radius:16px;padding:24px;height:120px;"><span style="display:inline-block;border-radius:999px;padding:4px 12px;background:#a855f7;">TAG</span> Box ${i + 1}</div>`).join('')}
    </body></html>`
  );

  const outClean = path.join(root, 'out-clean');
  const outBoxy = path.join(root, 'out-boxy');
  await exec(process.execPath, [cli, '--optical-diff', '--target', targetPng, '--html', cleanHtml, '--out', outClean], { timeout: 30000 });
  await exec(process.execPath, [cli, '--optical-diff', '--target', targetPng, '--html', boxyHtml, '--out', outBoxy], { timeout: 30000 });

  const repClean = JSON.parse(fs.readFileSync(path.join(outClean, 'optical-diff.json'), 'utf8'));
  const repBoxy = JSON.parse(fs.readFileSync(path.join(outBoxy, 'optical-diff.json'), 'utf8'));

  assert.ok(fs.existsSync(repClean.sheetPath), 'optical-diff-sheet.png must exist');
  assert.ok(repClean.opticalMatchScore > repBoxy.opticalMatchScore + 25, `clean (${repClean.opticalMatchScore}) should score much higher than boxy (${repBoxy.opticalMatchScore})`);
  assert.ok(repBoxy.overFraming.borderedBoxes >= 6, `expected >= 6 borderedBoxes, got ${repBoxy.overFraming.borderedBoxes}`);
  assert.ok(repBoxy.overFraming.pillBadges >= 6, `expected >= 6 pillBadges, got ${repBoxy.overFraming.pillBadges}`);
});

test('floor-gate passes clean low-density art page (ignoring R_pixel) via OpenGestalt CDP gates', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ceiling-floor-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const siteDir = path.join(root, 'site');
  fs.mkdirSync(siteDir);
  fs.writeFileSync(
    path.join(siteDir, 'index.html'),
    `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Minimal Floor Test</title>
    <style>
      body { margin:0; background:#FFFFFF; color:#000000; font-family:"Segoe UI",sans-serif; word-break:keep-all; }
      header { display:flex; justify-content:space-between; align-items:center; padding:16px 32px; border-bottom:1px solid #000; }
      a, button { min-height:44px; display:inline-flex; align-items:center; padding:0 16px; color:#000; background:#fff; border:1px solid #000; text-decoration:none; }
      a:focus-visible, button:focus-visible { outline:2px solid #FF2400; outline-offset:2px; }
      main { padding:48px 32px; max-width:960px; }
      h1 { font-size:clamp(42px, 6vw, 84px); margin:0 0 18px; line-height:1.05; }
      p { font-size:16px; line-height:1.65; max-width:46ch; color:#333; }
    </style></head><body>
      <header><a href="#main">SOLSTICE</a><button type="button">시작하기</button></header>
      <main id="main"><h1>고요한 빛의 구조</h1><p>여백과 대비만으로 설계된 에디토리얼 캔버스입니다.</p></main>
    </body></html>`
  );

  const outDir = path.join(root, 'floor-out');
  await exec(process.execPath, [cli, '--floor-gate', '--target-dir', siteDir, '--out', outDir, '--strict'], { timeout: 60000 });

  const rep = JSON.parse(fs.readFileSync(path.join(outDir, 'floor-report.json'), 'utf8'));
  assert.equal(rep.floorPass, true);
  assert.ok(rep.rDomCraft >= 90, `expected rDomCraft >= 90, got ${rep.rDomCraft}`);
  assert.equal(rep.mobileOverflowX, 0);
  assert.equal(rep.focusRingPassed, true);
  assert.equal(rep.slopCriticalCount, 0);
});

test('install-skill --copy installs SKILL.md and ceiling-taste.mjs cleanly on Windows', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ceiling-install-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const target = path.join(root, 'skills', 'ceiling-taste');
  await exec(process.execPath, [cli, '--install-skill', '--copy', '--targets', target], { timeout: 15000 });

  assert.ok(fs.existsSync(path.join(target, 'SKILL.md')));
  assert.ok(fs.existsSync(path.join(target, 'scripts', 'ceiling-taste.mjs')));
});

test('harvest-scroll and section-scoped optical-diff detect raw range sliders vs clean below-the-fold beats', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ceiling-scroll-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const targetPng = path.join(root, 'sec2-target.png');
  writePng(targetPng, 320, 180, (x, y, w, h) => (y > h * 0.4 && x < w * 0.7 ? [18, 18, 18, 255] : [255, 255, 255, 255]));

  const htmlFile = path.join(root, 'scroll.html');
  fs.writeFileSync(
    htmlFile,
    `<!doctype html><html><body style="margin:0;background:#fff;">
      <section id="hero" style="height:810px;background:#fff;"></section>
      <section id="sec2" style="height:810px;background:#fff;padding:40px;">
        <input type="range" min="0" max="100" value="50" />
      </section>
      <section id="sec3" style="height:810px;background:#fff;padding:40px;">
        <p style="font-size:32px;color:#121212;">Clean editorial beat</p>
      </section>
    </body></html>`
  );

  const scrollOut = path.join(root, 'scroll-out');
  await exec(process.execPath, [cli, '--harvest-scroll', '--html', htmlFile, '--slices', '3', '--size', '1440x810', '--out', scrollOut], { timeout: 45000 });
  assert.ok(fs.existsSync(path.join(scrollOut, 'scroll-cadence.json')));
  assert.ok(fs.existsSync(path.join(scrollOut, 'scroll-strip.png')));
  const cadence = JSON.parse(fs.readFileSync(path.join(scrollOut, 'scroll-cadence.json'), 'utf8'));
  assert.equal(cadence.slices.length, 3);

  const diffSec2 = path.join(root, 'diff-s2');
  await exec(process.execPath, [cli, '--optical-diff', '--target', targetPng, '--html', htmlFile, '--section', '#sec2', '--size', '1440x810', '--out', diffSec2], { timeout: 30000 });
  const rep2 = JSON.parse(fs.readFileSync(path.join(diffSec2, 'optical-diff.json'), 'utf8'));
  assert.equal(rep2.overFraming.rawRangeSliders, 1);

  const diffSec3 = path.join(root, 'diff-s3');
  await exec(process.execPath, [cli, '--optical-diff', '--target', targetPng, '--html', htmlFile, '--section', '#sec3', '--size', '1440x810', '--out', diffSec3], { timeout: 30000 });
  const rep3 = JSON.parse(fs.readFileSync(path.join(diffSec3, 'optical-diff.json'), 'utf8'));
  assert.equal(rep3.overFraming.rawRangeSliders, 0);
});

test('audit-scroll passes clean GPU parallax + reduced-motion page and catches layout thrash & stuck invisible text', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ceiling-audit-scroll-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const cleanHtml = path.join(root, 'clean-motion.html');
  fs.writeFileSync(
    cleanHtml,
    `<!doctype html><html><head><style>
      body { margin:0; }
      section { height:810px; position:relative; }
      img { width:300px; height:300px; display:block; background:#111; }
      @media (prefers-reduced-motion: reduce) { img { transform:none !important; } }
    </style></head><body>
      <section data-ceiling-sticky="top"><h1>Hero</h1><img id="p1" /></section>
      <section><h2>Middle</h2><img id="p2" /></section>
      <script>
        window.__ceilingUpdateScrollMotion = (sy, vh) => {
          document.getElementById('p2').style.transform = 'translate3d(0,' + Math.round(-sy * 0.04) + 'px,0)';
        };
      </script>
    </body></html>`
  );

  const cleanOut = path.join(root, 'clean-out');
  await exec(process.execPath, [cli, '--audit-scroll', '--html', cleanHtml, '--steps', '4', '--size', '1440x810', '--strict', '--out', cleanOut], { timeout: 45000 });
  const cleanRep = JSON.parse(fs.readFileSync(path.join(cleanOut, 'scroll-audit.json'), 'utf8'));
  assert.equal(cleanRep.scrollPass, true);
  assert.ok(cleanRep.rScrollCraft >= 85);
  assert.ok(cleanRep.parallaxMediaCount >= 1);
  assert.ok(fs.existsSync(path.join(cleanOut, 'scroll-motion-filmstrip.png')));

  const brokenHtml = path.join(root, 'broken-motion.html');
  fs.writeFileSync(
    brokenHtml,
    `<!doctype html><html><head><style>
      body { margin:0; }
      section { height:810px; }
      .bad { position:relative; top:0; transition: top 0.3s ease; }
    </style></head><body>
      <section><h1 class="bad">Hero</h1></section>
      <section><h2 style="opacity:0">Hidden Heading</h2></section>
    </body></html>`
  );

  const brokenOut = path.join(root, 'broken-out');
  await exec(process.execPath, [cli, '--audit-scroll', '--html', brokenHtml, '--steps', '3', '--size', '1440x810', '--out', brokenOut], { timeout: 45000 });
  const brokenRep = JSON.parse(fs.readFileSync(path.join(brokenOut, 'scroll-audit.json'), 'utf8'));
  assert.equal(brokenRep.scrollPass, false);
  assert.ok(brokenRep.layoutThrashTransitions.length > 0);
  assert.ok(brokenRep.stuckInvisibleTextCount > 0);
});

test('ux-blueprint partitions task-tool features into L1/L2/L3 tiers and renders blueprint board', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-uxbp-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const outDir = path.join(root, 'ux-bp');
  const features = [
    '총 순자산 요약',
    '투자 수익 요약',
    '자산 배분 차트',
    '현금 흐름 요약',
    '전체 보유종목 표',
    '거래 등록 폼',
    '수수료 고급 설정',
    'CSV 가져오기',
    '증권사 API 설정',
    '출판사 비교 모달',
  ].join(',');

  await exec(
    process.execPath,
    [cli, '--ux-blueprint', '--profile', 'task-tool', '--intent', '자산록 UX 설계', '--features', features, '--out', outDir],
    { timeout: 30000 }
  );

  const bpJson = JSON.parse(fs.readFileSync(path.join(outDir, 'ux-blueprint.json'), 'utf8'));
  assert.equal(bpJson.schemaVersion, 'designflow-ux-blueprint-v1');
  assert.equal(bpJson.cognitiveBudgets.primaryCtaMax, 1);
  assert.ok(bpJson.tiers.L2_Context.chunks.length <= 4);
  assert.ok(bpJson.tiers.L3_Deferred.items.length >= 4);
  assert.ok(fs.existsSync(path.join(outDir, 'ux-blueprint-board.png')));
});

test('audit-ux fails cluttered task-tool dashboard and passes progressive-disclosure prototype', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-auditux-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const badDir = path.join(root, 'bad');
  fs.mkdirSync(badDir, { recursive: true });
  fs.writeFileSync(
    path.join(badDir, 'index.html'),
    `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
      body{font-size:15px;margin:0} header nav{display:flex;gap:8px} .stat-value,#totals strong{font-size:20px;font-weight:700}
      .chip{padding:4px 8px;background:#eee} .pri{background:#1b73e8;color:#fff} .mobile-tabbar{display:flex}
    </style></head><body>
      <header><nav>${Array.from({ length: 9 }, (_, i) => `<a href="#t${i}">메뉴${i}</a>`).join('')}</nav></header>
      <div id="totals"><strong>128,450,000원</strong></div>
      <h1 style="font-size:20px">대시보드</h1>
      <div class="stat-value">128,450,000원</div>
      <div><span class="chip">전체</span><button class="pri">필터 적용</button><button class="pri">추가</button><button class="pri">내보내기</button></div>
      <form><input /><input /><input /><input /><input /><input /></form>
      <nav class="mobile-tabbar">${Array.from({ length: 7 }, (_, i) => `<a href="#m${i}">탭${i}</a>`).join('')}</nav>
    </body></html>`
  );

  const badOut = path.join(root, 'bad-out');
  await exec(process.execPath, [cli, '--audit-ux', '--target', badDir, '--profile', 'task-tool', '--out', badOut], { timeout: 45000 });
  const badRep = JSON.parse(fs.readFileSync(path.join(badOut, 'ux-audit.json'), 'utf8'));
  assert.equal(badRep.uxPass, false);
  const badCodes = badRep.violations.map((v) => v.code);
  assert.ok(badCodes.includes('TOP_NAV_OVERLOAD'));
  assert.ok(badCodes.includes('MOBILE_TAB_OVERLOAD'));
  assert.ok(badCodes.includes('KPI_ECHO_DILUTION'));
  assert.ok(badCodes.includes('FORM_FIELD_DUMP'));
  assert.ok(badCodes.includes('MANUAL_FILTER_APPLY_FRICTION'));

  const goodDir = path.join(root, 'good');
  fs.mkdirSync(goodDir, { recursive: true });
  fs.writeFileSync(
    path.join(goodDir, 'index.html'),
    `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
      body{font-size:15px;margin:0;color:#111;background:#fff} header nav{display:flex;gap:16px}
      .hero-kpi{font-size:38px;font-weight:700} .pri{background:#111;color:#fff;padding:8px 14px}
      .chip{padding:4px 10px;background:#f3f4f6} .mobile-tabbar{display:none}
      @media (max-width:760px){ .mobile-tabbar{display:flex;gap:8px} }
    </style></head><body>
      <header><nav><a href="#a">개요</a><a href="#b">포트폴리오</a><a href="#c">현금흐름</a><a href="#d">설정</a></nav></header>
      <main>
        <div class="hero-kpi" data-kpi="primary">128,450,000원</div>
        <button type="button" class="pri">+ 거래 기록</button>
        <div><button type="button" class="chip">전체</button><button type="button" class="chip">ETF</button></div>
        <details><summary>고급 필터</summary><input /></details>
        <dialog id="d"><form><input /></form></dialog>
      </main>
      <nav class="mobile-tabbar"><a href="#a">개요</a><a href="#b">자산</a><a href="#c">현금</a><a href="#d">설정</a></nav>
    </body></html>`
  );

  const goodOut = path.join(root, 'good-out');
  await exec(process.execPath, [cli, '--audit-ux', '--target', goodDir, '--profile', 'task-tool', '--strict', '--out', goodOut], { timeout: 45000 });
  const goodRep = JSON.parse(fs.readFileSync(path.join(goodOut, 'ux-audit.json'), 'utf8'));
  assert.equal(goodRep.uxPass, true);
  assert.ok(goodRep.rUxClarity >= 85);
});

test('brownfield ux-blueprint and audit-ux --baseline enforce 100% design-system preservation and catch theme/token/CSP drift', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-brownfield-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  // 1. Blueprint --mode brownfield
  const bpOut = path.join(root, 'bp');
  await exec(
    process.execPath,
    [cli, '--ux-blueprint', '--mode', 'brownfield', '--profile', 'task-tool', '--features', '순자산,자산배분,보유종목표,거래등록폼,설정', '--out', bpOut],
    { timeout: 30000 }
  );
  const bp = JSON.parse(fs.readFileSync(path.join(bpOut, 'ux-blueprint.json'), 'utf8'));
  assert.equal(bp.mode, 'brownfield');
  assert.equal(bp.designLock.enabled, true);
  assert.equal(bp.designLock.skipVisualKeyframes, true);

  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'">`;

  // 2. Baseline original app (external CSS + strict CSP + 0 inline styles)
  const baselineDir = path.join(root, 'baseline');
  fs.mkdirSync(baselineDir, { recursive: true });
  fs.writeFileSync(
    path.join(baselineDir, 'app.css'),
    `:root { --bg: #faf8f5; --ink: #1a1917; --accent: #b45309; }
     body { margin:0; font-size:15px; background: var(--bg); color: var(--ink); font-family: "Pretendard", sans-serif; }
     header nav { display:flex; gap:12px; }
     .hero-kpi { font-size:36px; font-weight:700; }
     .pri { background: var(--accent); color:#fff; padding:8px 14px; border:0; }
     .mobile-tabbar { display:none; }`
  );
  fs.writeFileSync(
    path.join(baselineDir, 'index.html'),
    `<!doctype html><html lang="ko"><head><meta charset="utf-8" />${cspMeta}<link rel="stylesheet" href="app.css" /></head><body>
      <header><nav>${Array.from({ length: 9 }, (_, i) => `<a href="#t${i}">메뉴${i}</a>`).join('')}</nav></header>
      <main><div class="hero-kpi" data-kpi="primary">128,450,000원</div><button type="button" class="pri">+ 거래 기록</button></main>
    </body></html>`
  );

  // 3. Rogue rewrite: passes UX counts, but overwrites theme palette, font, tokens & adds inline style
  const rogueDir = path.join(root, 'rogue');
  fs.mkdirSync(rogueDir, { recursive: true });
  fs.writeFileSync(
    path.join(rogueDir, 'app.css'),
    `:root { --bg: #0b0f19; --ink: #f9fafb; --accent: #6366f1; }
     body { margin:0; font-size:15px; background: var(--bg); color: var(--ink); font-family: "Inter", sans-serif; }
     header nav { display:flex; gap:12px; }
     .hero-kpi { font-size:36px; font-weight:700; }
     .pri { background: var(--accent); color:#fff; padding:8px 14px; border:0; }`
  );
  fs.writeFileSync(
    path.join(rogueDir, 'index.html'),
    `<!doctype html><html lang="ko"><head><meta charset="utf-8" />${cspMeta}<link rel="stylesheet" href="app.css" /></head><body>
      <header><nav><a href="#a">개요</a><a href="#b">포트폴리오</a><a href="#c">현금흐름</a><a href="#d">설정</a></nav></header>
      <main><div class="hero-kpi" data-kpi="primary">128,450,000원</div><div style="padding:8px">drifted inline</div><button type="button" class="pri">+ 거래 기록</button><dialog id="d"><form><input /></form></dialog></main>
    </body></html>`
  );

  const rogueOut = path.join(root, 'rogue-out');
  await exec(process.execPath, [cli, '--audit-ux', '--target', rogueDir, '--baseline', baselineDir, '--profile', 'task-tool', '--out', rogueOut], { timeout: 45000 });
  const rogueRep = JSON.parse(fs.readFileSync(path.join(rogueOut, 'ux-audit.json'), 'utf8'));
  assert.equal(rogueRep.uxPass, false);
  assert.equal(rogueRep.designPreservation.designLockPass, false);
  const rogueCodes = rogueRep.violations.map((v) => v.code);
  assert.ok(rogueCodes.includes('DESIGN_DRIFT_BG_COLOR'), `expected DESIGN_DRIFT_BG_COLOR, got ${rogueCodes.join(',')}`);
  assert.ok(rogueCodes.includes('DESIGN_DRIFT_FONT_FAMILY'), `expected DESIGN_DRIFT_FONT_FAMILY, got ${rogueCodes.join(',')}`);
  assert.ok(rogueCodes.includes('DESIGN_DRIFT_CSS_TOKENS'), `expected DESIGN_DRIFT_CSS_TOKENS, got ${rogueCodes.join(',')}`);
  assert.ok(rogueCodes.includes('DESIGN_DRIFT_INLINE_STYLE_CSP'), `expected DESIGN_DRIFT_INLINE_STYLE_CSP, got ${rogueCodes.join(',')}`);

  // 4. Surgical UX refactor: 100% preserves :root tokens, Pretendard font, colors, strict CSP, and 0 inline styles
  const surgicalDir = path.join(root, 'surgical');
  fs.mkdirSync(surgicalDir, { recursive: true });
  fs.writeFileSync(path.join(surgicalDir, 'app.css'), fs.readFileSync(path.join(baselineDir, 'app.css'), 'utf8'));
  fs.writeFileSync(
    path.join(surgicalDir, 'index.html'),
    `<!doctype html><html lang="ko"><head><meta charset="utf-8" />${cspMeta}<link rel="stylesheet" href="app.css" /></head><body>
      <header><nav><a href="#a">개요</a><a href="#b">포트폴리오</a><a href="#c">현금흐름</a><a href="#d">설정</a></nav></header>
      <main>
        <div class="hero-kpi" data-kpi="primary">128,450,000원</div>
        <button type="button" class="pri">+ 거래 기록</button>
        <details><summary>고급 필터</summary><input /></details>
        <dialog id="d"><form><input /></form></dialog>
      </main>
    </body></html>`
  );

  const surgicalOut = path.join(root, 'surgical-out');
  await exec(process.execPath, [cli, '--audit-ux', '--target', surgicalDir, '--baseline', baselineDir, '--profile', 'task-tool', '--strict', '--out', surgicalOut], { timeout: 45000 });
  const surgicalRep = JSON.parse(fs.readFileSync(path.join(surgicalOut, 'ux-audit.json'), 'utf8'));
  assert.equal(surgicalRep.uxPass, true);
  assert.equal(surgicalRep.designPreservation.designLockPass, true);
  assert.equal(surgicalRep.designPreservation.bgDeltaRgb, 0);
  assert.equal(surgicalRep.designPreservation.preservedRootVarCount, 3);
});
