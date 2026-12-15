import { shortDate, type FieldLogSummary } from "@/lib/fieldLog";
import { siteTextOn } from "@/lib/todayShared";
import { crewHas } from "@/lib/orgShared";
import { isOffDay } from "@/lib/holidays";
import { Chip, Group, ListLayout, Notice, Page, PageHead, Row } from "../ds";

const DAYS = 14;

function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T12:00:00+09:00`);
  d.setUTCDate(d.getUTCDate() + n);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(d);
}

type DayRow = { log: FieldLogSummary; text: string };

/** 2주 일정 화면. 서버 페이지와 예시 화면이 같이 쓴다. */
// 서버 화면이라 ds의 함수(클라이언트 전용)는 부를 수 없어 여기 둔다: 2026-12-13 → 12/13
const crewText = (n: string) => (/팀장$/.test(n) ? n : `${n} 팀장`);
const md = (ymd: string) => (ymd ? `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}` : "");
const WD = ["일", "월", "화", "수", "목", "금", "토"];
const weekday = (ymd: string) => WD[new Date(`${ymd}T12:00:00+09:00`).getUTCDay()];

export type ScheduleVisit = { id: string; area: string; name: string; visitAt: string };
/** 서명 끝났는데 현장 일지가 아직 없는 계약서(공사 시작일) */
export type ScheduleContract = { id: string; no: string; title: string; start: string };
const hm = (v: string) => { const h = Number(v.slice(11, 13)); const mi = v.slice(14, 16); return `${h < 12 ? "오전" : "오후"} ${h % 12 || 12}시${mi !== "00" ? ` ${Number(mi)}분` : ""}`; };

/** ?from= 값 고르기: 오늘 기준 앞으로 6개월·뒤로 2달 안의 날짜만, 아니면 오늘 */
export function scheduleStart(from: string | null | undefined, today: string): string {
  if (!from || !/^\d{4}-\d{2}-\d{2}$/.test(from)) return today;
  return from >= addDays(today, -56) && from <= addDays(today, 182) ? from : today;
}

export default function ScheduleView({ logs, today, start: start0, failed, crew, visits = [], contracts = [] }: { logs: FieldLogSummary[]; today: string; /** 보여 줄 2주의 첫날(없으면 오늘) */ start?: string; failed?: boolean; /** 팀장: 계약서 앱 일정의 내 이름. 내 현장을 먼저 */ crew?: string | null; /** 상담 방문 약속 */ visits?: ScheduleVisit[]; /** 현장 일지가 없는 서명 계약서(사장님·실장) */ contracts?: ScheduleContract[] }) {
  const mine = (l: FieldLogSummary) => Boolean(crew) && crewHas(l.crewName, crew ?? null);
  const start = start0 || today;
  const isNow = start === today;
  const days = Array.from({ length: DAYS }, (_, i) => addDays(start, i));
  const overdue = logs.filter((l) => l.status !== "done" && l.endDate && l.endDate < today);
  // 팀장을 정할 수 없는 팀장 화면에는 '팀장 미정'을 먼저 볼 것에 넣지 않는다
  const noCrew = crew ? [] : logs.filter((l) => l.status !== "done" && !l.crewName);

  // 현장 일지 없는 계약서: 2주 안에 시작하거나 이미 시작한 것은 먼저 볼 것에
  const noLog = contracts.filter((c) => c.start <= addDays(today, DAYS - 1));
  const plan = days.map((day) => ({ day, cs: contracts.filter((c) => c.start === day), vs: visits.filter((v) => v.visitAt.startsWith(day)).sort((a, b) => a.visitAt.localeCompare(b.visitAt)), rows: logs.map((log) => ({ log, text: siteTextOn(day, log) })).filter((r): r is DayRow => Boolean(r.text)).sort((a, b) => Number(mine(b.log)) - Number(mine(a.log))) }));
  const busyDays = plan.filter((d) => d.rows.length || d.vs.length || d.cs.length).length;
  // 빈 날은 한 줄로 묶는다(오늘은 늘 따로)
  const blocks: ({ kind: "day"; day: string; rows: DayRow[]; vs: ScheduleVisit[]; cs: ScheduleContract[] } | { kind: "gap"; from: string; to: string })[] = [];
  for (const d of plan) {
    if (d.rows.length || d.vs.length || d.cs.length || d.day === today) blocks.push({ kind: "day", ...d });
    else {
      const last = blocks[blocks.length - 1];
      if (last && last.kind === "gap") last.to = d.day;
      else blocks.push({ kind: "gap", from: d.day, to: d.day });
    }
  }

  return (
    <Page wide>
      <PageHead section="schedule" title="일정" sub={`${isNow ? "오늘부터 2주" : `${md(days[0])} ~ ${md(days[DAYS - 1])}`} · 일정 있는 날 ${busyDays}일`} />
      {failed && <Notice tone="danger">현장 목록을 불러오지 못했어요. 잠시 후 새로고침해 주세요.</Notice>}

      <ListLayout side={<>
      {/* 2주 한눈에: 칸을 누르면 그날로 */}
      <section aria-label="2주 한눈에" className="grid gap-2 rounded-2xl bg-white p-3">
        <ol className="grid grid-cols-7 gap-1">
          {plan.map((d) => {
            const n = d.rows.length + d.vs.length + d.cs.length;
            const myN = d.rows.filter((r) => mine(r.log)).length;
            const cell = (
              <span className={`flex h-14 flex-col items-center justify-center rounded-xl ${d.day === today ? "ring-2 ring-[#191f28]" : ""} ${myN ? "bg-[#23392f] text-white" : n ? "bg-[#dfe7ff]" : ""}`}>
                <span className={`text-[11px] font-semibold ${myN ? "text-white/80" : isOffDay(d.day) ? "text-[#d22030]" : "text-[#8b95a1]"}`}>{weekday(d.day)}</span>
                <span className={`text-[14px] font-bold tabular-nums ${myN ? "text-white" : "text-[#191f28]"}`}>{Number(d.day.slice(8, 10))}</span>
                <span className={`text-[11px] font-semibold tabular-nums ${myN ? "text-white" : n ? "text-[#3a5bd9]" : "text-transparent"}`}>{n ? `${n}건` : "·"}</span>
              </span>
            );
            return <li key={d.day}>{n || d.day === today ? <a href={`#d-${d.day}`} aria-label={`${shortDate(d.day)} ${[d.rows.length ? `현장 ${d.rows.length}곳` : "", d.vs.length ? `방문 ${d.vs.length}건` : "", d.cs.length ? `현장 일지 없는 계약 ${d.cs.length}건` : ""].filter(Boolean).join(", ")}`} className="block active:opacity-70">{cell}</a> : cell}</li>;
          })}
        </ol>
        {/* 2주씩 앞뒤로 넘기기 (주소 ?from=) */}
        <nav aria-label="다른 2주 보기" className="grid grid-cols-3 gap-1.5">
          <a href={`?from=${addDays(start, -DAYS)}`} className="inline-flex h-10 items-center justify-center rounded-xl bg-[#f2f4f6] text-[14px] font-semibold text-[#4e5968] active:bg-[#e5e8eb]">‹ 이전 2주</a>
          <a href="?" aria-current={isNow ? "page" : undefined} className={`inline-flex h-10 items-center justify-center rounded-xl text-[14px] font-semibold ${isNow ? "bg-white text-[#b0b8c1] ring-1 ring-[#e5e8eb]" : "bg-[#23392f] text-white"}`}>오늘부터</a>
          <a href={`?from=${addDays(start, DAYS)}`} className="inline-flex h-10 items-center justify-center rounded-xl bg-[#f2f4f6] text-[14px] font-semibold text-[#4e5968] active:bg-[#e5e8eb]">다음 2주 ›</a>
        </nav>
        <p className="px-1 text-[12px] text-[#8b95a1]">{crew ? "진한 초록 칸은 내 현장이 있는 날(숫자는 그날 현장·방문 건수), 파란 칸은 다른 일정만 있는 날이에요. " : "파란 칸은 현장이나 상담 방문이 있는 날이에요(숫자는 건수). "}칸을 누르면 그날로 가요.</p>
      </section>

      {isNow && (overdue.length > 0 || noCrew.length > 0 || noLog.length > 0) && (
        <Group title="먼저 볼 것">
          {overdue.map((l) => <Row key={`o-${l.id}`} tone="urgent" title={l.title} sub={`완료 예정 ${md(l.endDate)} 지났는데 완료 처리 전이에요`} href={`/admin/sites/${l.id}`} />)}
          {noCrew.map((l) => <Row key={`c-${l.id}`} tone="wait" title={l.title} sub="팀장이 정해지지 않았어요" href={`/admin/sites/${l.id}`} />)}
          {noLog.map((c) => <Row key={`n-${c.id}`} tone={c.start <= today ? "urgent" : "wait"} title={c.title} sub={`서명 끝났는데 현장 일지가 없어요 · 공사 ${md(c.start)} 시작`} href={`/admin/docs/c/${c.id}`} />)}
        </Group>
      )}
      </>}>

      {blocks.map((b) => b.kind === "gap"
        ? <p key={`g-${b.from}`} className="-my-3 px-1 text-[13px] text-[#b0b8c1]">{b.from === b.to ? shortDate(b.from) : `${shortDate(b.from)} ~ ${shortDate(b.to)}`} · 일정 없음</p>
        : (
          <Group key={b.day} id={`d-${b.day}`} title={<span className={b.day === today ? "text-[#23392f]" : undefined}>{shortDate(b.day)}{b.day === today ? " · 오늘" : ""}</span>}
            aside={<span className="text-[13px] font-medium text-[#8b95a1]">{[b.rows.length ? `현장 ${b.rows.length}곳` : "", b.vs.length ? `방문 ${b.vs.length}건` : "", b.cs.length ? `계약 ${b.cs.length}건` : ""].filter(Boolean).join(" · ") || "일정 없음"}</span>}>
            {b.cs.map((c) => <Row key={`k-${c.id}`} title={c.title} sub={`공사 시작 · 계약 ${c.no}`} meta="현장 일지를 만들면 팀장·공정이 잡혀요" href={`/admin/docs/c/${c.id}`} right={<Chip tone="warn">일지 없음</Chip>} />)}
            {b.vs.map((v) => <Row key={`v-${v.id}`} title={`${v.area} 방문`} sub={[hm(v.visitAt), v.name].filter(Boolean).join(" · ")} href={`/admin/leads/${v.id}`} right={<Chip tone="info">방문</Chip>} />)}
            {b.rows.length === 0 && b.vs.length === 0 && b.cs.length === 0 ? <Row title={<span className="font-medium text-[#8b95a1]">오늘은 잡힌 현장이 없어요</span>} />
              : b.rows.map(({ log, text }) => {
                const ck = log.checklist ?? [];
                return (
                  <Row key={log.id} title={log.title} sub={text} meta={`공정 ${ck.filter((c) => c.done).length}/${ck.length}`} href={`/admin/sites/${log.id}`}
                    right={mine(log) ? <Chip tone="accent">내 현장</Chip> : log.crewName ? <span className="text-[14px] font-medium text-[#4e5968]">{crewText(log.crewName)}</span> : <Chip tone="danger">팀장 미정</Chip>} />
                );
              })}
          </Group>
        ))}
      </ListLayout>
    </Page>
  );
}
