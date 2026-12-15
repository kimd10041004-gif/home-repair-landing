"use client";

// 견적서 쓰기·고치기. 계약서 앱 견적서 도구와 같은 표(quotes)에 같은 모양으로 저장한다(db/docs_v2.sql oa_doc_quote_save).
// 처음 값·합계 식·부가세 4가지·공사명 추천은 견적서 도구(quote.js blankQuote·compute·setType·autoTitle)를 그대로 옮겼다.
// 화면에 없는 칸(견적서 도구만 쓰는 칸)은 서버가 원래 값을 그대로 둔다.
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AREA_LABEL, CLIENT_KIND, PROOF, PROOF_WHEN, QUOTE_BIZKIND, QUOTE_ELEVATOR, QUOTE_PARKING, QUOTE_REMARKS, QUOTE_TYPE_DEFAULTS, QUOTE_UNITS, QUOTE_VAT, QUOTE_WHEN, QUOTE_WORKTIME, SITE_TYPE, num, pctTotal, proofAlert, quoteAutoTitle, quoteSum, quoteValidity, stageAmounts, stagePreset, won, wonHangul, type DocMeta, type QuoteBody, type QuoteDetail, type QuoteItem } from "@/lib/docsShared";
import { ask, btn, ErrorState, DetailLayout, ghostOnWhite, Slot, Icon, Notice, Page, PageHead, Sheet, Skeleton, smallGhost, toast, SearchBox } from "../../ds";
import { Area, Card, Choice, Field, linkLeadDoc, Num, Pick, rid, SaveBar, Text, Toggle, useBase, useLeadParam, useLeaveGuard, withAs, Won } from "../form";
import { autofillQuote, type AutofillResult } from "@/lib/quoteAutofill";
import { bizFromSettings, copyQuoteImage, ensureQuoteFonts, quoteFileName, renderQuotePng, saveQuoteImage, shareQuoteImage, type QuoteBiz } from "@/lib/quotePaper";
import { DocOverlay } from "../DocPaper";
import { CAT_TYPES, CAT_UPDATED, catalogFor, catFollowsArea, findCat, type CatRow } from "@/lib/priceBook";
import { applyPartner, followPartnerDiscount, priceFor, ruleIsEmpty, ruleSummary, type PartnerQuoteOption, type PartnerQuoteRule } from "@/lib/partnerQuote";

// 견적서 도구 blankItem·blankQuote(type)와 같은 처음 값
const newItem = (p?: Partial<QuoteItem>): QuoteItem => ({ id: rid(), key: "", name: "", spec: "", qty: "", unit: "식", price: "", areaLink: false, ...p });
// 단가표 품목 → 견적 항목(quote.js itemFromCat과 같음). 업체 기준이 있으면 그 업체 단가로
const fromCat = (r: CatRow, qty: number | "A" | null, area: string | undefined, rule: PartnerQuoteRule | null): QuoteItem => {
  const pr = priceFor(rule, r);
  return newItem({ key: r[0], name: r[1], spec: r[2], unit: r[3], price: pr === null ? "" : String(pr), qty: qty === "A" ? (area ?? "") : qty === null ? "" : String(qty), areaLink: qty === "A" });
};
const hasWork = (items: QuoteItem[] | undefined) => (items ?? []).some((it) => (it.name ?? "").trim() || num(it.price));
const blank = (type = "apt"): QuoteBody => {
  const T = QUOTE_TYPE_DEFAULTS[type] ?? QUOTE_TYPE_DEFAULTS.apt;
  return {
    title: "", titleAuto: true, customerType: type === "store" ? "biz" : "person", customer: "", phone: "", custCeo: "", custRegno: "", custEmail: "", bizKind: "",
    site: "", siteType: type, area: T.area, floor: "", elevator: T.elevator, parking: T.parking, workTime: T.workTime, schedule: "",
    items: [newItem()], stages: [{ id: rid(), name: "계약금", pct: "30", when: "계약 시" }, { id: rid(), name: "잔금", pct: "70", when: "작업 완료 후" }],
    vat: "excl", discount: "", roundDown: false, validDays: "14", include: T.include, exclude: T.exclude, remarks: QUOTE_REMARKS, proof: "tax", proofWhen: "final", account: "", sample: false,
  };
};

const todayIso = () => { const t = new Date(); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };
// 견적서 도구 sampleQuote와 같은 예시 견적(32평 아파트 전체 철거). 예시는 저장하지 않고, 고치면 예시 표시가 풀린다
function sampleQuote(account: string | undefined): QuoteBody & { tpl?: string } {
  const q: QuoteBody & { tpl?: string } = { ...blank("apt"), floor: "12층", account };
  const t = new Date(); const w = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 7);
  const tpl = CAT_TYPES.apt.tpls.find((x) => x.id === "full");
  if (tpl) {
    q.items = tpl.items.map(([k, qty]) => { const r = findCat("apt", k); return r ? fromCat(r, qty, q.area, null) : null; }).filter((v): v is QuoteItem => v !== null);
    q.tpl = "full"; q.title = quoteAutoTitle(q); q.titleAuto = true;
  }
  return { ...q, sample: true, schedule: `${w.getFullYear()}. ${w.getMonth() + 1}. ${w.getDate()}. (1일 작업)`, customer: "김민수", phone: "010-1234-5678", site: "경기도 ○○시 ○○아파트 101동 1203호", proof: "cash" };
}
// 고객 글 자동 채우기 결과 → 견적서(견적서 도구 afApply와 같음)
function fromAutofill(Q: AutofillResult, account: string | undefined): QuoteBody {
  const q: QuoteBody = { ...blank(Q.siteType), account };
  Object.assign(q, { bizKind: Q.bizKind, area: Q.area, floor: Q.floor, elevator: Q.elevator, customer: Q.customer, phone: Q.phone, site: Q.site,
    schedule: Q.schedule, title: Q.title, titleAuto: false, discount: Q.discount, roundDown: Q.roundDown, exclude: Q.exclude });
  if (Q.siteType === "store") q.customerType = "biz";
  if (Q.remarksAdd.length) q.remarks = [q.remarks, ...Q.remarksAdd].filter(Boolean).join("\n");
  q.items = Q.items.map((it) => newItem({ name: it.name, spec: it.spec, unit: it.unit, price: it.price, qty: it.qty, areaLink: Boolean(it.areaLink), ...(it.key ? { key: it.key } : {}), ...(it.check ? { check: it.check } : {}) }));
  if (!q.items.length) q.items = [newItem()];
  return q;
}
const meaningful = (q: QuoteBody | null) => Boolean(q && !q.sample && ((q.customer ?? "").trim() || (q.site ?? "").trim() || (q.items ?? []).some((it) => (it.name ?? "").trim() && (num(it.price) || num(it.qty)))));
const AF_KEY = "dada.af"; // 다른 견적서에서 붙여넣은 글을 새 견적서로 넘길 때(이 탭에서만)
const BIZ_FIELDS: [string, string, string][] = [["name", "상호", "다다철거"], ["rep", "대표자", ""], ["bizno", "사업자등록번호", "000-00-00000"], ["phone", "연락처", "010-0000-0000"], ["addr", "사업장 주소", ""], ["kakao", "카카오톡 (채널명 또는 ID)", ""]];

export default function QuoteEditor({ id }: { id?: string }) {
  const router = useRouter();
  const base = useBase();
  const lead = useLeadParam();
  const [meta, setMeta] = useState<DocMeta | null>(null);
  // 새 견적서: 빈 견적서 하나를 만들어 처음 값으로 같이 쓴다(따로 만들면 항목 번호가 달라 손대지 않아도 '안 저장됨'으로 잡힘)
  const [first] = useState<QuoteBody | null>(() => (id ? null : blank()));
  const [q, setQ] = useState<QuoteBody | null>(first);
  const [orig, setOrig] = useState<string>(first ? JSON.stringify(first) : "");
  const [approved, setApproved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // 열 때(또는 마지막으로 저장했을 때)의 updated: 그사이 다른 곳에서 고쳤으면 저장을 막는다(docs_v6). 자동 저장이 이어 쓰므로 ref로 둔다
  const verRef = useRef<number | undefined>(undefined);
  // 지금 이 화면이 저장하는 견적서 id(새 견적서는 처음 자동 저장 때 생긴다)
  const idRef = useRef<string | undefined>(id);
  const [curId, setCurId] = useState<string | undefined>(id);
  // 자동 저장 상태(견적서 도구 위쪽 '서버에 저장됨 12:34'와 같음)
  const [sync, setSync] = useState<{ k: "idle" | "wait" | "ok" | "err" | "stop"; at?: number }>({ k: "idle" });
  const [retry, setRetry] = useState(0);
  const inflight = useRef(false);
  const changedAsked = useRef(false);
  const [approval, setApproval] = useState<QuoteBody["approval"]>(undefined); // 대표 서명(바뀌지 않았으면 그림에 넣음)
  // 공급자 정보(견적서 도구 8번 칸): 계약서와 같은 사장님 설정. 고치기는 대표만
  const [sup, setSup] = useState<{ raw: Record<string, string>; canEdit: boolean } | null>(null);
  const [bizDraft, setBizDraft] = useState<Record<string, string> | null>(null);
  const [bizSaving, setBizSaving] = useState(false);
  // 고객 글 붙여넣기(견적서 도구 0번 카드)
  const [afText, setAfText] = useState("");
  const [afFirst, setAfFirst] = useState(false);
  const [afOut, setAfOut] = useState<(AutofillResult & { itemChecks: string[]; reuse: boolean }) | null>(null);
  // 이 기기에 남은, 저장 안 한 내용(견적서 도구는 이 기기에도 늘 남겨 둠)
  const [draft, setDraft] = useState<{ q: QuoteBody; at: number } | null>(null);
  const draftKey = `dada.qdraft.${id ?? "new"}${lead ? `.${lead}` : ""}`;
  // 쓰면서 보는 견적서 그림
  const [pic, setPic] = useState<{ url: string; blob: Blob } | null>(null);
  const [picErr, setPicErr] = useState(false);
  const [big, setBig] = useState(false);
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState(false);
  const [pq, setPq] = useState("");
  // 단가표·철거 종류 고르기, 업체별 견적 기준
  const [catOpen, setCatOpen] = useState<"cat" | "tpl" | null>(null);
  const [cq, setCq] = useState("");
  const [partners, setPartners] = useState<PartnerQuoteOption[] | null>(null);
  // 상담에서 넘어왔으면 그 상담의 손님 정보·손님이 계산한 내용(참고)
  const [from, setFrom] = useState<{ area: string; name: string; summary?: string; total?: number; memo?: string; partner?: { id: string; name: string } } | null>(null);
  const leadPartnerDone = useRef(false);
  useEffect(() => {
    if (!lead) return;
    fetch(`/api/admin/leads/${lead}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((l) => {
      if (!l) return;
      setFrom({ area: l.area ?? "", name: l.name ?? "", summary: l.quote?.summary, total: l.quote?.total, memo: l.memo,
        partner: l.partner && typeof l.partner.id === "string" ? { id: l.partner.id, name: String(l.partner.name ?? "") } : undefined });
      if (id) return; // 고치기는 견적서 내용 그대로
      setQ((x) => {
        if (!x) return x;
        const b = l.quote?.kind === "store" && x.siteType !== "store" ? { ...blank("store"), account: x.account } : x;
        const pre: QuoteBody = { ...b, customer: b.customer || l.name || "", phone: b.phone || (l.piiHidden ? "" : l.phone || ""), site: b.site || l.area || "",
          ...(l.quote?.pyeong ? { area: String(l.quote.pyeong) } : {}) };
        setOrig(JSON.stringify(pre));
        return pre;
      });
    }).catch(() => undefined);
  }, [lead, id]);

  useEffect(() => {
    fetch("/api/admin/docs/meta", { cache: "no-store" }).then((r) => r.json()).then((m: DocMeta) => setMeta(m)).catch(() => setMeta(null));
    fetch("/api/admin/docs/partner-rules", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => setPartners(Array.isArray(d?.items) ? d.items : [])).catch(() => setPartners([]));
    if (!id) return;
    fetch(`/api/admin/docs/q/${id}`, { cache: "no-store" })
      .then(async (x) => ({ ok: x.ok, body: await x.json().catch(() => null) }))
      .then(({ ok, body }) => {
        if (!ok || !body) { setErr(body?.error ?? "견적서를 불러오지 못했어요."); return; }
        const d = (body as QuoteDetail).data;
        verRef.current = typeof (body as QuoteDetail).updated === "number" ? (body as QuoteDetail).updated : undefined;
        const qq: QuoteBody = { ...(d.quote ?? {}) };
        delete qq.approval;
        if (!qq.items?.length) qq.items = [newItem()];
        qq.items = qq.items.map((it) => ({ ...it, id: it.id || rid() }));
        setApproved(Boolean(d.quote?.approval)); setApproval(d.quote?.approval);
        setQ(qq); setOrig(JSON.stringify(qq));
      })
      .catch(() => setErr("견적서를 불러오지 못했어요. 인터넷 연결을 확인해 주세요."));
  }, [id]);

  // 공급자 정보
  useEffect(() => {
    fetch("/api/admin/docs/biz", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => {
      if (j?.biz) setSup({ raw: Object.fromEntries(Object.entries(j.biz as Record<string, unknown>).map(([k, v]) => [k, v == null ? "" : String(v)])), canEdit: Boolean(j.canEdit) });
    }).catch(() => undefined);
  }, []);

  // 새 견적서: ?copy=견적 id면 그 견적서를 복제(견적서 도구 '복제': 승인 빼고, 오늘 날짜·새 번호, 입금 계좌는 사장님 설정 계좌)
  // 다른 견적서에서 붙여넣은 고객 글이 넘어왔으면 그 글로 채움
  useEffect(() => {
    if (id) return;
    const copy = (new URLSearchParams(window.location.search).get("copy") ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
    if (copy) {
      fetch(`/api/admin/docs/q/${copy}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((body: QuoteDetail | null) => {
        const src = body?.data?.quote;
        if (!src) { toast("복제할 견적서를 불러오지 못했어요.", "danger"); return; }
        const qq: QuoteBody = { ...src, sample: false, date: todayIso(), account: "" };
        delete qq.approval; delete qq.contractAt; delete qq.no; delete (qq as Record<string, unknown>).id;
        qq.items = (qq.items ?? []).map((it) => ({ ...it, id: rid() }));
        qq.stages = (qq.stages ?? []).map((st) => ({ ...st, id: rid() }));
        if (!qq.items.length) qq.items = [newItem()];
        setQ(qq); setOrig("");
        toast("복제했어요. 손님·현장 정보를 확인해 주세요.");
      }).catch(() => toast("복제할 견적서를 불러오지 못했어요.", "danger"));
      return;
    }
    try {
      const raw = sessionStorage.getItem(AF_KEY);
      if (raw) {
        sessionStorage.removeItem(AF_KEY);
        const o = JSON.parse(raw) as { text?: string; first10?: boolean };
        if (o.text) {
          const Q = autofillQuote(o.text, { first10: Boolean(o.first10) });
          const nq = fromAutofill(Q, undefined);
          // 새 견적서를 열 때 한 번만(넘어온 글은 바로 지움)
          // eslint-disable-next-line react-hooks/set-state-in-effect
          setAfText(o.text); setAfFirst(Boolean(o.first10)); setQ(nq);
          setAfOut({ ...Q, itemChecks: (nq.items ?? []).filter((it) => it.check).map((it) => `${it.name}: ${it.check}`), reuse: false });
        }
      }
    } catch { /* 없음 */ }
  }, [id]);

  // 이 기기에 남은 저장 안 한 내용: 처음 불러온 뒤 한 번 찾아 묻는다
  const draftChecked = useRef(false);
  useEffect(() => {
    if (draftChecked.current || q === null || (id && !orig)) return;
    draftChecked.current = true;
    try {
      const raw = localStorage.getItem(draftKey);
      if (!raw) return;
      const o = JSON.parse(raw) as { q?: QuoteBody; at?: number };
      // 남은 내용이 지금 불러온 것과 같으면 묻지 않음
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (o.q && JSON.stringify(o.q) !== orig && meaningful(o.q)) setDraft({ q: o.q, at: o.at ?? 0 });
      else localStorage.removeItem(draftKey);
    } catch { /* 없음 */ }
  }, [q, orig, id, draftKey]);

  const dirty = q !== null && JSON.stringify(q) !== orig;
  useLeaveGuard(dirty);
  // 고칠 때마다 이 기기에 남겨 둔다(1초 뒤). 예시 견적·남은 내용을 아직 고르지 않았으면 남기지 않음
  useEffect(() => {
    if (!dirty || !q || q.sample || draft) return;
    const t = setTimeout(() => { try { localStorage.setItem(draftKey, JSON.stringify({ q, at: Date.now() })); } catch { /* 저장 공간 없음 */ } }, 1000);
    return () => clearTimeout(t);
  }, [q, dirty, draft, draftKey]);
  // 예시 견적을 고치면 예시 표시가 풀린다(견적서 도구 markEdited)
  const sampleJson = useRef("");
  useEffect(() => {
    if (q?.sample && sampleJson.current && JSON.stringify(q) !== sampleJson.current) setQ((x) => (x ? { ...x, sample: false } : x));
  }, [q]);
  // 쓰면서 보는 견적서 그림(견적서 도구 오른쪽 그림과 같은 코드). 0.4초 쉬면 다시 그림
  const bizForPic: QuoteBiz = useMemo(() => bizFromSettings({ ...(sup?.raw ?? {}), ...(bizDraft ?? {}) }), [sup, bizDraft]);
  useEffect(() => {
    if (!q) return;
    let off = false;
    ensureQuoteFonts();
    const t = setTimeout(() => {
      const paperQ = { ...q, date: q.date || todayIso(), no: q.no || "", ...(approval && !dirty ? { approval } : {}) };
      renderQuotePng(paperQ as Record<string, unknown>, bizForPic).then((b) => {
        if (off) return;
        setPicErr(false);
        setPic((old) => { if (old) URL.revokeObjectURL(old.url); return { url: URL.createObjectURL(b), blob: b }; });
      }).catch(() => { if (!off) setPicErr(true); });
    }, 400);
    return () => { off = true; clearTimeout(t); };
  }, [q, bizForPic, approval, dirty]);

  // 서버에 저장(자동 저장·저장 버튼 같이 씀). 그사이 다른 곳에서 고쳤으면 DB가 CHANGED로 막는다
  type SaveRes = { id: string; no?: string; total?: number; updated?: number; approvalCleared?: boolean; linked?: boolean };
  const persist = async (snap: QuoteBody): Promise<{ ok: true; j: SaveRes } | { ok: false; code?: string; error?: string }> => {
    const body: QuoteBody = { ...snap, items: (snap.items ?? []).filter((it) => it.name?.trim() || num(it.price)), title: snap.title?.trim() ?? "", titleAuto: !snap.title?.trim() };
    let r: Response;
    try {
      r = await fetch(`/api/admin/docs/q/${idRef.current ?? "new"}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ quote: body, ver: verRef.current }) });
    } catch { return { ok: false, code: "NET" }; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.id) return { ok: false, code: j.code, error: j.error };
    if (typeof j.updated === "number") verRef.current = j.updated;
    const isNew = !idRef.current;
    let linked = false;
    if (isNew) {
      idRef.current = j.id; setCurId(j.id);
      // 주소를 이 견적서 고치기 화면으로(새로 고쳐도 같은 견적서가 열리게)
      try { window.history.replaceState(window.history.state, "", withAs(`${base}/docs/q/${j.id}/edit${lead ? `?lead=${lead}` : ""}`)); } catch { /* 없음 */ }
      // 상담에서 쓴 견적서는 그 상담에 이어 둔다(상담 화면 '진행'에 견적서·금액이 보임)
      if (lead) linked = await linkLeadDoc(lead, { kind: "quote", id: j.id, no: j.no ?? "", total: typeof j.total === "number" ? j.total : undefined });
    }
    // 서버가 정한 번호를 화면에도(그 밖의 내용은 그사이 더 고쳤으면 그대로 두고 다음 자동 저장이 보냄)
    setOrig(JSON.stringify({ ...snap, no: snap.no || j.no }));
    if (!snap.no && j.no) setQ((x) => (x && !x.no ? { ...x, no: j.no } : x));
    try { localStorage.removeItem(draftKey); } catch { /* 없음 */ }
    if (j.approvalCleared) { setApproved(false); setApproval(undefined); toast("내용이 바뀌어 대표 승인이 풀렸어요. 다시 승인하면 서명이 들어가요.", "neutral"); }
    return { ok: true, j: { ...j, linked } };
  };
  // 자동 저장(견적서 도구처럼 고치고 1.5초 쉬면 저장). 예시 견적·빈 견적서·남은 내용을 아직 고르지 않았으면 저장하지 않는다
  useEffect(() => {
    if (!q || !dirty || q.sample || !meaningful(q) || draft || sync.k === "stop" || (meta && !meta.canEditQuote)) return;
    const timer = setTimeout(async () => {
      if (inflight.current) return;
      inflight.current = true; setSync({ k: "wait" });
      const r = await persist(q);
      inflight.current = false;
      if (r.ok) { setSync({ k: "ok", at: Date.now() }); if (r.j.linked) toast("상담에도 이 견적서를 이어 뒀어요.", "neutral"); return; }
      if (r.code === "CHANGED") {
        setSync({ k: "stop" });
        if (!changedAsked.current) {
          changedAsked.current = true;
          if (await ask({ title: "다른 곳에서 먼저 고쳤어요", text: "이 화면을 연 뒤 계약서 앱이나 다른 사람이 이 견적서를 고쳤어요. 덮어쓰지 않으려고 자동 저장을 멈췄어요. 새로 불러오면 바뀐 내용이 보여요. 여기서 쓴 내용은 이 기기에 남아 있어 이어 쓸 수 있어요.", ok: "새로 불러오기" })) window.location.reload();
        }
        return;
      }
      setSync({ k: "err" });
      setTimeout(() => setRetry((n) => n + 1), 5000); // 인터넷이 끊겼으면 5초 뒤 다시
    }, 1500);
    return () => clearTimeout(timer);
    // persist는 매번 새로 만들어지지만 ref·최신 상태만 쓴다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, orig, dirty, draft, sync.k, retry, meta]);

  const t = useMemo(() => quoteSum(q ?? {}), [q]);
  const back = id ? { href: withAs(`/admin/docs/q/${id}${lead ? `?lead=${lead}` : ""}`), label: "견적서" } : lead ? { href: withAs(`/admin/leads/${lead}`), label: "상담" } : { href: withAs("/admin/docs?tab=q"), label: "계약·견적" };
  const head = <PageHead section="contract" back={back} title={id ? "견적서 고치기" : "새 견적서"} />;

  // 업체에서 받은 상담으로 새 견적서를 쓰면 그 업체를 처음부터 고른다(한 번만, 사람이 바꾸면 그대로)
  useEffect(() => {
    if (id || leadPartnerDone.current || !q || !partners || !from?.partner || q.partner) return;
    leadPartnerDone.current = true;
    const opt = partners.find((p) => p.id === from.partner!.id);
    if (!opt) return;
    // 상담·업체 목록이 둘 다 온 뒤 한 번만(ref로 막음)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQ((x) => (x && !x.partner ? applyPartner(x, opt, null, rid).q : x));
    toast(`${opt.name}에서 받은 상담이라 ${ruleIsEmpty(opt.rule) ? "이 업체 일로 적었어요" : "이 업체 기준을 적용했어요"}.`, "neutral");
  }, [id, q, partners, from]);

  if (err) return <Page>{head}<ErrorState text={err} onRetry={() => location.reload()} back={back} /></Page>;
  if (!q) return <Page>{head}<Skeleton rows={6} /></Page>;
  if (meta && !meta.canEditQuote) return <Page>{head}<Notice tone="warn">견적서를 쓰고 고칠 권한이 없어요. 직원·권한에서 &lsquo;견적 고치기&rsquo;가 있는 역할만 쓸 수 있어요.</Notice></Page>;

  // 할인을 손으로 고치면 업체 자동 할인은 멈춘다. 항목이 바뀌면 업체 할인율대로 할인 금액이 따라간다
  const set = (p: Partial<QuoteBody>) => setQ((x) => {
    if (!x) return x;
    const y: QuoteBody = { ...x, ...p };
    if ("discount" in p && x.partner?.auto) y.partner = { ...x.partner, auto: false };
    return "items" in p ? followPartnerDiscount(y) : y;
  });
  // 항목을 고치면 자동 채우기의 '확인' 표시는 지운다(견적서 도구와 같음)
  const setItem = (i: number, p: Partial<QuoteItem>) => setQ((x) => (x ? followPartnerDiscount({ ...x, items: (x.items ?? []).map((it, j) => { if (j !== i) return it; const y = { ...it, ...p }; delete y.check; return y; }) }) : x));
  const type = q.siteType ?? "apt";
  const curOpt = q.partner ? (partners ?? []).find((p) => p.id === q.partner!.id) ?? null : null;
  const curRule = curOpt?.rule ?? null;

  function choosePartner(pid: string) {
    if (!q) return;
    const opt = pid ? (partners ?? []).find((p) => p.id === pid) ?? null : null;
    if ((opt?.id ?? "") === (q.partner?.id ?? "")) return;
    // 앞서 고른 업체 기준(지금 목록에 없으면 단가는 비교하지 않음)
    const prev = q.partner ? curOpt ?? { id: q.partner.id, name: q.partner.name, kind: "", rule: {} } : null;
    const r = applyPartner(q, opt, prev, rid);
    setQ(r.q);
    const bits = [r.changed ? `단가 ${r.changed}줄` : "", r.removedEntry ? "진입비 뺌" : "", r.addedEntry ? "진입비 다시 넣음" : "", opt?.rule.discountPct ? `할인 ${opt.rule.discountPct}%` : ""].filter(Boolean).join(", ");
    toast(opt ? (ruleIsEmpty(opt.rule) ? `${opt.name} 일로 적었어요. 이 업체는 따로 정한 기준이 없어 기본 단가표 그대로예요.${bits ? ` (${bits})` : ""}` : `${opt.name} 기준을 적용했어요.${bits ? ` (${bits})` : ""}`)
      : `기본 단가표로 돌렸어요.${bits ? ` (${bits})` : ""}`);
  }
  function addCat(r: CatRow) {
    setQ((x) => {
      if (!x) return x;
      const it = fromCat(r, catFollowsArea(r) ? "A" : 1, x.area, curRule);
      const a = (x.items ?? []).filter((y) => y.name || y.price);
      return followPartnerDiscount({ ...x, items: [...a, it] });
    });
    const pr = priceFor(curRule, r);
    toast(`'${r[1]}' 넣었어요.${pr === null ? " 단가를 넣어 주세요." : ""}`, "neutral");
  }
  async function applyTpl(tid: string) {
    const tpl = CAT_TYPES[type]?.tpls.find((t) => t.id === tid);
    if (!q || !tpl) return;
    if (hasWork(q.items) && !(await ask({ title: `지금 항목을 '${tpl.label}' 구성으로 바꿀까요?`, text: "적어 둔 항목은 지워지고 구성 항목으로 채워져요.", ok: "바꾸기" }))) return;
    setQ((x) => {
      if (!x) return x;
      let its = tpl.items.map(([k, qty]) => { const r = findCat(type, k); return r ? fromCat(r, qty, x.area, curRule) : null; }).filter((v): v is QuoteItem => v !== null);
      if (curRule?.entry === "waive") its = its.filter((it) => it.key !== "entry");
      const y: QuoteBody & { tpl?: string } = { ...x, items: its, tpl: tid };
      if (x.titleAuto || !x.title?.trim()) { y.title = quoteAutoTitle(y); y.titleAuto = true; }
      return followPartnerDiscount(y);
    });
    setCatOpen(null);
    const blanks = tpl.items.filter(([k]) => findCat(type, k)?.[4] === null).length;
    toast(`'${tpl.label}' 구성으로 채웠어요.${blanks ? ` 단가 직접 입력 ${blanks}개를 채워 주세요.` : " 수량·단가를 확인해 주세요."}`);
  }
  const items = q.items ?? [];
  const stages = q.stages ?? [];
  const pctSum = pctTotal(stages.map((x) => x.pct));
  const sa = stageAmounts(stages, t.total);
  const biz = q.customerType === "biz";
  const pii = meta ? meta.pii : true;

  // 견적서 도구 setType과 같게: 처음 값 그대로인 칸만 새 유형 값으로 바꾼다(손댄 칸은 그대로)
  function setType(type: string) {
    setQ((x) => {
      if (!x || x.siteType === type) return x;
      const P = QUOTE_TYPE_DEFAULTS[x.siteType ?? ""], T = QUOTE_TYPE_DEFAULTS[type];
      if (!T) return { ...x, siteType: type };
      const y: QuoteBody & { tpl?: string } = { ...x, siteType: type, tpl: "" };
      if (!P || x.include === P.include) y.include = T.include;
      if (!P || x.exclude === P.exclude) y.exclude = T.exclude;
      if (!String(x.area ?? "").trim() || (P && num(x.area) === num(P.area))) y.area = T.area;
      if (!P || x.elevator === P.elevator) y.elevator = T.elevator;
      if (!P || x.parking === P.parking) y.parking = T.parking;
      if (!P || x.workTime === P.workTime) y.workTime = T.workTime;
      if (type === "store" && x.customerType !== "biz" && !String(x.customer ?? "").trim()) y.customerType = "biz";
      y.items = (x.items ?? []).map((it) => (it.areaLink ? { ...it, qty: y.area } : it));
      if (x.titleAuto) y.title = "";
      return y;
    });
  }
  function setArea(v: string) {
    // '평수 따라' 켠 항목은 수량이 면적을 따라감
    // 공사명을 추천대로 쓰고 있으면 면적이 바뀔 때 공사명 평수도 바뀐다(견적서 도구 syncArea)
    setQ((x) => {
      if (!x) return x;
      const y: QuoteBody & { tpl?: string } = { ...x, area: v, items: (x.items ?? []).map((it) => (it.areaLink ? { ...it, qty: v } : it)) };
      if (x.titleAuto && ((x as { tpl?: string }).tpl || x.title)) y.title = quoteAutoTitle(y);
      return followPartnerDiscount(y);
    });
  }
  function setBizKind(v: string) {
    setQ((x) => {
      if (!x) return x;
      const y: QuoteBody & { tpl?: string } = { ...x, bizKind: v };
      if (x.titleAuto && ((x as { tpl?: string }).tpl || x.title)) y.title = quoteAutoTitle(y);
      return y;
    });
  }
  function move(i: number, d: -1 | 1) {
    setQ((x) => {
      if (!x) return x;
      const a = [...(x.items ?? [])]; const j = i + d;
      if (j < 0 || j >= a.length) return x;
      [a[i], a[j]] = [a[j], a[i]];
      return { ...x, items: a };
    });
  }
  async function removeItem(i: number) {
    const it = items[i];
    if ((it.name || it.price) && !(await ask({ title: `'${it.name || `항목 ${i + 1}`}'을 뺄까요?`, ok: "빼기", danger: true }))) return;
    setQ((x) => (x ? followPartnerDiscount({ ...x, items: (x.items ?? []).filter((_, j) => j !== i) }) : x));
  }
  function addFromPast(p: DocMeta["quoteItems"][number]) {
    setQ((x) => {
      if (!x) return x;
      const a = (x.items ?? []).filter((it) => it.name || it.price);
      return followPartnerDiscount({ ...x, items: [...a, newItem({ name: p.name, spec: p.spec ?? "", unit: p.unit || "식", price: String(num(p.price) || "") })] });
    });
    toast(`'${p.name}' 넣었어요.`, "neutral");
  }

  // 고객 글 붙여넣기 → 칸·항목 채우기(견적서 도구 afApply). 지금 견적서가 비었으면 여기에, 아니면 새 견적서로
  async function runAutofill(text: string, first10: boolean, force = false) {
    if (!text.trim()) { toast("고객 문의 내용을 붙여 넣어 주세요.", "danger"); return; }
    const reuse = !curId && (force || !meaningful(q) || !dirty);
    if (!reuse) {
      if (!(await ask({ title: "새 견적서로 채울까요?", text: curId ? "지금 견적서는 그대로 두고, 붙여 넣은 글로 새 견적서를 만들어요." : "지금 적은 내용은 지우고 붙여 넣은 글로 채워요.", ok: "채우기" }))) return;
      if (curId) {
        if (dirty && !(await ask({ title: "저장하지 않은 내용이 있어요", text: "새 견적서로 넘어가면 이 화면에서 고친 내용은 저장되지 않아요.", ok: "넘어가기", danger: true }))) return;
        try { sessionStorage.setItem(AF_KEY, JSON.stringify({ text, first10 })); } catch { /* 없음 */ }
        router.push(withAs(`${base}/docs/q/new${lead ? `?lead=${lead}` : ""}`));
        return;
      }
    }
    let Q: AutofillResult;
    try { Q = autofillQuote(text, { first10 }); } catch { toast("내용을 읽지 못했어요. 글을 조금 줄여서 다시 넣어 주세요.", "danger"); return; }
    const nq = fromAutofill(Q, q?.account);
    // 글에 없는 손님 이름·전화·주소는 지금 적혀 있던 것(상담에서 넘어온 손님 정보 등)을 그대로 둔다
    if (q && !q.sample) for (const k of ["customer", "phone", "site", "custCeo", "custRegno", "custEmail"] as const) if (!String(nq[k] ?? "").trim() && String(q[k] ?? "").trim()) nq[k] = q[k];
    if (q?.partner) { const opt = (partners ?? []).find((p) => p.id === q.partner!.id); if (opt) Object.assign(nq, applyPartner(nq, opt, null, rid).q); }
    setQ(nq);
    const itemChecks = (nq.items ?? []).filter((it) => it.check).map((it) => `${it.name}: ${it.check}`);
    setAfOut({ ...Q, itemChecks, reuse });
    const n = Q.checks.length + itemChecks.length;
    toast(`항목 ${nq.items?.length ?? 0}개를 채웠어요.${n ? ` 확인할 것 ${n}개를 봐 주세요.` : ""}`);
  }

  async function fillSample() {
    if (meaningful(q) && !(await ask({ title: "예시 견적으로 바꿀까요?", text: "지금 적은 내용은 지워지고 예시가 채워져요. 예시는 저장하지 않아요.", ok: "예시 보기" }))) return;
    const sq = sampleQuote(q?.account);
    sampleJson.current = JSON.stringify(sq);
    setQ(sq);
    toast("예시 견적이에요. 그림에도 ‘예시’ 표시가 찍혀요. 내용을 고치면 예시 표시가 사라져요.", "neutral");
  }
  function setStagePreset(sp: string) { set({ stages: stagePreset(sp).map((x) => ({ id: rid(), ...x })) }); }

  // 공급자 정보 저장(대표만). 직인 사진은 280px로 줄여 JPG로(견적서 도구와 같음)
  function onStamp(f: File | undefined) {
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        const max = 280, sc = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
        const cv = document.createElement("canvas");
        cv.width = Math.round(im.naturalWidth * sc); cv.height = Math.round(im.naturalHeight * sc);
        const cx = cv.getContext("2d"); if (!cx) return;
        cx.fillStyle = "#FFFFFF"; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(im, 0, 0, cv.width, cv.height);
        setBizDraft((b) => ({ ...(sup?.raw ?? {}), ...(b ?? {}), stamp: cv.toDataURL("image/jpeg", 0.86) }));
        toast("직인을 넣었어요. ‘공급자 정보 저장’을 눌러야 저장돼요.", "neutral");
      };
      im.onerror = () => toast("이미지를 읽지 못했어요. JPG나 PNG 사진으로 다시 올려 주세요.", "danger");
      im.src = String(rd.result);
    };
    rd.readAsDataURL(f);
  }
  async function saveBiz() {
    if (!bizDraft) return;
    setBizSaving(true);
    try {
      const r = await fetch("/api/admin/docs/biz", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(bizDraft) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { toast(j.error ?? "저장하지 못했어요.", "danger"); return; }
      setSup((x) => ({ raw: { ...(x?.raw ?? {}), ...bizDraft }, canEdit: x?.canEdit ?? true }));
      setBizDraft(null);
      toast("공급자 정보를 저장했어요. 계약서에도 같이 쓰여요.");
    } finally { setBizSaving(false); }
  }
  const picFile = q ? quoteFileName({ ...q, date: q.date || todayIso() }) : "견적서.png";
  async function sharePic() {
    if (!pic) return;
    const r = await shareQuoteImage(pic.blob, picFile, bizForPic.name);
    if (r === "saved") toast("이 기기는 바로 보내기가 안 돼서 그림을 저장했어요. 카카오톡에서 사진으로 보내 주세요.", "neutral");
  }
  function savePic() { if (pic) { saveQuoteImage(pic.blob, picFile); toast("견적서 그림을 저장했어요."); } }
  async function copyPic() { if (pic) toast(await copyQuoteImage(pic.blob) ? "그림을 복사했어요. 카카오톡 PC 대화창에 붙여넣기(Ctrl+V) 하세요." : "이 화면에서는 그림 복사가 막혀 있어요. 그림 저장을 써 주세요.", "neutral"); }

  async function save(next?: "contract" | "approve") {
    if (!q) return;
    if (q.sample) { toast("예시 견적은 저장하지 않아요. 내용을 고치거나 ‘새 견적서’로 시작해 주세요.", "danger"); return; }
    const problems: string[] = [];
    if (!q.customer?.trim()) problems.push("손님 이름(상호)");
    if (!q.site?.trim()) problems.push("현장 주소");
    if (!items.some((it) => it.name?.trim() && num(it.price) > 0)) problems.push("금액 있는 항목 하나 이상");
    if (problems.length) { toast(`${problems.join(", ")}을 적어 주세요.`, "danger"); return; }
    if (stages.length && pctSum !== 100 && !(await ask({ title: "대금 비율 합이 100%가 아니에요", text: `지금 ${pctSum}%예요. 그래도 저장할까요?`, ok: "그래도 저장" }))) return;
    if (approved && !(await ask({ title: "대표 승인이 풀릴 수 있어요", text: "내용이 바뀌면 대표 승인이 풀려요. 저장한 뒤 다시 승인해 주세요.", ok: "저장" }))) return;
    setSaving(true);
    try {
      // 자동 저장이 보내는 중이면 끝날 때까지 기다린다
      for (let n = 0; inflight.current && n < 100; n++) await new Promise((r) => setTimeout(r, 100));
      const wasNew = !idRef.current;
      let j: SaveRes;
      if (dirty || !idRef.current) {
        inflight.current = true;
        const r = await persist(q);
        inflight.current = false;
        if (!r.ok) {
          if (r.code === "CHANGED") {
            setSync({ k: "stop" });
            if (await ask({ title: "다른 곳에서 먼저 고쳤어요", text: "이 화면을 연 뒤 계약서 앱이나 다른 사람이 이 견적서를 고쳤어요. 덮어쓰지 않으려고 저장하지 않았어요. 새로 불러오면 바뀐 내용이 보여요. 여기서 쓴 내용은 이 기기에 남아 있어 이어 쓸 수 있어요.", ok: "새로 불러오기" })) window.location.reload();
            return;
          }
          toast(r.error ?? (r.code === "NET" ? "인터넷 연결을 확인해 주세요. 저장하지 못했어요." : "저장하지 못했어요."), "danger"); return;
        }
        j = r.j;
        setSync({ k: "ok", at: Date.now() });
        toast(j.approvalCleared ? "저장했어요. 내용이 바뀌어 대표 승인이 풀렸어요." : !wasNew ? "저장했어요." : `견적서 ${j.no ?? ""}를 만들었어요.${j.linked ? " 상담에도 이어 뒀어요." : ""}`);
      } else j = { id: idRef.current, no: q.no };
      if (next === "contract") { router.push(withAs(`${base}/docs/c/new?quote=${j.id}${lead ? `&lead=${lead}` : ""}`)); return; }
      if (next === "approve") {
        const x = await fetch(`/api/admin/docs/q/${j.id}/approve`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on: true }) });
        const jj = await x.json().catch(() => ({}));
        toast(x.ok ? "저장하고 대표 승인했어요. 견적서에 대표 서명이 들어갔어요." : (jj.error ?? "저장은 했지만 승인하지 못했어요."), x.ok ? "success" : "danger");
      }
      router.push(withAs(`${base}/docs/q/${j.id}${lead ? `?lead=${lead}` : ""}`));
    } finally { setSaving(false); }
  }

  const past = (meta?.quoteItems ?? []).filter((p) => !pq.trim() || p.name.includes(pq.trim()) || (p.spec ?? "").includes(pq.trim()));

  return (
    <Page wide>
      {head}
      {approved && <Notice tone="warn">대표 승인된 견적서예요. 내용을 바꿔 저장하면 승인이 풀려요.</Notice>}
      {draft && (
        <Notice tone="warn">
          <span className="block">이 기기에 저장하지 않은 내용이 남아 있어요{draft.at ? ` (${new Date(draft.at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })})` : ""}. 이어 쓸까요?</span>
          <span className="mt-2 flex flex-wrap gap-1.5">
            <button type="button" className={smallGhost} onClick={() => { setQ(draft.q); setDraft(null); toast("남아 있던 내용을 불러왔어요. 저장해야 서버에 남아요.", "neutral"); }}>이어 쓰기</button>
            <button type="button" className={smallGhost} onClick={() => { try { localStorage.removeItem(draftKey); } catch { /* 없음 */ } setDraft(null); }}>버리기</button>
          </span>
        </Notice>
      )}
      {q.sample && <Notice>지금 보이는 내용은 <b>예시 견적</b>이에요. 그림에도 &lsquo;예시&rsquo; 표시가 찍혀요. 내용을 고치면 예시 표시가 사라지고, 예시인 채로는 저장하지 않아요.</Notice>}
      {from && !id && <Notice><span className="whitespace-pre-line">{from.area} 상담에서 손님 정보를 채웠어요. 저장하면 그 상담에 이 견적서가 이어져요.{from.summary ? `\n손님이 홈페이지에서 계산한 내용${from.total ? `(예상 ${Math.round(from.total / 10000).toLocaleString("ko-KR")}만 원)` : ""}: ${from.summary.split("\n").map((x) => x.replace(/^\s*[-•·]\s*/, "").trim()).filter(Boolean).join(" · ")}` : ""}{from.memo ? `\n손님 메모: ${from.memo}` : ""}</span></Notice>}

      <DetailLayout main={<>
        <Slot n={1}>
          <Card title="고객 내용 붙여넣기" note="셀인해 요청서나 카톡 문의를 그대로 붙여 넣으면 칸과 항목이 채워져요. 글은 이 화면에서만 읽고 따로 저장하지 않아요. 단가는 단가표(부가세 별도) 그대로 쓰고, 확실하지 않은 칸은 빨간 ‘확인’ 표시를 붙여요.">
            <Field k="고객 문의 내용" wide><Area value={afText} onChange={setAfText} rows={5} placeholder={"예: 경기 용인시 ○○아파트 23평, 엘베 없음, 3층\n욕실 1개 올철거, 싱크대·신발장 철거, 장판, 문 4세트"} /></Field>
            <div className="sm:col-span-2"><Toggle on={afFirst} onChange={setAfFirst} text="첫 거래 특가 10% 할인 넣기" sub="채운 순간의 합계 기준 고정 금액이에요" /></div>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <button type="button" className={btn} onClick={() => void runAutofill(afText, afFirst)}>분류해서 채우기</button>
              {afText && <button type="button" className={ghostOnWhite} onClick={() => { setAfText(""); setAfOut(null); }}>글 지우기</button>}
              {!id && !meaningful(q) && !q.sample && <button type="button" className={ghostOnWhite} onClick={() => void fillSample()}>예시 견적 보기</button>}
            </div>
            {afOut && (
              <div className="grid gap-2 sm:col-span-2">
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl bg-[#f9fafb] p-3 text-[14px]">
                  {([["현장 유형", `${SITE_TYPE[afOut.siteType] ?? afOut.siteType}${afOut.bizKind ? ` · ${afOut.bizKind}` : ""}`], ["면적", afOut.area ? `${afOut.area}평` : ""], ["층", afOut.floor], ["승강기", afOut.elevator],
                    ["현장", afOut.site], ["희망일", afOut.schedule], ["고객", afOut.customer], ["연락처", afOut.phone]] as [string, string][]).map(([k, v]) => (
                    <div key={k} className="contents"><dt className="text-[#6b7684]">{k}</dt><dd className={v ? "text-[#191f28]" : "text-[#d22030]"}>{v || "글에 없음"}</dd></div>
                  ))}
                </dl>
                {afOut.checks.length + afOut.itemChecks.length > 0 && <Notice tone="warn"><b>확인할 것 {afOut.checks.length + afOut.itemChecks.length}개</b>{[...afOut.checks, ...afOut.itemChecks].map((c, i) => <span key={i} className="block">· {c}</span>)}</Notice>}
                {afOut.questions.length > 0 && <Notice><b>고객이 물어본 것</b> (견적서에는 안 들어가요){afOut.questions.map((c, i) => <span key={i} className="block">· {c}</span>)}</Notice>}
                {afOut.unmatched.length > 0 && <Notice tone="warn"><b>못 알아본 내용</b>: 항목에 직접 넣어 주세요{afOut.unmatched.map((c, i) => <span key={i} className="block">· {c}</span>)}</Notice>}
                {afOut.discount && <p className="text-[13px] text-[#6b7684]">첫 거래 10% 할인은 채운 순간의 합계 기준 고정 금액이에요. 항목을 바꾸면 할인 금액도 맞춰 주세요.</p>}
                <p className="text-[13px] text-[#6b7684]">{afOut.reuse ? "지금 견적서에 채웠어요." : "새 견적서로 채웠어요."} 진입비 면제·폐기물·보양은 채운 순간의 합계로 정했으니, 항목을 크게 바꾸면 다시 확인해 주세요.</p>
              </div>
            )}
          </Card>
          {(q.partner || (partners?.length ?? 0) > 0) && (
            <Card title="업체 기준" note={curOpt ? `${ruleSummary(curOpt.rule)}. 이 견적서로 계약서를 만들면 그 계약도 이 업체 일감으로 월 정산에 이어져요.` : q.partner ? "이 견적서를 쓸 때 고른 업체예요. 지금은 이 업체 기준이 없어요." : `업체를 고르면 그 업체 단가·할인·진입비 기준이 이 견적서에만 적용되고, 계약서·월 정산까지 이 업체 일로 이어져요. 고르지 않으면 기본 단가표(${CAT_UPDATED})예요.`}>
              <Field k="누구 일인가요?" wide>
                <select aria-label="업체 기준" className="mt-1.5 block h-12 w-full rounded-xl border border-[#e5e8eb] bg-white px-3 text-base" value={q.partner?.id ?? ""} onChange={(e) => choosePartner(e.target.value)}>
                  <option value="">일반 손님 · 기본 단가표</option>
                  {q.partner && !curOpt && <option value={q.partner.id}>{q.partner.name} (기준 없음)</option>}
                  {(partners ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}{ruleIsEmpty(p.rule) ? " · 기준 없음" : ""}</option>)}
                </select>
              </Field>
              {q.partner?.pct ? <p className="text-[13px] text-[#4e5968] sm:col-span-2">{q.partner.auto ? `할인 ${q.partner.pct}%가 항목 합계에 따라 자동으로 바뀌어요. 할인 금액을 직접 고치면 자동이 멈춰요.` : `업체 할인 ${q.partner.pct}% 대신 직접 적은 할인 금액을 써요.`}</p> : null}
            </Card>
          )}
          <Card title="손님">
            <Field k="구분" wide><Pick labelText="손님 구분" value={q.customerType === "biz" ? "biz" : "person"} onChange={(k) => set({ customerType: k })} items={[{ key: "person", label: CLIENT_KIND.person }, { key: "biz", label: CLIENT_KIND.biz }]} /></Field>
            <Field k={biz ? "상호" : "이름"}><Text value={q.customer} onChange={(v) => set({ customer: v })} placeholder={biz ? "예: 다다식당" : "예: 김민수"} max={60} /></Field>
            {pii ? <Field k="전화"><Text value={q.phone} onChange={(v) => set({ phone: v })} type="tel" inputMode="tel" placeholder="010-0000-0000" max={20} /></Field>
              : <Field k="전화" hint="손님 연락처 권한이 있는 사람만 보고 고쳐요."><Text value="" onChange={() => undefined} placeholder="권한 없음" /></Field>}
            {biz && <>
              <Field k="대표"><Text value={q.custCeo} onChange={(v) => set({ custCeo: v })} max={40} /></Field>
              {pii && <Field k="사업자번호"><Text value={q.custRegno} onChange={(v) => set({ custRegno: v })} inputMode="numeric" placeholder="000-00-00000" max={20} /></Field>}
              {pii && <Field k="이메일" hint="세금계산서 받을 곳"><Text value={q.custEmail} onChange={(v) => set({ custEmail: v })} type="email" inputMode="email" max={80} /></Field>}
            </>}
          </Card>

          <Card title="현장">
            <Field k="주소" wide><Text value={q.site} onChange={(v) => set({ site: v })} placeholder="예: 화성시 동탄 ○○아파트 101동" max={120} /></Field>
            <Field k="유형" wide>
              <Pick labelText="현장 유형" value={q.siteType ?? ""} onChange={setType}
                items={[...Object.entries(SITE_TYPE).map(([key, l]) => ({ key, label: l })), ...(q.siteType && !SITE_TYPE[q.siteType] ? [{ key: q.siteType, label: q.siteType }] : [])]} />
            </Field>
            <Field k={AREA_LABEL[type] ?? "면적"}><Num value={q.area} onChange={setArea} suffix="평" placeholder="0" /></Field>
            <Field k="층"><Text value={q.floor} onChange={(v) => set({ floor: v })} placeholder="예: 12층" max={20} /></Field>
            <Field k="승강기"><Choice label="승강기" value={q.elevator} onChange={(v) => set({ elevator: v })} options={QUOTE_ELEVATOR} /></Field>
            <Field k="작업 시간"><Choice label="작업 시간" value={q.workTime} onChange={(v) => set({ workTime: v })} options={QUOTE_WORKTIME} /></Field>
            <Field k="폐기물 차량 주차"><Choice label="폐기물 차량 주차" value={q.parking} onChange={(v) => set({ parking: v })} options={QUOTE_PARKING} /></Field>
            {(type === "store" || q.bizKind) && <Field k="업종"><Text value={q.bizKind} onChange={setBizKind} placeholder="예: 음식점" max={40} list="dl-bizkind" /></Field>}
            <Field k="작업 일정" hint={q.schedule ? undefined : "견적서에 적히는 작업 날짜"}><Text value={q.schedule} onChange={(v) => set({ schedule: v })} placeholder="예: 11월 3일 (1일 작업)" max={60} /></Field>
            <datalist id="dl-bizkind">{QUOTE_BIZKIND.map((x) => <option key={x} value={x} />)}</datalist>
          </Card>

        </Slot>
        <Slot n={3}>
          <section className="grid gap-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-[15px] font-bold text-[#191f28]">항목 <span className="font-medium text-[#8b95a1]">{items.length}개</span></h2>
              <span className="flex flex-wrap justify-end gap-1.5">
                {CAT_TYPES[type] && <button type="button" className={smallGhost} onClick={() => setCatOpen("tpl")}>철거 종류로 채우기</button>}
                <button type="button" className={smallGhost} onClick={() => setCatOpen("cat")}><Icon name="price" size={16} />단가표에서</button>
                {(meta?.quoteItems.length ?? 0) > 0 && <button type="button" className={smallGhost} onClick={() => setPicker(true)}><Icon name="search" size={16} />지난 견적에서</button>}
              </span>
            </div>
            <ol className="grid gap-2">
              {items.map((it, i) => {
                const line = num(it.price) * num(it.qty);
                // 단가표 품목인데 단가가 단가표와 다르면(업체 단가·직접 고침) 단가표 단가를 옆에 보여 준다
                const crow = it.key ? findCat(type, it.key) : null;
                const baseP = crow?.[4] ?? null;
                const diff = crow && baseP !== null && (it.price ?? "") !== "" && num(it.price) !== baseP;
                const ptnP = Boolean(curRule?.prices && it.key && curRule.prices[it.key] === num(it.price));
                return (
                  <li key={it.id ?? i} className="grid gap-3 rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(17,24,39,0.05)]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[#8b95a1]">{i + 1}</span>
                      <span className="flex items-center gap-1">
                        <button type="button" aria-label="위로" disabled={i === 0} onClick={() => move(i, -1)} className="grid h-9 w-9 place-items-center rounded-lg text-[#6b7684] active:bg-[#f2f4f6] disabled:opacity-30">↑</button>
                        <button type="button" aria-label="아래로" disabled={i === items.length - 1} onClick={() => move(i, 1)} className="grid h-9 w-9 place-items-center rounded-lg text-[#6b7684] active:bg-[#f2f4f6] disabled:opacity-30">↓</button>
                        <button type="button" onClick={() => void removeItem(i)} className="h-9 rounded-lg px-2.5 text-[14px] font-semibold text-[#d22030] active:bg-[#ffeeee]">빼기</button>
                      </span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field k="항목"><Text value={it.name} onChange={(v) => setItem(i, { name: v })} placeholder="품명 (예: 내부 전체 철거)" max={80} /></Field>
                      <Field k="규격·설명"><Text value={it.spec} onChange={(v) => setItem(i, { spec: v })} placeholder="규격·내용 (예: 도배·장판·몰딩)" max={120} /></Field>
                    </div>
                    {it.check && <p className="text-[13px] font-semibold text-[#d22030]">확인: {it.check}</p>}
                    <div className="grid grid-cols-[1fr_1fr] gap-3 sm:grid-cols-[110px_110px_minmax(0,1fr)]">
                      <Field k="수량"><Num value={it.qty} onChange={(v) => setItem(i, { qty: v, areaLink: false })} placeholder="1" /></Field>
                      <Field k="단위">
                        <select className="mt-1.5 block h-12 w-full rounded-xl border border-[#e5e8eb] bg-white px-3 text-base" value={it.unit ?? ""} onChange={(e) => setItem(i, { unit: e.target.value })}>
                          {[...QUOTE_UNITS, ...(it.unit && !QUOTE_UNITS.includes(it.unit) ? [it.unit] : [])].map((u) => <option key={u} value={u}>{u}</option>)}
                        </select>
                      </Field>
                      <div className="col-span-2 sm:col-span-1"><Field k="단가"><Won value={it.price} onChange={(v) => setItem(i, { price: v })} /></Field></div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {it.unit === "평" ? (
                        <button type="button" role="switch" aria-checked={Boolean(it.areaLink)} onClick={() => setItem(i, it.areaLink ? { areaLink: false } : { areaLink: true, qty: q.area || it.qty })}
                          className={`h-8 rounded-lg px-2.5 text-[13px] font-semibold ring-1 ${it.areaLink ? "bg-[#e8f0eb] text-[#23392f] ring-[#23392f]" : "bg-white text-[#6b7684] ring-[#e5e8eb]"}`}>
                          {it.areaLink ? "✓ 면적 따라감" : "면적 따라가기"}
                        </button>
                      ) : <span />}
                      <span className="flex items-baseline gap-2">
                        {diff && <span className="text-[12px] text-[#8b95a1]">{ptnP ? "업체 단가 · " : ""}단가표 {won(baseP as number)}</span>}
                        <span className="text-[15px] font-bold tabular-nums text-[#191f28]">{line ? won(line) : "0원"}</span>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ol>
            <button type="button" className={`${ghostOnWhite} w-full`} onClick={() => set({ items: [...items, newItem()] })}><Icon name="plus" size={18} />항목 더하기</button>
          </section>

        </Slot>
        <Slot n={5}>
          <Card title="대금 나눠 받기" aside={<span className={`text-[13px] font-semibold ${pctSum === 100 ? "text-[#0e7a3e]" : "text-[#d22030]"}`}>합 {pctSum}%</span>}
            note={pctSum === 100 || !stages.length ? "손님께 보내는 견적서에 단계별 비율·금액으로 적혀요." : `비율 합계가 ${pctSum}%예요. 100%로 맞춰 주세요.`}>
            <div className="flex flex-wrap gap-1.5 sm:col-span-2">
              {["30,70", "50,50", "10,40,50", "100"].map((sp) => <button key={sp} type="button" className={smallGhost} onClick={() => setStagePreset(sp)}>{sp === "100" ? "완료 후 일시불" : sp.split(",").map((v, k, a) => `${a.length === 3 ? ["계약", "중도", "잔금"][k] : ["계약", "잔금"][k]} ${v}`).join(" · ")}</button>)}
            </div>
            <datalist id="dl-when">{QUOTE_WHEN.map((x) => <option key={x} value={x} />)}</datalist>
            {stages.map((s, i) => (
              <div key={s.id ?? i} className="grid grid-cols-[minmax(0,1fr)_88px_auto] items-end gap-2 sm:col-span-2">
                <Field k={`${i + 1}단계`}><Text value={s.name} onChange={(v) => set({ stages: stages.map((x, j) => (j === i ? { ...x, name: v } : x)) })} placeholder="예: 계약금" max={20} /></Field>
                <Field k="비율"><Num value={s.pct} onChange={(v) => set({ stages: stages.map((x, j) => (j === i ? { ...x, pct: v } : x)) })} suffix="%" /></Field>
                <button type="button" aria-label={`${s.name || `${i + 1}단계`} 빼기`} onClick={() => set({ stages: stages.filter((_, j) => j !== i) })} className="h-12 rounded-xl px-2 text-[14px] font-semibold text-[#d22030] active:bg-[#ffeeee]">빼기</button>
                <div className="col-span-3 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2"><Field k="받는 때"><Text value={s.when} onChange={(v) => set({ stages: stages.map((x, j) => (j === i ? { ...x, when: v } : x)) })} placeholder="예: 계약 시" max={30} list="dl-when" /></Field>
                  <span className="pb-3 text-[15px] font-semibold tabular-nums text-[#191f28]">{won(sa.amounts[i] ?? 0)}</span></div>
              </div>
            ))}
            {stages.length < 5 && <button type="button" className={`${smallGhost} sm:col-span-2`} onClick={() => set({ stages: [...stages, { id: rid(), name: stages.length === 1 ? "잔금" : "중도금", pct: String(Math.max(0, 100 - pctSum)), when: "" }] })}><Icon name="plus" size={16} />단계 더하기</button>}
          </Card>

          <Card title="포함·제외·비고" note="한 줄에 하나씩 적으면 견적서에 목록으로 나가요.">
            <Field k="포함" wide><Area value={q.include} onChange={(v) => set({ include: v })} placeholder={"예: 폐기물 처리\n보양 작업"} /></Field>
            <Field k="제외" wide><Area value={q.exclude} onChange={(v) => set({ exclude: v })} placeholder="예: 전기 공사" /></Field>
            <Field k="비고" wide><Area value={q.remarks} onChange={(v) => set({ remarks: v })} /></Field>
          </Card>
        </Slot>
        <Slot n={8}>
          <Card title="공급자 정보" note={sup?.canEdit ? "계약서와 같이 써요. 서버에 저장돼요." : "계약서와 같이 써요. 대표만 고칠 수 있어요."}
            aside={sup?.canEdit && bizDraft ? <button type="button" className={smallGhost} disabled={bizSaving} onClick={() => void saveBiz()}>{bizSaving ? "저장 중…" : "공급자 정보 저장"}</button> : undefined}>
            {!sup ? <p className="text-[14px] text-[#8b95a1] sm:col-span-2">공급자 정보를 불러오는 중이에요.</p> : <>
              {BIZ_FIELDS.map(([k, l, ph]) => {
                const v = (bizDraft ?? sup.raw)[k] ?? "";
                return sup.canEdit
                  ? <Field key={k} k={l} wide={k === "addr"}><Text value={v} onChange={(x) => setBizDraft((b) => ({ ...sup.raw, ...(b ?? {}), [k]: x }))} placeholder={ph} max={120} /></Field>
                  : <Field key={k} k={l} wide={k === "addr"}><p className="mt-1.5 min-h-12 rounded-xl bg-[#f9fafb] px-3 py-3 text-[15px] text-[#191f28]">{v || "—"}</p></Field>;
              })}
              <div className="grid gap-2 sm:col-span-2">
                <span className="text-[14px] font-semibold text-[#191f28]">직인</span>
                <div className="flex flex-wrap items-center gap-3">
                  {(bizDraft ?? sup.raw).stamp
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={(bizDraft ?? sup.raw).stamp} alt="직인" className="h-16 w-16 rounded-lg bg-white object-contain ring-1 ring-[#e5e8eb]" />
                    : <span className="grid h-16 w-16 place-items-center rounded-lg bg-[#f9fafb] text-[13px] text-[#8b95a1] ring-1 ring-[#e5e8eb]">없음</span>}
                  {sup.canEdit && <>
                    <label className={`${smallGhost} cursor-pointer`}>직인 사진 올리기<input type="file" accept="image/*" className="sr-only" onChange={(e) => { onStamp(e.target.files?.[0]); e.target.value = ""; }} /></label>
                    {(bizDraft ?? sup.raw).stamp && <button type="button" className={smallGhost} onClick={() => { setBizDraft((b) => ({ ...sup.raw, ...(b ?? {}), stamp: "" })); toast("직인을 지웠어요. ‘공급자 정보 저장’을 눌러야 저장돼요.", "neutral"); }}>직인 지우기</button>}
                  </>}
                </div>
                <p className="text-[12px] text-[#8b95a1]">흰 종이에 찍은 도장 사진이면 돼요. 흰 바탕은 견적서에서 자동으로 비쳐 보여요. 없으면 &lsquo;(인)&rsquo;으로 표시돼요.</p>
                {sup.canEdit && bizDraft && <button type="button" className={`${btn} w-full`} disabled={bizSaving} onClick={() => void saveBiz()}>{bizSaving ? "저장 중…" : "공급자 정보 저장"}</button>}
              </div>
            </>}
          </Card>
        </Slot>
      </>} side={<>
        <Slot n={4}>
          <Card title="금액">
            <div className="grid gap-2 sm:col-span-2">
              <p className="flex justify-between text-[14px] text-[#6b7684]"><span>항목 합</span><span className="tabular-nums">{won(t.sum)}</span></p>
              <Field k="할인">
                <Won value={q.discount} onChange={(v) => set({ discount: v })} placeholder="0" />
              </Field>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" className={smallGhost} onClick={() => set({ discount: "" })}>할인 없음</button>
                <button type="button" className={smallGhost} onClick={() => set({ discount: String(Math.round(t.sum * 0.1)) })}>10% 할인</button>
              </div>
              <Toggle on={Boolean(q.roundDown)} onChange={(v) => set({ roundDown: v })} text="만원 미만 절사" sub="버린 금액은 할인에 더해 적혀요" />
              <div className="grid gap-1.5" role="radiogroup" aria-label="부가세">
                <p className="text-[14px] font-semibold text-[#191f28]">부가세</p>
                {Object.entries(QUOTE_VAT).map(([key, [l, h]]) => {
                  const on = (q.vat || "excl") === key;
                  return <button key={key} type="button" role="radio" aria-checked={on} onClick={() => set({ vat: key })}
                    className={`rounded-xl px-3 py-2.5 text-left ring-1 ${on ? "bg-[#eef6f1] ring-[#23392f]" : "bg-white ring-[#e5e8eb]"}`}>
                    <span className="block text-[14px] font-semibold text-[#191f28]">{on ? "● " : "○ "}{l}</span>
                    <span className="block text-[12px] text-[#6b7684]">{h}</span>
                  </button>;
                })}
              </div>
              <div className="mt-1 rounded-xl bg-[#f2f4f6] p-3">
                <p className="text-[13px] font-semibold text-[#6b7684]">합계금액 · {t.label}</p>
                <p className="text-[24px] font-bold tabular-nums text-[#191f28]">{won(t.total)}</p>
                <p className="text-[13px] text-[#4e5968]">일금 {wonHangul(t.total)}원정</p>
                <button type="button" className={`${smallGhost} mt-2 w-full`} disabled={!pic} onClick={() => setBig(true)}>견적서 그림 보기 · 카톡 보내기</button>
                <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 text-[13px] text-[#6b7684]">
                  {t.disc > 0 && <><dt>할인</dt><dd className="text-right tabular-nums">−{won(t.disc)}</dd></>}
                  {(t.mode === "add" || t.mode === "incl") && <><dt>공급가액</dt><dd className="text-right tabular-nums">{won(t.supply)}</dd><dt>부가세</dt><dd className="text-right tabular-nums">{won(t.vat)}</dd></>}
                  {t.mode === "excl" && t.ref > 0 && <><dt>부가세 포함 시(참고)</dt><dd className="text-right tabular-nums">{won(t.ref)}</dd></>}
                </dl>
              </div>
            </div>
          </Card>

        </Slot>
        <Slot n={6}>
          <Card title="견적 조건">
            <Field k="공사명" wide hint={!q.title?.trim() ? "비우면 견적서에 공사명 없이 나가요" : undefined}><Text value={q.title} onChange={(v) => set({ title: v, titleAuto: !v.trim() })} placeholder={quoteAutoTitle(q)} max={80} /></Field>
            {!q.title?.trim() && <button type="button" className={`${smallGhost} sm:col-span-2`} onClick={() => set({ title: quoteAutoTitle(q), titleAuto: true })}>추천 공사명 넣기: {quoteAutoTitle(q)}</button>}
            <Field k="견적번호" hint={q.no ? undefined : "비우면 저장할 때 새 번호(DD-날짜-순번)가 붙어요"}><Text value={q.no} onChange={(v) => set({ no: v })} placeholder="저장할 때 정해져요" max={30} /></Field>
            <Field k="견적일"><Text type="date" value={q.date} onChange={(v) => set({ date: v })} /></Field>
            <Field k="견적 유효기간" hint={quoteValidity(q.date || todayIso(), q.validDays) || undefined}>
              <select aria-label="견적 유효기간" className="mt-1.5 block h-12 w-full rounded-xl border border-[#e5e8eb] bg-white px-3 text-base" value={q.validDays ?? ""} onChange={(e) => set({ validDays: e.target.value })}>
                {[["7", "견적일부터 7일"], ["14", "견적일부터 14일"], ["30", "견적일부터 30일"], ...(q.validDays && !["7", "14", "30", "0", ""].includes(q.validDays) ? [[q.validDays, `견적일부터 ${q.validDays}일`]] : []), ["0", "표시 안 함"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Field>
            <Field k="증빙" wide>
              <Pick labelText="증빙" value={q.proof ?? ""} onChange={(k) => set({ proof: k })} items={[...Object.entries(PROOF).map(([key, l]) => ({ key, label: l })), ...(q.proof && !PROOF[q.proof] ? [{ key: q.proof, label: q.proof }] : [])]} />
            </Field>
            {(q.proof === "tax" || q.proof === "cash") && <Field k="발행 시점" wide>
              <Pick labelText="발행 시점" value={q.proofWhen ?? ""} onChange={(k) => set({ proofWhen: k })} items={[...Object.entries(PROOF_WHEN).map(([key, l]) => ({ key, label: l })), ...(q.proofWhen && !PROOF_WHEN[q.proofWhen] ? [{ key: q.proofWhen, label: q.proofWhen }] : [])]} />
            </Field>}
            {proofAlert(q) && <div className="sm:col-span-2"><Notice tone="warn">{proofAlert(q)}</Notice></div>}
            <Field k="입금 계좌" wide hint="새 견적서는 비워 두면 사장님 설정 계좌가 들어가요"><Text value={q.account} onChange={(v) => set({ account: v })} placeholder="예: ○○은행 000-0000-0000 다다철거" max={80} /></Field>
          </Card>
        </Slot>
        <Slot n={7}>
          <section className="grid gap-2 rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(17,24,39,0.05)]">
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-[#191f28]">견적서 그림</h2>
              {dirty && sync.k !== "wait" && <span className="text-[12px] text-[#a35c00]">저장 전 내용</span>}
            </div>
            {picErr ? <p className="text-[13px] text-[#d22030]">그림을 그리지 못했어요. 내용을 조금 고치면 다시 그려요.</p>
              : !pic ? <p className="text-[13px] text-[#8b95a1]">견적서를 그리는 중…</p>
              // eslint-disable-next-line @next/next/no-img-element
              : <button type="button" onClick={() => setBig(true)} aria-label="견적서 그림 크게 보기" className="block max-h-[420px] overflow-hidden rounded-lg ring-1 ring-[#e5e8eb]"><img src={pic.url} alt="견적서 그림" className="w-full" /></button>}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className={`${btn} col-span-2`} disabled={!pic} onClick={() => void sharePic()}>카톡으로 보내기</button>
              <button type="button" className={ghostOnWhite} disabled={!pic} onClick={savePic}>이미지 저장</button>
              <button type="button" className={ghostOnWhite} disabled={!pic} onClick={() => void copyPic()}>이미지 복사 (PC 카톡용)</button>
            </div>

            {meta?.canEditContract && <button type="button" className={ghostOnWhite} disabled={saving || q.sample} onClick={() => void save("contract")}>{dirty || !curId ? "저장하고 " : ""}이 견적으로 계약서 만들기</button>}
            {meta?.canApprove && !approved && <button type="button" className={ghostOnWhite} disabled={saving || q.sample || !meta.hasSig} onClick={() => void save("approve")}>{dirty || !curId ? "저장하고 " : ""}대표 승인 · 서명 넣기</button>}
            {meta?.canApprove && !meta.hasSig && !approved && <p className="text-[12px] text-[#a35c00]">사장님 서명이 아직 없어 승인할 수 없어요. 계약서 앱 설정에서 서명을 한 번 그려 두세요.</p>}
          </section>
        </Slot>
      </>} />

      <SaveBar left={won(t.total)}
        sub={sync.k === "wait" ? "저장 중…" : sync.k === "err" ? "저장 실패 · 인터넷 연결을 확인해 주세요" : sync.k === "stop" ? "다른 곳에서 고쳐 자동 저장을 멈췄어요"
          : dirty ? (q.sample ? "예시 견적은 저장하지 않아요" : draft ? "남은 내용을 이어 쓸지 골라 주세요" : meaningful(q) ? "곧 자동 저장돼요" : "손님·현장·항목을 적으면 자동 저장돼요")
          : sync.k === "ok" && sync.at ? `자동 저장됨 ${new Date(sync.at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })} · ${t.label}` : `${t.label} · 항목 ${t.rows.length}개`}
        onSave={() => void save()} saving={saving} label={curId ? "다 썼어요" : "견적서 만들기"} />

      <Sheet open={catOpen === "tpl"} title={`${SITE_TYPE[type] ?? "현장"} 철거 종류로 채우기`} onClose={() => setCatOpen(null)}>
        <div className="grid gap-2">
          {(CAT_TYPES[type]?.tpls ?? []).map((t) => (
            <button key={t.id} type="button" onClick={() => void applyTpl(t.id)} className="rounded-2xl bg-white px-4 py-3 text-left ring-1 ring-[#e5e8eb] active:bg-[#f9fafb]">
              <span className="block text-[15px] font-semibold text-[#191f28]">{t.label}</span>
              <span className="block text-[13px] text-[#6b7684]">{t.items.map(([k]) => findCat(type, k)?.[1].replace(/ 철거$/, "")).filter((v, i, a) => v && a.indexOf(v) === i).join(" · ")}</span>
            </button>
          ))}
          <p className="text-[12px] text-[#8b95a1]">누르면 항목·수량이 기본값으로 채워져요{curOpt ? `(${curOpt.name} 단가로)` : ""}. &lsquo;면적 따라감&rsquo; 항목은 면적을 바꾸면 수량이 같이 바뀌어요.</p>
        </div>
      </Sheet>
      <Sheet open={catOpen === "cat"} title={`단가표에서 고르기${curOpt ? ` · ${curOpt.name} 기준` : ""}`} onClose={() => setCatOpen(null)}>
        <div className="grid gap-3">
          <SearchBox value={cq} onChange={setCq} placeholder="품목 이름으로 찾기" label="찾기" />
          {catalogFor(type).map((g) => {
            const rows = g.items.filter((r) => !cq.trim() || r[1].includes(cq.trim()) || r[2].includes(cq.trim()));
            if (!rows.length) return null;
            return (
              <section key={g.label} className="grid gap-1.5">
                <h3 className="px-1 text-[13px] font-semibold text-[#6b7684]">{g.label}</h3>
                <ul className="grid divide-y divide-[#f2f4f6] rounded-2xl bg-white ring-1 ring-[#e5e8eb]">
                  {rows.map((r) => {
                    const pr = priceFor(curRule, r);
                    const own = pr !== r[4];
                    return (
                      <li key={r[0]}>
                        <button type="button" onClick={() => addCat(r)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-[#f9fafb]">
                          <span className="min-w-0"><span className="block truncate text-[15px] font-medium text-[#191f28]">{r[1]}</span>{r[2] && <span className="block truncate text-[13px] text-[#8b95a1]">{r[2]}</span>}</span>
                          <span className="shrink-0 text-right">
                            <span className={`block text-[14px] font-semibold tabular-nums ${own ? "text-[#23392f]" : "text-[#191f28]"}`}>{pr === null ? "직접 입력" : `${won(pr)}/${r[3]}`}</span>
                            {own && r[4] !== null && <span className="block text-[12px] text-[#8b95a1] line-through">{won(r[4])}</span>}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
          <p className="text-[12px] text-[#8b95a1]">다다철거 단가표({CAT_UPDATED}, 부가세 별도) 기준이에요.{curOpt ? " 초록 글씨는 이 업체 단가예요." : ""} &lsquo;직접 입력&rsquo;은 현장 협의 항목이에요.</p>
        </div>
      </Sheet>
      <Sheet open={picker} title="지난 견적서에서 고르기" onClose={() => setPicker(false)}>
        <div className="grid gap-3">
          <SearchBox value={pq} onChange={setPq} placeholder="항목 이름으로 찾기" label="찾기" />
          <ul className="grid divide-y divide-[#f2f4f6] rounded-2xl bg-white ring-1 ring-[#e5e8eb]">
            {past.slice(0, 40).map((p, i) => (
              <li key={`${p.name}-${p.unit}-${i}`}>
                <button type="button" onClick={() => addFromPast(p)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-[#f9fafb]">
                  <span className="min-w-0"><span className="block truncate text-[15px] font-medium text-[#191f28]">{p.name}</span><span className="block truncate text-[13px] text-[#8b95a1]">{[p.spec, p.unit, `${p.uses}번 씀`].filter(Boolean).join(" · ")}</span></span>
                  <span className="shrink-0 text-[14px] font-semibold tabular-nums text-[#191f28]">{num(p.price) ? won(num(p.price)) : ""}</span>
                </button>
              </li>
            ))}
            {!past.length && <li className="px-4 py-4 text-[14px] text-[#8b95a1]">찾는 항목이 없어요.</li>}
          </ul>
          <p className="text-[12px] text-[#8b95a1]">최근 견적서 100장에서 같은 이름·단위끼리 묶어 가장 최근 단가를 보여 줘요.</p>
        </div>
      </Sheet>
      <DocOverlay open={big} title="견적서 그림" onClose={() => setBig(false)}>
        {pic ? (
          <div className="grid gap-3">
            <div className="grid grid-cols-3 gap-2 print:hidden">
              <button type="button" onClick={() => void sharePic()} className={`${btn} w-full`}>카톡으로 보내기</button>
              <button type="button" onClick={savePic} className={`${ghostOnWhite} w-full`}>이미지 저장</button>
              <button type="button" onClick={() => void copyPic()} className={`${ghostOnWhite} w-full`}>이미지 복사</button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pic.url} alt="견적서 그림" className="w-full rounded-xl bg-white shadow-[0_1px_3px_rgba(17,24,39,0.08)]" />
          </div>
        ) : <Skeleton rows={8} />}
      </DocOverlay>
    </Page>
  );
}
