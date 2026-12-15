"use client";

// 업체 한 곳의 견적 기준: 기본 단가표 위에 이 업체만의 단가·할인·진입비·부가세 등을 덧씌운다.
// 저장하면 앞으로 견적서에서 이 업체를 고를 때 적용된다. 기본 단가표와 이미 보낸 견적서는 그대로.
import { useEffect, useMemo, useState } from "react";
import { quoteSum, won, type QuoteBody } from "@/lib/docsShared";
import { CAT_TYPES, CAT_UPDATED, catalogFor, findCat, anyCat } from "@/lib/priceBook";
import { applyPartner, cleanRule, RULE_VAT_LABEL, STAGE_PRESETS, stageText, ruleSummary, type PartnerQuoteRule } from "@/lib/partnerQuote";
import { call, errMsg, btnBlock, ghost } from "./parts";
import { Group, Row } from "./ui";
import { Notice, SearchBox, Skeleton, toast } from "../ds";

type Res = { rule: PartnerQuoteRule; updatedAt?: string | null; updatedBy?: string | null; canEdit?: boolean };
const chip = (on: boolean) => `inline-flex h-10 shrink-0 items-center rounded-full px-4 text-[14px] font-semibold transition-colors ${on ? "bg-[#23392f] text-white" : "bg-white text-[#4e5968] ring-1 ring-[#e5e8eb] active:bg-[#f2f4f6]"}`;
const field = "mt-1.5 block h-12 w-full rounded-xl border border-[#e5e8eb] bg-white px-3 text-base";
const lab = "block text-[14px] font-semibold text-[#191f28]";
const digits = (v: string) => v.replace(/[^0-9]/g, "");

/** 예시: 아파트 32평 전체 철거를 기본 단가표와 이 업체 기준으로 견줘 본다 */
function example(rule: PartnerQuoteRule): { base: number; mine: number; label: string } {
  const tpl = CAT_TYPES.apt.tpls.find((t) => t.id === "full")!;
  const items = tpl.items.map(([k, qty]) => { const r = findCat("apt", k)!; return { id: k, key: k, name: r[1], unit: r[3], price: r[4] === null ? "" : String(r[4]), qty: qty === "A" ? "32" : String(qty ?? "") }; });
  const q: QuoteBody = { siteType: "apt", area: "32", items, vat: "excl", discount: "" };
  const base = quoteSum(q).total;
  const mine = quoteSum(applyPartner(q, { id: "x", name: "x", kind: "", rule }, null, () => "s").q).total;
  return { base, mine, label: "아파트 32평 전체 철거" };
}

export default function QuoteRulePanel({ partnerId, onSaved }: { partnerId: string; onSaved?: (summary: string) => void }) {
  const [res, setRes] = useState<Res | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [r, setR] = useState<PartnerQuoteRule>({});
  const [pct, setPct] = useState("");
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => {
    let live = true;
    call<Res>(`/api/admin/partners/${partnerId}/quote-rule`, "GET")
      .then((x) => { if (!live) return; setRes(x); setR(x.rule ?? {}); setPct(x.rule?.discountPct ? String(x.rule.discountPct) : ""); })
      .catch((e) => live && setErr(errMsg(e)));
    return () => { live = false; };
  }, [partnerId]);

  const draft: PartnerQuoteRule = useMemo(() => ({ ...r, discountPct: pct ? Number(pct) : undefined }), [r, pct]);
  const checked = cleanRule(draft);
  const ex = useMemo(() => example(checked.ok ? checked.rule : r), [checked, r]);
  if (err) return <Notice tone="danger">{err}</Notice>;
  if (!res) return <Skeleton rows={4} />;
  const edit = Boolean(res.canEdit);
  const prices = Object.entries(r.prices ?? {});
  const set = (p: Partial<PartnerQuoteRule>) => setR((x) => ({ ...x, ...p }));
  const setPrice = (k: string, v: string) => setR((x) => ({ ...x, prices: { ...(x.prices ?? {}), [k]: Number(digits(v) || 0) } }));
  const dropPrice = (k: string) => setR((x) => { const p = { ...(x.prices ?? {}) }; delete p[k]; return { ...x, prices: p }; });

  async function save() {
    if (!checked.ok) { toast(checked.error, "danger"); return; }
    setBusy(true);
    try {
      const x = await call<{ rule: PartnerQuoteRule }>(`/api/admin/partners/${partnerId}/quote-rule`, "PUT", { rule: checked.rule });
      setR(x.rule); setPct(x.rule.discountPct ? String(x.rule.discountPct) : "");
      toast("견적 기준을 저장했어요. 견적서에서 이 업체를 고르면 적용돼요.");
      onSaved?.(ruleSummary(x.rule));
    } catch (e) { toast(errMsg(e), "danger"); } finally { setBusy(false); }
  }

  const pick = catalogFor("apt").concat(...["store", "oneroom", "officetel"].map((t) => CAT_TYPES[t].groups))
    .flatMap((g) => g.items.map((it) => ({ g: g.label, it })))
    .filter(({ it }, i, a) => a.findIndex((y) => y.it[0] === it[0]) === i && !(r.prices ?? {})[it[0]] && (!q.trim() || it[1].includes(q.trim()) || it[2].includes(q.trim())));

  return (
    <div className="grid gap-5">
      <p className="text-[15px] leading-relaxed text-[#4e5968]">기본 단가표({CAT_UPDATED})는 그대로 두고, 이 업체 일에만 다르게 적용할 것을 정해요. 견적서에서 이 업체를 고르면 아래 기준이 그 견적서에만 들어가요. 이미 보낸 견적서는 바뀌지 않아요.</p>
      {!edit && <Notice>보기만 할 수 있어요. 기준은 업체를 고칠 수 있는 사람(사장님·실장)이 바꿔요.</Notice>}

      <div className="rounded-2xl bg-[#f2f4f6] p-4">
        <p className="text-[13px] font-semibold text-[#6b7684]">예시 · {ex.label} (부가세 별도)</p>
        <p className="mt-1 text-[15px] text-[#191f28]">기본 단가표 <b className="tabular-nums">{won(ex.base)}</b> → 이 업체 <b className="tabular-nums text-[#23392f]">{won(ex.mine)}</b>{ex.mine !== ex.base && <span className="text-[#6b7684]"> ({ex.mine < ex.base ? "−" : "+"}{won(Math.abs(ex.base - ex.mine))})</span>}</p>
      </div>

      <fieldset disabled={!edit} className="grid gap-5">
        <label className={lab}>할인율 <span className="font-normal text-[#8b95a1]">(항목 합계에서, 0~50%)</span>
          <span className="relative mt-1.5 block"><input className={field} inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value.replace(/[^0-9.]/g, "").slice(0, 4))} placeholder="없음" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#8b95a1]">%</span></span>
          <span className="mt-1 block text-[12px] font-normal text-[#8b95a1]">견적서에는 할인 금액으로 적히고, 항목을 바꾸면 금액이 따라가요.</span>
        </label>

        <fieldset className="grid gap-1.5"><legend className={lab}>기본 진입비(140,000원)</legend>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={chip(r.entry !== "waive")} aria-pressed={r.entry !== "waive"} onClick={() => set({ entry: undefined })}>받음</button>
            <button type="button" className={chip(r.entry === "waive")} aria-pressed={r.entry === "waive"} onClick={() => set({ entry: "waive" })}>안 받음</button>
          </div>
          <span className="text-[12px] text-[#8b95a1]">진입비 금액만 다르게 하려면 아래 &lsquo;업체 단가&rsquo;에서 &lsquo;기본 진입비&rsquo;를 넣어 주세요.</span>
        </fieldset>

        <label className={lab}>부가세 처음 값
          <select className={field} value={r.vat ?? ""} onChange={(e) => set({ vat: (e.target.value || undefined) as PartnerQuoteRule["vat"] })}>
            <option value="">견적서 기본(VAT 별도)</option>
            {Object.entries(RULE_VAT_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>

        <label className={lab}>만원 미만 절사
          <select className={field} value={r.roundDown === undefined ? "" : r.roundDown ? "on" : "off"} onChange={(e) => set({ roundDown: e.target.value === "" ? undefined : e.target.value === "on" })}>
            <option value="">견적서 기본(안 함)</option><option value="on">함</option><option value="off">안 함</option>
          </select>
        </label>

        <label className={lab}>대금 나눠 받기
          <select className={field} value={r.stages ?? ""} onChange={(e) => set({ stages: e.target.value || undefined })}>
            <option value="">견적서 기본(계약 30 · 잔금 70)</option>
            {STAGE_PRESETS.map((s) => <option key={s} value={s}>{stageText(s)}</option>)}
          </select>
        </label>

        <label className={lab}>견적 유효 기간
          <select className={field} value={r.validDays ?? ""} onChange={(e) => set({ validDays: (e.target.value || undefined) as PartnerQuoteRule["validDays"] })}>
            <option value="">견적서 기본(14일)</option><option value="7">7일</option><option value="14">14일</option><option value="30">30일</option><option value="0">적지 않음</option>
          </select>
        </label>

        <label className={lab}>견적서 특기 사항에 덧붙일 말 <span className="font-normal text-[#8b95a1]">(선택)</span>
          <input className={field} value={r.note ?? ""} maxLength={200} onChange={(e) => set({ note: e.target.value || undefined })} placeholder="예: 협력 업체 단가 적용" />
        </label>
      </fieldset>

      <Group title={`업체 단가 ${prices.length}개`} aside={edit && !adding ? <button type="button" onClick={() => setAdding(true)} className="-my-2 inline-flex min-h-11 items-center text-[14px] font-semibold text-[#23392f]">+ 품목 더하기</button> : undefined}
        footer={prices.length ? "정하지 않은 품목은 기본 단가표 단가 그대로예요." : undefined}>
        {prices.length ? prices.map(([k, v]) => {
          const row = anyCat(k);
          return (
            <li key={k} className="flex items-center gap-3 px-4 py-3">
              <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-medium text-[#191f28]">{row?.[1] ?? k}</span><span className="block text-[12px] text-[#8b95a1]">단가표 {row?.[4] == null ? "직접 입력" : `${won(row[4])}/${row[3]}`}</span></span>
              <input aria-label={`${row?.[1] ?? k} 업체 단가`} disabled={!edit} inputMode="numeric" className="h-11 w-32 rounded-xl border border-[#e5e8eb] bg-white px-3 text-right text-base tabular-nums" value={v ? v.toLocaleString("ko-KR") : "0"} onChange={(e) => setPrice(k, e.target.value)} />
              {edit && <button type="button" onClick={() => dropPrice(k)} className="h-11 rounded-lg px-2 text-[14px] font-semibold text-[#d22030] active:bg-[#ffeeee]">빼기</button>}
            </li>
          );
        }) : <Row title="모든 품목이 기본 단가표 단가예요" />}
      </Group>
      {adding && (
        <div className="grid gap-2 rounded-2xl bg-white p-3 ring-1 ring-[#e5e8eb]">
          <SearchBox value={q} onChange={setQ} placeholder="품목 이름으로 찾기" label="품목 찾기" />
          <ul className="grid max-h-80 divide-y divide-[#f2f4f6] overflow-y-auto">
            {pick.slice(0, 60).map(({ g, it }) => (
              <li key={it[0]}>
                <button type="button" onClick={() => { setR((x) => ({ ...x, prices: { ...(x.prices ?? {}), [it[0]]: it[4] ?? 0 } })); setAdding(false); setQ(""); }} className="flex w-full items-center justify-between gap-3 px-2 py-2.5 text-left active:bg-[#f9fafb]">
                  <span className="min-w-0"><span className="block truncate text-[15px] text-[#191f28]">{it[1]}</span><span className="block truncate text-[12px] text-[#8b95a1]">{[g, it[2]].filter(Boolean).join(" · ")}</span></span>
                  <span className="shrink-0 text-[14px] tabular-nums text-[#4e5968]">{it[4] == null ? "직접 입력" : `${won(it[4])}/${it[3]}`}</span>
                </button>
              </li>
            ))}
            {!pick.length && <li className="px-2 py-3 text-[14px] text-[#8b95a1]">찾는 품목이 없어요.</li>}
          </ul>
          <button type="button" className={`${ghost} w-full`} onClick={() => { setAdding(false); setQ(""); }}>닫기</button>
        </div>
      )}

      {!checked.ok && <p className="rounded-xl bg-[#ffeeee] p-3 text-[14px] text-[#d22030]" role="alert">{checked.error}</p>}
      {res.updatedAt && <p className="px-1 text-[12px] text-[#8b95a1]">마지막으로 바꾼 사람 {res.updatedBy ?? "사장님"} · {new Date(res.updatedAt).toLocaleDateString("ko-KR")}</p>}
      {edit && <button type="button" className={btnBlock} disabled={busy || !checked.ok} onClick={() => void save()}>{busy ? "저장 중…" : "견적 기준 저장"}</button>}
    </div>
  );
}
