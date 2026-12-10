/**
 * OpenGestalt One-Command Epoch Evaluator (--eval-epoch):
 * Runs the complete Epoch evaluation pipeline in a single deterministic invocation:
 *   1) --check-code (static slop + focus-ring + loading/skeleton hygiene)
 *   2) --render (desktop + optional --multi-view mobile PNGs)
 *   3) --audit-dom (live Chrome layout, typography, a11y, focus-ring, loading QA)
 *   4) --slop-gate (Layer 1 neon/template/dead-space slop blocks + marking sheet)
 *   5) --score (profile-calibrated 10D pixel + DOM composite craft score)
 *   6) --portfolio-guard (optional Guideline 4.3 collision check vs shipped portfolio)
 *   7) --checkpoint (labeled checkpoint-sheet.png + ask_question payload)
 *
 * Writes a unified `epoch-report.json` with per-variant status, timings, and nextAction.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { runPortfolioGuard } from './portfolio-guard.mjs';

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function runEngineSubstep(enginePath, args, cwd) {
  const t0 = Date.now();
  const res = spawnSync(process.execPath, [enginePath, ...args], {
    cwd,
    encoding: 'utf8',
    stdio: 'pipe',
    timeout: 180000,
    maxBuffer: 20 * 1024 * 1024,
  });
  return {
    exitCode: res.status ?? 1,
    durationMs: Date.now() - t0,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
  };
}

function hasRenderPngs(rendersDir) {
  if (!fs.existsSync(rendersDir)) return false;
  return fs.readdirSync(rendersDir).some((f) => f.toLowerCase().endsWith('.png'));
}

function discoverScopeFile(epochDir, explicitScope) {
  if (explicitScope) {
    const abs = path.resolve(explicitScope);
    if (!fs.existsSync(abs)) throw new Error(`Scope config not found: ${abs}`);
    return abs;
  }
  const candidates = [
    path.join(epochDir, 'rl-config.json'),
    path.join(path.dirname(epochDir), 'rl-config.json'),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function parseCodeIssuesByFile(stdout) {
  // Parse --check-code output lines (or JSON if structured)
  const trimmed = stdout.trim();
  if (trimmed.startsWith('{')) {
    try {
      return JSON.parse(trimmed);
    } catch {}
  }
  const failLines = trimmed.split('\n').filter((l) => /\[FAIL\]|ERROR|violation/i.test(l));
  return {
    rawSummary: trimmed.split('\n').slice(-15).join('\n'),
    issueLines: failLines,
  };
}

/**
 * Execute the full Epoch evaluation pipeline and return a unified structured report.
 */
export function runEvalEpoch(epochDirInput, opts = {}) {
  const epochDir = path.resolve(epochDirInput);
  if (!fs.existsSync(epochDir)) {
    throw new Error(`Epoch directory not found: ${epochDir}`);
  }
  const enginePath = path.resolve(opts.enginePath);
  const variantsDir = fs.existsSync(path.join(epochDir, 'variants'))
    ? path.join(epochDir, 'variants')
    : epochDir;

  const scopePath = discoverScopeFile(epochDir, opts.scope);
  const scopeObj = scopePath ? readJsonSafe(scopePath) : null;

  const evalProfile = (opts.profile && opts.profile !== 'auto')
    ? opts.profile
    : (scopeObj?.evalProfile || 'editorial-showcase');

  const portfolioRoot = opts.portfolio
    ? path.resolve(opts.portfolio)
    : (scopeObj?.portfolioGuard?.portfolioRoot && fs.existsSync(scopeObj.portfolioGuard.portfolioRoot)
      ? scopeObj.portfolioGuard.portfolioRoot
      : null);

  const excludeRaw = opts.exclude || (Array.isArray(scopeObj?.portfolioGuard?.exclude)
    ? scopeObj.portfolioGuard.exclude.join(',')
    : (scopeObj?.portfolioGuard?.exclude || ''));

  const rendersDir = path.join(epochDir, 'renders');
  const checkCodeJsonPath = path.join(epochDir, 'check-code.json');
  const domAuditPath = path.join(epochDir, 'dom-audit.json');
  const slopGatePath = path.join(epochDir, 'slop-gate.json');
  const slopSheetPath = path.join(epochDir, 'slop-marking-sheet.png');
  const scorePath = path.join(epochDir, 'score.json');
  const portfolioGuardPath = path.join(epochDir, 'portfolio-guard.json');
  const checkpointDir = path.join(epochDir, 'checkpoint');
  const checkpointJsonPath = path.join(checkpointDir, 'checkpoint.json');

  const stages = {};
  const runCwd = process.cwd();

  // Stage 1: --check-code
  if (opts.skipCheckCode) {
    stages.checkCode = { status: 'skipped', durationMs: 0 };
  } else {
    const args = ['--check-code', variantsDir, '--profile', evalProfile];
    if (scopePath) args.push('--scope', scopePath);
    const res = runEngineSubstep(enginePath, args, runCwd);
    const parsed = parseCodeIssuesByFile(res.stdout);
    fs.writeFileSync(checkCodeJsonPath, JSON.stringify({
      exitCode: res.exitCode,
      ...parsed,
      ...(res.stderr.trim() ? { stderr: res.stderr.trim() } : {}),
    }, null, 2) + '\n', 'utf8');
    stages.checkCode = {
      status: res.exitCode === 0 ? 'ok' : 'fail',
      exitCode: res.exitCode,
      durationMs: res.durationMs,
      outputPath: checkCodeJsonPath,
    };
  }

  // Stage 2: --render
  if (opts.skipRender && hasRenderPngs(rendersDir)) {
    stages.render = { status: 'skipped', durationMs: 0, outputPath: rendersDir };
  } else {
    const args = ['--render', variantsDir, '--out', rendersDir];
    if (opts.size) args.push('--size', opts.size);
    if (opts.multiView) args.push('--multi-view');
    if (opts.fullPage) args.push('--full-page');
    if (opts.mobileSize) args.push('--mobile-size', opts.mobileSize);
    if (opts.waitMs) args.push('--wait-ms', String(opts.waitMs));
    const res = runEngineSubstep(enginePath, args, runCwd);
    stages.render = {
      status: res.exitCode === 0 && hasRenderPngs(rendersDir) ? 'ok' : 'fail',
      exitCode: res.exitCode,
      durationMs: res.durationMs,
      outputPath: rendersDir,
      ...(res.exitCode !== 0 ? { error: (res.stderr || res.stdout).trim().slice(0, 600) } : {}),
    };
    if (stages.render.status === 'fail') {
      throw new Error(`--eval-epoch aborted: --render failed (${stages.render.error || 'no PNGs rendered'})`);
    }
  }

  // Stage 3: --audit-dom
  let domAudit = null;
  if (opts.skipDom) {
    stages.auditDom = { status: 'skipped', durationMs: 0 };
  } else {
    const args = ['--audit-dom', variantsDir, '--out', domAuditPath];
    if (scopePath) args.push('--scope', scopePath);
    if (opts.size && !opts.multiView) args.push('--desktop-size', opts.size);
    if (opts.mobileSize) args.push('--mobile-size', opts.mobileSize);
    const res = runEngineSubstep(enginePath, args, runCwd);
    domAudit = readJsonSafe(domAuditPath);
    stages.auditDom = {
      status: res.exitCode === 0 && domAudit ? 'ok' : 'fail',
      exitCode: res.exitCode,
      durationMs: res.durationMs,
      outputPath: domAuditPath,
      ...(res.exitCode !== 0 ? { error: (res.stderr || res.stdout).trim().slice(0, 400) } : {}),
    };
  }

  // Stage 4: --slop-gate
  let slopGate = null;
  if (opts.skipSlopGate) {
    stages.slopGate = { status: 'skipped', durationMs: 0 };
  } else {
    const args = [
      '--slop-gate', rendersDir,
      '--profile', evalProfile,
      '--out', slopGatePath,
      '--out-sheet', slopSheetPath,
    ];
    if (scopePath) args.push('--scope', scopePath);
    const res = runEngineSubstep(enginePath, args, runCwd);
    slopGate = readJsonSafe(slopGatePath);
    const slopOk = Boolean(slopGate && slopGate.slopGatePass);
    stages.slopGate = {
      status: !slopGate ? 'fail' : (slopOk ? 'ok' : 'warn'),
      exitCode: res.exitCode,
      durationMs: res.durationMs,
      slopGatePass: slopOk,
      outputPath: slopGatePath,
      sheetPath: fs.existsSync(slopSheetPath) ? slopSheetPath : null,
    };
  }

  // Stage 5: --score
  let scoreData = null;
  {
    const args = ['--score', rendersDir, '--profile', evalProfile, '--out', scorePath];
    if (domAudit) args.push('--dom', domAuditPath);
    if (slopGate) args.push('--slop-gate', slopGatePath);
    if (scopePath) args.push('--scope', scopePath);
    const res = runEngineSubstep(enginePath, args, runCwd);
    scoreData = readJsonSafe(scorePath);
    stages.score = {
      status: res.exitCode === 0 && scoreData ? 'ok' : 'fail',
      exitCode: res.exitCode,
      durationMs: res.durationMs,
      outputPath: scorePath,
      ...(res.exitCode !== 0 ? { error: (res.stderr || res.stdout).trim().slice(0, 400) } : {}),
    };
  }

  // Stage 6: --portfolio-guard (optional, pure Node — fast!)
  let portfolioGuard = null;
  if (portfolioRoot) {
    const t0 = Date.now();
    // Only scan top-level desktop/primary renders in rendersDir (skip mobile/ duplicate subdirs)
    const topPngs = fs.readdirSync(rendersDir)
      .filter((f) => f.toLowerCase().endsWith('.png') && !/(squint|sheet|diff)\.png$/i.test(f))
      .sort();
    // Run portfolio-guard on rendersDir (if mobile/ exists, evaluate each top PNG via temp-free single pass)
    const pgTarget = fs.existsSync(path.join(rendersDir, 'mobile')) ? path.join(rendersDir, 'mobile') : rendersDir;
    portfolioGuard = runPortfolioGuard(
      topPngs.length ? rendersDir : pgTarget,
      portfolioRoot,
      { kind: 'screenshot', exclude: excludeRaw, top: 3 }
    );
    // Filter out mobile subdir duplicate entries if top-level renders exist
    if (topPngs.length && portfolioGuard.candidates.length > topPngs.length) {
      const topSet = new Set(topPngs.map((f) => path.resolve(rendersDir, f)));
      portfolioGuard.candidates = portfolioGuard.candidates.filter((c) => topSet.has(path.resolve(c.candidate)));
      const verdicts = portfolioGuard.candidates.map((c) => c.verdict);
      portfolioGuard.verdict = verdicts.includes('BLOCK') ? 'BLOCK' : (verdicts.includes('WARN') ? 'WARN' : 'PASS');
      portfolioGuard.pass = portfolioGuard.verdict !== 'BLOCK';
    }
    fs.writeFileSync(portfolioGuardPath, JSON.stringify(portfolioGuard, null, 2) + '\n', 'utf8');
    stages.portfolioGuard = {
      status: portfolioGuard.verdict === 'BLOCK' ? 'fail' : (portfolioGuard.verdict === 'WARN' ? 'warn' : 'ok'),
      durationMs: Date.now() - t0,
      verdict: portfolioGuard.verdict,
      scannedApps: portfolioGuard.portfolioUniqueSlugs,
      outputPath: portfolioGuardPath,
    };
  } else {
    stages.portfolioGuard = { status: 'skipped', durationMs: 0 };
  }

  // Stage 7: --checkpoint
  let checkpoint = null;
  if (opts.skipCheckpoint) {
    stages.checkpoint = { status: 'skipped', durationMs: 0 };
  } else {
    const args = ['--checkpoint', epochDir, '--profile', evalProfile, '--out', checkpointDir];
    const res = runEngineSubstep(enginePath, args, runCwd);
    checkpoint = readJsonSafe(checkpointJsonPath);
    stages.checkpoint = {
      status: res.exitCode === 0 && checkpoint ? 'ok' : 'fail',
      exitCode: res.exitCode,
      durationMs: res.durationMs,
      outputPath: checkpointJsonPath,
      sheetPath: checkpoint?.checkpointSheet || null,
    };
  }

  // Merge unified per-variant table (normalize IDs stripping .html/.png extensions)
  const normId = (raw) => String(raw || '').replace(/\.(html|htm|jsx|tsx|png)$/i, '');
  const domById = Object.fromEntries((domAudit?.items || []).map((x) => [normId(x.id || x.file), x]));
  const slopById = Object.fromEntries((slopGate?.items || []).map((x) => [normId(x.id || x.file), x]));
  const scoreById = Object.fromEntries((scoreData?.items || []).map((x) => [normId(x.id || x.file), x]));
  const chkById = Object.fromEntries((checkpoint?.candidates || []).map((x) => [normId(x.id), x]));
  const pgById = Object.fromEntries(
    (portfolioGuard?.candidates || []).map((c) => [normId(c.name), c])
  );

  const variantIds = [...new Set([
    ...Object.keys(scoreById),
    ...Object.keys(domById),
    ...Object.keys(slopById),
    ...Object.keys(chkById),
  ])].filter(Boolean).sort();

  const variants = variantIds.map((id) => {
    const sc = scoreById[id] || {};
    const dm = domById[id] || {};
    const sl = slopById[id] || {};
    const ch = chkById[id] || {};
    const pg = pgById[id] || null;

    const slopPass = sl.slopGatePass !== undefined ? Boolean(sl.slopGatePass) : (sc.slopGatePass !== false);
    const slopCriticalCount = (sl.blocks || []).filter((b) => b.severity === 'critical').length;
    const domFloorPass = dm.domFloorPass !== undefined ? Boolean(dm.domFloorPass) : (sc.domFloorPass !== false);
    const rDomVal = dm.rDomCraft ?? sc.rDomCraft ?? dm.rDom ?? sc.rDom ?? null;
    const portfolioPass = !pg || pg.verdict !== 'BLOCK';

    return {
      id,
      rCraftComposite: sc.rCraftComposite ?? sc.rPixel ?? null,
      rPixel: sc.rPixel ?? null,
      rDom: rDomVal,
      domFloorPass,
      ...(dm.platformUxFloorPass !== undefined ? { platformUxFloorPass: Boolean(dm.platformUxFloorPass) } : {}),
      ...(Array.isArray(dm.issues) && dm.issues.length ? { domIssues: dm.issues.slice(0, 6) } : {}),
      slopGatePass: slopPass,
      slopCriticalCount,
      slopBlocksCount: (sl.blocks || []).length,
      ...(pg ? {
        portfolioVerdict: pg.verdict,
        portfolioRisk: pg.maxCollisionRisk,
        portfolioClosestSlug: pg.closestMatches?.[0]?.slug || null,
      } : {}),
      renderPath: ch.renderPath || path.join(rendersDir, `${id}.png`),
      ...(ch.mobileRenderPath ? { mobileRenderPath: ch.mobileRenderPath } : {}),
      overallPass: Boolean(domFloorPass && slopPass && portfolioPass),
    };
  }).sort((a, b) => (b.rCraftComposite ?? -1) - (a.rCraftComposite ?? -1));

  const totalDurationMs = Object.values(stages).reduce((acc, s) => acc + (s.durationMs || 0), 0);
  const passingVariants = variants.filter((v) => v.overallPass).length;
  const codeOk = stages.checkCode.status !== 'fail';
  const slopOk = stages.slopGate.status !== 'fail' && stages.slopGate.slopGatePass !== false;
  const portfolioOk = stages.portfolioGuard.status !== 'fail';
  const overallPass = Boolean(
    variants.length > 0 &&
    passingVariants > 0 &&
    codeOk &&
    portfolioOk &&
    stages.score.status === 'ok'
  );

  let nextAction;
  if (!codeOk) {
    nextAction = 'Fix --check-code violations in variants/ before advancing.';
  } else if (!portfolioOk) {
    nextAction = 'Resolve --portfolio-guard BLOCK collisions (differentiate palette/layout) before committing.';
  } else if (!slopOk && passingVariants === 0) {
    nextAction = 'Redesign critical slop-gate blocks shown in slop-marking-sheet.png until at least one clean candidate passes.';
  } else if (checkpoint?.checkpointSheet) {
    nextAction = 'Present checkpoint-sheet.png inline to the user with ask_question, then run --record-choice.';
  } else {
    nextAction = 'Proceed to --blind / --advantage jury evaluation or --record-choice.';
  }

  const report = {
    schemaVersion: 'gestalt-eval-epoch-v1',
    epochDir,
    variantsDir,
    scopePath,
    evalProfile,
    totalDurationMs,
    overallPass,
    summary: {
      variantCount: variants.length,
      passingVariants,
      bestVariantId: variants[0]?.id || null,
      bestCraftScore: variants[0]?.rCraftComposite ?? null,
      codeCheckPass: codeOk,
      slopGatePass: slopOk,
      portfolioGuardVerdict: portfolioGuard?.verdict || 'SKIPPED',
    },
    stages,
    variants,
    ...(checkpoint?.checkpointSheet ? { checkpointSheet: checkpoint.checkpointSheet } : {}),
    ...(checkpoint?.askQuestionPayload ? { askQuestionPayload: checkpoint.askQuestionPayload } : {}),
    nextAction,
  };

  const outPath = path.resolve(opts.out || path.join(epochDir, 'epoch-report.json'));
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  return { report, outPath };
}
