// ─────────────────────────────────────────────────────────────────────────
// 다다철거 공식 단가표 (계약서 앱 catalog.js 「다다철거 단가표 2026. 11. 25.」에서 옮김)
// 견적서·계약서와 같은 숫자를 쓴다. 단가를 바꾸면 계약서 앱 catalog.js와 이 파일을 함께 고친다.
// 모든 금액은 원(₩), 부가세 별도.
//
// 계산 방식도 견적서 템플릿을 따른다.
//   아파트 전체: 평당 7만 × 평 + 기본 진입비 + 폐기물 2.5톤(32평 2대 기준, 평수 비례) + 보양
//   욕실만: 욕실 전체 철거(폐기물 포함) + 진입비 + 보양
//   원룸: 1식 + 진입비 / 오피스텔: 1식 + 진입비 + 보양
//   상가 원상복구: 평당 단가(폐기물 포함) × 전용평 + 진입비 + 보양
//
// 폐업 지원금 규칙 출처: 소상공인시장진흥공단 「희망리턴패키지」 점포철거비
// (찾기쉬운 생활법령 정리, 2026-12 확인) — 전용 1평당 20만원 이내, 실제 철거비 한도,
// 2025-07-11 이후 폐업 최대 600만원 / 2023-01-01~2025-07-10 폐업 최대 400만원, 부가세 제외.
// ─────────────────────────────────────────────────────────────────────────

export const PRICE_SHEET_DATE = "2026. 11. 25.";

export type PriceItem = { key: string; name: string; unit: string; price: number; note?: string };

const item = (key: string, name: string, unit: string, price: number, note?: string): PriceItem => ({ key, name, unit, price, note });

export const P = {
  // 기본 · 폐기물
  entry: item("entry", "기본 진입비", "현장", 140_000),
  waste1: item("waste1", "폐기물 반출·처리 1톤", "대", 380_000),
  waste25: item("waste25", "폐기물 반출·처리 2.5톤", "대", 620_000),
  waste5: item("waste5", "폐기물 반출·처리 5톤", "대", 1_100_000),
  guard: item("guard", "엘리베이터·복도 보양", "식", 140_000),
  // 일괄
  aptFull: item("aptFull", "아파트·빌라 내부 전체 철거", "평", 70_000, "폐기물 별도"),
  orFull: item("orFull", "원룸 전체 철거", "식", 950_000, "8평 이하, 폐기물 포함"),
  otFull: item("otFull", "오피스텔 전체 철거", "식", 1_300_000, "10평 내외, 폐기물 포함"),
  // 상가 (폐기물 포함)
  storeFull: item("storeFull", "매장·카페 원상복구", "평", 200_000, "폐기물 포함"),
  food: item("food", "음식점 원상복구", "평", 250_000, "주방·홀, 덕트·후드 포함"),
  office: item("office", "사무실·학원 내부 철거", "평", 140_000, "칸막이·천장·바닥재"),
  partition: item("partition", "칸막이 철거", "평", 28_000),
  tex: item("tex", "천장 철거 (텍스·M바)", "평", 23_000),
  deco: item("deco", "바닥재 철거 (데코타일)", "평", 23_000),
  duct: item("duct", "덕트·후드 철거", "식", 450_000, "부분 철거 시"),
  sign: item("sign", "간판 철거", "개", 140_000, "1층, 스카이차 불필요"),
  // 욕실 · 방수 · 설비
  bath: item("bath", "욕실 전체 철거", "칸", 650_000, "폐기물 포함"),
  ubr: item("ubr", "UBR 욕실 올철거", "식", 1_100_000, "기본 설비·방수 포함"),
  wp1: item("wp1", "1차 액체방수", "칸", 90_000, "1.5평 기준"),
  wp2: item("wp2", "2차 고뫄스 방수", "칸", 140_000, "1.5평 기준"),
  ptrap: item("ptrap", "P트랩 전환 (벽배수)", "개", 90_000),
  // 주방 · 수납 · 목공 · 바닥
  sink: item("sink", "싱크대 철거", "m", 11_000),
  fridgeCab: item("fridgeCab", "냉장고장 철거", "set", 28_000),
  island: item("island", "아일랜드 싱크대 철거", "set", 28_000),
  closet: item("closet", "붙박이장·장롱 철거", "자", 12_000),
  shoe: item("shoe", "현관장 철거", "자", 12_000),
  midDoor: item("midDoor", "중문 철거", "set", 55_000),
  door: item("door", "도어 철거 (문틀 포함)", "set", 28_000),
  maru: item("maru", "바닥재 철거 (강마루)", "평", 28_000),
  baseboard: item("baseboard", "걸레받이 철거", "평", 1_800),
  paper: item("paper", "도배·장판 철거", "평", 25_000),
  entTile: item("entTile", "현관 타일 철거", "평", 45_000),
  // 확장
  expLiving: item("expLiving", "거실 확장", "식", 740_000, "1500×4000 미만"),
  expRoom: item("expRoom", "방·주방 확장", "식", 550_000, "1500×2500 미만"),
} as const;

export type PriceKey = keyof typeof P;

/** 아파트 전체 철거 폐기물: 견적서 기본값(32평 → 2.5톤 2대)을 평수에 비례해 잡는다. 현장 확인 후 확정. */
export function aptWasteTrucks(pyeong: number): number {
  return Math.max(1, Math.ceil(pyeong / 16));
}

export const VAT_RATE = 0.1;

export const SUBSIDY = {
  perPyeong: 200_000,
  capAfter: 6_000_000, // 2025-07-11 이후 폐업
  capBefore: 4_000_000, // 2023-01-01 ~ 2025-07-10 폐업
} as const;

export type ClosingWhen = "planned" | "after" | "before" | "old";

export const CLOSING_OPTIONS: { value: ClosingWhen; label: string }[] = [
  { value: "planned", label: "폐업 예정이에요" },
  { value: "after", label: "2025년 7월 11일 이후 폐업" },
  { value: "before", label: "2023년 1월 ~ 2025년 7월 10일 폐업" },
  { value: "old", label: "2022년 이전에 폐업" },
];

export function subsidyCap(when: ClosingWhen): number {
  if (when === "planned" || when === "after") return SUBSIDY.capAfter;
  if (when === "before") return SUBSIDY.capBefore;
  return 0;
}

/** 지원 예상액 = min(전용평 × 20만원, 폐업일별 한도, 실제 철거 공급가액). 부가세 제외. */
export function estimateSubsidy(pyeong: number, supply: number, when: ClosingWhen): number {
  const cap = subsidyCap(when);
  if (cap <= 0 || pyeong <= 0) return 0;
  return Math.max(0, Math.min(Math.round(pyeong * SUBSIDY.perPyeong), cap, supply));
}

export function won(n: number): string {
  return `${Math.round(n).toLocaleString("ko-KR")}원`;
}

/** 120000 → "12만원", 6000000 → "600만원", 1255000 → "125만 5천원" */
export function manwon(n: number): string {
  const v = Math.round(n);
  const man = Math.floor(v / 10_000);
  const rest = v % 10_000;
  if (man === 0) return won(v);
  if (rest === 0) return `${man.toLocaleString("ko-KR")}만원`;
  if (rest % 1000 === 0) return `${man.toLocaleString("ko-KR")}만 ${rest / 1000}천원`;
  return won(v);
}

export function m2ToPyeong(m2: number): number {
  return m2 / 3.3058;
}

// ── 견적 계산 ─────────────────────────────────────────────────────────────
export type Kind = "store" | "home";
export type StoreType = "store" | "food" | "office" | "partial";
export type HomeType = "apartment" | "partial" | "oneroom" | "officetel";

export type QuoteInput = {
  kind: Kind;
  storeType: StoreType;
  storePy: number;
  storeAdds: Partial<Record<PriceKey, number>>; // 간판·덕트·칸막이 등
  closing: boolean;
  closingWhen: ClosingWhen;
  homeType: HomeType;
  homePy: number;
  homeAdds: Partial<Record<PriceKey, number>>; // 욕실·방수·주방·확장 등
  elevator: boolean;
};

export type QuoteLine = { key: string; label: string; detail: string; amount: number };
export type QuoteResult = {
  ready: boolean;
  lines: QuoteLine[];
  notes: string[];
  supply: number;
  vat: number;
  total: number;
  subsidy: number;
  pay: number;
};

function line(it: PriceItem, qty: number, detail?: string): QuoteLine {
  const q = Math.round(qty * 10) / 10;
  return {
    key: it.key,
    label: it.name,
    detail: detail ?? (it.unit === "현장" || (it.unit === "식" && q === 1) ? (it.note ?? "") : `${q}${it.unit} × ${manwon(it.price)}${it.note ? ` · ${it.note}` : ""}`),
    amount: Math.round(it.price * qty),
  };
}

const HOME_ADD_KEYS: PriceKey[] = ["bath", "wp1", "wp2", "ptrap", "sink", "fridgeCab", "island", "closet", "shoe", "midDoor", "door", "maru", "paper", "entTile", "expLiving", "expRoom"];
const STORE_ADD_KEYS: PriceKey[] = ["sign", "duct", "partition", "tex", "deco"];
export const HOME_ADD_OPTIONS = HOME_ADD_KEYS.map((k) => P[k]);
export const STORE_ADD_OPTIONS = STORE_ADD_KEYS.map((k) => P[k]);

export function calcQuote(q: QuoteInput): QuoteResult {
  const lines: QuoteLine[] = [];
  const notes: string[] = [];
  let ready = false;
  let wasteAdded = false;

  if (q.kind === "store") {
    if (q.storeType === "partial") {
      for (const k of STORE_ADD_KEYS) {
        const n = q.storeAdds[k] ?? 0;
        if (n > 0) lines.push(line(P[k], n));
      }
      ready = lines.length > 0;
      if (ready) {
        lines.push(line(P.entry, 1));
        lines.push(line(P.waste1, 1, "1톤 1대 · 양 보고 확정"));
      }
    } else {
      const base = q.storeType === "food" ? P.food : q.storeType === "office" ? P.office : P.storeFull;
      if (q.storePy > 0) {
        ready = true;
        lines.push(line(base, q.storePy));
        for (const k of ["sign", ...(q.storeType === "food" ? [] : ["duct"])] as PriceKey[]) {
          const n = q.storeAdds[k] ?? 0;
          if (n > 0) lines.push(line(P[k], n));
        }
        lines.push(line(P.entry, 1));
        lines.push(line(P.guard, 1, "출입구·공용부"));
      }
    }
    notes.push("원상복구 평당 단가에는 폐기물 반출·처리가 들어 있습니다.");
    notes.push("임대차 계약상 원상복구 범위 밖 시설, 도장·바닥재 같은 마감 공사는 빠져 있어요.");
    if (q.storeType === "food") notes.push("음식점은 평당 단가가 지원 기준(20만원)보다 높아, 차액은 직접 부담하게 됩니다.");
  }

  if (q.kind === "home") {
    const adds = (keys: PriceKey[]) => keys.forEach((k) => { const n = q.homeAdds[k] ?? 0; if (n > 0) lines.push(line(P[k], n)); });
    if (q.homeType === "apartment") {
      if (q.homePy > 0) {
        ready = true;
        lines.push(line(P.aptFull, q.homePy));
        adds(["bath", "wp1", "wp2", "ptrap", "expLiving", "expRoom"]);
        const trucks = aptWasteTrucks(q.homePy);
        lines.push(line(P.waste25, trucks, `2.5톤 ${trucks}대 예상 · 양 보고 확정`));
        wasteAdded = true;
        lines.push(line(P.entry, 1));
      }
    } else if (q.homeType === "oneroom") {
      ready = true;
      lines.push(line(P.orFull, 1));
      lines.push(line(P.entry, 1));
    } else if (q.homeType === "officetel") {
      ready = true;
      lines.push(line(P.otFull, 1));
      lines.push(line(P.entry, 1));
    } else {
      adds(HOME_ADD_KEYS);
      ready = lines.length > 0;
      if (ready) {
        const onlyBath = lines.every((l) => ["bath", "wp1", "wp2", "ptrap"].includes(l.key));
        if (!onlyBath) {
          lines.push(line(P.waste1, 1, "1톤 1대 · 양 보고 확정"));
          wasteAdded = true;
        }
        lines.push(line(P.entry, 1));
      }
    }
    if (ready && q.elevator && q.homeType !== "oneroom") lines.push(line(P.guard, 1, "공용부"));
    if (wasteAdded) notes.push(`폐기물은 차량 단위 실비입니다. 1톤 ${manwon(P.waste1.price)} · 2.5톤 ${manwon(P.waste25.price)} · 5톤 ${manwon(P.waste5.price)}.`);
    notes.push("욕실 전체 철거와 원룸·오피스텔 1식에는 폐기물 처리가 들어 있습니다.");
    notes.push("사다리차와 관리사무소 신고·입주민 동의서는 고객님이 준비해 주세요.");
  }
  notes.push("석면 자재가 나오면 해체·처리비는 따로 협의합니다.");

  const supply = lines.reduce((s, l) => s + l.amount, 0);
  const vat = Math.round(supply * VAT_RATE);
  const total = supply + vat;
  const subsidy = q.kind === "store" && q.closing && q.storeType !== "partial" ? estimateSubsidy(q.storePy, supply, q.closingWhen) : 0;
  return { ready, lines, notes, supply, vat, total, subsidy, pay: Math.max(0, total - subsidy) };
}

/** 카톡·상담 신청에 붙이는 견적 요약 글 */
export function quoteSummary(q: QuoteInput, r: QuoteResult): string {
  const head = q.kind === "store" ? "[다다철거 상가 철거 예상 견적]" : "[다다철거 집 철거 예상 견적]";
  const rows = r.lines.map((l) => `- ${l.label}${l.detail ? ` (${l.detail})` : ""}: ${won(l.amount)}`);
  const tail = [`공급가 ${won(r.supply)} + 부가세 ${won(r.vat)} = ${won(r.total)}`];
  if (r.subsidy > 0) tail.push(`폐업 지원금 예상 −${won(r.subsidy)} → 실부담 예상 ${won(r.pay)}`);
  return [head, ...rows, ...tail].join("\n");
}
