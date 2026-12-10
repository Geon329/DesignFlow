---
name: ceiling-taste
description: Visual-First Ceiling Aesthetic Engine + OpenGestalt CDP Engineering Floor Gate. Trigger when the user wants high-taste editorial, product, or interactive web design without rigid CSS templates — harvests live S-tier references onto a Recognition Board, decompiles spatial proportions & Mood C color shares, locks Visual-First Keyframes via image generation BEFORE coding, publishes to a 10% coordinate grid with 1:1 Optical Diff, and enforces Chrome CDP Floor QA.
---

# Ceiling-Taste v0.3.1 (Full-Scroll Storyboard × Unified Plumb-Line × Multi-Zoom & Ambient Wave Safety)

**Core Law:** Never design in HTML/CSS (`div` grids) or fall back to raw browser `<input type="range">` controls below the fold. Lock visual beauty across **all scroll beats (`S1` Hero + `S2..S4` below the fold)** onto a **Unified Page-Wide Vertical Plumb-Line Grid** (`left | ~33.3% | ~66.7% | right`) using Visual Keyframes FIRST, publish every section with zero coder improvisation via section-scoped `1:1 Optical Diff`, then pass deterministic Chrome CDP Floor QA.

## Stage 0 — Live Gallery Harvest & Full-Scroll Rhythm (`--harvest` + `--harvest-scroll`)
1. Harvest 6–8 real live S-tier websites matching the project context onto `recognition-board.png`:
   ```bash
   node scripts/ceiling-taste.mjs --harvest --domain "product,architecture,branding" --count 8 --out .ceiling/stage0-harvest
   ```
   *(Supports `--source minimal|godly|mixed`, `--query <text>`, `--urls <u1,u2>`, or `--local <dir>`.)*
2. For below-the-fold scroll cadence on local/permitted HTML comps or live captures, slice multi-beat scroll progression:
   ```bash
   node scripts/ceiling-taste.mjs --harvest-scroll --html ./index.html --slices 4 --size 1440x810 --out .ceiling/stage0-scroll
   ```
3. Embed `recognition-board.png` inline in chat and call `ask_question` (`is_multi_select: true`) so the human's **Recognition Eye** picks `1–2` references (`[1]`–`[8]`) for spatial balance and mood.

## Stage 1 — Spatial, Plumb-Line & Mood C Decompilation (`--decompile`)
Extract pure visual physics (proportional `colorShare`, `emptySpaceRatio`, `quadrantMass`, `focalAnchorBox`, `quietZones`, and `visualKeyframePromptBlock`) — never rigid CSS style templates. Record shared vertical plumb lines (e.g., header columns snapped directly to hero split seams and below-the-fold columns).

## Stage 2 — Multi-Beat Visual-First Storyboard (`S1` Hero + `S2..S4` via `--keyframe-board`)
1. Using `blueprint.json`'s `visualKeyframePromptBlock`, generate complete `16:9` Visual Keyframe Comps for **above the fold (`S1`) AND every below-the-fold scroll beat (`S2`, `S3`, `S4`)** — integrating typography, photography, negative space, and bespoke non-slider controls.
2. Score alignment & generate `16:9` uncropped `10%` X/Y coordinate ruler grids (`grids/<id>__grid.png`) + multi-row comparison board:
   ```bash
   node scripts/ceiling-taste.mjs --keyframe-board \
     --keyframes .ceiling/stage2-keyframes/raw \
     --blueprint .ceiling/stage1-decompile/blueprint.json \
     --out .ceiling/stage2-keyframes
   ```
3. Present `keyframe-board.png` inline and call `ask_question` for explicit visual approval **before writing HTML/CSS**.

## Stage 3 — Zero-Improvisation Publishing & Section-Scoped Optical Diff (`--optical-diff --section`)
1. Build `index.html` strictly locking `S1` + `S2..S4` onto the approved coordinates and unified page-wide plumb lines — zero unapproved SaaS boxes, card borders, pill badges, or raw `<input type="range">` form sliders.
2. Run 1:1 Optical Diff per scroll beat using `--section <cssSelector>` (or `--scroll-y <px>`):
   ```bash
   node scripts/ceiling-taste.mjs --optical-diff \
     --target <approvedSectionKeyframeImg> --html ./index.html \
     --section "#field-notes" --out .ceiling/stage3-diff-s2 --size 1440x810
   ```
3. Inspect `optical-diff-sheet.png` and iterate until `overFraming.borderedBoxes === 0`, `overFraming.rawRangeSliders === 0`, and proportions lock cleanly across every scroll beat.

## Stage 3.5 — Temporal Scroll & Multi-Zoom Motion Gate (`--audit-scroll --strict`)
Verify web-native scroll physics (wheel lerp, fluid section flow, inner-aperture GPU parallax, masked baseline unveil) AND multi-zoom layout resilience (`2160×1400` zoom-out reveal + `1024×580` zoom-in non-clipping) without layout thrash or invisible text:
```bash
node scripts/ceiling-taste.mjs --audit-scroll \
  --html ./index.html --steps 7 --size 1440x810 --strict \
  --out .ceiling/stage4-scroll-motion
```
Must pass: `hasReducedMotionSupport === true`, `layoutThrashTransitions.length === 0`, `stuckInvisibleTextCount === 0`, `multiZoomCheck.zoomOutHiddenHeadings === 0`, `multiZoomCheck.zoomInClippedCaptions === 0`, `rScrollCraft >= 85`, and emit `scroll-motion-filmstrip.png`.

## Stage 4 — CDP Engineering Floor Gate (`--floor-gate --strict`)
Run OpenGestalt's deterministic Chrome CDP checks (deliberately ignoring `R_pixel` so calm art & dark cinema are never penalized):
```bash
node scripts/ceiling-taste.mjs --floor-gate \
  --target-dir . --out .ceiling/stage4-floor [--motion] --strict
```
Must pass: `codeCheckPass === true`, `rDomCraft >= 90`, `desktopOverflowX === 0`, `mobileOverflowX === 0`, `focusRingPassed === true`, `slopCriticalCount === 0` (and `rMotion >= 80` when `--motion` is passed).
