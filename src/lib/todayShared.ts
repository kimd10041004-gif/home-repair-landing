// 관리자 홈 '오늘' 화면: 서버(api/admin/today)와 화면이 함께 쓰는 타입과 계산.
// 상담(홈페이지 접수함) → 현장(현장 일지) → 업체 일감을 한 흐름으로 묶어 '지금 할 일'을 고른다.

import { nextDue, visitText, type LeadSource, type LeadStatus } from "./leadShared";
import type { FieldPlanItem, FieldStatus } from "./fieldLog";
import { crewHas } from "./orgShared";

export type TodayLead = {
  id: string;
  area: string;
  name: string;
  phone: string;
  status: LeadStatus;
  source: LeadSource;
  createdAt: string;
  updatedAt: string;
  wantDate: string;
  total: number;
  type: string;
  siteId: string;
  /** 담당 직원 id(사장님·실장 화면에서 '직원이 맡은 상담'을 따로 묶을 때) */
  assignee?: string;
  /** 영업 연락처에서 넘어온 상담이면 그 연락처 이름(영업 담당 '내 영업 상담') */
  fromSales?: string;
  /** 방문 약속(YYYY-MM-DDTHH:mm) */
  visitAt?: string;
  /** 다음 연락 약속(YYYY-MM-DDTHH:mm, 진행 중인 상담만) */
  nextAt?: string;
  /** 업체 화면에서 남긴 메모가 마지막 기록이면(아직 직원이 뒤에 아무것도 안 남김) 그 메모 */
  partnerNote?: { text: string; at: string; who: string };
  /** 업체 화면에서 맡긴 일의 업체 담당 연락처(손님 전화가 없을 때 전화 버튼) */
  partnerPhone?: string;
};

/** 상담 기록의 마지막이 업체 메모면 그 메모(업체 이름은 '이름 (업체)'에서 괄호 안) */
export function lastPartnerNote(log?: { at: string; by: string; byName?: string; kind: string; text?: string }[]): TodayLead["partnerNote"] {
  const x = log?.[log.length - 1];
  if (!x || x.by !== "partner" || x.kind !== "partner" || !x.text?.startsWith("업체 메모 · ")) return undefined;
  const org = /\(([^)]*)\)\s*$/.exec(x.byName ?? "")?.[1] ?? "업체";
  return { text: x.text.slice("업체 메모 · ".length), at: x.at, who: org };
}
export type TodaySite = {
  id: string;
  title: string;
  customer: string;
  status: FieldStatus;
  startDate: string;
  endDate: string;
  completedAt: string;
  crewName: string;
  done: number;
  total: number;
  plan: FieldPlanItem[];
  /** 일정만 볼 수 있는 현장(현장 일지 권한 없음): 오늘·내일 일정에만 보이고 할 일·단계 수에는 안 들어간다 */
  schedOnly?: boolean;
  /** 계약서로 만든 현장이면 계약 번호 */
  contractNo?: string;
};
/** 오늘 화면에 쓰는 계약서 요약(관리 화면 '계약·견적'). 사장님·실장만 받는다 */
export type TodayDoc = { id: string; no: string; title: string; client: string; status: string; updated?: number; signedAt?: number; start?: string; done?: boolean;
  req?: { status: string; created?: number | null; viewed?: number | null } | null; idvAlert?: number;
  /** 받을 날 지난 돈(서버가 docsShared.payState로 계산. 금액을 볼 수 있는 사람에게만) */ owe?: { over: number; label: string; due: string; out: number } };
export type TodayJob = { id: string; org: string; status: string; title: string; addr: string; createdAt: string };
/** 업체 쪽 할 일 (가입 승인, 정산서, 이의 등). 업체 상세 화면 주소를 들고 온다. */
export type TodayPtn = { id: string; tone: "urgent" | "normal" | "info"; title: string; detail: string; href: string };
/** 로그인한 사람이 할 수 있는 일(오늘 화면에서 무엇을 보여 줄지) */
export type TodayMe = { id?: string; root: boolean; name: string; can: { leads: boolean; addLead: boolean; sites: boolean; addSite: boolean; sched: boolean; ptn: boolean; sales: boolean; addSales: boolean; contractApp: boolean; quote: boolean };
  /** 계약서 앱 일정에 적히는 내 이름(팀장 이름 연결 또는 직원 이름). 사장님은 없음 */ crew?: string | null;
  /** 팀장 이름이 직원 계정에 묶였는지 */ linked?: boolean;
  /** 맡은 현장 위주로 보는 사람(현장은 보지만 새 현장은 못 만듦) */ leader?: boolean };
/** 오늘(또는 지난) 연락할 영업처 */
export type TodaySales = { id: string; name: string; next_at: string; status: string; kind: string;
  /** 오늘 화면에서 바로 전화(연락처를 볼 수 있을 때만)·어떤 곳인지 */ phone?: string; region?: string; touches?: number };
export type TodayData = { today: string; leads: TodayLead[]; sites: TodaySite[]; jobs: TodayJob[]; ptn?: TodayPtn[]; errors: string[]; me?: TodayMe; sales?: TodaySales[]; approvals?: number; myRequests?: number;
  /** 계약서(사장님·실장): 서명 요청 보내기·서명 기다림·현장 일지 만들기·본인인증 확인 */ docs?: TodayDoc[];
  /** 팀장 이름 연결이 안 된 현장 직원(사장님·직원 관리자에게만) */ appLink?: { id: string; name: string }[] };

export type StageKey = "new" | "talk" | "quoted" | "ready" | "working" | "done";
export type Stage = { key: StageKey; label: string; count: number; href: string; hint: string };

const DAY = 24 * 3600 * 1000;
export const daysSince = (iso: string, now = Date.now()) => Math.floor((now - Date.parse(iso)) / DAY);

/** 현장 한 건의 단계: 상담 → 견적 → 계약(착수 전) → 공사 중 → 완료 */
export function stages(d: TodayData): Stage[] {
  const month = d.today.slice(0, 7);
  const c = (f: (l: TodayLead) => boolean) => d.leads.filter(f).length;
  return [
    { key: "new", label: "새 문의", count: c((l) => l.status === "new"), href: "/admin/leads?tab=new", hint: "연락 전" },
    { key: "talk", label: "상담 중", count: c((l) => l.status === "contacted" || l.status === "visit"), href: "/admin/leads?tab=talk", hint: "연락·방문" },
    { key: "quoted", label: "견적 보냄", count: c((l) => l.status === "quoted"), href: "/admin/leads?tab=quoted", hint: "답 기다림" },
    { key: "ready", label: "착수 전", count: d.sites.filter((x) => !x.schedOnly).filter((s) => s.status === "scheduled").length, href: "/admin/sites?tab=scheduled", hint: "계약·일정" },
    { key: "working", label: "공사 중", count: d.sites.filter((x) => !x.schedOnly).filter((s) => s.status === "working").length, href: "/admin/sites?tab=working", hint: "현장 진행" },
    { key: "done", label: "이달 완료", count: d.sites.filter((x) => !x.schedOnly).filter((s) => s.status === "done" && (s.completedAt || s.endDate).startsWith(month)).length, href: "/admin/sites?tab=done", hint: "완료 확인" },
  ];
}

export type Todo = { id: string; tone: "urgent" | "normal" | "info"; title: string; detail: string; href: string; action?: { label: string; href: string } };

/** 그날 현장이 할 일: 공사 계획에 그 날짜가 있으면 그 내용, 없으면 시작~완료 예정일 사이면 '공사 중' */
export function siteTextOn(day: string, s: Pick<TodaySite, "status" | "startDate" | "endDate"> & { plan?: FieldPlanItem[] }): string | null {
  if (s.status === "done") return null;
  const planned = (s.plan ?? []).filter((p) => p.date === day);
  if (planned.length) return planned.map((p) => p.text).join(" · ");
  if (!(s.plan ?? []).length && s.startDate && s.startDate <= day && day <= (s.endDate || s.startDate)) return s.startDate === day ? "공사 시작" : "공사 중";
  return null;
}

const telHref = (phone: string) => (phone ? `tel:${phone.replace(/[^0-9]/g, "")}` : "");

/** '지금 할 일' 목록. 급한 것(손님이 기다림·날짜 지남)부터. */
export function todos(d: TodayData, now = Date.now()): Todo[] {
  const out: Todo[] = [];
  const who = (l: TodayLead) => [l.name, l.type].filter(Boolean).join(" · ");
  // 새 문의: 연락해 봤는데 안 받아서 다음 연락을 잡아 둔 것은 그 시각에 '다시 연락'으로 뜬다
  // 업체가 업체 화면에서 남긴 메모(뒤에 직원 기록이 없는 것): 담당자가 바로 확인
  for (const l of d.leads.filter((x) => x.partnerNote)) {
    out.push({ id: `pnote-${l.id}`, tone: "urgent", title: `${l.area} 업체 메모`, detail: `${l.partnerNote!.who} · ${l.partnerNote!.text}`.slice(0, 80), href: `/admin/leads/${l.id}`, action: l.partnerPhone ? { label: "전화", href: telHref(l.partnerPhone) } : undefined });
  }
  for (const l of d.leads.filter((x) => x.status === "new" && !x.nextAt).sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const h = Math.floor((now - Date.parse(l.createdAt)) / 3600000);
    const min = Math.round((now - Date.parse(l.createdAt)) / 60000); // 상담 목록과 같은 말(방금·N분 전·N시간 전)
    out.push({
      id: `lead-${l.id}`,
      tone: h >= 3 ? "urgent" : "normal",
      title: `${l.area} 새 문의`,
      detail: [min < 1 ? "방금 접수" : min < 60 ? `${min}분 전 접수` : h < 24 ? `${Math.round(min / 60)}시간 전 접수` : `${Math.floor(h / 24)}일 전 접수`, who(l), l.wantDate ? `희망 ${l.wantDate.slice(5).replace("-", "/")}` : ""].filter(Boolean).join(" · "),
      href: `/admin/leads/${l.id}`,
      action: l.phone ? { label: "전화", href: telHref(l.phone) } : l.partnerPhone ? { label: "업체 전화", href: telHref(l.partnerPhone) } : undefined,
    });
  }
  // 다음 연락 약속 시각이 된 상담(이 상담은 아래 '견적 답 확인'·'멈춤'과 겹치지 않게 뺀다)
  const nextNow = new Set<string>();
  for (const l of d.leads.filter((x) => nextDue(x.nextAt, now)).sort((a, b) => (a.nextAt ?? "").localeCompare(b.nextAt ?? ""))) {
    nextNow.add(l.id);
    out.push({ id: `next-${l.id}`, tone: "urgent", title: `${l.area} 다시 연락`, detail: [`${visitText(l.nextAt)} 약속`, who(l)].filter(Boolean).join(" · "), href: `/admin/leads/${l.id}`, action: l.phone ? { label: "전화", href: telHref(l.phone) } : undefined });
  }
  for (const l of d.leads.filter((x) => x.status === "quoted" && daysSince(x.updatedAt, now) >= 3 && !nextNow.has(x.id))) {
    out.push({ id: `quoted-${l.id}`, tone: "normal", title: `${l.area} 견적 답 확인`, detail: `견적 보낸 지 ${daysSince(l.updatedAt, now)}일 · ${who(l) || "손님"}`, href: `/admin/leads/${l.id}`, action: l.phone ? { label: "전화", href: telHref(l.phone) } : undefined });
  }
  for (const l of d.leads.filter((x) => (x.status === "contacted" || x.status === "visit") && daysSince(x.updatedAt, now) >= 5 && !nextNow.has(x.id))) {
    out.push({ id: `stale-${l.id}`, tone: "info", title: `${l.area} 상담이 멈춰 있어요`, detail: `마지막 변경 ${daysSince(l.updatedAt, now)}일 전 · 견적 보내기 또는 보류`, href: `/admin/leads/${l.id}` });
  }
  for (const s of d.sites.filter((x) => !x.schedOnly).filter((x) => x.status !== "done" && x.endDate && x.endDate < d.today)) {
    out.push({ id: `late-${s.id}`, tone: "urgent", title: `${s.title} 완료 처리`, detail: `완료 예정 ${s.endDate.slice(5).replace("-", "/")} 지남 · 공정 ${s.done}/${s.total}`, href: `/admin/sites/${s.id}` });
  }
  for (const s of d.sites.filter((x) => !x.schedOnly).filter((x) => x.status !== "done" && !x.crewName && x.startDate && daysSince(`${x.startDate}T00:00:00+09:00`, now) >= -3)) {
    out.push({ id: `crew-${s.id}`, tone: "normal", title: `${s.title} 팀장 정하기`, detail: s.startDate >= d.today ? `${s.startDate.slice(5).replace("-", "/")} 시작 예정` : "진행 중인데 팀장 미정", href: `/admin/sites/${s.id}` });
  }
  // 계약서: 본인인증이 계약서와 다름(급함) → 작성 중(서명 요청 보내기) → 서명 끝났는데 현장 일지 없음 → 서명 기다림 2일 넘음
  const withSite = new Set(d.sites.map((s) => s.contractNo).filter(Boolean));
  // 현장 일지는 공사 완료인데 계약서 완료 확인 서명이 아직(30일 안)
  const doneSite = new Map(d.sites.filter((s) => s.status === "done" && s.contractNo && (!s.completedAt || daysSince(`${s.completedAt}T00:00:00+09:00`, now) <= 30)).map((s) => [s.contractNo!, s]));
  const t = (c: TodayDoc) => c.title || c.client || "계약서";
  for (const c of d.docs ?? []) {
    const href = `/admin/docs/c/${c.id}`;
    const reqOpen = c.req && c.req.status !== "void" && c.req.status !== "signed" && c.req.status !== "expired";
    if (c.idvAlert) out.push({ id: `idv-${c.id}`, tone: "urgent", title: `${t(c)} 본인인증 확인`, detail: `계약서와 다른 분이 인증한 기록 ${c.idvAlert}건 · 손님께 확인`, href });
    if (c.status === "draft" && !reqOpen && (!c.updated || now - c.updated < 30 * DAY)) {
      out.push({ id: `sign-${c.id}`, tone: "normal", title: `${t(c)} 서명 요청 보내기`, detail: ["작성 중 계약서", c.client].filter(Boolean).join(" · "), href });
    } else if (reqOpen && c.req?.created && now - c.req.created >= 2 * DAY) {
      out.push({ id: `wait-${c.id}`, tone: "info", title: `${t(c)} 서명 기다림`, detail: `요청 ${Math.floor((now - c.req.created) / DAY)}일째 · ${c.req.viewed ? "손님이 열어봤어요" : "손님이 아직 안 열었어요"}`, href });
    }
    const soon = c.start ? daysSince(`${c.start}T00:00:00+09:00`, now) >= -7 : Boolean(c.signedAt && now - c.signedAt < 14 * DAY);
    const ds = c.status === "signed" && !c.done && c.no ? doneSite.get(c.no) : undefined;
    if (ds) out.push({ id: `donesign-${c.id}`, tone: "normal", title: `${t(c)} 완료 확인 서명 받기`, detail: [`현장 일지 공사 완료${ds.completedAt ? ` ${ds.completedAt.slice(5).replace("-", "/")}` : ""}`, "계약서 앱에서 손님 서명·잔금"].join(" · "), href });
    if (c.owe && c.owe.over > 0) out.push({ id: `owe-${c.id}`, tone: "urgent", title: `${t(c)} 받을 돈 확인`, detail: [`${c.owe.label} 받을 날 ${c.owe.due.slice(5).replace("-", "/")} 지남`, `남은 돈 ${c.owe.out.toLocaleString("ko-KR")}원`, "받았으면 계약서 앱에 기록"].join(" · "), href });
    if (c.status === "signed" && !c.done && c.no && !withSite.has(c.no) && soon && d.me?.can.addSite !== false) {
      out.push({ id: `mksite-${c.id}`, tone: "normal", title: `${t(c)} 현장 일지 만들기`, detail: ["서명 끝남", c.start ? `공사 ${c.start.slice(5).replace("-", "/")} 시작` : ""].filter(Boolean).join(" · "), href });
    }
  }
  for (const j of d.jobs.filter((x) => x.status === "requested")) {
    out.push({ id: `job-${j.id}`, tone: "normal", title: `${j.org} 견적 요청`, detail: [j.title, j.addr].filter(Boolean).join(" · "), href: "/admin/partners?tab=jobs" });
  }
  for (const t of d.ptn ?? []) out.push({ id: `ptn-${t.id}`, tone: t.tone, title: t.title, detail: t.detail, href: t.href });
  const link = d.appLink ?? [];
  if (link.length) out.push({ id: "applink-staff", tone: "info", title: `팀장 이름 연결 ${link.length}명 남음`, detail: `${link.slice(0, 3).map((x) => x.name).join(", ")}${link.length > 3 ? ` 외 ${link.length - 3}명` : ""} · 연결하면 그 사람 휴대폰에 '내 현장'이 바로 떠요`, href: "/admin/staff?tab=people#app-link" });
  const rank = { urgent: 0, normal: 1, info: 2 } as const;
  // 팀장: 같은 급이면 내 현장 일이 먼저
  const mine = new Set(d.me?.leader && d.me.crew ? d.sites.filter((s) => crewHas(s.crewName, d.me!.crew ?? null)).map((s) => s.id) : []);
  const isMine = (t: Todo) => (mine.has(t.id.slice(t.id.indexOf("-") + 1)) ? 0 : 1);
  return out.sort((a, b) => rank[a.tone] - rank[b.tone] || isMine(a) - isMine(b));
}
