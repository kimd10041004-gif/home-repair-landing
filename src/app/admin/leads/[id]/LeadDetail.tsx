"use client";

import { SideButton } from "../../SidePane";
import { withAs } from "../../docs/form";
import { particle } from "@/lib/josa";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LEAD_CONTACT_LABEL, LEAD_SOURCE_LABEL, LEAD_STAGE_LABEL, LEAD_STATUS_LABEL, leadSubStatus, leadSource, nextDue, noAnswerStreak, seoulNowMinute, visitText, type Lead, type LeadContactKind, type LeadLogItem, type LeadStatus } from "@/lib/leadShared";
import { manwon } from "@/lib/pricing";
import { contractStage, msText, won, type ContractDetail, type ContractSum, type DocList, type DocMeta } from "@/lib/docsShared";
import { ago, STATUS_CHIP } from "../LeadsInbox";
import { Chip, ContactBar, DetailLayout, Group, Slot, Icon, MoreMenu, NextCard, Notice, Page, PageHead, Row, Sheet, btn, btnBlock, ghost, ghostOnWhite, input, label, ask, useNotice, NoticeLine, shortDate } from "../../ds";

const FLOW: LeadStatus[] = ["new", "contacted", "visit", "quoted", "won", "lost"];

/** 지금 상태에서 다음에 할 일 한 줄 */
const NEXT: Record<LeadStatus, string> = {
  new: "손님께 전화나 문자로 먼저 연락하고 '연락했어요'를 눌러 주세요.",
  contacted: "방문 날짜를 잡거나, 사진으로 충분하면 견적서를 써서 보낸 뒤 '견적 보냈어요'를 눌러 주세요.",
  visit: "방문 뒤 견적서를 써서 손님께 보내고 '견적 보냈어요'를 눌러 주세요.",
  quoted: "손님 답을 기다리는 중이에요. 3일이 지나면 한 번 더 연락해 보세요.",
  won: "계약했어요. 현장 일지에서 날짜와 팀장을 정해 주세요.",
  lost: "보류·취소된 상담이에요. 다시 연락이 오면 상태를 바꾸면 돼요.",
};

type Who = { id: string; name: string };
/** '상담 중 · 방문 예정'처럼 단계 + 세부 상태 */
const stageText = (s: LeadStatus) => [LEAD_STAGE_LABEL[s], leadSubStatus(s)].filter(Boolean).join(" · ");

/** 서울 기준 오늘부터 k일 뒤 YYYY-MM-DD */
function seoulDayAfter(k: number): string {
  return new Date(Date.now() + 9 * 3600_000 + k * 86400_000).toISOString().slice(0, 10);
}

/** 다음 연락 빠른 고르기(오늘 저녁은 저녁 6시 전에만) */
/** '보낸 견적'(직접 적은 금액)이 이어 둔 견적서와 다를 때 한 줄. 부가세를 더한 금액이면 그렇다고만 */
function quoteGap(sent?: number, doc?: number): string | undefined {
  if (!sent || !doc || sent === doc) return undefined;
  if (Math.abs(sent - doc * 1.1) <= 20000) return "견적서 금액에 부가세를 더한 금액이에요";
  return `견적서 금액(${won(doc)})과 달라요. 손님께 보낸 금액이 맞는지 확인해 주세요`;
}

/** 이어 둔 계약서 상태 칩 */
const C_CHIP: Record<"draft" | "sent" | "signed" | "done" | "void", [string, "neutral" | "warn" | "success" | "danger" | "accent"]> = {
  draft: ["작성 중", "neutral"], sent: ["서명 기다림", "warn"], signed: ["서명 끝", "success"], done: ["공사 완료", "success"], void: ["취소됨", "danger"],
};

function nextPresets(): { label: string; at: string }[] {
  const now = seoulNowMinute();
  const out: { label: string; at: string }[] = [];
  if (now.slice(11) < "17:30") out.push({ label: "오늘 저녁 6시", at: `${seoulDayAfter(0)}T18:00` });
  out.push({ label: "내일 오전 10시", at: `${seoulDayAfter(1)}T10:00` }, { label: "모레 오전 10시", at: `${seoulDayAfter(2)}T10:00` }, { label: "일주일 뒤", at: `${seoulDayAfter(7)}T10:00` });
  return out;
}

/** 기록 시각(서울): 12/14 오후 3:20 */
function atText(iso: string): string {
  const t = new Date(Date.parse(iso) + 9 * 3600_000).toISOString();
  const h = Number(t.slice(11, 13));
  return `${Number(t.slice(5, 7))}/${Number(t.slice(8, 10))} ${h < 12 ? "오전" : "오후"} ${h % 12 || 12}:${t.slice(14, 16)}`;
}
const LOG_TITLE: Record<LeadLogItem["kind"], string> = { ...LEAD_CONTACT_LABEL, status: "진행 상태", visit: "방문", next: "다음 연락", doc: "서류", partner: "업체" };

export default function LeadDetail({ initial, canEdit = true, canAssign = true, canDelete = true }: { initial: Lead; canEdit?: boolean; canAssign?: boolean; canDelete?: boolean }) {
  const [openedAt] = useState(() => Date.now()); // 견적 보낸 지 며칠(화면 연 때 기준)
  const router = useRouter();
  // 예시 화면(/admin-demo)에서도 같은 자리로 가게(보는 사람 ?as= 유지). 실제 관리 화면은 그대로
  const go = (h: string) => {
    const demo = typeof window !== "undefined" && window.location.pathname.startsWith("/admin-demo");
    router.push(demo ? withAs(h.replace(/^\/admin(?=\/|$)/, "/admin-demo")) : h);
  };
  const [lead, setLead] = useState(initial);
  const [people, setPeople] = useState<Who[] | null>(null);
  // 담당자 이름(배정할 수 있는 사람만 목록을 받는다. 못 받으면 '맡은 사람 있음'으로만 보임)
  useEffect(() => {
    if (!canAssign && !initial.assignee) return;
    fetch("/api/admin/staff/people", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { people?: Who[] } | null) => setPeople(d?.people ?? []))
      .catch(() => setPeople([]));
  }, [canAssign, initial.assignee]);
  const who = (id?: string) => (id ? (people?.find((p) => p.id === id)?.name ?? (id === "p-root" ? "사장님" : "직원")) : "");
  const [note, setNote] = useState(initial.note);
  const [busy, setBusy] = useState(false);
  const say = useNotice();
  const [link, setLink] = useState("");
  const [sheet, setSheet] = useState<null | "status" | "assign" | "contract" | "visit" | "quote" | "edit" | "contact" | "next" | "partner">(null);
  // 어느 업체 일인지 고를 업체 목록(견적서 쓰는 사람에게만 온다). 영업처가 넣은 상담은 그 영업처 업체로 고정
  const [ptns, setPtns] = useState<{ id: string; name: string }[]>([]);
  const canPartner = canEdit && !initial.fromSales;
  useEffect(() => {
    if (!canPartner) return;
    let live = true;
    fetch("/api/admin/docs/partner-rules", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
      .then((d) => live && setPtns(Array.isArray(d?.items) ? d.items.map((x: { id: string; name: string }) => ({ id: x.id, name: x.name })) : [])).catch(() => undefined);
    return () => { live = false; };
  }, [canPartner]);
  // 연락 남기기: 어떻게 연락했는지 + 한 줄 + 다음 연락
  const [ck, setCk] = useState<LeadContactKind>("call");
  const [cText, setCText] = useState("");
  const [cNext, setCNext] = useState(""); // 'YYYY-MM-DDTHH:mm' 또는 ""(안 정함)
  const [allLog, setAllLog] = useState(false);
  // 방문 약속·견적 금액·손님 정보 고치기 칸
  const [visitDay, setVisitDay] = useState(() => (initial.visitAt ?? "").slice(0, 10));
  const [visitTime, setVisitTime] = useState(() => (initial.visitAt ?? "").slice(11, 16) || "10:00");
  const [qAmount, setQAmount] = useState(() => (initial.quoteAmount ? String(initial.quoteAmount) : ""));
  const [ed, setEd] = useState(() => ({ name: initial.name, phone: initial.phone, area: initial.area, memo: initial.memo }));
  // 견적서·계약서(관리 화면 '계약·견적'): 쓸 수 있는지, 계약 연결 때 고를 서명 끝난 계약서
  const [dm, setDm] = useState<DocMeta | null>(null);
  const [signed, setSigned] = useState<ContractSum[] | null>(null);
  const [seeC, setSeeC] = useState(true); // 계약서를 볼 수 있는 사람인지(상담 직원은 못 봄)
  useEffect(() => {
    fetch("/api/admin/docs/meta", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((m) => setDm(m?.ok ? m : null)).catch(() => undefined);
  }, []);
  // 이어 둔 계약서가 지금 어디까지 왔는지(작성 중 → 서명 기다림 → 서명 끝). 계약서를 볼 수 없는 사람은 모름(null)
  const linkedC = lead.docs?.contract?.id;
  const [cState, setCState] = useState<null | "draft" | "sent" | "signed" | "done" | "void">(null);
  useEffect(() => {
    if (!linkedC) return;
    let alive = true;
    fetch(`/api/admin/docs/c/${linkedC}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
      .then((d: ContractDetail | null) => {
        if (!alive || !d?.ok) return;
        const reqOpen = (d.requests ?? []).some((x) => x.status !== "void" && !x.signed);
        setCState(d.status === "void" ? "void" : d.status === "signed" ? (d.data?.done ? "done" : "signed") : reqOpen ? "sent" : "draft");
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [linkedC]);
  useEffect(() => {
    if (sheet !== "contract" || signed) return;
    fetch("/api/admin/docs", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
      .then((d: DocList | null) => { setSeeC(Boolean(d?.canContract)); setSigned((d?.contracts ?? []).filter((c) => contractStage(c) === "signed" || contractStage(c) === "done")); })
      .catch(() => setSigned([]));
  }, [sheet, signed]);

  async function save(patch: Record<string, unknown>, ok: string) {
    setBusy(true);
    say.clear();
    try {
      const r = await fetch(`/api/admin/leads/${lead.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setLead(d);
      say.ok(ok);
      if (d.canEdit === false) router.refresh();
    } catch (e) {
      say.err(e instanceof Error && e.message ? e.message : "저장하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  async function convert() {
    setBusy(true);
    say.clear();
    try {
      const r = await fetch(`/api/admin/leads/${lead.id}/convert`, { method: "POST" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      go(`/admin/sites/${d.siteId}`);
    } catch (e) {
      say.err(e instanceof Error && e.message ? e.message : "현장 일지를 만들지 못했어요.");
      setBusy(false);
    }
  }

  // 서명 끝난 계약서 링크로 이 상담을 계약서와 잇고 현장 일지를 만든다.
  async function connectContract(contractId?: string) {
    setBusy(true);
    say.clear();
    try {
      const r = await fetch(`/api/admin/leads/${lead.id}/contract`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(contractId ? { contractId } : { link }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      go(`/admin/sites/${d.siteId}`);
    } catch (e) {
      say.err(e instanceof Error && e.message ? e.message : "계약서를 연결하지 못했어요.");
      setBusy(false);
    }
  }

  // 계약서 앱 견적서 도구에 옮겨 적을 내용(손님 정보 + 계산 내용)
  async function copyForContract() {
    const text = [`고객: ${lead.name || "(성함 없음)"} · ${lead.phone}`, `현장: ${lead.area}${lead.wantDate ? ` · 희망 ${lead.wantDate}` : ""}`, lead.quote?.summary ?? "", lead.memo ? `손님 메모: ${lead.memo}` : ""].filter(Boolean).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      say.ok("견적서에 옮길 내용을 복사했어요. 계약서 앱 견적서에 붙여 넣으세요.");
    } catch {
      say.info(`복사가 안 돼요. 아래 글을 길게 눌러 복사해 주세요.\n${text}`);
    }
  }

  async function remove() {
    if (!(await ask({ title: "이 상담을 지울까요?", text: "사진과 연락처도 모두 지워져요. 되돌릴 수 없어요.", ok: "지우기", danger: true }))) return;
    const r = await fetch(`/api/admin/leads/${lead.id}`, { method: "DELETE" });
    if (r.ok) go("/admin/leads");
    else say.err("지우지 못했어요. 다시 해 주세요.");
  }

  // 지울 권한이 없으면 승인 요청(중복·장난 문의 등). 승인되면 바로 지워진다.
  async function requestRemove() {
    const note = window.prompt("지우려는 이유를 한 줄 적어 주세요. (예: 중복 문의, 장난 문의)");
    if (note === null) return;
    try {
      const r = await fetch("/api/admin/approvals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "lead.delete", lead: lead.id, note }) });
      const d = await r.json().catch(() => ({}));
      if (r.ok) say.ok("지우기 요청을 보냈어요. 승인되면 지워지고 알림이 가요."); else say.err(d.error ?? "요청하지 못했어요.");
    } catch {
      say.err("요청하지 못했어요.");
    }
  }

  async function copyPhone() {
    try {
      await navigator.clipboard.writeText(lead.phone);
      say.ok("전화번호를 복사했어요.");
    } catch {
      say.info(lead.phone);
    }
  }

  const digits = lead.phone.replace(/[^0-9]/g, "");
  const smsBody = `안녕하세요, 다다철거입니다. ${leadSource(lead) === "web" ? "홈페이지로 남겨주신" : "문의 주신"} ${lead.area} 철거 상담 건으로 연락드렸습니다.`;

  const src = leadSource(lead);
  const chatOnly = !digits && !lead.piiHidden;
  // 연락 남기기 칸 열기. 안 받음이면 다음 연락을 내일 오전으로 미리 골라 둔다
  function openContact(kind: LeadContactKind = chatOnly ? "chat" : "call") {
    setCk(kind);
    setCText("");
    setCNext(kind === "noanswer" ? `${seoulDayAfter(1)}T10:00` : "");
    setSheet("contact");
  }
  function saveContact() {
    const nextLabel = cNext ? ` 다음 연락은 ${visitText(cNext)}예요.` : "";
    const toContacted = lead.status === "new" && ck !== "noanswer";
    setSheet(null);
    void save({ contact: { kind: ck, text: cText }, nextAt: cNext, ...(toContacted ? { status: "contacted" } : {}) },
      `'${LEAD_CONTACT_LABEL[ck]}'${particle(LEAD_CONTACT_LABEL[ck], "로")} 남겼어요.${toContacted ? " 상태가 '연락함'이 됐어요." : ""}${nextLabel}`);
  }
  const docs = lead.docs ?? {};
  const canQuote = canEdit && Boolean(dm?.canEditQuote);
  const quoteNew = `/admin/docs/q/new?lead=${lead.id}`;
  const quoteHref = docs.quote ? `/admin/docs/q/${docs.quote.id}?lead=${lead.id}` : "";
  const contractHref = docs.contract ? `/admin/docs/c/${docs.contract.id}?lead=${lead.id}` : "";
  // 견적 보냈어요: 이어 둔 견적서 금액을 미리 채운다
  function openQuoteSheet() {
    if (!qAmount && docs.quote?.total) setQAmount(String(docs.quote.total));
    setSheet("quote");
  }
  const dueNext = nextDue(lead.nextAt);
  const missed = noAnswerStreak(lead.log);
  // 상태마다 큰 버튼 하나
  const nextAction: { label: string; run: () => void } | null = !canEdit ? null
    : dueNext ? { label: "연락 결과 남기기", run: () => openContact() }
    : lead.status === "new" ? { label: digits || lead.piiHidden ? "연락했어요" : `${LEAD_SOURCE_LABEL[leadSource(lead)]} 채팅으로 연락했어요`, run: () => openContact() }
    : lead.status === "contacted" ? { label: "방문 날짜 잡기", run: () => setSheet("visit") }
    : lead.status === "visit" ? (!docs.quote && canQuote ? { label: "견적서 쓰기", run: () => go(quoteNew) } : { label: "견적 보냈어요", run: openQuoteSheet })
    : lead.status !== "won" && lead.status !== "lost" && contractHref && (cState === "draft" || cState === "sent") ? { label: "계약서 열기", run: () => go(contractHref) }
    : lead.status === "quoted" ? { label: "계약 연결하기", run: () => setSheet("contract") }
    : lead.status === "won" ? (lead.siteId ? { label: "현장 일지 열기", run: () => go(`/admin/sites/${lead.siteId}`) } : { label: "현장 일지 만들기", run: () => void convert() })
    : { label: "다시 진행하기", run: () => void save({ status: "contacted" }, "'연락함'으로 바꿨어요.") };

  return (
    <Page wide>
      <PageHead section="leads"
        back={{ href: "/admin/leads", label: "상담" }}
        eyebrow={<span className="flex items-center gap-1.5"><Chip tone={STATUS_CHIP[lead.status]}>{stageText(lead.status)}</Chip><Chip>{LEAD_SOURCE_LABEL[src]}</Chip></span>}
        title={lead.area}
        sub={<>{lead.name ? `${lead.name} · ` : ""}{ago(lead.createdAt)} 접수{lead.wantDate ? ` · 희망 ${shortDate(lead.wantDate)}` : ""}</>}
        right={<MoreMenu items={[
          canEdit && { label: "손님 정보 고치기", sub: "이름·전화·지역·받은 내용", onClick: () => { setEd({ name: lead.name, phone: lead.phone, area: lead.area, memo: lead.memo }); setSheet("edit"); } },
          !lead.piiHidden && !!digits && { label: "전화번호 복사", sub: lead.phone, onClick: () => void copyPhone() },
          { label: "견적서에 옮길 내용 복사", sub: "손님 정보와 계산 내용", onClick: () => void copyForContract() },
          canDelete ? { label: "이 상담 지우기", sub: "사진과 연락처도 함께 지워져요", onClick: () => void remove(), danger: true }
            : canEdit ? { label: "지우기 요청", sub: "승인되면 지워져요", onClick: () => void requestRemove(), danger: true } : null,
        ]} />}
      />

      <DetailLayout
        main={<>
          <Slot n={1}>
      {!canEdit && <Notice>다른 직원이 맡은 상담이에요. 진행 상황만 볼 수 있고, 고치기·연락은 맡은 사람이 해요.</Notice>}
      {lead.piiHidden ? (
        <Notice>손님 연락처는 가려져 있어요. 연락처를 볼 권한이 있는 사람이 연락해 주세요.</Notice>
      ) : digits ? (
        <ContactBar phone={lead.phone} name={lead.name ? `${lead.name} 손님` : "손님"} onCopy={() => void copyPhone()} smsBody={smsBody} />
      ) : (
        <Notice tone="warn">전화번호 없이 넣은 상담이에요. {LEAD_SOURCE_LABEL[src]} 채팅으로 연락해 주세요.</Notice>
      )}

      <NoticeLine n={say.notice} />

      {(() => {
        // 견적 보낸 지 3일이 지났으면: 다시 연락이 먼저(전화가 큰 버튼), 계약 연결은 옆에
        const quotedDays = lead.status === "quoted" ? Math.floor((openedAt - Date.parse(lead.updatedAt)) / 86400000) : 0;
        const nudge = lead.status === "quoted" && quotedDays >= 3 && !(cState && cState !== "void");
        const text = dueNext ? `${visitText(lead.nextAt)}에 다시 연락하기로 했어요.${missed ? ` 지금까지 ${missed}번 안 받았어요.` : ""} 연락하고 결과를 남겨 주세요.`
          : lead.nextAt && (lead.status === "new" || lead.status === "contacted") ? `${missed ? `${missed}번 안 받았어요. ` : ""}${visitText(lead.nextAt)}에 다시 연락해요. 그때 '오늘' 화면에 떠요.`
          : lead.status === "new" && !digits && !lead.piiHidden ? `${LEAD_SOURCE_LABEL[src]} 채팅으로 먼저 연락하고 '연락했어요'를 눌러 주세요.`
          : lead.status !== "won" && lead.status !== "lost" && docs.contract && cState === "draft" ? `계약서 ${docs.contract.no}를 쓰고 있어요. 내용을 확인하고 서명 요청을 보내면 손님이 카톡으로 서명해요.`
          : lead.status !== "won" && lead.status !== "lost" && docs.contract && cState === "sent" ? `계약서 ${docs.contract.no} 서명 링크를 보냈어요. 손님 서명을 기다리는 중이에요.`
          : lead.status !== "won" && lead.status !== "lost" && docs.contract && (cState === "signed" || cState === "done") ? `계약서 ${docs.contract.no} 서명이 끝났어요. '계약 연결하기'로 계약 단계로 바꾸고 현장 일지를 만들어요.`
          : nudge ? `견적 보낸 지 ${quotedDays}일 지났어요. ${digits && !lead.piiHidden ? "위 전화로" : "채팅으로"} 한 번 더 연락하고, 계약하면 연결해 주세요.`
          : lead.status === "visit" && docs.quote ? `견적서 ${docs.quote.no}${docs.quote.total ? `(${won(docs.quote.total)})` : ""}를 썼어요. 손님께 보냈으면 '견적 보냈어요'를 눌러 주세요.`
          : lead.status === "visit" && lead.visitAt ? `${visitText(lead.visitAt)} 방문이에요. 다녀온 뒤 견적서를 써서 보내고 '견적 보냈어요'를 눌러 주세요.` : NEXT[lead.status];
        // 전화는 위 연락처 칸의 큰 버튼 하나로(같은 버튼 두 개 안 둠). 여기서는 계약 연결을 옆으로
        const action = nudge && nextAction
          ? <button type="button" disabled={busy} onClick={nextAction.run} className={`${ghost} w-full`}>{nextAction.label}</button>
          : nextAction && <button type="button" disabled={busy} onClick={nextAction.run} className={lead.status === "new" && digits && !dueNext ? `${ghost} w-full` : btnBlock}>{nextAction.label}</button>;
        const waiting = Boolean(lead.nextAt && !dueNext && (lead.status === "new" || lead.status === "contacted"));
        // 방문 없이 사진·채팅으로 견적을 내는 경우도 많아서, '연락함' 단계에는 견적서 버튼도 바로 옆에 둔다
        const second = canEdit && !dueNext && lead.status === "contacted"
          ? (docs.quote ? <button type="button" disabled={busy} onClick={openQuoteSheet} className={`${ghost} w-full`}>견적 보냈어요</button>
            : canQuote ? <button type="button" onClick={() => go(quoteNew)} className={`${ghost} w-full`}>방문 없이 견적서 쓰기</button> : null)
          : null;
        // 보기만 하는 사람(내가 넣었지만 남이 맡은 상담)에게는 할 일 대신 진행 상황만
        if (!canEdit) return <NextCard tone="none" title="진행 상황" text={`맡은 직원이 진행하고 있어요. 지금 '${stageText(lead.status)}' 단계예요.`} />;
        const cWait = lead.status !== "won" && cState === "sent";
        const cReady = lead.status !== "won" && lead.status !== "lost" && (cState === "signed" || cState === "done");
        return <NextCard tone={dueNext || (lead.status === "new" && !waiting) || nudge || cReady ? "urgent" : waiting || cWait ? "wait" : "none"} title={dueNext ? "다시 연락할 시간" : undefined} text={text} action={second ? <div className="grid gap-2">{action}{second}</div> : action} />;
      })()}

          </Slot>
          <Slot n={3}>
      {lead.quote && (
        <section className="grid gap-2">
          <h2 className="px-1 text-[15px] font-bold">손님이 계산한 내용</h2>
          <div className="rounded-2xl bg-white p-5">
            <p className="text-[13px] font-semibold text-[#8b95a1]">{lead.quote.type}</p>
            <p className="mt-0.5 text-[24px] font-bold tabular-nums">예상 {manwon(lead.quote.total)}</p>
            {lead.quote.subsidy > 0 && <p className="text-[14px] text-[#4e5968]">지원금 빼면 {manwon(lead.quote.pay)}</p>}
            <ul className="mt-3 grid gap-1 border-t border-[#f2f4f6] pt-3 text-[14px] leading-6 text-[#4e5968]">
              {lead.quote.summary.split("\n").map((x) => x.replace(/^\s*[-•·]\s*/, "").trim()).filter(Boolean).map((x, i) => <li key={i}>{x}</li>)}
            </ul>
          </div>
        </section>
      )}

      {lead.memo && (
        <section className="grid gap-2">
          <h2 className="px-1 text-[15px] font-bold">{src === "web" ? "손님 메모" : "받은 내용"}</h2>
          <p className="whitespace-pre-line rounded-2xl bg-white p-5 text-[15px] leading-6">{lead.memo}</p>
        </section>
      )}

      {lead.photos.length > 0 && (
        <section className="grid gap-2">
          <h2 className="px-1 text-[15px] font-bold">현장 사진 <span className="font-medium text-[#8b95a1]">{lead.photos.length}장</span></h2>
          <ul className="grid grid-cols-3 gap-1.5">
            {lead.photos.map((u, i) => (
              <li key={u}>
                <a href={u} target="_blank" rel="noopener noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u} alt={`현장 사진 ${i + 1}`} className="aspect-square w-full rounded-xl object-cover" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

          </Slot>
        </>}
        side={<>
          <Slot n={2}>
      <Group title="진행">
        <Row title="진행 상태" onClick={canEdit ? () => setSheet("status") : undefined} right={<Chip tone={STATUS_CHIP[lead.status]}>{stageText(lead.status)}</Chip>} />
        {lead.status !== "won" && lead.status !== "lost" && <Row title="다음 연락" onClick={canEdit ? () => { setCNext(lead.nextAt ?? ""); setSheet("next"); } : undefined}
          right={<span className={`text-[15px] font-medium ${dueNext ? "text-[#d22030]" : lead.nextAt ? "text-[#191f28]" : "text-[#8b95a1]"}`}>{lead.nextAt ? visitText(lead.nextAt) : "안 정함"}</span>} />}
        {(lead.visitAt || lead.status === "visit") && <Row title="방문 약속" onClick={canEdit ? () => setSheet("visit") : undefined}
          right={<span className={`text-[15px] font-medium ${lead.visitAt ? "text-[#191f28]" : "text-[#8b95a1]"}`}>{lead.visitAt ? visitText(lead.visitAt) : "날짜 안 정함"}</span>} />}
        {lead.fromSales && <Row title="영업처" sub="이곳에서 받은 일감이에요" right={<span className="text-[15px] font-medium text-[#191f28]">{lead.fromSales.name}</span>} />}
        {lead.partnerContact && <Row title="업체 담당" sub={`${lead.partnerContact.name} · ${lead.partnerContact.phone}`} right={<a className="inline-flex h-9 items-center rounded-lg bg-[#23392f] px-3 text-[14px] font-semibold text-white" href={`tel:${lead.partnerContact.phone.replace(/[^0-9]/g, "")}`}>전화</a>} />}
        {lead.partner ? <Row title="업체" sub={lead.partnerJob ? "업체 화면에서 맡긴 일이에요. 담당자 이름·휴대폰, 진행 단계, 방문·공사 날짜가 업체 화면에 보여요" : "견적서·계약서·월 정산까지 이 업체 일로 이어져요"} onClick={canPartner && ptns.length > 0 ? () => setSheet("partner") : undefined} right={<span className="text-[15px] font-medium text-[#191f28]">{lead.partner.name}</span>} />
          : canPartner && ptns.length > 0 && lead.status !== "lost" ? <Row title="업체" sub="업체에서 받은 일이면 골라 두세요. 견적서·월 정산까지 이어져요" onClick={() => setSheet("partner")} right={<Chip>없음</Chip>} /> : null}
        {docs.quote && !canEdit ? <Row title="견적서" sub={`${docs.quote.no}${docs.quote.total ? ` · ${won(docs.quote.total)}` : ""}`} right={<Chip>보냄</Chip>} />
          : docs.quote ? <Row title="견적서" sub={`${docs.quote.no}${docs.quote.total ? ` · ${won(docs.quote.total)}` : ""}`} href={quoteHref} right={<span className="flex items-center gap-2"><SideButton href={quoteHref} /><Chip tone="accent">보기</Chip></span>} />
          : canQuote && lead.status !== "won" && lead.status !== "lost" ? <Row title="견적서" sub="손님 정보를 채워 바로 써요" href={quoteNew} right={<span className="flex items-center gap-2"><SideButton href={quoteNew} label="옆에 쓰기" /><Chip>쓰기</Chip></span>} /> : null}
        {docs.contract && !canEdit ? <Row title="계약서" sub={docs.contract.no} right={<Chip tone="success">계약</Chip>} />
          : docs.contract ? <Row title="계약서" sub={docs.contract.no} href={contractHref} right={cState ? <Chip tone={C_CHIP[cState][1]}>{C_CHIP[cState][0]}</Chip> : <Chip tone="accent">보기</Chip>} /> : null}
        {lead.quoteAmount ? <Row title="보낸 견적" sub={quoteGap(lead.quoteAmount, docs.quote?.total)} onClick={canEdit ? openQuoteSheet : undefined} right={<span className="text-[15px] font-medium text-[#191f28]">{lead.quoteAmount.toLocaleString("ko-KR")}원</span>} /> : null}
        <Row title="담당" onClick={canAssign && people && people.length > 0 ? () => setSheet("assign") : undefined}
          right={<span className={`text-[15px] font-medium ${lead.assignee ? "text-[#191f28]" : "text-[#8b95a1]"}`}>{lead.assignee ? who(lead.assignee) : "담당 없음"}</span>} />
        {lead.siteId
          ? <Row title="현장 일지" sub="이 상담으로 만든 현장" href={canEdit ? `/admin/sites/${lead.siteId}` : undefined} right={<Chip tone="accent">있음</Chip>} />
          : <Row title="계약·현장 일지" sub={canEdit ? "서명 끝난 계약서 고르기 또는 바로 만들기" : "맡은 직원이 계약을 이어요"} onClick={canEdit ? () => setSheet("contract") : undefined} right={<Chip>아직</Chip>} />}
      </Group>

          </Slot>
          <Slot n={4}>
      {(() => {
        const items = [...(lead.log ?? [])].reverse();
        const shown = allLog ? items : items.slice(0, 5);
        return (
          <Group title={<>연락 기록{items.length ? <span className="font-medium text-[#8b95a1]"> {items.length}</span> : null}</>}
            aside={canEdit ? <button type="button" onClick={() => openContact()} className="-my-2 inline-flex min-h-11 items-center gap-1 text-[14px] font-semibold text-[#23392f]"><Icon name="plus" size={16} />남기기</button> : undefined}
            footer={items.length > 5 ? <button type="button" onClick={() => setAllLog(!allLog)} className="font-semibold text-[#4e5968] underline underline-offset-2">{allLog ? "최근 5개만 보기" : `${items.length}개 모두 보기`}</button> : undefined}>
            {shown.length ? shown.map((x, i) => {
              const contact = x.kind in LEAD_CONTACT_LABEL;
              return <Row key={`${x.at}-${i}`} title={<span className={x.kind === "noanswer" ? "text-[#a35c00]" : contact ? "" : "font-medium text-[#6b7684]"}>{LOG_TITLE[x.kind]}{x.text ? <span className={contact ? "font-normal text-[#4e5968]" : ""}> · {x.text}</span> : null}</span>}
                sub={[atText(x.at), x.byName].filter(Boolean).join(" · ")} />;
            }) : <li className="px-4 py-4 text-[14px] text-[#8b95a1]">아직 기록이 없어요. 전화·문자 뒤 &lsquo;남기기&rsquo;로 결과를 적어 두면 다른 사람도 이어서 볼 수 있어요.</li>}
          </Group>
        );
      })()}
      <section className="grid gap-2">
        <label className="px-1 text-[15px] font-bold" htmlFor="lead-note">내부 메모 <span className="font-medium text-[#8b95a1]">손님에게 안 보여요</span></label>
        <div className="grid gap-2 rounded-2xl bg-white p-4">
          <textarea id="lead-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} disabled={!canEdit} placeholder="예: 보증금 문제로 날짜 유동적, 엘리베이터 사용 미리 말해야 함" className="block w-full resize-none rounded-xl bg-[#f9fafb] p-3.5 text-base outline-none placeholder:text-[#b0b8c1] focus:ring-1 focus:ring-[#23392f]" />
          {note !== lead.note && <button type="button" disabled={busy || !canEdit} onClick={() => save({ note }, "메모를 저장했어요.")} className={btn}>메모 저장</button>}
        </div>
      </section>

          </Slot>
        </>} />

      <Sheet open={sheet === "contact"} title="연락 남기기" onClose={() => setSheet(null)}>
        <fieldset>
          <legend className={label}>어떻게 됐나요?</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(chatOnly ? (["chat", "noanswer"] as LeadContactKind[]) : (["call", "noanswer", "sms", "chat"] as LeadContactKind[])).map((k) => (
              <button key={k} type="button" aria-pressed={ck === k} onClick={() => { setCk(k); if (k === "noanswer" && !cNext) setCNext(`${seoulDayAfter(1)}T10:00`); }}
                className={`inline-flex h-12 items-center justify-center rounded-xl text-[15px] font-semibold ${ck === k ? "bg-[#23392f] text-white" : "bg-white text-[#4e5968] ring-1 ring-[#e5e8eb]"}`}>{k === "noanswer" && chatOnly ? "답이 없어요" : LEAD_CONTACT_LABEL[k]}</button>
            ))}
          </div>
        </fieldset>
        <label className={label}>한 줄 메모 (선택)
          <input className={input} value={cText} maxLength={200} onChange={(e) => setCText(e.target.value)} placeholder={ck === "noanswer" ? "예: 문자 남겨 둠" : "예: 다음 주 수요일 이후 방문 원함"} />
        </label>
        <NextPick value={cNext} onChange={setCNext} />
        <button type="button" className={btnBlock} disabled={busy} onClick={saveContact}>남기기</button>
        {lead.status === "new" && ck !== "noanswer" && <p className="-mt-1 text-center text-[13px] text-[#8b95a1]">남기면 &lsquo;새 문의&rsquo;가 &lsquo;연락함&rsquo;으로 바뀌어요.</p>}
      </Sheet>

      <Sheet open={sheet === "next"} title="다음 연락 정하기" onClose={() => setSheet(null)}>
        <p className="-mt-2 text-[14px] text-[#6b7684]">그 시각이 되면 &lsquo;오늘&rsquo; 화면 맨 위와 상담 목록에 떠요.</p>
        <NextPick value={cNext} onChange={setCNext} />
        <button type="button" className={btnBlock} disabled={busy} onClick={() => { setSheet(null); void save({ nextAt: cNext }, cNext ? `다음 연락을 ${visitText(cNext)}로 정했어요.` : "다음 연락을 비웠어요."); }}>저장</button>
      </Sheet>

      <Sheet open={sheet === "visit"} title="방문 날짜 잡기" onClose={() => setSheet(null)}>
        <p className="-mt-2 text-[14px] text-[#6b7684]">정하면 &lsquo;방문 예정&rsquo;이 되고, 일정과 그날 &lsquo;오늘&rsquo; 화면에 떠요.</p>
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2].map((k) => { const d = seoulDayAfter(k); return <button key={k} type="button" onClick={() => setVisitDay(d)} className={`inline-flex h-10 items-center rounded-full px-4 text-[14px] font-semibold ${visitDay === d ? "bg-[#23392f] text-white" : "bg-white text-[#4e5968] ring-1 ring-[#e5e8eb]"}`}>{["오늘", "내일", "모레"][k]} {Number(d.slice(5, 7))}/{Number(d.slice(8, 10))}</button>; })}
        </div>
        <div className="grid grid-cols-[1fr_120px] gap-2">
          <label className={label}>날짜<input type="date" className={input} value={visitDay} onChange={(e) => setVisitDay(e.target.value)} /></label>
          <label className={label}>시각<input type="time" step={1800} className={input} value={visitTime} onChange={(e) => setVisitTime(e.target.value)} /></label>
        </div>
        <button type="button" className={btnBlock} disabled={busy || !visitDay} onClick={() => { setSheet(null); void save({ status: lead.status === "new" || lead.status === "contacted" ? "visit" : lead.status, visitAt: `${visitDay}T${visitTime || "10:00"}` }, `방문을 ${visitText(`${visitDay}T${visitTime || "10:00"}`)}로 잡았어요.`); }}>방문 잡기</button>
        {lead.visitAt && <button type="button" className={`${ghost} w-full`} disabled={busy} onClick={() => { setSheet(null); void save({ visitAt: "" }, "방문 약속을 지웠어요."); }}>방문 약속 지우기</button>}
      </Sheet>

      <Sheet open={sheet === "quote"} title="견적 보냈어요" onClose={() => setSheet(null)}>
        <p className="-mt-2 text-[14px] text-[#6b7684]">{docs.quote?.total ? `견적서 ${docs.quote.no} 금액을 채워 뒀어요. 손님께 다른 금액을 말했다면 고쳐 주세요.` : "금액은 적지 않아도 돼요. 적으면 상담·오늘 화면에서 바로 보여요."}</p>
        <label className={label}>견적 금액 (선택)<input inputMode="numeric" className={input} placeholder="예: 1,750,000" value={qAmount ? Number(qAmount).toLocaleString("ko-KR") : ""} onChange={(e) => setQAmount(e.target.value.replace(/[^0-9]/g, "").slice(0, 10))} /></label>
        <button type="button" className={btnBlock} disabled={busy} onClick={() => { setSheet(null); void save({ status: lead.status === "visit" || lead.status === "contacted" || lead.status === "new" ? "quoted" : lead.status, quoteAmount: qAmount ? Number(qAmount) : null }, lead.status === "quoted" ? "견적 금액을 고쳤어요." : "'견적 보냄'으로 바꿨어요."); }}>{lead.status === "quoted" ? "금액 저장" : "견적 보냄으로 바꾸기"}</button>
      </Sheet>

      <Sheet open={sheet === "edit"} title="손님 정보 고치기" onClose={() => setSheet(null)}>
        <p className="-mt-2 text-[14px] text-[#6b7684]">처음 받은 신청 내용은 기록으로 남고, 고친 내용이 화면에 보여요.</p>
        {!lead.piiHidden && <label className={label}>손님 이름<input className={input} value={ed.name} maxLength={40} onChange={(e) => setEd({ ...ed, name: e.target.value })} /></label>}
        {!lead.piiHidden && <label className={label}>전화번호<input className={input} inputMode="tel" value={ed.phone} maxLength={20} onChange={(e) => setEd({ ...ed, phone: e.target.value })} placeholder="010-0000-0000" /></label>}
        <label className={label}>지역·주소<input className={input} value={ed.area} maxLength={60} onChange={(e) => setEd({ ...ed, area: e.target.value })} /></label>
        <label className={label}>받은 내용<textarea className={`${input} h-28 py-3`} value={ed.memo} maxLength={2000} onChange={(e) => setEd({ ...ed, memo: e.target.value })} /></label>
        <button type="button" className={btnBlock} disabled={busy || !ed.area.trim()} onClick={() => { setSheet(null); void save({ edits: lead.piiHidden ? { area: ed.area, memo: ed.memo } : ed }, "손님 정보를 고쳤어요."); }}>저장</button>
      </Sheet>

      <Sheet open={sheet === "status"} title="진행 상태 바꾸기" onClose={() => setSheet(null)}>
        <ul className="divide-y divide-[#f2f4f6] overflow-hidden rounded-2xl bg-white">
          {FLOW.map((s) => (
            <Row key={s} title={stageText(s)} onClick={() => { setSheet(null); if (s !== lead.status) void save({ status: s }, `'${LEAD_STATUS_LABEL[s]}'${particle(LEAD_STATUS_LABEL[s], "로")} 바꿨어요.`); }}
              selected={lead.status === s} />
          ))}
        </ul>
      </Sheet>

      <Sheet open={sheet === "partner"} title="어느 업체 일인가요" onClose={() => setSheet(null)}>
        <p className="-mt-2 text-[14px] text-[#6b7684]">고른 업체의 견적 기준으로 견적서가 써지고, 계약하면 그 달 업체 정산에 들어가요.{docs.quote ? " 이미 쓴 견적서는 그대로예요." : ""}{lead.partnerJob ? ` 다른 업체나 '업체 일 아님'으로 바꾸면 ${lead.partner?.name ?? "맡긴 업체"} 화면에서 진행이 더는 안 보여요.` : ""}</p>
        <ul className="divide-y divide-[#f2f4f6] overflow-hidden rounded-2xl bg-white">
          {[{ id: "", name: "업체 일 아님" }, ...ptns].map((x) => (
            <Row key={x.id || "none"} title={x.name} onClick={() => { setSheet(null); if (x.id !== (lead.partner?.id ?? "")) void save({ partnerSet: x.id || "none" }, x.id ? `${x.name} 일로 바꿨어요.` : "업체 일 아님으로 바꿨어요."); }}
              selected={(lead.partner?.id ?? "") === x.id} />
          ))}
        </ul>
      </Sheet>

      <Sheet open={sheet === "assign"} title="담당 정하기" onClose={() => setSheet(null)}>
        {lead.partnerJob && <p className="-mt-2 text-[14px] text-[#6b7684]">업체 화면에서 맡긴 일이라, 맡은 사람의 이름과 휴대폰 번호가 {lead.partner?.name ?? "업체"} 화면에 보여요.</p>}
        <ul className="divide-y divide-[#f2f4f6] overflow-hidden rounded-2xl bg-white">
          {[{ id: "", name: "담당 없음" }, ...(people ?? [])].map((x) => (
            <Row key={x.id || "none"} title={x.name} onClick={() => { setSheet(null); if (x.id !== (lead.assignee ?? "")) void save({ assignee: x.id }, x.id ? `${x.name}님에게 맡겼어요.` : "담당을 비웠어요."); }}
              selected={(lead.assignee ?? "") === x.id} />
          ))}
        </ul>
      </Sheet>

      <Sheet open={sheet === "contract"} title="계약 연결하기" onClose={() => setSheet(null)}>
        <p className="-mt-2 text-[14px] text-[#6b7684]">손님 서명이 끝난 계약서를 고르면 계약서 내용으로 현장 일지가 만들어지고, 이 상담은 &lsquo;계약&rsquo;이 돼요.</p>
        {(() => {
          // 이 상담에 이어 둔 계약서 → 이름·지역이 같은 계약서 → 나머지(최근 것부터)
          const nm = (lead.name || "").replace(/\s/g, "");
          const ar = (lead.area || "").split(/\s+/).filter((x) => x.length >= 2);
          const score = (c: ContractSum) => (c.id === docs.contract?.id ? 0 : nm && (c.client ?? "").replace(/\s/g, "").includes(nm) ? 1 : ar.some((w) => (c.addr ?? "").includes(w)) ? 2 : 3);
          const list = [...(signed ?? [])].sort((a, b) => score(a) - score(b)).slice(0, 8);
          if (signed === null) return <p className="py-2 text-center text-[14px] text-[#8b95a1]">서명 끝난 계약서를 찾는 중…</p>;
          return list.length ? (
            <ul className="divide-y divide-[#f2f4f6] overflow-hidden rounded-2xl bg-white">
              {list.map((c) => (
                <Row key={c.id} title={c.title || c.addr || "계약서"} sub={[c.client, c.no, c.signedAt ? `서명 ${msText(c.signedAt)}` : ""].filter(Boolean).join(" · ")}
                  onClick={busy ? undefined : () => void connectContract(c.id)} right={score(c) < 3 ? <Chip tone="accent">{score(c) === 0 ? "이 상담" : "비슷함"}</Chip> : undefined} />
              ))}
            </ul>
          ) : (
            <Notice>{!seeC ? "계약서는 실장·사장님이 써서 서명을 받아요. 손님이 계약하겠다고 하면 실장·사장님께 알려 주세요. 서명이 끝나면 그분이 이 상담과 계약서를 이어요." : `아직 서명 끝난 계약서가 없어요.${dm?.canEditContract ? " 계약서를 쓰고 계약서 화면에서 서명 요청을 보내 주세요." : ""}`}</Notice>
          );
        })()}
        {dm?.canEditContract && !docs.contract && (
          <a href={docs.quote ? `/admin/docs/c/new?quote=${docs.quote.id}&lead=${lead.id}` : `/admin/docs/c/new?lead=${lead.id}`} className={ghostOnWhite}>{docs.quote ? `견적서 ${docs.quote.no}로 계약서 쓰기` : "계약서 쓰기"}</a>
        )}
        <details className="group rounded-2xl bg-white p-4">
          <summary className="cursor-pointer list-none text-[15px] font-semibold text-[#4e5968]">다른 방법 <span className="font-normal text-[#8b95a1]">서명 링크 붙여 넣기 · 계약서 없이</span></summary>
          <div className="mt-3 grid gap-3">
            <label className={label} htmlFor="lead-contract-link">손님께 보낸 서명 링크(서명 끝난 것)
              <input id="lead-contract-link" value={link} onChange={(e) => setLink(e.target.value)} inputMode="url" placeholder="https://sign.bandeutjipsuri.co.kr/s/?t=…" className={input} />
            </label>
            <button type="button" disabled={busy || !link.trim()} onClick={() => void connectContract()} className={btnBlock}>링크로 연결하고 현장 일지 만들기</button>
            {!lead.siteId && (
              <div className="grid gap-2 border-t border-[#e5e8eb] pt-3">
                <p className="text-[14px] text-[#6b7684]">계약서 없이 계약했다면, 현장 일지를 바로 만들 수 있어요. 지역·작업 범위·희망 날짜가 채워지고 상태가 &lsquo;계약&rsquo;이 돼요.</p>
                <button type="button" disabled={busy} onClick={() => void convert()} className={ghost}>계약서 없이 현장 일지 만들기</button>
              </div>
            )}
          </div>
        </details>
      </Sheet>
    </Page>
  );
}

/** 다음 연락 고르기: 빠른 버튼 + 날짜·시각 + 안 정함 */
function NextPick({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const presets = nextPresets();
  const day = value.slice(0, 10);
  const time = value.slice(11, 16) || "10:00";
  return (
    <fieldset className="grid gap-2">
      <legend className={label}>다음 연락</legend>
      <div className="mt-1 flex flex-wrap gap-2">
        <button type="button" aria-pressed={!value} onClick={() => onChange("")} className={`inline-flex h-10 items-center rounded-full px-4 text-[14px] font-semibold ${!value ? "bg-[#23392f] text-white" : "bg-white text-[#4e5968] ring-1 ring-[#e5e8eb]"}`}>안 정함</button>
        {presets.map((x) => (
          <button key={x.at} type="button" aria-pressed={value === x.at} onClick={() => onChange(x.at)} className={`inline-flex h-10 items-center rounded-full px-4 text-[14px] font-semibold ${value === x.at ? "bg-[#23392f] text-white" : "bg-white text-[#4e5968] ring-1 ring-[#e5e8eb]"}`}>{x.label}</button>
        ))}
      </div>
      <div className="grid grid-cols-[1fr_120px] gap-2">
        <label className={label}>날짜<input type="date" className={input} value={day} onChange={(e) => onChange(e.target.value ? `${e.target.value}T${time}` : "")} /></label>
        <label className={label}>시각<input type="time" step={1800} className={input} value={value ? time : ""} disabled={!value} onChange={(e) => onChange(`${day}T${e.target.value || "10:00"}`)} /></label>
      </div>
    </fieldset>
  );
}
