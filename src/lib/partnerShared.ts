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
  /** 다다 상담으로 이어진 일이면 진행(담당자·단계·다음 일정·견적·계약). 홈페이지 서버가 상담에서 만들어 붙인다 */
  progress?: PartnerProgress;
};

// ── 업체 화면 진행 보기 ───────────────────────────────────────────────────
/** 업체가 맡긴 일이 다다에서 어디까지 왔는지(상담·견적서·계약서·현장 일지에서 계산) */
export type PartnerStage = "received" | "assigned" | "consult" | "visit" | "quoted" | "contract" | "signed" | "working" | "done" | "canceled";

export const PARTNER_STAGE_TEXT: Record<PartnerStage, string> = {
  received: "담당자 정하는 중",
  assigned: "담당자 정해짐",
  consult: "상담 중",
  visit: "방문 약속",
  quoted: "견적 보냄",
  contract: "계약서 준비 중",
  signed: "계약 완료",
  working: "공사 중",
  done: "공사 끝",
  canceled: "취소",
};

/** 업체 화면 진행 줄: 7칸 */
export const PARTNER_STEPS = ["접수", "담당", "상담", "견적", "계약", "공사", "완료"] as const;
const STEP_AT: Record<PartnerStage, number> = { received: 0, assigned: 1, consult: 2, visit: 2, quoted: 3, contract: 4, signed: 4, working: 5, done: 6, canceled: -1 };
/** 이 단계에서 끝난 칸 수(진행 줄 색칠). 계약 완료는 계약 칸까지 끝남 */
export function stepsDone(s: PartnerStage): number {
  if (s === "canceled") return 0;
  return STEP_AT[s] + (s === "signed" || s === "done" ? 1 : 0);
}
/** 화면 탭: 견적·계약 / 공사 / 끝난 현장 */
export function stageTab(s: PartnerStage): "open" | "work" | "done" {
  if (s === "done" || s === "canceled") return "done";
  if (s === "signed" || s === "working") return "work";
  return "open";
}

export type PartnerContractState = "draft" | "wait" | "signed" | "done";
export const CONTRACT_STATE_TEXT: Record<PartnerContractState, string> = { draft: "계약서 준비 중", wait: "서명 기다리는 중", signed: "서명 완료", done: "공사 끝" };

export type PartnerProgress = {
  stage: PartnerStage;
  /** 다다 담당자 이름·휴대폰(사장님 결정 12/15: 업체가 담당자에게 바로 걸 수 있게, 숫자만). root면 대표가 직접 */
  person?: { name: string; root?: boolean; phone?: string };
  /** 다음 일정: 무엇·언제(화면 글자) */
  next?: { what: string; when: string };
  /** 보낸 견적(견적 보냄 단계부터) */
  quote?: { no?: string; total?: number };
  contract?: { no?: string; state: PartnerContractState; start?: string; end?: string };
  /** 현장 일지(손님용 진행 공유 화면) */
  siteId?: string;
  /** 업체가 이 일에 남긴 메모(최근 것부터 5개). 다다 담당자에게 알림이 간다 */
  notes?: { at: string; text: string; by?: string }[];
};

/** 다다가 이미 계약을 진행 중이면 업체 화면에서 취소할 수 없다 */
export const cancelBlocked = (s: PartnerStage) => s === "contract" || s === "signed" || s === "working" || s === "done";
/** 업체 화면 '요청 취소' 버튼: 시작 전 요청만(DB도 견적 요청·견적 보냄만 받는다) */
export const canCancelJob = (j: Pick<PartnerJob, "status" | "progress">) =>
  (j.status === "requested" || j.status === "quoted") && !cancelBlocked(stageOfJob(j)) && stageOfJob(j) !== "canceled";

/** 같은 일이 상담으로 이어지지 않았을 때(예전 요청): 다다가 직접 바꾼 상태로 단계를 맞춘다 */
export function stageOfJob(j: Pick<PartnerJob, "status" | "progress">): PartnerStage {
  if (j.progress) return j.progress.stage;
  return ({ requested: "received", quoted: "quoted", contracted: "signed", working: "working", done: "done", canceled: "canceled" } as const)[j.status];
}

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

/** 01012345678 → 010-1234-5678 */
export function phoneText(d: string): string {
  const x = d.replace(/[^0-9]/g, "");
  if (/^02\d{7,8}$/.test(x)) return `02-${x.slice(2, x.length - 4)}-${x.slice(-4)}`;
  if (/^0\d{9,10}$/.test(x)) return `${x.slice(0, 3)}-${x.slice(3, x.length - 4)}-${x.slice(-4)}`;
  return d;
}

/** 업체 화면 아래 연락처: 다다 대표 번호(직원 개인 번호는 보이지 않음) */
export type PartnerContact = { name: string; phone: string };
export type PartnerHome = { me: PartnerMe; jobs: PartnerJob[]; contact?: PartnerContact };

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
  NO_LEAD: "아직 다다 상담으로 넘어가기 전이라 메모를 남길 수 없어요. 대표 번호로 전화 주세요.",
  TOO_MANY_NOTES: "이 현장에는 메모를 더 남길 수 없어요. 담당자에게 전화 주세요.",
  BAD_PHONE: "연락받을 번호를 다시 확인해 주세요.",
  STARTED: "다다가 이미 계약을 진행 중이라 화면에서 취소할 수 없어요. 담당자나 대표 번호로 연락해 주세요.",
  LOCKED_STATUS: "이미 진행 중인 현장이라 바꿀 수 없어요. 다다철거로 연락해 주세요.",
  WEAK_PASS: "비밀번호는 8자 이상으로 정해 주세요.",
  UNAVAILABLE: "잠시 연결이 안 돼요. 조금 뒤 다시 해 주세요.",
};

export function errorText(code: string | undefined): string {
  return (code && PARTNER_ERROR_TEXT[code]) || PARTNER_ERROR_TEXT.UNAVAILABLE;
}
