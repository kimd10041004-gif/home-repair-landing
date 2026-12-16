"use client";

// 미리보기 전용 예시 화면. 진짜 관리자 화면 부품을 그대로 쓰되, 서버 대신 이 파일의 가짜 데이터로 답한다.
// 아무것도 저장하지 않고, 실제 손님·업체 정보도 없다. 운영 사이트에서는 page.tsx가 404로 막는다.

import { lastPartnerNote, type TodayPtn } from "@/lib/todayShared";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AdminNav from "../admin/AdminNav";
import AdminToday from "../admin/AdminToday";
import LeadsInbox from "../admin/leads/LeadsInbox";
import LeadDetail from "../admin/leads/[id]/LeadDetail";
import SitesList from "../admin/sites/SitesList";
import FieldLogEditor from "../admin/sites/[id]/FieldLogEditor";
import ScheduleView, { scheduleStart } from "../admin/schedule/ScheduleView";
import AdminMore from "../admin/more/AdminMore";
import Account from "../admin/account/Account";
import { Empty } from "../admin/ds";
import AdminDashboard from "../admin/AdminDashboard";
import type { SiteData } from "@/lib/siteData";
import PartnersAdmin from "../admin/partners/PartnersAdmin";
import PartnerDetail from "../admin/partners/[id]/PartnerDetail";
import { cleanDocInput, docLogText, LEAD_CONTACT_KINDS, LEAD_SOURCES, LEAD_STATUS_LABEL, visitText, type Lead, type LeadContactKind, type LeadLogItem, type LeadSource } from "@/lib/leadShared";
import type { FieldLog } from "@/lib/fieldLog";
import { defaultChecklist, demoApprovals, demoContracts, demoKinds, demoLeads, demoOrg, demoOrgLog, demoPartners, demoQuotes, demoSales, demoSalesLog, demoSites, type DemoContract } from "./fixtures";
import { contractCalc, payOfSum, quoteSum, ymdKst, type ContractData, type ContractSum, type DocMeta, type QuoteBody, type QuoteData } from "@/lib/docsShared";
import DocsList from "../admin/docs/DocsList";
import QuoteEditor from "../admin/docs/q/QuoteEditor";
/** 예시 서류 그림(회색 1점) */
const DEMO_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mO8+x8AAuUB8bkcDccAAAAASUVORK5CYII=";
import ContractEditor from "../admin/docs/c/ContractEditor";
import ContractView from "../admin/docs/c/[id]/ContractView";
import QuoteView from "../admin/docs/q/[id]/QuoteView";
import SalesList from "../admin/sales/SalesList";
import AdminNotFound from "../admin/not-found";
import SalesDetail from "../admin/sales/[id]/SalesDetail";
import ApprovalsInbox from "../admin/approvals/ApprovalsInbox";
import StaffAdmin from "../admin/staff/StaffAdmin";
import StaffPerson from "../admin/staff/[id]/StaffPerson";
import { allowed, allowedTabs, appRoleOf, bestScope, canAt, hasAny, myCrewName, routePerm, type Actor, type OrgData, type SalesTarget } from "@/lib/orgShared";
import { MAIN_TABS, MORE_GROUPS, menuEntries } from "../admin/adminLinks";
import { KIND_LABEL, PARTNER_SITE, ptnTodoHref, ptnTodos, type PtnKind, type PtnList } from "@/lib/ptnShared";
import { cleanRule, ruleIsEmpty, type PartnerQuoteRule } from "@/lib/partnerQuote";

const BASE = "/admin-demo";
// 예시 계약서 앱 인원표(팀장 이름). 직원 계정과 묶는 화면을 보여 주려고 둔다
const demoRoster: { name: string; role: string; linked: { id: string; name: string } | null }[] = [
  { name: "예시팀장", role: "leader", linked: { id: "pDemoLee01", name: "이예시" } },
  { name: "박기사", role: "leader", linked: null },
  { name: "김반장", role: "", linked: null },
];
type Db = { doclinks: Record<string, { partnerId: string; quoteId?: string; by: string; at: string }>; qrules: Record<string, { rule: PartnerQuoteRule; updatedAt: string; updatedBy: string }>; leads: Lead[]; sites: FieldLog[]; ptn: PtnList; log: Record<string, { at: string; ev: string }[]>; org: OrgData; sales: SalesTarget[]; contracts: DemoContract[]; quotes: { id: string; updated: number; data: QuoteData }[]; biz: Record<string, string> };
let db: Db | null = null;

// 보는 사람 바꾸기(?as=): 역할마다 아래 탭·더보기·오늘 화면이 어떻게 달라지는지 보여 준다
const DEMO_AS: { key: string; label: string; role: string | null; name: string; team: string | null; person?: string }[] = [
  { key: "", label: "사장님", role: null, name: "사장님", team: null },
  { key: "manager", label: "실장", role: "r-manager", name: "김예시", team: null },
  { key: "inbound", label: "상담", role: "r-inbound", name: "박예시", team: "tm-cs" },
  { key: "outbound", label: "영업", role: "r-outbound", name: "정예시", team: null },
  { key: "leader", label: "팀장", role: "r-leader", name: "이예시", team: "tm-field1", person: "pDemoLee01" },
];
function demoAs(): (typeof DEMO_AS)[number] {
  if (typeof window === "undefined") return DEMO_AS[0];
  const q = new URLSearchParams(window.location.search).get("as");
  if (q !== null) sessionStorage.setItem("demo-as", q);
  const k = q ?? sessionStorage.getItem("demo-as") ?? "";
  return DEMO_AS.find((x) => x.key === k) ?? DEMO_AS[0];
}
function demoActor(): Actor {
  const w = demoAs();
  if (!w.role) return { root: true, id: "p-root", name: "사장님" };
  const r = demoOrg().roles.find((x) => x.id === w.role)!;
  const appName = demoRoster.find((x) => w.person && x.linked?.id === w.person)?.name ?? null;
  // 실장·상담·영업은 직원 목록의 김예시·박예시·정예시 계정으로 본다(맡은 상담·내 요청이 맞게 보이게)
  const pid = w.person ?? (w.key === "inbound" ? "pDemoPark1" : w.key === "outbound" ? "pDemoNew01" : w.key === "manager" ? "pDemoKim01" : "pDemoAs");
  return { root: false, id: pid, name: w.name, m: [{ c: "dada", b: "dada-main", t: w.team, r: r.id }], r: { [r.id]: r.perms }, appName };
}

// 상담 하나를 이 사람이 볼 수 있는지 / 손님 연락처를 볼 수 있는지 (실제 서버 leadAccess와 같은 기준)
const leadCtxOf = (l: Lead) => ({ company: "dada", branch: "dada-main", team: null, owner: l.assignee || null });
const seeLead = (ac: Actor, l: Lead) => canAt(ac, "inq.view", leadCtxOf(l)) || (!ac.root && Boolean(l.by) && l.by === ac.id && canAt(ac, "inq.view", { ...leadCtxOf(l), owner: l.by ?? null }));
const editLead = (ac: Actor, l: Lead) => canAt(ac, "inq.edit", leadCtxOf(l));
const seePii = (ac: Actor, l: Lead) => canAt(ac, "cust.pii", leadCtxOf(l));
const maskL = (ac: Actor, l: Lead): Lead => (seePii(ac, l) ? l : { ...l, name: l.name ? `${l.name[0]}**` : "", phone: l.phone ? `${l.phone.slice(0, 3)}-****-${l.phone.slice(-4)}` : "", piiHidden: true } as Lead);

// 영업 연락할 곳을 이 사람이 볼 수 있는지(실제 DB _org_can과 같은 기준)
const salesCtx = (x: SalesTarget) => ({ company: x.company_id, branch: x.branch_id, team: null, owner: x.owner });
const seeSales = (ac: Actor, x: SalesTarget) => canAt(ac, "sales.view", salesCtx(x));

// 현장을 보는(팀장 역할) 직원 중 팀장 이름이 안 묶인 사람
const demoUnlinked = (d: Db) => d.org.people.filter((p) => p.status === "active" && !p.root && p.members.some((m) => m.role === "r-leader") && !demoRoster.some((r) => r.linked?.id === p.id)).map((p) => ({ id: p.id, name: p.name }));
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
const summary = (s: FieldLog) => ({ ...s, entryCount: s.entries.length });

async function handle(u: URL, method: string, body: unknown): Promise<Response> {
  const d = db!;
  const parts = u.pathname.replace(/^\/api\/admin\/?/, "").split("/").filter(Boolean);
  const b = (body ?? {}) as Record<string, unknown>;
  if (parts[0] === "today" && method === "GET") {
    const ac = demoActor();
    const home = { company: "dada", branch: "dada-main", team: null, owner: null };
    const can = {
      leads: hasAny(ac, "inq.view"), addLead: hasAny(ac, "inq.edit"), sites: hasAny(ac, "site.view"), addSite: canAt(ac, "site.edit", home),
      sched: hasAny(ac, "sched.view"), ptn: canAt(ac, "ptn.view", { ...home, branch: null }), sales: hasAny(ac, "sales.view"), addSales: hasAny(ac, "sales.edit"),
      contractApp: ac.root || appRoleOf(ac) !== null, quote: ac.root || hasAny(ac, "quote.edit"),
    };
    const wide = (k: string) => ac.root || canAt(ac, k, { ...home, branch: null });
    const due = d.sales.filter((x) => seeSales(ac, x) && !x.dnc && x.next_at && x.next_at <= today() && !["won", "refused", "paused"].includes(x.status))
      .map((x) => ({ id: x.id, name: x.name, next_at: x.next_at as string, status: x.status, kind: x.kind, phone: x.piiHidden ? "" : x.phone, region: x.region, touches: x.touches }));
    const leads = !can.leads ? [] : d.leads.filter((l) => seeLead(ac, l) && editLead(ac, l));
    const sites = !can.sites ? (can.sched ? d.sites.map((x) => ({ ...x, schedOnly: true })) : []) : (wide("site.view") ? d.sites : d.sites.slice(0, 2));
    return json({
      today: today(),
      leads: leads.map((l) => ({ id: l.id, area: l.area, name: l.name, phone: seePii(ac, l) ? l.phone : "", status: l.status, source: l.source ?? "web", createdAt: l.createdAt, updatedAt: l.updatedAt, wantDate: l.wantDate, total: l.quote?.total ?? 0, type: l.quote?.type ?? "", siteId: l.siteId, ...(l.fromSales?.name ? { fromSales: l.fromSales.name } : {}), ...(l.assignee ? { assignee: l.assignee } : {}), ...(lastPartnerNote(l.log) ? { partnerNote: lastPartnerNote(l.log) } : {}), ...(l.partnerContact?.phone ? { partnerPhone: l.partnerContact.phone } : {}), ...(l.visitAt && l.status === "visit" ? { visitAt: l.visitAt } : {}), ...(l.nextAt && l.status !== "won" && l.status !== "lost" ? { nextAt: l.nextAt } : {}) })),
      sites: sites.map((s) => ({ ...(s.contractNo ? { contractNo: s.contractNo } : {}), id: s.id, title: s.title, customer: s.customer, status: s.status, startDate: s.startDate, endDate: s.endDate, completedAt: s.completedAt, crewName: s.crewName ?? "", done: (s.checklist ?? []).filter((c) => c.done).length, total: (s.checklist ?? []).length, plan: s.plan ?? [], ...("schedOnly" in s ? { schedOnly: true } : {}) })),
      jobs: [], // 예시 업체 일감은 '시험' 업체 것이라 실제 서버처럼 오늘 화면에는 안 넣는다
      ptn: [...(canAt(ac, "ptn.edit", { ...home, branch: null }) ? demoDocTodo(d) : []), ...(can.ptn && ac.root ? ptnTodos(d.ptn, []).map((t) => ({ id: t.id, tone: t.tone, title: t.title, detail: t.detail, href: ptnTodoHref(t) })) : [])],
      errors: [], sales: can.sales ? due : [], approvals: ac.root || canAt(ac, "pay.approve", { ...home, branch: null }) ? 1 : 0, myRequests: demoAs().key === "manager" ? 1 : 0, // 예시 승인 요청은 실장(김예시)이 보낸 것
      me: { id: ac.id, root: ac.root, name: ac.name, can, crew: myCrewName(ac), linked: !ac.root && Boolean(ac.appName), leader: !ac.root && can.sites && !can.addSite },
      appLink: ac.root ? demoUnlinked(d) : [],
      // 계약서 할 일(사장님·실장): 실제 서버처럼 계약서 목록 요약
      ...(ac.root || appRoleOf(ac) === "manager" ? { docs: d.contracts.filter((c) => c.status !== "void").map((c) => ({ id: c.id, no: c.data.no ?? "", title: c.data.title ?? "", client: c.data.client?.bizname || c.data.client?.name || "", status: c.status, updated: c.updated, signedAt: c.data.signedAt, start: c.data.work?.start, done: Boolean(c.data.done),
        req: c.extra.requests.find((r) => r.status !== "void") ?? null, idvAlert: c.extra.idvLog.filter((x) => !x.seen && ["name_mismatch", "birth_mismatch", "used"].includes(x.result)).length || undefined,
        owe: ((ps) => { const st = ps?.stages.find((x) => x.over); return ps && st ? { over: ps.over, label: st.label, due: st.due, out: ps.out } : undefined; })(payOfSum({ id: c.id, status: c.status, sum: contractCalc(c.data).total, date: c.data.date, end: c.data.work?.end, kind: c.data.kind, ...demoMoney(c, false) }, ymdKst(Date.now()))) })) } : {}),
    });
  }
  if (parts[0] === "me" && method === "GET") {
    const ac = demoActor();
    if (ac.root) return json({ root: true, name: ac.name });
    const org = demoOrg();
    const w = demoAs();
    const r = org.roles.find((x) => x.id === w.role)!;
    return json({ root: false, person: { name: ac.name, login: w.key || "demo", members: [{ company: "dada", branch: "dada-main", team: w.team, role: r.id }] }, roles: { [r.id]: { name: r.name, perms: r.perms } }, companies: [{ id: "dada", name: "다다철거" }] });
  }
  if (parts[0] === "me" && method === "PUT") return json({ error: "예시 화면에서는 비밀번호를 바꿀 수 없어요." }, 400);
  if (parts[0] === "leads") {
    const ac = demoActor();
    if (!parts[1] && method === "GET") return json(d.leads.filter((l) => seeLead(ac, l)).map((l) => maskL(ac, l)));
    if (!parts[1] && method === "POST") {
      if (!LEAD_SOURCES.includes(b.source as LeadSource) || b.source === "web") return json({ error: "어디서 온 문의인지 골라 주세요." }, 400);
      if (String(b.area ?? "").trim().length < 2) return json({ error: "현장 지역(시·구·동)을 적어 주세요." }, 400);
      const now = new Date().toISOString();
      const l: Lead = { id: `LDemoNew${Date.now()}`.slice(0, 24).padEnd(24, "x"), createdAt: now, updatedAt: now, name: String(b.name ?? ""), phone: String(b.phone ?? ""), area: String(b.area), wantDate: String(b.wantDate ?? ""), memo: String(b.memo ?? ""), photos: [], quote: null, consentAt: "", source: b.source as LeadSource, status: b.status === "contacted" ? "contacted" : "new", note: "", siteId: "", ...(!ac.root && bestScope(ac, "inq.edit") === "own" ? { assignee: ac.id } : {}),
        ...(!ac.root ? { by: ac.id } : {}), ...(() => { const t = typeof b.fromSales === "string" ? d.sales.find((x) => x.id === b.fromSales && seeSales(ac, x)) : undefined; return t ? { fromSales: { id: t.id, name: t.name } } : {}; })() };
      if (typeof b.fromSales === "string" && b.fromSales && !l.fromSales) return json({ error: "영업 연락할 곳을 찾을 수 없어요." }, 400);
      // 업체에서 받은 일: 업체 명부에 넣은 영업처면 그 업체, 아니면 상담 직원이 고른 업체(견적서 쓰는 사람에게 보이는 업체만) — 실제 서버와 같음
      const st = l.fromSales ? d.sales.find((x) => x.id === l.fromSales!.id) : undefined;
      const eligible = (id: unknown) => d.ptn.data.find((x) => x.id === id && (DOC_KINDS.includes(x.kind) || d.qrules[x.id]) && x.status !== "stopped" && !x.test);
      const fromSalesPtn = st?.partner_id ? eligible(st.partner_id) : undefined;
      if (fromSalesPtn) l.partner = { id: fromSalesPtn.id, name: fromSalesPtn.name };
      else if (typeof b.partner === "string" && b.partner) {
        const pp = hasAny(ac, "quote.edit") ? eligible(b.partner) : undefined;
        if (!pp) return json({ error: "업체를 찾을 수 없어요." }, 400);
        l.partner = { id: pp.id, name: pp.name };
      }
      d.leads.unshift(l);
      return json({ id: l.id }, 201);
    }
    const l = d.leads.find((x) => x.id === parts[1]);
    // 한 건 보기(견적서·계약서를 상담에서 쓸 때 손님 정보 채우기에 씀) — 실제 서버와 같은 꼴
    if (l && !parts[2] && method === "GET") return seeLead(ac, l) ? json({ ...maskL(ac, l), canEdit: editLead(ac, l), canAssign: ac.root }) : json({ error: "신청을 찾을 수 없습니다." }, 404);
    if (l && !parts[2] && method === "PUT") {
      const was = { status: l.status, visitAt: l.visitAt ?? "", nextAt: l.nextAt ?? "", partner: l.partner?.name ?? "" };
      // 어느 업체 일인지 고치기(실제 서버와 같음: 견적서 쓰는 사람에게 보이는 업체만, "none"이면 업체 일 아님)
      if (b.partnerSet !== undefined) {
        if (b.partnerSet === "none" || b.partnerSet === "") l.partner = undefined;
        else {
          const pp = hasAny(ac, "quote.edit") ? d.ptn.data.find((x) => x.id === b.partnerSet && (DOC_KINDS.includes(x.kind) || d.qrules[x.id]) && x.status !== "stopped" && !x.test) : undefined;
          if (!pp) return json({ error: "이 업체는 고를 수 없어요. 업체 목록에서 다시 골라 주세요." }, 400);
          l.partner = { id: pp.id, name: pp.name };
        }
      }
      const ed = (b.edits && typeof b.edits === "object" ? b.edits : {}) as Record<string, unknown>;
    const edPick = Object.fromEntries(["name", "phone", "area", "memo"].filter((k) => typeof ed[k] === "string").map((k) => [k, String(ed[k])]));
    Object.assign(l, typeof b.status === "string" ? { status: b.status } : {}, typeof b.note === "string" ? { note: b.note } : {},
      typeof b.visitAt === "string" ? { visitAt: b.visitAt || undefined } : {},
      "quoteAmount" in b ? { quoteAmount: typeof b.quoteAmount === "number" ? b.quoteAmount : undefined } : {},
      typeof b.nextAt === "string" ? { nextAt: b.nextAt || undefined } : {},
      edPick, { updatedAt: new Date().toISOString() });
      if (l.status === "won" || l.status === "lost") l.nextAt = undefined;
      // 실제 서버(leads.ts)처럼 연락·진행 기록을 이어 붙인다
      const at = l.updatedAt, by = ac.id, byName = ac.root ? "사장님" : ac.name;
      const add: LeadLogItem[] = [];
      const c = (b.contact && typeof b.contact === "object" ? b.contact : null) as Record<string, unknown> | null;
      if (c && LEAD_CONTACT_KINDS.includes(c.kind as LeadContactKind)) add.push({ at, by, byName, kind: c.kind as LeadContactKind, ...(typeof c.text === "string" && c.text.trim() ? { text: c.text.trim().slice(0, 200) } : {}) });
      if (l.status !== was.status) add.push({ at, by, byName, kind: "status", text: `${LEAD_STATUS_LABEL[was.status]} → ${LEAD_STATUS_LABEL[l.status]}` });
      if ((l.visitAt ?? "") !== was.visitAt) add.push({ at, by, byName, kind: "visit", text: l.visitAt ? visitText(l.visitAt) : "약속 지움" });
      if (l.nextAt && l.nextAt !== was.nextAt) add.push({ at, by, byName, kind: "next", text: visitText(l.nextAt) });
      if ((l.partner?.name ?? "") !== was.partner) add.push({ at, by, byName, kind: "partner", text: l.partner ? `${l.partner.name} 일로 바꿈` : "업체 일 아님으로 바꿈" });
      const doc = cleanDocInput(b.doc);
      if (doc) { l.docs = { ...(l.docs ?? {}), [doc.kind]: { id: doc.id, no: doc.no, ...(doc.total !== undefined ? { total: doc.total } : {}) } }; add.push({ at, by, byName, kind: "doc", text: docLogText(doc) }); }
      if (add.length) l.log = [...(l.log ?? []), ...add].slice(-60);
      return json(l);
    }
  }
  // 서명 끝난 계약서로 현장 일지 만들기(같은 계약 번호면 그 현장) — 상담 '계약 연결하기'와 계약서 화면이 함께 씀
  const siteFromContract = (cid: string): { id: string; existed: boolean } | { error: string } => {
    const c = d.contracts.find((x) => x.id === cid);
    if (!c) return { error: "계약서를 찾을 수 없습니다." };
    if (c.status !== "signed") return { error: "아직 서명이 끝나지 않은 계약서입니다. 손님 서명이 끝난 뒤 다시 넣어 주세요." };
    const ex = d.sites.find((x) => x.contractNo === c.data.no);
    if (ex) return { id: ex.id, existed: true };
    const now = new Date().toISOString();
    const ns: FieldLog = { id: `SDemoN${Date.now().toString(36)}`.padEnd(24, "x"), title: c.data.work?.name || c.data.title || "계약 현장", customer: c.data.client?.name ? `${c.data.client.name} 고객님` : "", scope: (c.data.items ?? []).map((it) => it.name).filter(Boolean).join("\n"),
      startDate: c.data.work?.start ?? "", endDate: c.data.work?.end ?? c.data.work?.start ?? "", status: "scheduled", completedAt: "", plan: c.data.work?.start ? [{ date: c.data.work.start, text: "보양 · 철거 시작" }] : [], crewName: "", checklist: defaultChecklist(), crewKey: "demo", createdAt: now, updatedAt: now, entries: [], contractNo: c.data.no };
    d.sites.unshift(ns);
    return { id: ns.id, existed: false };
  };
  if (parts[0] === "leads" && parts[2] === "contract" && method === "POST") {
    const l = d.leads.find((x) => x.id === parts[1]);
    if (!l) return json({ error: "신청을 찾을 수 없습니다." }, 404);
    if (typeof b.contractId !== "string") return json({ error: "예시 화면에서는 서명 링크로 연결할 수 없어요. 위 목록에서 계약서를 골라 주세요." }, 400);
    const r = siteFromContract(b.contractId);
    if ("error" in r) return json(r, 400);
    const c = d.contracts.find((x) => x.id === b.contractId)!;
    const by = demoActor();
    l.status = "won"; l.siteId = r.id; l.nextAt = undefined; l.updatedAt = new Date().toISOString();
    l.docs = { ...(l.docs ?? {}), contract: { id: c.id, no: c.data.no ?? "" } };
    l.log = [...(l.log ?? []), { at: l.updatedAt, by: by.id, byName: by.root ? "사장님" : by.name, kind: "status" as const, text: "계약 연결" }].slice(-60);
    return json({ siteId: r.id, contractNo: c.data.no });
  }
  if (parts[0] === "sites" && parts[1] === "from-contract" && method === "POST") {
    if (typeof b.contractId !== "string") return json({ error: "예시 화면에서는 서명 링크로 만들 수 없어요." }, 400);
    const r = siteFromContract(b.contractId);
    return "error" in r ? json(r, 400) : json(r, r.existed ? 200 : 201);
  }
  if (parts[0] === "sites") {
    if (!parts[1] && method === "GET") return json(d.sites.map(summary));
    const s = d.sites.find((x) => x.id === parts[1]);
    if (s && !parts[2] && method === "GET") return json(s);
    if (s && !parts[2] && method === "PUT") {
      Object.assign(s, b, { updatedAt: new Date().toISOString() });
      return json(s);
    }
  }
  if (parts[0] === "docs") return docs(parts, method, b);
  if (parts[0] === "partners") return partners(parts, method, b, u);
  if (parts[0] === "staff") {
    if (parts[1] === "log") return json({ ok: true, items: demoOrgLog().filter((x) => !u.searchParams.get("person") || x.actor === u.searchParams.get("person") || x.target === u.searchParams.get("person")) });
    if (parts[1] === "app" && method === "GET") return json({ ok: true, roster: demoRoster, unlinked: demoUnlinked(d) });
    if (parts[1] === "app" && method === "POST") {
      let n = 0;
      for (const r of demoRoster) if (!r.linked) { const p = d.org.people.find((x) => x.name === r.name && x.status === "active" && !x.root); if (p && !demoRoster.some((y) => y.linked?.id === p.id)) { r.linked = { id: p.id, name: p.name }; n++; } }
      return json({ ok: true, linked: n });
    }
    if (parts[1] && method === "POST" && b.action === "app_link") {
      const nm = String(b.name ?? "");
      const p = d.org.people.find((x) => x.id === parts[1]);
      for (const r of demoRoster) if (r.linked?.id === parts[1]) r.linked = null;
      const r = demoRoster.find((x) => x.name === nm);
      if (r && p) r.linked = { id: p.id, name: p.name };
      return json({ ok: true, name: nm || null });
    }
    if (parts[1] === "people") return json({ me: demoActor().id, people: d.org.people.filter((p) => p.status === "active").map((p) => ({ id: p.id, name: p.name })), teams: d.org.teams.map((t) => ({ id: t.id, name: t.name })) });
    if (!parts[1] && method === "GET") return json(d.org);
    // 직원 고치기(소속·역할 옮기기): 실제 oa_person_save처럼 그 회사 소속을 새 자리로 바꾼다(예시라 메모리에서만)
    if (!parts[1] && method === "POST" && typeof b.id === "string" && b.id) {
      const p = d.org.people.find((x) => x.id === b.id);
      if (!p || p.root) return json({ error: "이 일을 할 권한이 없어요." }, 403);
      const mem = { id: Date.now(), company: String(b.company), branch: b.branch ? String(b.branch) : null, team: b.team ? String(b.team) : null, role: String(b.role), since: new Date().toISOString() };
      p.members = [...p.members.filter((m) => m.company !== mem.company), mem];
      return json({ ok: true, id: p.id });
    }
    if (!parts[1] && method === "POST") return json({ ok: true, id: "pDemoAdded", setupUrl: `${window.location.origin}/admin/setup?t=S예시링크-실제로는-한-번만-보여요` }, 201);
    if (parts[1] === "units" && method === "POST") {
      const x = (b.data ?? {}) as Record<string, string>;
      const now = new Date().toISOString();
      const st = (x.status || "active") as "active" | "off" | "closed";
      if (b.kind === "company") { const c = d.org.companies.find((y) => y.id === x.id); if (c) Object.assign(c, { name: x.name, status: st }); else d.org.companies.push({ id: x.id, name: x.name, kind: (x.type || "franchise") as "franchise", parent_id: "dada-hq", status: st, created_at: now }); }
      if (b.kind === "branch") { const c = d.org.branches.find((y) => y.id === x.id); if (c) Object.assign(c, { name: x.name, region: x.region ?? "", status: st }); else d.org.branches.push({ id: x.id, company_id: x.company, name: x.name, region: x.region ?? "", status: st, created_at: now }); }
      if (b.kind === "team") { const c = d.org.teams.find((y) => y.id === x.id); if (c) Object.assign(c, { name: x.name, branch_id: x.branch || null, status: st }); else d.org.teams.push({ id: x.id, company_id: x.company, branch_id: x.branch || null, name: x.name, status: st, created_at: now }); }
      return json({ ok: true });
    }
    if (parts[1] && method === "POST" && b.action === "link") return json({ ok: true, setupUrl: `${window.location.origin}/admin/setup?t=S예시링크-실제로는-한-번만-보여요` });
  }
  if (parts[0] === "site-data" && method === "PUT") return json(b);
  if (parts[0] === "me") return json({ root: true, name: "사장님" });
  // 휴대폰 알림: 예시에서는 켜진 서버처럼 보이게(실제 구독은 하지 않음)
  if (parts[0] === "push" && method === "GET") return json({ enabled: true, publicKey: "BDemo", devices: 0 });
  if (parts[0] === "sales") {
    // 실제 DB(oa_sales_list·get)와 같은 기준: '맡은 것만'이면 내가 맡은 곳만
    const ac = demoActor();
    const forMe = (x: SalesTarget): SalesTarget => ({ ...x, canEdit: canAt(ac, "sales.edit", salesCtx(x)), canAssign: ac.root || (bestScope(ac, "sales.edit") ?? "own") !== "own" });
    if (!parts[1] && method === "GET") return json({ ok: true, items: d.sales.filter((x) => seeSales(ac, x)).map(forMe) });
    const t = d.sales.find((x) => x.id === parts[1] && seeSales(ac, x));
    if (!t && method === "GET") return json({ error: "찾을 수 없어요." }, 404);
    if (t && method === "GET") return json({ ok: true, item: forMe(t), log: t.id === "sDemo00001" ? demoSalesLog() : [],
      leads: d.leads.filter((l) => l.fromSales?.id === t.id && seeLead(ac, l)).map((l) => ({ id: l.id, area: l.area, status: l.status, createdAt: l.createdAt, quoteAmount: l.quoteAmount ?? null, contract: Boolean(l.docs?.contract), mine: l.assignee === ac.id, readOnly: !editLead(ac, l) })),
      canAddLead: hasAny(ac, "inq.edit"), canAddPartner: canAt(ac, "ptn.edit", { company: "dada", branch: null, team: null, owner: null }) });
  }
  if (parts[0] === "approvals" && !parts[1] && method === "GET") {
    // 실제 서버(oa_approval_list)와 같은 기준: 내 요청 + 회사 전체 범위로 승인할 수 있는 종류만. 자기 요청은 승인 못 함
    const ac = demoActor();
    const perm = (k: string) => (k === "pay" ? "pay.approve" : k === "ptn.terms" ? "ptn.approve" : "inq.approve");
    const can = (k: string) => ac.root || canAt(ac, perm(k), { company: "dada", branch: null, team: null, owner: null });
    const items = demoApprovals()
      .filter((x) => x.requestedBy === ac.id || can(x.kind))
      .map((x) => ({ ...x, mine: x.requestedBy === ac.id, canDecide: x.status === "pending" && x.requestedBy !== ac.id && can(x.kind) }));
    return json({ ok: true, items, canApprove: { pay: can("pay"), "lead.delete": can("lead.delete") } });
  }
  return json({ error: "예시 화면이라 저장되지 않아요." }, 400);
}

// 업체 명부 예시: 메모리에서만 바뀌고, 새로 고치면 처음으로 돌아간다.
// 계약·견적(예시): 실제 DB(db/docs_v1.sql)와 같은 규칙으로 거른다
function docWho(ac: Actor): { role: "owner" | "manager" | "leader"; pii: boolean; crew: string | null } | null {
  if (ac.root) return { role: "owner", pii: true, crew: null };
  const app = appRoleOf(ac);
  const role = app ?? (hasAny(ac, "contract.view") || hasAny(ac, "contract.edit") ? "leader" : null);
  return role ? { role, pii: hasAny(ac, "cust.pii"), crew: myCrewName(ac) } : null;
}
// 목록 한 줄의 받은 돈 재료(실제 DB docs_v5 _doc_csum과 같은 모양, 팀장은 없음)
function demoMoney(c: { data: ContractData; extra: { changes: { status: string; snap?: Record<string, unknown> }[] } }, leader: boolean): Partial<ContractSum> {
  if (leader) return {};
  const ok = c.extra.changes.filter((x) => x.status === "signed" || x.status === "agreed");
  const ext = ok.reduce((a, x) => a + (Number(x.snap?.total) || 0), 0);
  const p = c.data.pay;
  return { pmode: c.data.pmode, pay: p ? { dep: p.dep, mid: p.mid, bal: p.bal, balDays: p.balDays } : undefined,
    got: (c.data.payments ?? []).reduce((a, x) => a + (Number(x.amount) || 0), 0), ext: ext || undefined,
    extDue: ok.map((x) => String(x.snap?.due ?? "")).filter(Boolean).sort()[0] };
}

function cFor(w: NonNullable<ReturnType<typeof docWho>>, d: ContractData): ContractData {
  let x: ContractData = { ...d };
  if (w.role === "manager") { const { costs: _c, crewWage: _w, ...r } = x; void _c; void _w; x = r; }
  if (w.role === "leader") {
    const { pay: _p, payments: _y, costs: _c, crewWage: _w, discount: _d, reqLink: _l, cancel: _x, consents: _n, ...r } = x; void _p; void _y; void _c; void _w; void _d; void _l; void _x; void _n;
    x = { ...r, items: (d.items ?? []).map(({ price: _q, ...it }) => { void _q; return it; }), sup: d.sup ? { ...d.sup, bank: undefined, acct: undefined, holder: undefined } : undefined, _lim: true };
  }
  if (!w.pii) x = { ...x, client: { ...(x.client ?? {}), phone: undefined, birth: undefined, bizno: undefined }, fill: x.fill ? { ...x.fill, phone: undefined, birth: undefined } : undefined };
  return x;
}
const sortKeys = (v: unknown): unknown => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => x !== undefined).sort(([a], [z]) => a.localeCompare(z)).map(([k, x]) => [k, sortKeys(x)])) : v);
const same = (a: unknown, z: unknown) => JSON.stringify(sortKeys(a)) === JSON.stringify(sortKeys(z));
// 계약서와 이을 수 있는 업체 종류(실제 DB _ptn_doc_kind_ok와 같음)
const DOC_KINDS: string[] = ["jobgiver", "client", "referrer"];
/** 계약 공급가액(수량×단가 합 − 할인, 실제 DB _doc_cbase와 같음) */
const cBase = (c: ContractData) => Math.round((c.items ?? []).reduce((a, it) => a + (Number(String(it.qty ?? "").replace(/[^0-9.-]/g, "")) || 0) * (Number(String(it.price ?? "").replace(/[^0-9.-]/g, "")) || 0), 0) - (Number(String(c.discount ?? "").replace(/[^0-9.-]/g, "")) || 0));
/** 계약서 일감 금액: 공급가액 + 손님이 서명·합의한 추가 공사(실제 DB _doc_cjob_amount와 같음) */
const cJob = (c: DemoContract) => cBase(c.data) + c.extra.changes.filter((x) => x.status === "signed" || x.status === "agreed")
  .reduce((a, x) => a + (Number((x.snap as { supply?: number; total?: number } | undefined)?.[c.data.vat === "incl" ? "total" : "supply"]) || 0), 0);
/** 업체 명부에 서명 끝난 계약서 일감을 더한다(실제 DB _ptn_list_do가 _ptn_jobs로 모으는 것과 같은 모양) */
// '오늘' 업체 할 일(실제 DB oa_ptn_doc_todo와 같은 규칙): 견적서에서 업체를 골랐는데 계약서를 안 이은 것, 같은 달 일정에도 적혀 두 번 셀 수 있는 것
function demoDocTodo(d: Db): TodayPtn[] {
  const mOf = (c: DemoContract) => (c.data.work?.start || c.data.date || "").slice(0, 7);
  const mText = (m: string) => (/^\d{4}-\d{2}$/.test(m) ? `${Number(m.slice(5))}월` : "");
  const ok = (id?: string) => d.ptn.data.find((x) => x.id === id && DOC_KINDS.includes(x.kind) && x.status !== "stopped" && !x.test);
  const out: TodayPtn[] = [];
  for (const c of d.contracts) {
    if (c.status !== "signed" || d.doclinks[c.id] || !c.data.quoteNo) continue;
    const q = d.quotes.filter((x) => x.data.no === c.data.quoteNo).sort((a, z) => z.updated - a.updated)[0];
    const p = ok(q?.data.quote?.partner?.id);
    if (p) out.push({ id: `doclink-${c.id}`, tone: "normal", title: `${p.name} 일감 잇기`, detail: `${c.data.work?.name || c.data.title || c.data.no || "계약서"} · 견적서에서 이 업체를 골랐어요. 이으면 ${mText(mOf(c)) ? `${mText(mOf(c))} ` : ""}정산에 들어가요`, href: `/admin/docs/c/${c.id}` });
  }
  const seen = new Set<string>();
  for (const [cid, l] of Object.entries(d.doclinks)) {
    const c = d.contracts.find((x) => x.id === cid && x.status === "signed");
    const p = c ? ok(l.partnerId) : undefined;
    const m = c ? mOf(c) : "";
    if (!p || !m || seen.has(`${p.id}-${m}`)) continue;
    const ev = (p.months ?? []).find((x) => x.month === m)?.count ?? 0;
    if (!ev) continue;
    seen.add(`${p.id}-${m}`);
    const n = Object.entries(d.doclinks).filter(([id2, l2]) => l2.partnerId === p.id && d.contracts.some((x) => x.id === id2 && x.status === "signed" && mOf(x) === m)).length;
    out.push({ id: `docdup-${p.id}-${m}`, tone: "info", title: `${p.name} ${mText(m)} 일감 확인`, detail: `계약서 ${n}건과 일정 일감 ${ev}건이 함께 있어요. 같은 일이면 한쪽만 남겨 주세요`, href: `/admin/partners/${p.id}?do=statement&m=${m}` });
  }
  return out;
}

function withDocJobs(d: Db): PtnList {
  const data = d.ptn.data.map((p) => {
    const add = Object.entries(d.doclinks).filter(([, l]) => l.partnerId === p.id).map(([cid]) => d.contracts.find((x) => x.id === cid)).filter((c): c is DemoContract => Boolean(c && c.status === "signed"));
    if (!add.length) return p;
    const months = [...(p.months ?? [])].map((x) => ({ ...x }));
    for (const c of add) {
      const m = (c.data.work?.start || c.data.date || "").slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(m)) continue;
      const amt = cJob(c), base = c.data.vat === "incl" && p.settle?.vat !== "incl" ? Math.round(amt / 1.1) : amt;
      let row = months.find((x) => x.month === m);
      if (!row) { row = { month: m, count: 0, amount: 0, paid: 0, base: 0, calc: 0 }; months.push(row); }
      row.count += 1; row.contracts = (row.contracts ?? 0) + 1; row.amount += amt; row.base = (row.base ?? row.amount - amt) + base;
      row.calc = Math.round((row.base ?? 0) * (Number(p.settle?.rate) || 0) / 100);
    }
    months.sort((a, z) => z.month.localeCompare(a.month));
    return { ...p, months, jobs: (p.jobs ?? 0) + add.length };
  });
  return { ...d.ptn, data };
}

function docs(parts: string[], method: string, b: Record<string, unknown>): Response {
  const d = db!;
  const ac = demoActor();
  const w = docWho(ac);
  const canQ = ac.root || bestScope(ac, "quote.view") === "company" || bestScope(ac, "quote.edit") === "company";
  const qe = ac.root || bestScope(ac, "quote.edit") === "company";
  // '맡은 것만' 견적 권한(상담 직원): 새로 쓰고, 내가 쓴 견적서(data.by)만 보고 고침(실제 DB와 같음)
  const qo = !qe && hasAny(ac, "quote.edit");
  const qOwnView = !canQ && (hasAny(ac, "quote.view") || hasAny(ac, "quote.edit"));
  const seeQ = (q: { data: QuoteData }) => canQ || (qOwnView && q.data.by === ac.id);
  const ce = w?.role === "owner" || w?.role === "manager";
  const pii = ac.root || hasAny(ac, "cust.pii");
  const mine = (c: DemoContract) => !w || w.role !== "leader" || (Boolean(w.crew) && (c.data.staff ?? []).includes(w.crew as string));
  const ymdNow = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  // 쓰기 화면 정보(실제 DB oa_doc_meta와 같은 기준)
  if (parts[1] === "meta" && method === "GET") {
    const agg = new Map<string, DocMeta["quoteItems"][number]>();
    for (const x of d.quotes) for (const it of x.data.quote?.items ?? []) {
      if (!it.name) continue;
      const k = `${it.name}|${it.unit ?? ""}`;
      const o = agg.get(k);
      agg.set(k, o ? { ...o, uses: o.uses + 1 } : { name: it.name, spec: it.spec, unit: it.unit, price: it.price, uses: 1 });
    }
    const m: DocMeta = { ok: true, canEditQuote: qe || qo, quoteOwn: qo, canEditContract: ce, canApprove: ac.root, hasSig: ac.root, pii,
      defaults: { dep: 30, late: 6, delay: 0.5, tFrom: "09:00", tTo: "17:00" },
      presets: ce ? [{ name: "주방 철거", desc: "상하부장·타일", unit: "식", price: 1200000, waste: "포함" }, { name: "욕실 철거", desc: "타일·도기·천장재", unit: "곳", price: 700000 }, { name: "바닥재 철거", desc: "강마루·장판", unit: "평", price: 30000 }] : [],
      crew: ce ? ["예시팀장", "예시팀장2"] : [], quoteItems: qe || qo ? [...agg.values()].sort((a, z) => z.uses - a.uses) : [] };
    return json(m);
  }
  // 견적서 쓰는 사람에게: 기준이 있는 업체(멈춤·시험 업체 빼고) 이름·기준만(실제 DB oa_doc_ptn_rules와 같음)
  if (parts[1] === "partner-rules" && method === "GET") {
    if (!(qe || qo)) return json({ ok: true, items: [] });
    return json({ ok: true, items: d.ptn.data.filter((p) => (d.qrules[p.id] || DOC_KINDS.includes(p.kind)) && p.status !== "stopped" && !p.test)
      .map((p) => ({ id: p.id, name: p.name, kind: p.kind, rule: d.qrules[p.id]?.rule ?? {}, updatedAt: d.qrules[p.id]?.updatedAt ?? null }))
      .sort((a, z) => Number(ruleIsEmpty(a.rule)) - Number(ruleIsEmpty(z.rule)) || a.name.localeCompare(z.name)) });
  }
  // 견적서 저장(실제 DB oa_doc_quote_save와 같은 규칙: 합계는 서버 계산, 내용 그대로면 대표 승인 남김)
  if (parts[1] === "q" && parts[2] && !parts[3] && method === "PUT") {
    if (!qe && !qo) return json({ error: "고칠 권한이 없어요." }, 403);
    const inp = { ...((b.quote ?? {}) as QuoteBody) };
    // 견적 번호는 직접 고칠 수 있음(docs_v7: 견적서 도구처럼). 이상한 글자면 무시
    const typedNo = typeof inp.no === "string" && /^[0-9A-Za-z가-힣_.() -]{1,30}$/.test(inp.no.trim()) ? inp.no.trim() : "";
    delete inp.approval; delete (inp as Record<string, unknown>).id; delete inp.no;
    if (!pii) { delete inp.phone; delete inp.custEmail; delete inp.custRegno; }
    const isNew = parts[2] === "new";
    const old = isNew ? null : d.quotes.find((x) => x.id === parts[2]);
    if (!isNew && (!old || (!qe && old.data.by !== ac.id))) return json({ error: "찾을 수 없어요." }, 404);
    const id = old?.id ?? `QDemoN${Date.now().toString(36)}`;
    const oq = old?.data.quote ?? {};
    const { approval: oa, ...oqRest } = oq;
    const no = typedNo || oq.no || old?.data.no || `DD-${ymdNow.slice(2).replace(/-/g, "")}-${String(d.quotes.length + 1).padStart(2, "0")}`;
    const nq: QuoteBody = { ...oqRest, ...inp, no, date: inp.date || oq.date || ymdNow };
    const kept = Boolean(oa) && same(oqRest, nq);
    if (kept) nq.approval = oa;
    const qc = quoteSum(nq), total = qc.total;
    const data: QuoteData = { ...(old?.data ?? { by: ac.id }), id, no, title: nq.title ?? "", customer: nq.customer ?? "", site: nq.site ?? "", siteType: nq.siteType ?? "", date: nq.date, total, vatLabel: qc.label, updatedAt: Date.now(), device: "admin", quote: nq };
    if (old) { old.data = data; old.updated = Date.now(); } else d.quotes.unshift({ id, updated: Date.now(), data });
    return json({ ok: true, id, no, total, updated: (old ?? d.quotes[0]).updated, approvalCleared: Boolean(oa) && !kept });
  }
  if (parts[1] === "q" && parts[2] && parts[3] === "approve" && method === "POST") {
    if (!ac.root) return json({ error: "대표 승인은 사장님만 할 수 있어요." }, 403);
    const q = d.quotes.find((x) => x.id === parts[2]);
    if (!q?.data.quote) return json({ error: "찾을 수 없어요." }, 404);
    if (b.on) q.data.quote.approval = { at: Date.now() }; else delete q.data.quote.approval;
    q.updated = Date.now();
    return json({ ok: true });
  }
  // 견적서 지우기(실제 DB oa_doc_quote_delete: 보관함에 남기고 지움)
  if (parts[1] === "q" && parts[2] && !parts[3] && method === "DELETE") {
    if (!qe && !qo) return json({ error: "고칠 권한이 없어요." }, 403);
    const i = d.quotes.findIndex((x) => x.id === parts[2] && (qe || x.data.by === ac.id));
    if (i < 0) return json({ error: "찾을 수 없어요." }, 404);
    d.quotes.splice(i, 1);
    return json({ ok: true });
  }
  // 공급자 정보(실제 DB oa_doc_biz·oa_doc_biz_save: 읽기는 견적 쓰는 사람, 고치기는 대표만)
  if (parts[1] === "biz" && method === "GET") {
    if (!qe && !qo) return json({ error: "권한이 없어요." }, 403);
    return json({ ok: true, biz: d.biz, canEdit: ac.root });
  }
  if (parts[1] === "biz" && method === "PUT") {
    if (!ac.root) return json({ error: "공급자 정보는 대표만 고칠 수 있어요." }, 403);
    for (const k of ["name", "rep", "bizno", "phone", "addr", "kakao", "stamp"]) if (typeof b[k] === "string") (d.biz as Record<string, string>)[k] = b[k] as string;
    return json({ ok: true });
  }
  // 추가 공사(실제: oa_doc_co_save·oa_doc_co_void, 계약서 앱 op_co_save와 같은 계산)
  if (parts[1] === "c" && parts[2] && parts[3] === "change" && method === "POST") {
    if (!w || w.role === "leader") return json({ error: "추가 공사는 사장님·실장만 만들 수 있어요." }, 403);
    const c = d.contracts.find((x) => x.id === parts[2]);
    if (!c || !mine(c)) return json({ error: "계약서를 찾을 수 없어요." }, 404);
    type Ch = DemoContract["extra"]["changes"][number] & { id?: string; by?: string };
    const list = c.extra.changes as Ch[];
    if (b.action === "link") {
      const x = list.find((z) => z.id === b.coId && z.status === "pending");
      return x ? json({ ok: true, link: `https://sign.bandeutjipsuri.co.kr/x/?t=DEMO${x.no}` }) : json({ error: "기다리는 서명 링크가 없어요." }, 404);
    }
    if (b.action === "void") {
      const x = list.find((z) => z.id === b.coId && z.status !== "void");
      if (!x) return json({ error: "추가 공사를 찾을 수 없어요." }, 404);
      if (x.status === "signed") return json({ error: "손님이 이미 서명한 추가 공사는 고치거나 지울 수 없어요." }, 409);
      c.extra.changes = list.filter((z) => z !== x) as typeof c.extra.changes;
      return json({ ok: true });
    }
    if (c.status !== "signed" && c.status !== "request") return json({ error: "서명 요청을 보냈거나 서명이 끝난 계약에만 추가 공사를 붙일 수 있어요." }, 409);
    const items = (Array.isArray(b.items) ? b.items : []).map((it: Record<string, unknown>) => ({ t: String(it.t ?? "").trim(), amt: Math.round(Number(String(it.amt ?? "").replace(/[^0-9-]/g, "")) || 0) })).filter((it: { t: string; amt: number }) => it.t && it.amt);
    if (!items.length) return json({ error: "추가하는 일과 금액을 확인해 주세요." }, 400);
    const vm = b.vm === "incl" || b.vm === "none" ? String(b.vm) : "excl";
    let sp = items.reduce((a: number, it: { amt: number }) => a + it.amt, 0), vat: number, total: number;
    if (vm === "excl") { vat = Math.round(sp * 0.1); total = sp + vat; } else if (vm === "incl") { total = sp; vat = total - Math.round(sp / 1.1); sp = total - vat; } else { vat = 0; total = sp; }
    const old = typeof b.coId === "string" ? list.find((z) => z.id === b.coId) : undefined;
    if (old?.status === "signed") return json({ error: "손님이 이미 서명한 추가 공사는 고치거나 지울 수 없어요." }, 409);
    const no = old?.no ?? list.reduce((m, z) => Math.max(m, z.no), 0) + 1;
    const token = `DEMO${Date.now().toString(36)}`;
    const pw = String(b.pw ?? "bal");
    const row: Ch = { id: old?.id ?? `xDemo${Date.now().toString(36)}`, no, status: b.mode === "agreed" ? "agreed" : "pending", by: ac.root ? "사장님" : ac.name, created: Date.now(), expires: Date.now() + 14 * 864e5,
      ...(b.mode === "agreed" ? { signed: Date.now() } : {}), snap: { items, vm, supply: sp, vat, total, pw, pwTxt: pw === "bal" ? "잔금과 함께" : pw === "now" ? "추가 작업을 마친 뒤 바로" : "", due: String(b.due ?? ""), end: String(b.end ?? ""), note: String(b.note ?? "") } };
    c.extra.changes = [...list.filter((z) => z !== old), row].sort((p, q) => p.no - q.no) as typeof c.extra.changes;
    const link = `https://sign.bandeutjipsuri.co.kr/x/?t=${token}`;
    return json({ ok: true, no, total, token, link, text: `[다다철거] 추가공사 확인서\n${c.data.client?.name || c.data.client?.bizname || "고객"}님, ${c.data.title || c.data.site?.addr || ""} 현장에 추가로 진행할 작업과 금액입니다.\n아래 링크에서 확인하시고 서명해 주세요.` });
  }
  // 서명 요청 링크 만들기(실제: 계약서 앱 sendRequest와 같은 순서·확인코드). 예시는 가짜 링크
  if (parts[1] === "c" && parts[2] && parts[3] === "request" && method === "POST") {
    if (!w || w.role === "leader") return json({ error: "서명 요청은 사장님·실장만 보낼 수 있어요." }, 403);
    const c = d.contracts.find((x) => x.id === parts[2]);
    if (!c || !mine(c)) return json({ error: "계약서를 찾을 수 없어요." }, 404);
    if (c.status !== "draft") return json({ error: "이미 서명 요청을 보낸 계약서예요. 다시 보내려면 계약서를 고친 뒤(링크가 취소돼요) 보내 주세요.", code: "NOT_DRAFT" }, 409);
    const k = contractCalc(c.data), miss: string[] = [];
    if (!c.data.site?.addr?.trim()) miss.push("현장 주소");
    if (!c.data.work?.start) miss.push("착공일");
    if (!c.data.work?.end) miss.push("준공일");
    if (!(k.total > 0)) miss.push("계약금액");
    if (k.pct !== 100) miss.push("대금 비율 합 100%");
    if (miss.length) return json({ error: `보내기 전에 채워 주세요: ${miss.join(", ")}`, code: "MISSING", missing: miss }, 409);
    const link = `https://sign.bandeutjipsuri.co.kr/s/?t=DEMO${Date.now().toString(36)}`;
    const sup = { name: "다다워크", brand: "다다철거", rep: "예시대표" };
    c.data = { ...c.data, sup, status: "request", reqLink: link, reqAt: Date.now(), hash: "DEMO-0000-0000" } as ContractData;
    c.status = "request"; c.updated = Date.now();
    c.extra.requests.unshift({ id: `RDemo${Date.now().toString(36)}`, status: "pending", created: Date.now(), expires: Date.now() + 14 * 864e5 } as unknown as DemoContract["extra"]["requests"][number]);
    const nm = c.data.client?.kind === "biz" ? c.data.client?.bizname : c.data.client?.name;
    return json({ ok: true, link, hash: "DEMO-0000-0000", text: `[다다철거] ${nm ? `${nm}님, ` : ""}철거공사 계약서입니다. 링크에서 내용을 확인하시고 동의·서명해 주세요.` });
  }
  // 계약서 '업체 일감'(실제 DB oa_doc_ptn_link·_save와 같은 권한: 보기 사장님·실장 또는 업체 보기, 고치기 업체 고치기)
  if (parts[1] === "c" && parts[2] && parts[3] === "partner") {
    const home = { company: "dada", branch: null, team: null, owner: null };
    const c = d.contracts.find((x) => x.id === parts[2]);
    if (!c || !w || !mine(c)) return json({ error: "찾을 수 없어요. 지워졌거나 볼 권한이 없을 수 있어요." }, 404);
    const canEdit = canAt(ac, "ptn.edit", home);
    const cur = d.doclinks[c.id];
    if (method === "PUT") {
      if (!canEdit) return json({ error: "업체 일감을 고칠 권한이 없어요. 사장님·실장이 정해요.", code: "NO_PERM" }, 403);
      const pid = typeof b.partnerId === "string" ? b.partnerId : "";
      if (!pid) { delete d.doclinks[c.id]; return json({ ok: true }); }
      const p = d.ptn.data.find((x) => x.id === pid);
      if (!p || !DOC_KINDS.includes(p.kind) || p.test) return json({ error: "이을 수 없는 업체예요. 일감 주는 업체·고객사·소개처만 이을 수 있어요.", code: "BAD_PARTNER" }, 400);
      if (p.status === "stopped" && cur?.partnerId !== p.id) return json({ error: "거래를 멈춘 업체예요. 업체 화면에서 다시 거래 중으로 바꾼 뒤 이어 주세요.", code: "STOPPED" }, 409);
      d.doclinks[c.id] = { partnerId: p.id, by: ac.root ? "사장님" : ac.name, at: new Date().toISOString() };
      return json({ ok: true });
    }
    if (!(w.role === "owner" || w.role === "manager" || canAt(ac, "ptn.view", home))) return json({ ok: true, hidden: true });
    const p = cur ? d.ptn.data.find((x) => x.id === cur.partnerId) : undefined;
    const m = (c.data.work?.start || c.data.date || "").slice(0, 7) || null;
    const st = p && m ? (p.stmt_months ?? {})[m] : undefined;
    const qq = c.data.quoteNo ? d.quotes.find((x) => x.data.no === c.data.quoteNo) : undefined;
    const sp = qq?.data.quote?.partner ? d.ptn.data.find((x) => x.id === qq.data.quote!.partner!.id && DOC_KINDS.includes(x.kind)) : undefined;
    return json({ ok: true,
      link: p ? { partnerId: p.id, name: p.name, kind: p.kind, kindLabel: KIND_LABEL[p.kind as keyof typeof KIND_LABEL] ?? p.kind, mode: p.settle?.mode, rate: p.settle?.rate, vat: p.settle?.vat, at: cur!.at, by: cur!.by, stopped: p.status === "stopped", test: p.test } : null,
      suggest: sp ? { id: sp.id, name: sp.name, quoteNo: qq!.data.no } : null, month: m, signed: c.status === "signed", base: cJob(c), vat: c.data.vat,
      stmt: st ? { status: st.status, deemed: st.deemed } : null, sameMonthEvents: 0, canEdit,
      options: canEdit ? d.ptn.data.filter((x) => DOC_KINDS.includes(x.kind) && x.status !== "stopped" && !x.test).map((x) => ({ id: x.id, name: x.name, kind: x.kind, kindLabel: KIND_LABEL[x.kind as keyof typeof KIND_LABEL] ?? x.kind })) : [] });
  }
  // 계약서 저장(실제 DB oa_doc_contract_save와 같은 규칙)
  if (parts[1] === "c" && parts[2] && method === "PUT") {
    if (!ce || !w) return json({ error: "고칠 권한이 없어요." }, 403);
    const inp = { ...((b.data ?? {}) as Record<string, unknown>) };
    for (const k of ["id", "no", "status", "sigs", "hash", "signer", "signedAt", "consents", "idv", "done", "reqLink", "reqAt", "sup", "payments", "sub", "created", "updated", "tv", "fill", "_lim"]) delete inp[k];
    if (w.role === "manager") { delete inp.costs; delete inp.crewWage; }
    if (!pii && inp.client && typeof inp.client === "object") { const { phone: _p, birth: _b, bizno: _z, ...r } = inp.client as Record<string, unknown>; void _p; void _b; void _z; inp.client = r; }
    const isNew = parts[2] === "new";
    const cur = isNew ? null : d.contracts.find((x) => x.id === parts[2]);
    if (!isNew && (!cur || !mine(cur))) return json({ error: "찾을 수 없어요." }, 404);
    if (cur?.status === "signed") return json({ error: "서명이 끝난 계약서는 여기서 고치지 않아요. 바뀐 내용은 계약서 앱의 변경 계약으로 받아요.", code: "SIGNED" }, 409);
    // 새 계약서는 계약서 앱 newContract()와 같은 처음 값(실제 DB oa_doc_contract_save와 같음). 공급자 정보는 서명 요청 때 채움
    const base: ContractData = cur?.data ?? { no: "", tv: 3, kind: "demo", date: ymdNow, created: Date.now(), items: [], vat: "excl", waste: "sep", wasteNote: "", keep: "", discount: 0,
      pay: { dep: 30, mid: 0, bal: 70, midWhen: "", balDays: 0 }, late: 6, delay: 0.5, cancel: { days: 3, before: 5, after: 10, refund: 7 }, confirmDays: 3, defectM: 1, noticeDays: 7,
      special: ["", "", ""], tol: 5, plumb: { who: "other", co: "" }, check: { ...defaultChecklist() }, sup: null, staff: [] } as unknown as ContractData;
    // 견적서에서 이어 왔으면 그 견적서에 '계약서로 넘김'을 적는다(견적서 도구 contractAt과 같음)
    const qid = typeof inp.quoteId === "string" ? inp.quoteId : ""; delete inp.quoteId;
    if (isNew && qid) { const qq = d.quotes.find((x) => x.id === qid); if (qq?.data.quote) (qq.data.quote as Record<string, unknown>).contractAt = Date.now(); }
    const data = { ...base, ...(inp as ContractData), client: { ...(base.client ?? {}), ...((inp.client ?? {}) as ContractData["client"]) }, status: "draft", updated: Date.now() } as ContractData;
    let voided = 0;
    if (cur) {
      for (const r of cur.extra.requests) if (r.status === "pending") { r.status = "void"; voided++; }
      cur.data = data; cur.status = "draft"; cur.updated = Date.now();
      return json({ ok: true, id: cur.id, no: data.no, voided });
    }
    const id = `CDemoN${Date.now().toString(36)}`;
    d.contracts.unshift({ id, status: "draft", updated: Date.now(), data: { ...data, id }, extra: { requests: [], idvLog: [], changes: [], doneSigns: [], papers: [], access: null, progress: { link: null, posts: 0 }, files: [] } });
    // 견적서에서 고른 업체로 계약서를 잇는다(실제: oa_doc_ptn_link_auto)
    const qq = qid ? d.quotes.find((x) => x.id === qid && x.data.no === data.quoteNo) : undefined;
    const pt = qq?.data.quote?.partner ? d.ptn.data.find((x) => x.id === qq.data.quote!.partner!.id && DOC_KINDS.includes(x.kind) && !x.test && x.status !== "stopped") : undefined;
    if (pt) { d.doclinks[id] = { partnerId: pt.id, quoteId: qq!.id, by: ac.root ? "사장님" : ac.name, at: new Date().toISOString() }; return json({ ok: true, id, no: data.no, voided: 0, partnerLinked: { id: pt.id, name: pt.name } }); }
    return json({ ok: true, id, no: data.no, voided: 0 });
  }
  // 서류·사진(실제 DB oa_doc_file, docs_v9). 예시는 이 화면 메모리에만 담아요
  if (parts[1] === "c" && parts[2] && parts[3] === "files") {
    const c = d.contracts.find((x) => x.id === parts[2]);
    if (!w || !c || !mine(c) || !(w.role === "owner" || w.role === "manager")) return json({ error: "서류·사진은 사장님·실장만 다뤄요." }, 403);
    const ex = c.extra as typeof c.extra & { demoFiles?: { id: string; kind: string; name: string; mime: string; size: number; n: number; created: string; chunks: string[]; done: boolean }[] };
    if (!ex.demoFiles) ex.demoFiles = c.extra.files.map((f, i) => ({ id: `fDemo${i}`, kind: f.kind, name: f.name ?? `${f.kind}.jpg`, mime: "image/png", size: f.size ?? 1000, n: 1, created: ymdNow, chunks: [DEMO_PNG], done: true }));
    const fs = ex.demoFiles;
    if (method === "GET") return json({ ok: true, data: fs.filter((f) => f.done).map(({ chunks: _c, ...f }) => { void _c; return f; }) });
    const a = (b.arg ?? {}) as Record<string, unknown>;
    if (b.op === "begin") { const id = `fDemoN${Date.now().toString(36)}`; fs.push({ id, kind: String(a.kind), name: String(a.name), mime: String(a.mime), size: Number(a.size), n: Number(a.n), created: ymdNow, chunks: [], done: false }); return json({ ok: true, id }); }
    const f = fs.find((x) => x.id === a.id);
    if (!f) return json({ error: "찾을 수 없어요." }, 404);
    if (b.op === "chunk") { f.chunks[Number(a.idx)] = String(a.b64 ?? ""); return json({ ok: true }); }
    if (b.op === "finish") { f.done = true; return json({ ok: true }); }
    if (b.op === "get") return json({ ok: true, data: f.chunks[Number(a.idx)] ?? DEMO_PNG, mime: f.mime, n: f.n });
    if (b.op === "delete") { ex.demoFiles = fs.filter((x) => x !== f); return json({ ok: true }); }
    return json({ error: "입력한 내용을 확인해 주세요." }, 400);
  }
  // 현장 진입 정보·고객 진행 상황(실제 DB oa_doc_acc·oa_doc_prog, docs_v9). 예시라 링크는 가짜 주소
  if (parts[1] === "c" && parts[2] && (parts[3] === "acc" || parts[3] === "prog")) {
    const c = d.contracts.find((x) => x.id === parts[2]);
    if (!w || !c || !mine(c)) return json({ error: "계약서를 찾을 수 없어요." }, 404);
    const ex = c.extra as typeof c.extra & { demoAcc?: Record<string, unknown> | null; demoProg?: { link: { url: string; views: number } | null; posts: { id: string; day: string; body: string; photos: number; by: string }[] } };
    if (parts[3] === "acc") {
      if (ex.demoAcc === undefined) ex.demoAcc = c.extra.access ? { ...c.extra.access, views: [] } : null;
      if (method === "GET") return json({ ok: true, data: ex.demoAcc });
      if (b.op === "new") { ex.demoAcc = { status: "pending", created: Date.now(), purge: Date.now() + 5 * 864e5, views: [], link: "https://example.invalid/a/?t=demo" }; return json({ ok: true, link: "https://example.invalid/a/?t=demo" }); }
      if (b.op === "view") { if (ex.demoAcc?.status !== "filled") return json({ error: "손님이 아직 입력하지 않았어요." }, 409); (ex.demoAcc.views as unknown[]).push({ by: "사장님", at: Date.now() }); return json({ ok: true, data: { gate: "예시 1234#", door: "예시 0000", memo: "예시 메모" } }); }
      if (b.op === "delete") { if (ex.demoAcc) ex.demoAcc = { ...ex.demoAcc, status: "deleted", deleted: Date.now(), reason: "manual" }; return json({ ok: true }); }
      return json({ error: "입력한 내용을 확인해 주세요." }, 400);
    }
    if (!ex.demoProg) ex.demoProg = { link: c.extra.progress.link ? { url: "https://example.invalid/p/?t=demo", views: c.extra.progress.link.views } : null, posts: c.extra.progress.posts ? [{ id: "pDemo1", day: ymdNow, body: "예시 소식: 오늘 주방 철거를 마쳤어요.", photos: 2, by: "예시팀장 팀장" }] : [] };
    const pg = ex.demoProg;
    if (method === "GET") return json({ ok: true, data: pg });
    const a = (b.arg ?? {}) as Record<string, unknown>;
    if (c.status !== "signed") return json({ error: "서명이 끝난 계약만 보낼 수 있어요." }, 409);
    if (b.op === "link") { pg.link = pg.link ?? { url: "https://example.invalid/p/?t=demo", views: 0 }; return json({ ok: true, url: pg.link.url }); }
    if (b.op === "revoke") { pg.link = null; return json({ ok: true }); }
    if (b.op === "post") {
      const old = pg.posts.find((x) => x.id === a.id);
      if (old) { old.day = String(a.day); old.body = String(a.body ?? ""); return json({ ok: true, id: old.id }); }
      const id = `pDemo${Date.now().toString(36)}`; pg.posts.unshift({ id, day: String(a.day), body: String(a.body ?? ""), photos: 0, by: "대표" }); return json({ ok: true, id });
    }
    if (b.op === "delete") { pg.posts = pg.posts.filter((x) => x.id !== a.id); return json({ ok: true }); }
    return json({ error: "입력한 내용을 확인해 주세요." }, 400);
  }
  // 받은 돈·비용·인건비·완료확인서(실제 DB oa_doc_contract_act와 같은 규칙, docs_v8)
  if (parts[1] === "c" && parts[2] && parts[3] === "act" && method === "POST") {
    const c = d.contracts.find((x) => x.id === parts[2]);
    if (!w || !c || !mine(c)) return json({ error: "찾을 수 없어요." }, 404);
    const op = String(b.op ?? ""), a = (b.arg ?? {}) as Record<string, unknown>, cd = c.data as ContractData & Record<string, unknown>;
    const nowMs = Date.now(), n = (v: unknown) => Number(String(v ?? "").replace(/[^0-9.\-]/g, "")) || 0;
    if (op.startsWith("pay.") && !(w.role === "owner" || w.role === "manager")) return json({ error: "이 기록은 권한이 있는 사람만 할 수 있어요." }, 403);
    if ((op.startsWith("cost.") || op === "wage.set") && w.role !== "owner") return json({ error: "이 기록은 권한이 있는 사람만 할 수 있어요." }, 403);
    if (op === "pay.add") {
      if (!(n(a.amount) > 0) || !/^\d{4}-\d{2}-\d{2}$/.test(String(a.date ?? ""))) return json({ error: "입력한 내용을 확인해 주세요." }, 400);
      cd.payments = [...(cd.payments ?? []), { id: `p${nowMs.toString(36)}`, at: nowMs, amount: n(a.amount), kind: String(a.kind), date: String(a.date), method: String(a.method ?? ""), payer: String(a.payer ?? ""), memo: String(a.memo ?? "") }];
    } else if (op === "pay.del") cd.payments = (cd.payments ?? []).filter((x) => x.id !== a.id);
    else if (op === "cost.add") cd.costs = [...(cd.costs ?? []), { id: `k${nowMs.toString(36)}`, label: String(a.label), amount: n(a.amount), proof: String(a.proof ?? ""), memo: String(a.memo ?? "") }];
    else if (op === "cost.del") cd.costs = (cd.costs ?? []).filter((x) => x.id !== a.id);
    else if (op === "wage.set") {
      const nm = String(a.name ?? "");
      if ("wage" in a) { const o = { ...(cd.crewWage ?? {}) }; if (a.wage === null) delete o[nm]; else o[nm] = n(a.wage); cd.crewWage = o; }
      if ("days" in a) { const o = { ...(cd.crewDays ?? {}) }; if (a.days === null) delete o[nm]; else o[nm] = n(a.days); cd.crewDays = o; }
    } else if (op === "done.save") {
      if (c.status !== "signed") return json({ error: "완료확인서는 서명이 끝난 계약서에만 써요." }, 409);
      const nd = { date: String(a.date), ck: (a.ck ?? {}) as Record<string, unknown>, fix: (Array.isArray(a.fix) ? a.fix : []) as { t?: string; amt?: string; due?: string; doneAt?: string }[], memo: String(a.memo ?? ""), who: String(a.who ?? "") };
      const od = cd.done as Record<string, unknown> | undefined;
      const same = od && JSON.stringify({ date: od.date, ck: od.ck, fix: od.fix, memo: od.memo, who: od.who }) === JSON.stringify(nd);
      cd.done = (same ? { ...od, ...nd } : { ...nd, sig: null, ssig: true }) as ContractData["done"];
      for (const r of c.extra.doneSigns) if (!same && r.status === "pending") r.status = "void";
      c.updated = nowMs;
      return json({ ok: true, updated: nowMs, reset: !same });
    } else if (op === "done.fix") {
      const f = (cd.done?.fix ?? [])[Number(a.i)];
      if (!f) return json({ error: "찾을 수 없어요." }, 404);
      f.doneAt = f.doneAt ? "" : ymdNow;
    } else return json({ error: "입력한 내용을 확인해 주세요." }, 400);
    c.updated = nowMs;
    return json({ ok: true, updated: nowMs });
  }
  if (parts[1] === "c" && parts[2] && parts[3] === "done-sign" && method === "POST") {
    const c = d.contracts.find((x) => x.id === parts[2]);
    if (!w || !c || !mine(c) || !c.data.done) return json({ error: "완료확인서를 먼저 작성해 주세요." }, 409);
    for (const r of c.extra.doneSigns) if (r.status === "pending") r.status = "void";
    c.extra.doneSigns.unshift({ status: "pending", created: Date.now(), expires: Date.now() + 14 * 864e5 });
    return json({ ok: true, link: "https://example.invalid/d/?t=demo", hash: "DEMO-DEMO-DEMO", text: `[다다철거] ${c.data.client?.name || "고객"}님, ${c.data.site?.addr ?? ""} 공사를 마쳤습니다.\n완료확인서를 확인하시고 맞으면 서명해 주세요.` });
  }
  if (parts[1] === "c" && parts[2] && !parts[3] && method === "DELETE") {
    const i = d.contracts.findIndex((x) => x.id === parts[2]);
    if (!w || i < 0 || !mine(d.contracts[i]) || !(w.role === "owner" || w.role === "manager")) return json({ error: "찾을 수 없어요." }, 404);
    if (d.contracts[i].status === "signed") return json({ error: "서명이 끝난 계약서는 지우지 않아요.", code: "SIGNED" }, 409);
    if (d.contracts[i].extra.files.length) return json({ error: "사진·서류가 붙어 있어 지우지 않았어요.", code: "HAS_FILES" }, 409);
    d.contracts.splice(i, 1);
    return json({ ok: true });
  }
  if (method !== "GET") return json({ error: "예시 화면이라 저장되지 않아요." }, 400);
  if (!parts[1]) {
    const contracts: ContractSum[] = !w ? [] : d.contracts.filter(mine).map((c) => {
      const x = cFor(w, c.data);
      const req = c.extra.requests.find((r) => r.status !== "void");
      return { id: c.id, no: x.no, title: x.title, status: c.status, date: x.date, client: x.client?.bizname || x.client?.name, clientKind: x.client?.kind, addr: x.site?.addr, start: x.work?.start, end: x.work?.end, workName: x.work?.name,
        sum: w.role === "leader" ? undefined : contractCalc(x).total, vat: x.vat, signedAt: x.signedAt, updated: c.updated, staff: x.staff,
        req, idvAlert: w.role === "leader" ? undefined : c.extra.idvLog.filter((l) => !l.seen && ["name_mismatch", "birth_mismatch", "used"].includes(l.result)).length || undefined,
        changes: c.extra.changes.length || undefined, doneSign: c.extra.doneSigns[0]?.status, done: Boolean(x.done), kind: x.kind, ...demoMoney(c, w.role === "leader") };
    });
    return json({ ok: true, role: w?.role ?? null, canContract: Boolean(w), canQuote: canQ || qOwnView, quoteOwn: qOwnView, contracts,
      quotes: d.quotes.filter(seeQ).map((q) => ({ id: q.id, no: q.data.no, title: q.data.title, customer: q.data.customer, site: q.data.site, siteType: q.data.siteType, total: q.data.total, vatLabel: q.data.vatLabel, date: q.data.date, updated: q.updated, approved: Boolean(q.data.quote?.approval), sample: q.data.quote?.sample })) });
  }
  if (parts[1] === "q" && parts[3] === "paper") {
    const q = d.quotes.find((x) => x.id === parts[2]);
    if (!q?.data.quote || !seeQ(q)) return json({ error: "견적서를 찾을 수 없어요." }, 404);
    return json({ ok: true, quote: q.data.quote, biz: d.biz });
  }
  if (parts[1] === "c" && parts[3] === "body") {
    if (!w || w.role === "leader") return json({ error: "계약서 본문은 사장님·실장만 볼 수 있어요." }, 403);
    const c = d.contracts.find((x) => x.id === parts[2]);
    if (!c || !mine(c)) return json({ error: "계약서를 찾을 수 없어요." }, 404);
    const on = (v: unknown) => (Array.isArray(v) && v.length ? ["signed"] : null);
    const sg = (c.data as Record<string, unknown>).sigs as { client?: unknown; supplier?: unknown } | undefined;
    const data = { ...c.data, sigs: { client: on(sg?.client) ?? (c.status === "signed" ? ["signed"] : null), supplier: on(sg?.supplier) ?? (c.status !== "draft" ? ["signed"] : null) } };
    return json({ ok: true, data, settings: { name: "다다워크", brand: "다다철거", rep: "예시대표", bizno: "000-00-00000", addr: "예시시 예시로 1", phone: "010-0000-0000", bank: "예시은행", acct: "000-0000-0000", holder: "다다워크", ins: "no" } });
  }
  if (parts[1] === "c") {
    const c = d.contracts.find((x) => x.id === parts[2]);
    if (!w || !c || !mine(c)) return json({ error: "찾을 수 없어요. 지워졌거나 볼 권한이 없을 수 있어요." }, 404);
    const lead = w.role === "leader";
    const site = c.data.no ? d.sites.find((x) => x.contractNo === c.data.no) : undefined;
    const dn = c.data.done as Record<string, unknown> | undefined;
    const extra = { doneSig: Boolean(dn && (dn.sig || (dn.sig === undefined && c.extra.doneSigns.some((x) => x.status === "signed")))), doneSsig: Boolean(dn && dn.ssig !== false), supSig: true, files: c.extra.files.length,
      wages: w.role === "owner" ? (c.data.staff ?? []).map((name) => ({ name, wage: 200000 })) : [], unmatched: false };
    return json({ ok: true, role: w.role, status: c.status, updated: c.updated, data: cFor(w, c.data), ...c.extra, extra,
      site: site ? { id: site.id, title: site.title, status: site.status } : null, canMakeSite: canAt(ac, "site.edit", { company: "dada", branch: "dada-main", team: null, owner: null }),
      requests: lead ? c.extra.requests.map((r) => ({ ...r, signer: null })) : c.extra.requests,
      idvLog: lead ? [] : c.extra.idvLog, changes: lead ? [] : c.extra.changes, papers: w.role === "owner" ? c.extra.papers : [] });
  }
  if (parts[1] === "q") {
    const q = d.quotes.find((x) => x.id === parts[2]);
    if (!q || !seeQ(q)) return json({ error: "찾을 수 없어요. 지워졌거나 볼 권한이 없을 수 있어요." }, 404);
    const pii = ac.root || hasAny(ac, "cust.pii");
    return json({ ok: true, updated: q.updated, data: pii ? q.data : { ...q.data, quote: { ...q.data.quote, phone: undefined, custEmail: undefined, custRegno: undefined } } });
  }
  return json({ error: "찾을 수 없어요." }, 404);
}

function partners(parts: string[], method: string, b: Record<string, unknown>, u: URL): Response {
  const d = db!;
  const now = new Date().toISOString();
  const log = (id: string, ev: string) => (d.log[id] = [...(d.log[id] ?? []), { at: now, ev }]);
  const find = (id: unknown) => d.ptn.data.find((p) => p.id === id);
  // 업체 견적 기준(실제 DB oa_ptn_qrule_get·save와 같은 권한: 보기 ptn.view, 고치기 ptn.edit)
  if (parts[2] === "quote-rule") {
    const ac = demoActor();
    const home = { company: "dada", branch: null, team: null, owner: null };
    const p = find(parts[1]);
    if (!p) return json({ error: "업체를 찾을 수 없어요." }, 404);
    if (!canAt(ac, "ptn.view", home)) return json({ error: "이 일을 할 권한이 없어요.", code: "NO_PERM" }, 403);
    const cur = d.qrules[p.id];
    if (method === "GET") return json({ ok: true, rule: cur?.rule ?? {}, updatedAt: cur?.updatedAt ?? null, updatedBy: cur?.updatedBy ?? null, canEdit: canAt(ac, "ptn.edit", home) });
    if (method === "PUT") {
      if (!canAt(ac, "ptn.edit", home)) return json({ error: "이 일을 할 권한이 없어요.", code: "NO_PERM" }, 403);
      const c = cleanRule(b.rule);
      if (!c.ok) return json({ error: c.error }, 400);
      if (ruleIsEmpty(c.rule)) delete d.qrules[p.id];
      else d.qrules[p.id] = { rule: c.rule, updatedAt: new Date().toISOString(), updatedBy: ac.name };
      return json({ ok: true, rule: c.rule });
    }
  }
  // 업체 월 정산 '이 달 일감'(실제: oa_ptn_month_lines). 예시 일정 일감은 건별 기록이 없어 달마다 한 줄로 모아 보여 준다
  if (parts[2] === "month" && method === "GET") {
    const ac = demoActor();
    if (!canAt(ac, "ptn.view", { company: "dada", branch: null, team: null, owner: null })) return json({ error: "이 일을 할 권한이 없어요.", code: "NO_PERM" }, 403);
    const p = d.ptn.data.find((x) => x.id === parts[1]);
    const m = u.searchParams.get("m") ?? "";
    if (!p || !/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) return json({ error: "찾을 수 없어요." }, 404);
    const ev = (p.months ?? []).find((x) => x.month === m);
    const lines: { src: "contract" | "event"; cid: string | null; date: string; title: string; amount: number; vat: string | null; paid: boolean; maybeSame: boolean }[] = [];
    if (ev?.count) lines.push({ src: "event", cid: null, date: "", title: `일정 일감 ${ev.count}건 (예시)`, amount: ev.amount, vat: "excl", paid: false, maybeSame: false });
    for (const [cid, l] of Object.entries(d.doclinks)) {
      const c = d.contracts.find((x) => x.id === cid && x.status === "signed");
      if (!c || l.partnerId !== p.id || (c.data.work?.start || c.data.date || "").slice(0, 7) !== m) continue;
      lines.push({ src: "contract", cid, date: (c.data.work?.start || c.data.date || "").slice(0, 10), title: c.data.work?.name || c.data.title || "", amount: cJob(c), vat: c.data.vat === "incl" ? "incl" : "excl", paid: false, maybeSame: false });
    }
    for (const x of lines) x.maybeSame = lines.some((y) => y.src !== x.src && y.amount === x.amount);
    return json({ ok: true, items: lines.sort((a, z) => a.date.localeCompare(z.date)) });
  }
  // 이 업체와 이은 계약서(실제: oa_ptn_doc_jobs, 업체 보기 권한)
  if (parts[2] === "docs" && method === "GET") {
    const ac = demoActor();
    if (!canAt(ac, "ptn.view", { company: "dada", branch: null, team: null, owner: null })) return json({ error: "이 일을 할 권한이 없어요.", code: "NO_PERM" }, 403);
    return json({ ok: true, items: Object.entries(d.doclinks).filter(([, l]) => l.partnerId === parts[1]).map(([cid, l]) => {
      const c = d.contracts.find((x) => x.id === cid);
      return c ? { id: c.id, no: c.data.no, title: c.data.work?.name || c.data.title || c.data.site?.addr || "", month: (c.data.work?.start || c.data.date || "").slice(0, 7), status: c.status, base: cJob(c), fromQuote: Boolean(l.quoteId) } : null;
    }).filter(Boolean) });
  }
  if (!parts[1] && method === "GET")
    return json({ list: withDocJobs(d), jobs: [{ id: "jDemo00001", org_id: "pDemoJob03", org_name: "예시 시험 일감업체", org_is_test: true, org_kind: "jobgiver", status: "requested", data: { title: "예시 상가 원상복구", addr: "예시 강남구", kind: "store", type: "store", py: 20 }, contract_id: null, fieldlog_id: null, owner_note: null, quote_total: null, created_at: now, contract: null },
      // 업체 화면에서 맡겨 상담으로 들어간 요청(예시 상담 '예시 고객I'와 이어짐)
      { id: "jDemo00002", org_id: "pDemoJob01", org_name: "예시 일감업체 가", org_is_test: false, org_kind: "jobgiver", status: "requested", data: { title: "예시 권선동 아파트 32평", addr: "예시 수원 권선구 권선동", kind: "home", type: "apartment", py: 32, elevator: true }, contract_id: null, fieldlog_id: null, owner_note: null, quote_total: null, created_at: now, contract: null,
        lead: { id: "LDemo0009xxxxxxxxxxxxxx", status: "contacted", assigned: true } }] });
  if (!parts[1] && method === "POST") {
    const p = b.id ? find(b.id) : null;
    if (b.id && !p) return json({ error: "NOT_FOUND" }, 400);
    if (!p) {
      const kind = b.kind as PtnKind;
      if (!KIND_LABEL[kind]) return json({ error: "BAD_KIND" }, 400);
      if (!String(b.name ?? "").trim()) return json({ error: "BAD_NAME" }, 400);
      const id = `pDemo${Date.now()}`;
      d.ptn.data.push({ id, kind, kindLabel: KIND_LABEL[kind], name: String(b.name).trim(), aliases: [], bizno: null, rep: null, phone: String(b.phone ?? "") || null, email: null, settle: demoKinds[kind], status: "invited", joined_at: null, test: b.test === true, memo: null, join: null, jobs: 0, jobs_amount: 0, users: [], open_jobs: 0, stmts: null });
      d.ptn.found = d.ptn.found.filter((f) => f.co !== String(b.name).trim());
      log(id, "partner.create");
      return json({ ok: true, id });
    }
    Object.assign(p, Object.fromEntries(Object.entries(b).filter(([k]) => ["kind", "name", "aliases", "phone", "memo", "status", "settle"].includes(k))));
    if (Array.isArray(b.aliases)) d.ptn.found = d.ptn.found.filter((f) => !(b.aliases as string[]).includes(f.co));
    log(p.id, "partner.update");
    return json({ ok: true, id: p.id });
  }
  if (parts[1] === "invite") {
    const p = find(b.id);
    if (!p) return json({ error: "NOT_FOUND" }, 400);
    if (!p.test && !d.ptn.idv_live) return json({ error: "IDV_TEST_MODE" }, 400);
    p.join = { token: "demo", status: "pending", signed_at: null, expires_at: now, views: 0, idv: false, biz: null };
    log(p.id, "join.invite");
    return json({ ok: true, url: `${PARTNER_SITE}/pj/?t=DEMO-예시라-열리지-않아요` });
  }
  if (parts[1] === "statement") {
    const p = find(b.id);
    if (!p) return json({ error: "NOT_FOUND" }, 400);
    if (p.join?.status !== "signed") return json({ error: "NOT_JOINED" }, 400);
    const lines = (Array.isArray(b.lines) ? b.lines : []) as { amount: number }[];
    const amount = lines.reduce((a, x) => a + x.amount, 0);
    p.stmts = { count: (p.stmts?.count ?? 0) + 1, waiting: 1, objected: 0, last_month: String(b.month) };
    const calc = Math.round((amount * (p.settle.rate ?? 0)) / 100);
    p.stmt_months = { ...(p.stmt_months ?? {}), [String(b.month)]: { status: "sent", due_at: new Date(Date.now() + 7 * 864e5).toISOString(), deemed: false, token: "demo", calc, amount, answered_at: null } };
    log(p.id, "stmt.make");
    return json({ ok: true, url: `${PARTNER_SITE}/ps/?t=DEMO-예시라-열리지-않아요`, totals: { count: lines.length, amount, calc: Math.round((amount * (p.settle.rate ?? 0)) / 100) }, objectDays: p.settle.objectDays ?? 7 });
  }
  if (parts[1] === "evidence") {
    const p = find(u.searchParams.get("id"));
    if (!p) return json({ error: "NOT_FOUND" }, 400);
    const signed = p.join?.status === "signed";
    return json({
      ok: true, partner: p,
      joins: signed ? [{ status: "signed", signer: "예시 대표", signed_at: p.join!.signed_at, doc_hash: "예시-문서-고유값", snapshot: { settle: p.settle }, consents: { terms_ver: "ptn-1.0", bizchk: { b_no: "000-00-00000", status: "계속사업자", at: p.join!.signed_at }, idv: { name: "예시 대표", at: p.join!.signed_at, test: true } } }] : [],
      statements: p.stmts?.count ? [{ month: p.stmts.last_month, status: "sent", due_at: now, deemed: false, answer: null, totals: { amount: 1500000, calc: 150000 } }] : [],
      log: [{ at: p.joined_at ?? now, ev: "partner.create" }, ...(d.log[p.id] ?? [])],
      users: (p.users ?? []).map((x) => ({ login: x.login, name: x.name, active: x.active, created_at: now })),
    });
  }
  if (parts[1] === "jobs" && method === "PATCH") return json({ ok: true });
  if (parts[1] === "jobs" && parts[3] === "lead" && method === "POST") return json({ ok: true, lead: "LDemo0009xxxxxxxxxxxxxx", existed: true });
  if (parts[1] === "pick" && method === "GET")
    return json({
      contracts: [
        { id: "cDemo1", no: "D-예시-001", title: "예시 상가 원상복구", who: "예시 고객", addr: "예시 강남구", date: today(), status: "signed" },
        { id: "cDemo2", no: "D-예시-002", title: "예시 아파트 철거", who: "예시 손님", addr: "예시 송파구", date: today(), status: "draft" },
      ],
      sites: d.sites.slice(0, 5).map((x) => ({ id: x.id, title: x.title, customer: x.customer, startDate: x.startDate, status: x.status, contractNo: "" })),
      errors: [],
    });
  if (parts[1] === "paid" && method === "POST") {
    const p = find(b.id);
    const sm = p?.stmt_months?.[String(b.month)];
    if (!p || !sm) return json({ error: "NO_STMT" }, 400);
    sm.paid = { on: String(b.on), amount: Number(b.amount), memo: String(b.memo ?? ""), at: now };
    log(p.id, "stmt.paid");
    return json({ ok: true });
  }
  if (parts[1] === "users" && method === "POST") {
    const p = find(b.org_id);
    if (!p) return json({ error: "NOT_FOUND" }, 400);
    if (p.kind !== "jobgiver" && p.kind !== "client") return json({ error: "NO_PORTAL" }, 400);
    if (b.id) { const x = p.users?.find((y) => y.id === b.id); if (x) x.active = b.active !== false; return json({ ok: true }); }
    if (!/^[a-z0-9][a-z0-9_.-]{2,19}$/.test(String(b.login ?? ""))) return json({ error: "BAD_LOGIN" }, 400);
    if (String(b.pass ?? "").length < 8) return json({ error: "WEAK_PASS" }, 400);
    p.users = [...(p.users ?? []), { id: `u${Date.now()}`, login: String(b.login), name: String(b.name ?? ""), active: true, last_login: null, locked: false }];
    log(p.id, "account.create");
    return json({ ok: true });
  }
  return json({ error: "예시 화면이라 저장되지 않아요." }, 400);
}

function install() {
  if (db || typeof window === "undefined") return;
  // 예시 업체 견적 기준: 일감 주는 업체(평당 단가 낮춤, 진입비 없음), 고객사(할인 10%)
  db = { biz: { name: "다다철거", rep: "예시대표", bizno: "000-00-00000", phone: "010-0000-0000", addr: "예시시 예시로 1", kakao: "예시카톡", stamp: "" }, doclinks: { CDemo0003: { partnerId: "pDemoJob01", by: "사장님", at: new Date(Date.now() - 86400000 * 12).toISOString() } }, qrules: {
    pDemoJob01: { rule: { prices: { aptFull: 65000, waste25: 580000 }, entry: "waive", note: "협력 업체 단가 적용" }, updatedAt: new Date(Date.now() - 86400000 * 3).toISOString(), updatedBy: "사장님" },
    pDemoCli01: { rule: { discountPct: 10, roundDown: true, note: "고객사 할인 10% 적용" }, updatedAt: new Date(Date.now() - 86400000 * 9).toISOString(), updatedBy: "김예시" },
  }, leads: demoLeads(), sites: demoSites(), ptn: demoPartners(), log: {}, org: demoOrg(), sales: demoSales(), contracts: demoContracts(), quotes: demoQuotes() };
  // 계약된 예시 상담(고객E) ↔ 예시 동탄 현장 연결
  const won = db.leads.find((l) => l.status === "won");
  if (won && db.sites[0]) won.siteId = db.sites[0].id;
  const orig = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const u = new URL(url, window.location.origin);
    if (u.origin !== window.location.origin || !u.pathname.startsWith("/api/admin")) return orig(input, init);
    let body: unknown = null;
    try {
      body = typeof init?.body === "string" ? JSON.parse(init.body) : null;
    } catch {
      body = null;
    }
    await new Promise((r) => setTimeout(r, 150));
    return handle(u, (init?.method ?? "GET").toUpperCase(), body);
  };
}

export default function DemoShell({ path, siteData }: { path: string[]; siteData?: SiteData }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    install();
    // 화면 부품의 '/admin/...' 링크를 예시 주소로 돌린다(진짜 관리자 화면으로 나가지 않게).
    const onClick = (e: MouseEvent) => {
      // '옆에 열기' 단추는 그 단추가 처리
      if ((e.target as HTMLElement | null)?.closest?.("[data-side]")) return;
      const a = (e.target as HTMLElement | null)?.closest?.("a");
      const href = a?.getAttribute("href") ?? "";
      if (!href.startsWith("/admin") || href.startsWith(BASE)) return;
      e.preventDefault();
      e.stopPropagation();
      router.push(BASE + href.slice("/admin".length));
    };
    window.addEventListener("click", onClick, true);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReady(true);
    return () => window.removeEventListener("click", onClick, true);
  }, [router]);

  const asActor = ready ? demoActor() : ({ root: true, id: "p-root", name: "사장님" } as Actor);
  const adminPath = "/admin" + (path.length ? `/${path.join("/")}` : "");
  const demoTabs = asActor.root ? MAIN_TABS.map((t) => t.href).filter((h) => h !== "/admin/sales") : allowedTabs(asActor);
  const demoMenus = menuEntries([...demoTabs, ...(allowed(asActor, routePerm("/admin/sales")) ? ["/admin/sales"] : [])], MORE_GROUPS.map((g) => ({ ...g, links: g.links.filter((l) => allowed(asActor, l.perm ?? routePerm(l.href))) })).filter((g) => g.links.length));
  const [a, b] = path;
  let screen: React.ReactNode = null;
  if (ready && db) {
    if (!a) screen = <AdminToday />;
    else if (a === "leads" && !b) screen = <LeadsInbox base={BASE} />;
    else if (a === "leads" && b) {
      const l = db.leads.find((x) => x.id === b && seeLead(asActor, x));
      screen = l ? <LeadDetail key={b} initial={maskL(asActor, l)} canEdit={editLead(asActor, l)} canAssign={asActor.root} canDelete={canAt(asActor, "inq.approve", leadCtxOf(l))} /> : <AdminNotFound />;
    } else if (a === "sites" && !b) {
      const addSite = canAt(asActor, "site.edit", { company: "dada", branch: "dada-main", team: null, owner: null });
      screen = <SitesList canAdd={addSite} crew={addSite ? null : myCrewName(asActor)} linked={!asActor.root && Boolean(asActor.appName)} />;
    }
    else if (a === "sites" && b) {
      const s = db.sites.find((x) => x.id === b);
      screen = s ? <FieldLogEditor key={b} initial={s} canTeam={canAt(asActor, "site.edit", { company: "dada", branch: "dada-main", team: null, owner: null })} crew={canAt(asActor, "site.edit", { company: "dada", branch: "dada-main", team: null, owner: null }) ? null : myCrewName(asActor)}
        lead={(() => { const l = db.leads.find((x) => x.siteId === s.id && seeLead(asActor, x)); return l ? { id: l.id, area: l.area, phone: seePii(asActor, l) ? l.phone : "" } : null; })()} /> : <AdminNotFound />;
    } else if (a === "schedule") screen = <ScheduleView logs={db.sites.map(summary)} today={today()} start={scheduleStart(sp.get("from"), today())} visits={hasAny(asActor, "inq.view") ? db.leads.filter((l) => l.status === "visit" && l.visitAt && seeLead(asActor, l)).map((l) => ({ id: l.id, area: l.area, name: l.name, visitAt: l.visitAt as string })) : []} crew={canAt(asActor, "site.edit", { company: "dada", branch: "dada-main", team: null, owner: null }) ? null : myCrewName(asActor)}
      contracts={asActor.root || appRoleOf(asActor) === "manager" ? db.contracts.filter((c) => c.status === "signed" && !c.data.done && c.data.work?.start && c.data.no && !db?.sites.some((x) => x.contractNo === c.data.no)).map((c) => ({ id: c.id, no: c.data.no as string, title: c.data.title || c.data.client?.name || "계약서", start: c.data.work?.start as string })) : []} />;
    else if (a === "more") {
      const ac = demoActor();
      const groups = MORE_GROUPS.map((g) => ({ ...g, links: g.links.filter((l) => allowed(ac, l.perm ?? routePerm(l.href))) })).filter((g) => g.links.length);
      screen = <AdminMore groups={groups} root={ac.root} name={ac.name} />;
    }
    else if (a === "partners" && b) screen = <PartnerDetail key={b} id={b} base={BASE} />;
    else if (a === "sales" && b) screen = <SalesDetail key={b} id={b} base={BASE} />;
    else if (a === "sales") screen = <SalesList base={BASE} />;
    else if (a === "approvals") screen = <ApprovalsInbox base={BASE} />;
    else if (a === "docs" && b === "c" && path[2] === "new") screen = <ContractEditor key={`cnew-${sp.get("quote") ?? ""}`} />;
    else if (a === "docs" && b === "c" && path[2] && path[3] === "edit") screen = <ContractEditor key={`ce-${path[2]}`} id={path[2]} />;
    else if (a === "docs" && b === "c" && path[2]) screen = <ContractView key={path[2]} id={path[2]} />;
    else if (a === "docs" && b === "q" && path[2] === "new") screen = <QuoteEditor key="qnew" />;
    else if (a === "docs" && b === "q" && path[2] && path[3] === "edit") screen = <QuoteEditor key={`qe-${path[2]}`} id={path[2]} />;
    else if (a === "docs" && b === "q" && path[2]) screen = <QuoteView key={path[2]} id={path[2]} />;
    else if (a === "docs") screen = <DocsList />;
    else if (a === "staff" && b) screen = <StaffPerson key={b} id={b} base={BASE} />;
    else if (a === "staff") screen = <StaffAdmin base={BASE} />;
    else if (a === "partners") screen = <PartnersAdmin base={BASE} />;
    else if (a === "site" && siteData) screen = <AdminDashboard initialData={siteData} />;
    else if (a === "account") screen = <Account base={BASE} />;
    else screen = <div className="mx-auto max-w-2xl px-4 pt-5"><Empty title="예시에 없는 화면이에요" text="실제 관리 화면에서는 그대로 열려요." /></div>;
  }
  return (
    <div className="admin-page min-h-screen bg-[#f2f4f6]">
      {/* eslint-disable-next-line @next/next/no-css-tags */}
      <link rel="stylesheet" href="/fonts/pretendard/pretendardvariable-dynamic-subset.css" precedence="default" />
      <p className="demo-chrome bg-[#e85c2c] px-4 py-2 text-center text-sm font-bold text-white">예시 화면이에요 · 가짜 데이터라 눌러도 저장되지 않아요</p>
      <DemoAsBar />
      <AdminNav path={adminPath} tabs={ready ? (asActor.root ? undefined : allowedTabs(asActor)) : undefined} staffName={ready && !asActor.root ? asActor.name : undefined} menus={demoMenus} who={ready ? `demo-${asActor.id}` : undefined} />
      {screen ?? <p className="mx-auto max-w-2xl px-4 py-6 text-sm text-slate-500">불러오는 중...</p>}
    </div>
  );
}

/** 예시 화면에서 보는 사람 바꾸기 */
function DemoAsBar() {
  const [cur, setCur] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCur(demoAs().key);
  }, []);
  return (
    <nav aria-label="보는 사람" className="demo-chrome flex items-center gap-1.5 overflow-x-auto bg-white px-3 py-2 text-[13px]">
      <span className="shrink-0 text-slate-500">보는 사람</span>
      {DEMO_AS.map((x) => (
        <a key={x.key} href={`?as=${x.key}`} className={`shrink-0 rounded-full px-3 py-1 font-semibold ${cur === x.key ? "bg-[#23392f] text-white" : "bg-slate-100 text-slate-600"}`}>{x.label}</a>
      ))}
    </nav>
  );
}
