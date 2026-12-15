import { dayText, isOffDay, nextBizDay } from "./holidays";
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
  months?: MonthJobs[];
  stmt_months?: Record<string, StmtState>;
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
  "stmt.paid": "정산 지급·입금 확인",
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
export function stmtMessage(name: string, month: string, url: string, objectDays: number, now = new Date(), dueAt?: string): string {
  const due = (dueAt ? new Date(dueAt) : new Date(now.getTime() + objectDays * 864e5)).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" });
  return `[다다철거] ${name} ${month.slice(0, 4)}년 ${Number(month.slice(5))}월 정산서입니다.\n${url}\n\n${due}까지 링크에서 확인 또는 이의를 남겨 주세요. 기한 안에 답하지 않으시면 약관 제5조에 따라 정산서 내용대로 확인한 것으로 봅니다.`;
}

export const PTN_ERROR_TEXT: Record<string, string> = {
  NO_LEAD_PERM: "상담을 넣을 권한이 없어요. 사장님께 부탁해 주세요.",
  JOB_CANCELED: "업체가 취소한 요청이라 상담으로 받을 수 없어요.",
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
  NO_CONTRACT: "그 계약서를 찾을 수 없어요. 목록에서 다시 골라 주세요.",
  NO_STMT: "그 달 정산서가 없어요. 정산서를 먼저 만들어 주세요.",
  NEED_APPROVAL: "지급은 승인을 받은 뒤 기록할 수 있어요. 먼저 지급 승인을 요청해 주세요.",
  AMOUNT_DIFF: "승인받은 금액과 달라요. 승인받은 금액으로 기록하거나 다시 요청해 주세요.",
  BAD_DATE: "날짜를 다시 골라 주세요.",
  BAD_AMOUNT: "금액을 숫자로 넣어 주세요.",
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

// ── 화면에서 쓰는 계산: 진행 단계, 다음 할 일, 할 일 목록, 월 정산 ──────────────────

/** 달마다 일정에 적힌 업체 일감. base는 정산 조건의 부가세 기준으로 맞춘 금액, calc는 그걸로 계산한 정산 금액 */
export type MonthJobs = { month: string; count: number; /** 그중 계약서에서 온 일감 */ contracts?: number; amount: number; paid: number; base?: number; calc?: number; rateDiff?: boolean };
export type StmtPaid = { on: string; amount: number; memo: string; at: string };
export type StmtState = { status: "sent" | "confirmed" | "objected"; due_at: string; deemed: boolean; token: string; calc: number | null; amount: number | null; answered_at: string | null; paid?: StmtPaid | null };
export type PickContract = { id: string; no: string | null; title: string | null; who: string | null; addr: string | null; date: string | null; status: string | null };
export type PickSite = { id: string; title: string; customer: string; startDate: string; status: string; contractNo: string };

/** 그 달 정산 금액: DB가 줄마다 계산한 값(부가세 기준 맞춤)을 쓰고, 없으면 금액×요율 */
export function monthCalc(m: MonthJobs | undefined, s: Settle | null | undefined): number | null {
  if (!m || s?.mode === "unit") return null;
  return m.calc ?? Math.round((m.amount * (Number(s?.rate) || 0)) / 100);
}

/** 지금 달(서울 기준) "2026-12" */
export function seoulMonth(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit" }).format(d).slice(0, 7);
}
export function addMonth(m: string, n: number): string {
  const [y, mo] = m.split("-").map(Number);
  const t = new Date(Date.UTC(y, mo - 1 + n, 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`;
}
export const monthLabel = (m: string) => `${Number(m.slice(5, 7))}월`;

/** 업체 진행 단계: 등록 → 가입 링크 → 가입 서명 → (업체 화면 쓰는 종류만) 업체 계정 → 거래 중 */
export type StepKey = "registered" | "invited" | "signed" | "account" | "active";
export type Step = { key: StepKey; label: string; done: boolean };
export function partnerSteps(p: PtnPartner): Step[] {
  const signed = p.join?.status === "signed";
  const portal = PORTAL_KINDS.includes(p.kind);
  const steps: Step[] = [
    { key: "registered", label: "등록", done: true },
    { key: "invited", label: "가입 링크", done: !!p.join },
    { key: "signed", label: "가입 서명", done: signed },
  ];
  if (portal) steps.push({ key: "account", label: "업체 계정", done: (p.users ?? []).some((u) => u.active) });
  steps.push({ key: "active", label: "거래 중", done: p.status === "active" });
  return steps;
}

export type NextAction =
  | { kind: "approve"; text: string }
  | { kind: "invite"; text: string; locked: boolean }
  | { kind: "reinvite"; text: string; locked: boolean }
  | { kind: "wait_sign"; text: string }
  | { kind: "wait_stmt"; text: string; month: string }
  | { kind: "pay"; text: string; month: string }
  | { kind: "account"; text: string }
  | { kind: "statement"; text: string; month: string }
  | { kind: "objection"; text: string; month: string }
  | { kind: "stopped"; text: string }
  | { kind: "none"; text: string };

/** 업체 한 곳의 다음 할 일 하나 */
// ── 지급일·입금일 ────────────────────────────────────────────────────────────
export { dayText, isOffDay, nextBizDay };
// 사장님 규칙: 업체 수수료·고객사 입금·외주 지급은 다음 달 20일, 소개처는 25일. 그날이 주말·공휴일이면 다음 영업일.
/** 그 달 일감의 지급(입금)일: 다음 달 20일, 쉬는 날이면 다음 영업일.
 *  소개처는 착수한 달의 다음 달 25일(사장님 결정 12/15), 주말이면 그 전 평일, 공휴일이면 다음 영업일 */
export function payDate(month: string, mode?: string): string {
  if (mode !== "referral") return nextBizDay(`${addMonth(month, 1)}-20`);
  const d = `${addMonth(month, 1)}-25`;
  const dow = new Date(`${d}T12:00:00Z`).getUTCDay();
  if (dow === 0 || dow === 6) {
    const t = new Date(`${d}T12:00:00Z`);
    t.setUTCDate(t.getUTCDate() - (dow === 6 ? 1 : 2));
    const fri = t.toISOString().slice(0, 10);
    return isOffDay(fri) ? nextBizDay(d) : fri;
  }
  return nextBizDay(d);
}

export function nextAction(p: PtnPartner, idvLive: boolean, now = new Date()): NextAction {
  const locked = !p.test && !idvLive;
  if (p.status === "stopped") return { kind: "stopped", text: "거래 중지된 업체예요." };
  if (p.status === "review") return { kind: "approve", text: "직접 가입 신청이 들어왔어요. 확인하고 승인해 주세요." };
  const obj = Object.entries(p.stmt_months ?? {}).find(([, s]) => s.status === "objected");
  if (obj) return { kind: "objection", text: `${monthLabel(obj[0])} 정산서에 이의가 들어왔어요. 내용을 보고 연락해 주세요.`, month: obj[0] };
  const j = p.join;
  if (!j) return { kind: "invite", text: locked ? "가입 링크는 휴대폰 본인확인 서비스 연결이 끝나면 보낼 수 있어요. 그동안 기본 정보와 담당자 계정은 정리할 수 있어요." : "가입 링크를 만들어 업체에 보내 주세요.", locked };
  if (j.status === "pending") {
    if (new Date(j.expires_at).getTime() < now.getTime()) return { kind: "reinvite", text: "가입 링크 기한(14일)이 지났어요. 새로 만들어 보내 주세요.", locked };
    return { kind: "wait_sign", text: j.views ? `업체가 링크를 ${j.views}번 열었고, 아직 서명 전이에요.` : "업체가 아직 가입 링크를 열지 않았어요." };
  }
  if (PORTAL_KINDS.includes(p.kind) && !(p.users ?? []).some((u) => u.active)) return { kind: "account", text: "업체 담당자 계정을 만들어 주면 업체가 직접 현장을 맡길 수 있어요." };
  const last = addMonth(seoulMonth(now), -1);
  const lastJobs = (p.months ?? []).find((m) => m.month === last);
  if (lastJobs && lastJobs.count > 0 && !(p.stmt_months ?? {})[last]) return { kind: "statement", text: `${monthLabel(last)} 일감 ${lastJobs.count}건 정산서를 만들어 보내 주세요.`, month: last };
  // 확인된 정산서인데 지급(입금) 기록이 없고 지급일이 됐으면
  const payDay = (m: string) => payDate(m, p.settle?.mode);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(now);
  const due = Object.entries(p.stmt_months ?? {}).filter(([m, s]) => (s.status === "confirmed" || s.deemed) && !s.paid && today >= payDay(m)).sort(([a], [b]) => a.localeCompare(b))[0];
  if (due) {
    const receive = p.settle?.mode === "discount";
    const pd = payDay(due[0]);
    const when = today === pd ? "오늘이 지급일이에요" : `지급일(${Number(pd.slice(5, 7))}월 ${Number(pd.slice(8))}일)이 지났어요`;
    const amt = due[1].calc != null ? `${Math.round(due[1].calc).toLocaleString("ko-KR")}원 ` : "";
    return { kind: "pay", text: receive ? `${monthLabel(due[0])} 공사대금 ${when.replace("지급일", "입금일")}. 들어왔으면 입금 확인을 기록해 주세요.` : `${monthLabel(due[0])} 정산 ${amt}${when}. 보냈으면 지급 완료를 기록해 주세요.`, month: due[0] };
  }
  const wait = Object.entries(p.stmt_months ?? {}).filter(([, s]) => s.status === "sent" && !s.deemed).sort(([a], [b]) => b.localeCompare(a))[0];
  if (wait) return { kind: "wait_stmt", text: `${monthLabel(wait[0])} 정산서를 보냈고, 업체 답을 기다리고 있어요.`, month: wait[0] };
  return { kind: "none", text: "지금 할 일이 없어요." };
}

export type PtnTodo = { id: string; tone: "urgent" | "normal" | "info"; title: string; detail: string; partnerId?: string; action: NextAction["kind"] | "job" | "found"; month?: string };

/** 업체 쪽 할 일 전체 (관리 화면 '할 일'과 오늘 화면이 같이 씀). 시험 업체는 뺀다. */
export function ptnTodos(list: PtnList, jobs: { id: string; status: string; org_name: string; org_is_test?: boolean; data?: { title?: string }; lead?: unknown }[], now = new Date()): PtnTodo[] {
  const out: PtnTodo[] = [];
  // 상담으로 이어진 요청은 상담 쪽 할 일(새 문의)로 보이므로 여기서는 빼기
  for (const j of jobs.filter((x) => x.status === "requested" && !x.org_is_test && !x.lead))
    out.push({ id: `job-${j.id}`, tone: "urgent", title: `${j.org_name} 견적 요청`, detail: j.data?.title ?? "", action: "job" });
  for (const p of list.data.filter((x) => !x.test)) {
    const a = nextAction(p, !!list.idv_live, now);
    if (a.kind === "none" || a.kind === "stopped" || a.kind === "wait_sign" || a.kind === "wait_stmt") continue;
    if ((a.kind === "invite" || a.kind === "reinvite") && a.locked) continue; // 본인인증 열리기 전엔 할 수 없는 일이라 따로 한 줄로 알림
    // 정산서는 약관상 다음 달 5일까지 보낸다. 6일부터는 급한 일로 올린다.
    const late = a.kind === "statement" && Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", day: "2-digit" }).format(now)) > 5;
    out.push({ id: `p-${p.id}-${a.kind}`, tone: a.kind === "objection" || a.kind === "approve" || late ? "urgent" : "normal", title: p.name, detail: a.text, partnerId: p.id, action: a.kind, month: "month" in a ? a.month : undefined });
  }
  for (const f of list.found)
    out.push({ id: `found-${f.co}`, tone: "info", title: `등록 안 된 업체: ${f.co}`, detail: `일정에 일감 ${f.jobs}건이 있는데 업체 목록에 없어요. 종류를 골라 등록해 주세요.`, action: "found" });
  return out;
}

/** 할 일 한 줄을 눌렀을 때 갈 곳 (업체 상세, 해당 칸) */
export function ptnTodoHref(t: PtnTodo, base = "/admin"): string {
  if (!t.partnerId) return `${base}/partners`;
  const q = t.action === "approve" ? "" : `?do=${t.action}${t.month ? `&m=${t.month}` : ""}`;
  return `${base}/partners/${t.partnerId}${q}`;
}

/** 가입 링크를 업체에 보낼 때 같이 보내는 문구 */
export function joinMessage(name: string, url: string): string {
  return `[다다철거] ${name} 업체 가입 안내입니다.\n아래 링크에서 사업자 확인, 대표자 본인인증, 거래·정산 약관 서명을 해 주세요. 링크는 14일 동안 열려요.\n${url}`;
}

/** 업체 담당자 계정을 만든 뒤 보내는 안내 (비밀번호는 넣지 않는다) */
export const PARTNER_LOGIN_URL = "https://www.bandeutjipsuri.co.kr/partners/login";
export function accountMessage(name: string, login: string): string {
  return `[다다철거] ${name} 담당자 계정 안내입니다.\n아이디: ${login}\n로그인: ${PARTNER_LOGIN_URL}\n처음 비밀번호는 따로 알려 드려요. 로그인하면 철거 현장을 맡기고 견적·진행 상황을 볼 수 있어요.`;
}

/** 월 정산에서 정산 금액의 뜻 */
export function calcLabel(s: Settle | null | undefined): { label: string; dir: "pay" | "receive" | "none" } {
  switch (s?.mode) {
    case "fee": return { label: "줄 수수료", dir: "pay" };
    case "referral": return { label: "줄 소개 수수료", dir: "pay" };
    case "discount": return { label: "할인액", dir: "none" };
    default: return { label: "건별 단가", dir: "none" };
  }
}
