# DesignFlow — UX Cognitive Budget × Logical Storyboard × Live Motion DNA × Craft & IxD Gates × Floor × Ceiling (`v0.8.0`)

- **Live UI PoC Demo**: https://geon329.github.io/DesignFlow/ (`ceiling-poc/index.html`)

**DesignFlow**는 에이전트 기반 웹·웹앱 디자인에서 발생하는 구조적 문제를 제1원칙으로 해결하는 무의존성 독립 실행형 하네스입니다.

1. **UX 인지 과부하 & 논리적 스토리보드 (`--ux-blueprint` · `--story-blueprint` · `--audit-ux`)**: `task-tool`에서는 **`L1 (0.5초 · 1지표+1행동) → L2 (3초 · <=4 요약) → L3 (드로어·모달·접기)`** 로 감량하고, `narrative-funnel`에서는 시각 스타일 봉인 없이 **`1 Beat = 1 Claim` + 공유 수직 기준선(Plumb Line) + 웹식 이음새 바통**을 먼저 잠급니다.
2. **상한선 미감 (`Ceiling-Taste Engine`)**: HTML/CSS를 먼저 짜지 않고 **Visual-First Keyframe**과 **10% 좌표 그리드(·Plumb Line) + 1:1 Optical Diff**로 S티어 레퍼런스의 여백·비율·모션을 잠급니다.
3. **풀스펙트럼 공예 & 상호작용 검증 (`--audit-craft` · `--audit-interaction` + ANMOK `redesignBrief`)**: 타이포·CJK `keep-all`·`tabular-nums`·UX 라이팅·아이콘 일관성·`:root` 디자인 토큰 위생(`--audit-craft`)과 실시간 호버 IxD·모달 포커스 트랩/Esc/복원·`Empty/Loading/Error` 상태 매트릭스·`390×844` `44px` 터치 인간공학(`--audit-interaction`)을 Chrome CDP로 검증하고, ANMOK식 **상위 2개 개선 가설(A/B) + 사용성 검증 과제**를 자동 생성합니다.
4. **하한선 공학 & 안티-PPT 게이트 (`OpenGestalt CDP Floor` + `--audit-scroll` v2)**: 헤드리스 Chrome CDP 기반으로 코드 위생(`--check-code`), DOM·포커스 링(`--audit-dom`), AI 슬롭 차단(`--slop-gate`), **섹션 이음새(Seam)·수직 기준선 연속성·안티-PPT 스크롤 게이트(`--audit-scroll`)**를 결정론적으로 통과시킵니다.

---

## 1. 폴더 구조

```text
D:\DesignFlow\
├── README.md                                  # 사용 가이드 및 CLI 레퍼런스
├── SKILL.md                                   # 에이전트용 DesignFlow v0.8.0 프로토콜
├── package.json                               # ESM 패키지 (npm test / npm run install-skill)
├── .github/workflows/pages.yml                # GitHub Pages 자동 배포 워크플로우 (./ceiling-poc)
├── scripts/
│   ├── ceiling-taste.mjs                      # 올인원 CLI 엔진
│   ├── lib/                                   # v0.8.0 모듈화 감사 엔진
│   │   ├── hypotheses.mjs                     # ANMOK식 상위 2개 개선 가설 & 검증 과제 빌더
│   │   ├── craft-audit.mjs                    # --audit-craft (타이포·UX라이팅·아이콘·토큰)
│   │   └── interaction-audit.mjs              # --audit-interaction (상태·IxD·모바일·심화 A11y)
│   └── vendor/
│       └── opengestalt-floor/                 # 외부 경로 의존성 없이 내장된 CDP Floor 백엔드
├── tests/
│   └── ceiling-taste.test.mjs                 # 20개 자동 단위·통합 테스트
├── docs/
│   └── ARCHITECTURE_AND_PHILOSOPHY.md         # 제1원칙 설계 철학 및 분석 문서
└── ceiling-poc/                               # MOTE—4 브랜드 랜딩 PoC (UI 하네스 실증)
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

### Stage 0A — UX 정보 감량 (`--ux-blueprint`) & 논리적 스토리보드 + 모션 계약 (`--story-blueprint`)
```powershell
node scripts/ceiling-taste.mjs --ux-blueprint --profile task-tool --mode brownfield --intent "자산록 대시보드" --features "총 순자산,자산 배분,보유종목 표,거래 등록 폼,CSV 가져오기" --out .ceiling/stage0-ux
node scripts/ceiling-taste.mjs --story-blueprint --intent "제품 런치 내러티브" --claims "핵심 선언,현장 포착 트립틱,정밀 사양 모노그래프,배치 예약" --plumb-lines "2.1,34.3,66.7" --idle-loop forbid --strict --out .ceiling/stage0-story
```

### Stage 0~3 — 레퍼런스 수집, 공간 역컴파일, 키프레임 잠금, 광학 비교
```powershell
node scripts/ceiling-taste.mjs --harvest --domain "product,architecture,branding" --count 8 --out .ceiling/stage0-harvest
node scripts/ceiling-taste.mjs --decompile --space-ref <targetImg> --harvest-file .ceiling/stage0-harvest/harvest.json --live-url https://candelaoffice.com/ --out .ceiling/stage1-decompile
node scripts/ceiling-taste.mjs --decompile-motion --url https://candelaoffice.com/ --out .ceiling/stage1-motion
node scripts/ceiling-taste.mjs --keyframe-board --keyframes .ceiling/stage2-keyframes/raw --blueprint .ceiling/stage1-decompile/blueprint.json --story-blueprint .ceiling/stage0-story/story-blueprint.json --out .ceiling/stage2-keyframes
node scripts/ceiling-taste.mjs --optical-diff --target <approvedSectionImg> --html ./index.html --section "#field-notes" --size 1440x810 --out .ceiling/stage3-diff
```

### Stage 3.5 & 4 — 이음새·Plumb-Line·안티-PPT + UX + 공예(`--audit-craft`) + 상호작용(`--audit-interaction`) + CDP 공학 게이트
```powershell
node scripts/ceiling-taste.mjs --audit-ux --target . --baseline <원본경로> --profile task-tool --strict --out .ceiling/stage4-ux
node scripts/ceiling-taste.mjs --audit-craft --target . --profile task-tool --strict --out .ceiling/stage4-craft
node scripts/ceiling-taste.mjs --audit-interaction --target . --profile task-tool --strict --out .ceiling/stage4-interaction
node scripts/ceiling-taste.mjs --audit-scroll --html ./index.html --steps 7 --size 1440x810 --story-blueprint .ceiling/stage0-story/story-blueprint.json --strict --out .ceiling/stage4-scroll-motion
node scripts/ceiling-taste.mjs --floor-gate --target-dir . --story-blueprint .ceiling/stage0-story/story-blueprint.json --scroll-audit .ceiling/stage4-scroll-motion/scroll-audit.json --out .ceiling/stage4-floor --motion --strict
```

---

## 5. 테스트 실행

```powershell
cd D:\DesignFlow
npm test
```
(`tests/ceiling-taste.test.mjs` — UX/Story Blueprint · Motion Contract Lock · Live Motion Decompiler · Craft(타이포/라이팅/아이콘/토큰) · Interaction(상태/IxD/모바일/A11y) · Brownfield 보존 게이트 포함 총 20개 테스트)
