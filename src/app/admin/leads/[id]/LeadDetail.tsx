"use client";

import { particle } from "@/lib/josa";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LEAD_SOURCE_LABEL, LEAD_STAGE_LABEL, LEAD_STATUS_LABEL, leadSubStatus, leadSource, visitText, type Lead, type LeadStatus } from "@/lib/leadShared";
import { manwon } from "@/lib/pricing";
import { ago, STATUS_CHIP } from "../LeadsInbox";
import { Chip, ContactBar, DetailLayout, Group, Slot, Icon, MoreMenu, NextCard, Notice, Page, PageHead, Row, Sheet, btn, btnBlock, ghost, ghostOnWhite, input, label, ask, useNotice, NoticeLine, shortDate } from "../../ds";

const FLOW: LeadStatus[] = ["new", "contacted", "visit", "quoted", "won", "lost"];

/** 지금 상태에서 다음에 할 일 한 줄 */
const NEXT: Record<LeadStatus, string> = {
  new: "손님께 전화나 문자로 먼저 연락하고 '연락했어요'를 눌러 주세요.",
  contacted: "방문 날짜를 잡거나, 사진으로 충분하면 견적서를 만들어 보낸 뒤 진행 상태를 '견적 보냄'으로 바꿔 주세요.",
  visit: "방문 뒤 견적서를 만들어 보내고 '견적 보냈어요'를 눌러 주세요.",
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

export default function LeadDetail({ initial, canEdit = true, canAssign = true, canDelete = true }: { initial: Lead; canEdit?: boolean; canAssign?: boolean; canDelete?: boolean }) {
  const [openedAt] = useState(() => Date.now()); // 견적 보낸 지 며칠(화면 연 때 기준)
  const router = useRouter();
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
  const [sheet, setSheet] = useState<null | "status" | "assign" | "contract" | "visit" | "quote" | "edit">(null);
  // 방문 약속·견적 금액·손님 정보 고치기 칸
  const [visitDay, setVisitDay] = useState(() => (initial.visitAt ?? "").slice(0, 10));
  const [visitTime, setVisitTime] = useState(() => (initial.visitAt ?? "").slice(11, 16) || "10:00");
  const [qAmount, setQAmount] = useState(() => (initial.quoteAmount ? String(initial.quoteAmount) : ""));
  const [ed, setEd] = useState(() => ({ name: initial.name, phone: initial.phone, area: initial.area, memo: initial.memo }));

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
      router.push(`/admin/sites/${d.siteId}`);
    } catch (e) {
      say.err(e instanceof Error && e.message ? e.message : "현장 일지를 만들지 못했어요.");
      setBusy(false);
    }
  }

  // 서명 끝난 계약서 링크로 이 상담을 계약서와 잇고 현장 일지를 만든다.
  async function connectContract() {
    setBusy(true);
    say.clear();
    try {
      const r = await fetch(`/api/admin/leads/${lead.id}/contract`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ link }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      router.push(`/admin/sites/${d.siteId}`);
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
    if (r.ok) router.push("/admin/leads");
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
  // 상태마다 큰 버튼 하나
  const nextAction: { label: string; run: () => void } | null = !canEdit ? null
    : lead.status === "new" ? { label: digits || lead.piiHidden ? "연락했어요" : `${LEAD_SOURCE_LABEL[leadSource(lead)]} 채팅으로 연락했어요`, run: () => void save({ status: "contacted" }, "'연락함'으로 바꿨어요.") }
    : lead.status === "contacted" ? { label: "방문 날짜 잡기", run: () => setSheet("visit") }
    : lead.status === "visit" ? { label: "견적 보냈어요", run: () => setSheet("quote") }
    : lead.status === "quoted" ? { label: "계약 연결하기", run: () => setSheet("contract") }
    : lead.status === "won" ? (lead.siteId ? { label: "현장 일지 열기", run: () => router.push(`/admin/sites/${lead.siteId}`) } : { label: "현장 일지 만들기", run: () => void convert() })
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
        const nudge = lead.status === "quoted" && quotedDays >= 3;
        const text = lead.status === "new" && !digits && !lead.piiHidden ? `${LEAD_SOURCE_LABEL[src]} 채팅으로 먼저 연락하고 '연락했어요'를 눌러 주세요.`
          : nudge ? `견적 보낸 지 ${quotedDays}일 지났어요. ${digits && !lead.piiHidden ? "위 전화로" : "채팅으로"} 한 번 더 연락하고, 계약하면 연결해 주세요.`
          : lead.status === "visit" && lead.visitAt ? `${visitText(lead.visitAt)} 방문이에요. 다녀온 뒤 견적서를 보내고 '견적 보냈어요'를 눌러 주세요.` : NEXT[lead.status];
        // 전화는 위 연락처 칸의 큰 버튼 하나로(같은 버튼 두 개 안 둠). 여기서는 계약 연결을 옆으로
        const action = nudge && nextAction
          ? <button type="button" disabled={busy} onClick={nextAction.run} className={`${ghost} w-full`}>{nextAction.label}</button>
          : nextAction && <button type="button" disabled={busy} onClick={nextAction.run} className={lead.status === "new" && digits ? `${ghost} w-full` : btnBlock}>{nextAction.label}</button>;
        return <NextCard tone={lead.status === "new" || nudge ? "urgent" : "none"} text={text} action={action} />;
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
        {(lead.visitAt || lead.status === "visit") && <Row title="방문 약속" onClick={canEdit ? () => setSheet("visit") : undefined}
          right={<span className={`text-[15px] font-medium ${lead.visitAt ? "text-[#191f28]" : "text-[#8b95a1]"}`}>{lead.visitAt ? visitText(lead.visitAt) : "날짜 안 정함"}</span>} />}
        {lead.quoteAmount ? <Row title="보낸 견적" onClick={canEdit ? () => setSheet("quote") : undefined} right={<span className="text-[15px] font-medium text-[#191f28]">{lead.quoteAmount.toLocaleString("ko-KR")}원</span>} /> : null}
        <Row title="담당" onClick={canAssign && people && people.length > 0 ? () => setSheet("assign") : undefined}
          right={<span className={`text-[15px] font-medium ${lead.assignee ? "text-[#191f28]" : "text-[#8b95a1]"}`}>{lead.assignee ? who(lead.assignee) : "담당 없음"}</span>} />
        {lead.siteId
          ? <Row title="현장 일지" sub="이 상담으로 만든 현장" href={`/admin/sites/${lead.siteId}`} right={<Chip tone="accent">있음</Chip>} />
          : <Row title="계약·현장 일지" sub="서명 링크 연결 또는 바로 만들기" onClick={() => setSheet("contract")} right={<Chip>아직</Chip>} />}
      </Group>

          </Slot>
          <Slot n={4}>
      <section className="grid gap-2">
        <label className="px-1 text-[15px] font-bold" htmlFor="lead-note">내부 메모 <span className="font-medium text-[#8b95a1]">손님에게 안 보여요</span></label>
        <div className="grid gap-2 rounded-2xl bg-white p-4">
          <textarea id="lead-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} disabled={!canEdit} placeholder="예: 보증금 문제로 날짜 유동적, 엘리베이터 사용 미리 말해야 함" className="block w-full resize-none rounded-xl bg-[#f9fafb] p-3.5 text-base outline-none placeholder:text-[#b0b8c1] focus:ring-1 focus:ring-[#23392f]" />
          {note !== lead.note && <button type="button" disabled={busy || !canEdit} onClick={() => save({ note }, "메모를 저장했어요.")} className={btn}>메모 저장</button>}
        </div>
      </section>

          </Slot>
        </>} />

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
        <p className="-mt-2 text-[14px] text-[#6b7684]">금액은 적지 않아도 돼요. 적으면 상담·오늘 화면에서 바로 보여요.</p>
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

      <Sheet open={sheet === "assign"} title="담당 정하기" onClose={() => setSheet(null)}>
        <ul className="divide-y divide-[#f2f4f6] overflow-hidden rounded-2xl bg-white">
          {[{ id: "", name: "담당 없음" }, ...(people ?? [])].map((x) => (
            <Row key={x.id || "none"} title={x.name} onClick={() => { setSheet(null); if (x.id !== (lead.assignee ?? "")) void save({ assignee: x.id }, x.id ? `${x.name}님에게 맡겼어요.` : "담당을 비웠어요."); }}
              selected={(lead.assignee ?? "") === x.id} />
          ))}
        </ul>
      </Sheet>

      <Sheet open={sheet === "contract"} title="계약 연결하기" onClose={() => setSheet(null)}>
        <ol className="grid gap-3 rounded-2xl bg-white p-4 text-[15px] leading-snug">
          {["계약서 앱 견적서 도구에서 견적서를 만들고 '이 견적으로 계약서 만들기'로 보내요.", "손님이 본인 확인 뒤 서명하면, 손님께 보낸 서명 링크를 아래에 붙여 넣어요.", "계약서 내용으로 현장 일지가 만들어지고 이 상담은 '계약'이 돼요."].map((t, i) => (
            <li key={i} className="flex gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#eaf1ec] text-[13px] font-bold text-[#23392f]">{i + 1}</span><span>{t}</span></li>
          ))}
        </ol>
        <div className="grid grid-cols-2 gap-2">
          <a href="https://admin.bandeutjipsuri.co.kr/quote/" target="_blank" rel="noopener noreferrer" className={ghostOnWhite}>견적서 도구<Icon name="ext" size={16} /></a>
          <button type="button" onClick={() => void copyForContract()} className={ghostOnWhite}>옮길 내용 복사</button>
        </div>
        <label className={label} htmlFor="lead-contract-link">서명 끝난 계약서 링크
          <input id="lead-contract-link" value={link} onChange={(e) => setLink(e.target.value)} inputMode="url" placeholder="https://sign.bandeutjipsuri.co.kr/s/?t=…" className={input} />
        </label>
        <button type="button" disabled={busy || !link.trim()} onClick={() => void connectContract()} className={btnBlock}>계약서 연결하고 현장 일지 만들기</button>
        {!lead.siteId && (
          <div className="grid gap-2 border-t border-[#e5e8eb] pt-4">
            <p className="text-[14px] text-[#6b7684]">계약서 링크 없이 계약했다면, 현장 일지를 바로 만들 수 있어요. 지역·작업 범위·희망 날짜가 채워지고 상태가 &lsquo;계약&rsquo;이 돼요.</p>
            <button type="button" disabled={busy} onClick={() => void convert()} className={ghost}>링크 없이 현장 일지 만들기</button>
          </div>
        )}
      </Sheet>
    </Page>
  );
}
