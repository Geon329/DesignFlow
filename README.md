# DesignFlow — Full-Spectrum UX · Flow · Design System · Bidirectional REA×CDP Live Decompiler · Floor × Ceiling Harness (`v0.15.0`)

- **Live UI PoC Demo**: https://geon329.github.io/DesignFlow/ (`ceiling-poc/index.html`)

**DesignFlow**는 에이전트 기반 웹·웹앱 디자인에서 발생하는 구조적 문제를 제1원칙으로 해결하는 무의존성 독립 실행형 하네스입니다.

1. **UX 인지 감량 & 다단계 과업 여정 (`--ux-blueprint` · `--flow-blueprint` · `--audit-flow`)**: 첫 화면을 `L1 → L2 → L3`로 감량하고, `flow-blueprint` → `--audit-flow`로 실제 클릭·입력·모달/뒤로가기 복원과 **데드 클릭 · 피츠의 법칙(ID) · Wayfinding**을 CDP 주행으로 검증합니다.
2. **3계층 디자인 시스템 & 컴포넌트 매트릭스 (`--system-blueprint` · `--audit-system`)**: `Primitive → Semantic → Component` 토큰(`system-tokens.css`)을 생성하고, 파괴적 버튼 격리·`:disabled`/`:invalid` 상태·게슈탈트 근접성 법칙·다크모드 대비(`--check-dark`)·미디어 위 텍스트 스크림을 검증합니다.
3. **상한선 미감 & 스크롤 서사 (`Ceiling-Taste Engine` · `--story-blueprint` · `--decompile-motion`)**: HTML/CSS를 먼저 짜지 않고 Visual Keyframe · 10% Plumb-Line 그리드 · 1:1 Optical Diff · 라이브 모션 역컴파일 · Anti-PPT 스크롤 감사(`--audit-scroll`)로 미감을 잠급니다.
4. **공예 · 상호작용 · Brownfield 보호 & Floor 게이트 (`--audit-ux` · `--audit-craft` · `--audit-interaction` · `--floor-gate`)**: 타이포/CJK `keep-all`/카피/아이콘(`--audit-craft`), 호버 IxD/모달 트랩·Esc/3종 상태/모바일 44px(`--audit-interaction`), 기존 디자인 100% 보존(`--baseline`), 그리고 **ANMOK식 상위 2개 개선 가설(A/B)**까지 루프를 닫습니다.

---

## 1. 폴더 구조

```text
D:\DesignFlow\
├── README.md                                  # 사용 가이드 및 CLI 레퍼런스
├── SKILL.md                                   # 에이전트용 DesignFlow v0.13.0 프로토콜
├── package.json                               # ESM 패키지 (npm test / npm run install-skill)
├── .github/workflows/pages.yml                # GitHub Pages 자동 배포 워크플로우 (./ceiling-poc)
├── scripts/
│   ├── ceiling-taste.mjs                      # 올인원 CLI 엔진
│   ├── lib/                                   # v0.8~v0.13 모듈화 블루프린트·피커·REA/궤적·감사 엔진
│   │   ├── hypotheses.mjs                     # ANMOK식 상위 2개 개선 가설 & 검증 과제 빌더
│   │   ├── ref-picker.mjs                     # 6대 갤러리 파서 & 인터랙티브 레퍼런스 피커 (/api/more)
│   │   ├── craft-audit.mjs                    # --audit-craft (타이포·UX라이팅·아이콘·토큰)
│   │   ├── interaction-audit.mjs              # --audit-interaction (상태·IxD·모바일·심화 A11y)
│   │   ├── flow-audit.mjs                     # --flow-blueprint & --audit-flow (다단계 Flow · 피츠 법칙)
│   │   ├── system-audit.mjs                   # --system-blueprint & --audit-system (3계층 토큰·컴포넌트·다크모드)
│   │   ├── trajectory-audit.mjs               # --extract-trajectory & --audit-trajectory (v2 궤적·오클루전·타이포 스케일)
│   │   └── rea-decompiler.mjs                 # --decompile-live (REA 이벤트·V8 실행 × CDP 씬 그래프 역컴파일)
│   └── vendor/
│       └── opengestalt-floor/                 # 외부 경로 의존성 없이 내장된 CDP Floor 백엔드
├── tests/
│   └── ceiling-taste.test.mjs                 # 31개 자동 단위·통합 테스트
├── docs/
│   └── ARCHITECTURE_AND_PHILOSOPHY.md         # 제1원칙 설계 철학 및 분석 문서
├── ceiling-poc/                               # MOTE—4 브랜드 랜딩 PoC (UI 하네스 실증)
├── handbook-poc/                              # SYSTEMS MANUAL — 80rem 북 컨테이너 · 은선 제거 3D 벡터 · 스크롤 6단 폭발 기술 핸드북 PoC
└── architect-poc/                             # MAMO ARCHITECTS — WAM 실측 기반 3-Layer 스텐실 히어로 · Swiper · 2-Layer 시차 PoC
```

---

## 2. Greenfield vs Brownfield 운용 원칙

- **Greenfield (`--mode greenfield`, 신규 사이트·웹앱 제작)**: `Stage 0A (--ux-blueprint)` → `Stage 0~3.5 (Visual-First Keyframe & 1:1 Optical Diff)` → `Stage 4 (--audit-ux + --floor-gate)` 순서로 미감과 UX를 함께 잠급니다.
- **Brownfield UX Surgery (`--mode brownfield`, 기존 서비스 UX 개편)**: 기존 `:root` CSS 토큰·타이포·배경/표면 색·CSP(`style-src 'self'`)를 100% 동결한 채 정보 구조(`L1→L2→L3`), 내비게이션, 드로어/Undo 동선만 개선하고 `--audit-ux --baseline <원본경로>`로 디자인 드리프트를 차단합니다.

---

## 3. 에이전트 스킬 설치

```powershell
cd D:\DesignFlow
npm run install-skill
```

---

## 4. 단계별 워크플로우 (CLI 레퍼런스)

### Stage 0A~0C — UX 정보 감량 · User Flow · 3계층 디자인 시스템 · 스토리보드
```powershell
node scripts/ceiling-taste.mjs --ux-blueprint --profile task-tool --mode brownfield --intent "자산록 대시보드" --features "총 순자산,자산 배분,보유종목 표,거래 등록 폼,CSV 가져오기" --out .ceiling/stage0-ux
node scripts/ceiling-taste.mjs --flow-blueprint --profile task-tool --intent "거래 기록 추가" --steps "대시보드,거래추가,입력후저장,Esc복원" --out .ceiling/stage0-flow
node scripts/ceiling-taste.mjs --system-blueprint --polarity dual --accent "#2454dc" --topic "Editorial Publishing" --font-display "Cormorant Garamond" --font-ui "Jost" --out .ceiling/stage0-system
node scripts/ceiling-taste.mjs --story-blueprint --intent "제품 런치 내러티브" --claims "핵심 선언,현장 포착 트립틱,정밀 사양 모노그래프,배치 예약" --plumb-lines "2.1,34.3,66.7" --idle-loop forbid [--live-blueprint .ceiling/stage1-live/live-reference-blueprint.json] [--allow-multi-pin] --strict --out .ceiling/stage0-story
```

### Stage 0~3 — 전 장르 레퍼런스 수집(`--source diverse`) · 웹 피커(`--pick-refs`) · 공간/모션 역컴파일 · 광학 비교
```powershell
node scripts/ceiling-taste.mjs --harvest --source diverse --count 12 --out .ceiling/stage0-harvest
node scripts/ceiling-taste.mjs --pick-refs --harvest-dir .ceiling/stage0-harvest --port 4174 --wait
node scripts/ceiling-taste.mjs --decompile --space-ref <targetImg> --harvest-file .ceiling/stage0-harvest/harvest.json --live-url https://candelaoffice.com/ --out .ceiling/stage1-decompile
node scripts/ceiling-taste.mjs --decompile-motion --url https://candelaoffice.com/ --out .ceiling/stage1-motion
node scripts/ceiling-taste.mjs --decompile-live (--url <urlOrDir> | --cdp-endpoint http://127.0.0.1:9222 [--url <filter>]) --out .ceiling/stage1-live
node scripts/ceiling-taste.mjs --extract-trajectory --url <urlOrDir> --samples 21 --out .ceiling/stage1-trajectory
node scripts/ceiling-taste.mjs --keyframe-board --keyframes .ceiling/stage2-keyframes/raw --blueprint .ceiling/stage1-decompile/blueprint.json --story-blueprint .ceiling/stage0-story/story-blueprint.json --out .ceiling/stage2-keyframes
node scripts/ceiling-taste.mjs --optical-diff --target <approvedSectionImg> --html ./index.html --section "#field-notes" --size 1440x810 --out .ceiling/stage3-diff
```

### Stage 3.5 & 4 — 궤적·이음새·UX·공예·상호작용·다단계 Flow·디자인 시스템·CDP 공학 게이트
```powershell
node scripts/ceiling-taste.mjs --audit-trajectory --target . --reference .ceiling/stage1-trajectory/trajectory.json --archetype portfolio-immersion --strict --out .ceiling/stage4-trajectory
node scripts/ceiling-taste.mjs --audit-ux --target . --baseline <원본경로> --profile task-tool --strict --out .ceiling/stage4-ux
node scripts/ceiling-taste.mjs --audit-craft --target . --profile task-tool --strict --out .ceiling/stage4-craft
node scripts/ceiling-taste.mjs --audit-interaction --target . --profile task-tool --strict --out .ceiling/stage4-interaction
node scripts/ceiling-taste.mjs --audit-flow --target . [--flow .ceiling/stage0-flow/flow-blueprint.json] --profile task-tool --strict --out .ceiling/stage4-flow
node scripts/ceiling-taste.mjs --audit-system --target . --profile task-tool [--check-dark] --strict --out .ceiling/stage4-system
node scripts/ceiling-taste.mjs --audit-scroll --html ./index.html --steps 7 --size 1440x810 --story-blueprint .ceiling/stage0-story/story-blueprint.json [--allow-multi-pin] --strict --out .ceiling/stage4-scroll-motion
node scripts/ceiling-taste.mjs --floor-gate --target-dir . --story-blueprint .ceiling/stage0-story/story-blueprint.json --scroll-audit .ceiling/stage4-scroll-motion/scroll-audit.json --out .ceiling/stage4-floor --motion --strict
```

---

## 5. 테스트 실행

```powershell
cd D:\DesignFlow
npm test
```
(`tests/ceiling-taste.test.mjs` — 6대 갤러리 피커 · 프리로더 자동 대기 · 양방향(`DOWN`/`UP`) 스크롤 역분석/감사 · 고신장 다단계 섹션 Phase 프로브 · 속도 관성 탐지 · `--allow-multi-pin` · `trajectory-v2` · `REA × CDP` 전페이지 역컴파일 · Flow/Craft/Interaction 게이트 포함 총 39개 테스트)
