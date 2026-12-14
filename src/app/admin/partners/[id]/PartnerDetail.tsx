"use client";

// 업체 한 곳의 화면: 진행 단계와 다음 할 일 하나를 맨 위에 두고, 아래에 정산 조건·가입·월 정산·업체 계정·맡긴 현장·기록을 차례로 둔다.

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  KIND_DESC, KIND_LABEL, PORTAL_KINDS, addMonth, calcLabel, monthCalc, monthLabel, nextAction, partnerSteps, seoulMonth, settleLine, settleRows, stmtUrl,
  type PtnPartner,
} from "@/lib/ptnShared";
import { AccountsPanel, Badge, ConnectCard, EditPanel, EvidencePanel, InvitePanel, JobRow, PaidPanel, Section, StatementMaker, btn, call, date, errMsg, ghost, usePartners, won } from "../parts";

function Steps({ p }: { p: PtnPartner }) {
  const steps = partnerSteps(p);
  const cur = steps.findIndex((s) => !s.done);
  return (
    <ol className="flex flex-wrap items-center gap-1" aria-label="진행 단계">
      {steps.map((s, i) => (
        <li key={s.key} className="flex shrink-0 items-center gap-1">
          <span className={`flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-semibold ${s.done ? "bg-emerald-100 text-emerald-900" : i === cur ? "bg-[#23392f] text-white" : "bg-slate-100 text-slate-500"}`}>
            {s.done ? "✓ " : ""}{s.label}
          </span>
          {i < steps.length - 1 && <span aria-hidden className="text-slate-300">›</span>}
        </li>
      ))}
    </ol>
  );
}

const myJobs0 = (jobs: { org_id: string; status: string }[], id: string) => jobs.filter((j) => j.org_id === id);

export default function PartnerDetail({ id, base = "/admin" }: { id: string; base?: string }) {
  const { list, jobs, err, needConnect, load } = usePartners();
  const sp = useSearchParams();
  const want = sp.get("do");
  const wantMonth = sp.get("m") ?? undefined;
  const [editing, setEditing] = useState(false);
  const [inviting, setInviting] = useState(want === "invite" || want === "reinvite");
  const [stmtOpen, setStmtOpen] = useState(want === "statement" ? wantMonth ?? true : false);
  const [showLog, setShowLog] = useState(false);
  const [note, setNote] = useState("");
  const p = list?.data.find((x) => x.id === id);

  // 할 일에서 눌러 들어오면 그 칸으로 내려 준다
  useEffect(() => {
    if (!p || !want) return;
    const target = { invite: "join", reinvite: "join", statement: "settle-month", objection: "settle-month", pay: "settle-month", account: "accounts" }[want];
    if (target) document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [p, want]);

  if (!list) return <main className="mx-auto max-w-2xl px-4 py-6 text-slate-500">불러오는 중…</main>;
  if (!p) return (
    <main className="mx-auto grid max-w-2xl gap-3 px-4 py-6">
      {err && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{err}</p>}
      {needConnect ? <ConnectCard onDone={() => void load()} /> : !err && <p>업체를 찾을 수 없어요. 지워졌거나 주소가 잘못됐어요.</p>}
      <Link className={`${ghost} inline-flex items-center justify-self-start`} href={`${base}/partners?tab=list`}>← 업체 명부</Link>
    </main>
  );

  const a0 = nextAction(p, !!list.idv_live);
  const reqJobs = myJobs0(jobs, p.id).filter((j) => j.status === "requested").length;
  // 업체가 맡긴 견적 요청이 있으면 그게 먼저다
  const a = reqJobs && (a0.kind === "none" || a0.kind === "wait_stmt" || a0.kind === "account")
    ? ({ kind: "jobs", text: `업체가 맡긴 견적 요청 ${reqJobs}건이 와 있어요. 견적 금액을 넣어 주세요.` } as const)
    : a0;
  const portal = PORTAL_KINDS.includes(p.kind);
  const signed = p.join?.status === "signed";
  const myJobs = jobs.filter((j) => j.org_id === p.id);
  const cur = seoulMonth();
  const months = Array.from({ length: 6 }, (_, i) => addMonth(cur, -i));
  const lbl = calcLabel(p.settle);
  const reload = () => void load();
  // 업체가 맡긴 현장: 견적 요청이 와 있으면 맨 위로, 아니면 업체 계정 앞에
  const jobsSection = (
    <Section id="jobs" title={`맡긴 현장${myJobs.length ? ` ${myJobs.length}건` : ""}`}>
      {myJobs.length ? <ul className="grid gap-2">{myJobs.map((j) => <JobRow key={j.id} j={j} onSaved={reload} startOpen={j.status === "requested"} />)}</ul> : <p className="text-sm text-slate-500">업체 계정으로 맡긴 현장이 아직 없어요.</p>}
    </Section>
  );

  async function approve() {
    try { await call("/api/admin/partners", "POST", { id: p!.id, status: "active" }); setNote("승인했어요."); reload(); } catch (e) { setNote(errMsg(e)); }
  }
  const go = (sec: string) => document.getElementById(sec)?.scrollIntoView({ behavior: "smooth", block: "start" });

  let primary: React.ReactNode = null;
  if (a.kind === "approve") primary = <button type="button" className={btn} onClick={approve}>승인하기</button>;
  else if ((a.kind === "invite" || a.kind === "reinvite") && !a.locked) primary = <button type="button" className={btn} onClick={() => { setInviting(true); go("join"); }}>가입 링크 만들기</button>;
  else if (a.kind === "account") primary = <button type="button" className={btn} onClick={() => go("accounts")}>업체 계정 만들기</button>;
  else if (a.kind === "statement") primary = <button type="button" className={btn} onClick={() => { setStmtOpen(a.month); go("settle-month"); }}>{monthLabel(a.month)} 정산서 만들기</button>;
  else if (a.kind === "jobs") primary = <button type="button" className={btn} onClick={() => go("jobs")}>견적 요청 보기</button>;
  else if (a.kind === "pay") primary = <button type="button" className={btn} onClick={() => go("settle-month")}>월 정산으로 가기</button>;
  else if (a.kind === "objection") primary = <button type="button" className={btn} onClick={() => go("settle-month")}>이의 내용 보기</button>;

  return (
    <main className="mx-auto grid max-w-2xl gap-4 px-4 py-6 pb-28">
      <Link className="text-sm font-semibold text-slate-600" href={`${base}/partners`}>← 업체</Link>
      <header className="grid gap-2">
        <div className="flex flex-wrap items-center gap-1.5"><h1 className="text-2xl font-bold">{p.name}</h1><Badge p={p} /></div>
        <p className="text-sm text-slate-600">{KIND_LABEL[p.kind]}{p.aliases.length ? ` · 다른 이름 ${p.aliases.join(", ")}` : ""}</p>
        {(p.phone || p.bizno || p.rep) && (
          <p className="flex flex-wrap gap-x-3 text-sm text-slate-600">
            {p.phone && <a className="font-semibold text-[#23392f] underline" href={`tel:${p.phone}`}>{p.phone} 전화</a>}
            {p.rep && <span>대표 {p.rep}</span>}
            {p.bizno && <span>사업자 {p.bizno}</span>}
          </p>
        )}
        <Steps p={p} />
      </header>

      <div className={`grid gap-2 rounded-xl p-4 ${a.kind === "none" || a.kind === "wait_sign" || a.kind === "wait_stmt" ? "bg-white" : "bg-[#fff4ee]"} border border-slate-200`}>
        <p className="text-xs font-semibold text-slate-500">다음 할 일</p>
        <p className="font-semibold">{a.text}</p>
        {primary && <div>{primary}</div>}
        {note && <p className="text-sm text-slate-700">{note}</p>}
      </div>

      {portal && reqJobs > 0 && jobsSection}

      <Section id="settle-month" title="월 정산">
        <p className="text-xs text-slate-500">일정(계약서 앱)에 적힌 이 업체 일감을 달마다 모았어요. {p.settle?.pay ? `지급: ${p.settle.pay}` : ""}</p>
        <ul className="grid gap-1">
          {months.map((m) => {
            const j = (p.months ?? []).find((x) => x.month === m);
            const s = (p.stmt_months ?? {})[m];
            if (!j && !s) return null;
            const calc = s?.calc ?? monthCalc(j, p.settle);
            const st = s?.paid ? `${p.settle?.mode === "discount" ? "입금" : "지급"} 끝` : !s ? (m >= cur ? "이번 달 진행 중" : signed ? "정산서 안 만듦" : "가입 서명 전") : s.status === "confirmed" ? "확인 서명" : s.status === "objected" ? "이의 제기" : s.deemed ? "확인 간주" : `답 대기 ~${date(s.due_at)}`;
            return (
              <li key={m} className="grid gap-1 border-t border-slate-100 py-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span><b>{monthLabel(m)}</b> {j ? `일감 ${j.count}건 · ${won(j.amount)}` : ""}{calc != null && p.settle?.mode !== "unit" ? ` · ${lbl.label} ${won(calc)}` : ""}</span>
                  <span className="flex items-center gap-2">
                    <span className={s?.status === "objected" ? "font-semibold text-red-700" : !s && signed && m < cur ? "font-semibold text-[#c2410c]" : "text-slate-600"}>{st}</span>
                    {s && <a className="text-[#23392f] underline" href={stmtUrl(s.token)} target="_blank" rel="noopener noreferrer">보기</a>}
                  </span>
                </div>
                {j?.base != null && j.base !== j.amount && <p className="text-xs text-slate-500">부가세 기준을 정산 조건에 맞춰 {won(j.base)}로 계산했어요.</p>}
                {j?.rateDiff && <p className="text-xs font-semibold text-amber-800">일정에 적힌 요율이 정산 조건과 다른 일감이 있어요. 정산서는 서명한 조건({p.settle?.rate}%)으로 계산해요.</p>}
                {s && <PaidPanel p={p} month={m} s={s} onDone={reload} />}
              </li>
            );
          })}
        </ul>
        {!(p.months ?? []).length && !Object.keys(p.stmt_months ?? {}).length && <p className="text-sm text-slate-500">최근 6개월 일정에 이 업체 일감이 없어요.</p>}
        {portal && myJobs.some((x) => ["contracted", "working", "done"].includes(x.status)) && <p className="text-xs text-slate-500">업체가 맡긴 현장도 계약서 앱 일정에 이 업체 이름({p.name})을 적어야 정산서에 들어가요.</p>}
        {signed ? (stmtOpen ? <StatementMaker p={p} month={typeof stmtOpen === "string" ? stmtOpen : undefined} onDone={reload} /> : (
          <button type="button" className={`${btn} justify-self-start`} onClick={() => setStmtOpen(true)}>월 정산서 만들기</button>
        )) : <p className="text-sm text-slate-500">가입 서명을 받은 뒤에 정산서를 만들 수 있어요.</p>}
      </Section>

      <Section id="join" title="가입 (약관·정산 조건 서명)">
        <p className="text-sm">
          {!p.join ? "아직 가입 링크를 만들지 않았어요."
            : signed ? `${date(p.join.signed_at)}에 서명했어요.${p.join.biz ? ` 국세청 조회: ${p.join.biz}.` : ""}${p.join.idv ? " 대표자 본인인증 완료." : ""}`
            : `가입 링크를 ${date(p.join.expires_at)}까지 열어 두었어요. 업체가 ${p.join.views}번 열었고 아직 서명 전이에요.`}
        </p>
        {inviting ? <InvitePanel p={p} idvLive={!!list.idv_live} onDone={reload} /> : (
          <div className="grid gap-1">
            <button type="button" className={`${signed ? ghost : btn} justify-self-start`} onClick={() => setInviting(true)}>{signed ? "바뀐 조건으로 다시 서명 받기" : p.join ? "가입 링크 새로 만들기" : "가입 링크 만들기"}</button>
            {signed && <p className="text-xs text-slate-500">정산 조건이나 약관을 바꿨을 때만 써요. 먼저 서명한 문서는 그대로 남아요.</p>}
          </div>
        )}
      </Section>

      {portal && reqJobs === 0 && jobsSection}

      {portal && (
        <Section id="accounts" title="업체 계정">
          <p className="text-sm text-slate-600">업체 담당자가 홈페이지 &quot;업체 전용&quot;에서 로그인해 현장을 맡기고 진행 상황을 봐요.</p>
          <AccountsPanel p={p} onSaved={reload} />
        </Section>
      )}

      <Section title="정산 조건" aside={!editing && <button type="button" className={ghost} onClick={() => setEditing(true)}>고치기</button>}>
        {editing ? (
          <EditPanel p={p} kinds={list.kinds} onClose={() => setEditing(false)} onSaved={(m) => { setEditing(false); setNote(m); reload(); }} />
        ) : (
          <>
            <p className="text-sm">{settleLine(p.settle)}</p>
            <p className="text-sm text-slate-600">{KIND_DESC[p.kind]}</p>
            <details className="text-sm"><summary className="cursor-pointer font-semibold text-slate-700">조건 자세히 보기</summary>
            <table className="w-full text-sm"><tbody>
              {settleRows(p.settle).map(([k, v]) => <tr key={k} className="border-t border-slate-100 align-top"><th className="w-24 py-1.5 pr-2 text-left font-semibold text-slate-600">{k}</th><td className="py-1.5">{v}</td></tr>)}
            </tbody></table></details>
            {p.memo && <p className="rounded-lg bg-slate-50 p-2 text-sm">메모: {p.memo}</p>}
          </>
        )}
      </Section>

      <Section title="증거 기록" aside={<button type="button" className={ghost} onClick={() => setShowLog((v) => !v)}>{showLog ? "접기" : "보기"}</button>}>
        <p className="text-sm text-slate-600">가입 서명, 사업자 조회, 본인인증, 정산서, 계정 발급이 지울 수 없게 남아요. 다툼이 생기면 이 화면을 인쇄해 쓰면 돼요.</p>
        {showLog && <EvidencePanel p={p} />}
      </Section>
    </main>
  );
}
