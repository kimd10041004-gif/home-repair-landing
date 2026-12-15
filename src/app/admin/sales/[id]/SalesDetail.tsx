"use client";

// 영업 연락할 곳 하나: 전화·문자 → 결과 기록(다음 연락일 같이) → 기록 목록. 담당 바꾸기, 연락 거절, 거래 시작.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { josa } from "@/lib/josa";
import { CHANNEL_LABEL, RESULT_LABEL, SALES_KIND_LABEL, SALES_STATUS_LABEL, type SalesTarget, type SalesTouch, type TouchChannel, type TouchResult } from "@/lib/orgShared";
import { Empty, Group, NextCard, PageHead, Row, Sheet } from "../../partners/ui";
import { btnBlock, ghost, input, label } from "../../partners/parts";
import { call, errText } from "../../staff/shared";
import { ask, toast, Skeleton, ContactBar, DetailLayout, MoreMenu, Page, Slot, shortDate, whenText, Chip } from "../../ds";
import { LEAD_STAGE_LABEL, type LeadStatus } from "@/lib/leadShared";
import { dueText, SalesForm, seoulToday } from "../SalesList";

const addDays = (ymd: string, n: number) => {
  const d = new Date(`${ymd}T12:00:00+09:00`);
  d.setUTCDate(d.getUTCDate() + n);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(d);
};
const QUICK = [["내일", 1], ["3일 뒤", 3], ["1주 뒤", 7], ["2주 뒤", 14], ["한 달 뒤", 30]] as const;
const RESULTS: TouchResult[] = ["no_answer", "talked", "interested", "meeting", "won", "refused"];
const CHANNELS: TouchChannel[] = ["call", "sms", "kakao", "visit", "email"];
// 결과마다 알맞은 다음 연락일(바꿀 수 있음)
const NEXT_BY_RESULT: Partial<Record<TouchResult, number>> = { no_answer: 1, talked: 14, interested: 3, meeting: 7, etc: 7 };
/** 12/11 17:34 */
const when = (s: string) => whenText(s);
/** 이 영업처에서 들어온 상담(내가 볼 수 있는 것만, 서버가 거른 것) */
type FromLead = { id: string; area: string; status: LeadStatus; createdAt: string; quoteAmount: number | null; contract: boolean; mine: boolean; readOnly: boolean };
type DetailRes = { item: SalesTarget; log: SalesTouch[]; leads?: FromLead[]; canAddLead?: boolean; canAddPartner?: boolean };

export default function SalesDetail({ id, base = "/admin" }: { id: string; base?: string }) {
  const [t, setT] = useState<SalesTarget | null>(null);
  const [log, setLog] = useState<SalesTouch[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"touch" | "edit" | "owner" | null>(null);
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [more, setMore] = useState<Omit<DetailRes, "item" | "log">>({});
  const today = seoulToday();

  const load = useCallback(async () => {
    try {
      const r = await call<DetailRes>(`/api/admin/sales/${id}`, "GET");
      setT(r.item);
      setLog(r.log);
      setMore({ leads: r.leads, canAddLead: r.canAddLead, canAddPartner: r.canAddPartner });
    } catch (e) {
      setErr(errText(e));
    }
  }, [id]);
  useEffect(() => {
    let live = true;
    call<DetailRes>(`/api/admin/sales/${id}`, "GET")
      .then((r) => live && (setT(r.item), setLog(r.log), setMore({ leads: r.leads, canAddLead: r.canAddLead, canAddPartner: r.canAddPartner })))
      .catch((e) => live && setErr(errText(e)));
    return () => {
      live = false;
    };
  }, [id]);
  useEffect(() => {
    if (!t?.canAssign) return;
    fetch("/api/admin/staff/people", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => setPeople(d?.people ?? [])).catch(() => setPeople([]));
  }, [t?.canAssign]);

  async function patch(body: Record<string, unknown>, ok: string) {
    setMsg(null);
    try {
      const r = await call<{ item: SalesTarget }>(`/api/admin/sales/${id}`, "PUT", { name: t!.name, kind: t!.kind, ...body });
      setT(r.item);
      toast(ok);
      setSheet(null);
    } catch (e) {
      setMsg(errText(e));
    }
  }

  if (err) return <Wrap><p className="rounded-2xl bg-[#ffeeee] p-4 text-[15px] text-[#d22030]">{err}</p><Link href={`${base}/sales`} className={ghost}>영업 연락 목록</Link></Wrap>;
  if (!t) return <Wrap><Skeleton /></Wrap>;
  const d = dueText(t.next_at, today);
  const digits = t.phone.replace(/[^0-9]/g, "");
  const canCall = !t.dnc && !t.piiHidden && digits.length >= 9;

  return (
    <Wrap>
      <PageHead section="sales" title={t.name} back={{ href: `${base}/sales`, label: "영업 연락" }}
        sub={[SALES_KIND_LABEL[t.kind], t.region, SALES_STATUS_LABEL[t.status], t.ownerName ? `담당 ${t.ownerName}` : "담당 없음"].filter(Boolean).join(" · ")}
        right={t.canEdit && !t.dnc ? <MoreMenu items={[
          { label: "정보 고치기", sub: "이름·종류·연락처·지역·메모", onClick: () => setSheet("edit") },
          t.status !== "paused" ? { label: "잠시 보류", sub: "오늘 목록에서 빼요. 언제든 다시 열 수 있어요", onClick: () => void patch({ status: "paused", next_at: "" }, "보류했어요.") } : null,
          (t.status === "paused" || t.status === "refused") ? { label: "다시 연락하기", sub: "오늘 연락할 곳에 다시 넣어요", onClick: () => void patch({ status: "new", next_at: today }, "다시 연락 목록에 넣었어요.") } : null,
          { label: "연락 거절로 표시", sub: "다시 연락하지 말라고 한 곳. 목록에서 빠져요", danger: true, onClick: async () => { if (await ask({ title: `${josa(t.name, "을")} 연락 거절로 표시할까요?`, text: "목록에서 빠지고, 다시 연락할 수 없어요.", ok: "거절로 표시", danger: true })) void patch({ dnc: true, status: "refused", next_at: "" }, "연락 거절로 표시했어요."); } },
        ]} /> : undefined} />
      {msg && <p className="rounded-xl bg-[#ffeeee] p-3 text-[14px] text-[#b0182a]" role="alert">{msg}</p>}

      <DetailLayout
        main={<>
          <Slot n={1}>
      {canCall && <ContactBar phone={t.phone} name={t.contact_name || undefined} />}

      {t.dnc ? (
        <NextCard title="연락 거절" text="다시 연락하지 말라고 한 곳이에요. 연락 목록에서 빠져 있어요." tone="none" />
      ) : t.status === "won" ? (
        <NextCard title="거래 시작" tone="done"
          text={t.partner_id ? "업체 명부에 넣었어요. 이곳이 주는 일은 아래 '이곳에서 받은 일'로 넣어 주세요."
            : more.canAddPartner ? "업체 명부에 넣으면 현장 요청·정산까지 이어져요."
            : "업체 명부에 넣는 것은 사장님·실장이 해요. 거래 시작을 알려 주세요. 이곳이 주는 일은 아래 '이곳에서 받은 일'로 넣으면 돼요."}
          action={!t.partner_id && more.canAddPartner ? <Link href={`${base}/partners?add=1&name=${encodeURIComponent(t.name)}`} className={btnBlock}>업체로 등록하기</Link> : undefined} />
      ) : (
        <NextCard title={`다음 연락 · ${d.text}`} tone={d.tone} text={log[0] ? `지난번: ${CHANNEL_LABEL[log[0].channel]} · ${RESULT_LABEL[log[0].result]}${log[0].memo ? ` · ${log[0].memo}` : ""}` : "아직 연락 전이에요."}
          action={t.canEdit ? <button type="button" className={canCall ? `${ghost} w-full` : btnBlock} onClick={() => setSheet("touch")}>연락 결과 남기기</button> : undefined} />
      )}

          </Slot>
          <Slot n={3}>
      {/* 이 영업처가 준 일감: 상담으로 넣으면 견적·계약까지 이어지고, 다른 사람이 맡아도 여기서 진행을 본다 */}
      {(more.canAddLead || (more.leads?.length ?? 0) > 0) && !t.dnc && (
        <Group title={`이곳에서 받은 일 ${more.leads?.length ?? 0}건`}
          aside={more.canAddLead ? <Link href={`${base}/leads?new=1&sales=${encodeURIComponent(t.id)}&salesName=${encodeURIComponent(t.name)}`} className="-my-2 inline-flex min-h-11 items-center text-[14px] font-semibold text-[#23392f]">+ 일감 넣기</Link> : undefined}
          footer={more.leads?.length ? "내가 넣은 일은 다른 사람이 맡아도 여기서 진행을 볼 수 있어요(고치기는 맡은 사람이 해요)." : undefined}>
          {more.leads?.length ? more.leads.map((l) => (
            <Row key={l.id} href={`${base}/leads/${l.id}`} title={l.area}
              sub={[l.quoteAmount ? `견적 ${l.quoteAmount.toLocaleString("ko-KR")}원` : "", l.contract ? "계약서 이어짐" : "", l.mine ? "내가 맡음" : l.readOnly ? "다른 직원이 맡음 · 보기만" : ""].filter(Boolean).join(" · ") || undefined}
              right={<Chip tone={l.status === "won" ? "success" : l.status === "lost" ? "neutral" : "info"}>{LEAD_STAGE_LABEL[l.status] ?? l.status}</Chip>} rightSub={shortDate(l.createdAt.slice(0, 10))} />
          )) : <li><Empty title="아직 받은 일이 없어요" text="이곳에서 견적·철거 문의를 받으면 '+ 일감 넣기'로 상담에 넣어 주세요. 견적·계약까지 한 흐름으로 이어져요." /></li>}
        </Group>
      )}
      <Group title={`연락 기록 ${log.length}번`}>
        {log.length ? log.map((x) => (
          <Row key={x.id} title={`${CHANNEL_LABEL[x.channel]} · ${RESULT_LABEL[x.result]}`} sub={[x.memo, x.next_at ? `다음 연락 ${shortDate(x.next_at)}` : ""].filter(Boolean).join(" · ") || undefined}
            right={<span className="text-[13px] font-normal text-[#6b7684]">{when(x.at)}</span>} rightSub={x.by ?? ""} tone={x.result === "refused" ? "urgent" : x.result === "interested" || x.result === "meeting" || x.result === "won" ? "done" : undefined} />
        )) : <li><Empty title="아직 기록이 없어요" text="연락할 때마다 남기면, 누가 언제 무엇을 이야기했는지 이어서 볼 수 있어요." /></li>}
      </Group>

          </Slot>
        </>}
        side={<>
          <Slot n={2}>
      <Group title="정보" footer={t.canEdit ? "줄을 누르면 고칠 수 있어요." : undefined}>
        {(() => { const edit = t.canEdit ? () => setSheet("edit") : undefined; return (<>
        <Row title="상대 담당자" sub={t.piiHidden ? "연락처 권한이 없어 가려져 있어요" : undefined} right={t.contact_name || "없음"} onClick={edit} />
        {!canCall && <Row title="전화" right={t.phone ? (t.piiHidden ? t.phone : t.phone.replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3")) : "없음"} onClick={edit} />}
        <Row title="담당" right={t.ownerName ?? "없음"} onClick={t.canAssign ? () => setSheet("owner") : undefined} />
        <Row title="찾은 곳" right={t.source || "없음"} onClick={edit} />
        <Row title="메모" sub={t.note || "없음"} onClick={edit} />
        </>); })()}
      </Group>

          </Slot>
        </>} />

      <Sheet open={sheet === "touch"} title="연락 결과 남기기" onClose={() => setSheet(null)}>
        {sheet === "touch" && <TouchForm id={id} onSaved={async () => { setSheet(null); toast("기록했어요."); await load(); }} />}
      </Sheet>
      <Sheet open={sheet === "edit"} title="정보 고치기" onClose={() => setSheet(null)}>
        {sheet === "edit" && <SalesForm t={t} onSaved={async () => { setSheet(null); toast("저장했어요."); await load(); }} />}
      </Sheet>
      <Sheet open={sheet === "owner"} title="담당 정하기" onClose={() => setSheet(null)}>
        <ul className="divide-y divide-[#f2f4f6] overflow-hidden rounded-2xl bg-white">
          {[{ id: "", name: "담당 없음" }, ...people].map((p) => (
            <Row key={p.id || "none"} title={p.name} selected={p.id === (t.owner ?? "")}
              onClick={() => void patch({ owner: p.id }, p.id ? `${p.name}님에게 맡겼어요.` : "담당을 비웠어요.")} />
          ))}
        </ul>
      </Sheet>
    </Wrap>
  );
}

function TouchForm({ id, onSaved }: { id: string; onSaved: () => void }) {
  const today = seoulToday();
  const [channel, setChannel] = useState<TouchChannel>("call");
  const [result, setResult] = useState<TouchResult | null>(null);
  const [memo, setMemo] = useState("");
  const [next, setNext] = useState("");
  const [dnc, setDnc] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const pick = (r: TouchResult) => {
    setResult(r);
    const n = NEXT_BY_RESULT[r];
    setNext(n ? addDays(today, n) : "");
  };
  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      await call(`/api/admin/sales/${id}`, "POST", { channel, result, memo, next_at: next, dnc });
      onSaved();
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  }
  const chip = (on: boolean) => `inline-flex h-10 shrink-0 items-center rounded-full px-4 text-[14px] font-semibold transition-colors ${on ? "bg-[#23392f] text-white" : "bg-white text-[#4e5968] ring-1 ring-[#e5e8eb] active:bg-[#f2f4f6]"}`;
  return (
    <div className="grid gap-4">
      <fieldset className="grid gap-1.5"><legend className={label}>어떻게</legend>
        <div className="flex flex-wrap gap-2">{CHANNELS.map((c) => <button key={c} type="button" className={chip(channel === c)} aria-pressed={channel === c} onClick={() => setChannel(c)}>{CHANNEL_LABEL[c]}</button>)}</div>
      </fieldset>
      <fieldset className="grid gap-1.5"><legend className={label}>결과</legend>
        <div className="grid grid-cols-3 gap-2">{RESULTS.map((r) => <button key={r} type="button" className={chip(result === r)} aria-pressed={result === r} onClick={() => pick(r)}>{RESULT_LABEL[r]}</button>)}</div>
      </fieldset>
      <label className={label}>메모 <span className="text-[#8b95a1]">(선택)</span><textarea className="mt-1.5 block w-full rounded-xl border border-[#e5e8eb] bg-white p-3 text-base" rows={3} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="예: 다음 주 상가 철거 견적 보내 달라고 함" /></label>
      {result && result !== "refused" && result !== "won" && (
        <div className="grid gap-1.5">
          <span className={label}>다음 연락일</span>
          <div className="flex flex-wrap gap-2">{QUICK.map(([t, n]) => <button key={t} type="button" className={chip(next === addDays(today, n))} onClick={() => setNext(addDays(today, n))}>{t}</button>)}</div>
          <input type="date" className={input} value={next} min={today} onChange={(e) => setNext(e.target.value)} />
        </div>
      )}
      {result === "refused" && (
        <label className="flex min-h-11 items-center gap-2 text-[15px]"><input type="checkbox" className="h-5 w-5 accent-[#23392f]" checked={dnc} onChange={(e) => setDnc(e.target.checked)} />다시 연락하지 말라고 했어요(연락 거절)</label>
      )}
      {err && <p className="rounded-xl bg-[#ffeeee] p-3 text-[14px] text-[#d22030]" role="alert">{err}</p>}
      <button type="button" className={btnBlock} disabled={busy || !result} onClick={() => void submit()}>{busy ? "기록하는 중" : "기록하기"}</button>
    </div>
  );
}

function Wrap({ children }: { children: React.ReactNode }) {
  return <Page wide>{children}</Page>;
}
