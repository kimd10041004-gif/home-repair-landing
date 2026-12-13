import type { Metadata } from "next";
import { kstDayKey, listFieldLogs, type FieldLogSummary } from "@/lib/fieldLog";
import ScheduleView from "./ScheduleView";

export const metadata: Metadata = { title: "일정", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SchedulePage() {
  let logs: FieldLogSummary[] = [];
  let failed = false;
  try {
    logs = await listFieldLogs();
  } catch {
    failed = true;
  }
  return <ScheduleView logs={logs} today={kstDayKey(new Date().toISOString())} failed={failed} />;
}
