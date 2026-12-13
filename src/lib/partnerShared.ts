// 업체(고객사) 계정: 화면과 서버가 함께 쓰는 타입·문구. 서버 비밀값은 여기 두지 않는다.

export type JobStatus = "requested" | "quoted" | "contracted" | "working" | "done" | "canceled";

export const JOB_STATUS_TEXT: Record<JobStatus, string> = {
  requested: "견적 요청",
  quoted: "견적 보냄",
  contracted: "계약 완료",
  working: "공사 중",
  done: "완료",
  canceled: "취소",
};

export type JobEstimate = { gross?: number; discount?: number; supply?: number; vat?: number; total?: number };

export type JobData = {
  title: string;
  addr: string;
  kind?: "store" | "home";
  type?: string;
  py?: number;
  elevator?: boolean;
  wish?: string;
  client?: string;
  memo?: string;
  est?: JobEstimate;
  by?: string;
};

export type PartnerJob = {
  id: string;
  status: JobStatus;
  data: JobData;
  quote_total: number | null;
  owner_note: string | null;
  fieldlog_id: string | null;
  created_at: string;
  updated_at: string;
  contract: { no?: string; status?: string; signedAt?: string } | null;
};

export type PartnerMe = {
  uid: string;
  name: string;
  login: string;
  org_id: string;
  org_name: string;
  discount_pct: number;
  is_test: boolean;
  /** 업체 명부(ptn_partners) 종류: 일감 주는 업체·직접 신청 고객사 */
  kind?: string;
  kind_label?: string;
  /** 가입 서명(약관·정산 조건) 끝남 */
  joined?: boolean;
};

export type PartnerHome = { me: PartnerMe; jobs: PartnerJob[] };

export const TYPE_TEXT: Record<string, string> = {
  store: "상가 원상복구",
  food: "음식점 원상복구",
  office: "사무실 원상복구",
  partial: "부분 철거",
  apartment: "아파트 전체",
  oneroom: "원룸",
  officetel: "오피스텔",
};

export const PARTNER_ERROR_TEXT: Record<string, string> = {
  BAD_PASS: "아이디나 비밀번호가 맞지 않아요.",
  LOCKED: "비밀번호를 여러 번 틀려서 15분 동안 잠겼어요.",
  PAUSED: "이 업체 계정은 잠시 멈춰 있어요. 다다철거로 연락해 주세요.",
  BAD_SESSION: "다시 로그인해 주세요.",
  BAD_INPUT: "입력한 내용을 다시 확인해 주세요.",
  TOO_MANY: "하루에 넣을 수 있는 현장 수를 넘었어요. 다다철거로 연락해 주세요.",
  NOT_FOUND: "현장을 찾을 수 없어요.",
  LOCKED_STATUS: "이미 진행 중인 현장이라 바꿀 수 없어요. 다다철거로 연락해 주세요.",
  WEAK_PASS: "비밀번호는 8자 이상으로 정해 주세요.",
  UNAVAILABLE: "잠시 연결이 안 돼요. 조금 뒤 다시 해 주세요.",
};

export function errorText(code: string | undefined): string {
  return (code && PARTNER_ERROR_TEXT[code]) || PARTNER_ERROR_TEXT.UNAVAILABLE;
}
