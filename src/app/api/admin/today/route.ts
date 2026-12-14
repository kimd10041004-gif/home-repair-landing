import { NextResponse } from "next/server";
import { listLeads } from "@/lib/leads";
import { listFieldLogs } from "@/lib/fieldLog";
import { partnerAdminRpc } from "@/lib/partnerApi";
import { ptnTodoHref, ptnTodos, type PtnList } from "@/lib/ptnShared";
import type { TodayData, TodayJob, TodayPtn } from "@/lib/todayShared";

// 관리자 홈 '오늘' 화면에 필요한 것을 한 번에 모은다. 인증은 middleware.ts가 처리한다.
// 한 곳이 실패해도 나머지는 보여 준다(실패한 곳은 errors에 이름을 남긴다).
export async function GET() {
  const errors: string[] = [];
  const [leads, sites, jobs, ptn] = await Promise.all([
    listLeads().catch((e) => {
      console.error("[api/admin/today] leads", e);
      errors.push("leads");
      return [];
    }),
    listFieldLogs().catch((e) => {
      console.error("[api/admin/today] sites", e);
      errors.push("sites");
      return [];
    }),
    partnerAdminRpc("pa_job_list", {}).then((r) => {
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
    partnerAdminRpc("pa_org_list", {}).then((r): TodayPtn[] => {
      if (!r.ok) {
        if (r.error !== "NOT_CONFIGURED") errors.push("partners");
        return [];
      }
      const list = { data: r.data ?? [], found: r.found ?? [], kinds: r.kinds ?? {}, idv_live: r.idv_live } as PtnList;
      return ptnTodos(list, []).map((t) => ({ id: t.id, tone: t.tone, title: t.title, detail: t.detail, href: ptnTodoHref(t) }));
    }),
  ]);
  const data: TodayData = {
    today: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date()),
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
    })),
    jobs,
    ptn,
    errors,
  };
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
