# DesignFlow — Floor × Ceiling Visual-First Web Design Harness (`v0.3.1`)

- **Live PoC Demo**: https://geon329.github.io/DesignFlow/ (`ceiling-poc/index.html`)

**DesignFlow**는 에이전트 기반 웹 디자인에서 발생하는 *"기능과 접근성(하한선)은 멀쩡하지만 뻔한 AI·SaaS 템플릿처럼 보이는 문제"*와 *"미감을 추구하다 웹 고유의 스크롤·반응형·DOM 품질을 놓치는 문제"*를 동시에 해결하는 독립 실행형 하네스입니다.

- **상한선 미감 엔진 (`Ceiling-Taste Engine v0.3.1`)**: HTML/CSS를 먼저 짜지 않고 **Visual-First Keyframe**과 **10% 좌표 그리드 + 1:1 Optical Diff**로 S티어 레퍼런스의 여백·비율·밀도·모션을 먼저 잠급니다.
- **하한선 공학 게이트 (`OpenGestalt CDP Floor`, 내장됨)**: 헤드리스 Chrome CDP 기반으로 코드 위생(`--check-code`), DOM·포커스 링(`--audit-dom`), AI 슬롭 차단(`--slop-gate`), 클릭·모션 델타(`--audit-motion`)를 결정론적으로 통과시킵니다(`R_pixel` 회귀 페널티는 의도적으로 제외).

---

## 1. 폴더 구조

```text
D:\DesignFlow\
├── README.md                                  # 사용 가이드, 라이브 데모 안내 및 CLI 레퍼런스
├── SKILL.md                                   # 에이전트용 Ceiling-Taste v0.3.1 프로토콜
├── package.json                               # ESM 패키지 (npm test / npm run install-skill)
├── .github/workflows/pages.yml                # GitHub Pages 자동 배포 워크플로우 (./ceiling-poc)
├── scripts/
│   ├── ceiling-taste.mjs                      # 올인원 CLI 엔진
│   └── vendor/
│       └── opengestalt-floor/                 # 외부 경로 의존성 없이 내장된 CDP Floor 백엔드
│           ├── LICENSE
│           ├── gestalt-rl.mjs
│           ├── human-pro-anchor.json
│           └── lib/
├── tests/
│   └── ceiling-taste.test.mjs                 # 7개 자동 단위·통합 테스트
├── docs/
│   └── ARCHITECTURE_AND_PHILOSOPHY.md         # 제1원칙 설계 철학 및 분석 문서
└── ceiling-poc/                               # MOTE—4 실증 PoC (유동 Plumb-Line 그리드 + 1회성 액체 물결)
    ├── index.html
    └── assets/
```

---

## 2. 요구 사항 및 에이전트 스킬 설치

- **필수 환경**: Node.js `20+`, 로컬 Chrome 또는 Edge (`CHROME_PATH` 환경변수로 지정 가능)
- **스킬 설치(로컬 + 글로벌 동시 복사)**:

```powershell
cd D:\DesignFlow
npm run install-skill
```

특정 경로만 지정해 설치하려면:

```powershell
node "D:\DesignFlow\scripts\ceiling-taste.mjs" --install-skill --copy --targets "경로1,경로2"
```

---

## 3. 단계별 워크플로우 (CLI 레퍼런스)

### Stage 0 — 라이브 S티어 레퍼런스 수집 (`--harvest` / `--harvest-scroll`)
```powershell
node scripts/ceiling-taste.mjs --harvest --domain "product,architecture,branding" --count 8 --out .ceiling/stage0-harvest
node scripts/ceiling-taste.mjs --harvest-scroll --html ./ceiling-poc/index.html --slices 4 --size 1440x810 --out .ceiling/stage0-scroll
```

### Stage 1 — 공간 골격 & 색상 지분 역컴파일 (`--decompile`)
```powershell
node scripts/ceiling-taste.mjs --decompile --space-ref <targetImg> --harvest-file .ceiling/stage0-harvest/harvest.json --out .ceiling/stage1-decompile
```

### Stage 2 — 비주얼 키프레임 보드 & 10% 좌표 그리드 (`--keyframe-board`)
```powershell
node scripts/ceiling-taste.mjs --keyframe-board --keyframes .ceiling/stage2-keyframes/raw --blueprint .ceiling/stage1-decompile/blueprint.json --out .ceiling/stage2-keyframes
```

### Stage 3 — 섹션별 1:1 광학 비교 (`--optical-diff --section`)
```powershell
node scripts/ceiling-taste.mjs --optical-diff --target <approvedSectionImg> --html ./ceiling-poc/index.html --section "#field-notes" --size 1440x810 --out .ceiling/stage3-diff-s2
```

### Stage 3.5 — 스크롤·모션·멀티 줌 엄격 검증 (`--audit-scroll --strict`)
- GPU 컴포지터 전환 전용(`layoutThrashTransitions === 0`), 숨겨진 텍스트 0건, 축소 뷰포트(`2160×1400`) 헤드라인 가시성(`zoomOutHiddenHeadings === 0`), 확대 뷰포트(`1024×580`) 캡션 잘림 0건(`zoomInClippedCaptions === 0`)을 검증합니다.
```powershell
node scripts/ceiling-taste.mjs --audit-scroll --html ./ceiling-poc/index.html --steps 7 --size 1440x810 --strict --out .ceiling/stage4-scroll-motion
```

### Stage 4 — 내장 CDP 공학 및 모션 하한선 게이트 (`--floor-gate --motion --strict`)
```powershell
node scripts/ceiling-taste.mjs --floor-gate --target-dir ./ceiling-poc --out .ceiling/stage4-floor --motion --strict
```

---

## 4. 테스트 실행

```powershell
cd D:\DesignFlow
npm test
```
(`tests/ceiling-taste.test.mjs` — `decompile`, `keyframe-board`, `optical-diff`, `floor-gate`, `install-skill`, `harvest-scroll`, `audit-scroll` 총 7개 테스트)
