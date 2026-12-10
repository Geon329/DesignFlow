# DesignFlow — UX Cognitive Budget × Floor × Ceiling Web Design Harness (`v0.4.0`)

- **Live UI PoC Demo**: https://geon329.github.io/DesignFlow/ (`ceiling-poc/index.html`)

**DesignFlow**는 에이전트 기반 웹·웹앱 디자인에서 발생하는 세 가지 구조적 문제를 제1원칙으로 해결하는 독립 실행형 하네스입니다.

1. **UX 인지 과부하 (`--ux-blueprint` + `--audit-ux`)**: DB 컬럼과 기능을 첫 화면에 다 쏟지 않고 **`L1 (0.5초 · 1지표+1행동) → L2 (3초 · <=4 요약) → L3 (드로어·모달·접기)`** 로 먼저 감량한 뒤 CDP로 정량 검증합니다.
2. **상한선 미감 (`Ceiling-Taste Engine`)**: HTML/CSS를 먼저 짜지 않고 **Visual-First Keyframe**과 **10% 좌표 그리드 + 1:1 Optical Diff**로 S티어 레퍼런스의 여백·비율·모션을 잠급니다.
3. **하한선 공학 게이트 (`OpenGestalt CDP Floor`, 내장됨)**: 헤드리스 Chrome CDP 기반으로 코드 위생(`--check-code`), DOM·포커스 링(`--audit-dom`), AI 슬롭 차단(`--slop-gate`), 클릭·모션 델타(`--audit-motion`), 멀티 줌(`--audit-scroll`)을 결정론적으로 통과시킵니다.

---

## 1. 폴더 구조

```text
D:\DesignFlow\
├── README.md                                  # 사용 가이드 및 CLI 레퍼런스
├── SKILL.md                                   # 에이전트용 DesignFlow v0.4.0 프로토콜
├── package.json                               # ESM 패키지 (npm test / npm run install-skill)
├── .github/workflows/pages.yml                # GitHub Pages 자동 배포 워크플로우 (./ceiling-poc)
├── scripts/
│   ├── ceiling-taste.mjs                      # 올인원 CLI 엔진
│   └── vendor/
│       └── opengestalt-floor/                 # 외부 경로 의존성 없이 내장된 CDP Floor 백엔드
├── tests/
│   └── ceiling-taste.test.mjs                 # 10개 자동 단위·통합 테스트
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

### Stage 0A — UX 정보 감량 & 동선 설계 (`--ux-blueprint`)
```powershell
node scripts/ceiling-taste.mjs --ux-blueprint --profile task-tool --mode brownfield --intent "자산록 대시보드" --features "총 순자산,자산 배분,보유종목 표,거래 등록 폼,CSV 가져오기" --out .ceiling/stage0-ux
```

### Stage 0~3 — 레퍼런스 수집, 공간 역컴파일, 키프레임 잠금, 광학 비교
```powershell
node scripts/ceiling-taste.mjs --harvest --domain "product,architecture,branding" --count 8 --out .ceiling/stage0-harvest
node scripts/ceiling-taste.mjs --decompile --space-ref <targetImg> --harvest-file .ceiling/stage0-harvest/harvest.json --out .ceiling/stage1-decompile
node scripts/ceiling-taste.mjs --keyframe-board --keyframes .ceiling/stage2-keyframes/raw --blueprint .ceiling/stage1-decompile/blueprint.json --out .ceiling/stage2-keyframes
node scripts/ceiling-taste.mjs --optical-diff --target <approvedSectionImg> --html ./index.html --section "#field-notes" --size 1440x810 --out .ceiling/stage3-diff
```

### Stage 3.5 & 4 — 스크롤/멀티줌 + UX 인지부하(·디자인 보존) + CDP 공학 게이트
```powershell
node scripts/ceiling-taste.mjs --audit-ux --target . --baseline <원본경로> --profile task-tool --strict --out .ceiling/stage4-ux
node scripts/ceiling-taste.mjs --audit-scroll --html ./index.html --steps 7 --size 1440x810 --strict --out .ceiling/stage4-scroll-motion
node scripts/ceiling-taste.mjs --floor-gate --target-dir . --out .ceiling/stage4-floor --motion --strict
```

---

## 5. 테스트 실행

```powershell
cd D:\DesignFlow
npm test
```
(`tests/ceiling-taste.test.mjs` — UX Blueprint · UX Audit · Brownfield 디자인 보존 게이트 포함 총 10개 테스트)
