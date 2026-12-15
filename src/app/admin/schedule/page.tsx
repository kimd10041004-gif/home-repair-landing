import type { Metadata } from "next";
import { kstDayKey, listFieldLogs, type FieldLogSummary } from "@/lib/fieldLog";
import ScheduleView, { scheduleStart, type ScheduleContract, type ScheduleVisit } from "./ScheduleView";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { visibleLeads } from "@/lib/leadAccess";
import { currentActor } from "@/lib/actor";
import { maskSite, siteCtx } from "@/lib/siteAccess";
import { appRoleOf, canAt, DEFAULT_BRANCH, DEFAULT_COMPANY, myCrewName, ROOT_ACTOR } from "@/lib/orgShared";

export const metadata: Metadata = { title: "일정", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const from = (await searchParams).from;
  let logs: FieldLogSummary[] = [];
  let failed = false;
  const a = (await currentActor()) ?? ROOT_ACTOR;
  // 팀장(회사 전체 현장을 고치지 못하는 사람)은 내 현장을 먼저
  const crew = canAt(a, "site.edit", { company: DEFAULT_COMPANY, branch: DEFAULT_BRANCH, team: null, owner: null }) ? null : myCrewName(a);
  // 상담 방문 약속: 상담을 볼 수 있는 사람에게만(볼 수 있는 상담만, 이름은 연락처 권한대로)
  let visits: ScheduleVisit[] = [];
  if (a.root || canAt(a, "inq.view", { company: DEFAULT_COMPANY, branch: DEFAULT_BRANCH, team: null, owner: a.id })) {
    visits = (await visibleLeads(a).catch(() => [])).filter((l) => l.status === "visit" && l.visitAt).map((l) => ({ id: l.id, area: l.area, name: l.name, visitAt: l.visitAt as string }));
  }
  try {
    logs = (await listFieldLogs()).filter((l) => canAt(a, "sched.view", siteCtx(l))).map((l) => maskSite(a, l));
  } catch {
    failed = true;
  }
  // 서명 끝났는데 현장 일지가 없는 계약서(사장님·실장): 일정에 안 잡혀 놓치기 쉬워 공사 시작일에 함께 보여 준다
  let contracts: ScheduleContract[] = [];
  if (a.root || appRoleOf(a) === "manager") {
    const r = await orgRpc("oa_doc_list", { p_actor: actorArg(a) }).catch(() => null);
    const withSite = new Set(logs.map((l) => l.contractNo).filter(Boolean));
    contracts = ((r?.contracts as Record<string, unknown>[] | undefined) ?? [])
      .filter((c) => c.status === "signed" && !c.done && typeof c.start === "string" && /^\d{4}-\d{2}-\d{2}$/.test(c.start) && c.no && !withSite.has(String(c.no)))
      .map((c) => ({ id: String(c.id), no: String(c.no), title: String(c.title || c.client || "계약서"), start: String(c.start) }));
  }
  const today = kstDayKey(new Date().toISOString());
  return <ScheduleView logs={logs} today={today} start={scheduleStart(typeof from === "string" ? from : null, today)} failed={failed} crew={crew} visits={visits} contracts={contracts} />;
}
