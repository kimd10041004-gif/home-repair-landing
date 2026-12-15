// ─────────────────────────────────────────────────────────────────────────
// 직원·권한 공용 규칙 (화면·서버·미들웨어가 같이 쓴다. DB 쪽은 db/org_v1.sql)
//
// - 권한 열쇠는 '기능.동작'. 범위는 own(내 것) < team < branch < company < all.
// - 사장님(환경 설정 계정으로 로그인)은 root: 모든 것을 할 수 있다.
// - 이 파일의 canAt 규칙은 DB의 _org_can과 같아야 한다(시험 orgtest가 둘을 맞춰 본다).
// ─────────────────────────────────────────────────────────────────────────

export type Scope = "own" | "team" | "branch" | "company" | "all";
export const SCOPES: Scope[] = ["own", "team", "branch", "company", "all"];
export const SCOPE_LABEL: Record<Scope, string> = { own: "맡은 것만", team: "우리 팀", branch: "우리 지점", company: "회사 전체", all: "플랫폼 전체" };
export const scopeRank = (s: string | undefined | null): number => (s ? SCOPES.indexOf(s as Scope) + 1 : 0);

export type Action = "view" | "edit" | "approve";
export const ACTION_LABEL: Record<Action, string> = { view: "보기", edit: "하기", approve: "승인" };

/** 기능(영역) 목록. 화면의 권한표 순서이기도 하다. keys는 DB org_perm_keys와 같아야 한다. */
export const AREAS = [
  { id: "inq", label: "상담", desc: "들어오는 문의·상담 접수함", actions: ["view", "edit", "approve"] },
  { id: "sales", label: "영업 연락", desc: "먼저 연락하는 업체·고객사 목록과 통화 기록", actions: ["view", "edit"] },
  { id: "quote", label: "견적", desc: "견적서 만들기·보내기, 승인", actions: ["view", "edit", "approve"] },
  { id: "contract", label: "계약", desc: "계약서·서명·변경 계약", actions: ["view", "edit", "approve"] },
  { id: "site", label: "현장", desc: "현장 일지·사진·체크리스트", actions: ["view", "edit"] },
  { id: "sched", label: "일정", desc: "공사 일정", actions: ["view", "edit"] },
  { id: "ptn", label: "업체", desc: "업체 명부·가입·계정·현장 요청", actions: ["view", "edit", "approve"] },
  { id: "settle", label: "정산", desc: "월 정산서 만들기·보내기", actions: ["view", "edit", "approve"] },
  { id: "pay", label: "지급·입금", desc: "돈 보낸 것·받은 것 기록, 지급 승인", actions: ["view", "edit", "approve"] },
  { id: "money", label: "매출·실적", desc: "매출, 직원별 실적", actions: ["view"] },
  { id: "cust", label: "손님 연락처", desc: "손님 이름·전화번호 전부 보기(없으면 가려짐)", actions: ["pii"] },
  { id: "staff", label: "직원·권한", desc: "직원 추가·막기, 역할 주기, 역할 만들기(승인)", actions: ["view", "edit", "approve"] },
  { id: "web", label: "홈페이지", desc: "홈페이지 사진·가격·문구", actions: ["view", "edit"] },
  { id: "org", label: "회사·지점·팀", desc: "지점·팀 만들기와 설정", actions: ["view", "edit"] },
  { id: "audit", label: "기록", desc: "누가 언제 무엇을 했는지", actions: ["view"] },
] as const;

export type AreaId = (typeof AREAS)[number]["id"];
export const PERM_KEYS: string[] = AREAS.flatMap((a) => a.actions.map((x) => `${a.id}.${x}`));
export const permLabel = (key: string): string => {
  const [area, act] = key.split(".");
  const a = AREAS.find((x) => x.id === area);
  if (!a) return key;
  return act === "pii" ? a.label : `${a.label} ${ACTION_LABEL[act as Action] ?? act}`;
};

export type Perms = Record<string, Scope>;

/** 세션에 담는 소속 한 줄(짧은 이름: 쿠키 크기) */
export type MemberSnap = { c: string; b: string | null; t: string | null; r: string };
export type ActorSnap = { n: string; m: MemberSnap[]; r: Record<string, Perms>; an?: string | null };

/** 로그인한 사람. root는 사장님(모든 권한). */
export type Actor = { root: true; id: "p-root"; name: string } | { root: false; id: string; name: string; m: MemberSnap[]; r: Record<string, Perms>; appName?: string | null };
export const ROOT_ACTOR: Actor = { root: true, id: "p-root", name: "사장님" };

/** 일 하나가 어디에 속하는지. owner는 맡은 사람(person id). */
export type Ctx = { company: string; branch?: string | null; team?: string | null; owner?: string | null };

/** 기본 회사·지점(1단계: 다다철거 직영 본점). 예전 데이터는 여기로 본다. */
export const DEFAULT_COMPANY = "dada";
export const DEFAULT_BRANCH = "dada-main";

/** DB _org_can과 같은 규칙 */
export function canAt(actor: Actor, perm: string, ctx: Ctx): boolean {
  if (actor.root) return true;
  for (const m of actor.m) {
    const s = actor.r[m.r]?.[perm];
    if (!s) continue;
    if (s === "all") return true;
    if (s === "company" && m.c === ctx.company) return true;
    if (s === "branch" && m.c === ctx.company && m.b && m.b === (ctx.branch ?? null)) return true;
    if (s === "team" && m.c === ctx.company && m.t && m.t === (ctx.team ?? null)) return true;
    if (s === "own" && m.c === ctx.company && ctx.owner && ctx.owner === actor.id) return true;
  }
  return false;
}

/** 어느 범위로든 그 권한이 있는지(메뉴·주소 열기 판단용) */
export function hasAny(actor: Actor, perm: string): boolean {
  if (actor.root) return true;
  return actor.m.some((m) => Boolean(actor.r[m.r]?.[perm]));
}

/** 그 권한의 가장 넓은 범위 */
export function bestScope(actor: Actor, perm: string): Scope | null {
  if (actor.root) return "all";
  let best = 0;
  for (const m of actor.m) best = Math.max(best, scopeRank(actor.r[m.r]?.[perm]));
  return best ? SCOPES[best - 1] : null;
}

/**
 * 주소별로 필요한 권한. any = 로그인만, root = 사장님만. 목록에 없는 주소는 사장님만(막는 쪽이 기본).
 * "열쇠@회사" = 그 회사 전체 범위로 가져야 함(업체 명부·홈페이지 내용처럼 회사 하나에 묶인 자료).
 * "a|b" = 둘 중 하나.
 */
export function routePerm(pathname: string, method = "GET"): string {
  const read = method === "GET" || method === "HEAD";
  const p = pathname.replace(/\/+$/, "") || "/";
  // 화면
  if (p === "/admin" || p === "/admin/more" || p === "/admin/account") return "any";
  if (p.startsWith("/admin/leads")) return "inq.view";
  if (p.startsWith("/admin/sites")) return "site.view";
  if (p.startsWith("/admin/schedule")) return "sched.view";
  if (p.startsWith("/admin/partners")) return `ptn.view@${DEFAULT_COMPANY}`;
  if (p === "/admin/site") return `web.view@${DEFAULT_COMPANY}`;
  if (p.startsWith("/admin/staff")) return "staff.view";
  if (p.startsWith("/admin/sales")) return "sales.view";
  // 계약·견적 보기: 계약이나 견적 중 하나라도 볼 수 있으면(무엇을 보는지는 DB가 거른다)
  if (p.startsWith("/admin/docs")) return "contract.view|contract.edit|quote.view|quote.edit|site.view";
  // 승인함: 승인할 권한이 있거나, 승인을 요청할 일(지급 기록·업체 조건·상담 지우기)을 하는 사람만. 볼 것은 DB가 거른다(내 요청 + 내가 승인할 것)
  if (p === "/admin/approvals") return "pay.approve|inq.approve|ptn.approve|pay.edit|ptn.edit|inq.edit";
  // API
  if (p === "/api/admin/today" || p === "/api/admin/me" || p === "/api/admin/logout") return "any";
  if (p === "/api/admin/push") return "any"; // 기기는 사람별로 저장, 볼 수 있는 일만 알린다
  if (p.startsWith("/api/admin/approvals")) return "any"; // 요청·승인 권한은 DB가 확인한다
  if (p.startsWith("/api/admin/sales")) return read ? "sales.view" : "sales.edit";
  // 계약·견적: 읽기는 볼 수 있는 사람, 쓰기는 견적·계약 고치기, 대표 승인은 사장님(무엇을 바꿀 수 있는지는 DB가 다시 확인)
  // 계약서 '업체 일감'(어느 업체 일인지 잇기): 바꾸기는 업체 고칠 권한
  if (/^\/api\/admin\/docs\/c\/[^/]+\/partner$/.test(p) && !read) return `ptn.edit@${DEFAULT_COMPANY}`;
  if (p.startsWith("/api/admin/docs")) return read ? "contract.view|contract.edit|quote.view|quote.edit|site.view" : p.endsWith("/approve") ? "root" : "quote.edit|contract.edit";
  if (p === "/api/admin/staff/people") return "any"; // 배정할 사람 고르기(이름만, 권한 범위 안)
  if (p.startsWith("/api/admin/leads")) {
    if (/\/(contract|convert)$/.test(p)) return "site.edit";
    if (read) return "inq.view";
    if (method === "DELETE") return "inq.approve";
    return "inq.edit";
  }
  if (p.startsWith("/api/admin/sites")) return read ? "site.view" : "site.edit";
  if (p === "/api/admin/photos") return "site.edit|web.edit"; // 현장·홈페이지 사진 올리기
  if (p === "/api/admin/site-data") return `${read ? "web.view" : "web.edit"}@${DEFAULT_COMPANY}`;
  // 업체 명부·정산은 지금 다다철거 한 회사의 자료다(업체 회사 나누기는 5단계)
  if (p.startsWith("/api/admin/partners/paid")) return `pay.edit@${DEFAULT_COMPANY}`;
  if (p.startsWith("/api/admin/partners/statement")) return `${read ? "settle.view" : "settle.edit"}@${DEFAULT_COMPANY}`;
  if (p.startsWith("/api/admin/partners")) return `${read ? "ptn.view" : "ptn.edit"}@${DEFAULT_COMPANY}`;
  if (p.startsWith("/api/admin/staff/log")) return "any"; // DB가 기록 범위를 거른다
  if (p.startsWith("/api/admin/staff")) return read ? "staff.view" : "staff.edit";
  return "root";
}

export function allowed(actor: Actor, perm: string): boolean {
  if (perm === "any") return true;
  if (perm === "root") return actor.root;
  if (perm === "app") return actor.root || appRoleOf(actor) !== null;
  if (perm === "app.manager") return actor.root || appRoleOf(actor) === "manager";
  if (perm.includes("|")) return perm.split("|").some((x) => allowed(actor, x));
  const [key, company] = perm.split("@");
  if (company) return canAt(actor, key, { company, branch: null, team: null, owner: null });
  return hasAny(actor, key);
}

/** 주 메뉴 중 이 사람이 열 수 있는 것 */
export function allowedTabs(actor: Actor): string[] {
  // 영업 칸은 영업이 주 업무인 직원(현장 권한 없음)에게만 아래 탭(오늘 다음)으로. 사장님·실장은 오늘 화면과 '전체'에서 연다
  const salesTab = !actor.root && !hasAny(actor, "site.view");
  const tabs = ["/admin", ...(salesTab ? ["/admin/sales"] : []), "/admin/leads", "/admin/sites", "/admin/schedule", "/admin/more"];
  return tabs.filter((h) => allowed(actor, routePerm(h)));
}

/** 손님 전화번호 가리기: 010-1234-5678 → 010-****-5678 */
export function maskPhone(phone: string): string {
  const d = phone.replace(/[^0-9]/g, "");
  if (d.length < 8) return phone ? "가려짐" : "";
  return `${d.slice(0, 3)}-****-${d.slice(-4)}`;
}

/** 손님 이름 가리기: 김철수 → 김** */
export function maskName(name: string): string {
  const t = name.trim();
  if (!t) return "";
  return t[0] + "*".repeat(Math.max(1, Math.min(t.length - 1, 3)));
}

// ── 화면용 타입(oa_org 응답) ──────────────────────────────────────────────
export type Company = { id: string; name: string; kind: "hq" | "direct" | "franchise" | "owner" | "partner"; parent_id: string | null; status: "active" | "off" | "closed"; created_at: string };
export type Branch = { id: string; company_id: string; name: string; region: string; status: "active" | "off" | "closed"; created_at: string };
export type Team = { id: string; company_id: string; branch_id: string | null; name: string; status: "active" | "off" | "closed"; created_at: string };
export type Role = { id: string; company_id: string | null; name: string; about: string; perms: Perms; side: "inside" | "outside"; locked: boolean; status: "active" | "off"; sort: number };
export type Member = { id: number; company: string; branch: string | null; team: string | null; role: string; since: string };
export type Person = {
  id: string; login: string | null; name: string; phone: string;
  status: "invited" | "active" | "paused" | "left"; root: boolean; hasPass: boolean; setupOpen: boolean; setupExp: string | null;
  locked: boolean; lastLogin: string | null; createdAt: string; members: Member[];
};
export type OrgData = { me: string; root: boolean; companies: Company[]; branches: Branch[]; teams: Team[]; roles: Role[]; people: Person[]; perm_keys: string[] };
export type LogItem = { id: number; at: string; actor: string | null; actorName: string | null; company: string | null; action: string; type: string; target: string; detail: Record<string, unknown> };

export const COMPANY_KIND_LABEL: Record<Company["kind"], string> = { hq: "본사", direct: "직영", franchise: "가맹점", owner: "합류 사장님", partner: "업체 회사" };
export const PERSON_STATUS_LABEL: Record<Person["status"], string> = { invited: "비밀번호 정하기 전", active: "사용 중", paused: "잠시 막음", left: "그만둠" };

export const ORG_ERROR: Record<string, string> = {
  FORBIDDEN: "서버 설정이 아직 안 됐어요.",
  NO_PERM: "이 일을 할 권한이 없어요.",
  NOT_IN_ROSTER: "계약서 앱 팀장 명단에 없는 이름이에요. 계약서 앱 설정에서 먼저 넣어 주세요.",
  NAME_TAKEN: "그 이름은 이미 다른 직원에게 연결돼 있어요.",
  ROLE_TOO_HIGH: "내가 가진 권한보다 넓은 역할은 줄 수 없어요.",
  NOT_SELF: "자기 역할은 스스로 바꿀 수 없어요.",
  BAD_NAME: "이름을 확인해 주세요.",
  BAD_LOGIN: "아이디는 영어 소문자·숫자로 3~30자예요.",
  BAD_PHONE: "전화번호를 확인해 주세요.",
  BAD_UNIT: "회사·지점·팀을 다시 골라 주세요.",
  BAD_ROLE: "역할을 다시 골라 주세요.",
  LOGIN_TAKEN: "이미 쓰는 아이디예요.",
  NOT_FOUND: "찾을 수 없어요.",
  LEFT: "그만둔 사람은 다시 열 수 없어요. 새로 추가해 주세요.",
  NO_PASS: "비밀번호를 정한 뒤에 열 수 있어요.",
  BAD_PERMS: "권한 값이 잘못됐어요.",
  LOCKED_ROLE: "사장 역할은 바꿀 수 없어요.",
  ROLE_IN_USE: "이 역할을 쓰는 직원이 있어서 끌 수 없어요.",
  UNIT_IN_USE: "여기 속한 직원이 있어서 끌 수 없어요.",
  BAD_ID: "주소 이름(영어)을 확인해 주세요. 다른 곳이 이미 쓰고 있을 수도 있어요.",
  BAD_KIND: "종류를 다시 골라 주세요.",
  BAD_STATUS: "상태 값이 잘못됐어요.",
  BAD_LINK: "링크가 지났거나 이미 썼어요. 관리자에게 새 링크를 받아 주세요.",
  BAD_HASH: "비밀번호를 다시 넣어 주세요.",
  WEAK_PASS: "비밀번호는 10자 이상이어야 해요. 한글은 24자, 영문·숫자는 72자까지예요.",
  BAD_OLD_PASS: "지금 비밀번호가 맞지 않아요.",
  SESSION_OLD: "다시 로그인해 주세요.",
  UNAVAILABLE: "서버에 잠깐 닿지 않아요. 잠시 뒤 다시 해 주세요.",
  NOT_CONFIGURED: "서버 설정이 아직 안 됐어요.",
};
export const orgError = (code: unknown): string => ORG_ERROR[String(code)] ?? "처리하지 못했어요.";

/** 기록 한 줄을 읽기 쉬운 말로 */
export const LOG_LABEL: Record<string, string> = {
  "login.ok": "로그인", "login.fail": "로그인 실패", "login.locked": "로그인 잠김(5번 틀림)",
  "person.add": "직원 추가", "person.edit": "직원 정보 바꿈", "person.role": "역할·소속 바꿈", "person.join": "다른 곳에 소속 추가",
  "person.setup_link": "비밀번호 정하기 링크 만듦", "person.password_set": "비밀번호 정함", "person.password_changed": "비밀번호 바꿈",
  "person.paused": "잠시 막음", "person.active": "다시 열음", "person.left": "그만둠 처리",
  "role.add": "역할 만듦", "role.edit": "역할 고침",
  "company.add": "회사 추가", "company.edit": "회사 고침", "branch.add": "지점 추가", "branch.edit": "지점 고침", "team.add": "팀 추가", "team.edit": "팀 고침",
  "sales.add": "영업 연락할 곳 추가", "sales.assign": "영업 담당 바꿈", "sales.dnc": "연락 거절 표시",
  "approval.request": "승인 요청", "approval.approve": "승인", "approval.reject": "거절", "approval.cancel": "요청 취소", "approval.done": "승인한 일 처리",
  "lead.view": "상담 열어 봄", "lead.assign": "상담 담당자 바꿈", "lead.handover": "맡은 상담 넘김", "lead.delete": "상담 지움",
  "ptn.qrule": "업체 견적 기준 바꿈", "ptn.doclink": "계약서 업체 일감 바꿈",
};

// ── 영업 연락 ──────────────────────────────────────────────────────────────
export type SalesKind = "interior" | "realty" | "mall" | "builder" | "franchise" | "etc";
export const SALES_KIND_LABEL: Record<SalesKind, string> = { interior: "인테리어", realty: "부동산", mall: "상가·건물 관리", builder: "건설·시공사", franchise: "프랜차이즈 본사", etc: "기타" };
export type SalesStatus = "new" | "contacted" | "interested" | "meeting" | "won" | "paused" | "refused";
export const SALES_STATUS_LABEL: Record<SalesStatus, string> = { new: "연락 전", contacted: "연락함", interested: "관심 있음", meeting: "미팅 잡음", won: "거래 시작", paused: "보류", refused: "거절" };
export type TouchChannel = "call" | "sms" | "kakao" | "visit" | "email" | "etc";
export const CHANNEL_LABEL: Record<TouchChannel, string> = { call: "전화", sms: "문자", kakao: "카톡", visit: "방문", email: "메일", etc: "기타" };
export type TouchResult = "no_answer" | "talked" | "interested" | "meeting" | "refused" | "won" | "etc";
export const RESULT_LABEL: Record<TouchResult, string> = { no_answer: "안 받음", talked: "통화함", interested: "관심 있음", meeting: "미팅 잡음", refused: "거절", won: "거래 시작", etc: "기타" };
export type SalesTarget = {
  id: string; company_id: string; branch_id: string | null; owner: string | null; ownerName: string | null;
  name: string; kind: SalesKind; contact_name: string; phone: string; region: string; source: string;
  status: SalesStatus; next_at: string | null; dnc: boolean; partner_id: string | null; note: string;
  touches: number; lastAt: string | null; canEdit: boolean; canAssign: boolean; piiHidden: boolean; created_at: string; updated_at: string;
};
export type SalesTouch = { id: number; at: string; by: string | null; channel: TouchChannel; result: TouchResult; memo: string; next_at: string | null };

// ── 승인 ──────────────────────────────────────────────────────────────────
export type ApprovalKind = "pay" | "lead.delete" | "ptn.terms";
export const APPROVAL_KIND_LABEL: Record<ApprovalKind, string> = { pay: "업체 지급", "lead.delete": "상담 지우기", "ptn.terms": "정산 조건 바꾸기" };
export type ApprovalStatus = "pending" | "approved" | "rejected" | "cancelled" | "done";
export const APPROVAL_STATUS_LABEL: Record<ApprovalStatus, string> = { pending: "승인 기다림", approved: "승인됨", rejected: "거절됨", cancelled: "취소함", done: "처리 끝" };
export type Approval = {
  id: number; company: string; kind: ApprovalKind; target: string; title: string; amount: number | null; payload: Record<string, unknown>; note: string;
  status: ApprovalStatus; requestedAt: string; requestedBy: string; requester: string | null; decidedAt: string | null; decider: string | null; decisionNote: string; doneAt: string | null;
  canDecide: boolean; mine: boolean;
};
Object.assign(ORG_ERROR, {
  DNC: "연락 거절한 곳이에요. 다시 연락하지 않아요.",
  BAD_OWNER: "담당자를 다시 골라 주세요.",
  BAD_DATE: "날짜를 확인해 주세요.",
  BAD_INPUT: "입력값을 확인해 주세요.",
  BAD_AMOUNT: "금액을 확인해 주세요.",
  ALREADY: "같은 일에 대한 요청이 이미 있어요. 승인함에서 확인해 주세요.",
  OWN_REQUEST: "자기 요청은 자기가 승인할 수 없어요. 다른 승인 권한자에게 부탁해 주세요.",
  NOT_PENDING: "이미 처리된 요청이에요.",
  NOT_APPROVED: "승인된 요청이 아니에요.",
});

// ── 계약서 앱(dada-contract) 역할: DB _org_app_role과 같은 규칙 ─────────────────────
export type AppRole = "manager" | "leader" | null;
/** 다다철거(dada) 소속 권한으로 계약서 앱에 어떤 역할로 들어가는지 */
export function contractAppRole(perms: Perms): AppRole {
  const wide = (k: string) => perms[k] === "company" || perms[k] === "all";
  if (wide("contract.edit") && wide("cust.pii")) return "manager";
  if (perms["site.view"] || perms["site.edit"] || perms["contract.view"]) return "leader";
  return null;
}
export const APP_ROLE_TEXT: Record<"manager" | "leader" | "none", { title: string; short: string; sub: string }> = {
  manager: { title: "실장으로 들어가요", short: "실장", sub: "계약서 작성·모든 현장·일정. 급여·세금 자료는 사장님만" },
  leader: { title: "팀장으로 들어가요", short: "팀장", sub: "연결한 팀장 이름(없으면 직원 이름)이 현장 인원에 들어간 현장만 보여요" },
  none: { title: "못 들어가요", short: "못 들어감", sub: "현장이나 계약 권한이 있어야 들어가요" },
};

/** 로그인한 사람의 계약서 앱 역할(다다철거 소속 권한을 합쳐서). 사장님은 null이 아니라 따로 본다. */
export function appRoleOf(actor: Actor): AppRole {
  if (actor.root) return "manager";
  const order = ["own", "team", "branch", "company", "all"];
  const merged: Perms = {};
  for (const m of actor.m.filter((x) => x.c === DEFAULT_COMPANY)) {
    for (const [k, v] of Object.entries(actor.r[m.r] ?? {})) if (!merged[k] || order.indexOf(v) > order.indexOf(merged[k])) merged[k] = v;
  }
  return contractAppRole(merged);
}

/** 계약서 앱 일정에 적히는 '내 이름'(팀장 이름 연결이 있으면 그 이름, 없으면 직원 이름). 사장님은 없음. */
export const myCrewName = (a: Actor): string | null => (a.root ? null : (a.appName || a.name || "").trim() || null);
/** 현장 담당 칸(쉼표·공백으로 여러 명일 수 있음)에 그 이름이 들어 있는지 */
export function crewHas(crew: string | undefined | null, name: string | null): boolean {
  if (!crew || !name) return false;
  if (crew.trim() === name) return true;
  return crew.split(/[,·/\s]+/).map((x) => x.trim()).filter(Boolean).includes(name);
}
