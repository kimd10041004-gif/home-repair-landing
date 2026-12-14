"use client";

// 영업 연락할 곳 하나: 전화·문자 → 결과 기록(다음 연락일 같이) → 기록 목록. 담당 바꾸기, 연락 거절, 거래 시작.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CHANNEL_LABEL, RESULT_LABEL, SALES_KIND_LABEL, SALES_STATUS_LABEL, type SalesStatus, type SalesTarget, type SalesTouch, type TouchChannel, type TouchResult } from "@/lib/orgShared";
import { Empty, Group, NextCard, PageHead, Row, Sheet } from "../../partners/ui";
import { btnBlock, ghost, input, label } from "../../partners/parts";
import { call, errText } from "../../staff/shared";
import { ask, toast } from "../../ds";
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
const when = (s: string) => new Date(s).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

export default function SalesDetail({ id, base = "/admin" }: { id: string; base?: string }) {
  const [t, setT] = useState<SalesTarget | null>(null);
  const [log, setLog] = useState<SalesTouch[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [sheet, setSheet] = useState<"touch" | "edit" | "owner" | null>(null);
  const [people, setPeople] = useState<{ id: string; name: string }[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const today = seoulToday();

  const load = useCallback(async () => {
    try {
      const r = await call<{ item: SalesTarget; log: SalesTouch[] }>(`/api/admin/sales/${id}`, "GET");
      setT(r.item);
      setLog(r.log);
    } catch (e) {
      setErr(errText(e));
    }
  }, [id]);
  useEffect(() => {
    let live = true;
    call<{ item: SalesTarget; log: SalesTouch[] }>(`/api/admin/sales/${id}`, "GET")
      .then((r) => live && (setT(r.item), setLog(r.log)))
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
  if (!t) return <Wrap><p className="text-[15px] text-[#6b7684]">불러오는 중…</p></Wrap>;
  const d = dueText(t.next_at, today);
  const digits = t.phone.replace(/[^0-9]/g, "");
  const canCall = !t.dnc && !t.piiHidden && digits.length >= 9;

  return (
    <Wrap>
      <PageHead section="sales" title={t.name} back={{ href: `${base}/sales`, label: "영업 연락" }}
        sub={[SALES_KIND_LABEL[t.kind], t.region, SALES_STATUS_LABEL[t.status], t.ownerName ? `담당 ${t.ownerName}` : "담당 없음"].filter(Boolean).join(" · ")} />
      {msg && <p className="rounded-xl bg-[#ffeeee] p-3 text-[14px] text-[#b0182a]" role="alert">{msg}</p>}

      {t.dnc ? (
        <NextCard title="연락 거절" text="다시 연락하지 말라고 한 곳이에요. 연락 목록에서 빠져 있어요." tone="none" />
      ) : t.status === "won" ? (
        <NextCard title="거래 시작" text={t.partner_id ? "업체 명부에 넣었어요." : "업체 명부에 넣으면 현장 요청·정산까지 이어져요."} tone="done"
          action={!t.partner_id ? <Link href={`${base}/partners`} className={btnBlock}>업체 명부 열기</Link> : undefined} />
      ) : (
        <NextCard title={`다음 연락 · ${d.text}`} tone={d.tone} text={log[0] ? `지난번: ${CHANNEL_LABEL[log[0].channel]} · ${RESULT_LABEL[log[0].result]}${log[0].memo ? ` · ${log[0].memo}` : ""}` : "아직 연락 전이에요."}
          action={t.canEdit ? (
            <div className="grid gap-2">
              {canCall && <div className="grid grid-cols-2 gap-2"><a href={`tel:${digits}`} className={btnBlock}>전화</a><a href={`sms:${digits}`} className={ghost}>문자</a></div>}
              <button type="button" className={canCall ? ghost : btnBlock} onClick={() => setSheet("touch")}>연락 결과 남기기</button>
            </div>
          ) : undefined} />
      )}

      <Group title="정보">
        <Row title="상대 담당자" sub={t.piiHidden ? "연락처 권한이 없어 가려져 있어요" : undefined} right={t.contact_name || "없음"} />
        <Row title="전화" right={t.phone ? (t.piiHidden ? t.phone : t.phone.replace(/^(\d{3})(\d{3,4})(\d{4})$/, "$1-$2-$3")) : "없음"} />
        <Row title="맡은 직원" right={t.ownerName ?? "없음"} onClick={t.canAssign ? () => setSheet("owner") : undefined} />
        {t.source && <Row title="찾은 곳" right={t.source} />}
        {t.note && <Row title="메모" sub={t.note} />}
        {t.canEdit && <Row title="정보 고치기" onClick={() => setSheet("edit")} />}
      </Group>

      <Group title={`연락 기록 ${log.length}번`}>
        {log.length ? log.map((x) => (
          <Row key={x.id} title={`${CHANNEL_LABEL[x.channel]} · ${RESULT_LABEL[x.result]}`} sub={[x.memo, x.next_at ? `다음 ${Number(x.next_at.slice(5, 7))}.${Number(x.next_at.slice(8))}` : ""].filter(Boolean).join(" · ") || undefined}
            right={<span className="text-[13px] font-normal text-[#6b7684]">{when(x.at)}</span>} rightSub={x.by ?? ""} tone={x.result === "refused" ? "urgent" : x.result === "interested" || x.result === "meeting" || x.result === "won" ? "done" : undefined} />
        )) : <li><Empty title="아직 기록이 없어요" text="연락할 때마다 남기면, 누가 언제 무엇을 이야기했는지 이어서 볼 수 있어요." /></li>}
      </Group>

      {t.canEdit && !t.dnc && (
        <Group title="상태">
          {(["paused", "new"] as SalesStatus[]).filter((s) => s === "paused" ? t.status !== "paused" : t.status === "paused" || t.status === "refused").map((s) => (
            <Row key={s} title={s === "paused" ? "잠시 보류" : "다시 연락하기"} sub={s === "paused" ? "오늘 목록에서 빼요. 언제든 다시 열 수 있어요" : undefined} onClick={() => void patch({ status: s, next_at: s === "new" ? today : "" }, s === "paused" ? "보류했어요." : "다시 연락 목록에 넣었어요.")} />
          ))}
          <Row title={<span className="text-[#d22030]">연락 거절로 표시</span>} sub="다시 연락하지 말라고 한 곳. 목록에서 빠지고 다시 연락할 수 없어요" onClick={async () => { if (await ask({ title: `${t.name}을(를) 연락 거절로 표시할까요?`, text: "목록에서 빠지고, 다시 연락할 수 없어요.", ok: "거절로 표시", danger: true })) void patch({ dnc: true, status: "refused", next_at: "" }, "연락 거절로 표시했어요."); }} />
        </Group>
      )}

      <Sheet open={sheet === "touch"} title="연락 결과 남기기" onClose={() => setSheet(null)}>
        {sheet === "touch" && <TouchForm id={id} onSaved={async () => { setSheet(null); toast("기록했어요."); await load(); }} />}
      </Sheet>
      <Sheet open={sheet === "edit"} title="정보 고치기" onClose={() => setSheet(null)}>
        {sheet === "edit" && <SalesForm t={t} onSaved={async () => { setSheet(null); toast("저장했어요."); await load(); }} />}
      </Sheet>
      <Sheet open={sheet === "owner"} title="맡은 직원" onClose={() => setSheet(null)}>
        <div className="grid gap-2">
          {[{ id: "", name: "맡은 사람 없음" }, ...people].map((p) => (
            <button key={p.id || "none"} type="button" className={`h-12 rounded-xl border px-4 text-left text-[15px] ${p.id === (t.owner ?? "") ? "border-[#23392f] bg-[#f3f6f1] font-semibold" : "border-[#e5e8eb] bg-white"}`}
              onClick={() => void patch({ owner: p.id }, p.id ? `${p.name}님에게 맡겼어요.` : "담당을 비웠어요.")}>{p.name}</button>
          ))}
        </div>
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
  const chip = (on: boolean) => `h-11 rounded-xl border px-3 text-[14px] font-semibold ${on ? "border-[#23392f] bg-[#23392f] text-white" : "border-[#e5e8eb] bg-white text-[#333d4b]"}`;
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
  return <div className="mx-auto grid max-w-2xl gap-5 px-4 py-6 pb-32 text-[#191f28]">{children}</div>;
}
