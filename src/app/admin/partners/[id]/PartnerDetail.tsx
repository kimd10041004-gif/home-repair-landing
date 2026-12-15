"use client";

// 업체 한 곳의 화면.
// 맨 위: 이름·종류·상태, 다음 할 일 하나(버튼 하나).
// 아래: 현장 요청 · 월 정산 · 업체 정보(정산 조건, 가입, 담당자 계정, 연락처, 증거 기록)를 한 줄씩. 누르면 아래에서 시트가 올라온다.

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { JOB_STATUS_TEXT } from "@/lib/partnerShared";
import {
  KIND_DESC, KIND_LABEL, PORTAL_KINDS, STATUS_LABEL, addMonth, calcLabel, monthCalc, monthLabel, nextAction, partnerSteps, seoulMonth, settleLine, settleRows,
  type PtnPartner,
} from "@/lib/ptnShared";
import { LEAD_STAGE_LABEL } from "@/lib/leadShared";
import { AccountsPanel, ConnectCard, EditPanel, EvidencePanel, InvitePanel, JobForm, PAY_WAIT_TEXT, btnBlock, call, date, errMsg, ghost, usePartners, usePayApprovals, type Job } from "../parts";
import { MonthSheetBody, monthState } from "../sheets";
import { Group, NextCard, PageHead, Row, Sheet, wonText, type Tone } from "../ui";
import { Skeleton, Icon, ContactBar, DetailLayout, Page, Slot } from "../../ds";
import QuoteRulePanel from "../QuoteRulePanel";
import { ruleSummary, type PartnerQuoteRule } from "@/lib/partnerQuote";
import { LEAD_STATUS_LABEL, type Lead } from "@/lib/leadShared";

type SheetKey = { k: "month"; month: string } | { k: "job"; job: Job } | { k: "join" } | { k: "accounts" } | { k: "settle" } | { k: "edit" } | { k: "evidence" } | { k: "info" } | { k: "qrule" } | null;

function Steps({ p }: { p: PtnPartner }) {
  const steps = partnerSteps(p);
  const cur = steps.findIndex((s) => !s.done);
  return (
    <ol className="flex flex-wrap gap-x-3 gap-y-1 text-[13px]" aria-label="진행 단계">
      {steps.map((s, i) => (
        <li key={s.key} className={s.done ? "text-[#0e7a3e]" : i === cur ? "font-semibold text-[#191f28]" : "text-[#8b95a1]"}>{s.done ? <Icon name="check" size={14} className="mr-1 inline -mt-0.5" /> : `${i + 1}. `}{s.label}</li>
      ))}
    </ol>
  );
}

export default function PartnerDetail({ id, base = "/admin" }: { id: string; base?: string }) {
  const { list, jobs, err, needConnect, load } = usePartners();
  const sp = useSearchParams();
  const [sheet, setSheet] = useState<SheetKey>(null);
  const [note, setNote] = useState("");
  const [allMonths, setAllMonths] = useState(false);
  const handled = useRef(false);
  const p = list?.data.find((x) => x.id === id);
  const payWait = usePayApprovals();
  const myJobs = jobs.filter((j) => j.org_id === id);
  const reload = () => void load();
  const close = () => setSheet(null);
  // 견적 기준 한 줄 요약(업체 정보 줄에 보여 줌)
  const [qrule, setQrule] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/admin/partners/${id}/quote-rule`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
      .then((x: { rule?: PartnerQuoteRule } | null) => live && setQrule(x ? ruleSummary(x.rule) : null)).catch(() => undefined);
    return () => { live = false; };
  }, [id]);

  // 이 업체와 이은 계약서(계약서 '업체 일감') — 서명 끝난 것이 월 정산에 들어간다
  const [docs, setDocs] = useState<{ id: string; no: string | null; title: string; month: string; status: string; base: number; fromQuote: boolean }[] | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/admin/partners/${id}/docs`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
      .then((x) => live && setDocs(Array.isArray(x?.items) ? x.items : null)).catch(() => undefined);
    return () => { live = false; };
  }, [id]);

  // 이 업체에서 받은 상담(상담을 볼 수 있는 사람에게만). 진행 중인 것이 위로
  const [leads, setLeads] = useState<Lead[] | null>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/admin/leads", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
      .then((x) => live && setLeads(Array.isArray(x) ? (x as Lead[]).filter((l) => l.partner?.id === id) : null)).catch(() => undefined);
    return () => { live = false; };
  }, [id]);
  const openLead = (l: Lead) => l.status !== "won" && l.status !== "lost";
  const shownLeads = (leads ?? []).slice().sort((a, z) => Number(openLead(z)) - Number(openLead(a)) || z.createdAt.localeCompare(a.createdAt));

  // 할 일에서 눌러 들어오면 그 일의 시트를 바로 연다 (?do=…&m=…)
  useEffect(() => {
    if (!p || handled.current) return;
    handled.current = true;
    if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: "start" });
    const want = sp.get("do");
    const m = sp.get("m");
    const req = myJobs.find((j) => j.status === "requested");
    const next: SheetKey =
      want === "invite" || want === "reinvite" ? { k: "join" }
      : (want === "statement" || want === "objection" || want === "pay") && m ? { k: "month", month: m }
      : want === "account" ? { k: "accounts" }
      : want === "jobs" && req ? { k: "job", job: req } : null;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (next) setSheet(next);
  }, [p, sp, myJobs]);

  if (!list) return <div className="mx-auto max-w-2xl px-4 pt-5"><Skeleton rows={4} /></div>;
  if (!p) return (
    <div className="mx-auto grid max-w-2xl gap-4 px-4 pb-32 pt-5">
      <PageHead section="partners" title="업체" back={{ href: `${base}/partners?tab=list`, label: "업체" }} />
      {err && <p className="rounded-2xl bg-[#fff4e0] p-4 text-[15px] text-[#a35c00]">{err}</p>}
      {needConnect ? <ConnectCard onDone={reload} /> : !err && <p className="text-[15px] text-[#4e5968]">업체를 찾을 수 없어요. 지워졌거나 주소가 잘못됐어요.</p>}
    </div>
  );

  const portal = PORTAL_KINDS.includes(p.kind);
  const signed = p.join?.status === "signed";
  const cur = seoulMonth();
  const reqJobs = myJobs.filter((j) => j.status === "requested" && !j.lead);
  const a0 = nextAction(p, !!list.idv_live);
  // 업체가 맡긴 견적 요청이 있으면 그게 먼저다
  const a = reqJobs.length && (a0.kind === "none" || a0.kind === "wait_stmt" || a0.kind === "account")
    ? ({ kind: "jobs", text: `견적 요청 ${reqJobs.length}건이 와 있어요. 견적 금액을 넣어 주세요.` } as const) : a0;
  const lbl = calcLabel(p.settle);
  const months = Array.from({ length: 6 }, (_, i) => addMonth(cur, -i)).filter((m) => (p.months ?? []).some((x) => x.month === m) || (p.stmt_months ?? {})[m]);
  const shownMonths = allMonths ? months : months.slice(0, 3);
  const total6 = (p.months ?? []).reduce((s, m) => s + (Number(m.amount) || 0), 0);

  async function approve() {
    try { await call("/api/admin/partners", "POST", { id: p!.id, status: "active" }); setNote("승인했어요."); reload(); } catch (e) { setNote(errMsg(e)); }
  }

  const tone: Tone = a.kind === "none" || a.kind === "wait_sign" || a.kind === "wait_stmt" ? "none" : a.kind === "stopped" ? "none" : a.kind === "objection" || a.kind === "approve" ? "urgent" : "wait";
  let primary: React.ReactNode = null;
  if (a.kind === "approve") primary = <button type="button" className={btnBlock} onClick={approve}>승인하기</button>;
  else if ((a.kind === "invite" || a.kind === "reinvite") && !a.locked) primary = <button type="button" className={btnBlock} onClick={() => setSheet({ k: "join" })}>가입 링크 만들기</button>;
  else if (a.kind === "account") primary = <button type="button" className={btnBlock} onClick={() => setSheet({ k: "accounts" })}>담당자 계정 만들기</button>;
  else if (a.kind === "statement") primary = <button type="button" className={btnBlock} onClick={() => setSheet({ k: "month", month: a.month })}>{monthLabel(a.month)} 정산서 만들기</button>;
  else if (a.kind === "objection") primary = <button type="button" className={btnBlock} onClick={() => setSheet({ k: "month", month: a.month })}>이의 내용 보기</button>;
  else if (a.kind === "pay") primary = <button type="button" className={btnBlock} onClick={() => setSheet({ k: "month", month: a.month })}>{p.settle?.mode === "discount" ? "입금 확인 기록" : "지급 완료 기록"}</button>;
  else if ((a.kind === "invite" || a.kind === "reinvite") && a.locked) primary = <button type="button" className={`${ghost} w-full`} onClick={() => setSheet({ k: "info" })}>기본 정보 정리하기</button>;
  else if (a.kind === "jobs") primary = <button type="button" className={btnBlock} onClick={() => setSheet({ k: "job", job: reqJobs[0] })}>견적 넣기</button>;

  const joinText = !p.join ? "가입 링크 안 보냄" : signed ? `서명 ${date(p.join.signed_at)}` : `서명 기다림 · ${date(p.join.expires_at)}까지`;
  const activeUsers = (p.users ?? []).filter((u) => u.active).length;

  let title = ""; let body: React.ReactNode = null;
  if (sheet?.k === "month") { title = `${monthLabel(sheet.month)} 정산`; body = <MonthSheetBody p={p} month={sheet.month} onDone={reload} base={base} />; }
  else if (sheet?.k === "job") { title = sheet.job.status === "requested" && !sheet.job.lead ? "견적 요청" : "업체 현장"; body = <JobForm key={sheet.job.id} j={sheet.job} base={base} onLinked={reload} onSaved={() => { close(); reload(); }} />; }
  else if (sheet?.k === "join") {
    title = "가입 (약관·정산 조건 서명)";
    body = (
      <div className="grid gap-4">
        <Group>
          <Row title="상태" right={<span className="text-[15px] font-medium">{joinText}</span>} tone={signed ? "done" : p.join ? "wait" : "none"} />
          {p.join && !signed && <Row title="업체가 연 횟수" right={`${p.join.views}번`} />}
          {signed && <Row title="국세청 사업자 조회" right={p.join?.biz ?? "건너뜀"} />}
          {signed && <Row title="대표자 본인인증" right={p.join?.idv ? "완료" : "건너뜀"} />}
        </Group>
        <Steps p={p} />
        {signed && <p className="px-1 text-[13px] text-[#6b7684]">정산 조건이나 약관을 바꿨을 때만 다시 서명을 받아요. 먼저 서명한 문서는 그대로 남아요.</p>}
        <InvitePanel p={p} idvLive={!!list.idv_live} onDone={reload} />
      </div>
    );
  } else if (sheet?.k === "accounts") { title = "담당자 계정"; body = <div className="grid gap-3"><p className="text-[15px] text-[#4e5968]">담당자가 홈페이지 &quot;업체 전용&quot;에서 로그인해 현장을 맡기고 진행 상황을 봐요.</p><AccountsPanel p={p} onSaved={reload} /></div>; }
  else if (sheet?.k === "settle") {
    title = "정산 조건";
    body = (
      <div className="grid gap-4">
        <p className="text-[15px] text-[#4e5968]">{KIND_DESC[p.kind]}</p>
        <Group>{settleRows(p.settle).map(([k, v]) => <Row key={k} title={k} sub={v} />)}</Group>
        <button type="button" className={`${ghost} w-full`} onClick={() => setSheet({ k: "edit" })}>정산 조건·업체 정보 고치기</button>
      </div>
    );
  } else if (sheet?.k === "edit") { title = "업체 정보 고치기"; body = <EditPanel p={p} kinds={list.kinds} onClose={close} onSaved={(m) => { setNote(m); close(); reload(); }} />; }
  else if (sheet?.k === "qrule") { title = "견적 기준"; body = <QuoteRulePanel partnerId={p.id} onSaved={(t) => setQrule(t)} />; }
  else if (sheet?.k === "evidence") { title = "기록"; body = <div className="grid gap-3"><p className="text-[15px] text-[#4e5968]">가입 서명, 사업자 조회, 본인인증, 정산서, 지급, 계정 발급이 지울 수 없게 남아요. 다툼이 생기면 인쇄해 쓰면 돼요.</p><EvidencePanel p={p} /></div>; }
  else if (sheet?.k === "info") {
    title = "업체 정보";
    body = (
      <div className="grid gap-4">
        <Group>
          <Row title="이름" right={p.name} />
          {p.aliases.length > 0 && <Row title="다른 이름" sub={p.aliases.join(", ")} />}
          <Row title="종류" right={KIND_LABEL[p.kind]} />
          <Row title="상태" right={STATUS_LABEL[p.status]} />
          {p.rep && <Row title="대표" right={p.rep} />}
          {p.bizno && <Row title="사업자번호" right={p.bizno} />}
          {p.phone && <Row title="연락처" right={p.phone} />}
          {p.memo && <Row title="메모" sub={p.memo} />}
        </Group>
        <button type="button" className={`${ghost} w-full`} onClick={() => setSheet({ k: "edit" })}>고치기</button>
      </div>
    );
  }

  return (
    <Page wide>
      <PageHead section="partners"
        back={{ href: `${base}/partners`, label: "업체" }}
        title={p.name}
        sub={<>{KIND_LABEL[p.kind]} · {STATUS_LABEL[p.status]}{p.test && <span className="text-[#8b95a1]"> · 연습용 업체</span>}</>}
      />
      <DetailLayout
        main={<>
          <Slot n={1}>
      {p.phone && <ContactBar phone={p.phone} name={p.rep ?? undefined} />}

      <div className="grid gap-2">
        <NextCard tone={tone} text={a.text} action={primary} />
        {note && <p className="px-1 text-[13px] text-[#4e5968]">{note}</p>}
      </div>

      {portal && (
        <Group id="jobs" title={`현장 요청${myJobs.length ? ` ${myJobs.length}` : ""}`}>
          {myJobs.length ? myJobs.slice(0, 6).map((j) => (
            <Row key={j.id} tone={j.status === "requested" && !j.lead ? "urgent" : j.status === "done" ? "done" : j.status === "canceled" || j.lead?.status === "lost" ? "none" : "wait"} title={j.data.title}
              sub={`${j.lead ? `상담으로 넘어감 · ${LEAD_STAGE_LABEL[j.lead.status]}${j.lead.assigned ? "" : " · 담당 미정"}` : JOB_STATUS_TEXT[j.status]} · ${date(j.created_at)} 요청`} right={j.quote_total != null ? wonText(j.quote_total) : undefined} onClick={() => setSheet({ k: "job", job: j })} />
          )) : <Row title="업체 계정으로 맡긴 현장이 아직 없어요" />}
        </Group>
      )}

      <Group id="settle-month" title="월 정산" aside={total6 ? <span className="text-[13px] text-[#6b7684]">최근 6개월 일감 {wonText(total6)}</span> : undefined}
        footer={p.kind !== "subcon" ? "서명 끝난 계약서 중 이 업체와 이은 것과, 계약서 앱 일정에 이 업체 이름을 적은 일감이 정산에 들어가요." : undefined}>
        {shownMonths.length ? shownMonths.map((m) => {
          const mj = (p.months ?? []).find((x) => x.month === m);
          const s = (p.stmt_months ?? {})[m];
          const st = monthState(p, m);
          const calc = s?.calc ?? monthCalc(mj, p.settle);
          const pw = payWait[`${p.id}:${m}`];
          return <Row key={m} tone={st.tone} title={`${m.slice(0, 4)}년 ${monthLabel(m)}`} sub={pw ? PAY_WAIT_TEXT[pw] : st.text}
            right={calc != null && p.settle?.mode !== "unit" ? wonText(calc) : undefined} rightSub={mj ? `${mj.count}건${mj.contracts ? ` (계약서 ${mj.contracts})` : ""} · ${lbl.label}` : undefined} onClick={() => setSheet({ k: "month", month: m })} />;
        }) : <Row title={signed ? "최근 6개월 일정에 이 업체 일감이 없어요" : "가입 서명 뒤 정산서를 만들 수 있어요"} />}
        {months.length > 3 && !allMonths && <Row title={<span className="text-[#23392f]">{months.length - 3}달 더 보기</span>} onClick={() => setAllMonths(true)} />}
        {signed && <Row title={<span className="text-[#23392f]">다른 달 정산서 만들기</span>} onClick={() => setSheet({ k: "month", month: addMonth(cur, -1) })} />}
      </Group>

      {p.kind !== "subcon" && leads && (
        <Group id="leads" title={`이 업체 상담${leads.length ? ` ${leads.length}` : ""}`}
          footer={leads.length ? `진행 중 ${leads.filter(openLead).length}건 · 계약 ${leads.filter((l) => l.status === "won").length}건` : undefined}>
          {shownLeads.length ? shownLeads.slice(0, 6).map((l) => (
            <Row key={l.id} href={`${base}/leads/${l.id}`} tone={l.status === "won" ? "done" : openLead(l) ? "wait" : undefined} title={l.area || "현장"}
              sub={[LEAD_STATUS_LABEL[l.status], l.name, date(l.createdAt)].filter(Boolean).join(" · ")} right={l.quoteAmount ? wonText(l.quoteAmount) : undefined} />
          )) : <Row title="아직 이 업체 상담이 없어요" sub="상담을 넣을 때 '업체'를 고르면 여기 모여요." />}
          {shownLeads.length > 6 && <Row title={<span className="text-[#23392f]">이 업체 상담 모두 보기</span>} href={`${base}/leads?tab=all&q=${encodeURIComponent(p.name)}`} />}
        </Group>
      )}

      {p.kind !== "subcon" && docs && (
        <Group id="docs" title={`이 업체 계약서${docs.length ? ` ${docs.length}` : ""}`}
          footer={docs.length ? "계약서 화면 '업체 일감'에서 잇거나 풀 수 있어요." : undefined}>
          {docs.length ? docs.slice(0, 6).map((d) => (
            <Row key={d.id} href={`${base}/docs/c/${d.id}`} tone={d.status === "signed" ? "done" : "wait"} title={d.title || d.no || "계약서"}
              sub={[d.month ? `${d.month.slice(0, 4)}년 ${monthLabel(d.month)}` : "", d.status === "signed" ? "서명 끝남 · 정산에 들어감" : "서명 전"].filter(Boolean).join(" · ")}
              right={wonText(d.base)} />
          )) : <Row title="아직 이은 계약서가 없어요" sub="견적서 '업체 기준'에서 이 업체를 고르면 계약서까지 이어져요." />}
        </Group>
      )}

          </Slot>
        </>}
        side={<>
          <Slot n={2}>
      <Group title="업체 정보">
        <Row title="정산 조건" rightSub={settleLine(p.settle)} onClick={() => setSheet({ k: "settle" })} />
        <Row title="견적 기준" rightSub={qrule ?? "단가·할인·진입비"} onClick={() => setSheet({ k: "qrule" })} />
        <Row title="가입" rightSub={joinText} onClick={() => setSheet({ k: "join" })} />
        {portal && <Row title="담당자 계정" rightSub={activeUsers ? `${activeUsers}명` : "없음"} onClick={() => setSheet({ k: "accounts" })} />}
        <Row title="기본 정보" rightSub={[p.phone, p.aliases.length ? `다른 이름 ${p.aliases.length}` : ""].filter(Boolean).join(" · ") || "이름·연락처·메모"} onClick={() => setSheet({ k: "info" })} />
        <Row title="기록" rightSub="가입 서명·정산서·지급 기록" onClick={() => setSheet({ k: "evidence" })} />
      </Group>

          </Slot>
        </>} />

      <Sheet open={!!sheet} title={title} onClose={close}>{body}</Sheet>
    </Page>
  );
}
