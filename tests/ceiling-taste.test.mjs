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

test('story-blueprint compiles narrative claims with plumb-line batons and rejects PPT/monotonous/placeholder beats', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-storybp-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const validOut = path.join(root, 'valid');
  await exec(
    process.execPath,
    [
      cli,
      '--story-blueprint',
      '--intent',
      'MOTE-4 field instrument launch',
      '--claims',
      'Pocket granular field instrument,Three-second acoustic captures,Milled 6061 aluminum specs,Batch 01 reservation',
      '--plumb-lines',
      '2.1,34.3,66.7',
      '--strict',
      '--out',
      validOut,
    ],
    { timeout: 30000 }
  );

  const validBp = JSON.parse(fs.readFileSync(path.join(validOut, 'story-blueprint.json'), 'utf8'));
  assert.equal(validBp.schemaVersion, 'designflow-story-blueprint-v1');
  assert.equal(validBp.valid, true);
  assert.equal(validBp.beats.length, 4);
  assert.deepEqual(validBp.plumbLines, [2.1, 34.3, 66.7]);
  assert.equal(validBp.keyframePromptBlocks.length, 4);
  assert.ok(fs.existsSync(path.join(validOut, 'story-blueprint-board.png')));
  for (let i = 1; i < validBp.beats.length; i++) {
    assert.notEqual(validBp.beats[i].cadenceRole, validBp.beats[i - 1].cadenceRole);
  }
  assert.ok(validBp.beats[0].batonToNext && validBp.beats[0].batonToNext.kind);

  const badBeatsFile = path.join(root, 'bad-beats.json');
  fs.writeFileSync(
    badBeatsFile,
    JSON.stringify({
      beats: [
        { id: 's1', claim: 'Opening hook', evidenceType: 'statement-hero', cadenceRole: 'pinned-showcase', heightBand: 'balanced-85-105vh' },
        { id: 's2', claim: 'Second hook', evidenceType: 'scrub-showcase', cadenceRole: 'pinned-showcase', heightBand: 'rigid-100vh' },
        { id: 's3', claim: 'TODO add real claim', evidenceType: 'asymmetric-monograph', cadenceRole: 'asymmetric-split', heightBand: 'rigid-100vh' },
        { id: 's4', claim: 'Final verdict', evidenceType: 'panoramic-colophon', cadenceRole: 'stark-verdict', heightBand: 'rigid-100vh' },
      ],
    })
  );

  const badOut = path.join(root, 'bad');
  let exitCode = 0;
  try {
    await exec(process.execPath, [cli, '--story-blueprint', '--beats', badBeatsFile, '--strict', '--out', badOut], { timeout: 30000 });
  } catch (err) {
    exitCode = err.code ?? 1;
  }
  assert.notEqual(exitCode, 0, '--story-blueprint --strict must exit non-zero on invalid storyboard');
  const badBp = JSON.parse(fs.readFileSync(path.join(badOut, 'story-blueprint.json'), 'utf8'));
  assert.equal(badBp.valid, false);
  const codes = badBp.violations.map((v) => v.code);
  assert.ok(codes.includes('CADENCE_REPEAT_WITHOUT_INTENT'), `expected CADENCE_REPEAT_WITHOUT_INTENT, got ${codes.join(',')}`);
  assert.ok(codes.includes('PPT_MULTI_PIN_BLUEPRINT'), `expected PPT_MULTI_PIN_BLUEPRINT, got ${codes.join(',')}`);
  assert.ok(codes.includes('PLACEHOLDER_OR_EMPTY_CLAIM'), `expected PLACEHOLDER_OR_EMPTY_CLAIM, got ${codes.join(',')}`);
  assert.ok(codes.includes('PPT_UNIFORM_100VH_BLUEPRINT'), `expected PPT_UNIFORM_100VH_BLUEPRINT, got ${codes.join(',')}`);
});

test('audit-scroll v2 catches mandatory scroll-snap, rigid 100vh PPT slide cadence, and broken plumb-line seams', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-ppt-trap-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const pptHtml = path.join(root, 'ppt-slidedeck.html');
  fs.writeFileSync(
    pptHtml,
    `<!doctype html><html><head><meta charset="utf-8" /><style>
      html { scroll-snap-type: y mandatory; }
      body { margin: 0; background: #fff; color: #111; font-family: sans-serif; }
      section { height: 100vh; overflow: hidden; display: flex; align-items: center; justify-content: center; scroll-snap-align: start; }
      img { width: 220px; height: 140px; display: block; background: #222; }
      @media (prefers-reduced-motion: reduce) { img { transform: none !important; } }
    </style></head><body>
      <section style="justify-content:flex-start;padding-left:40px;"><div><h1>Slide 1</h1><img id="i1" /></div></section>
      <section style="justify-content:flex-start;padding-left:200px;"><div><h2>Slide 2</h2><p>Rigid deck frame</p></div></section>
      <section style="justify-content:flex-start;padding-left:380px;"><div><h2>Slide 3</h2><p>No plumb continuity</p></div></section>
      <section style="justify-content:flex-start;padding-left:560px;"><div><h2>Slide 4</h2><p>Closing slide</p></div></section>
      <script>
        window.__ceilingUpdateScrollMotion = (sy) => {
          document.getElementById('i1').style.transform = 'translate3d(0,' + Math.round(-sy * 0.02) + 'px,0)';
        };
      </script>
    </body></html>`
  );

  const outDir = path.join(root, 'ppt-out');
  await exec(process.execPath, [cli, '--audit-scroll', '--html', pptHtml, '--steps', '4', '--size', '1440x810', '--out', outDir], { timeout: 45000 });
  const rep = JSON.parse(fs.readFileSync(path.join(outDir, 'scroll-audit.json'), 'utf8'));
  assert.equal(rep.schemaVersion, 'ceiling-scroll-audit-v2');
  assert.equal(rep.scrollPass, false);
  assert.equal(rep.antiPptAudit.antiPptPass, false);
  assert.equal(rep.plumbLineAudit.plumbContinuityPass, false);
  const antiCodes = rep.antiPptAudit.violations.map((v) => v.code);
  assert.ok(antiCodes.includes('PPT_MANDATORY_SCROLL_SNAP'), `expected PPT_MANDATORY_SCROLL_SNAP, got ${antiCodes.join(',')}`);
  assert.ok(antiCodes.includes('PPT_RIGID_100VH_SLIDES'), `expected PPT_RIGID_100VH_SLIDES, got ${antiCodes.join(',')}`);
  assert.equal(rep.plumbLineAudit.violationCode, 'PLUMB_LINE_DISCONTINUITY');
});

test('audit-scroll v2 passes editorial web page with shared plumb lines and varied section heights and emits seam-filmstrip', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-editorial-scroll-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const edHtml = path.join(root, 'editorial.html');
  fs.writeFileSync(
    edHtml,
    `<!doctype html><html><head><meta charset="utf-8" /><style>
      :root { --plumb-l: 5%; --plumb-m1: 35%; }
      body { margin: 0; background: #fff; color: #111; font-family: sans-serif; }
      section, footer { padding-left: var(--plumb-l); padding-right: 5%; position: relative; }
      .b1 { min-height: 760px; padding-top: 48px; padding-bottom: 48px; }
      .b2 { min-height: 980px; padding-top: 56px; padding-bottom: 56px; display: grid; grid-template-columns: 30% 1fr; }
      .b3 { min-height: 560px; padding-top: 48px; padding-bottom: 48px; }
      img { width: 320px; height: 220px; display: block; background: #141414; }
      @media (prefers-reduced-motion: reduce) { img { transform: none !important; } }
    </style></head><body>
      <section class="b1" id="hero"><h1>Editorial Horizon</h1><p>Fluid asymmetric rhythm.</p><img id="m1" /></section>
      <section class="b2" id="evidence"><h2>Evidence</h2><div><p>Aligned onto shared 35% plumb column and 5% margin.</p><img id="m2" /></div></section>
      <footer class="b3" id="colophon"><h2>Colophon</h2><p>Closing specification.</p></footer>
      <script>
        window.__ceilingUpdateScrollMotion = (sy) => {
          document.getElementById('m2').style.transform = 'translate3d(0,' + Math.round(-sy * 0.03) + 'px,0)';
        };
      </script>
    </body></html>`
  );

  const outDir = path.join(root, 'ed-out');
  await exec(process.execPath, [cli, '--audit-scroll', '--html', edHtml, '--steps', '4', '--size', '1440x810', '--strict', '--out', outDir], { timeout: 45000 });
  const rep = JSON.parse(fs.readFileSync(path.join(outDir, 'scroll-audit.json'), 'utf8'));
  assert.equal(rep.schemaVersion, 'ceiling-scroll-audit-v2');
  assert.equal(rep.scrollPass, true);
  assert.equal(rep.antiPptAudit.antiPptPass, true);
  assert.equal(rep.plumbLineAudit.plumbContinuityPass, true);
  assert.ok(rep.seamAudit.seamCount === 2, `expected 2 seams, got ${rep.seamAudit.seamCount}`);
  assert.ok(rep.seamFilmstripPath && fs.existsSync(rep.seamFilmstripPath), 'seam-filmstrip.png must exist');
});

test('story-blueprint compiles motionContract and keyframe-board --story-blueprint dispatches to cmdKeyframeBoard', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-v06-motion-bp-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const storyOut = path.join(root, 'story');
  await exec(
    process.execPath,
    [
      cli,
      '--story-blueprint',
      '--intent', 'Motion-locked hardware launch',
      '--claims', 'Hero anchor,Triptych proof,Monograph core,Closing allocation',
      '--plumb-lines', '2.1,34.3,66.7',
      '--idle-loop', 'ticker-only',
      '--strict',
      '--out', storyOut,
    ],
    { timeout: 30000 }
  );

  const storyJsonPath = path.join(storyOut, 'story-blueprint.json');
  const storyBp = JSON.parse(fs.readFileSync(storyJsonPath, 'utf8'));
  assert.equal(storyBp.valid, true);
  assert.equal(storyBp.motionContract.idleLoopPolicy, 'ticker-only');
  assert.equal(storyBp.motionContract.forbidIdleMediaBreathe, true);

  const kfDir = path.join(root, 'raw');
  fs.mkdirSync(kfDir, { recursive: true });
  writePng(path.join(kfDir, 's1.png'), 320, 180, (x, y, w, h) => (x > w * 0.33 && x < w * 0.67 && y > h * 0.25 && y < h * 0.75 ? [210, 214, 216, 255] : [249, 248, 246, 255]));
  const kbOut = path.join(root, 'kb');
  await exec(process.execPath, [cli, '--keyframe-board', '--keyframes', kfDir, '--story-blueprint', storyJsonPath, '--out', kbOut], { timeout: 30000 });
  const kbRep = JSON.parse(fs.readFileSync(path.join(kbOut, 'keyframes-report.json'), 'utf8'));
  assert.equal(kbRep.schemaVersion, 'ceiling-keyframes-v1');
  assert.deepEqual(kbRep.plumbLines, [2.1, 34.3, 66.7]);
});

test('audit-scroll catches unauthorized infinite idle media breathe animation and passes ticker-only contract', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-v06-lock-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const storyFile = path.join(root, 'story-blueprint.json');
  fs.writeFileSync(
    storyFile,
    JSON.stringify({
      schemaVersion: 'designflow-story-blueprint-v1',
      valid: true,
      plumbLines: [5, 35],
      motionContract: { idleLoopPolicy: 'ticker-only', forbidIdleMediaBreathe: true },
    })
  );

  const fakeBreatheHtml = path.join(root, 'fake-breathe.html');
  fs.writeFileSync(
    fakeBreatheHtml,
    `<!doctype html><html><head><meta charset="utf-8" /><style>
      :root { --plumb-l: 5%; --plumb-m1: 35%; }
      body { margin: 0; background: #fff; color: #111; font-family: sans-serif; }
      section { padding: 48px 5%; position: relative; }
      .b1 { min-height: 760px; } .b2 { min-height: 920px; } .b3 { min-height: 580px; }
      @keyframes fakeBreathe { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.03); } }
      .hero-breathe { animation: fakeBreathe 3s ease-in-out infinite; width: 320px; height: 220px; }
      img { width: 320px; height: 220px; display: block; background: #141414; }
      @media (prefers-reduced-motion: reduce) { .hero-breathe, img { animation: none !important; transform: none !important; } }
    </style></head><body>
      <section class="b1" id="hero"><h1>Hero</h1><div class="hero-breathe"><img id="m1" /></div></section>
      <section class="b2" id="evidence"><h2>Evidence</h2><img id="m2" /></section>
      <section class="b3" id="colophon"><h2>Colophon</h2></section>
      <script>
        window.__ceilingUpdateScrollMotion = (sy) => {
          document.getElementById('m2').style.transform = 'translate3d(0,' + Math.round(-sy * 0.03) + 'px,0)';
        };
      </script>
    </body></html>`
  );

  const badOut = path.join(root, 'bad-out');
  let badCode = 0;
  try {
    await exec(process.execPath, [cli, '--audit-scroll', '--html', fakeBreatheHtml, '--steps', '3', '--size', '1440x810', '--story-blueprint', storyFile, '--strict', '--out', badOut], { timeout: 45000 });
  } catch (err) {
    badCode = err.code ?? 1;
  }
  assert.notEqual(badCode, 0, '--audit-scroll --strict must block fake idle media breathe loop');
  const badRep = JSON.parse(fs.readFileSync(path.join(badOut, 'scroll-audit.json'), 'utf8'));
  assert.equal(badRep.motionContractAudit.motionContractPass, false);
  assert.ok(badRep.motionContractAudit.violations.some((v) => v.code === 'MOTION_IDLE_MEDIA_BREATHE'));

  const validTickerHtml = path.join(root, 'valid-ticker.html');
  fs.writeFileSync(
    validTickerHtml,
    `<!doctype html><html><head><meta charset="utf-8" /><style>
      :root { --plumb-l: 5%; --plumb-m1: 35%; }
      body { margin: 0; background: #fff; color: #111; font-family: sans-serif; }
      section { padding: 48px 5%; position: relative; }
      .b1 { min-height: 760px; } .b2 { min-height: 920px; } .b3 { min-height: 580px; }
      @keyframes tickerGlide { 0% { transform: translate3d(0,0,0); } 100% { transform: translate3d(-50%,0,0); } }
      .ticker-track { display: inline-block; animation: tickerGlide 24s linear infinite; }
      img { width: 320px; height: 220px; display: block; background: #141414; }
      @media (prefers-reduced-motion: reduce) { .ticker-track, img { animation: none !important; transform: none !important; } }
    </style></head><body>
      <section class="b1" id="hero"><div style="overflow:hidden;"><span class="ticker-track" data-motion-role="ticker">EDITORIAL TICKER · EDITORIAL TICKER</span></div><h1>Hero</h1><img id="m1" /></section>
      <section class="b2" id="evidence"><h2>Evidence</h2><img id="m2" /></section>
      <section class="b3" id="colophon"><h2>Colophon</h2></section>
      <script>
        window.__ceilingUpdateScrollMotion = (sy) => {
          document.getElementById('m2').style.transform = 'translate3d(0,' + Math.round(-sy * 0.03) + 'px,0)';
        };
      </script>
    </body></html>`
  );

  const okOut = path.join(root, 'ok-out');
  await exec(process.execPath, [cli, '--audit-scroll', '--html', validTickerHtml, '--steps', '3', '--size', '1440x810', '--story-blueprint', storyFile, '--strict', '--out', okOut], { timeout: 45000 });
  const okRep = JSON.parse(fs.readFileSync(path.join(okOut, 'scroll-audit.json'), 'utf8'));
  assert.equal(okRep.scrollPass, true);
  assert.equal(okRep.motionContractAudit.motionContractPass, true);
});

test('floor-gate ignores .ceiling subdirectory and accepts quiet-editorial scroll-audit when idleLoopPolicy=forbid', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-v06-floor-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const siteDir = path.join(root, 'site');
  fs.mkdirSync(path.join(siteDir, '.ceiling'), { recursive: true });
  writePng(path.join(siteDir, '.ceiling', 'bogus_void.png'), 400, 300, (x, y, w, h) => (y < h * 0.25 || y > h * 0.75 ? [20, 20, 20, 255] : [255, 255, 255, 255]));
  writePng(path.join(siteDir, 'plate.png'), 340, 220, () => [28, 28, 28, 255]);

  fs.writeFileSync(
    path.join(siteDir, 'index.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
    <title>Quiet Editorial Motion Test</title>
    <style>
      :root { --plumb-l: 5%; }
      * { box-sizing: border-box; }
      body { margin:0; background:#FFFFFF; color:#111111; font-family:"Segoe UI",sans-serif; word-break:keep-all; overflow-x:clip; }
      header { display:flex; justify-content:space-between; align-items:center; padding:18px 5%; border-bottom:1px solid #e5e5e5; }
      a, button { min-height:44px; display:inline-flex; align-items:center; padding:0 12px; color:#111; background:#fff; border:1px solid #111; text-decoration:none; }
      a:focus-visible, button:focus-visible { outline:2px solid #FF2400; outline-offset:3px; }
      section { padding:48px 5%; }
      .b1 { min-height:760px; } .b2 { min-height:920px; } .b3 { min-height:580px; }
      h1 { font-size:clamp(42px, 5vw, 72px); margin:0 0 18px; }
      p { font-size:16px; line-height:1.65; max-width:46ch; color:#333; }
      img { width:340px; max-width:100%; height:220px; display:block; background:#1c1c1c; }
      @media (prefers-reduced-motion: reduce) { img { transform:none !important; } }
    </style></head><body>
      <header><a href="#evidence">MONOGRAPH</a><button type="button">Inspect</button></header>
      <section class="b1" id="hero"><h1>Quiet Editorial</h1><p>Zero idle breathing loops.</p><img id="m1" src="plate.png" alt="Quiet editorial hero plate" /></section>
      <section class="b2" id="evidence"><h2>Scroll Proof</h2><img id="m2" src="plate.png" alt="Scroll evidence plate" /></section>
      <section class="b3" id="colophon"><h2>Colophon</h2><p>Aligned onto shared axis.</p></section>
      <script>
        window.__ceilingUpdateScrollMotion = (sy) => {
          document.getElementById('m2').style.transform = 'translate3d(0,' + Math.round(-sy * 0.03) + 'px,0)';
        };
      </script>
    </body></html>`
  );

  const storyJson = path.join(root, 'story-blueprint.json');
  fs.writeFileSync(
    storyJson,
    JSON.stringify({
      schemaVersion: 'designflow-story-blueprint-v1',
      valid: true,
      plumbLines: [5],
      motionContract: { idleLoopPolicy: 'forbid', forbidIdleMediaBreathe: true },
    })
  );

  const scrollOut = path.join(root, 'scroll-out');
  await exec(process.execPath, [cli, '--audit-scroll', '--html', path.join(siteDir, 'index.html'), '--steps', '3', '--size', '1440x810', '--story-blueprint', storyJson, '--strict', '--out', scrollOut], { timeout: 45000 });

  const floorOut = path.join(root, 'floor-out');
  await exec(
    process.execPath,
    [
      cli,
      '--floor-gate',
      '--target-dir', siteDir,
      '--story-blueprint', storyJson,
      '--scroll-audit', path.join(scrollOut, 'scroll-audit.json'),
      '--motion',
      '--strict',
      '--out', floorOut,
    ],
    { timeout: 60000 }
  );

  const floorRep = JSON.parse(fs.readFileSync(path.join(floorOut, 'floor-report.json'), 'utf8'));
  assert.equal(floorRep.floorPass, true);
  assert.equal(floorRep.slopCriticalCount, 0);
  assert.equal(floorRep.motionMode, 'quiet-editorial-scroll-verified');
  assert.ok(floorRep.rMotion >= 80, `expected rMotion >= 80, got ${floorRep.rMotion}`);
});

test('decompile-motion extracts fixed-chrome-center-reel archetype, top ticker, and infinite-scroll DNA from local HTML', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-v07-motion-decompile-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const refHtml = path.join(root, 'candela-like.html');
  const plates = Array.from({ length: 16 }, (_, i) => {
    const h = i % 2 === 0 ? 420 : 280;
    return `<figure><img src="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='360' height='${h}'><rect width='360' height='${h}' fill='%23D9E0E0'/></svg>" alt="Plate ${(i % 8) + 1}" /></figure>`;
  }).join('');

  fs.writeFileSync(
    refHtml,
    `<!doctype html><html><head><meta charset="utf-8" /><style>
      body { margin:0; background:#fbfaf8; color:#121211; font-family:Georgia,serif; }
      .chrome { position:fixed; inset:0; pointer-events:none; z-index:10; }
      @keyframes pasar { 0% { transform: translate3d(0,0,0); } 100% { transform: translate3d(-50%,0,0); } }
      .marq { position:fixed; top:5px; left:0; right:0; overflow:hidden; margin:0; }
      .tira { display:inline-block; white-space:nowrap; animation:pasar 24s linear infinite; }
      nav { position:fixed; top:50%; left:2.1%; right:2.1%; display:flex; justify-content:space-between; }
      h1 { position:fixed; bottom:24px; left:2.1%; margin:0; font-size:48px; }
      #col { width:34%; margin:0 auto; padding-top:40px; display:flex; flex-direction:column; gap:12px; }
      figure { margin:0; }
      img { width:100%; display:block; }
    </style></head><body>
      <div class="chrome">
        <p class="marq"><span class="tira">Editorial reference continuous top marquee · Editorial reference continuous top marquee</span></p>
        <nav><span>Info · Services · Clients</span><span>hello@studio.test</span></nav>
        <h1><span>S</span><span>t</span><span>u</span><span>d</span><span>i</span><span>o</span><span>.</span></h1>
      </div>
      <div id="col">${plates}</div>
    </body></html>`
  );

  const outDir = path.join(root, 'motion-out');
  await exec(process.execPath, [cli, '--decompile-motion', '--url', refHtml, '--size', '1280x800', '--out', outDir], { timeout: 45000 });

  const mb = JSON.parse(fs.readFileSync(path.join(outDir, 'motion-blueprint.json'), 'utf8'));
  assert.equal(mb.schemaVersion, 'designflow-motion-blueprint-v1');
  assert.equal(mb.scrollArchetype, 'fixed-chrome-center-reel');
  assert.equal(mb.recommendedIdleLoopPolicy, 'ticker-only');
  assert.equal(mb.topTicker.hasTopTicker, true);
  assert.equal(mb.topTicker.transparentOverlay, true);
  assert.equal(mb.fixedChrome.fixedNav, true);
  assert.equal(mb.fixedChrome.fixedWordmark, true);
  assert.equal(mb.scrollingMedia.isCenteredSingleColumn, true);
  assert.equal(mb.scrollingMedia.hasInfiniteScrollLoop, true);
  assert.equal(mb.hasTypewriterIntro, true);
  assert.ok(fs.existsSync(mb.sheetPath), 'motion-decompile-sheet.png must exist');
});

test('story-blueprint --motion-blueprint inherits scrollArchetype and audit-scroll passes fixed-chrome-center-reel cleanly', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-v07-reel-audit-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const mbPath = path.join(root, 'motion-blueprint.json');
  fs.writeFileSync(
    mbPath,
    JSON.stringify({
      schemaVersion: 'designflow-motion-blueprint-v1',
      scrollArchetype: 'fixed-chrome-center-reel',
      recommendedIdleLoopPolicy: 'ticker-only',
      fixedChrome: { fixedNav: true, fixedWordmark: true, fixedTopTicker: true, fixedBottomColophon: true },
      scrollingMedia: { hasInfiniteScrollLoop: true },
    })
  );

  const storyOut = path.join(root, 'story');
  await exec(
    process.execPath,
    [
      cli,
      '--story-blueprint',
      '--intent', 'Fixed chrome center reel test',
      '--claims', 'Hero anchor,Extraction reel,Thermal core,Closing allocation',
      '--plumb-lines', '2.1,34.3,66.7',
      '--motion-blueprint', mbPath,
      '--strict',
      '--out', storyOut,
    ],
    { timeout: 30000 }
  );

  const storyBp = JSON.parse(fs.readFileSync(path.join(storyOut, 'story-blueprint.json'), 'utf8'));
  assert.equal(storyBp.motionContract.scrollArchetype, 'fixed-chrome-center-reel');
  assert.equal(storyBp.motionContract.idleLoopPolicy, 'ticker-only');
  assert.equal(storyBp.motionContract.hasInfiniteScrollLoop, true);

  const reelHtml = path.join(root, 'reel.html');
  fs.writeFileSync(
    reelHtml,
    `<!doctype html><html><head><meta charset="utf-8" /><style>
      :root { --plumb-l: 2.1%; --plumb-m1: 34.3%; --plumb-m2: 66.7%; }
      body { margin:0; background:#F6F5F3; color:#121211; font-family:Georgia,serif; }
      @keyframes tickerGlide { 0% { transform:translate3d(0,0,0); } 100% { transform:translate3d(-50%,0,0); } }
      .ticker-track { display:inline-block; white-space:nowrap; animation:tickerGlide 28s linear infinite; }
      section { padding:48px 2.1%; }
      .b1 { min-height:760px; } .b2 { min-height:920px; } .b3 { min-height:600px; }
      .col-center { margin-left:32.2%; width:33.3%; }
      img { width:100%; height:260px; display:block; background:#D9E0E0; }
      @media (prefers-reduced-motion: reduce) { .ticker-track, img { animation:none !important; } }
    </style></head><body data-scroll-archetype="fixed-chrome-center-reel">
      <div style="overflow:hidden;"><span class="ticker-track" data-motion-role="ticker">REEL TICKER · REEL TICKER</span></div>
      <section class="b1" id="hero"><h1>Hero</h1><div class="col-center"><img alt="Cut 1" /></div></section>
      <section class="b2" id="reel"><h2>Reel</h2><div class="col-center"><img alt="Cut 2" /></div></section>
      <section class="b3" id="close"><h2>Closing</h2><div class="col-center"><img alt="Cut 3" /></div></section>
    </body></html>`
  );

  const auditOut = path.join(root, 'audit');
  await exec(
    process.execPath,
    [cli, '--audit-scroll', '--html', reelHtml, '--steps', '4', '--size', '1440x810', '--story-blueprint', path.join(storyOut, 'story-blueprint.json'), '--strict', '--out', auditOut],
    { timeout: 75000 }
  );
  const auditRep = JSON.parse(fs.readFileSync(path.join(auditOut, 'scroll-audit.json'), 'utf8'));
  assert.equal(auditRep.scrollPass, true);
  assert.equal(auditRep.rScrollCraft, 100);
  assert.equal(auditRep.motionContractAudit.motionContractPass, true);
});

test('audit-craft catches typography/CJK/writing/icon/token defects and passes crafted tokenized page with Top-2 hypotheses', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-v08-craft-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const badDir = path.join(root, 'bad-craft');
  fs.mkdirSync(badDir, { recursive: true });
  fs.writeFileSync(
    path.join(badDir, 'index.html'),
    `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
      body { margin:0; padding:13px; background:#fefefe; color:#111111; font-family:Arial, sans-serif; font-size:16px; }
      header { background:#fafafa; border-bottom:1px solid #dddddd; padding:11px; }
      h1 { font-family:Georgia, serif; font-size:18px; color:#222222; }
      p.wide { font-family:Verdana, sans-serif; width:1240px; line-height:1.1; color:#333333; background:#f5f5f5; }
      .mono-note { font-family:"Times New Roman", serif; color:#444444; background:#eeeeee; }
      .pri { background:#1b73e8; color:#ffffff; border:1px solid #1558b0; padding:8px 14px; }
      .sec { background:#f0f0f0; color:#222222; border:1px solid #cccccc; }
    </style></head><body>
      <header>
        <button class="pri">확인</button>
        <button class="sec">OK</button>
        <button class="icon-btn"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="1"><circle cx="12" cy="12" r="9"/></svg></button>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="1.5"><path d="M4 12h16"/></svg>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="3"><path d="M12 4v16"/></svg>
      </header>
      <main>
        <h1>TODO: 실제 페이지 제목</h1>
        <p class="wide">한글 본문 문장이 단어 중간에서 잘리지 않도록 유지되어야 하는데 긴 줄과 좁은 행간이 동시에 존재하며 Lorem ipsum 더미 텍스트까지 노출되어 있습니다.</p>
        <p class="mono-note">두번째 한글 문단에서도 keep-all 설정 없이 기본 줄바꿈이 적용되어 가독성이 떨어집니다.</p>
        <table><tbody>
          <tr><td class="num">12,450,000원</td><td class="num">9,820,000원</td><td class="num">1,250,000원</td><td class="num">840,000원</td></tr>
        </tbody></table>
      </main>
    </body></html>`
  );

  const badOut = path.join(root, 'bad-craft-out');
  await exec(process.execPath, [cli, '--audit-craft', '--target', badDir, '--profile', 'task-tool', '--out', badOut], { timeout: 45000 });
  const badRep = JSON.parse(fs.readFileSync(path.join(badOut, 'craft-audit.json'), 'utf8'));
  assert.equal(badRep.craftPass, false);
  assert.equal(badRep.redesignBrief.hypotheses.length, 2);
  assert.ok(badRep.redesignBrief.verificationTask.length > 10);
  const badCodes = badRep.violations.map((v) => v.code);
  assert.ok(badCodes.includes('TYPO_FONT_CHAOS'), `got ${badCodes}`);
  assert.ok(badCodes.includes('TYPO_CJK_MISSING_KEEP_ALL'), `got ${badCodes}`);
  assert.ok(badCodes.includes('TYPO_MEASURE_TOO_WIDE'), `got ${badCodes}`);
  assert.ok(badCodes.includes('TYPO_TIGHT_LINE_HEIGHT'), `got ${badCodes}`);
  assert.ok(badCodes.includes('TYPO_MISSING_TABULAR_NUMS'), `got ${badCodes}`);
  assert.ok(badCodes.includes('WRITING_VAGUE_CTA_LABEL'), `got ${badCodes}`);
  assert.ok(badCodes.includes('WRITING_PLACEHOLDER_LEAK'), `got ${badCodes}`);
  assert.ok(badCodes.includes('ICON_UNLABELED_BUTTON'), `got ${badCodes}`);
  assert.ok(badCodes.includes('ICON_STROKE_INCONSISTENCY'), `got ${badCodes}`);
  assert.ok(badCodes.includes('SYSTEM_ZERO_DESIGN_TOKENS'), `got ${badCodes}`);
  assert.ok(fs.existsSync(badRep.paths.sheetPath));

  const goodDir = path.join(root, 'good-craft');
  fs.mkdirSync(goodDir, { recursive: true });
  fs.writeFileSync(
    path.join(goodDir, 'index.html'),
    `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
      :root { --bg: #faf8f5; --surface: #ffffff; --ink: #1a1917; --accent: #b45309; --space-1: 8px; --space-2: 16px; --space-3: 24px; --radius-sm: 8px; }
      body { margin:0; padding:var(--space-3); background:var(--bg); color:var(--ink); font-family:"Segoe UI", sans-serif; font-size:16px; line-height:1.55; word-break:keep-all; }
      header { display:flex; align-items:center; gap:var(--space-2); padding:var(--space-2); background:var(--surface); border-radius:var(--radius-sm); }
      main { padding:var(--space-3); background:var(--surface); margin-top:var(--space-2); }
      h1 { font-family:Georgia, serif; font-size:36px; line-height:1.2; margin:0 0 var(--space-2); }
      p { max-width:54ch; line-height:1.6; margin:0 0 var(--space-2); }
      .num { font-variant-numeric: tabular-nums; padding:var(--space-1) var(--space-2); }
      .pri { background:var(--accent); color:var(--surface); border:0; padding:12px 16px; border-radius:var(--radius-sm); }
      .icon-btn { background:transparent; border:1px solid var(--ink); padding:8px; color:var(--ink); }
    </style></head><body>
      <header>
        <button type="button" class="pri">거래 저장</button>
        <button type="button" class="icon-btn" aria-label="필터 열기"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 6h16M7 12h10M10 18h4"/></svg></button>
        <button type="button" class="icon-btn" aria-label="새로고침"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 12a8 8 0 1 0 3-6"/></svg></button>
        <button type="button" class="icon-btn" aria-label="설정"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="4"/></svg></button>
      </header>
      <main>
        <h1>포트폴리오 자산 현황</h1>
        <p>한글 조판 규칙과 줄 길이 제한이 지켜진 본문은 데스크톱과 모바일 모두에서 시선을 잃지 않고 읽힙니다.</p>
        <p>모든 수치와 테이블 열은 고정폭 숫자 옵션을 통해 세로 정렬이 유지됩니다.</p>
        <table><tbody>
          <tr><td class="num">12,450,000원</td><td class="num">9,820,000원</td><td class="num">1,250,000원</td><td class="num">840,000원</td></tr>
        </tbody></table>
      </main>
    </body></html>`
  );

  const goodOut = path.join(root, 'good-craft-out');
  await exec(process.execPath, [cli, '--audit-craft', '--target', goodDir, '--profile', 'task-tool', '--strict', '--out', goodOut], { timeout: 45000 });
  const goodRep = JSON.parse(fs.readFileSync(path.join(goodOut, 'craft-audit.json'), 'utf8'));
  assert.equal(goodRep.craftPass, true);
  assert.ok(goodRep.rCraft >= 85, `expected rCraft >= 85, got ${goodRep.rCraft}`);
  assert.equal(goodRep.redesignBrief.hypotheses.length, 0);
});

test('audit-interaction verifies hover IxD, modal Escape/focus-trap/restore, edge states, and mobile 44px ergonomics', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-v08-ix-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const badDir = path.join(root, 'bad-ix');
  fs.mkdirSync(badDir, { recursive: true });
  fs.writeFileSync(
    path.join(badDir, 'index.html'),
    `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><style>
      body { margin:0; font-family:sans-serif; }
      .wide-box { width:520px; height:40px; background:#eee; }
      button { background:#111; color:#fff; border:0; height:28px; padding:2px 8px; outline:none; }
      .modal { display:none; position:fixed; inset:20% 25%; background:#fff; border:1px solid #000; padding:16px; }
      .modal.open { display:block; }
    </style></head><body>
      <div class="toolbar">
        <button id="openBtn" data-open-dialog="dlg">열기</button>
        <button id="b2">보조1</button>
        <button id="b3">보조2</button>
        <button id="b4">보조3</button>
      </div>
      <div class="wide-box">520px overflow block</div>
      <div class="modal" id="dlg" role="dialog">
        <input id="in1" placeholder="값 입력" />
        <button id="saveBtn">저장</button>
      </div>
      <script>
        document.getElementById('openBtn').addEventListener('click', () => {
          document.getElementById('dlg').classList.add('open');
          document.getElementById('in1').focus();
        });
      </script>
    </body></html>`
  );

  const badOut = path.join(root, 'bad-ix-out');
  await exec(process.execPath, [cli, '--audit-interaction', '--target', badDir, '--profile', 'task-tool', '--out', badOut], { timeout: 60000 });
  const badRep = JSON.parse(fs.readFileSync(path.join(badOut, 'interaction-audit.json'), 'utf8'));
  assert.equal(badRep.interactionPass, false);
  assert.equal(badRep.redesignBrief.hypotheses.length, 2);
  const badCodes = badRep.violations.map((v) => v.code);
  assert.ok(badCodes.includes('IXD_ZERO_HOVER_AFFORDANCE'), `got ${badCodes}`);
  assert.ok(badCodes.includes('A11Y_KEYBOARD_FOCUS_BROKEN'), `got ${badCodes}`);
  assert.ok(badCodes.includes('A11Y_MODAL_NO_ESCAPE_CLOSE'), `got ${badCodes}`);
  assert.ok(badCodes.includes('STATE_ZERO_EDGE_STATES'), `got ${badCodes}`);
  assert.ok(badCodes.includes('MOBILE_HORIZONTAL_OVERFLOW'), `got ${badCodes}`);
  assert.ok(badCodes.includes('MOBILE_TOUCH_TARGET_LT_44'), `got ${badCodes}`);

  const goodDir = path.join(root, 'good-ix');
  fs.mkdirSync(goodDir, { recursive: true });
  fs.writeFileSync(
    path.join(goodDir, 'index.html'),
    `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><style>
      :root { --bg:#fff; --ink:#111; --accent:#2454dc; }
      * { box-sizing:border-box; }
      body { margin:0; padding:16px 16px 84px; background:var(--bg); color:var(--ink); font-family:"Segoe UI", sans-serif; }
      main { max-width:960px; margin:0 auto; }
      .row { display:flex; flex-wrap:wrap; gap:10px; align-items:center; margin-top:16px; }
      button, a.nav-item { min-height:44px; min-width:44px; padding:10px 16px; border:1px solid #d1d5db; background:#fff; color:#111; border-radius:8px; cursor:pointer; transition:background-color 150ms ease, color 150ms ease, border-color 150ms ease; text-decoration:none; display:inline-flex; align-items:center; }
      button:hover, a.nav-item:hover { background:#f3f4f6; border-color:#111; }
      button.pri { background:var(--accent); color:#fff; border-color:var(--accent); }
      button.pri:hover { background:#1d4ed8; }
      button:focus-visible, a:focus-visible, input:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
      [role="dialog"] { display:none; position:fixed; inset:15% 20%; background:#fff; border:1px solid #111; padding:20px; z-index:20; }
      [role="dialog"].open { display:block; }
      .state-panel { margin-top:16px; padding:16px; border:1px solid #e5e7eb; }
      .mobile-tabbar { position:fixed; left:0; right:0; bottom:0; background:#fff; border-top:1px solid #e5e7eb; display:flex; justify-content:space-around; padding:8px 12px; }
    </style></head><body>
      <main>
        <h1>자산 원장 워크스페이스</h1>
        <div class="row">
          <button type="button" id="openModalBtn" class="pri" data-open-dialog="addDialog">거래 기록 추가</button>
          <button type="button" id="filterAll">전체 보기</button>
          <span class="delta positive">+3.2% 상승</span>
        </div>
        <section id="statePanel" class="state-panel" data-state="default">정상 보유 종목 5건이 표시됩니다.</section>
        <div role="status" aria-live="polite" id="liveToast">준비 완료</div>
      </main>
      <nav class="mobile-tabbar" data-mobile-dock>
        <a href="#a" class="nav-item">개요</a>
        <a href="#b" class="nav-item">자산</a>
      </nav>
      <div id="addDialog" role="dialog" aria-modal="true" aria-labelledby="dlgTitle">
        <h2 id="dlgTitle">새 거래 기록</h2>
        <input id="dlgInput" type="text" placeholder="종목명" />
        <div class="row">
          <button type="button" id="dlgSave" class="pri">저장 완료</button>
          <button type="button" id="dlgClose">닫기</button>
        </div>
      </div>
      <script>
        const openBtn = document.getElementById('openModalBtn');
        const dlg = document.getElementById('addDialog');
        const dlgInput = document.getElementById('dlgInput');
        const dlgClose = document.getElementById('dlgClose');
        function closeDialog() {
          dlg.classList.remove('open');
          openBtn.focus();
        }
        openBtn.addEventListener('click', () => {
          dlg.classList.add('open');
          dlgInput.focus();
        });
        dlgClose.addEventListener('click', closeDialog);
        dlg.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            closeDialog();
            return;
          }
          if (e.key === 'Tab') {
            const items = Array.from(dlg.querySelectorAll('input, button'));
            const idx = items.indexOf(document.activeElement);
            e.preventDefault();
            const next = e.shiftKey ? (idx <= 0 ? items.length - 1 : idx - 1) : ((idx + 1) % items.length);
            items[next].focus();
          }
        });
        window.__designflowSetState = (st) => {
          const panel = document.getElementById('statePanel');
          panel.setAttribute('data-state', st);
          if (st === 'empty') panel.innerHTML = '<div class="empty-state">등록된 거래가 없습니다. <button type="button">첫 거래 추가</button></div>';
          else if (st === 'loading') panel.innerHTML = '<div class="loading-state skeleton" aria-busy="true">거래 내역을 불러오는 중입니다...</div>';
          else if (st === 'error') panel.innerHTML = '<div class="error-state" role="alert">연결에 실패했습니다. <button type="button">다시 시도</button></div>';
          else panel.textContent = '정상 보유 종목 5건이 표시됩니다.';
        };
      </script>
    </body></html>`
  );

  const goodOut = path.join(root, 'good-ix-out');
  await exec(process.execPath, [cli, '--audit-interaction', '--target', goodDir, '--profile', 'task-tool', '--strict', '--out', goodOut], { timeout: 60000 });
  const goodRep = JSON.parse(fs.readFileSync(path.join(goodOut, 'interaction-audit.json'), 'utf8'));
  assert.equal(goodRep.interactionPass, true);
  assert.ok(goodRep.rInteraction >= 85, `expected rInteraction >= 85, got ${goodRep.rInteraction}`);
  assert.equal(goodRep.a11y.dialogAudit.opened, true);
  assert.equal(goodRep.a11y.dialogAudit.focusEscapedDialog, false);
  assert.equal(goodRep.a11y.dialogAudit.escapeClosedDialog, true);
  assert.equal(goodRep.a11y.dialogAudit.focusRestoredToTrigger, true);
  assert.equal(goodRep.stateDesign.capturedStates.length, 3);
  assert.ok(fs.existsSync(path.join(goodOut, 'state-empty.png')));
  assert.ok(fs.existsSync(path.join(goodOut, 'state-loading.png')));
  assert.ok(fs.existsSync(path.join(goodOut, 'state-error.png')));
});

test('v0.8.1 calibration: fluid clamp spacing + optical size-matched SVG strokes + external CSP JS state hooks', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-v081-cal-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  // 1. Fluid narrative-funnel editorial page: clamp()/vw/% Plumb-Line spacing + 36px hero arrow (3.4) & 14px micro arrows (1.35)
  const fluidDir = path.join(root, 'fluid-editorial');
  fs.mkdirSync(fluidDir, { recursive: true });
  fs.writeFileSync(
    path.join(fluidDir, 'index.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8" /><style>
      :root { --bg:#ffffff; --ink:#0c0d0c; --accent:#e84a1b; --plumb-l:2.06%; --plumb-r:2.06%; }
      body { margin:0; background:var(--bg); color:var(--ink); font-family:"Segoe UI",sans-serif; font-size:16px; line-height:1.55; }
      header { padding: clamp(20px, 1.79vw, 34px) var(--plumb-r) clamp(24px, 3.3vw, 56px) var(--plumb-l); }
      section { padding: clamp(44px, 5.96vw, 96px) var(--plumb-r) clamp(32px, 2.5vw, 46px) var(--plumb-l); }
      main { padding: clamp(32px, 4vw, 64px) var(--plumb-l); }
      h1 { font-size:48px; margin:0 0 20px; }
      p { max-width:52ch; }
      .cta { display:inline-flex; align-items:center; gap:10px; color:var(--ink); text-decoration:none; }
    </style></head><body>
      <header><a href="#main" class="cta">Reserve Batch 01 <svg width="36" height="28" viewBox="0 0 36 28" fill="none"><path d="M2 14H32M21 3L32 14L21 25" stroke="currentColor" stroke-width="3.4" /></svg></a></header>
      <main id="main">
        <section>
          <h1>Three seconds of wild rain and wind</h1>
          <p>Fluid plumb-line cadence keeps optical alignment across viewport widths while display and micro arrows scale proportionally.</p>
          <a href="#s1" class="cta">Beat 1 <svg width="14" height="12" viewBox="0 0 14 12" fill="none"><path d="M1 6H12M8 2L12 6L8 10" stroke="currentColor" stroke-width="1.35" /></svg></a>
          <a href="#s2" class="cta">Beat 2 <svg width="14" height="12" viewBox="0 0 14 12" fill="none"><path d="M1 6H12M8 2L12 6L8 10" stroke="currentColor" stroke-width="1.35" /></svg></a>
          <a href="#s3" class="cta">Beat 3 <svg width="14" height="12" viewBox="0 0 14 12" fill="none"><path d="M1 6H12M8 2L12 6L8 10" stroke="currentColor" stroke-width="1.35" /></svg></a>
        </section>
      </main>
    </body></html>`
  );

  const fluidOut = path.join(root, 'fluid-out');
  await exec(process.execPath, [cli, '--audit-craft', '--target', fluidDir, '--profile', 'narrative-funnel', '--strict', '--out', fluidOut], { timeout: 45000 });
  const fluidRep = JSON.parse(fs.readFileSync(path.join(fluidOut, 'craft-audit.json'), 'utf8'));
  assert.equal(fluidRep.craftPass, true);
  assert.equal(fluidRep.rCraft, 100);
  assert.equal(fluidRep.designSystem.fluidSpacingExempt, true);

  // 2. Strict-CSP external JS task-tool page: state hooks live ONLY inside external bundle.js
  const extDir = path.join(root, 'external-csp');
  fs.mkdirSync(extDir, { recursive: true });
  fs.writeFileSync(
    path.join(extDir, 'app.css'),
    `:root { --bg:#fff; --ink:#111; --accent:#2454dc; }
     body { margin:0; padding:16px 16px 84px; background:var(--bg); color:var(--ink); font-family:sans-serif; }
     main { max-width:960px; margin:0 auto; }
     button { min-height:44px; min-width:44px; padding:10px 16px; border:1px solid #d1d5db; background:#fff; color:#111; transition:background-color 150ms ease; }
     button:hover { background:#f3f4f6; }
     button.pri { background:var(--accent); color:#fff; border-color:var(--accent); }
     button.pri:hover { background:#1d4ed8; }
     button:focus-visible { outline:2px solid var(--accent); outline-offset:2px; }
     .mobile-tabbar { position:fixed; left:0; right:0; bottom:0; padding:8px; display:flex; gap:8px; }`
  );
  fs.writeFileSync(
    path.join(extDir, 'bundle.js'),
    `function renderStates() {
       return {
         loadingHtml: '<div class="skeleton" aria-busy="true">불러오는 중</div>',
         emptyHtml: '<div class="empty-card">데이터가 없습니다</div>',
         errorHtml: '<div role="alert">불러오지 못했습니다 <button type="button">다시 시도</button></div>',
       };
     }
     window.__renderStates = renderStates;`
  );
  fs.writeFileSync(
    path.join(extDir, 'index.html'),
    `<!doctype html><html lang="ko"><head><meta charset="utf-8" />
      <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'">
      <meta name="viewport" content="width=device-width,initial-scale=1" />
      <link rel="stylesheet" href="app.css" />
    </head><body>
      <main>
        <h1>외부 번들 CSP 테스트</h1>
        <button type="button" class="pri">거래 저장</button>
        <button type="button">새로고침</button>
        <div role="status" aria-live="polite">준비됨</div>
      </main>
      <nav class="mobile-tabbar" data-mobile-dock><button type="button">개요</button><button type="button">설정</button></nav>
      <script src="bundle.js"></script>
    </body></html>`
  );

  const extOut = path.join(root, 'external-out');
  await exec(process.execPath, [cli, '--audit-interaction', '--target', extDir, '--profile', 'task-tool', '--strict', '--out', extOut], { timeout: 60000 });
  const extRep = JSON.parse(fs.readFileSync(path.join(extOut, 'interaction-audit.json'), 'utf8'));
  assert.equal(extRep.interactionPass, true);
  assert.equal(extRep.coveredEdgeStates.length, 3, `expected 3 edge states, got ${extRep.coveredEdgeStates.join(',')}`);
});

test('flow-blueprint and audit-flow verify multi-step task completion, catch dead clicks/missing wayfinding, and pass explicit & auto walkthroughs', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-v09-flow-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const fbOut = path.join(root, 'flow-bp');
  await exec(
    process.execPath,
    [cli, '--flow-blueprint', '--profile', 'task-tool', '--intent', '거래 기록 추가', '--steps', '대시보드,트렌드 전환,거래 모달,입력 및 저장,Esc 복원', '--out', fbOut],
    { timeout: 30000 }
  );
  const fb = JSON.parse(fs.readFileSync(path.join(fbOut, 'flow-blueprint.json'), 'utf8'));
  assert.equal(fb.steps.length, 5);
  assert.equal(fb.exceedsStepBudget, false);
  assert.ok(fs.existsSync(path.join(fbOut, 'flow-blueprint-board.png')));

  // Bad flow: identical flat nav (no wayfinding active state) + dead click button + unclosable dialog
  const badDir = path.join(root, 'bad-flow');
  fs.mkdirSync(badDir, { recursive: true });
  fs.writeFileSync(
    path.join(badDir, 'index.html'),
    `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
      body { margin:0; font-family:sans-serif; }
      header nav { display:flex; gap:12px; padding:12px; }
      header nav a { color:#222; text-decoration:none; }
      #badDlg { display:none; padding:16px; border:1px solid #000; }
      #badDlg.open { display:block; }
    </style></head><body>
      <header><nav><a href="#a">메뉴1</a><a href="#b">메뉴2</a><a href="#c">메뉴3</a></nav></header>
      <main>
        <button id="deadBtn" type="button">아무반응없는버튼</button>
        <button id="openBad" type="button">모달열기</button>
        <div id="badDlg" role="dialog"><p>안 닫히는 모달</p></div>
      </main>
      <script>
        document.getElementById('openBad').addEventListener('click', () => {
          document.getElementById('badDlg').classList.add('open');
        });
      </script>
    </body></html>`
  );
  const badScenario = path.join(root, 'bad-scenario.json');
  fs.writeFileSync(
    badScenario,
    JSON.stringify({
      intent: 'Broken task journey',
      steps: [
        { action: 'click', selector: '#deadBtn', title: 'Dead button click' },
        { action: 'click', selector: '#openBad', title: 'Open unclosable modal' },
        { action: 'key', key: 'Escape', title: 'Try closing modal with Escape' },
        { action: 'click', selector: '#nonexistent', title: 'Missing CTA step', expect: { textIncludes: 'DONE' } },
      ],
    })
  );

  const badOut = path.join(root, 'bad-flow-out');
  await exec(process.execPath, [cli, '--audit-flow', '--target', badDir, '--flow', badScenario, '--profile', 'task-tool', '--out', badOut], { timeout: 60000 });
  const badRep = JSON.parse(fs.readFileSync(path.join(badOut, 'flow-audit.json'), 'utf8'));
  assert.equal(badRep.flowPass, false);
  assert.equal(badRep.redesignBrief.hypotheses.length, 2);
  const badCodes = badRep.violations.map((v) => v.code);
  assert.ok(badCodes.includes('FLOW_MISSING_WAYFINDING_STATE'), `got ${badCodes}`);
  assert.ok(badCodes.includes('FLOW_DEAD_CLICK_STEP'), `got ${badCodes}`);
  assert.ok(badCodes.includes('FLOW_STEP_FAILURE'), `got ${badCodes}`);
  assert.ok(badCodes.includes('FLOW_BROKEN_BACK_RESTORATION'), `got ${badCodes}`);

  // Good flow: active wayfinding tab + multi-step tab switch -> modal open -> type -> save -> Escape restore
  const goodDir = path.join(root, 'good-flow');
  fs.mkdirSync(goodDir, { recursive: true });
  fs.writeFileSync(
    path.join(goodDir, 'index.html'),
    `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
      body { margin:0; padding:16px; font-family:sans-serif; }
      header nav { display:flex; gap:12px; margin-bottom:16px; }
      header nav button { min-height:44px; padding:8px 14px; border:1px solid #d1d5db; background:#fff; }
      header nav button[aria-selected="true"] { background:#2454dc; color:#fff; border-color:#2454dc; font-weight:700; }
      button.pri { min-height:44px; padding:10px 16px; background:#2454dc; color:#fff; border:0; }
      dialog { padding:20px; border:1px solid #111; }
    </style></head><body>
      <header><nav>
        <button type="button" id="tabDash" aria-selected="true">대시보드</button>
        <button type="button" id="tabTrend" aria-selected="false">트렌드</button>
        <button type="button" id="tabCal" aria-selected="false">배당</button>
      </nav></header>
      <main>
        <div id="viewLabel">현재 보기: 대시보드</div>
        <div id="savedList">저장된 종목 없음</div>
        <button type="button" id="openDlg" class="pri">거래 추가</button>
        <dialog id="txDlg"><form id="txForm">
          <input id="symInput" type="text" placeholder="종목" />
          <button type="button" id="saveBtn" class="pri">저장 완료</button>
        </form></dialog>
      </main>
      <script>
        const tabs = ['tabDash', 'tabTrend', 'tabCal'].map((id) => document.getElementById(id));
        tabs.forEach((btn) => btn.addEventListener('click', () => {
          tabs.forEach((t) => t.setAttribute('aria-selected', String(t === btn)));
          document.getElementById('viewLabel').textContent = '현재 보기: ' + btn.textContent;
        }));
        const dlg = document.getElementById('txDlg');
        document.getElementById('openDlg').addEventListener('click', () => dlg.showModal());
        document.getElementById('saveBtn').addEventListener('click', () => {
          document.getElementById('savedList').textContent = '기록 완료: ' + document.getElementById('symInput').value;
        });
      </script>
    </body></html>`
  );
  const goodScenario = path.join(root, 'good-scenario.json');
  fs.writeFileSync(
    goodScenario,
    JSON.stringify({
      intent: '트렌드 전환 후 거래 기록 및 Esc 닫기',
      steps: [
        { action: 'click', selector: '#tabTrend', title: '트렌드 탭 전환', expect: { textIncludes: '현재 보기: 트렌드' } },
        { action: 'click', selector: '#openDlg', title: '거래 추가 모달 열기', expect: { selectorVisible: '#symInput' } },
        { action: 'type', selector: '#symInput', value: 'NVDA', title: '종목 코드 입력' },
        { action: 'click', selector: '#saveBtn', title: '저장 완료 클릭', expect: { textIncludes: '기록 완료: NVDA' } },
        { action: 'key', key: 'Escape', title: 'Esc 닫기 · 문맥 복원' },
      ],
    })
  );

  const goodOut = path.join(root, 'good-flow-out');
  await exec(process.execPath, [cli, '--audit-flow', '--target', goodDir, '--flow', goodScenario, '--profile', 'task-tool', '--strict', '--out', goodOut], { timeout: 60000 });
  const goodRep = JSON.parse(fs.readFileSync(path.join(goodOut, 'flow-audit.json'), 'utf8'));
  assert.equal(goodRep.flowPass, true);
  assert.equal(goodRep.rFlow, 100);
  assert.equal(goodRep.metrics.deadClickCount, 0);
  assert.equal(goodRep.paths.stepShots.length, 5);
});

test('system-blueprint generates 3-tier tokens and audit-system catches destructive CTA/proximity/dark-mode collapse while passing dual-theme system', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-v09-system-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const sbOut = path.join(root, 'sys-bp');
  await exec(process.execPath, [cli, '--system-blueprint', '--accent', '#2454dc', '--polarity', 'dual', '--out', sbOut], { timeout: 30000 });
  const generatedCss = fs.readFileSync(path.join(sbOut, 'system-tokens.css'), 'utf8');
  assert.match(generatedCss, /--p-brand-500/);
  assert.match(generatedCss, /--bg-canvas: var\(--p-neutral-50\)/);
  assert.match(generatedCss, /\[data-theme="dark"\]/);
  assert.match(generatedCss, /\.btn:disabled/);
  assert.ok(fs.existsSync(path.join(sbOut, 'system-blueprint-board.png')));

  // Bad system: primitive leak, zero semantic tokens, destructive looks like primary, no disabled style, proximity failure, unprotected media text, dark collapse
  const badDir = path.join(root, 'bad-sys');
  fs.mkdirSync(badDir, { recursive: true });
  fs.writeFileSync(
    path.join(badDir, 'index.html'),
    `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
      :root { --blue-600:#2563eb; --gray-100:#f3f4f6; --gray-900:#111827; --red-500:#ef4444; }
      body { margin:0; padding:16px; background:var(--gray-100); color:var(--gray-900); font-family:sans-serif; }
      .a { color:var(--gray-900); } .b { background:var(--gray-100); } .c { border-color:var(--blue-600); }
      .d { color:var(--blue-600); } .e { background:var(--blue-600); } .f { outline-color:var(--blue-600); }
      button { padding:10px 16px; background:var(--blue-600); color:#fff; border:0; cursor:pointer; }
      .card-wrap { display:flex; gap:12px; }
      .card { padding:12px; background:#fff; }
      .c1 { border-radius:4px; } .c2 { border-radius:4px; } .c3 { border-radius:20px; }
      .bad-field label { display:block; margin-bottom:20px; }
      .bad-field input { display:block; margin-bottom:2px; padding:8px; }
      .hero-media { position:relative; width:360px; height:180px; }
      .hero-media img { width:360px; height:180px; display:block; background:#ddd; }
      .hero-media h2 { position:absolute; top:20px; left:20px; margin:0; color:#fff; }
      [data-theme="dark"] body { background:#181818; color:#262626; }
    </style></head><body>
      <main>
        <div class="hero-media"><img width="360" height="180" alt="cover" /><h2>사진 위 무방비 흰 글씨</h2></div>
        <div class="bad-field">
          <label for="n1">이름</label><input id="n1" type="text" />
          <label for="n2">금액</label><input id="n2" type="text" />
        </div>
        <div>
          <button type="button">저장</button>
          <button type="button">삭제</button>
        </div>
        <div class="card-wrap"><div class="card c1">1</div><div class="card c2">2</div><div class="card c3">3</div></div>
      </main>
    </body></html>`
  );

  const badOut = path.join(root, 'bad-sys-out');
  await exec(process.execPath, [cli, '--audit-system', '--target', badDir, '--profile', 'task-tool', '--check-dark', '--out', badOut], { timeout: 60000 });
  const badRep = JSON.parse(fs.readFileSync(path.join(badOut, 'system-audit.json'), 'utf8'));
  assert.equal(badRep.systemPass, false);
  assert.equal(badRep.redesignBrief.hypotheses.length, 2);
  const badCodes = badRep.violations.map((v) => v.code);
  assert.ok(badCodes.includes('SYS_NO_SEMANTIC_TOKENS'), `got ${badCodes}`);
  assert.ok(badCodes.includes('SYS_PRIMITIVE_LEAK_TO_COMPONENTS'), `got ${badCodes}`);
  assert.ok(badCodes.includes('SYS_DESTRUCTIVE_LOOKS_LIKE_PRIMARY'), `got ${badCodes}`);
  assert.ok(badCodes.includes('SYS_MISSING_DISABLED_STATE'), `got ${badCodes}`);
  assert.ok(badCodes.includes('SYS_MISSING_INPUT_ERROR_STATE'), `got ${badCodes}`);
  assert.ok(badCodes.includes('SYS_PROXIMITY_LAW_VIOLATION'), `got ${badCodes}`);
  assert.ok(badCodes.includes('SYS_INCONSISTENT_CARD_RADIUS'), `got ${badCodes}`);
  assert.ok(badCodes.includes('ART_TEXT_ON_MEDIA_UNPROTECTED'), `got ${badCodes}`);
  assert.ok(badCodes.includes('SYS_DARK_MODE_CONTRAST_COLLAPSE'), `got ${badCodes}`);

  // Good system: uses generated system-tokens.css directly + scrim-protected hero + consistent cards & proximity
  const goodDir = path.join(root, 'good-sys');
  fs.mkdirSync(goodDir, { recursive: true });
  fs.writeFileSync(path.join(goodDir, 'system-tokens.css'), generatedCss);
  fs.writeFileSync(
    path.join(goodDir, 'index.html'),
    `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><link rel="stylesheet" href="system-tokens.css" /><style>
      body { margin:0; padding:24px; background:var(--bg-canvas); color:var(--ink-primary); font-family:sans-serif; }
      .hero-media { position:relative; width:360px; height:180px; margin-bottom:20px; }
      .hero-media img { width:360px; height:180px; display:block; background:#ddd; }
      .hero-media .scrim { position:absolute; inset:0; background:linear-gradient(180deg, rgba(0,0,0,0.6), rgba(0,0,0,0.8)); padding:20px; color:#fff; }
      .cards { display:grid; grid-template-columns:repeat(3, 1fr); gap:16px; margin-top:16px; }
    </style></head><body>
      <main>
        <div class="hero-media"><img width="360" height="180" alt="cover" /><div class="scrim"><h2>스크림 보호 제목</h2></div></div>
        <div class="field"><label for="g1">종목</label><input id="g1" class="input" type="text" /></div>
        <div class="field"><label for="g2">수량</label><input id="g2" class="input" type="text" /></div>
        <div style="display:flex;gap:12px;">
          <button type="button" class="btn btn-primary">저장</button>
          <button type="button" class="btn">취소</button>
          <button type="button" class="btn btn-danger">삭제</button>
          <button type="button" class="btn btn-primary" disabled>비활성</button>
        </div>
        <div class="cards"><div class="card">카드 1</div><div class="card">카드 2</div><div class="card">카드 3</div></div>
      </main>
    </body></html>`
  );

  const goodOut = path.join(root, 'good-sys-out');
  await exec(process.execPath, [cli, '--audit-system', '--target', goodDir, '--profile', 'task-tool', '--check-dark', '--strict', '--out', goodOut], { timeout: 60000 });
  const goodRep = JSON.parse(fs.readFileSync(path.join(goodOut, 'system-audit.json'), 'utf8'));
  assert.equal(goodRep.systemPass, true);
  assert.equal(goodRep.rSystem, 100);
  assert.equal(goodRep.polarityParity.tested, true);
  assert.ok(goodRep.polarityParity.darkBodyContrast >= 4.5);
});

test('v0.10.0 diverse gallery parsers, picker.html generation, and interactive --pick-refs HTTP selection API', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-v010-picker-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const {
    interleaveCandidates,
    parseCuratedDesignHtml,
    parseSaasLandingPosts,
    serveReferencePicker,
  } = await import(new URL('../scripts/lib/ref-picker.mjs', import.meta.url).href);

  const curatedHtml = `<a href="/sites/s/101/"><img src="https://craftwork-files.b-cdn.net/previews/www.clusia.com_.png?width=800" alt="Screenshot of the Clusia website" /></a>
    <a href="/sites/s/102/"><img src="https://craftwork-files.b-cdn.net/previews/zero.inc_.png?width=800" alt="Screenshot of the Zero website" /></a>`;
  const curated = parseCuratedDesignHtml(curatedHtml, 4);
  assert.equal(curated.length, 2);
  assert.equal(curated[0].title, 'Clusia');
  assert.equal(curated[0].gallery, 'curated.design');
  assert.match(curated[0].imageUrl, /width=1200/);
  assert.equal(curated[0].liveUrl, 'https://www.clusia.com/');

  const saas = parseSaasLandingPosts([
    {
      title: { rendered: 'Mobbin &#8211; Library' },
      link: 'https://saaslandingpage.com/mobbin/',
      content: { rendered: '<p><a href="https://mobbin.com/">Visit</a></p>' },
      _embedded: { 'wp:featuredmedia': [{ source_url: 'https://saaslandingpage.com/wp-content/uploads/mobbin.png' }] },
    },
  ], 4);
  assert.equal(saas.length, 1);
  assert.equal(saas[0].title, 'Mobbin – Library');
  assert.equal(saas[0].gallery, 'saaslandingpage.com');
  assert.equal(saas[0].liveUrl, 'https://mobbin.com/');

  const mixed = interleaveCandidates([
    [{ title: 'A1', imageUrl: 'https://a/1.png', gallery: 'curated.design' }, { title: 'A2', imageUrl: 'https://a/2.png', gallery: 'curated.design' }],
    [{ title: 'B1', imageUrl: 'https://b/1.png', gallery: 'saaslandingpage.com' }],
    [{ title: 'C1', imageUrl: 'https://c/1.png', gallery: 'godly.website' }],
  ], 4);
  assert.deepEqual(mixed.map((x) => x.title), ['A1', 'B1', 'C1', 'A2']);

  // Create 3 local dummy PNGs and harvest with --local -> emits recognition-board.png + picker.html
  const rawRefs = path.join(root, 'raw-refs');
  writePng(path.join(rawRefs, 'alpha.png'), 160, 100, () => [250, 250, 250, 255]);
  writePng(path.join(rawRefs, 'beta.png'), 160, 100, () => [20, 24, 32, 255]);
  writePng(path.join(rawRefs, 'gamma.png'), 160, 100, () => [240, 80, 30, 255]);

  const harvestDir = path.join(root, 'harvest');
  await exec(process.execPath, [cli, '--harvest', '--local', rawRefs, '--count', '3', '--out', harvestDir], { timeout: 30000 });
  assert.ok(fs.existsSync(path.join(harvestDir, 'harvest.json')));
  assert.ok(fs.existsSync(path.join(harvestDir, 'recognition-board.png')));
  assert.ok(fs.existsSync(path.join(harvestDir, 'picker.html')));

  // Exercise interactive picker HTTP API cleanly
  const srv = await serveReferencePicker({ harvestDir, port: 0, wait: false });
  t.after(() => { try { srv.server.closeAllConnections?.(); srv.server.close(); } catch {} });

  const htmlRes = await fetch(srv.url);
  assert.equal(htmlRes.status, 200);
  const htmlBody = await htmlRes.text();
  assert.match(htmlBody, /공간 구도/);
  assert.match(htmlBody, /선택 확정하기/);

  const apiRes = await fetch(`${srv.url}api/harvest`);
  assert.equal(apiRes.status, 200);
  const apiJson = await apiRes.json();
  assert.equal(apiJson.harvest.items.length, 3);

  const imgRes = await fetch(`${srv.url}refs/ref_01.png`);
  assert.equal(imgRes.status, 200);

  const postRes = await fetch(`${srv.url}api/selection`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      spaceRefId: 'ref_01',
      colorRefId: 'ref_02',
      avoidRefIds: ['ref_03'],
      note: '1번 구도, 2번 색감',
    }),
  });
  assert.equal(postRes.status, 200);
  const postJson = await postRes.json();
  assert.equal(postJson.ok, true);

  const savedSelection = JSON.parse(fs.readFileSync(path.join(harvestDir, 'selection.json'), 'utf8'));
  assert.equal(savedSelection.schemaVersion, 'designflow-ref-selection-v1');
  assert.equal(savedSelection.spaceRefId, 'ref_01');
  assert.equal(savedSelection.colorRefId, 'ref_02');
  assert.deepEqual(savedSelection.avoidRefIds, ['ref_03']);
  assert.equal(savedSelection.note, '1번 구도, 2번 색감');
  assert.match(savedSelection.nextCommand, /--decompile --space-ref/);
});

test('v0.10.1 6-gallery diverse parsers, liveUrl extraction, showcase filtering, and /api/more load-more', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-v0101-picker-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const {
    cleanLiveUrl,
    extractLiveUrlFromMinimalDetailHtml,
    extractLiveUrlFromSaasDetailHtml,
    inferLiveUrlFromFilename,
    isShowcaseOrDirectoryCandidate,
    parseDarkDesignHtml,
    parseDeadSimpleSitesHtml,
    parseHttpsterHtml,
    serveReferencePicker,
  } = await import(new URL('../scripts/lib/ref-picker.mjs', import.meta.url).href);

  // 1. parseDarkDesignHtml skips sponsors and cleans URL + supports offset
  const darkHtml = String.raw`{"id":"sp","title":"Billow Sponsor","url":"https://billow.so/?via=dark","slug":"billow","screenshot_url":"https://cdn.test/sponsor-1.jpg"},
    {"id":"d1","title":"Basement","url":"https://basement.studio/?ref=dark.design","slug":"basement-1","screenshot_url":"https://cdn.test/auto-1.webp"},
    {"id":"d2","title":"Railway","url":"https://railway.com/?utm_source=dark","slug":"railway-2","screenshot_url":"https://cdn.test/auto-2.webp"}`;
  const darkAll = parseDarkDesignHtml(darkHtml, 8);
  assert.equal(darkAll.length, 2);
  assert.equal(darkAll[0].title, 'Basement');
  assert.equal(darkAll[0].liveUrl, 'https://basement.studio/');
  assert.equal(darkAll[0].gallery, 'dark.design');
  const darkOffset = parseDarkDesignHtml(darkHtml, 1, { offset: 1 });
  assert.equal(darkOffset.length, 1);
  assert.equal(darkOffset[0].title, 'Railway');

  // 2. parseHttpsterHtml strips ?ref=httpster.net and drops footer.design
  const httpsterHtml = `
    <article class="Preview"><figure><img src="/assets/media/ze/footer.design-01-ZE.webp"/></figure>
      <div class="Preview__meta"><a class="Preview__title" href="/website/footer-design/">Footer Design</a>
      <a class="Preview__ext" href="https://footer.design/?ref=httpster.net">Visit</a></div></article>
    <article class="Preview"><figure><img src="/assets/media/zd/makingsoftware.com-01-Zd.webp"/></figure>
      <div class="Preview__meta"><a class="Preview__title" href="/website/makingsoftware/">Making Software</a>
      <a class="Preview__ext" href="https://www.makingsoftware.com/?ref=httpster.net">Visit</a></div></article>`;
  const httpItems = parseHttpsterHtml(httpsterHtml, 8);
  assert.equal(httpItems.length, 1);
  assert.equal(httpItems[0].title, 'Making Software');
  assert.equal(httpItems[0].liveUrl, 'https://www.makingsoftware.com/');
  assert.equal(httpItems[0].imageUrl, 'https://httpster.net/assets/media/zd/makingsoftware.com-01-Zd.webp');

  // 3. parseDeadSimpleSitesHtml strips ?ref=deadsimplesites and supports offset
  const dssHtml = `
    <a href="https://muirmcneil.com/?ref=deadsimplesites"><img src="https://pub.r2.dev/1.jpg"/><h3>MuirMcNeil</h3></a>
    <a href="https://pavelmacek.me/?ref=deadsimplesites"><img src="https://pub.r2.dev/2.jpg"/><h3>Pavel Macek</h3></a>`;
  const dssItems = parseDeadSimpleSitesHtml(dssHtml, 1, { offset: 1 });
  assert.equal(dssItems.length, 1);
  assert.equal(dssItems[0].title, 'Pavel Macek');
  assert.equal(dssItems[0].liveUrl, 'https://pavelmacek.me/');
  assert.equal(dssItems[0].gallery, 'deadsimplesites.com');

  // 4. inferLiveUrlFromFilename + cleanLiveUrl + detail extractors + showcase filter
  assert.equal(inferLiveUrlFromFilename('https://minimal.gallery/wp-content/uploads/2026/12/candelaoffice.com_.jpg'), 'https://candelaoffice.com/');
  assert.equal(inferLiveUrlFromFilename('https://minimal.gallery/wp-content/uploads/2026/12/blond.cc.jpg'), 'https://blond.cc/');
  assert.equal(inferLiveUrlFromFilename('https://cdn.test/www.clusia.com_.png?width=1200'), 'https://www.clusia.com/');
  assert.equal(inferLiveUrlFromFilename('https://saaslandingpage.com/wp-content/uploads/2025/12/mobbin.png'), null);
  assert.equal(cleanLiveUrl('https://minimal.gallery/candela-office/'), null);

  assert.equal(
    extractLiveUrlFromMinimalDetailHtml('<a href="https://minimal.gallery/">Back</a><a href="https://candelaoffice.com/?ref=minimal.gallery">Visit</a>'),
    'https://candelaoffice.com/'
  );
  assert.equal(
    extractLiveUrlFromSaasDetailHtml('<a href="https://saasinterface.com/?utm_source=slp">Ad</a><a href="https://corridoradvisors.com/">Visit</a>'),
    'https://corridoradvisors.com/'
  );

  assert.equal(isShowcaseOrDirectoryCandidate({ title: 'Mobbin', liveUrl: 'https://mobbin.com/' }), true);
  assert.equal(isShowcaseOrDirectoryCandidate({ title: 'Footer.design', liveUrl: 'https://footer.design/' }), true);
  assert.equal(isShowcaseOrDirectoryCandidate({ title: 'Billow Sponsor', liveUrl: 'https://billow.so/' }), true);
  assert.equal(isShowcaseOrDirectoryCandidate({ title: 'Corridor', liveUrl: 'https://corridoradvisors.com/' }), false);
  assert.equal(isShowcaseOrDirectoryCandidate({ title: 'Basement', liveUrl: 'https://basement.studio/' }), false);

  // 5. serveReferencePicker POST /api/more & honest UI labels (실제 사이트 ↗ vs 갤러리 소개 ↗)
  const harvestDir = path.join(root, 'harvest');
  const refsDir = path.join(harvestDir, 'refs');
  fs.mkdirSync(refsDir, { recursive: true });
  writePng(path.join(refsDir, 'ref_01.png'), 120, 80, () => [20, 20, 20, 255]);
  writePng(path.join(refsDir, 'ref_02.png'), 120, 80, () => [240, 240, 240, 255]);
  const extraImg = path.join(refsDir, 'ref_03.png');
  writePng(extraImg, 120, 80, () => [30, 120, 220, 255]);

  fs.writeFileSync(
    path.join(harvestDir, 'harvest.json'),
    JSON.stringify({
      schemaVersion: 'ceiling-harvest-v1',
      domain: 'product',
      source: 'diverse',
      count: 2,
      items: [
        {
          index: 1,
          id: 'ref_01',
          title: 'Basement',
          gallery: 'dark.design',
          sourceUrl: 'https://www.dark.design/',
          liveUrl: 'https://basement.studio/',
          localPath: path.join(refsDir, 'ref_01.png'),
        },
        {
          index: 2,
          id: 'ref_02',
          title: 'Curated Gallery Only',
          gallery: 'curated.design',
          sourceUrl: 'https://www.curated.design/sites/s/1/',
          localPath: path.join(refsDir, 'ref_02.png'),
        },
      ],
    }, null, 2)
  );

  const srv = await serveReferencePicker({
    harvestDir,
    port: 0,
    wait: false,
    onLoadMore: async () => [
      {
        index: 3,
        id: 'ref_03',
        title: 'Making Software',
        gallery: 'httpster.net',
        sourceUrl: 'https://httpster.net/website/makingsoftware/',
        liveUrl: 'https://www.makingsoftware.com/',
        localPath: extraImg,
      },
    ],
  });
  t.after(() => { try { srv.server.closeAllConnections?.(); srv.server.close(); } catch {} });

  const pickerHtml = await (await fetch(srv.url)).text();
  assert.match(pickerHtml, /실제 사이트 ↗/);
  assert.match(pickerHtml, /갤러리 소개 ↗/);
  assert.match(pickerHtml, /다른 시안 더 불러오기/);

  const moreRes = await fetch(`${srv.url}api/more`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ count: 8 }),
  });
  assert.equal(moreRes.status, 200);
  const moreJson = await moreRes.json();
  assert.equal(moreJson.ok, true);
  assert.equal(moreJson.added.length, 1);
  assert.equal(moreJson.harvest.items.length, 3);

  const persisted = JSON.parse(fs.readFileSync(path.join(harvestDir, 'harvest.json'), 'utf8'));
  assert.equal(persisted.items.length, 3);
  assert.equal(persisted.items[2].id, 'ref_03');
});

test('v0.10.2 optical-diff detail-density collapse penalty, external CSS reduced-motion, and floor-gate technical-manual genre calibration', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-v0102-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  // 1. High-detail target PNG (dense grid + isometric cobalt linework) -> targetEdgeDensity >= 0.03
  const targetPng = path.join(root, 'dense-target.png');
  writePng(targetPng, 320, 200, (x, y, w, h) => {
    if (x > w * 0.40 && x < w * 0.92 && y > h * 0.14 && y < h * 0.86) {
      const gx = x % 8 === 0 || y % 8 === 0;
      const diag1 = Math.abs((x - w * 0.66) * 0.55 - (y - h * 0.50)) < 2;
      const diag2 = Math.abs((x - w * 0.66) * 0.55 + (y - h * 0.50)) < 2;
      const rings = Math.abs(Math.hypot(x - w * 0.66, (y - h * 0.50) * 1.4) % 14 - 7) < 1.2;
      if (diag1 || diag2 || rings) return [30, 64, 255, 255];
      if (gx) return [205, 214, 238, 255];
      return [244, 246, 250, 255];
    }
    return [251, 251, 252, 255];
  });

  const denseSvgLines = Array.from({ length: 16 }, (_, i) => {
    const r = 10 + i * 7;
    return `<ellipse cx="460" cy="300" rx="${r * 1.6}" ry="${r}" fill="none" stroke="#1E40FF" stroke-width="2" />`;
  }).join('');
  const denseGridLines = Array.from({ length: 24 }, (_, i) =>
    `<line x1="${280 + i * 16}" y1="80" x2="${280 + i * 16}" y2="520" stroke="#9EAAD4" stroke-width="1" />`
  ).join('');
  const denseHtml = path.join(root, 'dense.html');
  fs.writeFileSync(
    denseHtml,
    `<!doctype html><html><body style="margin:0;background:#FBFBFC;width:100vw;height:100vh;">
      <svg viewBox="0 0 800 500" style="width:100%;height:100%;display:block;">${denseGridLines}${denseSvgLines}</svg>
    </body></html>`
  );

  const flatHtml = path.join(root, 'flattened.html');
  fs.writeFileSync(
    flatHtml,
    `<!doctype html><html><body style="margin:0;background:#FBFBFC;position:relative;width:100vw;height:100vh;">
      <div style="position:absolute;left:40%;top:14%;width:52%;height:72%;background:#EEF1FA;"></div>
    </body></html>`
  );

  const outDense = path.join(root, 'diff-dense');
  const outFlat = path.join(root, 'diff-flat');
  await exec(process.execPath, [cli, '--optical-diff', '--target', targetPng, '--html', denseHtml, '--out', outDense], { timeout: 30000 });
  await exec(process.execPath, [cli, '--optical-diff', '--target', targetPng, '--html', flatHtml, '--out', outFlat], { timeout: 30000 });

  const repDense = JSON.parse(fs.readFileSync(path.join(outDense, 'optical-diff.json'), 'utf8'));
  const repFlat = JSON.parse(fs.readFileSync(path.join(outFlat, 'optical-diff.json'), 'utf8'));
  assert.ok(repFlat.detailDensity.targetEdgeDensity >= 0.015);
  assert.ok(repFlat.detailDensity.detailRetentionRatio < 0.72);
  assert.ok(repFlat.detailDensity.detailLossPenalty >= 8, `expected detailLossPenalty >= 8, got ${repFlat.detailDensity.detailLossPenalty}`);
  assert.ok(repFlat.corrections.some((c) => /Illustration\/detail density collapsed/i.test(c)));
  assert.ok(repDense.opticalMatchScore >= repFlat.opticalMatchScore + 10, `dense (${repDense.opticalMatchScore}) should clearly outscore flattened (${repFlat.opticalMatchScore})`);

  // 2. External CSS reduced-motion detection in --audit-scroll + technical-manual genre calibration in --floor-gate
  const manualDir = path.join(root, 'manual');
  fs.mkdirSync(manualDir);
  fs.writeFileSync(
    path.join(manualDir, 'style.css'),
    `body { margin:0; background:#FCFCFD; color:#161922; font-family:"Pretendard Variable","Malgun Gothic",serif; word-break:keep-all; }
     main { padding:48px 5%; }
     section { min-height:86vh; margin-bottom:24px; }
     #sec-two { min-height:112vh; }
     h1 { font-size:clamp(36px,4vw,56px); color:#1939B7; margin:0 0 16px; }
     .mono-fig { font-family:Consolas,monospace; font-size:12px; color:#525B6E; letter-spacing:0.06em; }
     p { max-width:54ch; line-height:1.62; font-size:16px; }
     a, button { min-height:44px; padding:8px 16px; display:inline-flex; align-items:center; border:1px solid #1939B7; background:#FCFCFD; color:#1939B7; }
     a:focus-visible, button:focus-visible { outline:2px solid #1939B7; outline-offset:2px; }
     @media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }`
  );
  fs.writeFileSync(
    path.join(manualDir, 'index.html'),
    `<!doctype html><html lang="ko" data-genre="technical-manual"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" />
     <title>Systems Manual Test</title><link rel="stylesheet" href="style.css" /></head><body>
       <main>
         <section id="sec-one">
           <h1>SYSTEMS MANUAL</h1>
           <p>소프트웨어 내부 구조를 전개 도해로 설명하는 기술 매뉴얼 예시입니다.</p>
           <span class="mono-fig">FIG_001</span> <span class="mono-fig">FIG_002</span>
           <span class="mono-fig">1. PIXELS AND COLOR</span> <span class="mono-fig">3.6K WORDS</span>
           <span class="mono-fig">2. FONTS AND VECTORS</span> <span class="mono-fig">2.4K WORDS</span>
           <button type="button">제1장 읽기</button>
         </section>
         <section id="sec-two">
           <h2 class="mono-fig">3. RUNTIME AND MEMORY</h2>
           <p>콜 스택과 마이크로태스크 실행 순서를 상세하게 다룹니다.</p>
           <span class="mono-fig">FIG_003</span> <span class="mono-fig">FIG_004</span>
         </section>
       </main>
     </body></html>`
  );

  const scrollOut = path.join(root, 'scroll-out');
  await exec(process.execPath, [cli, '--audit-scroll', '--html', path.join(manualDir, 'index.html'), '--out', scrollOut], { timeout: 60000 });
  const scrollRep = JSON.parse(fs.readFileSync(path.join(scrollOut, 'scroll-audit.json'), 'utf8'));
  assert.equal(scrollRep.hasReducedMotionSupport, true, 'external CSS prefers-reduced-motion must be detected');

  const floorOut = path.join(root, 'floor-out');
  await exec(process.execPath, [cli, '--floor-gate', '--target-dir', manualDir, '--out', floorOut, '--strict'], { timeout: 60000 });
  const floorRep = JSON.parse(fs.readFileSync(path.join(floorOut, 'floor-report.json'), 'utf8'));
  assert.equal(floorRep.effectiveGenre, 'technical-manual');
  assert.equal(floorRep.floorPass, true);
  assert.ok(floorRep.rDomCraft >= 90, `expected technical-manual rDomCraft >= 90, got ${floorRep.rDomCraft}`);
});

test('v0.10.3: decompile-motion detects centered max-width container & scroll-scrubbed SVG explosion, and audit-scroll credits SVG scroll-scrub', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-v0103-svg-scrub-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const htmlPath = path.join(root, 'scrub-book.html');
  fs.writeFileSync(
    htmlPath,
    `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
      :root { --plumb-l: 16.67%; }
      * { box-sizing: border-box; }
      body { margin: 0; background: #FCFCFD; color: #161922; font-family: Georgia, serif; }
      main { max-width: 1200px; margin: 0 auto; }
      section { min-height: 760px; padding: 48px 0; }
      #beat2 { min-height: 980px; }
      #beat3 { min-height: 660px; }
      h1 { margin: 0 0 16px; font-size: 42px; color: #1E40FF; }
      p { margin: 0 0 14px; font-size: 16px; line-height: 1.6; max-width: 52ch; }
      @media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
    </style></head><body>
      <main>
        <section id="beat1">
          <h1>SYSTEMS BOOK</h1>
          <p>Centered 1200px editorial container with scroll-scrubbed mechanical SVG explosion.</p>
          <svg id="mechSvg" width="600" height="500" viewBox="0 0 600 500">
            <g id="gBase" data-scroll-scrub transform="translate(0, 380)">
              <rect x="180" y="0" width="240" height="70" fill="#FCFCFD" stroke="#1E40FF" stroke-width="1.5" />
            </g>
            <g id="gMid" data-scroll-scrub transform="translate(0, 380)">
              <ellipse cx="300" cy="35" rx="95" ry="30" fill="#8FA5FF" stroke="#1E40FF" stroke-width="1.5" />
            </g>
            <g id="gTop" data-scroll-scrub transform="translate(0, 380)">
              <rect x="180" y="0" width="240" height="70" fill="#FCFCFD" stroke="#1E40FF" stroke-width="1.5" />
            </g>
          </svg>
        </section>
        <section id="beat2"><h2>CHAPTER TWO</h2><p>Exploded geometry settles into reading columns.</p></section>
        <section id="beat3"><h2>CHAPTER THREE</h2><p>Closing specification colophon.</p></section>
      </main>
      <script>
        function updateMech(sy) {
          const p = Math.max(0, Math.min(1, (Number(sy) || 0) / 420));
          const midY = Math.round(380 - p * 120);
          const topY = Math.round(380 - p * 240);
          document.getElementById('gMid').setAttribute('transform', 'translate(0, ' + midY + ')');
          document.getElementById('gTop').setAttribute('transform', 'translate(0, ' + topY + ')');
        }
        window.__ceilingUpdateScrollMotion = (sy) => updateMech(sy);
        window.addEventListener('scroll', () => updateMech(window.scrollY || 0), { passive: true });
      </script>
    </body></html>`
  );

  const motionOut = path.join(root, 'motion-out');
  await exec(process.execPath, [cli, '--decompile-motion', '--url', htmlPath, '--out', motionOut], { timeout: 60000 });
  const mb = JSON.parse(fs.readFileSync(path.join(motionOut, 'motion-blueprint.json'), 'utf8'));
  assert.equal(mb.containerLayout.containerMode, 'centered-max-width');
  assert.ok(mb.containerLayout.maxWidthPx >= 1100 && mb.containerLayout.maxWidthPx <= 1260, `unexpected maxWidthPx=${mb.containerLayout.maxWidthPx}`);
  assert.equal(mb.svgDiagramMotion.hasSvgScrollScrub, true);
  assert.ok(mb.svgDiagramMotion.maxInternalTravelPx >= 80, `expected maxInternalTravelPx >= 80, got ${mb.svgDiagramMotion.maxInternalTravelPx}`);
  assert.equal(mb.scrollArchetype, 'scroll-scrubbed-diagram-flow');

  const scrollOut = path.join(root, 'scroll-out');
  await exec(process.execPath, [cli, '--audit-scroll', '--html', htmlPath, '--steps', '4', '--strict', '--out', scrollOut], { timeout: 60000 });
  const sr = JSON.parse(fs.readFileSync(path.join(scrollOut, 'scroll-audit.json'), 'utf8'));
  assert.equal(sr.scrollPass, true);
  assert.ok(sr.svgScrollScrubCount >= 1, `expected svgScrollScrubCount >= 1, got ${sr.svgScrollScrubCount}`);
  assert.ok(sr.parallaxMediaCount >= 1, `expected parallaxMediaCount >= 1, got ${sr.parallaxMediaCount}`);
  assert.equal(sr.rScrollCraft, 100);
});

test('v0.11.0: extract-trajectory & audit-trajectory catch SVG-substitute + alien SaaS pollution and pass full-flow portfolio rebuild', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-v011-traj-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const photoA = path.join(root, 'photo-a.png');
  const photoB = path.join(root, 'photo-b.png');
  const photoC = path.join(root, 'photo-c.png');
  // High-entropy textured checkerboard/gradient architectural raster plates (naturalWidth >= 800, avgGradient >= 10)
  const texturedFn = (seed) => (x, y, w, h) => {
    const sky = y < h * 0.35;
    const stripe = ((x * 7 + y * 13 + seed * 31) % 37) - 18;
    if (sky) return [Math.max(0, Math.min(255, 165 + stripe)), Math.max(0, Math.min(255, 190 + stripe)), 215, 255];
    const grid = (x % 40 < 3 || y % 30 < 3) ? -55 : 15;
    return [
      Math.max(0, Math.min(255, 95 + stripe + grid + seed * 12)),
      Math.max(0, Math.min(255, 88 + stripe + grid)),
      Math.max(0, Math.min(255, 82 + grid)),
      255,
    ];
  };
  writePng(photoA, 860, 480, texturedFn(1));
  writePng(photoB, 860, 480, texturedFn(2));
  writePng(photoC, 860, 480, texturedFn(3));

  const buildPortfolioHtml = ({ polluted = false } = {}) => `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
    * { box-sizing:border-box; }
    body { margin:0; background:#fff; color:#111; font-family:"Segoe UI",sans-serif; }
    header { position:fixed; top:0; left:0; right:0; height:64px; background:#fff; display:flex; align-items:center; justify-content:space-between; padding:0 35px; z-index:20; }
    main { width:100%; padding-top:64px; }
    #hero { padding:16px 35px 40px; }
    .hero-frame { position:relative; height:520px; overflow:hidden; }
    .hero-photo { width:100%; height:100%; object-fit:cover; display:block; }
    .hero-grid { position:absolute; inset:0; display:grid; grid-template-columns:repeat(6,1fr); gap:14px; transition:opacity 120ms linear; }
    .pillar { background:#00A8C6; height:100%; }
    .pillar.p2 { background:#E31E24; }
    .pillar.p3 { background:#F3C72C; }
    .pillar.p4 { background:#27582A; }
    h1 { font-size:74px; margin:24px 0 0; line-height:1.05; }
    .breather { padding:120px 35px; min-height:620px; }
    .kinetic-word { font-size:48px; font-weight:600; }
    .showcase { padding:40px 35px 80px; }
    .seg-bar { display:flex; height:38px; width:75%; }
    .seg-a { width:45%; background:#00A8C6; } .seg-b { width:25%; background:#5B282A; } .seg-c { width:30%; background:#D47284; }
    .stage-img { width:100%; height:640px; object-fit:cover; display:block; }
    .snake-parallax-container { min-height:1100px; padding:60px 35px; display:grid; grid-template-columns:1fr 1fr; gap:48px; }
    .snake-block { height:320px; background:#C96428; }
    .closing { padding:100px 35px; min-height:680px; }
    .closing img { width:65%; height:440px; object-fit:cover; display:block; }
  </style></head><body>
    <header><span>MONO STUDIO</span><button type="button">Menu</button></header>
    <main>
      <section id="hero" class="pattern-component" data-mask-reveal="rest">
        <div class="hero-frame">
          ${polluted
            ? `<svg width="900" height="520" viewBox="0 0 900 520"><rect width="900" height="520" fill="#DDD"/></svg>`
            : `<img class="hero-photo" src="photo-a.png" alt="Hero pavilion" />`}
          <div class="hero-grid" id="heroGrid"><div class="pillar"></div><div class="pillar p2"></div><div class="pillar p3"></div><div class="pillar p4"></div></div>
        </div>
        <h1>Architecture makes possibility</h1>
      </section>
      <section class="breather">
        <div class="kinetic-word" data-kinetic-word data-words="Culture,Conversations,Action">Conversations</div>
        <p style="font-size:28px;max-width:34ch;">Together everything is possible across civic space.</p>
        ${polluted ? `<div class="stat-row"><div>-42%</div></div><input type="search" placeholder="Filter" /><input type="range" /><table><tr><td>A</td></tr></table>` : ''}
      </section>
      <section class="showcase">
        <div class="seg-bar"><div class="seg-a"></div><div class="seg-b"></div><div class="seg-c"></div></div>
        ${polluted ? `<svg width="900" height="420" viewBox="0 0 900 420"><rect width="900" height="420" fill="#CCC"/></svg>` : `<img class="stage-img" src="photo-b.png" alt="Showcase work" />`}
      </section>
      <section class="snake-parallax-container">
        <div class="snake-block" id="snakeBlock" data-snake-speed="0.08"></div>
        <div style="font-size:42px;">Nothing great is made alone.</div>
      </section>
      <section class="closing">
        ${polluted ? '' : `<img src="photo-c.png" alt="Closing essay" />`}
        <p>Studio perspectives and architectural dialogue.</p>
      </section>
    </main>
    <script>
      window.__ceilingUpdateScrollMotion = (sy) => {
        const y = Number(sy) || 0;
        const hero = document.getElementById('hero');
        const grid = document.getElementById('heroGrid');
        if (!${polluted} && hero && grid) {
          const reveal = y > 90;
          hero.setAttribute('data-mask-reveal', reveal ? 'active' : 'rest');
          grid.style.opacity = reveal ? '0.05' : '1';
        }
        const sb = document.getElementById('snakeBlock');
        if (sb && !${polluted}) {
          sb.style.transform = 'translate3d(0,' + Math.round(-y * 0.05) + 'px,0)';
        }
      };
      window.addEventListener('scroll', () => window.__ceilingUpdateScrollMotion(window.scrollY || 0), { passive: true });
    </script>
  </body></html>`;

  const cleanDir = path.join(root, 'clean');
  const pollutedDir = path.join(root, 'polluted');
  fs.mkdirSync(cleanDir, { recursive: true });
  fs.mkdirSync(pollutedDir, { recursive: true });
  for (const d of [cleanDir, pollutedDir]) {
    fs.copyFileSync(photoA, path.join(d, 'photo-a.png'));
    fs.copyFileSync(photoB, path.join(d, 'photo-b.png'));
    fs.copyFileSync(photoC, path.join(d, 'photo-c.png'));
  }
  fs.writeFileSync(path.join(cleanDir, 'index.html'), buildPortfolioHtml({ polluted: false }));
  fs.writeFileSync(path.join(pollutedDir, 'index.html'), buildPortfolioHtml({ polluted: true }));

  const refOut = path.join(root, 'ref-traj');
  await exec(process.execPath, [cli, '--extract-trajectory', '--url', path.join(cleanDir, 'index.html'), '--samples', '15', '--out', refOut], { timeout: 60000 });
  const refTraj = JSON.parse(fs.readFileSync(path.join(refOut, 'trajectory.json'), 'utf8'));
  assert.match(refTraj.schemaVersion, /^designflow-trajectory-v[12]$/);
  assert.equal(refTraj.materialityProfile.loadedHighResPhotoCount, 3);
  assert.ok(refTraj.materialityProfile.meanPhotoGradient >= 8, `expected textured raster photo gradient >= 8, got ${refTraj.materialityProfile.meanPhotoGradient}`);
  assert.ok(refTraj.phaseTransitions.some((p) => p.type === 'solid-to-media-mask-reveal'));

  const passOut = path.join(root, 'pass-diff');
  await exec(process.execPath, [cli, '--audit-trajectory', '--target', cleanDir, '--reference', path.join(refOut, 'trajectory.json'), '--archetype', 'portfolio-immersion', '--samples', '15', '--strict', '--out', passOut], { timeout: 60000 });
  const passRep = JSON.parse(fs.readFileSync(path.join(passOut, 'trajectory-audit.json'), 'utf8'));
  assert.equal(passRep.trajectoryPass, true);
  assert.ok(fs.existsSync(path.join(passOut, 'trajectory-diff-sheet.png')));

  const failOut = path.join(root, 'fail-diff');
  await assert.rejects(
    () => exec(process.execPath, [cli, '--audit-trajectory', '--target', pollutedDir, '--reference', path.join(refOut, 'trajectory.json'), '--archetype', 'portfolio-immersion', '--samples', '15', '--strict', '--out', failOut], { timeout: 60000 }),
    /TRAJECTORY_MATERIALITY_COLLAPSE|TRAJECTORY_ALIEN_SAAS_WIDGET/
  );
  const failRep = JSON.parse(fs.readFileSync(path.join(failOut, 'trajectory-audit.json'), 'utf8'));
  assert.equal(failRep.trajectoryPass, false);
  const failCodes = new Set(failRep.violations.map((v) => v.code));
  assert.ok(failCodes.has('TRAJECTORY_MATERIALITY_COLLAPSE'), 'SVG substitute must trigger TRAJECTORY_MATERIALITY_COLLAPSE');
  assert.ok(failCodes.has('TRAJECTORY_ALIEN_SAAS_WIDGET'), 'L1 stat-row/input/table must trigger TRAJECTORY_ALIEN_SAAS_WIDGET');
});

test('v0.11.0: audit-flow --archetype portfolio-immersion checks scroll restoration delta and rejects L1 dashboard pollution', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-v011-flow-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const pageDir = path.join(root, 'site');
  fs.mkdirSync(pageDir, { recursive: true });
  fs.writeFileSync(
    path.join(pageDir, 'index.html'),
    `<!doctype html><html lang="ko"><head><meta charset="utf-8" /><style>
      body { margin:0; font-family:"Segoe UI",sans-serif; }
      section { min-height:900px; padding:60px 35px; }
      dialog { border:1px solid #111; padding:32px; width:560px; }
    </style></head><body>
      <main>
        <section><h1>MAMO STUDIO</h1></section>
        <section id="works">
          <h2 class="work-title">Magok Timber Library</h2>
          <button id="openMono" type="button">Read Monograph</button>
        </section>
        <section><h2>Practice</h2></section>
      </main>
      <dialog id="monoDlg">
        <h2>Magok Timber Library Monograph</h2>
        <button id="closeMono" type="button">Back to Archive</button>
      </dialog>
      <script>
        const dlg = document.getElementById('monoDlg');
        document.getElementById('openMono').addEventListener('click', () => dlg.showModal());
        document.getElementById('closeMono').addEventListener('click', () => dlg.close());
      </script>
    </body></html>`
  );

  const flowFile = path.join(root, 'journey.json');
  fs.writeFileSync(
    flowFile,
    JSON.stringify({
      intent: 'Portfolio scroll -> monograph -> Esc exact scroll restoration',
      steps: [
        { action: 'scroll', scrollPct: 0.45, title: 'Scroll to selected work' },
        { action: 'click', selector: '#openMono', title: 'Open work monograph', expect: { selectorVisible: '#monoDlg' } },
        { action: 'key', key: 'Escape', title: 'Dismiss and preserve scrollY' },
      ],
    })
  );

  const outDir = path.join(root, 'flow-out');
  await exec(process.execPath, [cli, '--audit-flow', '--target', pageDir, '--flow', flowFile, '--profile', 'narrative-funnel', '--archetype', 'portfolio-immersion', '--strict', '--out', outDir], { timeout: 45000 });
  const rep = JSON.parse(fs.readFileSync(path.join(outDir, 'flow-audit.json'), 'utf8'));
  assert.equal(rep.flowPass, true);
  assert.equal(rep.metrics.scrollReturnDeltaPx, 0);
  assert.equal(rep.metrics.anchorContinuityPass, true);
});

test('v0.12.0: trajectory-v2 enforces autonomous hero cinema, rolling drum, 2-layer parallax occlusion, full-width typo scale & zero L1 boxed buttons', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-v012-traj2-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const photo1 = path.join(root, 'arch-1.png');
  const photo2 = path.join(root, 'arch-2.png');
  const photo3 = path.join(root, 'arch-3.png');
  const gridTex = (seed) => (x, y, w, h) => {
    const wave = ((x * 5 + y * 9 + seed * 29) % 41) - 20;
    const rib = (x % 32 < 4 || y % 28 < 4) ? -48 : 16;
    return [
      Math.max(0, Math.min(255, 110 + wave + rib + seed * 10)),
      Math.max(0, Math.min(255, 108 + wave + rib)),
      Math.max(0, Math.min(255, 116 + rib)),
      255,
    ];
  };
  writePng(photo1, 860, 520, gridTex(1));
  writePng(photo2, 860, 520, gridTex(2));
  writePng(photo3, 860, 520, gridTex(3));

  const buildV2Html = ({ fake = false } = {}) => `<!doctype html><html lang="en"><head><meta charset="utf-8" /><style>
    * { box-sizing:border-box; }
    body { margin:0; background:#fff; color:#0a0a0a; font-family:"Segoe UI",sans-serif; }
    header { position:sticky; top:0; height:64px; background:#fff; display:flex; align-items:center; justify-content:space-between; padding:0 35px; z-index:40; }
    main, footer { padding:0 35px; }
    #hero { position:relative; height:${fake ? '340px' : '820px'}; overflow:hidden; background:#00a3e0; }
    .hero-cinema-canvas { width:100%; height:100%; display:block; }
    h1 { font-size:${fake ? '48px' : '102px'}; line-height:0.98; margin:28px 0 40px; }
    h2 { font-size:${fake ? '32px' : '80px'}; line-height:1.05; margin:0; }
    .words-clip { ${fake ? '' : 'overflow:hidden; height:86px;'} display:block; }
    .drum-track { display:flex; flex-direction:column; transition:transform 300ms ease; }
    .drum-track span { height:86px; line-height:86px; font-size:80px; }
    .lead-copy { font-size:${fake ? '20px' : '54px'}; line-height:1.15; ${fake ? 'max-width:44ch;' : 'width:100%; max-width:none;'} margin:32px 0 60px; }
    .prose-copy { font-size:${fake ? '16px' : '30px'}; line-height:1.35; }
    .story-band { position:relative; min-height:${fake ? '560px' : '1050px'}; padding:60px 0 120px; }
    .snake-back { ${fake ? 'height:40px; margin-bottom:20px;' : 'position:relative; z-index:1; height:480px; margin-bottom:-220px;'} background:#e1251b; }
    .front-stage { position:relative; z-index:2; height:${fake ? '220px' : '560px'}; width:100%; overflow:hidden; }
    .front-stage img { width:100%; height:100%; object-fit:cover; display:block; }
    .pattern-gap { position:absolute; bottom:0; width:72px; height:48px; background:#ffffff; z-index:4; }
    .editorial-link { background:transparent; border:0; border-bottom:1px solid #737373; padding:12px 0; font-size:30px; color:#737373; cursor:pointer; }
    .boxed-btn { background:#0a0a0a; color:#fff; border:1px solid #0a0a0a; padding:12px 24px; font-size:15px; }
  </style></head><body>
    <header><span>WAM BENCH</span><button type="button" class="editorial-link">Menu</button></header>
    <main>
      <section id="hero">
        ${fake
          ? `<img src="arch-1.png" alt="Static" style="width:100%;height:100%;object-fit:cover;" />`
          : `<canvas id="heroCinemaCanvas" class="hero-cinema-canvas" data-cinema-reel="active" width="1280" height="760"></canvas>`}
      </section>
      <h1>Everything is possible</h1>
      <section class="story-band">
        <h2>Thinking architecture</h2>
        <div class="${fake ? 'static-words' : 'words-clip'}" data-kinetic-drum>
          <div class="drum-track" id="drumTrack">
            <span>Collective</span>${fake ? '' : '<span>Culture</span><span>Civic Space</span><span>Futures</span>'}
          </div>
        </div>
        <p class="lead-copy">As an international multi-disciplinary architecture practice we collaborate with visionary civic leaders across three decades of spatial work.</p>
        ${fake
          ? `<button type="button" class="boxed-btn">Explore Work</button>`
          : `<button type="button" class="editorial-link">Explore our work</button>`}
      </section>
      <section class="story-band">
        <div class="snake-back" data-snake-back data-snake-speed="0.16"></div>
        <figure class="front-stage" ${fake ? '' : 'data-occlusion-front'}>
          <img src="arch-2.png" alt="Timber museum" />
          ${fake ? '' : '<span class="pattern-gap" data-pattern-gap style="left:12%;"></span><span class="pattern-gap" style="right:16%;"></span>'}
        </figure>
        <p class="prose-copy">Great spaces emerge when structure, daylight, and civic life amplify each other across seasons.</p>
      </section>
      <section class="story-band">
        <div class="snake-back" data-snake-back data-snake-speed="0.16" style="background:#0097a9;"></div>
        <figure class="front-stage" ${fake ? '' : 'data-occlusion-front'}>
          <img src="arch-3.png" alt="Canopy hall" />
          ${fake ? '' : '<span class="pattern-gap" data-pattern-gap style="left:22%;"></span><span class="pattern-gap" style="right:10%;"></span>'}
        </figure>
        <p class="prose-copy">Timber and concrete meet light with disciplined restraint and human warmth.</p>
      </section>
    </main>
    <footer><button type="button" class="${fake ? 'boxed-btn' : 'editorial-link'}">Privacy</button></footer>
    <script>
      if (!${fake}) {
        const cvs = document.getElementById('heroCinemaCanvas');
        const ctx = cvs.getContext('2d');
        const drawFrame = (t) => {
          const v = Math.floor((t * 0.12) % 180);
          ctx.fillStyle = 'rgb(' + (20 + v) + ',' + (110 + (v % 80)) + ',190)';
          ctx.fillRect(0, 0, cvs.width, cvs.height);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect((t * 0.08) % 600, 120, 420, 480);
        };
        let f = 0;
        const tick = () => { f += 16; drawFrame(f); requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
        let dIdx = 0;
        setInterval(() => {
          dIdx = (dIdx + 1) % 4;
          document.getElementById('drumTrack').style.transform = 'translateY(-' + (dIdx * 86) + 'px)';
        }, 280);
        window.__ceilingUpdateScrollMotion = (sy) => {
          const y = Number(sy) || 0;
          document.querySelectorAll('[data-snake-back]').forEach((el) => {
            el.style.transform = 'translate3d(0,' + Math.round(y * 0.08) + 'px,0)';
          });
          document.querySelectorAll('[data-occlusion-front]').forEach((el) => {
            el.style.transform = 'translate3d(0,' + Math.round(-y * 0.12) + 'px,0)';
          });
        };
        window.addEventListener('scroll', () => window.__ceilingUpdateScrollMotion(window.scrollY || 0), { passive: true });
      }
    </script>
  </body></html>`;

  const realDir = path.join(root, 'real-v2');
  const fakeDir = path.join(root, 'fake-v2');
  fs.mkdirSync(realDir, { recursive: true });
  fs.mkdirSync(fakeDir, { recursive: true });
  for (const d of [realDir, fakeDir]) {
    fs.copyFileSync(photo1, path.join(d, 'arch-1.png'));
    fs.copyFileSync(photo2, path.join(d, 'arch-2.png'));
    fs.copyFileSync(photo3, path.join(d, 'arch-3.png'));
  }
  fs.writeFileSync(path.join(realDir, 'index.html'), buildV2Html({ fake: false }));
  fs.writeFileSync(path.join(fakeDir, 'index.html'), buildV2Html({ fake: true }));

  const refOut = path.join(root, 'v2-ref');
  await exec(process.execPath, [cli, '--extract-trajectory', '--url', path.join(realDir, 'index.html'), '--samples', '15', '--out', refOut], { timeout: 60000 });
  const refV2 = JSON.parse(fs.readFileSync(path.join(refOut, 'trajectory.json'), 'utf8'));
  assert.equal(refV2.schemaVersion, 'designflow-trajectory-v2');
  assert.equal(refV2.temporalAtRest.heroAutonomousCinema, true);
  assert.equal(refV2.temporalAtRest.verticalRollingDrum, true);
  assert.ok(refV2.spatialLayerTopology.notchedMediaStageCount >= 2);
  assert.ok(refV2.spatialLayerTopology.parallaxOcclusionPairCount >= 2);
  assert.ok(refV2.domTypographyContract.maxFullWidthParagraphPx >= 50);
  assert.equal(refV2.chromeRestraintContract.l1BoxedButtonCount, 0);

  const passOut = path.join(root, 'v2-pass');
  await exec(process.execPath, [cli, '--audit-trajectory', '--target', realDir, '--reference', path.join(refOut, 'trajectory.json'), '--archetype', 'portfolio-immersion', '--samples', '15', '--strict', '--out', passOut], { timeout: 60000 });
  const passRep = JSON.parse(fs.readFileSync(path.join(passOut, 'trajectory-audit.json'), 'utf8'));
  assert.equal(passRep.trajectoryPass, true);

  const failOut = path.join(root, 'v2-fail');
  await assert.rejects(
    () => exec(process.execPath, [cli, '--audit-trajectory', '--target', fakeDir, '--reference', path.join(refOut, 'trajectory.json'), '--archetype', 'portfolio-immersion', '--samples', '15', '--strict', '--out', failOut], { timeout: 60000 }),
    /TRAJECTORY_HERO_STATIC_OR_UNDERSIZED|TRAJECTORY_MISSING_LAYER_OCCLUSION/
  );
  const failRep = JSON.parse(fs.readFileSync(path.join(failOut, 'trajectory-audit.json'), 'utf8'));
  const codes = new Set(failRep.violations.map((v) => v.code));
  assert.ok(codes.has('TRAJECTORY_HERO_STATIC_OR_UNDERSIZED'));
  assert.ok(codes.has('TRAJECTORY_MISSING_LAYER_OCCLUSION'));
  assert.ok(codes.has('TRAJECTORY_TYPO_SCALE_MISMATCH'));
  assert.ok(codes.has('TRAJECTORY_BOXED_BUTTON_POLLUTION'));
});

test('v0.13.0: decompile-live combines REA event/execution forensics with CDP Visual Scene Graph alignment & stencil topology', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'designflow-v013-rea-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const photoPath = path.join(root, 'arch-facade.png');
  writePng(photoPath, 960, 600, (x, y) => {
    const stripe = ((x * 7 + y * 5) % 37) - 18;
    return [90 + stripe, 98 + stripe, 112 + stripe, 255];
  });

  const siteDir = path.join(root, 'site');
  fs.mkdirSync(siteDir, { recursive: true });
  fs.copyFileSync(photoPath, path.join(siteDir, 'arch-facade.png'));
  fs.writeFileSync(
    path.join(siteDir, 'app.js'),
    `(() => {
      const cvs = document.getElementById('heroCvs');
      const ctx = cvs.getContext('2d');
      let t = 0;
      function tickHero() {
        t += 16;
        ctx.fillStyle = 'rgb(' + (30 + (t % 120)) + ',80,140)';
        ctx.fillRect(0, 0, cvs.width, cvs.height);
        requestAnimationFrame(tickHero);
      }
      requestAnimationFrame(tickHero);
      setTimeout(() => {
        document.querySelectorAll('[data-intro-block]').forEach((el) => {
          el.style.opacity = '0';
          el.style.visibility = 'hidden';
        });
      }, 850);

      const swiper = document.getElementById('cardSwiper');
      let dragStart = null;
      swiper.addEventListener('pointerdown', (e) => { dragStart = e.clientX; });
      swiper.addEventListener('pointerup', () => { dragStart = null; });

      document.getElementById('openBtn').addEventListener('click', () => {
        document.getElementById('infoDlg').showModal();
      });

      function onScrollParallax() {
        const y = window.scrollY || 0;
        const back = document.getElementById('monoBack');
        if (back) back.style.transform = 'translate3d(0,' + Math.round(y * 0.25) + 'px,0)';
      }
      window.addEventListener('scroll', onScrollParallax, { passive: true });
    })();\n`,
    'utf8'
  );
  fs.writeFileSync(
    path.join(siteDir, 'index.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8" /><style>
      * { box-sizing:border-box; }
      body { margin:0; background:#ffffff; color:#111111; font-family:"Segoe UI",sans-serif; }
      main { width:100%; }
      #heroStage { position:relative; height:640px; overflow:hidden; }
      #heroCvs { width:100%; height:100%; display:block; }
      .stencil-bar { position:absolute; top:0; bottom:0; width:90px; background:#ffffff; z-index:4; }
      .intro-tile { position:absolute; top:0; bottom:0; left:120px; width:160px; background:#e1251b; z-index:3; transition:opacity 120ms linear; }
      #bandRight { position:relative; min-height:920px; padding:120px 0; }
      #monoBack { position:relative; z-index:1; width:640px; height:360px; margin-bottom:-180px; background:#0097a9; }
      #cardSwiper { position:relative; z-index:2; width:82%; margin-left:18%; height:520px; overflow:hidden; }
      #cardSwiper img { width:100%; height:100%; object-fit:cover; display:block; }
      .quiet-link { background:transparent; border:0; border-bottom:1px solid #595959; padding:8px 0; color:#111; }
    </style></head><body>
      <header style="height:64px;display:flex;justify-content:space-between;align-items:center;padding:0 35px;">
        <span>STUDIO</span><button id="openBtn" type="button" class="quiet-link">Menu</button>
      </header>
      <main>
        <section id="heroStage">
          <canvas id="heroCvs" width="1280" height="640"></canvas>
          <div class="intro-tile" data-intro-block></div>
          <div class="stencil-bar" style="left:300px;"></div>
        </section>
        <section id="bandRight">
          <div id="monoBack"></div>
          <figure id="cardSwiper"><img src="arch-facade.png" alt="Facade photography" /></figure>
        </section>
      </main>
      <dialog id="infoDlg"><p>Archive</p></dialog>
      <script src="app.js"></script>
    </body></html>\n`,
    'utf8'
  );

  const outDir = path.join(root, 'live-decompile-out');
  await exec(process.execPath, [cli, '--decompile-live', '--url', siteDir, '--out', outDir], { timeout: 60000 });

  const bp = JSON.parse(fs.readFileSync(path.join(outDir, 'live-reference-blueprint.json'), 'utf8'));
  assert.equal(bp.schemaVersion, 'designflow-live-decompile-v1');
  assert.equal(bp.reaRuntimeMechanics.reaAvailable, true);
  assert.ok(bp.reaRuntimeMechanics.listenerCount >= 3, `expected >= 3 REA listeners, got ${bp.reaRuntimeMechanics.listenerCount}`);
  const lTypes = new Set(bp.reaRuntimeMechanics.interactiveListeners.map((l) => l.type));
  assert.ok(lTypes.has('pointerdown'), 'must detect pointerdown listener via REA');
  assert.ok(lTypes.has('click'), 'must detect click listener via REA');
  assert.ok(bp.reaRuntimeMechanics.executedFunctionsDuringScroll.length > 0, 'must detect V8 execution during scroll via REA');
  assert.ok(bp.spatialSceneGraph.occlusionAndStencils.cleanUnnotchedPhotoCount >= 1);
  assert.equal(bp.spatialSceneGraph.occlusionAndStencils.notchedPhotoCount, 0);
  assert.ok(bp.spatialSceneGraph.occlusionAndStencils.heroMediaStencilCount >= 1, 'must detect hero bg-canvas stencil');
  assert.ok(bp.spatialSceneGraph.sectionTopology.some((s) => s.alignment === 'right-anchored-asymmetric'), 'must detect right-anchored asymmetric section');
  assert.equal(bp.temporalAtRest.dissolvedBlockCount, 1);
  assert.equal(bp.inferredCapabilities.hasPointerDragCarousel, true);
  assert.equal(bp.inferredCapabilities.hasHeroCanvasOrVideo, true);
  assert.ok(fs.existsSync(path.join(outDir, 'live-decompile-sheet.png')));
});

test('32. v0.14.0 --decompile-live captures fullPageUncutPng and extracts fullPageDesignGrammar across bands', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'v014-fullpage-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const siteDir = path.join(root, 'site');
  fs.mkdirSync(siteDir, { recursive: true });
  writePng(path.join(siteDir, 'cover.png'), 420, 620, () => [90, 40, 40, 255]);

  fs.writeFileSync(
    path.join(siteDir, 'index.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8" /><style>
      body { margin:0; background:#ffffff; color:#182114; font-family:"Georgia", serif; }
      header { background:#415A2F; color:#F8F7EE; padding:24px; }
      nav a { font-family:"Arial", sans-serif; text-transform:uppercase; letter-spacing:2px; color:#F8F7EE; }
      h1 { font-family:"Georgia", serif; font-size:40px; }
      section.s1 { background:#FFFFFF; padding:80px 32px; }
      section.s2 { background:#F4EFE8; padding:72px 32px; }
      footer { background:#000000; color:#FFFFFF; padding:64px 32px; }
      figcaption { text-align:left; }
      figcaption .auth { font-style:italic; }
    </style></head><body>
      <header><nav><a href="#s1">Books</a></nav><h1>Linden House</h1></header>
      <main>
        <section id="s1" class="s1"><div style="max-width:1140px;margin:0 auto;"><h2>New Releases</h2><figure><img src="cover.png" alt="Book cover" /><figcaption><p>Winter Garden</p><p class="auth">Mara Vane</p></figcaption></figure></div></section>
        <section id="s2" class="s2"><div style="max-width:1140px;margin:0 auto;"><h2>Favourites</h2><p>Essential twentieth-century novels and essays rendered with bespoke cloth bindings.</p></div></section>
      </main>
      <footer><p>Linden Colophon</p></footer>
    </body></html>\n`,
    'utf8'
  );

  const outDir = path.join(root, 'live-out');
  await exec(process.execPath, [cli, '--decompile-live', '--url', siteDir, '--out', outDir], { timeout: 60000 });
  const bp = JSON.parse(fs.readFileSync(path.join(outDir, 'live-reference-blueprint.json'), 'utf8'));
  assert.ok(fs.existsSync(bp.paths.fullPageUncutPng), 'fullpage-uncut.png must exist');
  assert.ok(bp.fullPageDesignGrammar, 'fullPageDesignGrammar must be present');
  assert.ok(bp.fullPageDesignGrammar.surfaceProgression.length >= 3, 'must record multiple surface bands');
  assert.ok(bp.fullPageDesignGrammar.whitespacePlan.distinctSurfaceHexes.includes('#415A2F'));
  assert.ok(bp.fullPageDesignGrammar.whitespacePlan.distinctSurfaceHexes.includes('#000000'));
  assert.equal(bp.fullPageDesignGrammar.typographyHierarchy.cardCaptionAlign, 'left');
  assert.equal(bp.fullPageDesignGrammar.typographyHierarchy.hasRomanItalicCaptionPairing, true);
});

test('33. v0.14.0 --system-blueprint inherits fullPageDesignGrammar into topic/font/hierarchy/whitespace CSS tokens', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'v014-sysbp-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const fakeLivePath = path.join(root, 'live-reference-blueprint.json');
  fs.writeFileSync(
    fakeLivePath,
    JSON.stringify({
      fullPageDesignGrammar: {
        surfaceProgression: [
          { index: 1, tag: 'section', selectorHint: 'section#hero', bgHex: '#415A2F', paddingTopPx: 72, paddingBottomPx: 72 },
          { index: 2, tag: 'section', selectorHint: 'section#shelf', bgHex: '#FFFFFF', paddingTopPx: 84, paddingBottomPx: 84 },
          { index: 3, tag: 'footer', selectorHint: 'footer#colophon', bgHex: '#000000', paddingTopPx: 64, paddingBottomPx: 64 },
        ],
        fontPairingPlan: { displayFont: 'Cormorant Garamond', bodyFont: 'Cormorant Garamond', navFont: 'Jost', italicFont: 'Cormorant Garamond' },
        typographyHierarchy: { sectionHeadingAlign: 'center', cardCaptionAlign: 'left', hasRomanItalicCaptionPairing: true, navTextTransform: 'uppercase', navLetterSpacingPx: 2.2, h1Px: 42, h2MedianPx: 22, bodyMedianPx: 18, captionTitlePx: 17, captionSubPx: 16 },
        whitespacePlan: { maxContainerWidthPx: 1140, minSectionPadY: 64, medianSectionPadY: 78, bandCount: 3, distinctSurfaceHexes: ['#415A2F', '#FFFFFF', '#000000'] },
      },
    }),
    'utf8'
  );

  const outDir = path.join(root, 'sys-out');
  await exec(
    process.execPath,
    [cli, '--system-blueprint', '--live-blueprint', fakeLivePath, '--topic', 'Literary Press', '--profile', 'narrative-funnel', '--out', outDir],
    { timeout: 30000 }
  );

  const bp = JSON.parse(fs.readFileSync(path.join(outDir, 'system-blueprint.json'), 'utf8'));
  const css = fs.readFileSync(path.join(outDir, 'system-tokens.css'), 'utf8');
  assert.equal(bp.topic, 'Literary Press');
  assert.equal(bp.typographyPlan.displayFont, 'Cormorant Garamond');
  assert.equal(bp.typographyPlan.uiFont, 'Jost');
  assert.equal(bp.typographyPlan.captionAlign, 'left');
  assert.equal(bp.whitespacePlan.sectionPadY, 78);
  assert.match(css, /--font-display:\s*"Cormorant Garamond"/);
  assert.match(css, /--font-ui:\s*"Jost"/);
  assert.match(css, /--bg-band-1:\s*#415A2F/i);
  assert.match(css, /--bg-band-3:\s*#000000/i);
  assert.match(css, /--section-pad-y:\s*78px/);
});

test('34. v0.14.0 --audit-craft catches half-cropped edge strip images (ASSET_TRUNCATED_EDGE_CROP) and passes full covers', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'v014-crop-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const badDir = path.join(root, 'bad');
  const goodDir = path.join(root, 'good');
  fs.mkdirSync(badDir, { recursive: true });
  fs.mkdirSync(goodDir, { recursive: true });
  writePng(path.join(badDir, 'strip.png'), 1200, 100, () => [80, 90, 75, 255]);
  writePng(path.join(goodDir, 'cover.png'), 420, 620, () => [80, 90, 75, 255]);

  const baseCss = ':root{--bg-c:#ffffff;--ink-c:#182114;} body{margin:0;background:var(--bg-c);color:var(--ink-c);font-family:"Georgia",serif;} section{padding:64px 24px;}';
  fs.writeFileSync(
    path.join(badDir, 'index.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8" /><style>${baseCss}</style></head><body><main><section><h1>Deluxes</h1><figure><img src="strip.png" width="1200" height="100" alt="Clipped strip" /></figure></section></main></body></html>`,
    'utf8'
  );
  fs.writeFileSync(
    path.join(goodDir, 'index.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8" /><style>${baseCss}</style></head><body><main><section><h1>Deluxes</h1><figure><img src="cover.png" width="210" height="310" alt="Full cloth cover" /></figure></section></main></body></html>`,
    'utf8'
  );

  await assert.rejects(
    exec(process.execPath, [cli, '--audit-craft', '--target', badDir, '--profile', 'narrative-funnel', '--strict', '--out', path.join(root, 'out-bad')], { timeout: 40000 })
  );
  const badReport = JSON.parse(fs.readFileSync(path.join(root, 'out-bad', 'craft-audit.json'), 'utf8'));
  assert.ok(badReport.violations.some((v) => v.code === 'ASSET_TRUNCATED_EDGE_CROP'));

  await exec(process.execPath, [cli, '--audit-craft', '--target', goodDir, '--profile', 'narrative-funnel', '--strict', '--out', path.join(root, 'out-good')], { timeout: 40000 });
  const goodReport = JSON.parse(fs.readFileSync(path.join(root, 'out-good', 'craft-audit.json'), 'utf8'));
  assert.equal(goodReport.craftPass, true);
  assert.equal(goodReport.violations.some((v) => v.code === 'ASSET_TRUNCATED_EDGE_CROP'), false);
});

test('35. v0.14.0 --floor-gate does not penalize unboxed book shelves or tracked uppercase nav links', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'v014-floor-cal-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const siteDir = path.join(root, 'site');
  fs.mkdirSync(siteDir, { recursive: true });
  writePng(path.join(siteDir, 'book.png'), 420, 620, () => [140, 45, 45, 255]);

  const figs = [1, 2, 3, 4, 5]
    .map((n) => `<figure style="margin:0;"><img src="book.png" width="180" height="260" alt="Volume ${n}" style="width:100%;height:auto;display:block;" /><figcaption>Title ${n}</figcaption></figure>`)
    .join('');

  fs.writeFileSync(
    path.join(siteDir, 'index.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8" /><style>
      body { margin:0; background:#ffffff; color:#182114; font-family:"Georgia",serif; }
      header { padding:24px; text-align:center; }
      nav { display:flex; flex-wrap:wrap; justify-content:center; gap:16px; }
      nav a { text-transform:uppercase; letter-spacing:2px; font-size:13px; font-family:"Arial",sans-serif; color:#182114; text-decoration:none; min-height:44px; min-width:44px; display:inline-flex; align-items:center; }
      nav a:focus-visible { outline:2px solid #182114; outline-offset:2px; }
      .shelf { max-width:1140px; margin:0 auto; display:grid; grid-template-columns:repeat(5, minmax(0,1fr)); gap:24px; padding:48px 24px; }
      @media (max-width: 768px) { .shelf { grid-template-columns:repeat(2, minmax(0,1fr)); gap:16px; } }
    </style></head><body>
      <header>
        <h1>Press Folio Showcase</h1>
        <nav aria-label="Main">
          <a href="#s1">Authors</a><a href="#s1">Books</a><a href="#s1">Essays</a><a href="#s1">Store</a><a href="#s1">About</a>
        </nav>
      </header>
      <main id="s1"><section class="shelf">${figs}</section></main>
    </body></html>\n`,
    'utf8'
  );

  const outDir = path.join(root, 'floor-out');
  await exec(process.execPath, [cli, '--floor-gate', '--target-dir', siteDir, '--out', outDir, '--strict'], { timeout: 60000 });
  const domReport = JSON.parse(fs.readFileSync(path.join(outDir, 'dom-audit.json'), 'utf8'));
  const codes = (domReport.items[0]?.domIssues || []).map((x) => x.code);
  assert.equal(codes.includes('equal-weight-grid'), false, 'unboxed book shelf must not trigger equal-weight-grid');
  assert.equal(codes.includes('mono-corner-stamp-slop'), false, 'uppercase nav links must not trigger mono-corner-stamp-slop');
});

test('36. v0.15.0 --decompile-live waits out fullscreen splash preloaders and records preloaderAudit', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'v015-preloader-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const siteDir = path.join(root, 'site');
  fs.mkdirSync(siteDir, { recursive: true });
  writePng(path.join(siteDir, 'hero.png'), 640, 360, () => [30, 80, 140, 255]);

  fs.writeFileSync(
    path.join(siteDir, 'index.html'),
    `<!doctype html><html lang="en" class="lenis-stopped"><head><meta charset="utf-8" /><style>
      body { margin:0; background:#ffffff; color:#111111; font-family:sans-serif; }
      .loader { position:fixed; inset:0; z-index:99; background:#000000; color:#ffffff; display:flex; align-items:center; justify-content:center; }
      section { min-height:900px; padding:48px; }
    </style></head><body>
      <div class="loader">LOADING STUDIO...</div>
      <main><section><h1>True Hero Content</h1><img src="hero.png" width="640" height="360" alt="Hero" /></section></main>
      <script>
        setTimeout(() => {
          document.documentElement.classList.remove('lenis-stopped');
          document.querySelector('.loader').style.display = 'none';
        }, 700);
      </script>
    </body></html>\n`,
    'utf8'
  );

  const outDir = path.join(root, 'out');
  await exec(process.execPath, [cli, '--decompile-live', '--url', siteDir, '--out', outDir], { timeout: 60000 });
  const bp = JSON.parse(fs.readFileSync(path.join(outDir, 'live-reference-blueprint.json'), 'utf8'));
  assert.ok(bp.preloaderAudit, 'preloaderAudit must be present');
  assert.equal(bp.preloaderAudit.detectedLoader, true);
  assert.equal(bp.preloaderAudit.cleared, true);
  assert.ok(bp.preloaderAudit.waitedMs >= 400, `expected waitedMs >= 400, got ${bp.preloaderAudit.waitedMs}`);
});

test('37. v0.15.0 --decompile-live detects bidirectional reversibility, velocity inertia, and multi-phase sticky sections', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'v015-bidir-phase-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const siteDir = path.join(root, 'site');
  fs.mkdirSync(siteDir, { recursive: true });
  writePng(path.join(siteDir, 'stage.png'), 900, 600, () => [24, 30, 42, 255]);

  fs.writeFileSync(
    path.join(siteDir, 'index.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8" /><style>
      body { margin:0; background:#ffffff; color:#111111; font-family:sans-serif; }
      nav { position:fixed; top:0; left:0; right:0; padding:16px; color:#111111; z-index:20; }
      body[data-polarity="dark"] nav { color:#ffffff; }
      .hero { height:900px; padding:48px; }
      .hero-media { width:600px; height:360px; display:block; }
      .cluster-band { height:900px; background:#000000; color:#ffffff; padding:48px; }
      .inertia-box { width:160px; height:160px; background:#3b82f6; }
      .glitch-band { position:relative; height:1800px; background:#000000; color:#ffffff; }
      .glitch-sticky { position:sticky; top:0; height:900px; padding:64px; }
      .g-char { display:inline-block; }
      .finaltext { margin-top:40px; font-size:24px; color:#ffffff; }
    </style></head><body data-polarity="light">
      <nav>STUDIO NAV</nav>
      <main>
        <section class="hero"><h1>Hero</h1><img class="hero-media" src="stage.png" width="600" height="360" alt="Stage" /></section>
        <section class="cluster-band"><div class="cluster-item inertia-box">3D Cluster</div></section>
        <section class="glitch-band">
          <div class="glitch-sticky">
            <div><span class="g-char">w</span><span class="g-char">e</span><span class="g-char">a</span><span class="g-char">r</span><span class="g-char">e</span></div>
            <p class="finaltext"></p>
          </div>
        </section>
      </main>
      <script>
        const heroImg = document.querySelector('.hero-media');
        const box = document.querySelector('.inertia-box');
        const chars = Array.from(document.querySelectorAll('.g-char'));
        const finalText = document.querySelector('.finaltext');
        const glitchBand = document.querySelector('.glitch-band');
        let velTimer = null;
        function syncScroll() {
          const sy = window.scrollY || 0;
          document.body.setAttribute('data-polarity', sy >= 850 ? 'dark' : 'light');
          document.body.classList.toggle('has-scrolled', sy >= 200);
          heroImg.style.transform = 'translate3d(0,' + Math.min(80, Math.round(sy * 0.1)) + 'px,0)';
          const gr = glitchBand.getBoundingClientRect();
          const prog = Math.max(0, Math.min(1, -gr.top / Math.max(1, gr.height - window.innerHeight)));
          chars.forEach((c) => {
            c.style.opacity = prog > 0.3 ? '0.05' : '1';
            c.style.transform = prog > 0.3 ? 'translate3d(0,40px,0)' : 'none';
          });
          finalText.textContent = prog > 0.3 ? 'We create brand experiences beyond the ordinary.' : '';
        }
        window.addEventListener('scroll', syncScroll, { passive: true });
        window.addEventListener('wheel', (e) => {
          box.style.transform = 'rotate(' + (e.deltaY > 0 ? 8 : -8) + 'deg) scale(1.04)';
          clearTimeout(velTimer);
          velTimer = setTimeout(() => { box.style.transform = 'rotate(0deg) scale(1)'; }, 140);
        }, { passive: true });
        syncScroll();
      </script>
    </body></html>\n`,
    'utf8'
  );

  const outDir = path.join(root, 'live-out');
  await exec(process.execPath, [cli, '--decompile-live', '--url', siteDir, '--out', outDir], { timeout: 60000 });
  const bp = JSON.parse(fs.readFileSync(path.join(outDir, 'live-reference-blueprint.json'), 'utf8'));
  assert.equal(bp.bidirectionalScroll.reversibilityChecked, true);
  assert.ok(bp.bidirectionalScroll.reversibleLayerCount >= 1, `expected >=1 reversible layer, got ${bp.bidirectionalScroll.reversibleLayerCount}`);
  assert.equal(bp.bidirectionalScroll.topStateRestoredOnUpReturn, true);
  assert.equal(bp.bidirectionalScroll.velocityInertiaDetected, true);
  assert.ok(bp.pinnedSectionCount >= 1, 'expected pinned multi-phase section count >= 1');
  const shifted = bp.sectionPhaseProbes.find((p) => p.hasInternalPhaseShift && p.phaseShots);
  assert.ok(shifted, 'expected multi-phase probe with phaseShots');
  assert.ok(fs.existsSync(shifted.phaseShots.entryPng));
  assert.ok(fs.existsSync(shifted.phaseShots.midPng));
  assert.ok(fs.existsSync(shifted.phaseShots.latePng));
  assert.equal(bp.inferredCapabilities.hasBidirectionalReversibleScroll, true);
  assert.equal(bp.inferredCapabilities.hasMultiPhasePinnedSection, true);
  assert.equal(bp.inferredCapabilities.hasVelocityReactiveInertia, true);
});

test('38. v0.15.0 --audit-scroll catches one-way UP-scroll stuck headings / latched state while passing symmetric pages', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'v015-bidir-audit-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const badDir = path.join(root, 'bad');
  const goodDir = path.join(root, 'good');
  fs.mkdirSync(badDir, { recursive: true });
  fs.mkdirSync(goodDir, { recursive: true });
  writePng(path.join(badDir, 'pic.png'), 640, 360, () => [90, 90, 90, 255]);
  writePng(path.join(goodDir, 'pic.png'), 640, 360, () => [90, 90, 90, 255]);

  const makeHtml = (badMode) => `<!doctype html><html lang="en"><head><meta charset="utf-8" /><style>
    @media (prefers-reduced-motion: reduce) { * { transition:none!important; } }
    body { margin:0; background:#fff; color:#111; font-family:sans-serif; }
    section { padding:64px 18px; min-height:720px; }
    img { width:640px; height:360px; display:block; }
  </style></head><body data-polarity="light">
    <main>
      <section id="s1"><h1>Top Hero</h1><img src="pic.png" width="640" height="360" alt="p1" /></section>
      <section id="s2"><h2>Middle Section Heading</h2><p>Supporting copy aligned on plumb 18px.</p><img src="pic.png" width="640" height="360" alt="p2" /></section>
      <section id="s3"><h2>Bottom Colophon</h2><p>Closing studio note.</p></section>
    </main>
    <script>
      const imgs = Array.from(document.querySelectorAll('img'));
      const h2 = document.querySelector('#s2 h2');
      let prevSy = 0;
      window.__ceilingUpdateScrollMotion = (sy) => {
        imgs.forEach((img, idx) => { img.style.transform = 'translate3d(0,' + Math.round(sy * 0.05 * (idx + 1)) + 'px,0)'; });
        ${
          badMode
            ? `if (sy > 200) { document.body.classList.add('has-scrolled'); document.body.setAttribute('data-polarity', 'dark'); }
               if (sy < prevSy) { h2.style.opacity = '0'; }`
            : `document.body.classList.toggle('has-scrolled', sy >= 200);
               document.body.setAttribute('data-polarity', sy >= 500 ? 'dark' : 'light');
               h2.style.opacity = '1';`
        }
        prevSy = sy;
      };
    </script>
  </body></html>\n`;

  fs.writeFileSync(path.join(badDir, 'index.html'), makeHtml(true), 'utf8');
  fs.writeFileSync(path.join(goodDir, 'index.html'), makeHtml(false), 'utf8');

  const badOut = path.join(root, 'bad-out');
  await assert.rejects(
    exec(process.execPath, [cli, '--audit-scroll', '--html', path.join(badDir, 'index.html'), '--strict', '--out', badOut], { timeout: 60000 })
  );
  const badRep = JSON.parse(fs.readFileSync(path.join(badOut, 'scroll-audit.json'), 'utf8'));
  assert.equal(badRep.bidirectionalAudit.bidirectionalPass, false);
  assert.ok(badRep.bidirectionalAudit.upStuckInvisibleCount >= 1);
  assert.equal(badRep.bidirectionalAudit.topReturnRestored, false);

  const goodOut = path.join(root, 'good-out');
  await exec(process.execPath, [cli, '--audit-scroll', '--html', path.join(goodDir, 'index.html'), '--strict', '--out', goodOut], { timeout: 60000 });
  const goodRep = JSON.parse(fs.readFileSync(path.join(goodOut, 'scroll-audit.json'), 'utf8'));
  assert.equal(goodRep.scrollPass, true);
  assert.equal(goodRep.bidirectionalAudit.bidirectionalPass, true);
  assert.equal(goodRep.bidirectionalAudit.topReturnRestored, true);
  assert.ok(goodRep.bidirectionalAudit.reversibleMediaCount >= 1);
});

test('39. v0.15.0 --audit-scroll enforces single-pin by default and passes multi-pin references when --allow-multi-pin is declared', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'v015-multipin-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const siteDir = path.join(root, 'site');
  fs.mkdirSync(siteDir, { recursive: true });
  writePng(path.join(siteDir, 'frame.png'), 640, 360, () => [40, 40, 60, 255]);

  fs.writeFileSync(
    path.join(siteDir, 'index.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8" /><style>
      @media (prefers-reduced-motion: reduce) { * { transition:none!important; } }
      body { margin:0; background:#000; color:#fff; font-family:sans-serif; }
      .hero { padding:64px 18px; min-height:760px; }
      .pin-sec { height:1300px; position:relative; }
      .pin-stage { position:sticky; top:0; height:810px; padding:48px 18px; }
      img { width:640px; height:360px; display:block; }
    </style></head><body>
      <main>
        <section id="s1" class="hero"><h1>Opening</h1><img src="frame.png" width="640" height="360" alt="f1" /></section>
        <section id="s2" class="pin-sec"><div class="pin-stage"><h2>Pin One</h2><img src="frame.png" width="640" height="360" alt="f2" /></div></section>
        <section id="s3" class="pin-sec"><div class="pin-stage"><h2>Pin Two</h2><img src="frame.png" width="640" height="360" alt="f3" /></div></section>
      </main>
      <script>
        const imgs = Array.from(document.querySelectorAll('img'));
        window.__ceilingUpdateScrollMotion = (sy) => {
          imgs.forEach((img, idx) => { img.style.transform = 'translate3d(0,' + Math.round((sy % 300) * 0.08 * (idx + 1)) + 'px,0)'; });
        };
      </script>
    </body></html>\n`,
    'utf8'
  );

  const disallowOut = path.join(root, 'disallow-out');
  await assert.rejects(
    exec(process.execPath, [cli, '--audit-scroll', '--html', path.join(siteDir, 'index.html'), '--strict', '--out', disallowOut], { timeout: 60000 })
  );
  const disallowRep = JSON.parse(fs.readFileSync(path.join(disallowOut, 'scroll-audit.json'), 'utf8'));
  assert.ok(disallowRep.antiPptAudit.violations.some((v) => v.code === 'PPT_MULTI_SECTION_PIN_TRAP'));

  const allowOut = path.join(root, 'allow-out');
  await exec(process.execPath, [cli, '--audit-scroll', '--html', path.join(siteDir, 'index.html'), '--allow-multi-pin', '--strict', '--out', allowOut], { timeout: 60000 });
  const allowRep = JSON.parse(fs.readFileSync(path.join(allowOut, 'scroll-audit.json'), 'utf8'));
  assert.equal(allowRep.scrollPass, true);
  assert.ok(allowRep.antiPptAudit.pinnedBeatCount >= 2);
});


