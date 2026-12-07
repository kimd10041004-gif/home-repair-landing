// ─────────────────────────────────────────────────────────────────────────
// 다다철거 공식 단가(2026-11 확정) + 점포철거비 지원금 계산 규칙
//
// 단가를 바꿀 때는 이 파일만 고치면 계산기·안내 문구가 같이 바뀐다.
// 모든 금액은 원(₩), 부가세 별도.
//
// 지원금 규칙 출처: 소상공인시장진흥공단 「희망리턴패키지 원스톱폐업지원」
// 점포철거비 (찾기쉬운 생활법령 정리, 2026-12 확인)
//   - 전용면적 1평(3.3㎡)당 20만원 이내, 실제 철거·원상복구 비용 한도 내
//   - 2025-07-11 이후 폐업: 최대 600만원 / 2023-01-01~2025-07-10 폐업: 최대 400만원
//   - 부가세는 지원 제외
// ─────────────────────────────────────────────────────────────────────────

export const PRICES = {
  // 상가 원상복구(평당, 전용면적 기준)
  storePerPyeong: 200_000, // 매장·카페·학원
  restaurantPerPyeong: 250_000, // 음식점(주방·덕트 등)
  officePerPyeong: 140_000, // 사무실
  // 주거
  homePerPyeong: 70_000, // 아파트·빌라 내부 전체 철거, 폐기물 별도
  oneRoom: 950_000, // 원룸 1식
  officetel: 1_300_000, // 오피스텔 1식
  bathroom: 650_000, // 욕실 전체 철거 1칸, 폐기물 포함
  waterproof1: 90_000, // 1차 액체방수 1칸
  waterproof2: 140_000, // 2차 도막방수 1칸
  baseVisit: 140_000, // 기본 진입비(부분 철거)
  commonProtect: 140_000, // 엘리베이터·복도 공용부 보양
  // 폐기물 차량(실비 기준 안내용)
  waste1t: 380_000,
  waste25t: 620_000,
  waste5t: 1_100_000,
} as const;

export const VAT_RATE = 0.1;

export const SUBSIDY = {
  perPyeong: 200_000,
  capAfter: 6_000_000, // 2025-07-11 이후 폐업
  capBefore: 4_000_000, // 2023-01-01 ~ 2025-07-10 폐업
  boundaryLabel: "2025년 7월 11일",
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

/** 지원 예상액 = min(평수 × 20만원, 폐업일별 한도, 실제 철거 공급가액). 부가세 제외. */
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
