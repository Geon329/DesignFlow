/**
 * ANMOK-inspired Top-2 Actionable Redesign Hypotheses & Usability Verification Task
 * Synthesizes concise, concrete engineering/design hypotheses from UX, Craft, and Interaction violations.
 */

const HYPOTHESIS_CATALOG = {
  // UX Cognitive Load & Brownfield Design-Lock (--audit-ux)
  TOP_NAV_OVERLOAD: {
    hypothesis: '상단 내비게이션 핵심 항목을 5개 이하로 압축하고 나머지 유틸·보조 메뉴는 "더보기" 드로어/시트로 내리세요.',
    verificationTask: '첫 방문 사용자가 3초 안에 원하는 1순위 메뉴를 찾고 오클릭 없이 진입하는지 측정하세요.',
  },
  TOP_NAV_CROWDED: {
    hypothesis: '상단 메뉴 중 사용 빈도가 낮은 항목 1~2개를 보조 메뉴나 드롭다운으로 통합해 스캔 피로를 줄이세요.',
    verificationTask: '상단 탭 1회 스캔 시 목적 메뉴를 고르는 데 걸리는 시간과 망설임을 확인하세요.',
  },
  MOBILE_TAB_OVERLOAD: {
    hypothesis: '모바일 하단 탭바를 5개 이하의 핵심 목적지로 제한하고 부가 경로는 "더보기" 바텀 시트로 이동하세요.',
    verificationTask: '390px 모바일 한 손 조작에서 오터치 없이 1초 내에 하단 탭을 전환하는지 확인하세요.',
  },
  MANUAL_FILTER_APPLY_FRICTION: {
    hypothesis: '필터 칩 옆의 수동 "필터 적용" 버튼을 제거하고 칩 클릭 즉시 리스트와 상태가 갱신되도록 전환하세요.',
    verificationTask: '필터 조건 1회 변경 시 필요한 탭 수(1탭)와 결과 반응 지연이 100ms 이하인지 확인하세요.',
  },
  CTA_COLLISION: {
    hypothesis: '첫 뷰포트의 채워진 Primary CTA를 단 1개로 남기고 나머지 경쟁 버튼은 고스트/텍스트 스타일로 위계를 낮추세요.',
    verificationTask: '처음 본 사용자에게 "가장 먼저 누를 버튼"을 물었을 때 100% 동일한 버튼을 1초 내 지목하는지 확인하세요.',
  },
  MISSING_PRIMARY_CTA: {
    hypothesis: '첫 화면 핵심 영역에 명확한 단 1개의 채워진 주 행동 버튼(Primary CTA)을 배치해 다음 행동을 분명히 드러내세요.',
    verificationTask: '첫 진입 후 핵심 과업을 시작하기까지 첫 클릭 시간을 측정하세요.',
  },
  KPI_ECHO_DILUTION: {
    hypothesis: '첫 화면에 중복 노출된 동일 KPI 숫자를 1곳의 L1 히어로 지표로 통합해 시선 분산을 막으세요.',
    verificationTask: '0.5초 시선 노출 테스트 후 사용자가 가장 큰 수치 1개만 정확히 기억하는지 확인하세요.',
  },
  ABOVE_FOLD_INTERACTIVE_OVERLOAD: {
    hypothesis: '첫 뷰포트의 보조 버튼과 필터 컨트롤을 <details>/드로어 등 L3 영역으로 접어 초기 컨트롤 밀도를 예산 이하로 낮추세요.',
    verificationTask: '첫 화면 과업 수행 시 시선 이동 횟수와 첫 동작 전 탐색 시간을 비교하세요.',
  },
  FORM_FIELD_DUMP: {
    hypothesis: '첫 화면에 노출된 5개 이상의 입력 필드를 <dialog> 등록 모달이나 단계별 드로어로 분리하세요.',
    verificationTask: '데이터 조회 과업 중 입력 폼 방해 없이 핵심 지표를 즉시 읽을 수 있는지 확인하세요.',
  },
  L3_OVERVIEW_TABLE_DUMP: {
    hypothesis: '전체 데이터 테이블 행을 5~8행 이하의 요약 슬라이스로 줄이고 전체 내역 및 편집은 드로어나 "전체 보기"로 미루세요.',
    verificationTask: '상위 항목 비교 후 1클릭으로 상세 드로어를 열어 세부 수정까지 완료하는 시간을 측정하세요.',
  },
  WEAK_TYPOGRAPHIC_HIERARCHY: {
    hypothesis: 'L1 핵심 지표/제목 크기를 본문 대비 1.6배 이상으로 키워 0.5초 안에 시선 앵커가 잡히게 만드세요.',
    verificationTask: '화면 축소(멀리 보기) 상태에서 1순위 제목과 본문의 명도/크기 위계가 0.5초 내 분리되는지 확인하세요.',
  },
  FLAT_KPI_HIERARCHY: {
    hypothesis: '동일 크기로 나열된 KPI 카드 중 1개만 주 지표로 키우고 나머지는 보조 행(L2)으로 차등 배치하세요.',
    verificationTask: '사용자가 가장 중요한 현재 상태 수치 1개를 1초 내 올바르게 판독하는지 확인하세요.',
  },
  NO_PROGRESSIVE_DISCLOSURE: {
    hypothesis: '상세 편집과 보조 설정을 <dialog>, <details>, 슬라이드 드로어([data-drawer]) 뒤로 분리해 단계적 노출을 구현하세요.',
    verificationTask: '요약 보기 → 상세 열기 → 닫기 왕복 시 현재 문맥이 유지되는지 확인하세요.',
  },
  HORIZONTAL_OVERFLOW: {
    hypothesis: '데스크톱 및 390px 모바일에서 뷰포트를 넘기는 고정 폭 요소에 min-width: 0 및 반응형 래핑을 적용하세요.',
    verificationTask: '가로 스크롤 제스처 없이 모든 열과 액션 버튼을 읽고 누를 수 있는지 확인하세요.',
  },
  DESIGN_DRIFT_BG_COLOR: {
    hypothesis: '원본 배경 표면 색상을 임의로 변경하지 말고 기존 :root 배경 토큰 그대로 복원하세요.',
    verificationTask: '원본 앱과 나란히 두었을 때 브랜드 톤·야간/주간 표면 일관성이 유지되는지 대조하세요.',
  },
  DESIGN_DRIFT_FONT_FAMILY: {
    hypothesis: '원본 기본 서체를 임의로 대체하지 말고 기존 타이포그래피 선언을 그대로 유지하세요.',
    verificationTask: '본문과 숫자 표의 가독성·문자 폭이 기존 화면과 100% 일치하는지 확인하세요.',
  },
  DESIGN_DRIFT_TEXT_COLOR: {
    hypothesis: '원본 본문 텍스트 색상 토큰을 복원해 기존 명암비와 브랜드 잉크 톤을 유지하세요.',
    verificationTask: '모든 본문과 보조 메타 텍스트의 대비가 기존 화면과 동일하게 유지되는지 확인하세요.',
  },
  DESIGN_DRIFT_CSS_TOKENS: {
    hypothesis: '기존 :root CSS 커스텀 프로퍼티 정의와 값을 훼손하지 말고 기존 토큰만 참조해 UX 요소를 구성하세요.',
    verificationTask: '테마 전환 및 기존 타 탭 화면의 스타일이 전혀 깨지지 않았는지 전수 확인하세요.',
  },
  DESIGN_DRIFT_INLINE_STYLE_CSP: {
    hypothesis: '새로 추가한 DOM의 인라인 style="" 속성을 제거하고 외부 CSS 클래스로 옮겨 엄격한 style-src CSP를 준수하세요.',
    verificationTask: '브라우저 콘솔 CSP 위반 경고 0건 상태에서 모든 드로어와 동적 UI가 정상 스타일링되는지 확인하세요.',
  },

  // Craft: Typography, UX Writing, Iconography, Design System (--audit-craft)
  TYPO_FONT_CHAOS: {
    hypothesis: '화면에 혼재된 4종 이상의 폰트 패밀리를 Display/Body/Mono 2~3종 체계로 통일하세요.',
    verificationTask: '페이지 전체에서 제목·본문·코드/숫자 역할별 서체가 일관되게 구분되는지 스캔 테스트를 수행하세요.',
  },
  TYPO_CJK_MISSING_KEEP_ALL: {
    hypothesis: '한글 본문/카드 블록에 word-break: keep-all을 적용해 단어 중간 잘림으로 인한 가독성 저하를 막으세요.',
    verificationTask: '모바일(390px)과 데스크톱 카드에서 한글 문장이 조사/음절 단위로 부자연스럽게 끊기지 않는지 확인하세요.',
  },
  TYPO_MEASURE_TOO_WIDE: {
    hypothesis: '본문 문단(<p>)에 max-width: 58ch~65ch를 설정해 한 줄이 과도하게 길어져 시선을 놓치는 문제를 없애세요.',
    verificationTask: '3문장 이상 연속된 본문을 읽을 때 다음 줄 시작점을 잃지 않고 끝까지 완독하는지 확인하세요.',
  },
  TYPO_TIGHT_LINE_HEIGHT: {
    hypothesis: '본문 및 리스트(<=20px)의 line-height를 1.45~1.65 이상으로 확보해 줄 간 엉킴을 해소하세요.',
    verificationTask: '한글/영문 혼용 문단을 5초간 훑어볼 때 위아래 줄 글자가 붙어 보이지 않는지 확인하세요.',
  },
  TYPO_MISSING_TABULAR_NUMS: {
    hypothesis: '테이블 수치와 KPI 숫자 영역에 font-variant-numeric: tabular-nums를 적용해 세로 자릿수를 수직 정렬하세요.',
    verificationTask: '행 간 숫자 크기 비교 시 자릿수가 흔들리지 않고 1초 안에 대소를 판별할 수 있는지 확인하세요.',
  },
  TYPO_SCALE_FRAGMENTATION: {
    hypothesis: '중구난방으로 흩어진 폰트 크기를 6~8단계의 명확한 Type Scale 토큰으로 통합하세요.',
    verificationTask: '동일 계층의 카드 제목과 보조 라벨 크기가 화면 전체에서 1px 오차 없이 일치하는지 확인하세요.',
  },
  TYPO_WEAK_HEADING_SCALE: {
    hypothesis: '대표 헤드라인(h1)의 크기를 본문 대비 1.5배 이상으로 키워 문서 시작점이 명확히 인지되게 하세요.',
    verificationTask: '페이지 진입 0.5초 만에 사용자가 화면의 주제를 한 단어로 말할 수 있는지 확인하세요.',
  },
  WRITING_VAGUE_CTA_LABEL: {
    hypothesis: '"확인/제출/클릭/OK" 같은 모호한 버튼 라벨을 "거래 저장/PDF 내보내기"처럼 행동 결과가 보이는 구체 동사로 바꾸세요.',
    verificationTask: '주변 맥락 문장을 가리고 버튼 라벨만 보여주었을 때 눌렀을 때 벌어질 결과를 사용자가 맞추는지 확인하세요.',
  },
  WRITING_PLACEHOLDER_LEAK: {
    hypothesis: '화면 텍스트에 남아있는 Lorem ipsum, TODO, TBD, 샘플 더미 문구를 실제 도메인 카피로 즉시 교체하세요.',
    verificationTask: '전체 화면을 캡처해 미완성 더미 텍스트나 개발자용 메모가 0건인지 검수하세요.',
  },
  WRITING_DEAD_END_STATE_COPY: {
    hypothesis: 'Empty/Error 상태 문구에 원인 설명 1줄과 즉시 복구 가능한 다음 행동 버튼을 함께 배치해 막다른 길을 없애세요.',
    verificationTask: '빈 상태/오류 상태 화면에서 사용자가 도움말 없이 다음 복구 버튼을 2초 내 찾는지 확인하세요.',
  },
  ICON_STROKE_INCONSISTENCY: {
    hypothesis: '화면 내 SVG 아이콘의 stroke-width(예: 1.5px 또는 2px)를 단일 규격으로 통일해 이질감을 제거하세요.',
    verificationTask: '툴바·네비게이션 아이콘을 나란히 보았을 때 한 세트의 아이콘 패밀리처럼 선 굵기가 균일한지 확인하세요.',
  },
  ICON_UNLABELED_BUTTON: {
    hypothesis: '텍스트 없는 아이콘 전용 버튼/링크에 의미가 분명한 aria-label(또는 title)을 부여하세요.',
    verificationTask: '스크린 리더 또는 키보드 Tab 탐색 시 모든 아이콘 버튼의 목적이 음성/라벨로 읽히는지 확인하세요.',
  },
  SYSTEM_ZERO_DESIGN_TOKENS: {
    hypothesis: '하드코딩된 색상/여백 값을 :root 시맨틱 CSS 변수(--bg, --surface, --ink, --accent, --space-*) 체계로 추출하세요.',
    verificationTask: '루트 토큰 1개(--accent 등)만 변경했을 때 페이지 전체 강조색이 일관되게 반영되는지 확인하세요.',
  },
  SYSTEM_CHAOTIC_SPACING: {
    hypothesis: '불규칙한 padding/gap 수치를 4px/8px 배수 스페이싱 토큰(4, 8, 12, 16, 24, 32px)으로 정렬하세요.',
    verificationTask: '인접 카드와 섹션의 내·외부 여백 리듬이 눈으로 보아도 균일하게 맞는지 확인하세요.',
  },
  ASSET_TRUNCATED_EDGE_CROP: {
    hypothesis: '뷰포트 경계에 반쯤 잘린 스트립(예: 1200×110)을 크롭해 본문 섹션에 쓰지 말고, 온전한 표지·도판 에셋으로 교체하세요.',
    verificationTask: '모든 섹션 이미지의 상·하단이 잘림 없이 완전한 개체(표지 전체·온전한 사진)로 렌더링되는지 확인하세요.',
  },
  WHITESPACE_CRAMPED_SECTIONS: {
    hypothesis: '에디토리얼 섹션 상하 패딩(--section-pad-y)을 최소 56~88px 이상으로 확보해 섹션 간 호흡 여백과 위계 분리를 명확히 만드세요.',
    verificationTask: '0%→100% 전체 스크롤 뷰에서 각 섹션 전환부에 답답함 없이 충분한 호흡 여백이 느껴지는지 확인하세요.',
  },

  // Interaction: State Design, IxD, Mobile Ergonomics, Deep A11y (--audit-interaction)
  IXD_ZERO_HOVER_AFFORDANCE: {
    hypothesis: '버튼과 인터랙티브 요소에 :hover 상태 변화(배경 명도·테두리·opacity·underline 등)와 150ms 내외 transition을 추가하세요.',
    verificationTask: '마우스를 올렸을 때 클릭 가능한 요소와 정적 텍스트가 0.2초 내 시각적으로 구분되는지 확인하세요.',
  },
  IXD_SLUGGISH_OR_LAYOUT_TRANSITION: {
    hypothesis: 'width/height/top/margin/padding 대신 transform/opacity/color만 transition하고 지속 시간을 150~300ms로 줄이세요.',
    verificationTask: '호버/토글 반복 시 주변 레이아웃이 출렁거리지 않고 즉각 반응하는지 확인하세요.',
  },
  A11Y_MISSING_MAIN_LANDMARK: {
    hypothesis: '본문 핵심 콘텐츠를 <main> 랜드마크로 감싸 키보드·보조기기 사용자가 내비게이션을 건너뛸 수 있게 하세요.',
    verificationTask: '스크린 리더 랜드마크 탐색에서 본문 메인 영역으로 1번에 점프 가능한지 확인하세요.',
  },
  A11Y_KEYBOARD_FOCUS_BROKEN: {
    hypothesis: '인터랙티브 요소의 focusable 속성과 명확한 :focus-visible 아웃라인 링을 복구해 키보드 단독 조작을 보장하세요.',
    verificationTask: '마우스 없이 Tab/Shift+Tab만으로 첫 CTA와 모달 열기까지 막힘 없이 도달하는지 확인하세요.',
  },
  A11Y_COLOR_ONLY_STATUS: {
    hypothesis: '색상으로만 상태를 구분하는 뱃지·변화량에 텍스트 단어, +/- 부호, 또는 방향 화살표(▲/▼)를 함께 표기하세요.',
    verificationTask: '화면을 흑백(그레이스케일) 필터로 보았을 때도 모든 상승/하락/경고 상태를 오해 없이 판독하는지 확인하세요.',
  },
  A11Y_MODAL_FOCUS_ESCAPE: {
    hypothesis: '모달/드로어가 열려 있는 동안 Tab 포커스가 배경 페이지로 빠져나가지 않도록 포커스 트랩(Focus Trap)을 구현하세요.',
    verificationTask: '모달 안에서 Tab을 8회 이상 눌러도 포커스가 모달 내부 첫/끝 요소 안에서만 순환하는지 확인하세요.',
  },
  A11Y_MODAL_NO_ESCAPE_CLOSE: {
    hypothesis: '열려 있는 모달·드로어가 Escape 키 입력 시 즉시 닫히도록 keydown/cancel 리스너를 연결하세요.',
    verificationTask: '모달 오픈 상태에서 Esc 키를 눌러 0.3초 내 닫히고 원래 작업 맥락으로 돌아오는지 확인하세요.',
  },
  A11Y_MODAL_NO_FOCUS_RESTORE: {
    hypothesis: '모달·드로어가 닫힐 때 직전에 모달을 열었던 트리거 버튼으로 focus()를 명시적으로 복원하세요.',
    verificationTask: '키보드로 모달을 열어 Esc로 닫은 뒤 Tab을 눌렀을 때 원래 버튼 다음 요소로 이어지는지 확인하세요.',
  },
  STATE_ZERO_EDGE_STATES: {
    hypothesis: '데이터 0건(Empty), 로딩(Loading/Skeleton), 오류 및 재시도(Error) 상태 뷰와 window.__designflowSetState 훅을 구현하세요.',
    verificationTask: '네트워크 0건·지연·실패 조건에서 빈 흰 화면 대신 명확한 안내와 재시도 동선이 뜨는지 확인하세요.',
  },
  STATE_INCOMPLETE_EDGE_MATRIX: {
    hypothesis: '누락된 나머지 엣지 상태(Empty/Loading/Error 중 빈 항목)를 추가해 3대 상태 매트릭스를 완성하세요.',
    verificationTask: '데이터 없음과 서버 오류 두 시나리오 모두에서 사용자가 이탈 없이 복구 행동을 찾는지 확인하세요.',
  },
  STATE_MISSING_FEEDBACK_LIVE_REGION: {
    hypothesis: '저장·삭제·복사 결과를 알리는 aria-live="polite" 토스트 또는 [role="status"] 알림 영역(가능하면 실행 취소 포함)을 추가하세요.',
    verificationTask: '작업 실행 직후 0.5초 내에 성공/실패 여부와 복구 수단이 화면과 보조기기에 함께 전달되는지 확인하세요.',
  },
  MOBILE_HORIZONTAL_OVERFLOW: {
    hypothesis: '390px 모바일 뷰포트에서 overflow-x를 유발하는 고정 폭 테이블/이미지에 스크롤 래퍼 또는 1열 스택 레이아웃을 적용하세요.',
    verificationTask: '실제 390px 화면에서 좌우 흔들림 없이 세로 스크롤만으로 모든 카드와 표를 확인하는지 검증하세요.',
  },
  MOBILE_TOUCH_TARGET_LT_44: {
    hypothesis: '모바일 터치 타깃의 최소 높이와 너비를 44×44px 이상으로 확장해 엄지 오터치를 방지하세요.',
    verificationTask: '390px 화면에서 주요 탭과 필터 칩을 엄지로 10회 연속 탭할 때 오클릭이 0회인지 확인하세요.',
  },
  MOBILE_TOUCH_CROWDING: {
    hypothesis: '인접한 소형 버튼들 사이에 최소 8px 이상의 gap을 확보해 잘못 눌리는 인접 타깃 간섭을 없애세요.',
    verificationTask: '서로 붙어 있는 수정/삭제 또는 필터 버튼 조작 시 인접 버튼이 대신 눌리지 않는지 확인하세요.',
  },
  MOBILE_PRIMARY_CTA_HARD_REACH: {
    hypothesis: '모바일에서 주 행동 버튼(Primary CTA)을 하단 고정 바 또는 엄지 도달 영역(화면 하단 55%)에 배치하세요.',
    verificationTask: '한 손으로 스마트폰을 쥔 상태에서 자세를 바꾸지 않고 주 행동 버튼을 1초 내 누를 수 있는지 확인하세요.',
  },

  // Multi-Step User Flow & Synthetic Usability (--audit-flow)
  FLOW_STEP_FAILURE: {
    hypothesis: '과업 흐름 중 실패한 단계의 대상 컨트롤 노출·클릭 가능 상태·완료 조건 DOM 반영을 수정해 과업 완수를 복구하세요.',
    verificationTask: '처음 보는 사용자가 도움 없이 해당 다단계 과업을 끝까지(100%) 완수하는지 측정하세요.',
  },
  FLOW_DEAD_CLICK_STEP: {
    hypothesis: '클릭 후 URL·스크롤·DOM·모달 상태 변화가 전혀 없는 데드 클릭 요소에 실제 핸들러와 즉각적인 상태 피드백을 연결하세요.',
    verificationTask: '사용자가 해당 컨트롤을 1회 클릭했을 때 0.2초 이내에 다음 단계 전환이나 피드백이 나타나는지 확인하세요.',
  },
  FLOW_EXCESSIVE_STEP_COUNT: {
    hypothesis: '6단계를 초과하는 불필요한 중간 확인·페이지 이동을 인라인 편집이나 1클릭 드로어로 합쳐 과업 경로를 5단계 이내로 단축하세요.',
    verificationTask: '수정 전후 동일 과업 완수까지 걸리는 총 클릭 수와 소요 시간을 비교하세요.',
  },
  FLOW_HIGH_FITTS_FRICTION: {
    hypothesis: '직전 동작 위치와 다음 행동 버튼 사이의 물리적 거리를 줄이거나 버튼 클릭 면적을 키워 피츠의 법칙 난이도(ID <= 6.2)를 낮추세요.',
    verificationTask: '연속 조작 시 마우스/엄지 이동 동선이 한 시야 권역 안에서 자연스럽게 이어지는지 확인하세요.',
  },
  FLOW_MISSING_WAYFINDING_STATE: {
    hypothesis: '내비게이션 탭과 단계 표시에 [aria-current], [aria-selected="true"] 또는 명확한 활성 스타일을 부여해 현재 위치를 즉시 알리세요.',
    verificationTask: '사용자에게 현재 어느 메뉴/단계에 있는지 물었을 때 1초 내 정확히 답하는지 확인하세요.',
  },
  FLOW_BROKEN_BACK_RESTORATION: {
    hypothesis: '모달 닫기(Esc) 또는 뒤로가기(history.back) 후 화면 붕괴나 빈 화면이 발생하지 않도록 직전 경로·필터·스크롤 문맥을 복원하세요.',
    verificationTask: '상세 진입 → 뒤로가기 왕복 시 방금 보던 위치와 조건이 유실되지 않는지 확인하세요.',
  },

  // 3-Tier Design System, Component Matrix, Proximity & Polarity Parity (--audit-system)
  SYS_NO_SEMANTIC_TOKENS: {
    hypothesis: '원시 색상 대신 --bg-canvas, --bg-surface, --ink-primary, --action-primary 등 역할 기반 2단계 시맨틱 CSS 토큰을 :root에 정의하세요.',
    verificationTask: '시맨틱 토큰 수정만으로 서피스·잉크·강조색 테마 전환이 한 번에 동작하는지 확인하세요.',
  },
  SYS_PRIMITIVE_LEAK_TO_COMPONENTS: {
    hypothesis: '컴포넌트 CSS가 --p-* / --blue-* 원시 팔레트 토큰을 직접 참조하지 말고 --action-primary 같은 시맨틱 토큰을 경유하도록 교체하세요.',
    verificationTask: '브랜드/테마 변경 시 개별 컴포넌트 CSS를 1줄도 수정하지 않고 재테마링되는지 확인하세요.',
  },
  SYS_MISSING_DISABLED_STATE: {
    hypothesis: 'button:disabled에 명확한 불투명도(opacity <= 0.5)·배경/글자 감쇠 및 cursor: not-allowed를 정의해 조작 불가 상태를 구분하세요.',
    verificationTask: '비활성 버튼과 활성 버튼이 나란히 있을 때 클릭 불가 상태를 즉시 구별하는지 확인하세요.',
  },
  SYS_FLAT_BUTTON_VARIANTS: {
    hypothesis: '화면 내 모든 버튼에 동일한 채움 배경을 쓰지 말고 Primary(1개) / Secondary(외곽선) / Ghost(텍스트) 변형 위계를 분리하세요.',
    verificationTask: '4개 이상의 액션 버튼이 함께 있을 때 1순위 행동과 보조 행동이 0.5초 내 구분되는지 확인하세요.',
  },
  SYS_DESTRUCTIVE_LOOKS_LIKE_PRIMARY: {
    hypothesis: '삭제·초기화·해지 등 파괴적 버튼이 일반 Primary CTA와 같은 색으로 보이지 않도록 위험(Danger) 토큰이나 고스트-위험 스타일로 격리하세요.',
    verificationTask: '파괴적 버튼과 저장 버튼이 나란히 있을 때 실수로 삭제 버튼을 누르지 않는지 확인하세요.',
  },
  SYS_MISSING_INPUT_ERROR_STATE: {
    hypothesis: '입력 폼의 :invalid 및 [aria-invalid="true"] 상태(붉은 테두리·배경 틴트·오류 메시지) 스타일을 정의하세요.',
    verificationTask: '잘못된 값을 입력했을 때 어느 필드가 왜 오류인지 1초 내 시각적으로 인지되는지 확인하세요.',
  },
  SYS_INCONSISTENT_CARD_RADIUS: {
    hypothesis: '동일 레벨의 형제 카드·패널 모서리 반경(border-radius)을 --radius-md 단일 토큰으로 통일하세요.',
    verificationTask: '그리드 내 인접 카드들의 모서리 곡률이 일관되게 정렬되어 있는지 검수하세요.',
  },
  SYS_PROXIMITY_LAW_VIOLATION: {
    hypothesis: '폼 라벨과 자기 입력칸 간격을 직전 필드 그룹 간 여백보다 좁게 유지해 게슈탈트 근접성 법칙을 지키세요.',
    verificationTask: '여러 입력칸이 세로로 나열됐을 때 어느 라벨이 어느 입력칸의 제목인지 혼동이 없는지 확인하세요.',
  },
  SYS_DARK_MODE_CONTRAST_COLLAPSE: {
    hypothesis: '다크 모드([data-theme="dark"] / prefers-color-scheme: dark)에서 본문·카드 대비(WCAG >= 4.5:1)와 표면 층위(바닥 < 카드)를 교정하세요.',
    verificationTask: '다크 모드 전환 상태에서 모든 카드 경계와 보조 텍스트가 어둠에 묻히지 않고 읽히는지 확인하세요.',
  },
  ART_TEXT_ON_MEDIA_UNPROTECTED: {
    hypothesis: '사진·영상 위에 겹치는 텍스트 뒤에 그라디언트 스크림(linear-gradient) 또는 반투명 백드롭을 넣어 배경 피사체 밝기와 무관하게 가독성을 확보하세요.',
    verificationTask: '가장 밝은 배경 이미지 영역 위에서도 헤드라인과 본문이 4.5:1 이상 대비로 읽히는지 확인하세요.',
  },

  // Continuous Trajectory & Journey Flow (--audit-trajectory & v0.11.0 --audit-flow)
  TRAJECTORY_PACING_WAVE_DRIFT: {
    hypothesis: '전체 스크롤 0%~100% 구간의 미디어·그래픽 색면·여백 호흡 파형을 래퍼런스 궤적에 맞춰 재조정하고 중간 구간의 단조로운 카드 나열을 제거하세요.',
    verificationTask: '래퍼런스와 결과물의 8구간 타임라인 스트립을 나란히 두고 0%~100% 호흡 리듬이 일치하는지 대조하세요.',
  },
  TRAJECTORY_DISPLAY_SCALE_COLLAPSE: {
    hypothesis: '대형 디스플레이 타이포그래피(clamp 2.5rem~5.5rem)의 크기 긴장감을 복원해 본문 대비 3배 이상의 위계를 유지하세요.',
    verificationTask: '스크롤 중 각 챕터 제목이 첫인상과 동일하게 시선 앵커 역할을 하는지 확인하세요.',
  },
  TRAJECTORY_MISSING_PHASE_TRANSITION: {
    hypothesis: '히어로 색면 블록이 스크롤에 따라 실사 미디어 마스크 창으로 전환되거나 키네틱 키워드 리듬이 살아나는 상전이 연출을 구현하세요.',
    verificationTask: '상단 0%~15% 구간을 천천히 스크롤할 때 정적 박스가 아니라 화면 역할 전환이 매끄럽게 일어나는지 확인하세요.',
  },
  TRAJECTORY_MISSING_CARRIER_PARALLAX: {
    hypothesis: '섹션 경계를 관통해 GPU translate3d로 시차를 만드는 연결 그래픽/스네이크 패럴랙스 트랙을 추가하세요.',
    verificationTask: '중하단 챕터를 스크롤할 때 색면 리본과 실사 이미지가 서로 다른 속도로 엇갈리며 호흡하는지 확인하세요.',
  },
  TRAJECTORY_MATERIALITY_COLLAPSE: {
    hypothesis: '평면 벡터·SVG·임시 일러스트 대체를 금지하고 고해상도 실사 건축 사진 또는 실사 영상 에셋을 연결해 평면 색면과의 물성 대비를 복구하세요.',
    verificationTask: '순수 평면 컬러 블록과 고엔트로피 실사 이미지가 한 화면에서 선명한 대비를 이루는지 확인하세요.',
  },
  TRAJECTORY_ALIEN_SAAS_WIDGET: {
    hypothesis: '에디토리얼·포트폴리오 몰입 여정(L1 캔버스)에 끼어든 KPI 숫자판, 계산기, 검색 입력창, 표 위젯을 제거하거나 L2 검색/모노그래프 시트로 격리하세요.',
    verificationTask: '메인 스크롤 흐름 중 SaaS 대시보드처럼 시선과 감상을 끊는 이질적 위젯이 0개인지 확인하세요.',
  },
  FLOW_SCROLL_CONTEXT_LOST: {
    hypothesis: '상세 모노그래프·드로어를 열었다가 Esc 또는 닫기로 복귀할 때 직전 window.scrollY 위치와 문맥을 100% 보존하세요.',
    verificationTask: '페이지 중간(40%~70%)에서 프로젝트를 열어 확인한 뒤 닫았을 때 화면이 맨 위로 튀지 않고 보던 위치로 돌아오는지 검증하세요.',
  },
  FLOW_ANCHOR_DISCONTINUITY: {
    hypothesis: '클릭한 프로젝트의 제목과 대표 사진이 열리는 상세 모노그래프 시트와 시각적으로 이어지도록 맥락을 연결하세요.',
    verificationTask: '대표작 카드를 눌렀을 때 선택한 그 작품의 사진과 제목으로 자연스럽게 확장되는지 확인하세요.',
  },
  FLOW_ALIEN_DASHBOARD_POLLUTION: {
    hypothesis: 'portfolio-immersion 아키타입의 L1 화면에서 대시보드 표·숫자 요약 카드·범위 슬라이더를 제거해 공간 몰입 여정을 유지하세요.',
    verificationTask: '사용자 여정 전체에서 감상·탐색 흐름을 깨는 관리 도구 위젯이 나타나지 않는지 확인하세요.',
  },
  TRAJECTORY_HERO_STATIC_OR_UNDERSIZED: {
    hypothesis: '히어로 스테이지가 정지 상태이거나 첫 화면을 78% 미만만 점유하고 있습니다. 스크롤 없이 1초 내 자율 모션·시네마가 점화되는 풀블리드 히어로로 재구성하세요.',
    verificationTask: 'y=0 정지 상태에서 1.1초 대기 시 히어로 내부 영상·캔버스 릴이 자율 재생되며 뷰포트 대부분을 점유하는지 확인하세요.',
  },
  TRAJECTORY_MISSING_LAYER_OCCLUSION: {
    hypothesis: '색면 모노그램과 사진이 분리되어 평면적으로 배치되었습니다. 백그라운드 대형 모노그램([data-snake-back]) 앞을 노치 사진([data-occlusion-front])이 스크롤로 가리며 지나가는 2레이어 차폐 구조를 복원하세요.',
    verificationTask: '스크롤 구간에 따라 전경 사진의 .pattern-gap 노치가 배면 컬러 블록을 가리는 겹침 높이가 45px 이상 변하는지 확인하세요.',
  },
  TRAJECTORY_TYPO_SCALE_MISMATCH: {
    hypothesis: '레퍼런스 대비 본문·리드 타이포 스케일이 축소되었거나 62ch 제한으로 리드 문단 폭이 잘렸습니다. 풀폭 리드(54px)와 30px/80px/102px 위계를 회복하세요.',
    verificationTask: '리드 문단이 컨테이너 전폭(85% 이상)으로 흐르며 102px/80px/54px/30px 스케일이 유지되는지 확인하세요.',
  },
  TRAJECTORY_BOXED_BUTTON_POLLUTION: {
    hypothesis: 'L1 화면(<main>/<footer>)에 박스형/채움형 버튼이 과도하게 노출되었습니다. 보조 액션은 언더라인 텍스트 링크(borderless)로 비우고 컨트롤은 메뉴 다이얼로그로 격리하세요.',
    verificationTask: 'L1 본문과 푸터에 박스형 버튼이 0개이며 메뉴 다이얼로그 내부에서만 도구가 노출되는지 확인하세요.',
  },
};

export function buildRedesignBrief({ auditType, targetLabel, profile = 'task-tool', violations = [] }) {
  const ranked = [...violations]
    .filter((v) => v && v.code)
    .sort((a, b) => ((b.severity === 'critical' ? 1000 : 0) + (b.penalty || 0)) - ((a.severity === 'critical' ? 1000 : 0) + (a.penalty || 0)));

  const seen = new Set();
  const top = [];
  for (const v of ranked) {
    if (seen.has(v.code)) continue;
    seen.add(v.code);
    const meta = HYPOTHESIS_CATALOG[v.code] || {
      hypothesis: `${v.code} 위반 항목(${v.detail || '세부 점검 필요'})을 해소하도록 구조와 스타일을 정리하세요.`,
      verificationTask: '동일 과업의 첫 동작 시간, 오클릭 횟수, 완료 여부를 수정 전후로 비교하세요.',
    };
    top.push({
      slot: top.length === 0 ? 'A' : 'B',
      code: v.code,
      severity: v.severity || 'warning',
      penalty: v.penalty || 0,
      hypothesis: meta.hypothesis,
      verificationTask: meta.verificationTask,
    });
    if (top.length >= 2) break;
  }

  const verificationTask =
    top[0]?.verificationTask ||
    (profile === 'narrative-funnel'
      ? '첫 진입 3초 내 핵심 메시지 1문장 회상률과 첫 스크롤 전환 이탈 여부를 비교하세요.'
      : '동일한 실무 과업(조회 → 필터 → 상세 확인/수정)의 첫 탭까지 걸린 시간, 오클릭 횟수, 완료 여부를 비교하세요.');

  const lines = [
    `DesignFlow · 개선 가설 브리프 (${auditType.toUpperCase()} / ${profile})`,
    `대상: ${targetLabel}`,
  ];
  if (top.length === 0) {
    lines.push('상태: 모든 자동 게이트 통과 — 현재 디자인 시스템과 과업 흐름을 유지하세요.');
  } else {
    for (const h of top) {
      lines.push(`가설 ${h.slot} [${h.code}] ${h.hypothesis}`);
    }
  }
  lines.push(`검증 과제: ${verificationTask}`);

  return {
    schemaVersion: 'designflow-redesign-brief-v1',
    auditType,
    target: targetLabel,
    profile,
    hypotheses: top.map(({ slot, code, severity, penalty, hypothesis }) => ({ slot, code, severity, penalty, hypothesis })),
    verificationTask,
    briefText: lines.join('\n'),
  };
}
