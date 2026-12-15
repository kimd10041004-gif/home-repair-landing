"use client";

// 계약서 한 장의 돈·마무리 카드: 계약서 앱 계약서 화면의 '입금 관리', '완료확인서', '인건비 · 수익'과 같은 내용·같은 계산.
// 저장은 docs_v8(oa_doc_contract_act): 칸 하나씩 바꾸고, 계약서 앱이 옛 내용으로 저장해도 지워지지 않게 줄 단위로 합친다.
import { useState } from "react";
import {
  COST_KIND, PAY_KIND, PAY_METHODS, PROOFS, contractCalc, costParts, crewOf, dayShort, doneCalc, doneChecks, msText, num, won, ymdKst,
  type ContractData, type ContractDetail, type DoneFix, type PayState,
} from "@/lib/docsShared";
import { ask, Group, Icon, Row, Sheet, btn, ghostOnWhite, smallGhost, toast } from "../../../ds";
import { Field, Text } from "../../form";

const fmtW = (s: string) => { const d = String(s ?? "").replace(/[^0-9]/g, ""); return d ? Number(d).toLocaleString("ko-KR") : ""; };
const pill = (on: boolean) => `h-10 rounded-[10px] px-3 text-[14px] font-semibold ring-1 ${on ? "bg-[#23392f] text-white ring-[#23392f]" : "bg-white text-[#4e5968] ring-[#e5e8eb]"}`;
const inputCls = "h-12 w-full rounded-xl border border-[#e5e8eb] bg-white px-3 text-base";

export async function contractAct(cid: string, op: string, arg: Record<string, unknown>): Promise<{ ok: boolean; error?: string; reset?: boolean }> {
  try {
    const r = await fetch(`/api/admin/docs/c/${cid}/act`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op, arg }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return { ok: false, error: d.error ?? "저장하지 못했어요. 잠시 뒤 다시 눌러 주세요." };
    return { ok: true, reset: d.reset };
  } catch { return { ok: false, error: "저장하지 못했어요. 인터넷 연결을 확인해 주세요." }; }
}
async function shareText(text: string, url?: string) {
  if (navigator.share) { try { await navigator.share(url ? { text, url } : { text }); return; } catch (e) { if (e instanceof Error && e.name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(url ? `${text}\n${url}` : text); toast("복사했어요. 카톡이나 문자에 붙여 넣어 보내 주세요."); } catch { toast(url ? `${text}\n${url}` : text, "neutral"); }
}
const clientName = (c: ContractData) => (c.client?.kind === "biz" ? c.client?.bizname || c.fill?.bizname : c.client?.name || c.fill?.name) || "";

// ── 입금 관리(계약서 앱 payHTML·payDialog) ─────────────────────────────
export type PayOpen = { kind?: string } | null;
export function PayCard({ cid, c, ps, canPay, coExt, open, setOpen, payMsg, onChanged }: {
  cid: string; c: ContractData; ps: PayState; canPay: boolean; coExt: number;
  open: PayOpen; setOpen: (o: PayOpen) => void; payMsg: (id: string) => void; onChanged: () => void;
}) {
  const [v, setV] = useState({ amount: "", kind: "dep", date: "", method: "계좌이체", payer: "", memo: "" });
  const [shownFor, setShownFor] = useState<PayOpen>(null);
  const [busy, setBusy] = useState(false);
  const [today] = useState(() => ymdKst(Date.now()));
  // 창이 열릴 때마다 그 단계의 남은 돈·오늘 날짜·손님 이름으로 채움(계약서 앱과 같음)
  if (open && open !== shownFor) {
    const st = (open.kind && ps.stages.find((x) => x.key === open.kind)) || ps.next;
    setShownFor(open);
    setV({ amount: String(st ? st.rem : ps.out || ""), kind: st ? st.key : "etc", date: today, method: "계좌이체", payer: clientName(c), memo: "" });
  }
  const list = (c.payments ?? []).filter((p) => num(p.amount) > 0).slice().sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? "")) || num(b.at) - num(a.at));
  const kinds = ["dep", "mid", "bal", ...(coExt > 0 ? ["ext"] : []), "etc"];
  async function save() {
    const amount = num(v.amount);
    if (!(amount > 0)) { toast("받은 금액을 적어 주세요", "danger"); return; }
    if (!v.date) { toast("입금일을 골라 주세요", "danger"); return; }
    setBusy(true);
    const r = await contractAct(cid, "pay.add", { ...v, amount });
    setBusy(false);
    if (!r.ok) { toast(r.error ?? "", "danger"); return; }
    setOpen(null);
    const left = Math.max(0, ps.out - amount);
    toast(left ? `${won(amount)} 기록했어요 · 남은 미수 ${won(left)}` : `${won(amount)} 기록했어요 · 모두 받았어요`);
    onChanged();
  }
  async function del(id?: string) {
    const p = (c.payments ?? []).find((x) => x.id === id);
    if (!p || !id) return;
    if (!(await ask({ title: "입금 기록을 지울까요?", text: `${p.date ? dayShort(p.date) : ""} ${PAY_KIND[p.kind ?? ""] ?? ""} ${won(num(p.amount))} 기록을 지워요.`, ok: "지우기", danger: true }))) return;
    const r = await contractAct(cid, "pay.del", { id });
    if (!r.ok) { toast(r.error ?? "", "danger"); return; }
    toast("입금 기록을 지웠어요", "neutral");
    onChanged();
  }
  return (
    <>
      <Group id="paycard" title="입금 관리"
        aside={canPay ? <button type="button" onClick={() => setOpen({})} className={smallGhost}><Icon name="plus" size={16} />입금 기록</button> : undefined}
        footer={`받은 돈은 계약금 → 중도금 → 잔금${coExt ? " → 추가 공사" : ""} 순서로 채워져요. 기한: 계약금은 계약일, 중도금은 공사 끝나는 날, 잔금은 공사 끝난 뒤 ${num(c.pay?.balDays)}일.`}>
        <li className="grid grid-cols-3 gap-2 px-4 py-3 text-center">
          <span className="grid"><span className="text-[12px] text-[#6b7684]">받을 돈</span><b className="text-[15px] tabular-nums">{won(ps.total)}</b></span>
          <span className="grid"><span className="text-[12px] text-[#6b7684]">받은 돈</span><b className="text-[15px] tabular-nums text-[#0e7a3e]">{won(ps.got)}</b></span>
          <span className="grid"><span className="text-[12px] text-[#6b7684]">{ps.over ? "미수(연체 포함)" : "미수금"}</span><b className={`text-[15px] tabular-nums ${ps.out ? (ps.over ? "text-[#d22030]" : "text-[#b25e00]") : "text-[#0e7a3e]"}`}>{won(ps.out)}</b></span>
        </li>
        {ps.over > 0 && <li className="px-4 pb-2 text-[14px] text-[#d22030]">기한이 지난 미수금 {won(ps.over)}이 있어요.</li>}
        {ps.extra > 0 && <li className="px-4 pb-2 text-[14px] text-[#b25e00]">받을 돈보다 {won(ps.extra)} 더 받았어요. 기록을 확인해 주세요.</li>}
        {ps.stages.map((x) => (
          <Row key={x.key} title={x.label} sub={x.due ? `기한 ${dayShort(x.due)}` : "기한 미정"} right={won(x.amt)}
            chip={{ text: x.rem ? (x.over ? `연체 ${won(x.rem)}` : `미수 ${won(x.rem)}`) : "입금 완료", tone: x.rem ? (x.over ? "danger" : "warn") : "success" }}
            action={canPay && x.rem ? <button type="button" onClick={() => setOpen({ kind: x.key })} className={smallGhost}>입금 확인</button> : undefined} />
        ))}
        <li className="px-4 pt-3 text-[13px] font-semibold text-[#6b7684]">입금 기록 {list.length}건</li>
        {list.map((p) => (
          <Row key={p.id ?? `${p.date}-${p.amount}`} lead={<span aria-hidden className="mt-[8px] h-2 w-2 shrink-0 self-start rounded-full bg-[#1f9d55]" />}
            title={<>{won(num(p.amount))} <span className="text-[13px] font-normal text-[#6b7684]">{PAY_KIND[p.kind ?? ""] ?? "기타"}</span></>}
            sub={[p.date ? dayShort(p.date) : "날짜 없음", p.method, p.payer, p.memo].filter(Boolean).join(" · ")}
            action={<span className="flex gap-1">
              <button type="button" onClick={() => p.id && payMsg(p.id)} className={smallGhost} aria-label="입금 확인 문자 보내기">확인 문자</button>
              {canPay && p.id && <button type="button" onClick={() => void del(p.id)} className="h-10 rounded-[10px] px-2.5 text-[14px] text-[#8b95a1]" aria-label="입금 기록 지우기">✕</button>}
            </span>} />
        ))}
        {!list.length && <li className="px-4 py-3 text-[14px] text-[#8b95a1]">아직 받은 돈이 없어요. 돈이 들어오면 &lsquo;입금 확인&rsquo;을 눌러 기록해요.</li>}
      </Group>

      <Sheet open={!!open} title="입금 기록" onClose={() => setOpen(null)}>
        <p className="-mt-2 text-[14px] text-[#6b7684]">{c.title || c.site?.addr || "계약서"} · 미수금 <b className="text-[#191f28]">{won(ps.out)}</b></p>
        <Field k="받은 금액 (원)"><input aria-label="받은 금액" inputMode="numeric" value={fmtW(v.amount)} onChange={(e) => setV({ ...v, amount: e.target.value.replace(/[^0-9]/g, "") })} className={`${inputCls} text-right tabular-nums`} /></Field>
        <div className="grid gap-1.5"><p className="text-[14px] font-semibold">구분</p>
          <div className="flex flex-wrap gap-1.5">{kinds.map((k2) => (
            <button key={k2} type="button" aria-pressed={v.kind === k2} className={pill(v.kind === k2)}
              onClick={() => { const s2 = ps.stages.find((x) => x.key === k2); setV({ ...v, kind: k2, amount: s2 && s2.rem ? String(s2.rem) : v.amount }); }}>{PAY_KIND[k2]}</button>
          ))}</div></div>
        <Field k="입금일"><Text type="date" value={v.date} onChange={(x) => setV({ ...v, date: x })} /></Field>
        <div className="grid gap-1.5"><p className="text-[14px] font-semibold">방법</p>
          <div className="flex flex-wrap gap-1.5">{PAY_METHODS.map((m) => <button key={m} type="button" aria-pressed={v.method === m} className={pill(v.method === m)} onClick={() => setV({ ...v, method: m })}>{m}</button>)}</div></div>
        <Field k="입금자"><Text value={v.payer} onChange={(x) => setV({ ...v, payer: x })} max={30} /></Field>
        <Field k="메모 (선택)"><Text value={v.memo} onChange={(x) => setV({ ...v, memo: x })} max={60} placeholder="예: 배우자 명의 입금" /></Field>
        <button type="button" disabled={busy} onClick={() => void save()} className={`${btn} w-full`}>{busy ? "기록하는 중…" : "기록하기"}</button>
      </Sheet>
    </>
  );
}

// ── 완료확인서(계약서 앱 doneHTML·doneDialog·dSend) ─────────────────────────
type DoneForm = { date: string; ck: Record<string, boolean>; fix: { t: string; amt: string; due: string; doneAt: string }[]; memo: string; who: string };
export function DoneCard({ cid, c, r, lim, canEdit, open, setOpen, onChanged, onView }: {
  cid: string; c: ContractData; r: ContractDetail; lim: boolean; canEdit: boolean;
  open: boolean; setOpen: (b: boolean) => void; onChanged: () => void; onView: () => void;
}) {
  const [f, setF] = useState<DoneForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());
  const dn = c.done;
  const CK = doneChecks(c);
  const x = r.extra;
  const sig = Boolean(x?.doneSig), ssig = Boolean(x?.doneSsig), both = sig && ssig;
  if (open && !f) {
    const base: DoneForm = dn
      ? { date: dn.date || ymdKst(now), ck: Object.fromEntries(CK.map(([k]) => [k, Boolean(dn.ck?.[k])])), fix: (dn.fix ?? []).map((z: DoneFix) => ({ t: String(z.t ?? ""), amt: String(z.amt ?? ""), due: z.due ?? "", doneAt: z.doneAt ?? "" })), memo: dn.memo ?? "", who: dn.who ?? clientName(c) }
      : { date: ymdKst(now), ck: Object.fromEntries(CK.map(([k]) => [k, true])), fix: [], memo: "", who: clientName(c) };
    if (!base.fix.length) base.fix.push({ t: "", amt: "", due: "", doneAt: "" });
    setF(base);
  }
  if (!open && f) setF(null);
  const dc = doneCalc(c);
  const fx = (dn?.fix ?? []).map((z, i) => ({ ...z, i })).filter((z) => String(z.t ?? "").trim());
  const last = r.doneSigns.slice().sort((a, b) => num(b.created) - num(a.created))[0];
  const stText = x?.unmatched ? `${last?.signer || "손님"}님이 링크로 서명했지만, 그 뒤 완료확인서 내용이 바뀌었어요. 링크를 다시 보내 주세요.`
    : !last || sig ? "" : last.status === "signed" ? "" : num(last.expires) < now ? "보낸 서명 링크의 기간(14일)이 지났어요. 다시 보내 주세요."
    : last.viewed ? `손님이 ${msText(last.viewed)}에 열어봤어요. 서명을 기다리는 중이에요.` : `서명 링크를 ${msText(last.created)}에 보냈어요. 서명을 기다리는 중이에요.`;

  async function save() {
    if (!f) return;
    const fix = f.fix.filter((z) => z.t.trim()).map((z) => ({ t: z.t.trim().slice(0, 120), amt: z.amt.replace(/[^0-9]/g, ""), due: z.due, doneAt: z.doneAt }));
    setBusy(true);
    const res = await contractAct(cid, "done.save", { date: f.date || ymdKst(now), ck: f.ck, fix, memo: f.memo.trim(), who: f.who.trim() || clientName(c) });
    setBusy(false);
    if (!res.ok) { toast(res.error ?? "", "danger"); return; }
    setOpen(false);
    toast(res.reset ? "저장했어요. 손님 서명을 받아 주세요." : "저장했어요.");
    onChanged();
  }
  async function toggleFix(i: number, on: boolean) {
    const res = await contractAct(cid, "done.fix", { i });
    if (!res.ok) { toast(res.error ?? "", "danger"); return; }
    toast(on ? "보수 완료 표시를 취소했어요" : lim ? "보수 완료로 표시했어요. 사무실에 알려졌어요." : "보수 완료로 표시했어요. 남긴 금액을 받아 주세요.", on ? "neutral" : "success");
    onChanged();
  }
  async function send() {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/docs/c/${cid}/done-sign`, { method: "POST" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) { toast(d.error ?? "링크를 만들지 못했어요.", "danger"); return; }
      onChanged();
      await shareText(d.text, d.link);
    } finally { setBusy(false); }
  }
  const fsum = (() => {
    if (!f || lim) return null;
    const rows = f.fix.filter((z) => z.t.trim());
    const tot = rows.reduce((a, z) => a + num(z.amt), 0), held = Math.min(dc.bal, tot);
    return { held, over: tot > dc.bal, zero: rows.some((z) => !num(z.amt)) };
  })();

  return (
    <>
      <Group id="donecard" title="완료확인서" footer={!dn ? (lim ? "공사를 마친 날 손님과 함께 확인하고 작성해요. 고칠 곳과 보수비를 적고 손님 서명을 받아요. 잔금 정산은 사무실에서 해요." : "공사를 마친 날 손님과 함께 확인하고 작성해요. 고칠 곳이 있으면 그 보수비만 남기고 나머지 잔금을 받아요(제4조④·제15조).") : undefined}
        aside={dn && canEdit ? <button type="button" onClick={() => setOpen(true)} className={smallGhost}>{both ? "고치기" : "내용 고치기"}</button> : undefined}>
        {!dn ? (canEdit ? <li className="px-4 py-3"><button type="button" onClick={() => setOpen(true)} className={`${btn} w-full`}>완료확인서 작성</button></li>
          : <li className="px-4 py-3 text-[14px] text-[#8b95a1]">아직 작성하지 않았어요.</li>) : <>
          {!lim && <li className="grid grid-cols-3 gap-2 px-4 py-3 text-center">
            <span className="grid"><span className="text-[12px] text-[#6b7684]">잔금</span><b className="text-[15px] tabular-nums">{won(dc.bal)}</b></span>
            <span className="grid"><span className="text-[12px] text-[#6b7684]">남기는 금액</span><b className="text-[15px] tabular-nums text-[#b25e00]">{won(dc.held)}</b></span>
            <span className="grid"><span className="text-[12px] text-[#6b7684]">{num(c.pay?.balDays) ? `${num(c.pay?.balDays)}일 안에 받을 잔금` : "받을 잔금"}</span><b className="text-[15px] tabular-nums text-[#0e7a3e]">{won(dc.now)}</b></span>
          </li>}
          <Row title={`완료 확인일 ${dn.date ? dayShort(dn.date) : "-"}`} sub={`확인 항목 ${CK.filter(([k]) => dn.ck?.[k]).length}/${CK.length}${dn.who ? ` · 확인자 ${dn.who}` : ""}${dn.memo ? ` · ${dn.memo}` : ""}`} />
          {fx.map((z) => (
            <Row key={z.i} title={z.t} sub={[`보수비 ${won(num(z.amt))}`, z.due ? `예정 ${dayShort(z.due)}` : "", z.doneAt ? `${dayShort(z.doneAt)} 보수 완료` : ""].filter(Boolean).join(" · ")}
              chip={z.doneAt ? { text: "보수 완료", tone: "success" } : { text: "보수 전", tone: "warn" }}
              action={canEdit ? <button type="button" onClick={() => void toggleFix(z.i, Boolean(z.doneAt))} className={smallGhost}>{z.doneAt ? "완료 취소" : "보수 완료"}</button> : undefined} />
          ))}
          {!fx.length ? <li className="px-4 py-2 text-[14px] text-[#0e7a3e]">보수할 곳이 없어요.{lim ? " 잔금 정산은 사무실에서 해요." : " 잔금 전액을 받을 차례예요."}</li>
            : !lim && <li className="px-4 py-2 text-[14px] text-[#4e5968]">{dc.open ? `${dc.held - dc.open ? `보수를 마친 곳의 보수비 ${won(dc.held - dc.open)}은 지금 받아요. ` : ""}남은 곳을 보수하고 '보수 완료'를 누르면 ${won(dc.open)}을 받아요.` : `보수를 모두 마쳤어요. 남긴 금액 ${won(dc.held)}을 받을 차례예요.`}</li>}
          <Row title="도급인(손님) 서명" chip={sig ? { text: dn.via === "link" ? "링크 서명" : "서명함", tone: "success" } : { text: "서명 전", tone: "warn" }}
            sub={sig ? [dn.signer, dn.at ? msText(dn.at) : ""].filter(Boolean).join(" · ") || undefined : stText || undefined} />
          <Row title="수급인 서명" chip={ssig ? { text: "들어감", tone: "success" } : { text: "없음", tone: "neutral" }} sub={!ssig && !x?.supSig ? "대표 서명이 설정에 없어요(계약서 앱 설정 > 대표 서명)." : undefined} />
          <li className="grid gap-2 px-4 py-3">
            {!sig && canEdit && <button type="button" disabled={busy} onClick={() => void send()} className={`${btn} w-full`}>{busy ? "링크 만드는 중…" : "손님에게 서명 링크 보내기(카톡·문자)"}</button>}
            {!sig && <p className="text-[13px] text-[#6b7684]">손님이 현장에 있으면 계약서 앱의 &lsquo;이 휴대폰으로 바로 서명받기&rsquo;도 써요. 링크는 14일 동안 열리고, 서명하면 여기에 자동으로 들어와요.</p>}
            {!lim && <button type="button" onClick={onView} className={`${ghostOnWhite} w-full`}><Icon name="doc" size={18} />완료확인서 보기</button>}
          </li>
        </>}
      </Group>

      <Sheet open={open} title="완료확인서" onClose={() => setOpen(false)}>
        {f && <>
          <Field k="완료 확인일"><Text type="date" value={f.date} onChange={(v) => setF({ ...f, date: v })} /></Field>
          <div className="grid gap-1.5"><p className="text-[14px] font-semibold">함께 확인한 항목</p>
            {CK.map(([k, t]) => (
              <label key={k} className="flex items-start gap-2.5 rounded-xl bg-white px-3 py-2.5 text-[15px] ring-1 ring-[#e5e8eb]">
                <input type="checkbox" className="mt-1 h-5 w-5" checked={!!f.ck[k]} onChange={(e) => setF({ ...f, ck: { ...f.ck, [k]: e.target.checked } })} /><span>{t}</span>
              </label>
            ))}
            <p className="text-[12px] text-[#8b95a1]">드러난 콘크리트·벽돌의 원래 요철, 공사 전에 찍어 둔 기존 하자, 공사 범위 밖 마감은 고칠 곳이 아니에요(제15조③).</p>
          </div>
          <div className="grid gap-2"><p className="text-[14px] font-semibold">보수할 곳 <span className="font-normal text-[#8b95a1]">(없으면 비워 둬요)</span></p>
            {f.fix.map((z, i) => (
              <div key={i} className="grid gap-1.5 rounded-xl bg-white p-2.5 ring-1 ring-[#e5e8eb]">
                <input aria-label={`보수할 곳 ${i + 1}`} value={z.t} maxLength={120} placeholder="예: 욕실 바닥 잔재 제거" onChange={(e) => setF({ ...f, fix: f.fix.map((y, j) => (j === i ? { ...y, t: e.target.value } : y)) })} className={inputCls} />
                <div className="flex gap-1.5">
                  <input aria-label={`보수비 ${i + 1}`} inputMode="numeric" placeholder="보수비(원)" value={fmtW(z.amt)} onChange={(e) => setF({ ...f, fix: f.fix.map((y, j) => (j === i ? { ...y, amt: e.target.value.replace(/[^0-9]/g, "") } : y)) })} className={`${inputCls} text-right tabular-nums`} />
                  <input aria-label={`예정일 ${i + 1}`} type="date" value={z.due} onChange={(e) => setF({ ...f, fix: f.fix.map((y, j) => (j === i ? { ...y, due: e.target.value } : y)) })} className={inputCls} />
                  {f.fix.length > 1 && <button type="button" aria-label="이 줄 지우기" onClick={() => setF({ ...f, fix: f.fix.filter((_, j) => j !== i) })} className="h-12 w-10 shrink-0 rounded-xl text-[#8b95a1]">✕</button>}
                </div>
              </div>
            ))}
            {f.fix.length < 30 && <button type="button" onClick={() => setF({ ...f, fix: [...f.fix, { t: "", amt: "", due: "", doneAt: "" }] })} className={smallGhost}><Icon name="plus" size={16} />보수할 곳 추가</button>}
            {lim ? <p className="text-[13px] text-[#6b7684]">보수비는 손님과 현장에서 합의한 금액을 적어 주세요. 잔금 정산은 사무실에서 해요.</p>
              : fsum && <p className="rounded-xl bg-white p-3 text-[14px] text-[#4e5968]">잔금 {won(dc.bal)} − 남기는 금액 {won(fsum.held)} = <b className="text-[#191f28]">{num(c.pay?.balDays) ? "받을 잔금" : "오늘 받을 잔금"} {won(dc.bal - fsum.held)}</b>
                {fsum.over && <span className="block text-[#d22030]">보수비 합계가 잔금보다 많아 잔금까지만 남겨요.</span>}{fsum.zero && <span className="block">보수비가 0원인 곳은 잔금에서 빼지 않아요.</span>}</p>}
          </div>
          <Field k="확인자(손님)"><Text value={f.who} onChange={(v) => setF({ ...f, who: v })} max={40} /></Field>
          <Field k="메모"><Text value={f.memo} onChange={(v) => setF({ ...f, memo: v })} max={600} placeholder="예: 보수는 내일 오전 방문" /></Field>
          {dn && (sig || ssig) && <p className="text-[13px] text-[#b25e00]">내용을 고치면 받은 서명이 지워지고 다시 받아야 해요.</p>}
          {r.access && (r.access.status === "filled" || r.access.status === "pending") && <p className="text-[13px] text-[#6b7684]">🔒 저장하면 손님이 입력한 현장 진입 정보가 바로 삭제돼요.</p>}
          <button type="button" disabled={busy} onClick={() => void save()} className={`${btn} w-full`}>{busy ? "저장하는 중…" : "저장"}</button>
        </>}
      </Sheet>
    </>
  );
}

// ── 인건비 · 수익(대표만, 계약서 앱 profitHTML·costDialog) ───────────────────
export function ProfitCard({ cid, c, r, coExtSupply, onChanged }: { cid: string; c: ContractData; r: ContractDetail; coExtSupply: number; onChanged: () => void }) {
  const [cost, setCost] = useState<null | { label: string; amount: string; proof: string; memo: string }>(null);
  const [crew, setCrew] = useState<null | { name: string; wage: string; days: string }>(null);
  const [busy, setBusy] = useState(false);
  const wages = r.extra?.wages ?? [];
  const rows = crewOf(c, wages);
  const labor = rows.reduce((a, x) => a + x.cost, 0);
  const costs = c.costs ?? [];
  const other = costs.reduce((a, x) => a + costParts(x).supply, 0), vin = costs.reduce((a, x) => a + costParts(x).vat, 0);
  const supply = contractCalc(c).supply + coExtSupply;
  const profit = supply - labor - other, rate = supply ? Math.round((profit / supply) * 100) : 0;

  async function addCost() {
    if (!cost) return;
    const amount = num(cost.amount);
    if (!(amount > 0)) { toast("금액을 적어 주세요", "danger"); return; }
    setBusy(true);
    const res = await contractAct(cid, "cost.add", { ...cost, amount, memo: cost.memo.trim() });
    setBusy(false);
    if (!res.ok) { toast(res.error ?? "", "danger"); return; }
    setCost(null); toast("비용을 넣었어요"); onChanged();
  }
  async function delCost(id?: string, label?: string, amount?: number) {
    if (!id || !(await ask({ title: "비용을 지울까요?", text: `${label ?? "비용"} ${won(num(amount))}을 지워요.`, ok: "지우기", danger: true }))) return;
    const res = await contractAct(cid, "cost.del", { id });
    if (!res.ok) { toast(res.error ?? "", "danger"); return; }
    toast("비용을 지웠어요", "neutral"); onChanged();
  }
  async function saveCrew(reset?: boolean) {
    if (!crew) return;
    setBusy(true);
    const res = await contractAct(cid, "wage.set", reset ? { name: crew.name, wage: null, days: null }
      : { name: crew.name, wage: crew.wage === "" ? null : num(crew.wage), days: crew.days === "" ? null : num(crew.days) });
    setBusy(false);
    if (!res.ok) { toast(res.error ?? "", "danger"); return; }
    setCrew(null); toast(reset ? "기본값으로 되돌렸어요" : "저장했어요"); onChanged();
  }
  return (
    <>
      <Group title="인건비 · 수익" footer={`사장님만 보는 내용이에요. 계약서에는 들어가지 않아요.${vin ? ` 증빙 있는 비용은 부가세를 뺀 금액으로 계산했어요. 돌려받을(공제) 매입세액 ${won(vin)}.` : ""}`}
        aside={<button type="button" onClick={() => setCost({ label: COST_KIND[0], amount: "", proof: "세금계산서", memo: "" })} className={smallGhost}><Icon name="plus" size={16} />비용 추가</button>}>
        <Row title="공급가액 (부가세 제외)" right={won(supply)} rightSub={coExtSupply ? `추가 공사 ${won(coExtSupply)} 포함` : undefined} />
        {rows.map((x) => (
          <Row key={x.name} title={`${x.name} ${x.days}일 × ${won(x.wage)}`} sub={[x.ownWage ? "이 현장 일당" : "등록 일당", x.ownDays ? "일한 날 직접" : "일정 날수"].join(" · ")} right={`− ${won(x.cost)}`}
            action={<button type="button" onClick={() => setCrew({ name: x.name, wage: x.ownWage ? String(x.wage) : "", days: x.ownDays ? String(x.days) : "" })} className={smallGhost}>바꾸기</button>} />
        ))}
        {!rows.length && <Row title="배정된 사람 없음" sub="사람 배정은 일정 화면에서 해요." right="0원" />}
        {costs.map((x, i) => (
          <Row key={x.id ?? i} title={x.label || "비용"} sub={[x.memo, x.proof && x.proof !== "없음" ? x.proof : ""].filter(Boolean).join(" · ") || undefined} right={`− ${won(costParts(x).supply)}`}
            action={x.label === "하도급" && String(x.id ?? "").startsWith("sub-") ? undefined : <button type="button" onClick={() => void delCost(x.id, x.label, x.amount)} className="h-10 rounded-[10px] px-2.5 text-[14px] text-[#8b95a1]" aria-label={`${x.label} 지우기`}>✕</button>} />
        ))}
        <Row title="예상 수익" strong right={<span className={profit < 0 ? "text-[#d22030]" : ""}>{won(profit)} · {rate}%</span>} />
      </Group>

      <Sheet open={!!cost} title="비용 추가" onClose={() => setCost(null)}>
        {cost && <>
          <div className="grid gap-1.5"><p className="text-[14px] font-semibold">종류</p>
            <div className="flex flex-wrap gap-1.5">{COST_KIND.map((k) => <button key={k} type="button" aria-pressed={cost.label === k} className={pill(cost.label === k)} onClick={() => setCost({ ...cost, label: k })}>{k}</button>)}</div></div>
          <Field k="낸 돈 (부가세 포함, 원)"><input aria-label="낸 돈" inputMode="numeric" value={fmtW(cost.amount)} onChange={(e) => setCost({ ...cost, amount: e.target.value.replace(/[^0-9]/g, "") })} className={`${inputCls} text-right tabular-nums`} /></Field>
          <div className="grid gap-1.5"><p className="text-[14px] font-semibold">증빙</p>
            <div className="flex flex-wrap gap-1.5">{PROOFS.map((k) => <button key={k} type="button" aria-pressed={cost.proof === k} className={pill(cost.proof === k)} onClick={() => setCost({ ...cost, proof: k })}>{k}</button>)}</div>
            <p className="text-[12px] text-[#8b95a1]">세금계산서·카드·현금영수증(지출증빙)이면 부가세 1/11을 돌려받을 매입세액으로 따로 계산해요.</p></div>
          <Field k="메모 (선택)"><Text value={cost.memo} onChange={(v) => setCost({ ...cost, memo: v })} max={40} placeholder="예: 2.5톤 2대" /></Field>
          <button type="button" disabled={busy} onClick={() => void addCost()} className={`${btn} w-full`}>{busy ? "넣는 중…" : "추가"}</button>
        </>}
      </Sheet>
      <Sheet open={!!crew} title={crew ? `${crew.name} 인건비` : ""} onClose={() => setCrew(null)}>
        {crew && <>
          <p className="-mt-2 text-[14px] text-[#6b7684]">비워 두면 사람 등록 일당({won(num(wages.find((w) => w.name === crew.name)?.wage))})과 일정 날수로 계산해요.</p>
          <Field k="이 현장 일당 (원)"><input aria-label="이 현장 일당" inputMode="numeric" value={fmtW(crew.wage)} onChange={(e) => setCrew({ ...crew, wage: e.target.value.replace(/[^0-9]/g, "") })} className={`${inputCls} text-right tabular-nums`} /></Field>
          <Field k="일한 날 (일)"><input aria-label="일한 날" inputMode="decimal" value={crew.days} onChange={(e) => setCrew({ ...crew, days: e.target.value.replace(/[^0-9.]/g, "") })} className={`${inputCls} text-right tabular-nums`} /></Field>
          <button type="button" disabled={busy} onClick={() => void saveCrew()} className={`${btn} w-full`}>{busy ? "저장하는 중…" : "저장"}</button>
          <button type="button" disabled={busy} onClick={() => void saveCrew(true)} className={`${ghostOnWhite} w-full`}>기본값으로 되돌리기</button>
        </>}
      </Sheet>
    </>
  );
}
// 다른 파일에서 쓰는 입금 확인 문자 공유
export { shareText };
