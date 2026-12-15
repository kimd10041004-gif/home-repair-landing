import { NextRequest, NextResponse } from "next/server";
import { actorOf } from "@/lib/actor";
import { canEditLead, canSeeLead, maskLead } from "@/lib/leadAccess";
import { canSeeSite, maskSite, siteCtx } from "@/lib/siteAccess";
import { appRoleOf, canAt, DEFAULT_BRANCH, DEFAULT_COMPANY, hasAny, myCrewName } from "@/lib/orgShared";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import type { TodaySales } from "@/lib/todayShared";
import { listLeads } from "@/lib/leads";
import { listFieldLogs } from "@/lib/fieldLog";
import { partnerAdminRpc } from "@/lib/partnerApi";
import { ptnTodoHref, ptnTodos, type PtnList } from "@/lib/ptnShared";
import { payOfSum, ymdKst, type ContractSum } from "@/lib/docsShared";
import { lastPartnerNote, type TodayData, type TodayDoc, type TodayJob, type TodayPtn } from "@/lib/todayShared";

// 관리자 홈 '오늘' 화면에 필요한 것을 한 번에 모은다. 인증은 middleware.ts가 처리한다.
// 한 곳이 실패해도 나머지는 보여 준다(실패한 곳은 errors에 이름을 남긴다).
// 직원은 권한이 닿는 것만: 상담(inq.view 범위), 현장(site.view 범위), 업체 일(ptn.view).
// 받을 날 지난 돈(계약서 앱 목록의 '연체'와 같은 계산)
function oweOf(c: ContractSum): TodayDoc["owe"] {
  const ps = payOfSum(c, ymdKst(Date.now()));
  const st = ps?.stages.find((x) => x.over);
  return ps && st && ps.over > 0 ? { over: ps.over, label: st.label, due: st.due, out: ps.out } : undefined;
}

export async function GET(req: NextRequest) {
  const a = await actorOf(req);
  if (!a) return NextResponse.json({ error: "다시 로그인해 주세요." }, { status: 401 });
  const seeLeads = hasAny(a, "inq.view");
  const seeSites = hasAny(a, "site.view");
  const seePtn = canAt(a, "ptn.view", { company: DEFAULT_COMPANY, branch: null, team: null, owner: null });
  const seeSales = hasAny(a, "sales.view");
  const seeSched = hasAny(a, "sched.view");
  const home = { company: DEFAULT_COMPANY, branch: DEFAULT_BRANCH, team: null, owner: null };
  const errors: string[] = [];
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  // 상담은 한 번만 읽어 상담 할 일과 '업체 요청이 상담으로 이어졌는지'에 같이 쓴다
  const allLeads = seeLeads || seePtn ? listLeads() : Promise.resolve([]);
  void allLeads.catch(() => undefined);
  const [leads, sites, jobs0, ptn] = await Promise.all([
    // 오늘 할 일은 내가 손댈 수 있는 상담만(내가 넣었지만 남이 맡은 상담은 상담 목록·영업 화면에서 진행만 본다)
    (seeLeads ? allLeads : Promise.resolve([])).then((all) => all.filter((l) => canSeeLead(a, l) && canEditLead(a, l)).map((l) => maskLead(a, l))).catch((e) => {
      console.error("[api/admin/today] leads", e);
      errors.push("leads");
      return [];
    }),
    // 현장 일지 권한이 없어도 일정 권한이 있으면 오늘·내일 일정에는 보여 준다(상담 직원이 방문 날짜를 잡을 때)
    (seeSites || seeSched ? listFieldLogs() : Promise.resolve([])).then((all) => all
      .filter((l) => canSeeSite(a, l) || canAt(a, "sched.view", siteCtx(l)))
      .map((l) => ({ ...maskSite(a, l), schedOnly: !canSeeSite(a, l) }))).catch((e) => {
      console.error("[api/admin/today] sites", e);
      errors.push("sites");
      return [];
    }),
    (seePtn ? partnerAdminRpc("pa_job_list", {}) : Promise.resolve({ ok: true, data: [] } as Record<string, unknown>)).then((r) => {
      if (!r.ok) {
        if (r.error !== "NOT_CONFIGURED") errors.push("jobs");
        return [] as TodayJob[];
      }
      const rows = Array.isArray(r.data) ? (r.data as Record<string, unknown>[]) : [];
      return rows
        .filter((j) => !j.org_is_test)
        .map((j) => {
          const d = (j.data ?? {}) as Record<string, unknown>;
          return { id: String(j.id), org: String(j.org_name ?? ""), status: String(j.status ?? ""), title: String(d.title ?? ""), addr: String(d.addr ?? ""), createdAt: String(j.created_at ?? "") };
        });
    }),
    // 업체 할 일: 견적 요청은 위 jobs가 이미 보여 주므로 여기선 업체별 다음 할 일만 넣는다.
    (seePtn ? partnerAdminRpc("pa_org_list", {}) : Promise.resolve({ ok: true, data: [] } as Record<string, unknown>)).then((r): TodayPtn[] => {
      if (!r.ok) {
        if (r.error !== "NOT_CONFIGURED") errors.push("partners");
        return [];
      }
      const list = { data: r.data ?? [], found: r.found ?? [], kinds: r.kinds ?? {}, idv_live: r.idv_live } as PtnList;
      return ptnTodos(list, []).map((t) => ({ id: t.id, tone: t.tone, title: t.title, detail: t.detail, href: ptnTodoHref(t) }));
    }),
  ]);
  // 업체 화면에서 맡겨 상담으로 들어간 요청은 상담 할 일(새 문의)로 보이므로 업체 견적 요청에서는 빼기
  const linked = new Set((await allLeads.catch(() => [])).filter((l) => l.partnerJob).map((l) => l.partnerJob as string));
  const jobs = jobs0.filter((j) => !linked.has(j.id));
  // 영업: 오늘까지 연락할 곳(연락 거절·거래 시작·거절 빼고). 승인: 내가 승인할 것, 내 요청 중 기다리는 것.
  // 팀장 이름 연결: 직원을 고칠 수 있는 사람에게만(연결 안 된 현장 직원이 있으면 할 일 한 줄)
  const seeLink = a.root || hasAny(a, "staff.edit");
  // 계약서 할 일(서명 요청·서명 기다림·현장 일지·본인인증)은 계약서를 고치는 사람(사장님·실장)에게만
  const seeDocs = a.root || appRoleOf(a) === "manager";
  // 업체 고치는 사람에게: 견적서에서 업체를 골랐는데 계약서를 안 이은 것, 같은 달 일정에도 적혀 두 번 셀 수 있는 것
  const editPtn = canAt(a, "ptn.edit", { company: DEFAULT_COMPANY, branch: null, team: null, owner: null });
  const [sales, appr, roster, docList, ptnDoc] = await Promise.all([
    seeSales ? orgRpc("oa_sales_list", { p_actor: actorArg(a), p_filter: {} }) : Promise.resolve({ ok: true, items: [] }),
    orgRpc("oa_approval_list", { p_actor: actorArg(a), p_filter: { open: true } }),
    seeLink ? orgRpc("oa_app_roster", { p_actor: actorArg(a) }) : Promise.resolve({ ok: true, roster: [], unlinked: [] }),
    seeDocs ? orgRpc("oa_doc_list", { p_actor: actorArg(a) }) : Promise.resolve({ ok: true, contracts: [] } as Record<string, unknown>),
    editPtn ? orgRpc("oa_ptn_doc_todo", { p_actor: actorArg(a) }).catch(() => ({ ok: false } as Record<string, unknown>)) : Promise.resolve({ ok: true, items: [] } as Record<string, unknown>),
  ]);
  const ptnDocTodo: TodayPtn[] = ((ptnDoc.items as Record<string, unknown>[] | undefined) ?? []).map((x) => {
    const month = String(x.month ?? "");
    const mText = /^\d{4}-\d{2}$/.test(month) ? `${Number(month.slice(5))}월` : "";
    return x.kind === "link"
      ? { id: `doclink-${x.cid}`, tone: "normal" as const, title: `${x.name} 일감 잇기`, detail: `${x.title || x.no || "계약서"} · 견적서에서 이 업체를 골랐어요. 이으면 ${mText ? `${mText} ` : ""}정산에 들어가요`, href: `/admin/docs/c/${x.cid}` }
      : { id: `docdup-${x.partnerId}-${month}`, tone: "info" as const, title: `${x.name} ${mText} 일감 확인`, detail: `계약서 ${x.contracts}건과 일정 일감 ${x.events}건이 함께 있어요. 같은 일이면 한쪽만 남겨 주세요`, href: `/admin/partners/${x.partnerId}?do=statement&m=${month}` };
  });
  if (seeDocs && !docList.ok && docList.error !== "NOT_CONFIGURED") errors.push("docs");
  const docs: TodayDoc[] = ((docList.contracts as Record<string, unknown>[] | undefined) ?? []).filter((c) => c.status !== "void").slice(0, 200).map((c) => ({
    id: String(c.id), no: String(c.no ?? ""), title: String(c.title ?? ""), client: String(c.client ?? ""), status: String(c.status ?? ""),
    updated: typeof c.updated === "number" ? c.updated : undefined, signedAt: typeof c.signedAt === "number" ? c.signedAt : undefined,
    start: typeof c.start === "string" ? c.start : undefined, done: Boolean(c.done),
    req: c.req && typeof c.req === "object" ? (c.req as TodayDoc["req"]) : null, idvAlert: typeof c.idvAlert === "number" ? c.idvAlert : undefined,
    owe: oweOf(c as ContractSum),
  }));
  const rosterFree = ((roster.roster as { linked: unknown }[]) ?? []).filter((r) => !r.linked).length;
  const appLink = roster.ok && rosterFree ? ((roster.unlinked as { id: string; name: string }[]) ?? []) : [];
  const addSite = canAt(a, "site.edit", { ...home });
  if (seeSales && !sales.ok) errors.push("sales");
  const salesDue: TodaySales[] = ((sales.items as (TodaySales & { dnc: boolean; piiHidden?: boolean })[]) ?? [])
    .filter((x) => !x.dnc && x.next_at && x.next_at <= today && !["won", "refused", "paused"].includes(x.status))
    .map((x) => ({ id: x.id, name: x.name, next_at: x.next_at, status: x.status, kind: x.kind, phone: x.piiHidden ? "" : x.phone ?? "", region: x.region ?? "", touches: Number(x.touches) || 0 }));
  const items = (appr.items as { canDecide: boolean; mine: boolean; status: string }[]) ?? [];
  const data: TodayData = {
    today,
    leads: leads.map((l) => ({
      id: l.id,
      area: l.area,
      name: l.name,
      phone: l.phone,
      status: l.status,
      source: l.source ?? "web",
      createdAt: l.createdAt,
      updatedAt: l.updatedAt,
      wantDate: l.wantDate,
      total: l.quote?.total ?? 0,
      type: l.quote?.type ?? "",
      siteId: l.siteId,
      ...(l.fromSales?.name ? { fromSales: l.fromSales.name } : {}),
      ...(l.assignee ? { assignee: l.assignee } : {}),
      ...(lastPartnerNote(l.log) ? { partnerNote: lastPartnerNote(l.log) } : {}),
      ...(l.partnerContact?.phone ? { partnerPhone: l.partnerContact.phone } : {}),
      ...(l.visitAt && l.status === "visit" ? { visitAt: l.visitAt } : {}),
      ...(l.nextAt && l.status !== "won" && l.status !== "lost" ? { nextAt: l.nextAt } : {}),
    })),
    sites: sites.map((s) => ({
      id: s.id,
      title: s.title,
      customer: s.customer,
      status: s.status,
      startDate: s.startDate,
      endDate: s.endDate,
      completedAt: s.completedAt,
      crewName: s.crewName ?? "",
      done: (s.checklist ?? []).filter((c) => c.done).length,
      total: (s.checklist ?? []).length,
      plan: s.plan ?? [],
      ...(s.contractNo ? { contractNo: s.contractNo } : {}),
      ...(s.schedOnly ? { schedOnly: true } : {}),
    })),
    jobs,
    ptn: [...ptnDocTodo, ...ptn],
    ...(seeDocs ? { docs } : {}),
    errors,
    me: {
      id: a.id,
      root: a.root,
      name: a.name,
      crew: myCrewName(a),
      linked: !a.root && Boolean(a.appName),
      leader: !a.root && seeSites && !addSite,
      can: {
        leads: seeLeads, addLead: hasAny(a, "inq.edit"), sites: seeSites, addSite, sched: seeSched,
        ptn: seePtn, sales: seeSales, addSales: hasAny(a, "sales.edit"), contractApp: a.root || appRoleOf(a) !== null, quote: a.root || hasAny(a, "quote.edit"),
      },
    },
    sales: salesDue,
    approvals: items.filter((x) => x.canDecide).length,
    myRequests: items.filter((x) => x.mine && x.status === "pending").length,
    appLink,
  };
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
