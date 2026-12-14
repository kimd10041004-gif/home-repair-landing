"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { siteTextOn, stages, todos, type TodayData } from "@/lib/todayShared";
import { CONTRACT_APP } from "./adminLinks";

const ERR_TEXT: Record<string, string> = { leads: "상담 접수함", sites: "현장 일지", jobs: "업체 일감", partners: "업체 할 일", sales: "영업 연락" };
const ALL_CAN = { leads: true, addLead: true, sites: true, addSite: true, sched: true, ptn: true, sales: false, addSales: false, contractApp: true, quote: true };

function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T12:00:00+09:00`);
  d.setUTCDate(d.getUTCDate() + n);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(d);
}
function dayTitle(ymd: string): string {
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "short" }).format(new Date(`${ymd}T12:00:00+09:00`));
}

function fetchToday(): Promise<{ ok: boolean; data: unknown }> {
  return fetch("/api/admin/today", { cache: "no-store" })
    .then(async (r) => ({ ok: r.ok, data: await r.json() }))
    .catch(() => ({ ok: false, data: null }));
}

const TONE: Record<string, string> = {
  urgent: "border-l-[#e85c2c]",
  normal: "border-l-[#23392f]",
  info: "border-l-slate-300",
};

export default function AdminToday() {
  const [data, setData] = useState<TodayData | null>(null);
  // 권한이 없는 화면에서 돌아왔을 때 한 줄 안내(주소에 denied=1)
  const [denied] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("denied") === "1");
  const [error, setError] = useState<string | null>(null);

  const apply = useCallback((r: { ok: boolean; data: unknown }) => {
    if (r.ok) {
      setData(r.data as TodayData);
      setError(null);
    } else setError("불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.");
  }, []);
  const load = useCallback(() => fetchToday().then(apply), [apply]);

  useEffect(() => {
    fetchToday().then(apply);
    const onShow = () => {
      if (document.visibilityState === "visible") fetchToday().then(apply);
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [apply]);

  if (!data)
    return (
      <div className="mx-auto max-w-2xl px-4 py-6">
        <h1 className="text-2xl font-bold">오늘</h1>
        {error ? <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : <p className="mt-4 text-sm text-slate-500">불러오는 중...</p>}
      </div>
    );

  const list = todos(data);
  const st = stages(data);
  const me = data.me ?? { root: true, name: "사장님", can: ALL_CAN };
  const can = me.can;
  const due = data.sales ?? [];
  const daysLate = (ymd: string) => Math.round((Date.parse(`${data.today}T00:00:00Z`) - Date.parse(`${ymd}T00:00:00Z`)) / 86400000);
  const total = list.length + due.length + (data.approvals ?? 0);
  const tomorrow = addDays(data.today, 1);
  const onDay = (day: string) => data.sites.map((s) => ({ s, text: siteTextOn(day, s) })).filter((x): x is { s: (typeof data.sites)[number]; text: string } => Boolean(x.text));
  const todaySites = onDay(data.today);
  const tomorrowSites = onDay(tomorrow);

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 pb-28 text-slate-900">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-500">{dayTitle(data.today)}</p>
          <h1 className="mt-0.5 text-2xl font-bold">{me.root ? "" : `${me.name}님 · `}{total ? `할 일 ${total}건` : "급한 일 없어요"}</h1>
        </div>
        <button type="button" onClick={() => void load()} className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm">새로고침</button>
      </div>

      {denied && <p className="mt-3 rounded-lg bg-slate-100 p-3 text-sm text-slate-700" role="status">그 화면은 내 역할로 열 수 없어요. 필요하면 관리자에게 권한을 부탁해 주세요.</p>}

      {(data.approvals ?? 0) > 0 && (
        <Link href="/admin/approvals" className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-l-4 border-slate-200 border-l-[#e85c2c] bg-white p-3">
          <span><b className="block">승인 기다림 {data.approvals}건</b><span className="text-xs text-slate-500">지급·상담 지우기 요청을 확인해 주세요.</span></span>
          <span className="text-slate-400" aria-hidden>›</span>
        </Link>
      )}
      {(data.myRequests ?? 0) > 0 && (
        <Link href="/admin/approvals" className="mt-2 block rounded-xl bg-white p-3 text-sm text-slate-600">내가 보낸 요청 {data.myRequests}건이 승인을 기다려요 ›</Link>
      )}

      {can.sales && (
        <section aria-labelledby="sales-h" className="mt-5">
          <div className="flex items-baseline justify-between">
            <h2 id="sales-h" className="text-sm font-bold text-slate-500">오늘 연락할 곳</h2>
            <Link href="/admin/sales" className="text-sm font-semibold text-[#23392f]">영업 전체 ›</Link>
          </div>
          {due.length === 0 ? (
            <p className="mt-2 rounded-xl bg-white p-4 text-sm text-slate-600">오늘 연락할 곳이 없어요.{can.addSales ? " 새로 연락할 곳을 추가해 보세요." : ""}</p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
              {due.slice(0, 8).map((x) => (
                <li key={x.id}>
                  <Link href={`/admin/sales/${x.id}`} className="flex items-center gap-3 p-3">
                    <span className="min-w-0 flex-1"><b className="block truncate text-sm">{x.name}</b></span>
                    <span className={`shrink-0 text-xs font-semibold ${daysLate(x.next_at) > 0 ? "text-[#c2410c]" : "text-slate-500"}`}>{daysLate(x.next_at) > 0 ? `${daysLate(x.next_at)}일 지남` : "오늘"}</span>
                  </Link>
                </li>
              ))}
              {due.length > 8 && <li><Link href="/admin/sales" className="block p-3 text-sm text-[#23392f]">{due.length - 8}곳 더 보기</Link></li>}
            </ul>
          )}
        </section>
      )}

      {data.errors.length > 0 && (
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{data.errors.map((e) => ERR_TEXT[e] ?? e).join(", ")}을(를) 불러오지 못해 빠진 내용이 있어요.</p>
      )}

      {can.leads && can.sites && <section aria-labelledby="flow-h" className="mt-5">
        <h2 id="flow-h" className="text-sm font-bold text-slate-500">현장 흐름</h2>
        <ol className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {st.map((x, i) => (
            <li key={x.key}>
              <Link href={x.href} className={`flex h-full flex-col rounded-xl border p-3 ${x.count && (x.key === "new" || x.key === "quoted") ? "border-[#e85c2c] bg-[#fff7f3]" : "border-slate-200 bg-white"}`}>
                <span className="text-[11px] font-semibold text-slate-400">{i + 1}단계 · {x.hint}</span>
                <span className="mt-1 text-sm font-bold">{x.label}</span>
                <span className="mt-auto pt-1 text-2xl font-extrabold tabular-nums">{x.count}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>}

      {(can.leads || can.sites || can.ptn) && <section aria-labelledby="todo-h" className="mt-6">
        <h2 id="todo-h" className="text-sm font-bold text-slate-500">지금 할 일</h2>
        {list.length === 0 ? (
          <p className="mt-2 rounded-xl bg-white p-4 text-sm text-slate-600">새 문의, 날짜 지난 현장, 팀장 안 정한 현장이 없어요.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {list.map((t) => (
              <li key={t.id} className={`flex items-center gap-2 rounded-xl border border-l-4 border-slate-200 bg-white ${TONE[t.tone]}`}>
                <Link href={t.href} className="min-w-0 flex-1 p-3">
                  <b className="block truncate">{t.title}</b>
                  <span className="mt-0.5 block truncate text-xs text-slate-500">{t.detail}</span>
                </Link>
                {t.action && (
                  <a href={t.action.href} className="mr-3 flex min-h-11 shrink-0 items-center rounded-lg bg-[#23392f] px-4 text-sm font-semibold text-white">{t.action.label}</a>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>}

      {(can.sites || can.sched) && <section aria-labelledby="site-h" className="mt-6">
        <div className="flex items-baseline justify-between">
          <h2 id="site-h" className="text-sm font-bold text-slate-500">오늘·내일 현장</h2>
          {can.sched && <Link href="/admin/schedule" className="text-sm font-semibold text-[#23392f]">2주 일정 ›</Link>}
        </div>
        {todaySites.length === 0 && tomorrowSites.length === 0 ? (
          <p className="mt-2 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-500">오늘·내일 잡힌 현장이 없어요.</p>
        ) : [
          { day: data.today, rows: todaySites, label: "오늘" },
          { day: tomorrow, rows: tomorrowSites, label: "내일" },
        ].map(({ day, rows, label }) => (
          <div key={day} className="mt-2 rounded-xl border border-slate-200 bg-white p-3">
            <p className="text-xs font-bold text-slate-500">{label} · {dayTitle(day)}</p>
            {rows.length === 0 ? (
              <p className="mt-1 text-sm text-slate-500">일정 없음</p>
            ) : (
              <ul className="mt-1 divide-y divide-slate-100">
                {rows.map(({ s, text }) => {
                  const body = (
                    <>
                      <span className="min-w-0 flex-1">
                        <b className="block truncate text-sm">{s.title}</b>
                        <span className="text-xs text-slate-500">{text}</span>
                      </span>
                      <span className={`shrink-0 text-xs font-semibold ${s.crewName ? "text-slate-600" : "text-[#c2410c]"}`}>{s.crewName ? `${s.crewName} 팀장` : "팀장 미정"}</span>
                    </>
                  );
                  return (
                    <li key={s.id}>
                      {s.schedOnly ? <div className="flex items-center gap-3 py-2">{body}</div>
                        : <Link href={`/admin/sites/${s.id}`} className="flex items-center gap-3 py-2">{body}</Link>}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ))}
      </section>}

      <section aria-labelledby="go-h" className="mt-6">
        <h2 id="go-h" className="text-sm font-bold text-slate-500">바로 하기</h2>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {can.addLead && <Link href="/admin/leads?new=1" className="flex min-h-14 items-center justify-center rounded-xl bg-[#23392f] px-2 text-center font-semibold text-white">+ 문의 직접 넣기</Link>}
          {can.addSales && <Link href="/admin/sales?new=1" className="flex min-h-14 items-center justify-center rounded-xl bg-[#23392f] px-2 text-center font-semibold text-white">+ 연락할 곳 추가</Link>}
          {can.quote && <a href={CONTRACT_APP.quote} target="_blank" rel="noopener noreferrer" className="flex min-h-14 items-center justify-center rounded-xl bg-[#e85c2c] px-2 text-center font-semibold text-white">견적서 만들기 ↗</a>}
          {can.addSite && <Link href="/admin/sites" className="flex min-h-14 items-center justify-center rounded-xl border border-[#23392f] bg-white px-2 text-center font-semibold">현장 일지 만들기</Link>}
          {can.contractApp && <a href={CONTRACT_APP.home} target="_blank" rel="noopener noreferrer" className="flex min-h-14 items-center justify-center rounded-xl border border-slate-300 bg-white px-2 text-center font-semibold">계약서 앱 ↗</a>}
          {!me.root && <Link href="/admin/account" className="flex min-h-14 items-center justify-center rounded-xl border border-slate-300 bg-white px-2 text-center font-semibold">내 계정</Link>}
        </div>
        {can.contractApp && <p className="mt-2 text-xs leading-5 text-slate-500">{me.root ? "견적서·계약서·인건비는 계약서 앱에 있어요. 직원은 관리 화면과 같은 아이디·비밀번호로 들어가요." : "계약서 앱도 이 아이디·비밀번호로 들어가요."}</p>}
      </section>
    </div>
  );
}
