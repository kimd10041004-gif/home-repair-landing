"use client";

// 추가 공사(변경 계약): 계약서 앱 '추가 공사'와 같은 칸·같은 계산·같은 표.
// 손님 서명은 계약서 앱 서명 화면(/x/)에서 그대로 한다. 여기서는 만들기·고치기·링크 보내기·취소.
import { useState } from "react";
import { ask, Chip, Group, Icon, Sheet, ghostOnWhite, smallGhost, btn, toast } from "../../../ds";
import { msText, won } from "@/lib/docsShared";
import { Field, Text } from "../../form";

export type CO = { id?: string; no: number; status: string; signer?: string; by?: string; signed?: number; viewed?: number; created?: number; expires?: number; snap?: Record<string, unknown> };
type Item = { t: string; amt: string };

const coOk = (x: CO) => x.status === "signed" || x.status === "agreed";
/** 계약서 앱 CO_ST */
const coSt = (x: CO, now: number): [string, "success" | "warn" | "neutral"] => x.status === "signed" ? ["고객 서명", "success"] : x.status === "agreed" ? ["문자·카톡 합의", "success"]
  : (x.expires ?? 0) < now ? ["링크 기간 지남", "neutral"] : [x.viewed ? "고객이 열어봄" : "서명 대기", "warn"];
/** 계약서 앱 coCalc */
function coCalc(items: Item[], vm: string) {
  let sp = items.reduce((a, it) => a + Math.round(Number(it.amt.replace(/[^0-9-]/g, "")) || 0), 0), v: number, t: number;
  if (vm === "excl") { v = Math.round(sp * 0.1); t = sp + v; } else if (vm === "incl") { t = sp; v = t - Math.round(sp / 1.1); sp = t - v; } else { v = 0; t = sp; }
  return { supply: sp, vat: v, total: t };
}
const num = (v: unknown) => Number(v) || 0;
const fmtW = (s: string) => { const d = s.replace(/[^0-9]/g, ""); return d ? Number(d).toLocaleString("ko-KR") : ""; };
const ymdNow = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

export default function ChangeOrders({ cid, list, canEdit, status, origTotal, contractVat, workStart, workEnd, title, onChanged, lim }: {
  cid: string; list: CO[]; canEdit: boolean; status: string; origTotal: number; contractVat?: string; workStart?: string; workEnd?: string; title: string; onChanged: () => void; lim: boolean;
}) {
  const [open, setOpen] = useState<null | { old?: CO }>(null);
  const [v, setV] = useState({ items: [{ t: "", amt: "" }] as Item[], vat: "excl", end: "", pw: "bal", due: "", note: "" });
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());
  const ok = list.filter(coOk);
  const ext = ok.reduce((a, x) => a + num(x.snap?.total), 0);
  const canAdd = canEdit && !lim && (status === "signed" || status === "request");

  function start(old?: CO) {
    const o = (old?.snap ?? {}) as Record<string, unknown>;
    const items = Array.isArray(o.items) && o.items.length ? (o.items as { t: string; amt: number }[]).map((it) => ({ t: it.t, amt: it.amt ? String(it.amt) : "" })) : [{ t: "", amt: "" }];
    setV({ items, vat: (o.vm as string) || (contractVat === "incl" ? "incl" : contractVat === "none" ? "none" : "excl"), end: (o.end as string) || "", pw: (o.pw as string) || "bal", due: (o.due as string) || "", note: (o.note as string) || "" });
    setOpen({ old });
  }
  async function share(link: string, text: string) {
    if (navigator.share) { try { await navigator.share({ title: "추가공사 확인서", text, url: link }); return; } catch (e) { if (e instanceof Error && e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(`${text}\n${link}`); toast("보낼 글과 링크를 복사했어요. 카톡에 붙여 넣어 보내 주세요."); } catch { toast(link, "neutral"); }
  }
  async function save(mode: "link" | "agreed") {
    const items = v.items.map((it) => ({ t: it.t.trim(), amt: it.amt.replace(/[^0-9-]/g, "") })).filter((it) => it.t || it.amt);
    if (!items.length) { toast("추가하는 일과 금액을 적어 주세요", "danger"); return; }
    const bad = items.find((it) => !it.t || !Number(it.amt));
    if (bad) { toast(bad.t ? `"${bad.t}" 금액을 적어 주세요` : "금액만 있고 내용이 없는 줄이 있어요", "danger"); return; }
    if (v.pw === "date" && !v.due) { toast("추가 금액 받는 날을 골라 주세요", "danger"); return; }
    const k = coCalc(items, v.vat);
    if (mode === "agreed" && !(await ask({ title: "문자·카톡으로 이미 합의했나요?", text: `합계 ${won(k.total)}이 계약 금액에 바로 더해져요. 합의한 문자·카톡 화면은 현장 기록에 캡처로 남겨 두세요.`, ok: "합의했어요" }))) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/admin/docs/c/${cid}/change`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, coId: open?.old?.id, items, vm: v.vat, end: v.end, pw: v.pw, due: v.due, note: v.note }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { toast(d.error ?? "저장하지 못했어요.", "danger"); return; }
      setOpen(null);
      onChanged();
      if (mode === "agreed") toast(v.end && v.end !== workEnd ? `추가 공사 #${d.no} 기록 · 공사 끝나는 날은 일정에서 옮겨 주세요` : `추가 공사 #${d.no} 기록했어요 · 합계 ${won(d.total)}`);
      else { toast(`추가 공사 #${d.no} 확인서를 만들었어요`); void share(d.link, d.text); }
    } finally { setBusy(false); }
  }
  async function voidIt(x: CO) {
    if (!x.id || !(await ask({ title: `추가 공사 #${x.no}를 취소할까요?`, text: x.status === "agreed" ? "합의 기록이 빠지고 계약 금액에서도 빠져요." : "보낸 서명 링크가 더는 열리지 않아요.", ok: "취소하기", danger: true }))) return;
    const r = await fetch(`/api/admin/docs/c/${cid}/change`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "void", coId: x.id }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { toast(d.error ?? "취소하지 못했어요.", "danger"); return; }
    toast(`추가 공사 #${x.no}를 취소했어요`, "neutral"); onChanged();
  }
  async function resend(x: CO) {
    const r = await fetch(`/api/admin/docs/c/${cid}/change`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "link", coId: x.id }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { toast(d.error ?? "링크를 불러오지 못했어요.", "danger"); return; }
    const s = (x.snap ?? {}) as { items?: { t: string }[]; total?: number; vm?: string };
    void share(d.link, `[다다철거] 추가공사 확인서\n${title} 현장에 추가로 진행할 작업과 금액입니다.\n· ${(s.items ?? []).map((it) => it.t).join(", ")}\n· 추가 금액 ${won(num(s.total))}${s.vm === "excl" ? "(부가세 포함)" : ""}\n아래 링크에서 확인하시고 서명해 주세요.`);
  }
  const k = coCalc(v.items.filter((it) => it.t.trim() && it.amt.trim()), v.vat);

  if (lim || (!list.length && !canAdd)) return null;
  return (
    <>
      <Group title={<>추가 공사 <span className="font-medium text-[#8b95a1]">{list.length}건</span></>}
        footer={ext ? `원래 계약 ${won(origTotal)} + 추가 ${won(ext)} = ${won(origTotal + ext)} (손님 서명·합의한 것만 더해요)` : "철거 중 늘어난 일은 작업 전에 금액을 합의해 남겨요(계약서 제11조)."}
        aside={canAdd ? <button type="button" onClick={() => start()} className={smallGhost}><Icon name="plus" size={16} />추가 공사</button> : undefined}>
        {list.map((x) => {
          const [st, tone] = coSt(x, now); const s = (x.snap ?? {}) as Record<string, unknown>;
          return (
            <li key={`co-${x.no}-${x.id}-${x.created}`} className="grid gap-2 px-4 py-3">
              <div className="flex items-center justify-between gap-2"><span className="text-[15px] font-semibold text-[#191f28]">추가 공사 #{x.no}</span><Chip tone={tone}>{st}</Chip></div>
              <p className="text-[14px] text-[#4e5968]">{(Array.isArray(s.items) ? (s.items as { t: string }[]).map((it) => it.t).join(", ") : "")} · <b>{won(num(s.total))}</b></p>
              <p className="text-[12px] text-[#8b95a1]">{[x.created ? `만듦 ${msText(x.created)}` : "", x.by ? `${x.by}` : "", x.signed ? `${x.status === "agreed" ? "합의 기록" : "서명"} ${msText(x.signed)}` : "", x.signer ? `서명한 분 ${x.signer}` : "", s.pwTxt ? `받는 때: ${s.pwTxt}` : s.due ? `받는 날 ${s.due}` : ""].filter(Boolean).join(" · ")}</p>
              {canAdd && x.status !== "signed" && (
                <div className="flex flex-wrap gap-1.5">
                  {x.status === "pending" && (x.expires ?? 0) > now && <button type="button" onClick={() => void resend(x)} className={smallGhost}>링크 다시 보내기</button>}
                  <button type="button" onClick={() => start(x)} className={smallGhost}>고치기</button>
                  <button type="button" onClick={() => void voidIt(x)} className="h-10 rounded-[10px] px-3 text-[14px] font-semibold text-[#d22030]">취소</button>
                </div>
              )}
            </li>
          );
        })}
        {!list.length && <li className="px-4 py-4 text-[14px] text-[#8b95a1]">아직 추가 공사가 없어요.</li>}
      </Group>

      <Sheet open={!!open} title={open?.old ? `추가 공사 #${open.old.no} 고치기` : "추가 공사"} onClose={() => setOpen(null)}>
        <p className="text-[14px] text-[#6b7684]">{title} · 원래 계약 {won(origTotal)}{ext ? ` · 이미 추가 ${won(ext)}` : ""}</p>
        <div className="grid gap-2">
          <p className="text-[14px] font-semibold text-[#191f28]">추가하는 일과 금액 <span className="font-normal text-[#8b95a1]">(부가세 {v.vat === "excl" ? "빼고" : v.vat === "incl" ? "넣어서" : "없이"} 적기)</span></p>
          {v.items.map((it, i) => (
            <div key={i} className="flex gap-1.5">
              <input aria-label={`추가하는 일 ${i + 1}`} value={it.t} maxLength={200} placeholder="예: 베란다 타일 철거 (8㎡)" onChange={(e) => setV({ ...v, items: v.items.map((x, j) => (j === i ? { ...x, t: e.target.value } : x)) })}
                className="h-12 min-w-0 flex-1 rounded-xl border border-[#e5e8eb] bg-white px-3 text-base" />
              <input aria-label={`금액 ${i + 1}`} value={fmtW(it.amt)} inputMode="numeric" placeholder="금액" onChange={(e) => setV({ ...v, items: v.items.map((x, j) => (j === i ? { ...x, amt: e.target.value.replace(/[^0-9]/g, "") } : x)) })}
                className="h-12 w-[120px] rounded-xl border border-[#e5e8eb] bg-white px-3 text-right text-base tabular-nums" />
              {v.items.length > 1 && <button type="button" aria-label="이 줄 지우기" onClick={() => setV({ ...v, items: v.items.filter((_, j) => j !== i) })} className="h-12 w-10 rounded-xl text-[#8b95a1]">✕</button>}
            </div>
          ))}
          {v.items.length < 30 && <button type="button" onClick={() => setV({ ...v, items: [...v.items, { t: "", amt: "" }] })} className={smallGhost}><Icon name="plus" size={16} />한 줄 더</button>}
        </div>
        <div className="grid gap-1.5">
          <p className="text-[14px] font-semibold">부가세</p>
          <div className="flex flex-wrap gap-1.5">{[["excl", "별도 (10% 더함)"], ["incl", "금액에 포함"], ["none", "없음"]].map(([x, l]) => (
            <button key={x} type="button" aria-pressed={v.vat === x} onClick={() => setV({ ...v, vat: x })} className={`h-10 rounded-[10px] px-3 text-[14px] font-semibold ring-1 ${v.vat === x ? "bg-[#23392f] text-white ring-[#23392f]" : "bg-white text-[#4e5968] ring-[#e5e8eb]"}`}>{l}</button>
          ))}</div>
          <p className="rounded-xl bg-white p-3 text-[14px] text-[#4e5968]">공급가 {won(k.supply)} · 부가세 {won(k.vat)} · <b className="text-[#191f28]">합계 {won(k.total)}</b></p>
        </div>
        <Field k="공사 끝나는 날 변경 (없으면 비움)" hint={`지금: ${workEnd || "미정"}`}><Text type="date" value={v.end} onChange={(x) => setV({ ...v, end: x })} /></Field>
        <div className="grid gap-1.5">
          <p className="text-[14px] font-semibold">추가 금액 받는 때</p>
          <div className="flex flex-wrap gap-1.5">{[["bal", "잔금 때 같이"], ["now", "이 작업 끝나고 바로"], ["date", "날짜 정하기"]].map(([x, l]) => (
            <button key={x} type="button" aria-pressed={v.pw === x} onClick={() => setV({ ...v, pw: x })} className={`h-10 rounded-[10px] px-3 text-[14px] font-semibold ring-1 ${v.pw === x ? "bg-[#23392f] text-white ring-[#23392f]" : "bg-white text-[#4e5968] ring-[#e5e8eb]"}`}>{l}</button>
          ))}</div>
          {v.pw === "date" && <Text type="date" value={v.due} onChange={(x) => setV({ ...v, due: x })} />}
        </div>
        <Field k="메모 (확인서에 들어감 · 선택)"><Text value={v.note} onChange={(x) => setV({ ...v, note: x })} max={200} placeholder="예: 철거 중 발견된 이중 바닥 추가 철거" /></Field>
        {v.end && workStart && v.end < workStart && <p className="text-[13px] text-[#d22030]">공사 끝나는 날이 시작일({workStart})보다 빨라요.</p>}
        <div className="grid gap-2">
          <button type="button" disabled={busy} onClick={() => void save("link")} className={`${btn} w-full`}>{busy ? "저장 중…" : "손님 서명 받기(링크 만들기)"}</button>
          <button type="button" disabled={busy} onClick={() => void save("agreed")} className={`${ghostOnWhite} w-full`}>문자·카톡으로 합의함 (기록만)</button>
        </div>
        <p className="text-[12px] text-[#8b95a1]">계약서 앱의 추가 공사와 같은 표에 같은 모양으로 저장돼요. 오늘 {ymdNow()} 날짜로 확인서가 만들어져요.</p>
      </Sheet>
    </>
  );
}
