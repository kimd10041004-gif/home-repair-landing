// 업체 명부(ptn_partners): 관리 화면과 서버가 함께 쓰는 타입·문구. 서버 비밀값은 여기 두지 않는다.
// 업체 명부는 하나다. 업체 가입(약관 서명)·월 정산서 화면은 업체용 사이트(dada-partner)에 있고,
// 명부 관리·업체 계정·업체 현장 요청은 홈페이지 관리 화면에서 한다.

export type PtnKind = "jobgiver" | "client" | "subcon" | "referrer";
export type PtnStatus = "invited" | "applied" | "review" | "active" | "stopped";

export const PTN_KINDS: PtnKind[] = ["jobgiver", "client", "subcon", "referrer"];

export const KIND_LABEL: Record<PtnKind, string> = {
  jobgiver: "일감 주는 업체",
  client: "직접 신청 고객사",
  subcon: "외주 협력업체",
  referrer: "소개처",
};

export const KIND_DESC: Record<PtnKind, string> = {
  jobgiver: "다다에 철거 일감을 맡기는 업체예요. 공사대금은 현장마다 받고, 한 달 치 수수료를 다음 달 20일에 정산해요.",
  client: "다다에 직접 철거를 맡기는 고객사예요. 견적에서 할인하고, 한 달 치 공사대금을 다음 달 20일에 받아요.",
  subcon: "다다가 일을 맡기는 협력업체예요. 건별 단가로 한 달 치를 모아 다음 달 20일에 지급해요.",
  referrer: "손님을 소개해 주는 곳이에요. 소개 수수료를 착수일 기준으로 지급해요.",
};

/** 업체 화면(현장 요청)을 쓸 수 있는 종류 */
export const PORTAL_KINDS: PtnKind[] = ["jobgiver", "client"];

export const STATUS_LABEL: Record<PtnStatus, string> = {
  invited: "가입 전",
  applied: "신청 중",
  review: "승인 대기",
  active: "거래 중",
  stopped: "중지",
};

export type Settle = {
  mode?: "fee" | "discount" | "unit" | "referral";
  rate?: number;
  base?: string;
  vat?: "excl" | "incl";
  close?: string;
  stmt?: string;
  pay?: string;
  objectDays?: number;
};

export const MODE_LABEL: Record<string, string> = { fee: "수수료", discount: "할인", unit: "건별 단가", referral: "소개 수수료" };

export type PtnUser = { id: string; login: string; name: string; active: boolean; last_login: string | null; locked: boolean };

export type PtnPartner = {
  id: string;
  kind: PtnKind;
  kindLabel: string;
  name: string;
  aliases: string[];
  bizno: string | null;
  rep: string | null;
  phone: string | null;
  email: string | null;
  settle: Settle;
  status: PtnStatus;
  joined_at: string | null;
  test: boolean;
  memo: string | null;
  created_at?: string;
  join: { token: string; status: "pending" | "signed" | "void"; signed_at: string | null; expires_at: string; views: number; idv: boolean; biz: string | null } | null;
  jobs: number;
  jobs_amount?: number;
  portal?: boolean;
  users?: PtnUser[];
  open_jobs?: number;
  stmts?: { count: number; waiting: number; objected: number; last_month: string | null } | null;
};

export type PtnFound = { co: string; jobs: number; amount: number };

export type PtnList = { data: PtnPartner[]; found: PtnFound[]; kinds: Record<PtnKind, Settle>; idv_live?: boolean };

export const EVENT_LABEL: Record<string, string> = {
  "partner.create": "업체 등록",
  "partner.update": "업체 정보 수정",
  "account.create": "업체 계정 발급",
  "account.update": "업체 계정 수정",
  "join.invite": "가입 링크 발급",
  "join.self_start": "직접 가입 시작",
  "join.first_view": "가입 링크 처음 열람",
  "join.bizchk": "국세청 사업자 조회",
  "join.idv": "대표자 본인인증",
  "join.signed": "가입 서명 완료",
  "stmt.make": "월 정산서 발급",
  "stmt.first_view": "정산서 처음 열람",
  "stmt.confirm": "정산서 확인(서명)",
  "stmt.object": "정산서 이의 제기",
};

/** 업체 가입·정산서 화면이 있는 업체용 사이트 */
export const PARTNER_SITE = "https://dada-partner.vercel.app";
export const joinUrl = (token: string) => `${PARTNER_SITE}/pj/?t=${encodeURIComponent(token)}`;
export const stmtUrl = (token: string) => `${PARTNER_SITE}/ps/?t=${encodeURIComponent(token)}`;
export const SELF_JOIN = { client: `${PARTNER_SITE}/pj/?new=client`, referrer: `${PARTNER_SITE}/pj/?new=referrer` };

/** 정산 조건 한 줄 요약 */
export function settleLine(s: Settle | null | undefined): string {
  if (!s) return "";
  const mode = MODE_LABEL[s.mode ?? ""] ?? "";
  if (s.mode === "unit") return `${mode} · ${s.vat === "incl" ? "부가세 포함" : "부가세 별도"}`;
  return `${mode} ${s.rate ?? 0}% · ${s.vat === "incl" ? "부가세 포함" : "부가세 별도"}`;
}

/** 정산 조건 표(라벨, 값) */
export function settleRows(s: Settle | null | undefined): [string, string][] {
  if (!s) return [];
  return [
    ["정산 방식", MODE_LABEL[s.mode ?? ""] ?? String(s.mode ?? "")],
    ...(s.mode === "unit" ? [] : ([["요율", `${s.rate ?? 0}%`]] as [string, string][])),
    ["계산 기준", s.base ?? ""],
    ["부가세", s.vat === "incl" ? "포함" : "별도"],
    ["마감", s.close ?? ""],
    ["정산서 발송", s.stmt ?? ""],
    ["지급일", s.pay ?? ""],
    ["이의 기간", `정산서 받은 날부터 ${s.objectDays ?? 7}일`],
  ];
}

/** 월 정산서를 업체에 보낼 때 함께 보내는 문구 (약관 제5조: 답이 없으면 확인으로 본다는 안내를 정산서마다 따로 알림) */
export function stmtMessage(name: string, month: string, url: string, objectDays: number, now = new Date()): string {
  const due = new Date(now.getTime() + objectDays * 864e5).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" });
  return `[다다철거] ${name} ${month.replace("-", "년 ")}월 정산서입니다.\n${url}\n\n${due}까지 링크에서 확인 또는 이의를 남겨 주세요. 기한 안에 답하지 않으시면 약관 제5조에 따라 정산서 내용대로 확인한 것으로 봅니다.`;
}

export const PTN_ERROR_TEXT: Record<string, string> = {
  NOT_CONFIGURED: "이 서버에는 관리 설정이 없어 업체 기능을 연결할 수 없어요.",
  FORBIDDEN: "업체 기능이 아직 계약서 DB에 연결되지 않았어요.",
  BAD_KIND: "업체 종류를 골라 주세요.",
  BAD_NAME: "업체 이름을 1~60자로 적어 주세요.",
  BAD_PHONE: "연락처는 숫자와 - 로 적어 주세요.",
  BAD_STATUS: "상태 값이 올바르지 않아요.",
  BAD_SETTLE: "정산 조건을 다시 확인해 주세요.",
  BAD_INPUT: "입력한 내용을 다시 확인해 주세요.",
  BAD_LOGIN: "아이디는 영문 소문자·숫자 3~20자로 정해 주세요.",
  WEAK_PASS: "비밀번호는 8자 이상으로 정해 주세요.",
  LOGIN_TAKEN: "이미 쓰는 아이디예요.",
  NO_PORTAL: "외주 협력업체와 소개처는 업체 화면(현장 요청)을 쓰지 않아요.",
  NO_CONTRACT: "그 계약서 번호(id)를 찾을 수 없어요.",
  NOT_FOUND: "업체를 찾을 수 없어요.",
  TOO_MANY: "더 만들 수 없어요.",
  IDV_TEST_MODE: "본인인증이 아직 시험 모드라 실제 업체 가입 링크는 만들 수 없어요. KG이니시스 실제 인증이 열리면 만들 수 있어요.",
  NOT_JOINED: "가입 서명을 먼저 받아야 정산서를 만들 수 있어요.",
  NO_LINES: "그 달 일정에 이 업체 일감이 없어요.",
  BAD_MONTH: "정산 월을 2026-12처럼 적어 주세요.",
  BAD_PASS: "계약서 앱 비밀번호가 맞지 않아요.",
  LOCKED: "비밀번호를 여러 번 틀려서 잠시 잠겼어요. 15분 뒤 다시 해 주세요.",
};

export function ptnErrorText(code: string | undefined): string {
  return (code && PTN_ERROR_TEXT[code]) || "잠시 연결이 안 돼요. 조금 뒤 다시 해 주세요.";
}
