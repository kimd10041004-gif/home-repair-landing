import type { Metadata } from "next";
import { kstDayKey, listFieldLogs, type FieldLogSummary } from "@/lib/fieldLog";
import ScheduleView from "./ScheduleView";
import { currentActor } from "@/lib/actor";
import { maskSite, siteCtx } from "@/lib/siteAccess";
import { canAt, DEFAULT_BRANCH, DEFAULT_COMPANY, myCrewName, ROOT_ACTOR } from "@/lib/orgShared";

export const metadata: Metadata = { title: "일정", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SchedulePage() {
  let logs: FieldLogSummary[] = [];
  let failed = false;
  const a = (await currentActor()) ?? ROOT_ACTOR;
  // 팀장(회사 전체 현장을 고치지 못하는 사람)은 내 현장을 먼저
  const crew = canAt(a, "site.edit", { company: DEFAULT_COMPANY, branch: DEFAULT_BRANCH, team: null, owner: null }) ? null : myCrewName(a);
  try {
    logs = (await listFieldLogs()).filter((l) => canAt(a, "sched.view", siteCtx(l))).map((l) => maskSite(a, l));
  } catch {
    failed = true;
  }
  return <ScheduleView logs={logs} today={kstDayKey(new Date().toISOString())} failed={failed} crew={crew} />;
}
