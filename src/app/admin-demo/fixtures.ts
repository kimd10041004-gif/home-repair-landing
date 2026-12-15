// 예시 화면(/admin-demo) 전용 가짜 데이터. 실제 손님·업체 정보가 아니다. 날짜는 오늘 기준으로 만든다.
import type { Lead } from "@/lib/leadShared";
import type { ContractData, ContractDetail, QuoteData } from "@/lib/docsShared";
import type { FieldCheckItem, FieldLog } from "@/lib/fieldLog";
import { addMonth, seoulMonth, type PtnList, type PtnPartner, type PtnKind, type Settle } from "@/lib/ptnShared";
import type { Approval, LogItem, OrgData, Perms, Role, SalesTarget, SalesTouch } from "@/lib/orgShared";
import { PERM_KEYS } from "@/lib/orgShared";

// fieldLog.ts는 서버 저장소 코드를 같이 불러오므로 체크리스트 기본값만 여기 둔다(같은 이름).
export const defaultChecklist = (): FieldCheckItem[] => ["엘리베이터·복도 보양", "철거 작업", "폐기물 반출", "현장 청소·정리", "철거 후 사진"].map((label, i) => ({ id: `c${i + 1}`, label, done: false }));

const ymd = (n: number) => {
  const d = new Date(Date.now() + n * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(d);
};
const ago = (h: number) => new Date(Date.now() - h * 3600000).toISOString();
/** 서울 시각 'YYYY-MM-DDTHH:mm' (h시간 뒤, 음수면 전) */
const seoulAt = (h: number) => new Date(Date.now() + 9 * 3600000 + h * 3600000).toISOString().slice(0, 16);
const by = (who: "park" | "root") => (who === "park" ? { by: "pDemoPark1", byName: "박예시" } : { by: "p-root", byName: "사장님" });
let n = 0;
const id = (p: string) => `${p}Demo${String(++n).padStart(4, "0")}xxxxxxxxxxxxxx`.slice(0, 24);

function lead(o: Partial<Lead> & Pick<Lead, "area" | "status">, hours: number, updHours = hours): Lead {
  return { id: id("L"), createdAt: ago(hours), name: "", phone: "", wantDate: "", memo: "", photos: [], quote: null, consentAt: ago(hours), note: "", siteId: "", updatedAt: ago(updHours), ...o };
}

export function demoLeads(): Lead[] {
  return [
    lead({ area: "예시 수원시 영통구 매탄동", status: "new", name: "예시 고객A", assignee: "pDemoPark1", phone: "010-0000-0001", wantDate: ymd(9), quote: { kind: "home", type: "아파트 전체", pyeong: 25, total: 1750000, pay: 1750000, subsidy: 0, summary: "- 아파트 전체 철거 (25평 × 7만원): 1,750,000원" } }, 0.5),
    lead({ area: "예시 인천 연수구 연수동", status: "new", source: "daangn", memo: "상가 20평 원상복구 문의, 채팅으로 사진 받음", consentAt: "" }, 6),
    lead({ area: "예시 용인 수지구 풍덕천동", status: "quoted", source: "sellinhae", name: "예시 고객B", phone: "010-0000-0002", wantDate: ymd(25), consentAt: "", note: "33평, 엘베 있음. 견적 451만 보냄", quoteAmount: 4510000, docs: { quote: { id: "QDemo0001", no: "DD-261214-01", total: 4090000 }, contract: { id: "CDemo0004", no: "D-2612-004" } },
      log: [{ at: ago(118), ...by("root"), kind: "chat", text: "셀인해 채팅으로 평면도 받음" }, { at: ago(118), ...by("root"), kind: "status", text: "새 문의 → 연락함" }, { at: ago(80), ...by("root"), kind: "status", text: "연락함 → 견적 보냄" }] }, 120, 80),
    lead({ area: "예시 서울 관악구 신림동", status: "contacted", source: "phone", name: "예시 고객C", assignee: "pDemoPark1", phone: "010-0000-0003", consentAt: "", nextAt: seoulAt(-0.5),
      log: [{ at: ago(28), ...by("park"), kind: "call", text: "다음 주 방문 원함, 평면도 문자로 받기로" }, { at: ago(28), ...by("park"), kind: "status", text: "새 문의 → 연락함" }, { at: ago(4), ...by("park"), kind: "noanswer" }, { at: ago(4), ...by("park"), kind: "next", text: "오늘 저녁" }] }, 30, 4),
    lead({ area: "예시 성남 분당구 정자동", status: "visit", name: "예시 고객D", assignee: "pDemoPark1", phone: "010-0000-0004", wantDate: ymd(4), visitAt: `${ymd(1)}T14:00`,
      log: [{ at: ago(48), ...by("park"), kind: "call", text: "내일 오후 방문 약속" }, { at: ago(20), ...by("park"), kind: "visit", text: "내일 오후 2시" }] }, 50, 20),
    lead({ area: "예시 화성 동탄", status: "won", source: "referral", name: "예시 고객E", phone: "010-0000-0005", consentAt: "", docs: { contract: { id: "CDemo0001", no: "D-2612-001" } } }, 200, 150),
    lead({ area: "예시 부천 중동", status: "lost", name: "예시 고객F", phone: "010-0000-0006" }, 400, 300),
    // 영업(정예시)이 영업처에서 받아 넣은 일: 하나는 상담 직원이 맡아 견적까지(영업은 보기만), 하나는 영업이 직접 맡음
    lead({ area: "예시 고양 일산동구 장항동", status: "quoted", source: "partner", name: "예시 고객G", phone: "010-0000-0007", consentAt: "", by: "pDemoNew01", fromSales: { id: "sDemo00005", name: "예시 프랜차이즈" }, assignee: "pDemoPark1", quoteAmount: 2860000, memo: "가맹점 이전, 상가 22평 원상복구" }, 30, 4),
    // 업체(예시 일감업체 가)가 맡긴 일: 견적서를 쓰면 그 업체 기준이 처음부터 들어간다
    lead({ area: "예시 수원 권선구 권선동", status: "contacted", source: "partner", name: "예시 고객I", phone: "010-0000-0009", consentAt: "", partner: { id: "pDemoJob01", name: "예시 일감업체 가" }, partnerJob: "jDemo00002", partnerContact: { name: "예시 담당", phone: "010-0000-0090" }, log: [{ at: ago(1), by: "partner", byName: "예시 담당 (예시 일감업체 가)", kind: "partner", text: "업체 메모 · 착수일을 23일로 미뤄 주실 수 있을까요?" }], assignee: "pDemoPark1", memo: "[업체 요청] 예시 일감업체 가 · 예시 권선동 아파트 32평\n아파트 전체 · 32평 · 엘리베이터 있음", quote: null }, 8),
    lead({ area: "예시 서울 마포구 서교동", status: "new", source: "partner", name: "예시 고객H", phone: "010-0000-0008", consentAt: "", by: "pDemoNew01", fromSales: { id: "sDemo00001", name: "예시 인테리어" }, assignee: "pDemoNew01", memo: "카페 철거, 다음 주 공사" }, 3),
  ];
}

function site(title: string, o: Partial<FieldLog>): FieldLog {
  const checklist = defaultChecklist();
  return { id: id("S"), title, customer: "", scope: "", startDate: ymd(0), endDate: ymd(0), status: "scheduled", completedAt: "", plan: [], crewName: "", checklist, crewKey: "demo", createdAt: ago(100), updatedAt: ago(10), entries: [], ...o };
}

export function demoSites(): FieldLog[] {
  const done = defaultChecklist().map((c, i) => ({ ...c, done: i < 3 }));
  return [
    site("예시 동탄 아파트 전체 철거", { contractNo: "D-2612-001", customer: "예시 고객E 고객님", startDate: ymd(0), endDate: ymd(2), status: "working", crewName: "예시팀장", checklist: done, plan: [{ date: ymd(0), text: "보양·주방 철거" }, { date: ymd(1), text: "욕실 철거·반출" }, { date: ymd(2), text: "청소·사진" }] }),
    site("예시 신림 상가 원상복구", { startDate: ymd(-6), endDate: ymd(-1), status: "working", crewName: "예시팀장" }),
    site("예시 정자동 욕실 철거", { startDate: ymd(2), endDate: ymd(2) }),
    site("예시 영통 원룸 철거", { contractNo: "D-2611-014", startDate: ymd(-8), endDate: ymd(-7), status: "done", completedAt: ymd(-7), crewName: "예시팀장", checklist: defaultChecklist().map((c) => ({ ...c, done: true })) }),
  ];
}

// ── 업체 명부 예시 (가짜 업체) ──────────────────────────────────────────────

const SETTLE: Record<PtnKind, Settle> = {
  jobgiver: { mode: "fee", rate: 10, base: "공사금액(부가세 별도)", vat: "excl", close: "매월 말일", stmt: "다음 달 5일까지 정산서 발송", pay: "다음 달 20일, 주말·공휴일이면 다음 영업일 (공사대금은 현장마다 받고, 한 달 치 수수료를 모아 지급)", objectDays: 7 },
  client: { mode: "discount", rate: 10, base: "견적 금액", vat: "excl", close: "매월 말일", stmt: "다음 달 5일까지 정산서 발송", pay: "다음 달 20일, 주말·공휴일이면 다음 영업일 (한 달 치 공사대금을 모아 다다에 입금)", objectDays: 7 },
  subcon: { mode: "unit", rate: 0, base: "건별 합의 단가", vat: "excl", close: "매월 말일", stmt: "다음 달 5일까지 정산서 발송", pay: "다음 달 20일, 주말·공휴일이면 다음 영업일 (한 달 치 대금을 모아 다다가 지급)", objectDays: 7 },
  referrer: { mode: "referral", rate: 5, base: "철거 공사금액(부가세 포함)", vat: "incl", close: "작업 착수일 기준", stmt: "지급 전 정산서 발송", pay: "다음 달 25일 (25일이 주말이면 앞 평일, 공휴일이면 다음 영업일)", objectDays: 7 },
};
export const demoKinds = SETTLE;

export function demoPartners(): PtnList {
  const now = Date.now();
  const iso = (d: number) => new Date(now - d * 864e5).toISOString();
  const m = (k: number) => addMonth(seoulMonth(), -k);
  const base = (id: string, kind: PtnKind, name: string, extra: Partial<PtnPartner>): PtnPartner => ({
    id, kind, kindLabel: "", name, aliases: [], bizno: null, rep: null, phone: null, email: null, settle: SETTLE[kind], status: "invited",
    joined_at: null, test: false, memo: null, join: null, jobs: 0, jobs_amount: 0, portal: kind === "jobgiver" || kind === "client", users: [], open_jobs: 0,
    stmts: { count: 0, waiting: 0, objected: 0, last_month: null }, ...extra,
  });
  return {
    idv_live: false,
    kinds: SETTLE,
    found: [{ co: "예시 새벽인테리어", jobs: 1, amount: 500000 }],
    data: [
      base("pDemoJob01", "jobgiver", "예시 일감업체 가", { aliases: ["예시가", "가 컴퍼니"], jobs: 3, jobs_amount: 1000000, memo: "일정 기록에 이름이 세 가지로 적혀 있음",
        months: [{ month: m(0), count: 1, amount: 300000, paid: 0 }, { month: m(1), count: 2, amount: 700000, paid: 0, base: 650000, calc: 65000 }] }),
      base("pDemoJob02", "jobgiver", "예시 디자인 나", { jobs: 1, jobs_amount: 340000, months: [{ month: m(1), count: 1, amount: 340000, paid: 0 }] }),
      base("pDemoJob03", "jobgiver", "예시 시험 일감업체", { test: true, status: "active", joined_at: iso(1),
        join: { token: "demo", status: "signed", signed_at: iso(1), expires_at: iso(-13), views: 2, idv: true, biz: "계속사업자" },
        users: [{ id: "u1", login: "demojob", name: "예시 담당", active: true, last_login: iso(0), locked: false }], open_jobs: 1,
        stmts: { count: 2, waiting: 0, objected: 0, last_month: m(1) },
        months: [{ month: m(1), count: 3, amount: 1500000, paid: 0 }, { month: m(2), count: 2, amount: 800000, paid: 0 }],
        stmt_months: {
          [m(1)]: { status: "sent", due_at: iso(-5), deemed: false, token: "demo", calc: 150000, amount: 1500000, answered_at: null },
          [m(2)]: { status: "confirmed", due_at: iso(25), deemed: false, token: "demo", calc: 80000, amount: 800000, answered_at: iso(28) },
        } }),
      base("pDemoCli01", "client", "예시 상가관리 다", { phone: "010-0000-0001", users: [{ id: "u2", login: "democli", name: "예시 실장", active: true, last_login: null, locked: false }],
        join: { token: "demo2", status: "pending", signed_at: null, expires_at: iso(-12), views: 0, idv: false, biz: null },
        months: [{ month: m(1), count: 2, amount: 1200000, paid: 0 }] }),
      base("pDemoSub01", "subcon", "예시 설비 라", { status: "review" }),
      base("pDemoRef01", "referrer", "예시 부동산 마", {}),
    ],
  };
}

// ── 직원·권한 예시(가짜 사람) ─────────────────────────────────────────────

const ALL: Perms = Object.fromEntries(PERM_KEYS.map((k) => [k, "company"]));
const role = (id: string, name: string, about: string, perms: Perms, sort: number, locked = false): Role => ({ id, company_id: null, name, about, perms, side: "inside", locked, status: "active", sort });
const at = (minAgo: number) => new Date(Date.now() - minAgo * 60_000).toISOString();

export function demoOrg(): OrgData {
  return {
    me: "p-root",
    root: true,
    companies: [
      { id: "dada-hq", name: "다다 본사", kind: "hq", parent_id: null, status: "active", created_at: at(9000) },
      { id: "dada", name: "다다철거", kind: "direct", parent_id: "dada-hq", status: "active", created_at: at(9000) },
    ],
    branches: [{ id: "dada-main", company_id: "dada", name: "본점", region: "", status: "active", created_at: at(9000) }],
    teams: [{ id: "tm-field1", company_id: "dada", branch_id: "dada-main", name: "현장 1팀", status: "active", created_at: at(3000) },
      { id: "tm-cs", company_id: "dada", branch_id: "dada-main", name: "상담팀", status: "active", created_at: at(2500) }],
    roles: [
      role("r-owner", "사장", "그 회사의 모든 일. 고칠 수 없는 역할이에요.", ALL, 1, true),
      role("r-manager", "실장", "운영 전반. 돈이 나가는 일과 직원 권한은 사장님 승인.", { "inq.view": "company", "inq.edit": "company", "inq.approve": "company", "sales.view": "company", "sales.edit": "company", "quote.view": "company", "quote.edit": "company", "contract.view": "company", "contract.edit": "company", "site.view": "company", "site.edit": "company", "sched.view": "company", "sched.edit": "company", "ptn.view": "company", "ptn.edit": "company", "settle.view": "company", "settle.edit": "company", "pay.view": "company", "pay.edit": "company", "money.view": "company", "cust.pii": "company", "staff.view": "company", "web.view": "company", "web.edit": "company", "org.view": "company" }, 10),
      role("r-inbound", "상담", "들어오는 문의를 받아 견적까지. 맡은 상담만 봐요.", { "inq.view": "own", "inq.edit": "own", "quote.view": "own", "quote.edit": "own", "cust.pii": "own", "sched.view": "company" }, 20),
      role("r-outbound", "영업", "업체·고객사에 먼저 연락해 일감을 만들어요. 내가 맡은 연락처와 내가 가져온 일만 봐요.", { "sales.view": "own", "sales.edit": "own", "inq.view": "own", "inq.edit": "own", "cust.pii": "own" }, 30),
      role("r-partner-mgr", "업체 관리", "업체 가입·계정·현장 요청.", { "ptn.view": "company", "ptn.edit": "company", "settle.view": "company", "contract.view": "company" }, 40),
      role("r-settle", "정산", "정산서를 만들고 지급을 요청해요. 지급 승인은 사장님.", { "settle.view": "company", "settle.edit": "company", "pay.view": "company", "pay.edit": "company", "ptn.view": "company", "contract.view": "company", "money.view": "company" }, 50),
      role("r-leader", "팀장", "우리 팀 현장 일지·사진·일정.", { "site.view": "team", "site.edit": "team", "sched.view": "team", "cust.pii": "team" }, 60),
    ],
    people: [
      { id: "p-root", login: null, name: "사장님", phone: "", status: "active", root: true, hasPass: true, setupOpen: false, setupExp: null, locked: false, lastLogin: null, createdAt: at(9000), members: [] },
      { id: "pDemoKim01", login: "kim", name: "김예시", phone: "01000000001", status: "active", root: false, hasPass: true, setupOpen: false, setupExp: null, locked: false, lastLogin: at(40), createdAt: at(5000), members: [{ id: 1, company: "dada", branch: "dada-main", team: null, role: "r-manager", since: at(5000) }] },
      { id: "pDemoPark1", login: "park", name: "박예시", phone: "01000000002", status: "active", root: false, hasPass: true, setupOpen: false, setupExp: null, locked: false, lastLogin: at(5), createdAt: at(4000), members: [{ id: 2, company: "dada", branch: "dada-main", team: "tm-cs", role: "r-inbound", since: at(4000) }] },
      { id: "pDemoLee01", login: "lee", name: "이예시", phone: "01000000003", status: "active", root: false, hasPass: true, setupOpen: false, setupExp: null, locked: false, lastLogin: at(200), createdAt: at(3000), members: [{ id: 3, company: "dada", branch: "dada-main", team: "tm-field1", role: "r-leader", since: at(3000) }] },
      { id: "pDemoChoi1", login: "choi", name: "최예시", phone: "01000000005", status: "active", root: false, hasPass: true, setupOpen: false, setupExp: null, locked: false, lastLogin: at(900), createdAt: at(600), members: [{ id: 5, company: "dada", branch: "dada-main", team: "tm-field1", role: "r-leader", since: at(600) }] },
      { id: "pDemoNew01", login: "jung", name: "정예시", phone: "01000000004", status: "active", root: false, hasPass: true, setupOpen: false, setupExp: null, locked: false, lastLogin: at(60), createdAt: at(2000), members: [{ id: 4, company: "dada", branch: "dada-main", team: null, role: "r-outbound", since: at(2000) }] },
      { id: "pDemoHan01", login: "han", name: "한예시", phone: "", status: "invited", root: false, hasPass: false, setupOpen: true, setupExp: at(-3000), locked: false, lastLogin: null, createdAt: at(30), members: [{ id: 6, company: "dada", branch: "dada-main", team: "tm-cs", role: "r-inbound", since: at(30) }] },
    ],
    perm_keys: PERM_KEYS,
  };
}

export function demoOrgLog(): LogItem[] {
  const x = (id: number, min: number, actor: string, actorName: string, action: string, type: string, target: string, detail: Record<string, unknown> = {}): LogItem => ({ id, at: at(min), actor, actorName, company: "dada", action, type, target, detail });
  return [
    x(9, 5, "pDemoPark1", "박예시", "lead.view", "lead", "LDemo1", { pii: true }),
    x(8, 6, "pDemoPark1", "박예시", "login.ok", "person", "pDemoPark1"),
    x(7, 30, "p-root", "사장님", "person.add", "person", "pDemoNew01", { name: "정예시" }),
    x(6, 35, "p-root", "사장님", "lead.assign", "lead", "LDemo1", { to: "pDemoPark1" }),
    x(5, 40, "pDemoKim01", "김예시", "login.ok", "person", "pDemoKim01"),
    x(4, 120, "pDemoLee01", "이예시", "login.fail", "person", "pDemoLee01"),
    x(3, 3000, "p-root", "사장님", "team.add", "team", "tm-field1", { name: "현장 1팀" }),
  ];
}

// ── 영업 연락·승인 예시 ───────────────────────────────────────────────────
const ymdAfter = (n: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(Date.now() + n * 86400000));
export function demoSales(): SalesTarget[] {
  const t = (id: string, name: string, kind: SalesTarget["kind"], status: SalesTarget["status"], next: number | null, region: string, touches: number, extra: Partial<SalesTarget> = {}): SalesTarget => ({
    id, company_id: "dada", branch_id: "dada-main", owner: "pDemoNew01", ownerName: "정예시", name, kind, contact_name: "김예시", phone: "01000000009",
    region, source: "네이버 지도", status, next_at: next === null ? null : ymdAfter(next), dnc: false, partner_id: null, note: "", touches,
    lastAt: touches ? at(60 * 24 * 3) : null, canEdit: true, canAssign: true, piiHidden: false, created_at: at(6000), updated_at: at(100), ...extra,
  });
  return [
    t("sDemo00001", "예시 인테리어", "interior", "interested", -2, "마포·서대문", 3, { note: "상가 원상복구 자주 함" }),
    t("sDemo00002", "예시 부동산", "realty", "contacted", 0, "은평", 1),
    t("sDemo00003", "예시 상가관리", "mall", "new", 0, "강서", 0),
    t("sDemo00004", "예시 건설", "builder", "meeting", 5, "고양", 4),
    t("sDemo00005", "예시 프랜차이즈", "franchise", "won", null, "전국", 6),
    t("sDemo00006", "예시 공인중개", "realty", "refused", null, "마포", 2, { dnc: true }),
    // 다른 직원(실장 김예시)이 맡은 곳: 영업(정예시)으로 보면 안 보여야 한다
    t("sDemo00007", "예시 리모델링", "interior", "interested", 1, "분당", 2, { owner: "pDemoKim01", ownerName: "김예시" }),
  ];
}
export function demoSalesLog(): SalesTouch[] {
  return [
    { id: 3, at: at(60 * 24 * 3), by: "정예시", channel: "call", result: "interested", memo: "다음 주 상가 철거 견적 보내 달라고 함", next_at: ymdAfter(-2) },
    { id: 2, at: at(60 * 24 * 8), by: "정예시", channel: "sms", result: "talked", memo: "회사 소개 문자 보냄", next_at: ymdAfter(-5) },
    { id: 1, at: at(60 * 24 * 10), by: "정예시", channel: "call", result: "no_answer", memo: "", next_at: ymdAfter(-9) },
  ];
}
export function demoApprovals(): Approval[] {
  return [
    { id: 2, company: "dada", kind: "pay", target: `pDemoJob03:${addMonth(seoulMonth(), -1)}`, title: `예시 시험 일감업체 ${Number(addMonth(seoulMonth(), -1).slice(5))}월 지급 150,000원`, amount: 150000, payload: {}, note: "11월분 정산서 확인 끝", status: "pending", requestedAt: at(40), requestedBy: "pDemoKim01", requester: "김예시", decidedAt: null, decider: null, decisionNote: "", doneAt: null, canDecide: true, mine: false },
    { id: 1, company: "dada", kind: "lead.delete", target: "LDemo9", title: "상담 지우기 · 예시구 예시동", amount: null, payload: {}, note: "중복 문의", status: "done", requestedAt: at(3000), requestedBy: "pDemoPark1", requester: "박예시", decidedAt: at(2900), decider: "사장님", decisionNote: "", doneAt: at(2900), canDecide: false, mine: false },
  ];
}

// ── 계약·견적 예시 (가짜 계약서·견적서) ─────────────────────────────────────

export type DemoContract = { id: string; status: string; updated: number; data: ContractData; extra: Omit<ContractDetail, "ok" | "role" | "status" | "updated" | "data"> };
const msAgo = (h: number) => Date.now() - h * 3600000;
const SUP = { name: "다다워크", brand: "다다철거", rep: "예시대표", bizno: "000-00-00000", addr: "예시시 예시구", phone: "010-0000-0000", lic: "실내건축공사업(예시)", ins: "영업배상", insCo: "예시화재", insLimit: "1억", bank: "예시은행", acct: "000-0000-0000", holder: "다다워크" };
const COND = { tv: 3, tol: 5, kind: "demo", cancel: { days: 3, before: 5, after: 10, refund: 7 }, late: 6, delay: 0.5, defectM: 1, confirmDays: 3, noticeDays: 7, waste: "sep", wasteNote: "1톤 차량 1대당 예시 금액", keep: "창호·현관문", plumb: { who: "other", co: "" }, check: { mgmt: true, elev: true, wall: false, year: true, photo: true, util: true, keep: true, waste: "2", breaker: false, license: false } };

export function demoContracts(): DemoContract[] {
  return [
    { id: "CDemo0001", status: "signed", updated: msAgo(30), data: { no: "D-2612-001", title: "예시 동탄 아파트 전체 철거", date: ymd(-3), vat: "excl", discount: 0,
        client: { kind: "person", name: "예시 고객E", phone: "010-0000-0005", birth: "1980-01-01", addr: "예시 화성 동탄" },
        site: { addr: "예시 화성 동탄 예시아파트 101동", type: "아파트", py: "33", m2: "109", year: "2008" },
        work: { name: "아파트 전체 철거", start: ymd(0), end: ymd(2), tFrom: "09:00", tTo: "17:00" },
        items: [{ name: "주방 철거", desc: "상하부장·타일", qty: "1", unit: "식", price: 1200000, waste: "포함" }, { name: "욕실 철거", desc: "2곳, 방수층 남김", qty: "2", unit: "곳", price: 700000 }, { name: "바닥재 철거", desc: "강마루", qty: "33", unit: "평", price: 30000 }],
        pay: { dep: 30, mid: 0, bal: 70, midWhen: "", balDays: 3 }, payments: [{ id: "p1", kind: "dep", date: ymd(-3), amount: 1184700, method: "계좌이체", payer: "예시 고객E", memo: "" }],
        special: ["철거 중 발견되는 배관 누수는 따로 상의해요.", "엘리베이터 보양은 다다철거가 해요."], ...COND, check: { elev: true, mgmt: true, util: true, breaker: false, photo: true, waste: "3" },
        staff: ["예시팀장"], schedMemo: "첫날 보양 먼저", sup: SUP, costs: [{ id: "k1", label: "폐기물 처리", amount: 600000, memo: "1톤 2대" }], crewWage: { 예시팀장: 250000 },
        signedAt: msAgo(70), signer: "예시 고객E", reqLink: "https://sign.example/s/?t=예시", idv: { at: new Date(msAgo(71)).toISOString(), test: true } },
      extra: { requests: [{ status: "signed", created: msAgo(74), viewed: msAgo(72), signed: msAgo(70), expires: msAgo(-600), signer: "예시 고객E" }],
        idvLog: [{ at: msAgo(70.5), result: "signed", src: "server", seen: true, cur: true }, { at: msAgo(71), result: "ok", src: "server", test: true, seen: true, cur: true }],
        changes: [], doneSigns: [], papers: [], access: { status: "filled", created: msAgo(60), filled: msAgo(50), purge: msAgo(-60) }, progress: { link: { views: 4, lastView: msAgo(5), created: msAgo(48) }, posts: 2 },
        files: [{ kind: "철거 전 내부", name: "전1.jpg", size: 1, created: msAgo(40) }, { kind: "철거 전 내부", name: "전2.jpg", size: 1, created: msAgo(40) }] } },
    { id: "CDemo0002", status: "request", updated: msAgo(5), data: { no: "D-2612-002", title: "예시 정자동 욕실 철거", date: ymd(0), vat: "incl", discount: 0,
        client: { kind: "person", name: "예시 고객D", phone: "010-0000-0004", addr: "예시 성남 분당구 정자동" },
        site: { addr: "예시 성남 분당구 정자동 예시빌라", type: "빌라·다세대", py: "24", year: "1999" },
        work: { name: "욕실 1곳 철거", start: ymd(2), end: ymd(2), tFrom: "09:00", tTo: "15:00" },
        items: [{ name: "욕실 철거", desc: "타일·도기·천장재", qty: "1", unit: "곳", price: 880000, waste: "포함" }],
        pay: { dep: 50, mid: 0, bal: 50, midWhen: "", balDays: 0 }, special: ["이웃 동의서는 손님이 받아요."], ...COND, staff: ["예시팀장"], sup: SUP, reqLink: "https://sign.example/s/?t=예시2" },
      extra: { requests: [{ status: "pending", created: msAgo(5), viewed: msAgo(2), expires: msAgo(-160) }],
        idvLog: [{ at: msAgo(1.5), result: "name_mismatch", src: "server", seen: false, cur: true }],
        changes: [], doneSigns: [], papers: [], access: null, progress: { link: null, posts: 0 }, files: [] } },
    { id: "CDemo0003", status: "signed", updated: msAgo(200), data: { no: "D-2611-014", title: "예시 영통 원룸 철거", date: ymd(-12), vat: "excl", discount: 50000,
        client: { kind: "biz", name: "예시대표", bizname: "예시상회", bizno: "000-00-00001", phone: "010-0000-0007", addr: "예시 수원 영통" },
        site: { addr: "예시 수원 영통 예시상가 2층", type: "상가", py: "15" },
        work: { name: "원룸 원상복구 철거", start: ymd(-8), end: ymd(-7) },
        items: [{ name: "칸막이·천장 철거", qty: "15", unit: "평", price: 90000, waste: "포함" }],
        pay: { dep: 30, mid: 0, bal: 70, balDays: 3 }, payments: [{ id: "q1", kind: "dep", date: ymd(-12), amount: 430000, method: "계좌이체", payer: "예시상회" }, { id: "q2", kind: "bal", date: ymd(-6), amount: 1003000, method: "계좌이체", payer: "예시상회" }],
        special: [], ...COND, staff: ["예시팀장"], sup: SUP, signedAt: msAgo(290), signer: "예시대표",
        done: { date: ymd(-7), signer: "예시대표", via: "현장 서명", memo: "마감 확인" } },
      extra: { requests: [{ status: "signed", created: msAgo(300), viewed: msAgo(295), signed: msAgo(290), signer: "예시대표" }], idvLog: [],
        changes: [{ id: "xDemo1", by: "사장님", no: 1, status: "signed", signer: "예시대표", created: msAgo(250), signed: msAgo(248), expires: msAgo(-90), snap: { items: [{ t: "천장 텍스 추가 철거", amt: 300000 }], vm: "excl", supply: 300000, vat: 30000, total: 330000, pw: "bal", pwTxt: "잔금과 함께", note: "천장 철거 추가" } }],
        doneSigns: [{ status: "signed", created: msAgo(180), signed: msAgo(178), signer: "예시대표" }], papers: [{ kind: "service", status: "signed", signer: "예시팀장", created: msAgo(260), signed: msAgo(259) }],
        access: { status: "deleted", created: msAgo(270), filled: msAgo(265), deleted: msAgo(170), reason: "작업 끝" }, progress: { link: null, posts: 1 }, files: [{ kind: "철거 후 내부", name: "후1.jpg", size: 1, created: msAgo(180) }] } },
    // 업체(예시 일감업체 가)가 맡긴 일: 견적서에서 업체를 골랐지만 계약서를 아직 업체와 안 이음 → '오늘'에 '일감 잇기'
    { id: "CDemo0005", status: "signed", updated: msAgo(20), data: { no: "D-2612-005", title: "예시 인계동 상가 철거", date: ymd(-2), vat: "excl", discount: 0, quoteNo: "DD-261212-03",
        client: { kind: "biz", name: "예시점주", bizname: "예시카페", bizno: "000-00-00002", phone: "010-0000-0010", addr: "예시 수원 팔달구 인계동" },
        site: { addr: "예시 수원 팔달구 인계동 예시상가 1층", type: "상가", py: "20" },
        work: { name: "상가 내부 철거", start: ymd(4), end: ymd(5) },
        items: [{ name: "상가 내부 철거", qty: "20", unit: "평", price: 80000, waste: "포함" }],
        pay: { dep: 30, mid: 0, bal: 70, balDays: 7 }, special: [], ...COND, staff: ["예시팀장"], sup: SUP, signedAt: msAgo(40), signer: "예시점주" },
      extra: { requests: [{ status: "signed", created: msAgo(48), viewed: msAgo(45), signed: msAgo(40), signer: "예시점주" }], idvLog: [],
        changes: [], doneSigns: [], papers: [], access: null, progress: { link: null, posts: 0 }, files: [] } },
    { id: "CDemo0004", status: "draft", updated: msAgo(1), data: { no: "D-2612-004", title: "예시 풍덕천동 아파트 철거", date: ymd(0), vat: "excl", discount: 0,
        client: { kind: "person", name: "예시 고객B", phone: "010-0000-0002", birth: "", addr: "" },
        site: { addr: "예시 용인 수지구 풍덕천동", type: "아파트", py: "33" },
        work: { name: "아파트 부분 철거", start: ymd(5), end: ymd(6), tFrom: "09:00", tTo: "17:00" },
        items: [{ name: "주방 철거", desc: "상하부장", qty: "1", unit: "식", price: 1200000 }, { name: "욕실 철거", desc: "2곳", qty: "2", unit: "곳", price: 700000 }],
        pay: { dep: 30, mid: 0, bal: 70, midWhen: "", balDays: 0 }, special: [], ...COND, staff: [], sup: SUP },
      extra: { requests: [], idvLog: [], changes: [], doneSigns: [], papers: [], access: null, progress: { link: null, posts: 0 }, files: [] } },
  ];
}

export function demoQuotes(): { id: string; updated: number; data: QuoteData }[] {
  const q = (id: string, h: number, o: QuoteData["quote"], total: number, approved: boolean): { id: string; updated: number; data: QuoteData } => ({
    id, updated: msAgo(h),
    data: { id, no: o?.no, title: o?.title, customer: o?.customer, site: o?.site, siteType: o?.siteType, total, vatLabel: ({ excl: "부가세 별도", add: "부가세 포함", incl: "부가세 포함", none: "부가세 미적용" } as Record<string, string>)[o?.vat ?? "excl"] ?? "부가세 별도", date: o?.date, updatedAt: msAgo(h),
      quote: { ...o, ...(approved ? { approval: { at: msAgo(h - 1) } } : {}) } },
  });
  return [
    q("QDemo0001", 6, { no: "DD-261214-01", title: "예시 용인 풍덕천동 아파트 철거 견적", date: ymd(0), customer: "예시 고객B", customerType: "person", phone: "010-0000-0002", site: "예시 용인 수지구 풍덕천동", siteType: "apt", area: "33", floor: "12층", elevator: "있음", parking: "지하 가능", workTime: "09:00~17:00", schedule: "1월 중",
      items: [{ id: "i1", name: "주방 철거", spec: "상하부장", qty: "1", unit: "식", price: "1200000" }, { id: "i2", name: "욕실 철거", spec: "2곳", qty: "2", unit: "곳", price: "700000" }, { id: "i3", name: "바닥 철거", spec: "강마루", qty: "33", unit: "평", price: "30000" }, { id: "i4", name: "폐기물 처리", spec: "1톤", qty: "2", unit: "대", price: "250000" }],
      stages: [{ id: "s1", name: "계약금", pct: "30", when: "계약할 때" }, { id: "s2", name: "잔금", pct: "70", when: "공사 끝난 뒤" }],
      vat: "excl", discount: "", roundDown: true, validDays: "14", include: "보양\n폐기물 처리", exclude: "설비 원상복구\n전기 공사", remarks: "현장 확인 뒤 금액이 달라질 수 있어요.", proof: "tax", proofWhen: "final", account: "예시은행 000-0000-0000" }, 4090000, false),
    q("QDemo0002", 30, { no: "DD-261213-01", title: "예시 정자동 욕실 철거 견적", date: ymd(-1), customer: "예시 고객D", customerType: "person", site: "예시 성남 분당구 정자동", siteType: "oneroom",
      items: [{ id: "j1", name: "욕실 철거", spec: "타일·도기·천장재", qty: "1", unit: "곳", price: "880000" }], stages: [{ id: "t1", name: "계약금", pct: "50", when: "계약할 때" }, { id: "t2", name: "잔금", pct: "50", when: "작업 당일" }],
      vat: "incl", validDays: "7", include: "폐기물 처리", remarks: "" }, 880000, true),
    q("QDemo0003", 120, { no: "DD-261130-02", title: "예시 영통 상가 원상복구", date: ymd(-14), customer: "예시상회", customerType: "biz", custCeo: "예시대표", custRegno: "000-00-00001", site: "예시 수원 영통", siteType: "store",
      items: [{ id: "k1", name: "칸막이·천장 철거", qty: "15", unit: "평", price: "90000" }], vat: "excl", validDays: "14" }, 1350000, true),
    q("QDemo0004", 50, { no: "DD-261212-03", title: "예시 인계동 상가 철거", date: ymd(-3), customer: "예시카페", customerType: "biz", site: "예시 수원 팔달구 인계동", siteType: "store", partner: { id: "pDemoJob01", name: "예시 일감업체 가" },
      items: [{ id: "m1", name: "상가 내부 철거", qty: "20", unit: "평", price: "80000" }], vat: "excl", validDays: "14" }, 1600000, true),
  ];
}
