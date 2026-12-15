// ─────────────────────────────────────────────────────────────────────────
// 업체별 견적 기준: 기본 단가표(priceBook.ts) 위에 업체마다 다른 단가·할인·진입비·부가세 같은 기준을 덧씌운다.
// - 기본 단가표와 지난 견적서는 바꾸지 않는다. 기준은 견적서를 쓸 때 업체를 고르면 그 견적서에만 적용된다.
// - 저장: DB ptn_quote_rules(db/docs_v3.sql). 서버(_ptn_qrule_clean)도 같은 모양만 받는다.
// - 화면·서버·예시 화면이 같이 쓰는 순수 함수만 둔다.
// ─────────────────────────────────────────────────────────────────────────
import { anyCat, findCat, type CatRow } from "./priceBook";
import type { QuoteBody, QuoteItem, QuotePartner } from "./docsShared";
import type { PtnKind } from "./ptnShared";

export type PartnerQuoteRule = {
  /** 품목 키 → 이 업체 단가(원, 부가세 별도) */
  prices?: Record<string, number>;
  /** 항목 합계에서 % 할인(견적서에는 할인 금액으로 적힘). 0~50 */
  discountPct?: number;
  /** 기본 진입비: 받음(기본) / 안 받음 */
  entry?: "keep" | "waive";
  /** 부가세 처음 값 */
  vat?: "excl" | "add" | "incl" | "none";
  /** 만원 미만 절사 처음 값 */
  roundDown?: boolean;
  /** 대금 나눠 받기 처음 값: "30,70" 처럼 합 100 */
  stages?: string;
  /** 견적 유효 기간 처음 값(일): 0 = 적지 않음 */
  validDays?: "0" | "7" | "14" | "30";
  /** 특기 사항에 덧붙일 한 줄 */
  note?: string;
};
export type PartnerQuoteOption = { id: string; name: string; kind: PtnKind | string; rule: PartnerQuoteRule; updatedAt?: string | null };

export const RULE_VAT_LABEL: Record<NonNullable<PartnerQuoteRule["vat"]>, string> = { excl: "VAT 별도", add: "VAT 10% 더해서 청구", incl: "단가에 VAT 포함", none: "부가세 미적용" };
export const STAGE_PRESETS = ["30,70", "50,50", "10,40,50", "100"] as const;
export const STAGE_NAMES: Record<string, { name: string; when: string }[]> = {
  "30,70": [{ name: "계약금", when: "계약 시" }, { name: "잔금", when: "작업 완료 후" }],
  "50,50": [{ name: "계약금", when: "계약 시" }, { name: "잔금", when: "작업 완료 후" }],
  "10,40,50": [{ name: "계약금", when: "계약 시" }, { name: "중도금", when: "작업 중간" }, { name: "잔금", when: "작업 완료 후" }],
  "100": [{ name: "잔금", when: "작업 완료 후" }],
};
export const stageText = (s: string) => (s === "100" ? "완료 후 일시불" : s.split(",").map((x, i, a) => `${i === 0 ? "계약" : i === a.length - 1 ? "잔금" : "중도"} ${x}`).join(" · "));

const KEY_RE = /^[A-Za-z0-9]{2,24}$/;
/** 화면·API가 받은 값을 기준 모양으로. 틀린 값이 있으면 { error } */
export function cleanRule(v: unknown): { ok: true; rule: PartnerQuoteRule } | { ok: false; error: string } {
  const r = (v && typeof v === "object" && !Array.isArray(v) ? v : {}) as Record<string, unknown>;
  const out: PartnerQuoteRule = {};
  if (r.prices !== undefined && r.prices !== null) {
    if (typeof r.prices !== "object" || Array.isArray(r.prices)) return { ok: false, error: "단가 값이 잘못됐어요." };
    const prices: Record<string, number> = {};
    const entries = Object.entries(r.prices as Record<string, unknown>);
    if (entries.length > 200) return { ok: false, error: "업체 단가는 200개까지 정할 수 있어요." };
    for (const [k, x] of entries) {
      if (!KEY_RE.test(k) || !anyCat(k)) return { ok: false, error: "단가표에 없는 품목이 있어요. 다시 골라 주세요." };
      const n = typeof x === "number" ? x : typeof x === "string" ? Number(x.replace(/[^0-9]/g, "")) : NaN;
      if (!Number.isInteger(n) || n < 0 || n > 100_000_000) return { ok: false, error: "단가는 0원부터 1억 원까지 원 단위로 적어 주세요." };
      prices[k] = n;
    }
    if (Object.keys(prices).length) out.prices = prices;
  }
  if (r.discountPct !== undefined && r.discountPct !== null && r.discountPct !== "") {
    const n = Number(r.discountPct);
    if (!Number.isFinite(n) || n < 0 || n > 50 || Math.round(n * 10) !== n * 10) return { ok: false, error: "할인은 0~50% 사이로 적어 주세요(소수점 한 자리까지)." };
    if (n > 0) out.discountPct = n;
  }
  if (r.entry === "waive") out.entry = "waive";
  else if (r.entry !== undefined && r.entry !== "keep" && r.entry !== null) return { ok: false, error: "진입비 값이 잘못됐어요." };
  if (r.vat !== undefined && r.vat !== null && r.vat !== "") {
    if (typeof r.vat !== "string" || !(r.vat in RULE_VAT_LABEL)) return { ok: false, error: "부가세 값이 잘못됐어요." };
    out.vat = r.vat as PartnerQuoteRule["vat"];
  }
  if (typeof r.roundDown === "boolean") out.roundDown = r.roundDown;
  if (r.stages !== undefined && r.stages !== null && r.stages !== "") {
    if (!(STAGE_PRESETS as readonly string[]).includes(String(r.stages))) return { ok: false, error: "대금 나눠 받기를 다시 골라 주세요." };
    out.stages = String(r.stages);
  }
  if (r.validDays !== undefined && r.validDays !== null && r.validDays !== "") {
    if (!["0", "7", "14", "30"].includes(String(r.validDays))) return { ok: false, error: "유효 기간을 다시 골라 주세요." };
    out.validDays = String(r.validDays) as PartnerQuoteRule["validDays"];
  }
  if (typeof r.note === "string" && r.note.trim()) {
    if (r.note.trim().length > 200) return { ok: false, error: "견적서에 덧붙일 말은 200자까지예요." };
    out.note = r.note.trim();
  }
  return { ok: true, rule: out };
}

export const ruleIsEmpty = (r: PartnerQuoteRule | null | undefined) => !r || Object.keys(r).length === 0;

/** 이 업체 기준으로 본 품목 단가(정한 단가가 없으면 기본 단가표 단가) */
export function priceFor(rule: PartnerQuoteRule | null | undefined, row: CatRow): number | null {
  const p = rule?.prices?.[row[0]];
  return typeof p === "number" ? p : row[4];
}

/** 기준 한 줄 요약(업체 목록·견적서 고르기에 보여 줌) */
export function ruleSummary(rule: PartnerQuoteRule | null | undefined): string {
  if (!rule || ruleIsEmpty(rule)) return "기본 단가표 그대로";
  const parts: string[] = [];
  const n = Object.keys(rule.prices ?? {}).length;
  if (n) parts.push(`업체 단가 ${n}개`);
  if (rule.discountPct) parts.push(`할인 ${rule.discountPct}%`);
  if (rule.entry === "waive") parts.push("진입비 없음");
  if (rule.vat) parts.push(RULE_VAT_LABEL[rule.vat]);
  if (rule.roundDown) parts.push("만원 미만 절사");
  if (rule.stages) parts.push(stageText(rule.stages));
  return parts.join(" · ") || "기본 단가표 그대로";
}

const toInt = (s: unknown) => { const n = parseInt(String(s ?? "").replace(/[^\d]/g, ""), 10); return Number.isFinite(n) ? n : 0; };
const toQty = (s: unknown) => { const n = parseFloat(String(s ?? "").replace(/[^\d.]/g, "")); return Number.isFinite(n) ? n : 0; };
/** 항목 합계(할인 전) — quoteSum의 sum과 같은 식 */
export const itemsSubtotal = (items: QuoteItem[] | undefined) =>
  (items ?? []).reduce((a, it) => a + ((it.name ?? "").trim() || Math.round(toQty(it.qty) * toInt(it.price)) ? Math.round(toQty(it.qty) * toInt(it.price)) : 0), 0);

/** 업체 할인 금액(합계에 따라 다시 계산) */
export const partnerDiscount = (items: QuoteItem[] | undefined, pct: number) => String(Math.round((itemsSubtotal(items) * pct) / 100));

/**
 * 견적서에 업체 기준 적용(또는 opt=null이면 업체 기준 빼기).
 * - 단가표 품목(키가 있는 항목)은 손대지 않은 단가(기본 단가 또는 앞서 고른 업체 단가)일 때만 새 기준 단가로 바꾼다. 손으로 고친 단가는 그대로.
 * - 진입비 '안 받음'이면 진입비 줄을 뺀다(손으로 넣은 다른 줄은 그대로).
 * - 부가세·절사·대금 나누기·유효 기간은 기준에 정한 것만 바꾼다. 할인은 업체 할인율이 있으면 합계를 따라가게 한다.
 * 돌려주는 changed: 바뀐 단가 줄 수(알림에 쓴다)
 */
export function applyPartner(q: QuoteBody, opt: PartnerQuoteOption | null, prev: PartnerQuoteOption | null, rid: () => string): { q: QuoteBody; changed: number; removedEntry: boolean; addedEntry: boolean } {
  const type = q.siteType ?? "apt";
  let changed = 0;
  let removedEntry = false;
  const rule = opt?.rule ?? null;
  let items = (q.items ?? []).map((it) => {
    const row = it.key ? findCat(type, it.key) : null;
    if (!row) return it;
    const cur = toInt(it.price);
    const was = priceFor(prev?.rule, row);
    const base = row[4];
    // 손대지 않은 단가: 지금 값이 앞 기준 단가이거나 기본 단가(또는 둘 다 비어 있음)
    const untouched = (it.price ?? "") === "" ? was === null || base === null : cur === was || cur === base;
    if (!untouched) return it;
    const next = priceFor(rule, row);
    const nextStr = next === null ? "" : String(next);
    if (nextStr === (it.price ?? "")) return it;
    changed++;
    return { ...it, price: nextStr };
  });
  let addedEntry = false;
  if (rule?.entry === "waive") {
    const before = items.length;
    items = items.filter((it) => it.key !== "entry");
    removedEntry = items.length !== before;
  } else if (prev?.rule.entry === "waive" && !items.some((it) => it.key === "entry") && items.some((it) => it.key && findCat(type, it.key))) {
    // 앞 업체 때문에 뺀 진입비는 다시 넣는다(단가표 품목으로 쓴 견적서일 때만)
    const row = findCat(type, "entry");
    if (row) {
      const pr = priceFor(rule, row);
      items.splice(Math.min(1, items.length), 0, { id: rid(), key: row[0], name: row[1], spec: row[2], unit: row[3], price: pr === null ? "" : String(pr), qty: "1", areaLink: false });
      addedEntry = true;
    }
  }
  const out: QuoteBody = { ...q, items: items.length ? items : q.items };
  if (rule?.vat) out.vat = rule.vat;
  if (typeof rule?.roundDown === "boolean") out.roundDown = rule.roundDown;
  if (rule?.validDays) out.validDays = rule.validDays;
  if (rule?.stages) out.stages = rule.stages.split(",").map((pct, i) => ({ id: rid(), pct, ...(STAGE_NAMES[rule.stages!]?.[i] ?? { name: `${i + 1}단계`, when: "" }) }));
  // 특기 사항: 앞 업체 한 줄은 빼고 새 업체 한 줄을 붙인다
  let remarks = out.remarks ?? "";
  if (prev?.rule.note) remarks = remarks.split("\n").filter((l) => l.trim() !== prev.rule.note).join("\n");
  if (rule?.note && !remarks.split("\n").some((l) => l.trim() === rule.note)) remarks = remarks ? `${remarks}\n${rule.note}` : rule.note;
  out.remarks = remarks;
  // 할인: 앞 업체 자동 할인은 지우고, 새 업체 할인율이 있으면 합계를 따라가게
  const prevAuto = q.partner?.auto && q.partner.pct;
  if (prevAuto) out.discount = "";
  if (opt) {
    const p: QuotePartner = { id: opt.id, name: opt.name };
    if (rule?.discountPct) { p.pct = rule.discountPct; p.auto = true; out.discount = partnerDiscount(out.items, rule.discountPct); }
    out.partner = p;
  } else {
    delete out.partner;
  }
  return { q: out, changed, removedEntry, addedEntry };
}

/** 항목이 바뀌면 업체 자동 할인 금액을 다시(손으로 할인을 고쳤으면 그대로) */
export function followPartnerDiscount(q: QuoteBody): QuoteBody {
  if (!q.partner?.auto || !q.partner.pct) return q;
  const d = partnerDiscount(q.items, q.partner.pct);
  return d === (q.discount ?? "") ? q : { ...q, discount: d };
}
