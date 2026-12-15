"use client";

// 견적서 쓰기·고치기. 계약서 앱 견적서 도구와 같은 표(quotes)에 같은 모양으로 저장한다(db/docs_v2.sql oa_doc_quote_save).
// 처음 값·합계 식·부가세 4가지·공사명 추천은 견적서 도구(quote.js blankQuote·compute·setType·autoTitle)를 그대로 옮겼다.
// 화면에 없는 칸(견적서 도구만 쓰는 칸)은 서버가 원래 값을 그대로 둔다.
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CLIENT_KIND, PROOF, PROOF_WHEN, QUOTE_REMARKS, QUOTE_TYPE_DEFAULTS, QUOTE_UNITS, QUOTE_VAT, SITE_TYPE, num, pctTotal, quoteAutoTitle, quoteSum, won, type DocMeta, type QuoteBody, type QuoteDetail, type QuoteItem } from "@/lib/docsShared";
import { ask, ErrorState, DetailLayout, ghostOnWhite, Slot, Icon, Notice, Page, PageHead, Sheet, Skeleton, smallGhost, toast, SearchBox } from "../../ds";
import { Area, Card, Field, linkLeadDoc, Num, Pick, rid, SaveBar, Text, Toggle, useBase, useLeadParam, useLeaveGuard, withAs, Won } from "../form";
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

export default function QuoteEditor({ id }: { id?: string }) {
  const router = useRouter();
  const base = useBase();
  const [meta, setMeta] = useState<DocMeta | null>(null);
  // 새 견적서: 빈 견적서 하나를 만들어 처음 값으로 같이 쓴다(따로 만들면 항목 번호가 달라 손대지 않아도 '안 저장됨'으로 잡힘)
  const [first] = useState<QuoteBody | null>(() => (id ? null : blank()));
  const [q, setQ] = useState<QuoteBody | null>(first);
  const [orig, setOrig] = useState<string>(first ? JSON.stringify(first) : "");
  const [approved, setApproved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ver, setVer] = useState<number | undefined>(undefined); // 열 때의 updated: 그사이 다른 곳에서 고쳤으면 저장을 막는다
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState(false);
  const [pq, setPq] = useState("");
  // 단가표·철거 종류 고르기, 업체별 견적 기준
  const [catOpen, setCatOpen] = useState<"cat" | "tpl" | null>(null);
  const [cq, setCq] = useState("");
  const [partners, setPartners] = useState<PartnerQuoteOption[] | null>(null);
  const lead = useLeadParam();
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
        setVer(typeof (body as QuoteDetail).updated === "number" ? (body as QuoteDetail).updated : undefined);
        const qq: QuoteBody = { ...(d.quote ?? {}) };
        delete qq.approval;
        if (!qq.items?.length) qq.items = [newItem()];
        qq.items = qq.items.map((it) => ({ ...it, id: it.id || rid() }));
        setApproved(Boolean(d.quote?.approval));
        setQ(qq); setOrig(JSON.stringify(qq));
      })
      .catch(() => setErr("견적서를 불러오지 못했어요. 인터넷 연결을 확인해 주세요."));
  }, [id]);

  const dirty = q !== null && JSON.stringify(q) !== orig;
  useLeaveGuard(dirty);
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
  const setItem = (i: number, p: Partial<QuoteItem>) => setQ((x) => (x ? followPartnerDiscount({ ...x, items: (x.items ?? []).map((it, j) => (j === i ? { ...it, ...p } : it)) }) : x));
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
    setQ((x) => (x ? followPartnerDiscount({ ...x, area: v, items: (x.items ?? []).map((it) => (it.areaLink ? { ...it, qty: v } : it)) }) : x));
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

  async function save() {
    if (!q) return;
    const problems: string[] = [];
    if (!q.customer?.trim()) problems.push("손님 이름(상호)");
    if (!q.site?.trim()) problems.push("현장 주소");
    if (!items.some((it) => it.name?.trim() && num(it.price) > 0)) problems.push("금액 있는 항목 하나 이상");
    if (problems.length) { toast(`${problems.join(", ")}을 적어 주세요.`, "danger"); return; }
    if (stages.length && pctSum !== 100 && !(await ask({ title: "대금 비율 합이 100%가 아니에요", text: `지금 ${pctSum}%예요. 그래도 저장할까요?`, ok: "그래도 저장" }))) return;
    if (approved && !(await ask({ title: "대표 승인이 풀릴 수 있어요", text: "내용이 바뀌면 대표 승인이 풀려요. 저장한 뒤 다시 승인해 주세요.", ok: "저장" }))) return;
    const body: QuoteBody = {
      ...q,
      items: items.filter((it) => it.name?.trim() || num(it.price)),
      title: q.title?.trim() ?? "",
      titleAuto: !q.title?.trim(),
    };
    setSaving(true);
    try {
      const r = await fetch(`/api/admin/docs/q/${id ?? "new"}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ quote: body, ver }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (j.code === "CHANGED") {
          if (await ask({ title: "다른 곳에서 먼저 고쳤어요", text: "이 화면을 연 뒤 계약서 앱이나 다른 사람이 이 견적서를 고쳤어요. 덮어쓰지 않으려고 저장하지 않았어요. 새로 불러오면 바뀐 내용이 보이고, 여기서 쓴 내용은 사라져요.", ok: "새로 불러오기" })) window.location.reload();
          return;
        }
        toast(j.error ?? "저장하지 못했어요.", "danger"); return;
      }
      setOrig(JSON.stringify(q));
      // 상담에서 쓴 견적서는 그 상담에 이어 둔다(상담 화면 '진행'에 견적서·금액이 보임)
      const linked = lead ? await linkLeadDoc(lead, { kind: "quote", id: j.id, no: j.no ?? "", total: typeof j.total === "number" ? j.total : undefined }) : false;
      toast(j.approvalCleared ? "저장했어요. 내용이 바뀌어 대표 승인이 풀렸어요." : id ? "저장했어요." : `견적서 ${j.no ?? ""}를 만들었어요.${linked ? " 상담에도 이어 뒀어요." : ""}`);
      router.push(withAs(`${base}/docs/q/${j.id}${lead ? `?lead=${lead}` : ""}`));
    } finally { setSaving(false); }
  }

  const past = (meta?.quoteItems ?? []).filter((p) => !pq.trim() || p.name.includes(pq.trim()) || (p.spec ?? "").includes(pq.trim()));

  return (
    <Page wide>
      {head}
      {approved && <Notice tone="warn">대표 승인된 견적서예요. 내용을 바꿔 저장하면 승인이 풀려요.</Notice>}
      {from && !id && <Notice><span className="whitespace-pre-line">{from.area} 상담에서 손님 정보를 채웠어요. 저장하면 그 상담에 이 견적서가 이어져요.{from.summary ? `\n손님이 홈페이지에서 계산한 내용${from.total ? `(예상 ${Math.round(from.total / 10000).toLocaleString("ko-KR")}만 원)` : ""}: ${from.summary.split("\n").map((x) => x.replace(/^\s*[-•·]\s*/, "").trim()).filter(Boolean).join(" · ")}` : ""}{from.memo ? `\n손님 메모: ${from.memo}` : ""}</span></Notice>}

      <DetailLayout main={<>
        <Slot n={1}>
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
              <Field k="업종"><Text value={q.bizKind} onChange={(v) => set({ bizKind: v })} placeholder="예: 음식점" max={40} /></Field>
              {pii && <Field k="이메일" hint="세금계산서 받을 곳"><Text value={q.custEmail} onChange={(v) => set({ custEmail: v })} type="email" inputMode="email" max={80} /></Field>}
            </>}
          </Card>

          <Card title="현장">
            <Field k="주소" wide><Text value={q.site} onChange={(v) => set({ site: v })} placeholder="예: 화성시 동탄 ○○아파트 101동" max={120} /></Field>
            <Field k="유형" wide>
              <Pick labelText="현장 유형" value={q.siteType ?? ""} onChange={setType}
                items={[...Object.entries(SITE_TYPE).map(([key, l]) => ({ key, label: l })), ...(q.siteType && !SITE_TYPE[q.siteType] ? [{ key: q.siteType, label: q.siteType }] : [])]} />
            </Field>
            <Field k="면적"><Num value={q.area} onChange={setArea} suffix="평" placeholder="0" /></Field>
            <Field k="층"><Text value={q.floor} onChange={(v) => set({ floor: v })} placeholder="예: 12층" max={20} /></Field>
            <Field k="엘리베이터"><Text value={q.elevator} onChange={(v) => set({ elevator: v })} placeholder="예: 있음" max={40} /></Field>
            <Field k="주차"><Text value={q.parking} onChange={(v) => set({ parking: v })} placeholder="예: 1톤 가능" max={40} /></Field>
            <Field k="작업 시간"><Text value={q.workTime} onChange={(v) => set({ workTime: v })} placeholder="예: 09:00~17:00" max={40} /></Field>
            <Field k="일정"><Text value={q.schedule} onChange={(v) => set({ schedule: v })} placeholder="예: 1월 둘째 주, 2일" max={60} /></Field>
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
                      <Field k="항목"><Text value={it.name} onChange={(v) => setItem(i, { name: v })} placeholder="예: 주방 철거" max={80} /></Field>
                      <Field k="규격·설명"><Text value={it.spec} onChange={(v) => setItem(i, { spec: v })} placeholder="예: 상하부장 포함" max={120} /></Field>
                    </div>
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
            note="손님께 보내는 견적서에 단계별 비율로 적혀요.">
            {stages.map((s, i) => (
              <div key={s.id ?? i} className="grid grid-cols-[minmax(0,1fr)_88px_auto] items-end gap-2 sm:col-span-2">
                <Field k={`${i + 1}단계`}><Text value={s.name} onChange={(v) => set({ stages: stages.map((x, j) => (j === i ? { ...x, name: v } : x)) })} placeholder="예: 계약금" max={20} /></Field>
                <Field k="비율"><Num value={s.pct} onChange={(v) => set({ stages: stages.map((x, j) => (j === i ? { ...x, pct: v } : x)) })} suffix="%" /></Field>
                <button type="button" aria-label={`${s.name || `${i + 1}단계`} 빼기`} onClick={() => set({ stages: stages.filter((_, j) => j !== i) })} className="h-12 rounded-xl px-2 text-[14px] font-semibold text-[#d22030] active:bg-[#ffeeee]">빼기</button>
                <div className="col-span-3"><Field k="받는 때"><Text value={s.when} onChange={(v) => set({ stages: stages.map((x, j) => (j === i ? { ...x, when: v } : x)) })} placeholder="예: 계약 시" max={30} /></Field></div>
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
            <Field k="견적일"><Text type="date" value={q.date} onChange={(v) => set({ date: v })} /></Field>
            <Field k="유효 기간" hint="비우면 적지 않아요"><Num value={q.validDays === "0" ? "" : q.validDays} onChange={(v) => set({ validDays: v })} suffix="일" /></Field>
            <Field k="증빙" wide>
              <Pick labelText="증빙" value={q.proof ?? ""} onChange={(k) => set({ proof: k })} items={[...Object.entries(PROOF).map(([key, l]) => ({ key, label: l })), ...(q.proof && !PROOF[q.proof] ? [{ key: q.proof, label: q.proof }] : [])]} />
            </Field>
            <Field k="증빙 끊는 때" wide>
              <Pick labelText="증빙 끊는 때" value={q.proofWhen ?? ""} onChange={(k) => set({ proofWhen: k })} items={[...Object.entries(PROOF_WHEN).map(([key, l]) => ({ key, label: l })), ...(q.proofWhen && !PROOF_WHEN[q.proofWhen] ? [{ key: q.proofWhen, label: q.proofWhen }] : [])]} />
            </Field>
            <Field k="입금 계좌" wide hint="새 견적서는 비워 두면 사장님 설정 계좌가 들어가요"><Text value={q.account} onChange={(v) => set({ account: v })} placeholder="예: ○○은행 000-0000-0000 다다철거" max={80} /></Field>
          </Card>
        </Slot>
      </>} />

      <SaveBar left={won(t.total)} sub={id && dirty ? "저장하지 않은 변경이 있어요" : `${t.label} · 항목 ${t.rows.length}개`} onSave={() => void save()} saving={saving} disabled={!dirty && Boolean(id)} label={id ? "저장" : "견적서 만들기"} />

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
    </Page>
  );
}
