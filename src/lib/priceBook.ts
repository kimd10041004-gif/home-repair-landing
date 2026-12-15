// ─────────────────────────────────────────────────────────────────────────
// 다다철거 단가표(견적서 도구 catalog.js 「다다철거 단가표 2026. 11. 25.」를 그대로 옮김)
// - 새 관리 화면 견적서의 '단가표에서 고르기'·'철거 종류로 채우기'가 쓴다. 계약서 앱 견적서 도구와 같은 품목·단가·구성.
// - 단가를 바꿀 때는 계약서 앱 catalog.js와 이 파일을 함께 고친다(기본 단가표). 업체마다 다른 단가는 여기 말고
//   업체별 견적 기준(partnerQuote.ts, DB ptn_quote_rules)에 덧씌운다. 기본 단가표는 업체 기준이 바꾸지 않는다.
// - 금액은 원, 부가세 별도. 단가 null = 현장 협의(직접 입력).
// ─────────────────────────────────────────────────────────────────────────

/** [키, 품명, 규격·내용, 단위, 단가(null=협의·직접 입력)] */
export type CatRow = readonly [string, string, string, string, number | null];
export type CatGroup = { label: string; items: readonly CatRow[] };
/** 철거 종류 구성: [키, 수량] (수량 "A" = 면적 따라, null = 직접 입력) */
export type CatTpl = { id: string; label: string; title: string; items: readonly (readonly [string, number | "A" | null])[] };

export const CAT_UPDATED = "2026. 11. 25.";

/** 모든 현장 공통 품목 */
export const CAT_COMMON: readonly CatGroup[] = [
  { label: "기본 · 폐기물", items: [
    ["entry", "기본 진입비", "모든 현장", "현장", 140000],
    ["waste1", "폐기물 반출·처리", "1톤 차량 (혼합)", "대", 380000],
    ["waste25", "폐기물 반출·처리", "2.5톤 차량 (혼합)", "대", 620000],
    ["waste5", "폐기물 반출·처리", "5톤 집게차 (혼합)", "대", 1100000],
    ["guardIn", "보양 (실내·외)", "", "EA", 140000],
    ["guardFloor", "보양 (바닥)", "", "EA", 5000],
    ["standby", "대기료", "", "시간", 9000],
    ["noshow", "펑크비", "당일 취소", "회", 230000],
  ] },
  { label: "주방 철거", items: [
    ["sink", "싱크대 철거", "ㅡ자·ㄱ자·ㄷ자·ㅁ자", "m", 11000],
    ["island", "아일랜드 싱크대 철거", "단독", "set", 28000],
    ["subKitchen", "발코니 보조주방 철거", "", "set", 28000],
    ["fridgeCab", "냉장고장 철거", "", "set", 28000],
    ["appliance", "옵션 기기류 철거", "", "EA", 9000],
    ["quartz", "칸스톤 철거", "천연대리석", "m", 18000],
    ["fridgeDisp", "냉장고 폐기", "", "EA", 45000],
  ] },
  { label: "수납 철거", items: [
    ["shoe", "현관장 철거", "", "자", 12000],
    ["wallCab", "벽박이장·창고장 철거", "", "자", 12000],
    ["tvCab", "거실장 철거", "", "자", 12000],
    ["vanity", "빌트인 화장대 철거", "", "EA", 28000],
    ["singleCab", "기타 단품장 철거", "", "자", 12000],
    ["closet", "붙박이장·장롱 철거", "", "자", 12000],
  ] },
  { label: "창호 · 목공 철거", items: [
    ["bigWin", "거실 분합창 철거", "", "EA", 90000],
    ["smallWin", "작은방 분합창 철거", "", "EA", 75000],
    ["molding", "몰딩 철거", "", "평", 1800],
    ["baseboard", "걸레받이 철거", "", "평", 1800],
    ["door", "도어 철거", "문틀·문짝·문선·인방", "set", 28000],
    ["doorLeaf", "문짝만 철거", "", "EA", 9000],
    ["doorCasing", "문선만 철거", "", "EA", 4500],
    ["sill", "문턱 제거", "문턱 미장 포함", "EA", 28000],
    ["sillPlaster", "문턱 미장", "", "EA", 9000],
    ["midDoor", "중문 철거", "", "set", 55000],
    ["wellCeil", "우물천장 철거", "", "set", 90000],
    ["lightBox", "천장 등박스 철거", "", "set", 45000],
    ["galva", "천장 갈바 철거", "", "m", 45000],
    ["ceilAll", "천장 전체 철거", "", "평", 28000],
    ["louver", "현관 루버 철거", "", "m", 28000],
  ] },
  { label: "벽체 · 타일 · 바닥 철거", items: [
    ["wallLight", "가벽 철거", "경량", "m", 45000],
    ["wallBrick", "조적벽 철거", "날개벽", "m", 90000],
    ["artWood", "아트월 철거 (목공)", "", "m", 28000],
    ["artTile", "아트월 철거 (타일)", "", "m", 45000],
    ["artMarble", "아트월 철거 (대리석)", "", "m", 65000],
    ["kTile", "주방 벽타일 철거", "", "m", 18000],
    ["balTile", "발코니 바닥 타일 철거", "", "㎡", 18000],
    ["entTile", "현관 타일 철거", "", "평", 45000],
    ["entBase", "현관 원바닥 철거", "", "EA", 90000],
    ["entStep", "현관 타일 단 낮춤", "", "EA", 45000],
    ["balStep", "발코니 소형 단 철거", "", "EA", 45000],
    ["maru", "바닥재 철거", "강마루·강화마루", "평", 28000],
    ["paper", "도배·장판 철거", "", "평", 25000],
  ] },
  { label: "욕실 철거", items: [
    ["bathBasic", "욕실 기본 철거", "", "set", 110000],
    ["tub", "욕조 철거", "옵션", "EA", 28000],
    ["bathWall", "욕실 벽타일 철거 (1면)", "옵션", "EA", 45000],
    ["bathFloorWp", "욕실 바닥 방수 철거", "", "EA", 90000],
    ["radiator", "라디에이터 철거", "", "EA", 90000],
    ["bathFloor", "욕실 바닥 철거", "", "EA", 370000],
    ["bath", "욕실 전체 철거", "폐기물 포함", "EA", 650000],
    ["ubr", "UBR 철거", "", "EA", 1100000],
    ["junk", "잡철물 철거", "", "EA", 90000],
    ["flowerbed", "화단 철거", "", "EA", null],
  ] },
  { label: "설비", items: [
    ["pipeNew1", "급수관 신설 (1면 꺾음)", "냉온수", "EA", 110000],
    ["pipeNew2", "급수관 신설 (2면 꺾음)", "냉온수", "EA", 165000],
    ["pipeMove", "급수관 이동", "m 추가 9만", "EA", 90000],
    ["hotCold", "냉·온수 1set", "m 추가 9만, 옹벽 +45,000", "set", 90000],
    ["faucetUpDown", "입수전", "수도 내림·올림 (옹벽 +45,000)", "EA", 90000],
    ["ptrap", "P트랩 전환", "바닥배수 → 벽배수 (옹벽 +45,000)", "EA", 90000],
    ["concealed", "매립 수전", "", "개", 320000],
    ["jendaiS", "숏 젠다이", "600×900 (앵글 연결 +28,000)", "EA", 140000],
    ["jendaiL", "롱 젠다이", "1000×2000 (앵글 연결 +28,000)", "EA", 185000],
    ["jendaiBrick", "조적 젠다이 벽면", "천장 2400 기준 (하프 280,000)", "m", 460000],
    ["plug", "메꾸라", "영구 메꾸라", "EA", 18000],
    ["nipple", "서비스 니쁠", "", "EA", 28000],
    ["distSwap", "분배기 교체", "6구 기준", "식", 460000],
    ["distSwapAdd", "분배기 교체 구 추가", "", "구", 85000],
    ["distMove", "분배기 이설", "6구 / 1m 기준", "식", 920000],
    ["distMoveAdd", "분배기 이설 구·m 추가", "", "구", 140000],
  ] },
  { label: "방수 · 바닥 · 미장", items: [
    ["wpTub", "방수 (욕조부만)", "", "식", 45000],
    ["wp1", "1차 액체방수", "화장실 1.5평 기준", "식", 90000],
    ["wp2", "2차 고뫄스 방수", "화장실 1.5평 기준", "식", 140000],
    ["aqua", "아쿠아 디펜스", "테이프 작업 추가 9만", "식", 280000],
    ["ubrDemo", "UBR 철거만", "설비 제외 (바닥 제외 시 460,000)", "식", 650000],
    ["ubrAll", "UBR 올철거", "기본 설비·방수 포함, 젠다이 별도", "식", 1100000],
    ["screedS", "방통 공사 (20평 미만)", "분배기 신규 +185,000", "평", 465000],
    ["screedL", "방통 공사 (20평 이상)", "분배기 신규 +185,000", "평", 420000],
    ["level", "셀프 레벨링", "프라이머 + 수평 몰탈", "평", 140000],
    ["stepBal", "발코니 단올림", "", "EA", 140000],
    ["stepEnt", "현관 단올림", "", "EA", 140000],
    ["stepWash", "세탁기 단올림 미장", "", "EA", 140000],
    ["wallPrep", "도배 바탕 작업", "천장 몰딩 틈새 미장", "평", null],
  ] },
  { label: "확장", items: [
    ["expLiving", "거실 확장", "1500×4000 미만 (4m 초과 m당 9만)", "식", 740000],
    ["expRoom", "방·주방 확장", "1500×2500 미만", "식", 550000],
    ["expLivingChip", "거실 확장 까대기만", "", "식", 450000],
    ["expLivingPlumb", "거실 확장 설비만", "", "식", 450000],
    ["expRoomChip", "방 확장 까대기만", "", "식", 370000],
    ["expRoomPlumb", "방 확장 설비만", "", "식", 370000],
  ] },
];

/** 현장 유형별 일괄 품목과 철거 종류 구성 */
export const CAT_TYPES: Record<string, { groups: readonly CatGroup[]; tpls: readonly CatTpl[] }> = {
  apt: {
    groups: [
      { label: "평당 일괄", items: [
        ["aptFull", "아파트·빌라 내부 전체 철거", "폐기물 별도", "평", 70000],
      ] },
    ],
    tpls: [
      { id: "full", label: "전체 철거 (올철거)", title: "아파트 내부 전체 철거", items: [["aptFull", "A"], ["entry", 1], ["waste25", 2], ["guardIn", 1]] },
      { id: "bath", label: "욕실만", title: "아파트 욕실 철거", items: [["bath", 1], ["entry", 1], ["guardIn", 1]] },
      { id: "bathset", label: "욕실 철거 + 방수 · 설비", title: "아파트 욕실 철거·방수·설비", items: [["bath", 1], ["wp1", 1], ["wp2", 1], ["ptrap", 1], ["entry", 1], ["guardIn", 1]] },
      { id: "kitchen", label: "주방만", title: "아파트 주방 철거", items: [["sink", null], ["fridgeCab", 1], ["kTile", null], ["entry", 1], ["waste1", 1], ["guardIn", 1]] },
      { id: "expand", label: "베란다 확장", title: "아파트 거실 확장", items: [["expLiving", 1], ["entry", 1], ["waste1", 1], ["guardIn", 1]] },
      { id: "floor", label: "바닥재만", title: "아파트 바닥재 철거", items: [["maru", "A"], ["baseboard", "A"], ["entry", 1], ["waste1", 1], ["guardIn", 1]] },
    ],
  },
  oneroom: {
    groups: [
      { label: "1식 일괄", items: [
        ["orFull", "원룸 전체 철거", "8평 이하, 폐기물 포함", "식", 950000],
      ] },
    ],
    tpls: [
      { id: "full", label: "전체 철거", title: "원룸 내부 전체 철거", items: [["orFull", 1], ["entry", 1]] },
      { id: "bath", label: "욕실만", title: "원룸 욕실 철거", items: [["bath", 1], ["entry", 1]] },
      { id: "kitchen", label: "주방 · 붙박이장", title: "원룸 주방·붙박이장 철거", items: [["sink", null], ["closet", null], ["entry", 1], ["waste1", 1]] },
      { id: "floor", label: "도배 · 바닥만", title: "원룸 도배·바닥재 철거", items: [["paper", "A"], ["entry", 1], ["waste1", 1]] },
    ],
  },
  officetel: {
    groups: [
      { label: "1식 일괄", items: [
        ["otFull", "오피스텔 전체 철거", "10평 내외, 폐기물 포함", "식", 1300000],
      ] },
    ],
    tpls: [
      { id: "full", label: "전체 철거", title: "오피스텔 내부 전체 철거", items: [["otFull", 1], ["entry", 1], ["guardIn", 1]] },
      { id: "bath", label: "욕실만", title: "오피스텔 욕실 철거", items: [["bath", 1], ["entry", 1], ["guardIn", 1]] },
      { id: "ubr", label: "UBR 욕실", title: "오피스텔 UBR 욕실 철거", items: [["ubrAll", 1], ["entry", 1], ["guardIn", 1]] },
      { id: "builtin", label: "빌트인 · 주방", title: "오피스텔 빌트인·주방 철거", items: [["fridgeCab", 1], ["appliance", null], ["sink", null], ["closet", null], ["entry", 1], ["waste1", 1], ["guardIn", 1]] },
    ],
  },
  store: {
    groups: [
      { label: "상가 철거", items: [
        ["storeFull", "매장·카페 원상복구", "인테리어 전체 철거, 폐기물 포함", "평", 200000],
        ["food", "음식점 원상복구", "주방·홀 전체, 덕트·후드 포함, 폐기물 포함", "평", 250000],
        ["office", "사무실·학원 내부 철거", "칸막이·천장·바닥재, 폐기물 포함", "평", 140000],
        ["partition", "칸막이 철거", "경량 칸막이", "평", 28000],
        ["tex", "천장 철거", "텍스·M바", "평", 23000],
        ["deco", "바닥재 철거", "데코타일 1겹", "평", 23000],
        ["duct", "덕트·후드 철거", "부분 철거 시", "식", 450000],
        ["sign", "간판 철거", "1층, 스카이차 불필요", "개", 140000],
      ] },
    ],
    tpls: [
      { id: "restore", label: "원상복구 (매장 · 카페)", title: "상가 원상복구 철거", items: [["storeFull", "A"], ["entry", 1], ["guardIn", 1]] },
      { id: "food", label: "음식점 원상복구", title: "음식점 원상복구 철거", items: [["food", "A"], ["entry", 1], ["guardIn", 1]] },
      { id: "office", label: "사무실 · 학원 철거", title: "사무실 인테리어 철거", items: [["office", "A"], ["entry", 1], ["guardIn", 1]] },
      { id: "partial", label: "부분 철거", title: "상가 부분 철거", items: [["partition", null], ["tex", null], ["entry", 1], ["waste1", 1]] },
    ],
  },
};

/** 그 현장 유형에서 고를 수 있는 품목(유형별 일괄 품목 먼저, 그다음 공통) — quote.js catalogFor와 같음 */
export function catalogFor(type: string): readonly CatGroup[] {
  return [...(CAT_TYPES[type]?.groups ?? CAT_TYPES.apt.groups), ...CAT_COMMON];
}
/** 키로 품목 찾기 — quote.js findCat와 같음 */
export function findCat(type: string, key: string): CatRow | null {
  for (const g of catalogFor(type)) for (const it of g.items) if (it[0] === key) return it;
  return null;
}
/** 어느 유형에든 있는 품목인지(업체 단가를 키로 저장할 때 확인) */
export function anyCat(key: string): CatRow | null {
  for (const t of Object.keys(CAT_TYPES)) { const r = findCat(t, key); if (r) return r; }
  return null;
}
/** 품목을 넣을 때 면적을 따라가는 품목인지 — quote.js 항목 골라 넣기와 같은 기준 */
export const catFollowsArea = (r: CatRow) => r[3] === "평" && /전체|원상복구|도배|바닥재|방통|레벨링|몰딩|걸레받이/.test(r[1]);
