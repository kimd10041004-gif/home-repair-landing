import type { Metadata } from "next";
import Link from "next/link";
import { kstDayKey, listFieldLogs, shortDate, type FieldLogSummary } from "@/lib/fieldLog";

export const metadata: Metadata = { title: "일정", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const DAYS = 14;

function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T12:00:00+09:00`);
  d.setUTCDate(d.getUTCDate() + n);
  return kstDayKey(d.toISOString());
}

type Row = { log: FieldLogSummary; text: string };

/** 그날 할 일: 공사 계획에 그 날짜가 있으면 그 내용, 계획이 없으면 시작~완료 예정일 사이면 '공사 중' */
function rowsFor(day: string, logs: FieldLogSummary[]): Row[] {
  const out: Row[] = [];
  for (const log of logs) {
    if (log.status === "done") continue;
    const plan = log.plan ?? [];
    const planned = plan.filter((p) => p.date === day);
    if (planned.length) out.push({ log, text: planned.map((p) => p.text).join(" · ") });
    else if (!plan.length && log.startDate && log.startDate <= day && day <= (log.endDate || log.startDate)) out.push({ log, text: log.startDate === day ? "공사 시작" : "공사 중" });
  }
  return out;
}

export default async function SchedulePage() {
  let logs: FieldLogSummary[] = [];
  let failed = false;
  try {
    logs = await listFieldLogs();
  } catch {
    failed = true;
  }
  const today = kstDayKey(new Date().toISOString());
  const days = Array.from({ length: DAYS }, (_, i) => addDays(today, i));
  const overdue = logs.filter((l) => l.status !== "done" && l.endDate && l.endDate < today);
  const noCrew = logs.filter((l) => l.status !== "done" && !l.crewName);

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 pb-24 text-slate-900">
      <h1 className="text-2xl font-bold">일정</h1>
      <p className="mt-1 text-sm text-slate-500">오늘부터 2주. 현장 일지의 &lsquo;공사 계획&rsquo;과 시작·완료 예정일로 만들어집니다.</p>
      {failed && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">현장 목록을 불러오지 못했습니다. 잠시 후 새로고침해 주세요.</p>}

      {overdue.length > 0 && (
        <section className="mt-5 rounded-xl border border-amber-400 bg-amber-50 p-4">
          <h2 className="font-bold">완료 예정일이 지났는데 완료 처리 안 된 현장 ({overdue.length})</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {overdue.map((l) => <li key={l.id}><Link className="underline" href={`/admin/sites/${l.id}`}>{l.title}</Link> · 예정 {shortDate(l.endDate)}</li>)}
          </ul>
        </section>
      )}
      {noCrew.length > 0 && (
        <p className="mt-3 rounded-lg bg-slate-100 p-3 text-sm">팀장이 정해지지 않은 현장 {noCrew.length}곳: {noCrew.map((l) => l.title).join(", ")}</p>
      )}

      <ol className="mt-6 space-y-4">
        {days.map((day) => {
          const rows = rowsFor(day, logs);
          const isToday = day === today;
          return (
            <li key={day} className={`rounded-xl border p-4 ${isToday ? "border-[#23392f] bg-white" : "border-slate-200 bg-white"}`}>
              <div className="flex items-baseline justify-between">
                <h2 className={`font-bold ${isToday ? "text-[#23392f]" : ""}`}>{shortDate(day)}{isToday ? " · 오늘" : ""}</h2>
                <span className="text-xs text-slate-500">{rows.length ? `현장 ${rows.length}곳` : "일정 없음"}</span>
              </div>
              {rows.length > 0 && (
                <ul className="mt-2 divide-y divide-slate-100">
                  {rows.map(({ log, text }) => {
                    const ck = log.checklist ?? [];
                    return (
                      <li key={log.id}>
                        <Link href={`/admin/sites/${log.id}`} className="flex items-center gap-3 py-3">
                          <span className="flex-1">
                            <b className="block text-sm">{log.title}</b>
                            <span className="text-xs text-slate-500">{text}</span>
                          </span>
                          <span className="shrink-0 text-right text-xs">
                            <span className={`block font-semibold ${log.crewName ? "" : "text-amber-700"}`}>{log.crewName ? `${log.crewName} 팀장` : "팀장 미정"}</span>
                            <span className="text-slate-500">공정 {ck.filter((c) => c.done).length}/{ck.length}</span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
