// 공사대금 결제 상품(2026-12-15, 카카오페이·카드사 심사용 결제 경로).
// 철거는 현장마다 금액이 달라서, 상품은 "계약서에 적힌 단계별 금액"이고 고객이 계약서 금액을 그대로 넣는다.
export type PayKind = "dep" | "mid" | "bal";

export const PAY_ITEMS: { kind: PayKind; name: string; when: string; desc: string }[] = [
  { kind: "dep", name: "철거 공사 계약금", when: "계약할 때", desc: "전자 계약서에 서명한 뒤, 계약서에 적힌 계약금을 결제해요." },
  { kind: "mid", name: "철거 공사 중도금", when: "공사 중", desc: "계약서에 중도금이 있는 현장만 결제해요." },
  { kind: "bal", name: "철거 공사 잔금", when: "완료 확인 뒤", desc: "완료 확인서를 함께 확인한 뒤, 계약서에 적힌 잔금을 결제해요." },
];

export const isPayKind = (v: unknown): v is PayKind => v === "dep" || v === "mid" || v === "bal";

// 포트원 V2. 상점 아이디·채널 키는 브라우저에 공개되는 값이다(비밀 키는 서버 환경변수 PORTONE_API_SECRET).
export const PORTONE = {
  storeId: process.env.NEXT_PUBLIC_PORTONE_STORE_ID || "store-cb1fad0e-0a4a-438c-a28f-9c66131765bf",
  cardChannel: process.env.NEXT_PUBLIC_PORTONE_CARD_CHANNEL || "",
  kakaoChannel: process.env.NEXT_PUBLIC_PORTONE_KAKAOPAY_CHANNEL || "",
};

export const PAY_MIN = 1000;
export const PAY_MAX = 50_000_000;
