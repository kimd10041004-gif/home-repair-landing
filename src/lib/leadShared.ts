// 상담 신청 공용 타입·이름표 (화면과 서버가 같이 쓴다. 저장소 코드는 leads.ts)

export type LeadStatus = "new" | "contacted" | "visit" | "quoted" | "won" | "lost";
export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  new: "새 문의",
  contacted: "연락함",
  visit: "방문 예정",
  quoted: "견적 보냄",
  won: "계약",
  lost: "보류·취소",
};

export type LeadQuote = {
  kind: "store" | "home";
  type: string; // 화면에 보이는 유형 이름
  pyeong: number;
  total: number;
  pay: number;
  subsidy: number;
  summary: string;
};

export type LeadSubmission = {
  id: string;
  createdAt: string;
  name: string;
  phone: string;
  area: string;
  wantDate: string; // YYYY-MM-DD 또는 ""
  memo: string;
  photos: string[];
  quote: LeadQuote | null;
  consentAt: string;
};

export type LeadState = { status: LeadStatus; note: string; siteId: string; updatedAt: string };
export type Lead = LeadSubmission & LeadState;

