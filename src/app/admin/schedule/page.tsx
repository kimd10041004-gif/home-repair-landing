import type { Metadata } from "next";
import { kstDayKey, listFieldLogs, type FieldLogSummary } from "@/lib/fieldLog";
import ScheduleView from "./ScheduleView";
import { currentActor } from "@/lib/actor";
import { maskSite, siteCtx } from "@/lib/siteAccess";
import { canAt, ROOT_ACTOR } from "@/lib/orgShared";

export const metadata: Metadata = { title: "일정", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SchedulePage() {
  let logs: FieldLogSummary[] = [];
  let failed = false;
  try {
    const a = (await currentActor()) ?? ROOT_ACTOR;
    logs = (await listFieldLogs()).filter((l) => canAt(a, "sched.view", siteCtx(l))).map((l) => maskSite(a, l));
  } catch {
    failed = true;
  }
  return <ScheduleView logs={logs} today={kstDayKey(new Date().toISOString())} failed={failed} />;
}
