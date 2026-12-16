---
name: ceiling-taste
description: DesignFlow UX Cognitive Budget + Visual-First Ceiling Aesthetic Engine + OpenGestalt CDP Engineering Floor Gate. Trigger when designing or building websites or web apps (task-tool dashboards, SaaS, editorial/narrative funnels) — enforces L1->L2->L3 progressive disclosure before coding (--ux-blueprint), harvests live S-tier references, decompiles spatial proportions, locks Visual-First Keyframes onto a 10% grid with 1:1 Optical Diff, and enforces UX Cognitive Load (--audit-ux) + Chrome CDP Floor QA (--floor-gate).
---

# DesignFlow / Ceiling-Taste v0.14.0 (Full-Page Uncut REA × CDP × Font/Hierarchy/Whitespace Token Planner × Continuous Trajectory)

**Core Law:** Never dump an entire DB schema, form, or 8+ table rows onto an initial overview screen (`L3 Deferred`), never build a narrative landing page as a disconnected pile of `100vh` PPT slides, and never design in HTML/CSS boxes before locking proportions. Split UX & architecture first (`--ux-blueprint` + `--flow-blueprint` + `--system-blueprint` for `task-tool`, OR `--story-blueprint` for `narrative-funnel`), lock Visual Keyframes onto a **Unified Plumb-Line Grid** (when Greenfield), then pass `--audit-ux --strict`, `--audit-craft --strict`, `--audit-interaction --strict`, `--audit-flow --strict`, `--audit-system --strict`, `--audit-scroll --strict`, and `--floor-gate --strict`. Each audit emits ANMOK-style **Top-2 Redesign Hypotheses + Verification Task (`redesignBrief`)**.

## Mode Selection Gate (Before Stage 0)
- **Mode A — Greenfield (`--mode greenfield`, New Website / App from Scratch):**
  Run the full pipeline: `Stage 0A (--ux-blueprint --mode greenfield)` → `Stage 0–3.5 (Visual-First Ceiling Keyframes + 1:1 Optical Diff + Scroll)` → `Stage 4 (--audit-ux + --floor-gate)`.
- **Mode B — Brownfield UX Surgery (`--mode brownfield`, Existing App / Repo UX Refactor):**
  **100% Visual Design-System Lock.** Skip Stages 0–3 visual keyframe generation completely. **Do NOT rewrite `:root` CSS custom properties, typography, surface palette, CSP (`style-src 'self'`), auth, or backend/demo parity.** Run `Stage 0A (--ux-blueprint --mode brownfield)` → apply surgical `L1 → L2 → L3` navigation consolidation, progressive disclosure, drawers/modals, and non-destructive feedback/undo using ONLY existing CSS tokens → verify zero visual drift via `Stage 4 (--audit-ux --target <after> --baseline <before> --strict)` + `--floor-gate --strict`.

## Stage 0A — Dual-Track Information Architecture (`--ux-blueprint` & `--story-blueprint`)
- **Track 1 (`task-tool` or `brownfield`):** Partition all requested features BEFORE visual design or code edits so cognitive overload cannot enter the comps:
```bash
node scripts/ceiling-taste.mjs --ux-blueprint \
  --profile task-tool \
  --mode greenfield \
  --intent "Asset ledger overview" \
  --features "순자산,자산 구성,보유종목 표,거래 등록 폼,CSV 가져오기,설정" \
  --out .ceiling/stage0-ux
```
(`--profile`: `task-tool` for webapps/dashboards or `narrative-funnel` for storytelling/brand sites. Pass `--mode brownfield` when refactoring an existing app's UX with 100% design preservation.)

- **Track 2 (`narrative-funnel` Greenfield — Logical Editorial Storyboard & Motion Contract):** Lock `1 Beat = 1 Claim`, varied cadence/height rhythm, shared page-wide vertical Plumb Lines (`%`), web-native seam batons, and explicit `motionContract` (`--idle-loop forbid|ticker-only|ambient` so fake idle breathing loops on hero/media cannot pass unapproved):
```bash
node scripts/ceiling-taste.mjs --story-blueprint \
  --intent "MOTE-4 pocket granular instrument launch" \
  --claims "Pocket field instrument overview,Three-second acoustic field captures,Machined aluminum specs,Batch 01 reservation" \
  --plumb-lines "2.1,34.3,66.7" --idle-loop forbid \
  --strict --out .ceiling/stage0-story
```
- **Stage 0B & 0C — Multi-Step User Flow & 3-Tier Design System Blueprints (`--flow-blueprint` & `--system-blueprint`):**
  Lock multi-step task paths (`<= 5` steps, `maxFittsId <= 6.2`, active wayfinding, back-restoration) AND generate 3-tier CSS (`Primitive → Semantic → Component` + Dark Parity) before building multi-screen apps:
```bash
node scripts/ceiling-taste.mjs --flow-blueprint --profile task-tool --intent "자산 추가 여정" --steps "대시보드,거래추가,입력후저장,Esc복원" --out .ceiling/stage0-flow
node scripts/ceiling-taste.mjs --system-blueprint --polarity dual --accent "#2454dc" [--live-blueprint .ceiling/stage1-live/live-reference-blueprint.json] [--topic "<topic>"] [--font-display "<font>"] [--font-ui "<font>"] --out .ceiling/stage0-system
```

## Stage 0 — Diverse Live Gallery Harvest & Interactive Visual Reference Picker (`--harvest` + `--pick-refs`)
1. Harvest 16 diverse live references across 6 curated galleries (`dark.design` + `httpster.net` + `curated.design` + `deadsimplesites.com` + `saaslandingpage.com` + `minimal.gallery` via `--source diverse`), resolving direct `liveUrl`s (`실제 사이트 ↗` vs `갤러리 소개 ↗`), emitting `recognition-board.png` + interactive `picker.html`:
   ```bash
   node scripts/ceiling-taste.mjs --harvest --source diverse --count 16 --out .ceiling/stage0-harvest
   ```
   *(Supports `--source diverse|dark|httpster|deadsimple|minimal|godly|curated|saas|mixed`, `--query <text>`, `--urls <u1,u2>`, `--local <dir>`, or `--serve --port 4174`.)*
2. For below-the-fold scroll cadence on local/permitted HTML comps or live captures, slice multi-beat scroll progression:
   ```bash
   node scripts/ceiling-taste.mjs --harvest-scroll --html ./index.html --slices 4 --size 1440x810 --out .ceiling/stage0-scroll
   ```
3. Launch the interactive visual picker in the browser (`http://127.0.0.1:4174/`) so the human inspects large zoomable cards, loads extra batches (`+ 다른 시안 더 불러오기` via `POST /api/more`), visits live URLs, clicks **`공간 구도` / `색감·무드` / `피할 패턴`**, and saves `.ceiling/stage0-harvest/selection.json` directly (only use `ask_question` as fallback if the browser UI is unavailable):
   ```bash
   node scripts/ceiling-taste.mjs --pick-refs --harvest-dir .ceiling/stage0-harvest --port 4174 --wait
   ```

## Stage 1 — Spatial, Live Motion DNA & REA Live Decompilation (`--decompile`, `--decompile-motion`, `--decompile-live`)
Extract pure visual physics (proportional `colorShare`, `emptySpaceRatio`, `quadrantMass`, `focalAnchorBox`, `quietZones`, and `visualKeyframePromptBlock`) AND, when a live reference URL or attached Chrome tab (`--cdp-endpoint http://127.0.0.1:9222`) exists, run **`--decompile-live`** (`REA × CDP Scene Graph` zero-video live reference decompiler) + `--decompile-motion --url <url>` to lock the reference's **exact spatial alignment topology** (`full-bleed-100`, `right-anchored-asymmetric`, `left-anchored-asymmetric`, `centered-editorial`, `two-col-split`), **paint-order stencil cutouts vs clean un-notched photos**, **differential parallax velocities**, and **REA DOMDebugger event listeners + V8 scroll execution coverage**:
```bash
node scripts/ceiling-taste.mjs --decompile-live --url <urlOrHtmlOrDir> --out .ceiling/stage1-live
# Or attach to an already-open Chrome tab without bypassing bot gates:
node scripts/ceiling-taste.mjs --decompile-live --cdp-endpoint http://127.0.0.1:9222 [--url <tabFilter>] --out .ceiling/stage1-live
```
Also run `--extract-trajectory` / `--decompile-motion` before compiling `--story-blueprint --motion-blueprint <motion-blueprint.json>`. Record shared vertical plumb lines (e.g., header columns snapped directly to hero split seams and below-the-fold columns).

## Stage 2 — Multi-Beat Visual-First Storyboard (`S1` Hero + `S2..S4` via `--keyframe-board`)
1. Using `blueprint.json`'s `visualKeyframePromptBlock`, generate complete `16:9` Visual Keyframe Comps for **above the fold (`S1`) AND every below-the-fold scroll beat (`S2`, `S3`, `S4`)** — integrating typography, photography, negative space, and bespoke non-slider controls.
2. Score alignment & generate `16:9` uncropped `10%` X/Y coordinate ruler grids (`grids/<id>__grid.png`), optionally overlaying `--story-blueprint` dashed Plumb Lines:
   ```bash
   node scripts/ceiling-taste.mjs --keyframe-board \
     --keyframes .ceiling/stage2-keyframes/raw \
     --blueprint .ceiling/stage1-decompile/blueprint.json \
     [--story-blueprint .ceiling/stage0-story/story-blueprint.json] \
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
3. Inspect `optical-diff-sheet.png` (including fine-detail edge-density retention `detailDensity`) and iterate until `overFraming.borderedBoxes === 0`, `overFraming.rawRangeSliders === 0`, `detailLossPenalty === 0`, and proportions lock cleanly across every scroll beat.

## Stage 3.5 — Temporal Scroll, Seam Plumb-Line & Anti-PPT Gate (`--audit-scroll --strict`)
Verify web-native scroll physics (wheel lerp, fluid section flow, inner-aperture GPU parallax, `svgScrollScrubCount` SVG diagram scrubbing, external CSS `prefers-reduced-motion` support), multi-zoom resilience (`2160×1400` + `1024×580`), **section seam continuity (`seam-filmstrip.png`, zero dead seam voids, cross-section Plumb-Line baton alignment)**, and **Anti-PPT enforcement** (no mandatory `scroll-snap-type`, no multi-section pin traps, no 3+ consecutive uniform `100vh` slide boxes):
```bash
node scripts/ceiling-taste.mjs --audit-scroll \
  --html ./index.html --steps 7 --size 1440x810 \
  [--story-blueprint .ceiling/stage0-story/story-blueprint.json] \
  --strict --out .ceiling/stage4-scroll-motion
```
Must pass: `hasReducedMotionSupport === true`, `layoutThrashTransitions.length === 0`, `stuckInvisibleTextCount === 0`, `multiZoomCheck.zoomOutHiddenHeadings === 0`, `multiZoomCheck.zoomInClippedCaptions === 0`, `antiPptAudit.antiPptPass === true`, `plumbLineAudit.plumbContinuityPass === true` (when enforced), `motionContractAudit.motionContractPass === true` (zero `MOTION_IDLE_MEDIA_BREATHE` or `MOTION_UNAUTHORIZED_IDLE_LOOP`), `rScrollCraft >= 85`, and emit `scroll-motion-filmstrip.png` + `seam-filmstrip.png`.

## Stage 4 — UX Cognitive-Load Gate (`--audit-ux --strict`) & CDP Engineering Floor Gate (`--floor-gate --strict`)
1. Verify progressive disclosure, zero duplicate KPI echoes, single primary CTA, nav budgets (`<= 6` top nav, `<= 5` mobile bottom tabs), zero manual `"필터 적용"` friction beside chips, hierarchy `>= 1.6x`, **and in Brownfield mode verify zero visual drift against the original app via `--baseline`**:
```bash
node scripts/ceiling-taste.mjs --audit-ux \
  --target . [--baseline <originalHtmlOrDirOrUrl>] \
  --profile task-tool --strict \
  --out .ceiling/stage4-ux
```
Must pass: `uxPass === true`, `rUxClarity >= 85`, `criticalViolations.length === 0`, and when `--baseline` is passed, `designPreservation.designLockPass === true` (zero `DESIGN_DRIFT_*` violations on background/text colors, primary font, `:root` CSS tokens, or new inline `style=""` under strict CSP). Outputs include ANMOK-style Top-2 `redesignBrief`.
2. **Stage 4B — Craft, Typography, UX Writing, Iconography & Token Gate (`--audit-craft --strict`):**
   Verify font discipline (`<= 3`), Korean `word-break: keep-all`, prose measure (`<= 62ch`), line-height (`>= 1.35`), `tabular-nums`, concrete non-vague CTA labels, zero placeholder leaks (`Lorem`/`TODO`), consistent SVG `stroke-width`, labeled icon buttons, `:root` token adoption, and 4px spacing rhythm:
```bash
node scripts/ceiling-taste.mjs --audit-craft \
  --target . --profile task-tool --strict \
  --out .ceiling/stage4-craft
```
Must pass: `craftPass === true`, `rCraft >= 85`, `criticalViolations.length === 0`.
3. **Stage 4C — Live Interaction, State Matrix, Mobile Ergonomics & Deep A11y Gate (`--audit-interaction --strict`):**
   Verify real CDP hover affordance, `<= 600ms` non-layout transitions, `<main>` landmark, live `Tab` focus rings, non-color-only status badges, dialog/drawer focus containment + `Escape` dismissal + trigger focus restore, edge-state hooks (`empty` / `loading` / `error` / `aria-live`, capturing `state-*.png` when `window.__designflowSetState` exists), and `390×844` mobile ergonomics (`>= 44×44px` touch targets, crowding, thumb reach):
```bash
node scripts/ceiling-taste.mjs --audit-interaction \
  --target . --profile task-tool --strict \
  --out .ceiling/stage4-interaction
```
Must pass: `interactionPass === true`, `rInteraction >= 85`, `criticalViolations.length === 0`.
4. **Stage 4D — Multi-Step User Flow & Synthetic Usability Gate (`--audit-flow --strict`):**
   Execute real multi-step journeys (`--flow scenario.json` or auto-discovery exploratory walkthrough), catching dead clicks (`FLOW_DEAD_CLICK_STEP`), broken back/Esc restoration, missing wayfinding active states, and high Fitts's Law difficulty (`ID > 6.2`):
```bash
node scripts/ceiling-taste.mjs --audit-flow \
  --target . [--flow .ceiling/stage0-flow/flow-blueprint.json] \
  --profile task-tool --strict \
  --out .ceiling/stage4-flow
```
Must pass: `flowPass === true`, `rFlow >= 85`, `metrics.deadClickCount === 0`, `criticalViolations.length === 0`.
5. **Stage 4E — 3-Tier Design System, Component Matrix & Polarity Parity Gate (`--audit-system [--check-dark] --strict`):**
   Verify semantic token separation (`SYS_NO_SEMANTIC_TOKENS`), disabled/invalid state differentiation, destructive-vs-primary button isolation, Gestalt Law of Proximity on form groups, unprotected text-on-media contrast, and dark-mode contrast parity:
```bash
node scripts/ceiling-taste.mjs --audit-system \
  --target . --profile task-tool [--check-dark] --strict \
  --out .ceiling/stage4-system
```
Must pass: `systemPass === true`, `rSystem >= 85`, `criticalViolations.length === 0`.
6. Run OpenGestalt's deterministic Chrome CDP checks (deliberately ignoring `R_pixel` so calm art & dark cinema are never penalized; pass `--story-blueprint` and `--scroll-audit` so quiet `idleLoopPolicy=forbid` editorial pages are scored on scroll craft rather than forced into fake idle animations):
```bash
node scripts/ceiling-taste.mjs --floor-gate \
  --target-dir . --out .ceiling/stage4-floor \
  [--genre auto|general|technical-manual] \
  [--story-blueprint .ceiling/stage0-story/story-blueprint.json] \
  [--scroll-audit .ceiling/stage4-scroll-motion/scroll-audit.json] \
  [--motion] --strict
```
Must pass: `codeCheckPass === true`, `rDomCraft >= 90`, `desktopOverflowX === 0`, `mobileOverflowX === 0`, `focusRingPassed === true`, `slopCriticalCount === 0` (and `rMotion >= 80` when `--motion` is passed).
