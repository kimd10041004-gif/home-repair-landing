"use client";

// 업체 관리 첫 화면. 업체 명부는 하나(계약서 DB의 ptn_partners)다.
// 탭: 할 일(지금 처리할 것만) · 명부(찾기·종류별) · 현장 요청(업체가 맡긴 현장) · 월 정산(달마다 업체별 금액·정산서)
// 업체 한 곳의 모든 일은 업체 상세 화면(/admin/partners/[id])에서 한다.

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  KIND_LABEL, PTN_KINDS, SELF_JOIN, addMonth, calcLabel, monthCalc, monthLabel, nextAction, ptnTodoHref, ptnTodos, seoulMonth, settleLine, stmtUrl,
  type PtnKind, type PtnList, type PtnPartner, type PtnTodo,
} from "@/lib/ptnShared";
import { AddPartner, Badge, ConnectCard, JobRow, PaidPanel, StatementMaker, btn, call, errMsg, ghost, input, usePartners, won, date, type Job } from "./parts";

type Tab = "todo" | "list" | "jobs" | "month";
const TABS: { key: Tab; label: string }[] = [
  { key: "todo", label: "할 일" },
  { key: "list", label: "명부" },
  { key: "jobs", label: "현장 요청" },
  { key: "month", label: "월 정산" },
];
const ACTION_LABEL: Partial<Record<PtnTodo["action"], string>> = {
  approve: "승인하기", invite: "가입 링크", reinvite: "링크 다시 만들기", account: "계정 만들기", statement: "정산서 만들기", objection: "이의 보기", pay: "지급 기록하기",
};

function useTab(): [Tab, (t: Tab) => void] {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const t = sp.get("tab");
  const tab: Tab = t === "list" || t === "jobs" || t === "month" ? t : "todo";
  return [tab, (n: Tab) => router.replace(`${path}${n === "todo" ? "" : `?tab=${n}`}`, { scroll: false })];
}

// ── 할 일 ──────────────────────────────────────────────────────────────────
function FoundRow({ co, jobs, amount, partners, onSaved }: { co: string; jobs: number; amount: number; partners: PtnPartner[]; onSaved: () => void }) {
  const [k, setK] = useState<PtnKind>("jobgiver");
  const [to, setTo] = useState("");
  const [mode, setMode] = useState<"new" | "alias">("new");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function reg() {
    setBusy(true); setMsg("");
    try {
      if (mode === "new") await call("/api/admin/partners", "POST", { kind: k, name: co });
      else {
        const p = partners.find((x) => x.id === to);
        if (!p) { setMsg("어느 업체의 다른 이름인지 골라 주세요."); return; }
        await call("/api/admin/partners", "POST", { id: p.id, aliases: [...p.aliases, co] });
      }
      onSaved();
    } catch (e) { setMsg(errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <li className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3">
      <p className="text-sm"><b>{co}</b> <span className="text-slate-600">· 일정에 일감 {jobs}건 · {won(amount)} · 명부에 없음</span></p>
      <div className="flex gap-4 text-sm" role="radiogroup" aria-label={`${co} 처리 방법`}>
        <label className="flex items-center gap-1.5"><input type="radio" checked={mode === "new"} onChange={() => setMode("new")} /> 새 업체로 등록</label>
        <label className="flex items-center gap-1.5"><input type="radio" checked={mode === "alias"} onChange={() => setMode("alias")} disabled={!partners.length} /> 이미 있는 업체의 다른 이름</label>
      </div>
      <div className="flex flex-wrap gap-2">
        {mode === "new" ? (
          <select className={`${input} w-auto`} aria-label={`${co} 업체 종류`} value={k} onChange={(e) => setK(e.target.value as PtnKind)}>{PTN_KINDS.map((x) => <option key={x} value={x}>{KIND_LABEL[x]}</option>)}</select>
        ) : (
          <select className={`${input} w-auto max-w-full`} aria-label={`${co}이(가) 어느 업체인지`} value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="">업체 고르기</option>
            {partners.map((x) => <option key={x.id} value={x.id}>{x.name} ({KIND_LABEL[x.kind]})</option>)}
          </select>
        )}
        <button type="button" className={btn} disabled={busy} onClick={reg}>{mode === "new" ? "이 종류로 등록" : "다른 이름으로 넣기"}</button>
      </div>
      {msg && <p className="text-sm text-red-700">{msg}</p>}
    </li>
  );
}

function TodoTab({ list, jobs, base, reload }: { list: PtnList; jobs: Job[]; base: string; reload: () => void }) {
  const todos = ptnTodos(list, jobs);
  const lockedCount = list.data.filter((p) => { const k = nextAction(p, !!list.idv_live); return !p.test && (k.kind === "invite" || k.kind === "reinvite") && k.locked; }).length;
  const reqJobs = jobs.filter((j) => j.status === "requested" && !j.org_is_test);
  const partnerTodos = todos.filter((t) => t.partnerId);
  const [msg, setMsg] = useState("");
  async function approve(id: string) {
    try { await call("/api/admin/partners", "POST", { id, status: "active" }); reload(); } catch (e) { setMsg(errMsg(e)); }
  }
  if (!todos.length)
    return (
      <div className="grid gap-2 rounded-xl border border-slate-200 bg-white p-4 text-sm">
        <p className="font-bold">지금 처리할 업체 일이 없어요.</p>
        {lockedCount > 0 && <p className="text-slate-600">실제 업체 {lockedCount}곳은 본인인증이 열리면 가입 링크를 보낼 수 있어요.</p>}
      </div>
    );
  return (
    <div className="grid gap-4">
      {reqJobs.length > 0 && (
        <div className="grid gap-2">
          <h2 className="font-bold">견적 요청 {reqJobs.length}건</h2>
          <ul className="grid gap-2">{reqJobs.map((j) => <JobRow key={j.id} j={j} onSaved={reload} />)}</ul>
        </div>
      )}
      {partnerTodos.length > 0 && (
        <div className="grid gap-2">
          <h2 className="font-bold">업체 {partnerTodos.length}곳</h2>
          <ul className="grid gap-2">
            {partnerTodos.map((t) => (
              <li key={t.id} className={`grid gap-2 rounded-xl border bg-white p-3 ${t.tone === "urgent" ? "border-red-200" : "border-slate-200"}`}>
                <p className="text-sm"><b>{t.title}</b><br /><span className="text-slate-600">{t.detail}</span></p>
                <div className="flex flex-wrap gap-2">
                  {t.action === "approve" ? (
                    <><button type="button" className={btn} onClick={() => approve(t.partnerId!)}>승인하기</button><Link className={`${ghost} inline-flex items-center`} href={`${base}/partners/${t.partnerId}`}>업체 보기</Link></>
                  ) : (
                    <Link className={`${btn} inline-flex items-center`} href={ptnTodoHref(t, base)}>{ACTION_LABEL[t.action] ?? "업체 보기"}</Link>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {list.found.length > 0 && (
        <div className="grid gap-2">
          <h2 className="font-bold">명부에 없는 이름 {list.found.length}곳</h2>
          <ul className="grid gap-2">{list.found.map((f) => <FoundRow key={f.co} {...f} partners={list.data.filter((p) => !p.test)} onSaved={reload} />)}</ul>
        </div>
      )}
      {lockedCount > 0 && <p className="rounded-lg bg-slate-100 p-3 text-sm text-slate-700">실제 업체 {lockedCount}곳은 본인인증이 열리면 가입 링크를 보낼 수 있어요. 명부 정리와 업체 계정, 현장 요청은 지금도 쓸 수 있어요.</p>}
      {msg && <p className="text-sm text-red-700">{msg}</p>}
    </div>
  );
}

// ── 명부 ───────────────────────────────────────────────────────────────────
function PartnerRow({ p, idvLive, base }: { p: PtnPartner; idvLive: boolean; base: string }) {
  const a = nextAction(p, idvLive);
  const act = !["none", "wait_sign", "stopped"].includes(a.kind) && !("locked" in a && a.locked);
  return (
    <li>
      <Link href={`${base}/partners/${p.id}`} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 active:bg-slate-50">
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5"><b className="truncate">{p.name}</b><Badge p={p} /></p>
          <p className="truncate text-sm text-slate-600">{KIND_LABEL[p.kind]} · {settleLine(p.settle)}{p.jobs ? ` · 일감 ${p.jobs}건` : ""}</p>
          <p className={`truncate text-sm ${act ? "font-semibold text-[#c2410c]" : "text-slate-500"}`}>{a.text}</p>
        </div>
        <span aria-hidden className="text-xl text-slate-400">›</span>
      </Link>
    </li>
  );
}

function ListTab({ list, base, reload }: { list: PtnList; base: string; reload: () => void }) {
  const router = useRouter();
  const [kind, setKind] = useState<PtnKind | "all">("all");
  const [q, setQ] = useState("");
  const [showTest, setShowTest] = useState(false);
  const [adding, setAdding] = useState(false);
  const testCount = list.data.filter((p) => p.test).length;
  const norm = (s: string) => s.replace(/\s/g, "").toLowerCase();
  const match = (p: PtnPartner) => !q || [p.name, ...p.aliases, p.phone ?? "", p.bizno ?? ""].some((x) => norm(x).includes(norm(q)));
  const base1 = list.data.filter((p) => (showTest || !p.test) && match(p));
  const shown = base1.filter((p) => kind === "all" || p.kind === kind);
  const count = (k: PtnKind | "all") => base1.filter((p) => k === "all" || p.kind === k).length;
  return (
    <div className="grid gap-3">
      <input className={input} type="search" placeholder="업체 이름·다른 이름·연락처로 찾기" value={q} onChange={(e) => setQ(e.target.value)} aria-label="업체 찾기" />
      <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
        <div className="flex gap-2">
          {(["all", ...PTN_KINDS] as const).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}
              className={`min-h-10 shrink-0 rounded-full px-3 text-sm font-semibold ${kind === k ? "bg-[#23392f] text-white" : "border border-slate-300 bg-white text-slate-700"}`}>
              {k === "all" ? "전체" : KIND_LABEL[k]} {count(k)}
            </button>
          ))}
        </div>
      </div>
      {shown.length ? <ul className="grid gap-2">{shown.map((p) => <PartnerRow key={p.id} p={p} idvLive={!!list.idv_live} base={base} />)}</ul> : <p className="text-sm text-slate-500">{q ? "찾는 업체가 없어요." : "아직 없어요."}</p>}
      {adding ? (
        <AddPartner kind={kind === "all" ? "jobgiver" : kind} name={q} onClose={() => setAdding(false)} onSaved={(_, id) => { setAdding(false); reload(); router.push(`${base}/partners/${id}`); }} />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={btn} onClick={() => setAdding(true)}>+ 업체 등록</button>
          {testCount > 0 && <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={showTest} onChange={(e) => setShowTest(e.target.checked)} /> 시험 업체 {testCount}곳 보기</label>}
        </div>
      )}
      <details className="rounded-lg bg-slate-50 p-3 text-sm">
        <summary className="cursor-pointer font-semibold">업체가 스스로 가입 신청하는 주소</summary>
        <p className="mt-1 text-slate-600">홈페이지나 문자로 알려 주면 업체가 직접 신청해요. 신청한 업체는 &quot;승인 대기&quot;로 들어오고, 할 일에 떠요.</p>
        <p className="mt-1 break-all font-mono text-xs">고객사: {SELF_JOIN.client}<br />소개처: {SELF_JOIN.referrer}</p>
      </details>
    </div>
  );
}

// ── 현장 요청 ──────────────────────────────────────────────────────────────
function JobsTab({ jobs, reload }: { jobs: Job[]; reload: () => void }) {
  const [showDone, setShowDone] = useState(false);
  const req = jobs.filter((j) => j.status === "requested");
  const going = jobs.filter((j) => ["quoted", "contracted", "working"].includes(j.status));
  const done = jobs.filter((j) => j.status === "done" || j.status === "canceled");
  const group = (title: string, items: Job[], empty: string) => (
    <div className="grid gap-2">
      <h2 className="font-bold">{title} {items.length ? items.length : ""}</h2>
      {items.length ? <ul className="grid gap-2">{items.map((j) => <JobRow key={j.id} j={j} onSaved={reload} />)}</ul> : <p className="text-sm text-slate-500">{empty}</p>}
    </div>
  );
  return (
    <div className="grid gap-4">
      <p className="text-sm text-slate-600">업체 계정으로 업체가 직접 맡긴 현장이에요. 견적 금액을 넣으면 업체 화면에 바로 보여요.</p>
      {group("새 요청", req, "새 견적 요청이 없어요.")}
      {group("진행 중", going, "진행 중인 업체 현장이 없어요.")}
      {done.length > 0 && (showDone ? group("끝난 현장", done, "") : <button type="button" className={`${ghost} justify-self-start`} onClick={() => setShowDone(true)}>끝난 현장 {done.length}건 보기</button>)}
    </div>
  );
}

// ── 월 정산 ────────────────────────────────────────────────────────────────
function MonthTab({ list, base, reload }: { list: PtnList; base: string; reload: () => void }) {
  const cur = seoulMonth();
  const [month, setMonth] = useState(addMonth(cur, -1));
  const [showTest, setShowTest] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const rows = list.data
    .filter((p) => showTest || !p.test)
    .map((p) => {
      const m = (p.months ?? []).find((x) => x.month === month);
      const s = (p.stmt_months ?? {})[month];
      const calc = s?.calc ?? monthCalc(m, p.settle);
      return { p, m, s, calc };
    })
    .filter((r) => r.m || r.s || (r.p.test && r.p.join?.status === "signed"));
  const pay = rows.filter((r) => calcLabel(r.p.settle).dir === "pay").reduce((a, r) => a + (Number(r.calc) || 0), 0);
  // 고객사는 한 달 치 공사대금을 모아 다다에 입금한다 (공사금액 - 할인)
  const cli = rows.filter((r) => r.p.settle?.mode === "discount" && r.m);
  const receive = cli.reduce((a, r) => a + (Number(r.m!.amount) || 0) - (Number(r.calc) || 0), 0);
  const signedRows = rows.filter((r) => r.p.join?.status === "signed");
  const sent = signedRows.filter((r) => r.s).length;
  const unsigned = rows.length - signedRows.length;
  const minMonth = addMonth(cur, -5);
  const over = month < cur;
  const stateText = (r: (typeof rows)[number]) => {
    if (!r.s && !over) return "이번 달 진행 중";
    if (!r.s) return r.p.join?.status === "signed" ? "정산서 아직 안 만듦" : "가입 서명 전이라 정산서를 못 만들어요";
    if (r.s.paid) return `${r.p.settle?.mode === "discount" ? "입금" : "지급"}까지 끝났어요`;
    if (r.s.status === "confirmed") return `업체 확인 서명 ${date(r.s.answered_at)}`;
    if (r.s.status === "objected") return "업체 이의 제기";
    if (r.s.deemed) return "답이 없어 확인한 것으로 봄";
    return `업체 답 기다림 (${date(r.s.due_at)}까지)`;
  };
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-2">
        <button type="button" className={ghost} disabled={month <= minMonth} onClick={() => setMonth(addMonth(month, -1))} aria-label="이전 달">‹</button>
        <p className="text-center font-bold">{month.slice(0, 4)}년 {monthLabel(month)}{month === cur ? " (이번 달)" : ""}</p>
        <button type="button" className={ghost} disabled={month >= cur} onClick={() => setMonth(addMonth(month, 1))} aria-label="다음 달">›</button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-xs text-slate-500">다다가 줄 수수료</p><p className="text-lg font-bold">{won(pay)}</p></div>
        {cli.length > 0 && <div className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-xs text-slate-500">고객사에서 받을 돈</p><p className="text-lg font-bold">{won(receive)}</p></div>}
        <div className={`rounded-xl border border-slate-200 bg-white p-3 ${cli.length > 0 ? "col-span-2" : ""}`}>
          <p className="text-xs text-slate-500">정산서 보낸 곳</p>
          {signedRows.length ? <p className="text-lg font-bold">{sent} / {signedRows.length}곳</p> : <p className="text-sm font-semibold">가입 서명한 업체가 아직 없어요</p>}
          {unsigned > 0 && <p className="text-xs text-slate-500">가입 서명 전 {unsigned}곳은 정산서를 못 만들어서 빼고 셌어요</p>}
        </div>
      </div>
      {!over && <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900">이번 달은 아직 진행 중이에요. 정산서는 달이 끝난 뒤 만들 수 있어요.</p>}
      <p className="text-xs text-slate-500">일정(계약서 앱)에 적힌 업체 일감 기준이에요. 정산서는 보통 다음 달 5일까지 보내고, 지급은 다음 달 20일(주말·공휴일이면 다음 영업일)이에요.</p>
      {rows.length ? (
        <ul className="grid gap-2">
          {rows.map((r) => {
            const lbl = calcLabel(r.p.settle);
            const can = r.p.join?.status === "signed";
            return (
              <li key={r.p.id} className="grid gap-2 rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`${base}/partners/${r.p.id}`} className="min-w-0 underline-offset-2 hover:underline"><b>{r.p.name}</b> <span className="text-xs text-slate-500">{KIND_LABEL[r.p.kind]}</span></Link>
                  {r.p.test && <span className="rounded bg-amber-100 px-1.5 text-xs text-amber-800">시험</span>}
                </div>
                <p className="text-sm">{r.m ? `일감 ${r.m.count}건 · 일정 금액 ${won(r.m.amount)}` : r.p.test ? "시험 업체는 예시 현장 3건으로 만들어요" : "일정에 일감 없음"}{r.calc != null && r.p.settle?.mode !== "unit" ? <> · {lbl.label} <b>{won(r.calc)}</b></> : null}</p>
                {r.m?.base != null && r.m.base !== r.m.amount && <p className="text-xs text-slate-500">부가세 기준을 정산 조건({r.p.settle?.vat === "incl" ? "부가세 포함" : "부가세 별도"})에 맞춰 {won(r.m.base)}로 계산했어요.</p>}
                {r.m?.rateDiff && <p className="text-xs font-semibold text-amber-800">일정에 적힌 요율이 정산 조건({r.p.settle?.rate}%)과 다른 일감이 있어요. 정산서는 서명한 조건으로 계산해요.</p>}
                <p className={`text-sm ${r.s?.status === "objected" ? "font-semibold text-red-700" : !r.s && can && over ? "font-semibold text-[#c2410c]" : "text-slate-600"}`}>{stateText(r)}</p>
                <div className="flex flex-wrap gap-2">
                  {r.s && <a className={`${ghost} inline-flex items-center`} href={stmtUrl(r.s.token)} target="_blank" rel="noopener noreferrer">정산서 보기 ↗</a>}
                  {can && over && <button type="button" className={r.s ? ghost : btn} onClick={() => setOpen(open === r.p.id ? null : r.p.id)}>{r.s ? "다시 만들기" : "정산서 만들기"}</button>}
                </div>
                {open === r.p.id && <StatementMaker key={month} p={r.p} month={month} onDone={reload} />}
                {r.s && <PaidPanel p={r.p} month={month} s={r.s} onDone={reload} />}
              </li>
            );
          })}
        </ul>
      ) : <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">{monthLabel(month)}에는 일정에 적힌 업체 일감이 없어요.</p>}
      <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={showTest} onChange={(e) => setShowTest(e.target.checked)} /> 시험 업체도 보기</label>
    </div>
  );
}

export default function PartnersAdmin({ base = "/admin" }: { base?: string }) {
  const { list, jobs, err, needConnect, load } = usePartners();
  const [tab, setTab] = useTab();
  const counts = useMemo(() => {
    if (!list) return {} as Partial<Record<Tab, number>>;
    return { todo: ptnTodos(list, jobs).length, jobs: jobs.filter((j) => j.status === "requested").length } as Partial<Record<Tab, number>>;
  }, [list, jobs]);
  return (
    <main className="mx-auto grid max-w-2xl gap-4 px-4 py-6 pb-28">
      <div>
        <h1 className="text-2xl font-bold">업체</h1>
        <p className="text-sm text-slate-600">업체 명부는 여기 하나예요. 업체를 누르면 정산 조건, 가입, 계정, 정산서, 기록을 한 화면에서 봐요.</p>
      </div>
      {err && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{err}</p>}
      {needConnect && <ConnectCard onDone={() => void load()} />}
      <div className="sticky top-[61px] z-10 -mx-4 bg-[#f3f1eb] px-4 py-2" role="tablist" aria-label="업체 화면">
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-white p-1 shadow-sm">
          {TABS.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
              className={`min-h-11 rounded-lg px-1 text-sm font-semibold ${tab === t.key ? "bg-[#23392f] text-white" : "text-slate-700"}`}>
              {t.label}{counts[t.key] ? <span className={`ml-1 rounded-full px-1.5 text-xs ${tab === t.key ? "bg-white/20" : "bg-[#e85c2c] text-white"}`}>{counts[t.key]}</span> : null}
            </button>
          ))}
        </div>
      </div>
      {!list ? <p className="text-slate-500">불러오는 중…</p> : (
        <>
          {tab === "todo" && <TodoTab list={list} jobs={jobs} base={base} reload={() => void load()} />}
          {tab === "list" && <ListTab list={list} base={base} reload={() => void load()} />}
          {tab === "jobs" && <JobsTab jobs={jobs} reload={() => void load()} />}
          {tab === "month" && <MonthTab list={list} base={base} reload={() => void load()} />}
        </>
      )}
    </main>
  );
}
