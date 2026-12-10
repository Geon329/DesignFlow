---
name: ceiling-taste
description: DesignFlow UX Cognitive Budget + Visual-First Ceiling Aesthetic Engine + OpenGestalt CDP Engineering Floor Gate. Trigger when designing or building websites or web apps (task-tool dashboards, SaaS, editorial/narrative funnels) — enforces L1->L2->L3 progressive disclosure before coding (--ux-blueprint), harvests live S-tier references, decompiles spatial proportions, locks Visual-First Keyframes onto a 10% grid with 1:1 Optical Diff, and enforces UX Cognitive Load (--audit-ux) + Chrome CDP Floor QA (--floor-gate).
---

# DesignFlow / Ceiling-Taste v0.4.0 (UX Cognitive Budget × Visual-First Ceiling × CDP Floor)

**Core Law:** Never dump an entire DB schema, form, or 8+ table rows onto an initial overview screen (`L3 Deferred`), and never design in HTML/CSS boxes before locking proportions. Split UX first into **`L1` (`0.5s`, 1 signal + 1 CTA) → `L2` (`3s`, `<= 4` context chunks + instant filters) → `L3` (Drawers / `<dialog>` / `<details>`)**, lock Visual Keyframes onto a **Unified Plumb-Line Grid** (when Greenfield), then pass `--audit-ux --strict`, `--audit-scroll --strict`, and `--floor-gate --strict`.

## Mode Selection Gate (Before Stage 0)
- **Mode A — Greenfield (`--mode greenfield`, New Website / App from Scratch):**
  Run the full pipeline: `Stage 0A (--ux-blueprint --mode greenfield)` → `Stage 0–3.5 (Visual-First Ceiling Keyframes + 1:1 Optical Diff + Scroll)` → `Stage 4 (--audit-ux + --floor-gate)`.
- **Mode B — Brownfield UX Surgery (`--mode brownfield`, Existing App / Repo UX Refactor):**
  **100% Visual Design-System Lock.** Skip Stages 0–3 visual keyframe generation completely. **Do NOT rewrite `:root` CSS custom properties, typography, surface palette, CSP (`style-src 'self'`), auth, or backend/demo parity.** Run `Stage 0A (--ux-blueprint --mode brownfield)` → apply surgical `L1 → L2 → L3` navigation consolidation, progressive disclosure, drawers/modals, and non-destructive feedback/undo using ONLY existing CSS tokens → verify zero visual drift via `Stage 4 (--audit-ux --target <after> --baseline <before> --strict)` + `--floor-gate --strict`.

## Stage 0A — UX Information Reduction & Flow Blueprint (`--ux-blueprint`)
Partition all requested features BEFORE visual design or code edits so cognitive overload cannot enter the comps:
```bash
node scripts/ceiling-taste.mjs --ux-blueprint \
  --profile task-tool \
  --mode greenfield \
  --intent "Asset ledger overview" \
  --features "순자산,자산 구성,보유종목 표,거래 등록 폼,CSV 가져오기,설정" \
  --out .ceiling/stage0-ux
```
(`--profile`: `task-tool` for webapps/dashboards or `narrative-funnel` for storytelling/brand sites. Pass `--mode brownfield` when refactoring an existing app's UX with 100% design preservation.)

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

## Stage 4 — UX Cognitive-Load Gate (`--audit-ux --strict`) & CDP Engineering Floor Gate (`--floor-gate --strict`)
1. Verify progressive disclosure, zero duplicate KPI echoes, single primary CTA, nav budgets (`<= 6` top nav, `<= 5` mobile bottom tabs), zero manual `"필터 적용"` friction beside chips, hierarchy `>= 1.6x`, **and in Brownfield mode verify zero visual drift against the original app via `--baseline`**:
```bash
node scripts/ceiling-taste.mjs --audit-ux \
  --target . [--baseline <originalHtmlOrDirOrUrl>] \
  --profile task-tool --strict \
  --out .ceiling/stage4-ux
```
Must pass: `uxPass === true`, `rUxClarity >= 85`, `criticalViolations.length === 0`, and when `--baseline` is passed, `designPreservation.designLockPass === true` (zero `DESIGN_DRIFT_*` violations on background/text colors, primary font, `:root` CSS tokens, or new inline `style=""` under strict CSP).
2. Run OpenGestalt's deterministic Chrome CDP checks (deliberately ignoring `R_pixel` so calm art & dark cinema are never penalized):
```bash
node scripts/ceiling-taste.mjs --floor-gate \
  --target-dir . --out .ceiling/stage4-floor [--motion] --strict
```
Must pass: `codeCheckPass === true`, `rDomCraft >= 90`, `desktopOverflowX === 0`, `mobileOverflowX === 0`, `focusRingPassed === true`, `slopCriticalCount === 0` (and `rMotion >= 80` when `--motion` is passed).
