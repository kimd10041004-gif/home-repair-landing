import { P, type PriceKey, manwon } from "@/lib/pricing";

const UNIT: Record<string, string> = { 평: "평당", 칸: "칸당", m: "m당", 자: "자당", set: "개당", 개: "개당", 대: "대당", 식: "", 현장: "" };
/** "평당 20만원" 같은 단가 글 (서버·화면 모두에서 쓴다) */
export const priceText = (k: PriceKey) => `${UNIT[P[k].unit] ? UNIT[P[k].unit] + " " : ""}${manwon(P[k].price)}`;
