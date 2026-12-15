"use client";

// 업체 관리 첫 화면. 업체 명부는 하나(계약서 DB의 ptn_partners)다.
// 탭: 할 일 · 업체 · 현장 · 정산. 목록은 한 줄씩, 입력은 아래에서 올라오는 시트에서 한다.
// 업체 한 곳의 모든 일은 업체 상세(/admin/partners/[id])에서 한다.

import { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  KIND_LABEL, PTN_KINDS, SELF_JOIN, STATUS_LABEL, addMonth, calcLabel, dayText, monthCalc, monthLabel, nextAction, payDate, ptnTodoHref, ptnTodos, seoulMonth, settleLine,
  type PtnKind, type PtnList, type PtnPartner,
} from "@/lib/ptnShared";
import { JOB_STATUS_TEXT } from "@/lib/partnerShared";
import { LEAD_STAGE_LABEL } from "@/lib/leadShared";
import { AddPartner, ConnectCard, JobForm, PAY_WAIT_TEXT, btnBlock, call, copy, errMsg, ghost, input, usePartners, usePayApprovals, type Job } from "./parts";
import { MonthSheetBody, monthState } from "./sheets";
import { Empty, Group, PageHead, Row, Segmented, Sheet, wonText, type Tone } from "./ui";
import { AddButton, FilterChips, ListLayout, Page, SearchBox, Skeleton, Icon } from "../ds";

type Tab = "todo" | "list" | "jobs" | "month";

function useTab(): [Tab, (t: Tab) => void] {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const t = sp.get("tab");
  const tab: Tab = t === "list" || t === "jobs" || t === "month" ? t : "todo";
  return [tab, (n: Tab) => router.replace(`${path}${n === "todo" ? "" : `?tab=${n}`}`, { scroll: false })];
}

const statusTone = (p: PtnPartner): Tone => (p.status === "review" ? "urgent" : p.status === "active" ? "done" : p.status === "stopped" ? "none" : "wait");

// ── 할 일 ──────────────────────────────────────────────────────────────────
function FoundForm({ co, jobs, amount, partners, onSaved }: { co: string; jobs: number; amount: number; partners: PtnPartner[]; onSaved: () => void }) {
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
        if (!p) { setMsg("어느 업체인지 골라 주세요."); return; }
        await call("/api/admin/partners", "POST", { id: p.id, aliases: [...p.aliases, co] });
      }
      onSaved();
    } catch (e) { setMsg(errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <div className="grid gap-4">
      <p className="text-[15px] text-[#4e5968]">계약서 앱 일정에 <b className="text-[#191f28]">{co}</b> 일감이 {jobs}건({wonText(amount)}) 있는데 업체 명부에 없어요.</p>
      <Segmented label="처리 방법" value={mode} onChange={setMode} items={[{ key: "new", label: "새 업체로 등록" }, { key: "alias", label: "있는 업체의 다른 이름" }]} />
      {mode === "new" ? (
        <label className="block text-[13px] font-medium text-[#6b7684]">업체 종류<select className={input} value={k} onChange={(e) => setK(e.target.value as PtnKind)}>{PTN_KINDS.map((x) => <option key={x} value={x}>{KIND_LABEL[x]}</option>)}</select></label>
      ) : (
        <label className="block text-[13px] font-medium text-[#6b7684]">어느 업체인가요<select className={input} value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="">업체 고르기</option>
          {partners.map((x) => <option key={x.id} value={x.id}>{x.name} ({KIND_LABEL[x.kind]})</option>)}
        </select></label>
      )}
      <button type="button" className={btnBlock} disabled={busy} onClick={reg}>{mode === "new" ? "등록하기" : "다른 이름으로 넣기"}</button>
      {msg && <p className="text-center text-[15px] text-[#d22030]">{msg}</p>}
    </div>
  );
}

type SheetState = { kind: "job"; job: Job } | { kind: "found"; co: string } | { kind: "approve"; p: PtnPartner } | { kind: "month"; p: PtnPartner; month: string } | { kind: "add"; name?: string } | { kind: "selfjoin" } | null;

function TodoTab({ list, jobs, base, open }: { list: PtnList; jobs: Job[]; base: string; open: (s: SheetState) => void }) {
  const todos = ptnTodos(list, jobs);
  const reqJobs = jobs.filter((j) => j.status === "requested" && !j.org_is_test && !j.lead);
  const partnerTodos = todos.filter((t) => t.partnerId);
  const locked = list.data.filter((p) => { const k = nextAction(p, !!list.idv_live); return !p.test && (k.kind === "invite" || k.kind === "reinvite") && k.locked; }).length;
  const lockNote = locked > 0 ? `업체 ${locked}곳은 가입 링크를 아직 못 보내요. 가입할 때 하는 휴대폰 본인확인 서비스 연결이 끝나면 보낼 수 있어요. 업체 정보 정리·담당자 계정·현장 요청은 지금도 돼요.` : undefined;
  if (!todos.length) return <div className="grid gap-2"><Empty title="지금 처리할 업체 일이 없어요" text="견적 요청, 가입 승인, 정산서, 지급이 생기면 여기에 떠요." />{lockNote && <p className="px-1 text-[13px] text-[#6b7684]">{lockNote}</p>}</div>;
  return (
    <div className="grid gap-6 wide:grid-cols-2 wide:items-start">
      <div className="grid gap-6">
      {reqJobs.length > 0 && (
        <Group title={`견적 요청 ${reqJobs.length}`}>
          {reqJobs.map((j) => <Row key={j.id} tone="urgent" title={j.data.title} sub={`${j.org_name} · ${j.data.addr ?? ""}`} onClick={() => open({ kind: "job", job: j })} />)}
        </Group>
      )}
      {partnerTodos.length > 0 && (
        <Group title={`업체 ${partnerTodos.length}`} footer={lockNote}>
          {partnerTodos.map((t) => {
            const p = list.data.find((x) => x.id === t.partnerId)!;
            const tone: Tone = t.tone === "urgent" ? "urgent" : t.tone === "info" ? "none" : "wait"; // 오늘 화면과 같은 점 색
            if (t.action === "approve") return <Row key={t.id} tone={tone} title={t.title} sub={t.detail} onClick={() => open({ kind: "approve", p })} />;
            if ((t.action === "statement" || t.action === "pay" || t.action === "objection") && t.month) return <Row key={t.id} tone={tone} title={t.title} sub={t.detail} onClick={() => open({ kind: "month", p, month: t.month! })} />;
            return <Row key={t.id} tone={tone} title={t.title} sub={t.detail} href={ptnTodoHref(t, base)} />;
          })}
        </Group>
      )}
      {!partnerTodos.length && lockNote && <p className="-mt-4 px-1 text-[13px] text-[#6b7684]">{lockNote}</p>}
      </div>
      {list.found.length > 0 && (
        <Group title={`등록 안 된 업체 이름 ${list.found.length}`} footer="계약서 앱 일정에 적혔는데 업체 목록에 없는 이름이에요. 눌러서 새로 등록하거나 있는 업체에 묶어 주세요.">
          {list.found.map((f) => <Row key={f.co} tone="none" title={f.co} sub={`일감 ${f.jobs}건`} right={wonText(f.amount)} onClick={() => open({ kind: "found", co: f.co })} />)}
        </Group>
      )}
    </div>
  );
}

// ── 업체 ───────────────────────────────────────────────────────────────────
function ListTab({ list, base, open }: { list: PtnList; base: string; open: (s: SheetState) => void }) {
  const [kind, setKind] = useState<PtnKind | "all">("all");
  const [q, setQ] = useState("");
  const [showTest, setShowTest] = useState(false);
  const testCount = list.data.filter((p) => p.test).length;
  const norm = (s: string) => s.replace(/\s/g, "").toLowerCase();
  const match = (p: PtnPartner) => !q || [p.name, ...p.aliases, p.phone ?? "", p.bizno ?? ""].some((x) => norm(x).includes(norm(q)));
  const base1 = list.data.filter((p) => (showTest || !p.test) && match(p));
  const shown = base1.filter((p) => kind === "all" || p.kind === kind);
  const count = (k: PtnKind | "all") => base1.filter((p) => k === "all" || p.kind === k).length;
  return (
    <ListLayout side={<>
        <SearchBox value={q} onChange={setQ} placeholder="이름·다른 이름·연락처로 찾기" label="업체 찾기" />
        <FilterChips label="업체 종류" value={kind} onChange={setKind}
          items={[{ key: "all" as const, label: "전체", count: count("all") }, ...PTN_KINDS.map((k) => ({ key: k as PtnKind | "all", label: KIND_LABEL[k], count: count(k) }))]} />
        {testCount > 0 && (
          <label className="flex min-h-11 items-center gap-2 px-1 text-[14px] text-[#4e5968]"><input type="checkbox" className="h-5 w-5 accent-[#23392f]" checked={showTest} onChange={(e) => setShowTest(e.target.checked)} /> 연습용 업체도 보기 ({testCount}곳)</label>
        )}
      </>}>
      {shown.length ? (
        <Group>
          {shown.map((p) => {
            const a = nextAction(p, !!list.idv_live);
            const act = !["none", "wait_sign", "wait_stmt", "stopped"].includes(a.kind) && !("locked" in a && a.locked);
            return <Row key={p.id} href={`${base}/partners/${p.id}`} tone={act ? "urgent" : statusTone(p)} chip={p.test ? { text: "연습", tone: "neutral" } : undefined} title={p.name}
              sub={act ? a.text : `${KIND_LABEL[p.kind]} · ${settleLine(p.settle)}`} rightSub={STATUS_LABEL[p.status]} />;
          })}
        </Group>
      ) : <Empty title={q ? "찾는 업체가 없어요" : "아직 없어요"} />}
      <Group>
        <Row title="업체가 직접 가입 신청하는 주소" sub="고객사·소개처용, 신청하면 할 일에 떠요" onClick={() => open({ kind: "selfjoin" })} />
      </Group>
    </ListLayout>
  );
}

// ── 현장 ───────────────────────────────────────────────────────────────────
function JobsTab({ jobs: all, open }: { jobs: Job[]; open: (s: SheetState) => void }) {
  const [showDone, setShowDone] = useState(false);
  // 연습용 업체가 맡긴 현장은 업체 목록처럼 기본으로 숨긴다
  const [showTest, setShowTest] = useState(false);
  const testN = all.filter((j) => j.org_is_test).length;
  const jobs = all.filter((j) => showTest || !j.org_is_test);
  // 상담으로 이어진 요청은 상담 진행을 따른다(새 요청 칸에서 빠지고, 보류·취소면 끝난 현장)
  const ended = (j: Job) => j.status === "done" || j.status === "canceled" || j.lead?.status === "lost";
  const req = jobs.filter((j) => j.status === "requested" && !j.lead);
  const done = jobs.filter(ended);
  const going = jobs.filter((j) => !ended(j) && (j.lead || ["quoted", "contracted", "working"].includes(j.status)));
  const row = (j: Job, tone: Tone) => (
    <Row key={j.id} tone={tone} title={j.data.title} sub={`${j.org_name}${j.org_is_test ? " (연습용)" : ""} · ${j.lead ? `상담으로 넘어감 · ${LEAD_STAGE_LABEL[j.lead.status]}${j.lead.assigned ? "" : " · 담당 미정"}` : JOB_STATUS_TEXT[j.status]}${j.contract?.no ? ` · ${j.contract.no}` : ""}`}
      right={j.quote_total != null ? wonText(j.quote_total) : undefined} onClick={() => open({ kind: "job", job: j })} />
  );
  const testBox = testN > 0 && <label className="flex min-h-11 items-center gap-2 px-1 text-[14px] text-[#4e5968] wide:col-span-2"><input type="checkbox" className="h-5 w-5 accent-[#23392f]" checked={showTest} onChange={(e) => setShowTest(e.target.checked)} /> 연습용 업체도 보기 ({testN}건)</label>;
  if (!jobs.length) return <div className="grid gap-2"><Empty title="업체가 맡긴 현장이 아직 없어요" text="업체 계정으로 맡긴 현장이 여기 모여요." />{testBox}</div>;
  return (
    <div className="grid gap-6 wide:grid-cols-2 wide:items-start">
      <Group title={`새 요청 ${req.length}`}>{req.length ? req.map((j) => row(j, "urgent")) : <Row title={<span className="font-medium text-[#8b95a1]">새 견적 요청이 없어요</span>} />}</Group>
      <Group title={`진행 중 ${going.length}`}>{going.length ? going.map((j) => row(j, "wait")) : <Row title={<span className="font-medium text-[#8b95a1]">진행 중인 업체 현장이 없어요</span>} />}</Group>
      {done.length > 0 && (showDone
        ? <Group title={`끝난 현장 ${done.length}`}>{done.map((j) => row(j, "done"))}</Group>
        : <button type="button" className={`${ghost} justify-self-center wide:col-span-2`} onClick={() => setShowDone(true)}>끝난 현장 {done.length}건 보기</button>)}
      {testBox}
    </div>
  );
}

// ── 정산 ───────────────────────────────────────────────────────────────────
function MonthTab({ list, open }: { list: PtnList; open: (s: SheetState) => void }) {
  const cur = seoulMonth();
  const [month, setMonth] = useState(addMonth(cur, -1));
  const [showTest, setShowTest] = useState(false);
  const payWait = usePayApprovals();
  const rows = list.data
    .filter((p) => showTest || !p.test)
    .map((p) => {
      const m = (p.months ?? []).find((x) => x.month === month);
      const s = (p.stmt_months ?? {})[month];
      return { p, m, s, calc: s?.calc ?? monthCalc(m, p.settle) };
    })
    .filter((r) => r.m || r.s || (r.p.test && r.p.join?.status === "signed"));
  const pay = rows.filter((r) => calcLabel(r.p.settle).dir === "pay").reduce((a, r) => a + (Number(r.calc) || 0), 0);
  const cli = rows.filter((r) => r.p.settle?.mode === "discount" && r.m);
  const receive = cli.reduce((a, r) => a + (Number(r.m!.amount) || 0) - (Number(r.calc) || 0), 0);
  const signed = rows.filter((r) => r.p.join?.status === "signed");
  const sent = signed.filter((r) => r.s).length;
  const paid = rows.filter((r) => r.s?.paid).length;
  const minMonth = addMonth(cur, -5);
  return (
    <ListLayout side={<>
      <div className="flex items-center justify-between rounded-2xl bg-white p-1.5">
        <button type="button" className="grid h-10 w-10 place-items-center rounded-xl text-xl text-[#4e5968] disabled:opacity-30" disabled={month <= minMonth} onClick={() => setMonth(addMonth(month, -1))} aria-label="이전 달"><Icon name="back" size={22} /></button>
        <p className="text-[17px] font-bold">{month.slice(0, 4)}년 {monthLabel(month)}{month === cur ? " (진행 중)" : ""}</p>
        <button type="button" className="grid h-10 w-10 place-items-center rounded-xl text-xl text-[#4e5968] disabled:opacity-30" disabled={month >= cur} onClick={() => setMonth(addMonth(month, 1))} aria-label="다음 달"><Icon name="chev" size={22} /></button>
      </div>
      <div className="grid gap-1 rounded-2xl bg-white px-4 py-3 text-[14px]">
        <p className="flex justify-between gap-3"><span className="text-[#6b7684]">정산서 보내기</span><b className="font-semibold tabular-nums">{dayText(`${addMonth(month, 1)}-05`)}까지</b></p>
        <p className="flex justify-between gap-3"><span className="text-[#6b7684]">수수료 지급·고객사 입금</span><b className="font-semibold tabular-nums">{dayText(payDate(month))}</b></p>
        {list.data.some((p) => p.settle?.mode === "referral") && <p className="flex justify-between gap-3"><span className="text-[#6b7684]">소개 수수료</span><b className="font-semibold tabular-nums">{dayText(payDate(month, "referral"))}</b></p>}
      </div>
      <div className="grid grid-cols-2 gap-2 wide:grid-cols-1">
        <a href="#settle-pay" className="rounded-2xl bg-white p-4 active:bg-[#f9fafb]"><p className="text-[13px] text-[#6b7684]">다다가 줄 돈</p><p className="mt-1 text-xl font-bold tabular-nums text-[#d22030]">{wonText(pay)}</p></a>
        <a href="#settle-receive" className="rounded-2xl bg-white p-4 active:bg-[#f9fafb]"><p className="text-[13px] text-[#6b7684]">고객사에서 받을 돈</p><p className="mt-1 text-xl font-bold tabular-nums text-[#0e7a3e]">{wonText(receive)}</p></a>
        <p className="col-span-2 px-1 text-[13px] text-[#6b7684] wide:col-span-1">
          {signed.length ? `정산서 ${sent}/${signed.length}곳 보냄 · 지급·입금 기록 ${paid}곳` : "가입 서명한 업체가 아직 없어요"}
          {rows.length > signed.length ? ` · 가입 전 ${rows.length - signed.length}곳` : ""}
        </p>
      </div>
      <label className="flex min-h-11 items-center gap-2 px-1 text-[14px] text-[#4e5968]"><input type="checkbox" className="h-5 w-5 accent-[#23392f]" checked={showTest} onChange={(e) => setShowTest(e.target.checked)} /> 연습용 업체도 보기</label>
    </>}>
      {rows.length ? (
        <>
          {[
            { id: "settle-pay", title: "다다가 줄 돈 (일감 업체·소개처 수수료)", rows: rows.filter((r) => calcLabel(r.p.settle).dir === "pay"), sign: "", color: "text-[#d22030]" },
            { id: "settle-receive", title: "고객사에서 받을 돈 (할인 뺀 금액)", rows: rows.filter((r) => r.p.settle?.mode === "discount"), sign: "", color: "text-[#0e7a3e]" },
            { id: "settle-unit", title: "외주 협력업체 (건별 단가)", rows: rows.filter((r) => calcLabel(r.p.settle).dir !== "pay" && r.p.settle?.mode !== "discount"), sign: "", color: "" },
          ].filter((g) => g.rows.length).map((g) => (
            <Group key={g.id} id={g.id} title={g.title}>
              {g.rows.map((r) => {
                const st = monthState(r.p, month);
                const blocked = r.p.join?.status !== "signed" && !(r.p.stmt_months ?? {})[month] && month < cur;
                const amount = r.p.settle?.mode === "discount" ? (r.m ? (Number(r.m.amount) || 0) - (Number(r.calc) || 0) : null) : r.p.settle?.mode !== "unit" ? r.calc : null;
                const pw = payWait[`${r.p.id}:${month}`];
                return <Row key={r.p.id} tone={blocked ? undefined : st.tone} chip={blocked ? { text: "가입 전", tone: "warn" } : pw ? { text: pw === "pending" ? "승인 기다림" : "승인됨", tone: pw === "pending" ? "warn" : "success" } : r.p.test ? { text: "연습", tone: "neutral" } : undefined} title={r.p.name} sub={pw ? PAY_WAIT_TEXT[pw] : st.text}
                  right={amount != null ? <span className={g.color}>{g.sign}{wonText(amount)}</span> : undefined}
                  rightSub={r.m ? `${r.m.count}건${r.p.settle?.mode === "discount" ? ` · 할인 ${wonText(r.calc)}` : ""}` : undefined}
                  onClick={() => open({ kind: "month", p: r.p, month })} />;
              })}
            </Group>
          ))}
          <p className="px-1 text-[13px] leading-snug text-[#8b95a1]">계약서 앱 일정에 적힌 업체 일감 기준이에요. 이 달 정산서는 {Number(addMonth(month, 1).slice(5))}월 5일까지 보내요. 쉬는 날은 피해서 날짜를 계산했어요.</p>
        </>
      ) : <Empty title={`${monthLabel(month)}에는 업체 일감이 없어요`} text="계약서 앱 일정에 업체 이름이 적힌 일감이 여기 모여요." />}
    </ListLayout>
  );
}

// ── 화면 ───────────────────────────────────────────────────────────────────
export default function PartnersAdmin({ base = "/admin" }: { base?: string }) {
  const { list, jobs, err, needConnect, load } = usePartners();
  const router = useRouter();
  const [tab, setTab] = useTab();
  const sp = useSearchParams();
  // 영업 화면 '업체로 등록'에서 오면 이름을 채운 등록 시트를 바로 연다 (?add=1&name=…)
  const [sheet, setSheet] = useState<SheetState>(() => (sp.get("add") === "1" ? { kind: "add", name: (sp.get("name") ?? "").slice(0, 60) } : null));
  const [msg, setMsg] = useState("");
  const close = () => setSheet(null);
  const reload = () => void load();
  const todoCount = useMemo(() => (list ? ptnTodos(list, jobs).length : 0), [list, jobs]);
  const reqCount = jobs.filter((j) => j.status === "requested" && !j.org_is_test && !j.lead).length;
  const real = list?.data.filter((p) => !p.test) ?? [];
  // 시트가 열린 뒤 목록을 다시 불러오면 최신 업체 정보로 바꿔 보여 준다
  const live = (p: PtnPartner) => list?.data.find((x) => x.id === p.id) ?? p;
  const open = (s: SheetState) => { setMsg(""); setSheet(s); };

  async function approve(p: PtnPartner) {
    try { await call("/api/admin/partners", "POST", { id: p.id, status: "active" }); close(); reload(); } catch (e) { setMsg(errMsg(e)); }
  }

  let sheetTitle = "";
  let sheetBody: React.ReactNode = null;
  if (sheet?.kind === "job") { sheetTitle = sheet.job.status === "requested" && !sheet.job.lead ? "견적 요청" : "업체 현장"; sheetBody = <JobForm key={sheet.job.id} j={sheet.job} base={base} onLinked={reload} onSaved={() => { close(); reload(); }} />; }
  else if (sheet?.kind === "found" && list) { const f = list.found.find((x) => x.co === sheet.co); sheetTitle = "등록 안 된 업체 이름"; sheetBody = f ? <FoundForm {...f} partners={real} onSaved={() => { close(); reload(); }} /> : <p>이미 정리됐어요.</p>; }
  else if (sheet?.kind === "approve") {
    const p = live(sheet.p); sheetTitle = "가입 신청 승인";
    sheetBody = (
      <div className="grid gap-4">
        <Group>
          <Row title="업체" right={p.name} />
          <Row title="종류" right={KIND_LABEL[p.kind]} />
          {p.phone && <Row title="연락처" right={<a href={`tel:${p.phone}`} className="text-[#23392f] underline">{p.phone}</a>} />}
          <Row title="정산 조건" right={settleLine(p.settle)} />
        </Group>
        <button type="button" className={btnBlock} onClick={() => approve(p)}>승인하기</button>
        <button type="button" className={`${ghost} w-full`} onClick={() => router.push(`${base}/partners/${p.id}`)}>업체 자세히 보기</button>
        {msg && <p className="text-center text-[15px] text-[#d22030]">{msg}</p>}
      </div>
    );
  } else if (sheet?.kind === "month") { const p = live(sheet.p); sheetTitle = `${p.name} · ${monthLabel(sheet.month)} 정산`; sheetBody = <MonthSheetBody p={p} month={sheet.month} onDone={reload} base={base} />; }
  else if (sheet?.kind === "add") { sheetTitle = "새 업체 등록"; sheetBody = <AddPartner kind="jobgiver" name={sheet.name ?? ""} onClose={close} onSaved={(_, id) => { close(); reload(); router.push(`${base}/partners/${id}`); }} />; }
  else if (sheet?.kind === "selfjoin") {
    sheetTitle = "직접 가입 신청 주소";
    sheetBody = (
      <div className="grid gap-4">
        <p className="text-[15px] text-[#4e5968]">홈페이지나 문자로 알려 주면 업체가 직접 신청해요. 신청한 업체는 &quot;승인 대기&quot;로 들어오고 할 일에 떠요.</p>
        <Group>
          <Row title="고객사" sub={<span className="break-all">{SELF_JOIN.client}</span>} onClick={() => copy(SELF_JOIN.client, setMsg)} />
          <Row title="소개처" sub={<span className="break-all">{SELF_JOIN.referrer}</span>} onClick={() => copy(SELF_JOIN.referrer, setMsg)} />
        </Group>
        <p className="px-1 text-[13px] text-[#6b7684]">{msg || "줄을 누르면 주소가 복사돼요."}</p>
      </div>
    );
  }

  return (
    <Page wide>
      <PageHead section="partners" badge back={{ href: `${base}/more`, label: "전체", pcHide: true }} title="업체" sub={list ? `할 일 ${todoCount}건 · 업체 ${real.length}곳` : undefined}
        right={list ? <AddButton label="새 업체" onClick={() => setSheet({ kind: "add" })} /> : undefined} />
      {err && <p className="rounded-2xl bg-[#fff4e0] p-4 text-[15px] text-[#a35c00]">{err}</p>}
      {needConnect && <ConnectCard onDone={reload} />}
      <div className="sticky top-[57px] z-10 -mx-4 bg-[#f2f4f6] px-4 py-2">
        <div><Segmented label="업체 화면" value={tab} onChange={setTab} items={[
          { key: "todo", label: "할 일", count: todoCount },
          { key: "list", label: "업체" },
          { key: "jobs", label: "현장", count: reqCount },
          { key: "month", label: "정산" },
        ]} /></div>
      </div>
      {!list ? <Skeleton rows={4} /> : (
        <>
          {tab === "todo" && <TodoTab list={list} jobs={jobs} base={base} open={open} />}
          {tab === "list" && <ListTab list={list} base={base} open={open} />}
          {tab === "jobs" && <JobsTab jobs={jobs} open={open} />}
          {tab === "month" && <MonthTab list={list} open={open} />}
        </>
      )}
      <Sheet open={!!sheet} title={sheetTitle} onClose={close}>{sheetBody}</Sheet>
    </Page>
  );
}
