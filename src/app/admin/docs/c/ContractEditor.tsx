"use client";

// 계약서 쓰기·고치기(작성 중 계약서만). 계약서 앱과 같은 표(contracts)에 같은 모양으로 저장한다(db/docs_v2.sql oa_doc_contract_save).
// 칸·이름·계산은 계약서 앱 입력 화면(op.js s1·s2)과 같다: 항목은 수량 × 단가, 부가세 별도·포함·미적용, 대금 비율, 계약 조건, 특약, 착공 전 현장 확인표.
// - 서명 끝난 계약서는 고치지 않는다(바뀐 내용은 계약서 앱의 변경 계약으로).
// - 설비 계약서(kind plumb)는 업체 정보·하도급 칸이 있어 계약서 앱에서 고친다.
// - 공급자(다다철거 정보)는 서명 요청 때 사장님 설정에서 채운다(계약서 앱과 같음).
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CHECK_ITEMS, CLIENT_KIND, CONTRACT_SITE_TYPES, CONTRACT_VAT, ITEM_WASTE, PAY_PRESETS, QUOTE_UNITS, VAT_LABEL, WASTE, contractCalc, contractFromQuote, contractMissing, contractPrefill, num, payPresetLabel, pctTotal, won, type ContractData, type ContractDetail, type ContractItem, type DocMeta, type LeadForDoc, type QuoteDetail } from "@/lib/docsShared";
import { ask, ErrorState, DetailLayout, ghostOnWhite, Slot, Icon, Notice, Page, PageHead, Sheet, Skeleton, smallGhost, toast } from "../../ds";
import { Area, Card, Field, jumpTo, Num, Pick, SaveBar, Text, Toggle, useBase, useLeaveGuard, withAs, Won, linkLeadDoc } from "../form";

type Editable = Pick<ContractData, "title" | "date" | "client" | "site" | "work" | "items" | "vat" | "discount" | "pay" | "waste" | "wasteNote" | "keep" | "special" | "check" | "staff" | "schedMemo"
  | "late" | "delay" | "cancel" | "confirmDays" | "defectM" | "noticeDays" | "tol"> & { quoteId?: string; quoteNo?: string };
const KEYS: (keyof Editable)[] = ["title", "date", "client", "site", "work", "items", "vat", "discount", "pay", "waste", "wasteNote", "keep", "special", "check", "staff", "schedMemo",
  "late", "delay", "cancel", "confirmDays", "defectM", "noticeDays", "tol", "quoteId", "quoteNo"];
const pick = (d: ContractData & { quoteId?: string; quoteNo?: string }): Editable => Object.fromEntries(KEYS.filter((k) => k in d).map((k) => [k, (d as Record<string, unknown>)[k]])) as Editable;

export default function ContractEditor({ id }: { id?: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const base = useBase();
  const fromQuote = id ? null : sp.get("quote");
  // 계약서 앱 '이 내용으로 새 계약서'(dupC): 다른 계약서 내용을 복사해 새로(제목·받은 돈·완료·서명은 빼고)
  const fromCopy = id || fromQuote ? null : (sp.get("copy") ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40) || null;
  // 상담에서 이어 온 계약서면 저장할 때 그 상담에 이어 둔다
  const lead = (sp.get("lead") ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  const lq = lead ? `lead=${lead}` : "";
  const [meta, setMeta] = useState<DocMeta | null>(null);
  const [c, setC] = useState<Editable | null>(null);
  const [, setFull] = useState<ContractData | null>(null);
  const [orig, setOrig] = useState("");
  const [status, setStatus] = useState("draft");
  const [hasReq, setHasReq] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ver, setVer] = useState<number | undefined>(undefined); // 열 때의 updated: 그사이 다른 곳에서 고쳤으면 저장을 막는다
  const [saving, setSaving] = useState(false);
  const [presets, setPresets] = useState(false);
  const [kind, setKind] = useState("demo");
  // 업체 일 상담에서 견적서 없이 바로 계약서를 쓰면 업체 정산에 안 이어져서 알려 줌
  const [leadPartner, setLeadPartner] = useState("");

  // 계약서 화면의 'OO 채우기'로 왔으면(#sec-…) 그 칸으로 바로
  const ready = c !== null;
  useEffect(() => {
    if (!ready) return;
    const m = /^#sec-([a-z]+)$/.exec(window.location.hash);
    if (m) jumpTo(m[1]);
  }, [ready]);
  useEffect(() => {
    let m: DocMeta | null = null;
    const start = (e: Editable, f: ContractData | null) => { setC(e); setFull(f); setOrig(JSON.stringify(e)); };
    fetch("/api/admin/docs/meta", { cache: "no-store" }).then((r) => r.json()).then((x: DocMeta) => { m = x; setMeta(x); })
      .catch(() => undefined)
      .finally(() => {
        // 계약서 앱 newContract()와 같은 처음 값(조건 숫자는 저장할 때 서버가 같은 값으로 채움)
        const dep = m?.defaults.dep ?? 30;
        const blank: Editable = {
          title: "", client: { kind: "person", name: "", birth: "", bizname: "", bizno: "", phone: "", addr: "" },
          site: { addr: "", type: "아파트", typeEtc: "", m2: "", py: "", year: "" }, work: { name: "", start: "", end: "", tFrom: m?.defaults.tFrom ?? "09:00", tTo: m?.defaults.tTo ?? "17:00" },
          items: [], keep: "", vat: "excl", waste: "sep", wasteNote: "", discount: 0, pay: { dep, mid: 0, bal: 100 - dep, midWhen: "", balDays: 0 },
          late: m?.defaults.late ?? 6, delay: m?.defaults.delay ?? 0.5, cancel: { days: 3, before: 5, after: 10, refund: 7 }, confirmDays: 3, defectM: 1, noticeDays: 7, tol: 5,
          special: ["", "", ""], check: { mgmt: false, elev: false, wall: false, year: false, photo: false, util: false, keep: false, waste: "", breaker: false, license: false },
        };
        if (id) {
          fetch(`/api/admin/docs/c/${id}`, { cache: "no-store" })
            .then(async (x) => ({ ok: x.ok, body: await x.json().catch(() => null) }))
            .then(({ ok, body }) => {
              if (!ok || !body) { setErr(body?.error ?? "계약서를 불러오지 못했어요."); return; }
              const r = body as ContractDetail;
              setVer(typeof r.updated === "number" ? r.updated : undefined);
              setStatus(r.status);
              setKind(r.data.kind ?? "demo");
              setHasReq(r.requests.some((x) => x.status === "pending"));
              start({ ...blank, ...pick(r.data) }, r.data);
            })
            .catch(() => setErr("계약서를 불러오지 못했어요. 인터넷 연결을 확인해 주세요."));
        } else if (fromCopy) {
          fetch(`/api/admin/docs/c/${fromCopy}`, { cache: "no-store" })
            .then(async (x) => ({ ok: x.ok, body: await x.json().catch(() => null) }))
            .then(({ ok, body }) => {
              if (!ok || !body) { setErr(body?.error ?? "복사할 계약서를 불러오지 못했어요."); return; }
              const src = pick((body as ContractDetail).data) as Record<string, unknown>;
              // 고를 수 있는 칸만 복사. 제목·견적서 연결은 빼고, 날짜는 새 계약서 처음 값
              for (const k of ["title", "quoteId", "quoteNo", "date", "schedMemo"]) delete src[k];
              start({ ...blank, ...(src as Editable) }, null);
              toast("복사했어요. 손님 정보와 공사 기간을 확인해 주세요.", "neutral");
            })
            .catch(() => setErr("복사할 계약서를 불러오지 못했어요. 인터넷 연결을 확인해 주세요."));
        } else {
          // 새 계약서: 견적서 내용 → 비어 있는 칸만 상담 내용(손님 이름·전화·지역·평수·유형). 상담을 못 읽어도 견적서만으로 시작
          const leadP: Promise<(LeadForDoc & { partner?: { id?: string; name?: string } | null }) | null> = lead
            ? fetch(`/api/admin/leads/${lead}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null);
          const quoteP: Promise<{ ok: boolean; body: unknown } | null> = fromQuote
            ? fetch(`/api/admin/docs/q/${fromQuote}`, { cache: "no-store" }).then(async (x) => ({ ok: x.ok, body: await x.json().catch(() => null) })).catch(() => ({ ok: false, body: null })) : Promise.resolve(null);
          Promise.all([leadP, quoteP]).then(([l, qr]) => {
            if (qr && (!qr.ok || !qr.body)) { setErr((qr.body as { error?: string } | null)?.error ?? "견적서를 불러오지 못했어요."); return; }
            const fq = qr && fromQuote ? contractFromQuote(fromQuote, (qr.body as QuoteDetail).data) : null;
            const lf: LeadForDoc | null = l ? { name: l.name, phone: l.phone, area: l.area, piiHidden: l.piiHidden, quote: l.quote } : null;
            start(pick(contractPrefill(blank, fq, lf)), null);
            if (l?.partner?.name && !fq) setLeadPartner(String(l.partner.name));
            if (fq) toast(`견적서 ${fq.quoteNo} 내용으로 채웠어요${lf ? "(빈 칸은 상담 내용)" : ""}. 공사 기간·고객 정보를 확인하세요.`, "neutral");
            else if (lf) toast("상담 내용으로 손님·현장을 채웠어요. 항목·금액을 넣어 주세요.", "neutral");
          });
        }
      });
  }, [id, fromQuote, fromCopy, lead]);

  const dirty = c !== null && JSON.stringify(c) !== orig;
  useLeaveGuard(dirty && Boolean(id));
  const k = useMemo(() => contractCalc((c ?? {}) as ContractData), [c]);
  const amount = k.total;
  const back = id ? { href: withAs(`/admin/docs/c/${id}${lq ? `?${lq}` : ""}`), label: "계약서" } : fromQuote ? { href: withAs(`/admin/docs/q/${fromQuote}${lq ? `?${lq}` : ""}`), label: "견적서" } : lead ? { href: withAs(`/admin/leads/${lead}`), label: "상담" } : { href: withAs("/admin/docs"), label: "계약·견적" };
  const head = <PageHead section="contract" back={back} title={id ? "계약서 고치기" : "새 계약서"} sub={fromQuote ? "견적서 내용으로 채웠어요. 확인하고 고쳐 주세요." : lead && !id ? "상담 내용으로 손님·현장을 채웠어요. 확인하고 고쳐 주세요." : undefined} />;

  if (err) return <Page>{head}<ErrorState text={err} onRetry={() => location.reload()} back={back} /></Page>;
  if (!c) return <Page>{head}<Skeleton rows={6} /></Page>;
  if (meta && !meta.canEditContract) return <Page>{head}<Notice tone="warn">계약서를 쓰고 고칠 권한이 없어요. 사장님이나 실장이 할 수 있어요.</Notice></Page>;
  if (kind === "plumb") return <Page>{head}<Notice tone="warn">설비 계약서는 업체 정보·하도급 칸이 있어 계약서 앱에서 고쳐요.</Notice></Page>;
  if (status === "signed") return <Page>{head}<Notice tone="warn">서명이 끝난 계약서는 여기서 고치지 않아요. 바뀐 내용은 계약서 앱의 변경 계약으로 손님 서명을 받아요.</Notice></Page>;

  const set = (p: Partial<Editable>) => setC((x) => (x ? { ...x, ...p } : x));
  const items = c.items ?? [];
  const setItem = (i: number, p: Partial<ContractItem>) => set({ items: items.map((it, j) => (j === i ? { ...it, ...p } : it)) });
  const client = c.client ?? {};
  const biz = client.kind === "biz";
  const pay = c.pay ?? {};
  const pctSum = pctTotal([pay.dep, pay.mid, pay.bal]);
  const pii = meta ? meta.pii : true;
  const crew = meta?.crew ?? [];
  const staff = c.staff ?? [];
  const special = c.special ?? [];
  const typeKnown = !c.site?.type || CONTRACT_SITE_TYPES.includes(c.site.type);
  const cancel = c.cancel ?? {};
  const miss = contractMissing(c as ContractData);
  // 계약서 앱 preset: 평 단위면 현장 평수를 수량으로
  const addItem = (p: { name?: string; desc?: string; unit?: string; price?: number; waste?: string }) => set({ items: [...items, { name: p.name ?? "", desc: p.desc ?? "", unit: p.unit ?? "식", price: num(p.price), waste: p.waste ?? "", qty: p.unit === "평" && c.site?.py ? String(c.site.py) : "1" }] });

  async function removeItem(i: number) {
    const it = items[i];
    if ((it.name || it.price) && !(await ask({ title: `'${it.name || `항목 ${i + 1}`}'을 뺄까요?`, ok: "빼기", danger: true }))) return;
    set({ items: items.filter((_, j) => j !== i) });
  }

  async function save() {
    if (!c) return;
    if (c.work?.start && c.work?.end && c.work.end < c.work.start) { toast("공사 끝날이 시작일보다 빨라요.", "danger"); return; }
    if (hasReq && !(await ask({ title: "보낸 서명 링크가 취소돼요", text: "손님께 보낸 서명 링크는 지금 내용과 달라져서 쓸 수 없게 돼요. 저장한 뒤 서명 요청 링크를 다시 만들어 보내 주세요.", ok: "저장", danger: true }))) return;
    // 작성 중 계약서는 비어 있는 칸이 있어도 저장돼요(계약서 앱과 같음). 빈 항목 줄만 뺌
    const body: Editable = { ...c, items: items.filter((it) => it.name?.trim() || num(it.price) || it.desc?.trim()) };
    if (!pii && body.client) { const { phone: _p, birth: _b, bizno: _z, ...rest } = body.client; void _p; void _b; void _z; body.client = rest; }
    setSaving(true);
    try {
      const r = await fetch(`/api/admin/docs/c/${id ?? "new"}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: body, ver }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        if (j.code === "CHANGED") {
          if (await ask({ title: "다른 곳에서 먼저 고쳤어요", text: "이 화면을 연 뒤 계약서 앱이나 다른 사람이 이 계약서를 고쳤어요. 덮어쓰지 않으려고 저장하지 않았어요. 새로 불러오면 바뀐 내용이 보이고, 여기서 쓴 내용은 사라져요.", ok: "새로 불러오기" })) window.location.reload();
          return;
        }
        toast(j.error ?? "저장하지 못했어요.", "danger"); return;
      }
      setOrig(JSON.stringify(c));
      const linked = lead && !id ? await linkLeadDoc(lead, { kind: "contract", id: j.id, no: j.no ?? "" }) : false;
      toast(j.voided ? "저장했어요. 보낸 서명 링크는 취소됐어요." : id ? "저장했어요." : `계약서 ${j.no ?? ""}를 만들었어요.${linked ? " 상담에도 이어 뒀어요." : ""}${j.partnerLinked?.name ? ` ${j.partnerLinked.name} 일감으로 정산에 이어 뒀어요.` : ""}`);
      router.push(withAs(`${base}/docs/c/${j.id}${lq ? `?${lq}` : ""}`));
    } finally { setSaving(false); }
  }

  return (
    <Page wide>
      {head}
      {leadPartner && <Notice tone="warn">{leadPartner} 일로 들어온 상담이에요. 견적서 없이 쓴 계약서는 업체 월 정산에 자동으로 안 들어가요. 정산에 넣으려면 <a href={withAs(`/admin/docs/q/new?lead=${lead}`)} className="font-semibold underline underline-offset-2">견적서를 먼저 써</a> 주세요.</Notice>}
      {hasReq && <Notice tone="warn">손님께 서명 링크를 보낸 계약서예요. 고쳐서 저장하면 그 링크는 취소되고, 서명 요청을 다시 보내야 해요(계약서 앱 &lsquo;요청 취소하고 고치기&rsquo;와 같아요).</Notice>}
      {miss.length > 0 && (
            <Notice>
              <span>서명 요청 보내기 전에 채울 것: </span>
              {miss.map((m, i) => <span key={m.sec}>{i > 0 && ", "}<button type="button" onClick={() => jumpTo(m.sec)} className="font-semibold underline underline-offset-2">{m.label}</button></span>)}
              <span>. 누르면 그 칸으로 가요. 작성 중에는 비어 있어도 저장돼요.</span>
            </Notice>
          )}

      <DetailLayout main={<>
        <Slot n={1}>
          <Card title="고객" note={pii ? undefined : "손님 연락처 권한이 없어 연락처·생년월일·사업자번호는 보이지 않고, 저장해도 바뀌지 않아요."}>
            <Field k="구분" wide><Pick labelText="고객 구분" value={biz ? "biz" : "person"} onChange={(kk) => set({ client: { ...client, kind: kk } })} items={[{ key: "person", label: CLIENT_KIND.person }, { key: "biz", label: CLIENT_KIND.biz }]} /></Field>
            {biz && <Field k="상호" wide><Text value={client.bizname} onChange={(v) => set({ client: { ...client, bizname: v } })} max={60} /></Field>}
            <Field k={biz ? "대표자" : "이름"}><Text value={client.name} onChange={(v) => set({ client: { ...client, name: v } })} max={40} /></Field>
            {pii && <Field k="연락처"><Text value={client.phone} onChange={(v) => set({ client: { ...client, phone: v } })} type="tel" inputMode="tel" placeholder="010-0000-0000" max={20} /></Field>}
            {pii && biz && <Field k="사업자등록번호" wide><Text value={client.bizno} onChange={(v) => set({ client: { ...client, bizno: v } })} inputMode="numeric" placeholder="000-00-00000" max={20} /></Field>}
            {pii && !biz && <Field k="생년월일 (선택)" hint="주민등록번호는 받지 않습니다"><Text value={client.birth} onChange={(v) => set({ client: { ...client, birth: v } })} inputMode="numeric" placeholder="1980-01-01" max={10} /></Field>}
            <Field k="고객 주소 (선택)" wide hint="현장과 같으면 비워 두세요"><Text value={client.addr} onChange={(v) => set({ client: { ...client, addr: v } })} max={120} /></Field>
          </Card>

          <Card id="sec-site" title="현장">
            <Field k="주소" wide><Text value={c.site?.addr} onChange={(v) => set({ site: { ...c.site, addr: v } })} placeholder="동·호수까지" max={120} /></Field>
            <Field k="건물 유형" wide>
              <Pick labelText="건물 유형" value={typeKnown ? c.site?.type ?? "" : "기타"} onChange={(kk) => set({ site: { ...c.site, type: kk } })} items={CONTRACT_SITE_TYPES.map((t) => ({ key: t, label: t }))} />
            </Field>
            {(c.site?.type === "기타" || !typeKnown) && <Field k="기타 유형" wide><Text value={typeKnown ? c.site?.typeEtc : c.site?.type} onChange={(v) => set({ site: { ...c.site, type: "기타", typeEtc: v } })} max={40} /></Field>}
            <Field k="평"><Num value={c.site?.py} onChange={(v) => set({ site: { ...c.site, py: v } })} /></Field>
            <Field k="전용 ㎡"><Num value={c.site?.m2} onChange={(v) => set({ site: { ...c.site, m2: v } })} /></Field>
            <Field k="준공 연도" hint={num(c.site?.year) && num(c.site?.year) <= 2008 ? "2008년 이전이면 석면 의심 자재 점검" : undefined}><Num value={c.site?.year} onChange={(v) => set({ site: { ...c.site, year: v } })} placeholder="2005" /></Field>
          </Card>

          <Card id="sec-work" title="공사 기간">
            <Field k="시작일"><Text type="date" value={c.work?.start} onChange={(v) => set({ work: { ...c.work, start: v, end: c.work?.end && c.work.end >= v ? c.work.end : v } })} /></Field>
            <Field k="완료일"><Text type="date" value={c.work?.end} onChange={(v) => set({ work: { ...c.work, end: v } })} /></Field>
            <Field k="공사명 (선택)" wide><Text value={c.work?.name} onChange={(v) => set({ work: { ...c.work, name: v } })} placeholder={`비우면 "현장 주소 + 철거공사"`} max={80} /></Field>
            <Field k="작업 시작"><Text type="time" value={c.work?.tFrom} onChange={(v) => set({ work: { ...c.work, tFrom: v } })} /></Field>
            <Field k="작업 종료"><Text type="time" value={c.work?.tTo} onChange={(v) => set({ work: { ...c.work, tTo: v } })} /></Field>
            <Field k="계약일"><Text type="date" value={c.date} onChange={(v) => set({ date: v })} /></Field>
            <Field k="계약서 이름 (선택)" wide hint="목록에서 찾기 쉽게 붙이는 이름이에요. 계약서 내용에는 들어가지 않아요."><Text value={c.title} onChange={(v) => set({ title: v })} max={80} /></Field>
          </Card>
        </Slot>

        <Slot n={3}>
          <section id="sec-items" className="grid scroll-mt-24 gap-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-[15px] font-bold text-[#191f28]">공사 내역 <span className="font-medium text-[#8b95a1]">{items.length}개</span></h2>
              {(meta?.presets.length ?? 0) > 0 && <button type="button" className={smallGhost} onClick={() => setPresets(true)}><Icon name="plus" size={16} />자주 쓰는 항목</button>}
            </div>
            {!items.length && <p className="rounded-2xl bg-white px-4 py-5 text-center text-[14px] text-[#8b95a1]">아래 버튼으로 항목을 넣어 주세요. 평 단위는 현장 평수가 자동으로 들어가요.</p>}
            <ol className="grid gap-2">
              {items.map((it, i) => (
                <li key={i} className="grid gap-3 rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(17,24,39,0.05)]">
                  <div className="flex items-center justify-between"><span className="text-[13px] font-semibold text-[#8b95a1]">{i + 1}</span>
                    <button type="button" onClick={() => void removeItem(i)} className="h-9 rounded-lg px-2.5 text-[14px] font-semibold text-[#d22030] active:bg-[#ffeeee]">빼기</button></div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field k="공종"><Text value={it.name} onChange={(v) => setItem(i, { name: v })} placeholder="예: 아파트 내부 철거" max={80} /></Field>
                    <Field k="세부 내용 (선택)"><Text value={it.desc} onChange={(v) => setItem(i, { desc: v })} placeholder="예: 주방·붙박이장·문틀" max={160} /></Field>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-[110px_110px_minmax(0,1fr)]">
                    <Field k="수량"><Num value={it.qty} onChange={(v) => setItem(i, { qty: v })} /></Field>
                    <Field k="단위">
                      <select className="mt-1.5 block h-12 w-full rounded-xl border border-[#e5e8eb] bg-white px-3 text-base" value={it.unit ?? ""} onChange={(e) => setItem(i, { unit: e.target.value })}>
                        {[...QUOTE_UNITS, ...(it.unit && !QUOTE_UNITS.includes(it.unit) ? [it.unit] : [])].map((u) => <option key={u} value={u}>{u}</option>)}
                      </select>
                    </Field>
                    <div className="col-span-2 sm:col-span-1"><Field k="단가(원)"><Won value={it.price} onChange={(v) => setItem(i, { price: Number(v) || 0 })} /></Field></div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <select aria-label="폐기물" className="h-10 rounded-xl border border-[#e5e8eb] bg-white px-3 text-[14px]" value={it.waste ?? ""} onChange={(e) => setItem(i, { waste: e.target.value })}>
                      {ITEM_WASTE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                    <span className="text-[15px] font-bold tabular-nums text-[#191f28]">{won(num(it.qty) * num(it.price))}</span>
                  </div>
                </li>
              ))}
            </ol>
            <button type="button" className={`${ghostOnWhite} w-full`} onClick={() => addItem({})}><Icon name="plus" size={18} />직접 입력</button>
            <div className="grid gap-3 rounded-2xl bg-white p-4">
              <Field k="할인 금액(원) (선택)"><Won value={c.discount} onChange={(v) => set({ discount: Number(v) || 0 })} /></Field>
              <Field k="남기는 물건·설비 (선택)"><Area rows={2} value={c.keep} onChange={(v) => set({ keep: v })} placeholder="예: 안방 붙박이장, 거실 에어컨 배관" /></Field>
            </div>
          </section>
        </Slot>

        <Slot n={5}>
          <Card title="계약 조건" note="법률 검토 기준으로 맞춰 둔 값이에요(계약서 앱 권장 기본값). 위약금을 높이면 법원에서 깎이거나 무효가 될 수 있어요.">
            <Field k="지연이자 연 %"><Num value={c.late} onChange={(v) => set({ late: Number(v) || 0 })} suffix="%" /></Field>
            <Field k="지체상금 (1일, 1,000분의)" hint="총액은 계약금액의 10% 상한"><Num value={c.delay} onChange={(v) => set({ delay: Number(v) || 0 })} /></Field>
            <p className="text-[14px] font-semibold text-[#191f28] sm:col-span-2">착공 전 해제 (증빙 없을 때)</p>
            <Field k="기준: 착공 며칠 전"><Num value={cancel.days} onChange={(v) => set({ cancel: { ...cancel, days: Number(v) || 0 } })} suffix="일" /></Field>
            <Field k="계약금 반환 기한(일)"><Num value={cancel.refund} onChange={(v) => set({ cancel: { ...cancel, refund: Number(v) || 0 } })} suffix="일" /></Field>
            <Field k="그 전까지 공제 %"><Num value={cancel.before} onChange={(v) => set({ cancel: { ...cancel, before: Number(v) || 0 } })} suffix="%" /></Field>
            <Field k="그 뒤 공제 %"><Num value={cancel.after} onChange={(v) => set({ cancel: { ...cancel, after: Number(v) || 0 } })} suffix="%" /></Field>
            <Field k="완료 확인(일)"><Num value={c.confirmDays} onChange={(v) => set({ confirmDays: Number(v) || 0 })} suffix="일" /></Field>
            <Field k="하자 보수(개월)"><Num value={c.defectM} onChange={(v) => set({ defectM: Number(v) || 0 })} suffix="개월" /></Field>
            <Field k="이행 최고(일)"><Num value={c.noticeDays} onChange={(v) => set({ noticeDays: Number(v) || 0 })} suffix="일" /></Field>
            <Field k="완료 기준: 돌출 잔재(mm 이하)" hint="제15조②. 철거면에 남은 몰탈·타일·본드 허용 높이"><Num value={c.tol} onChange={(v) => set({ tol: Number(v) || 0 })} suffix="mm" /></Field>
          </Card>

          <Card title="특약사항">
            {special.map((sp, i) => (
              <div key={i} className="sm:col-span-2"><Field k={`특약 ${i + 1}`} wide><Area rows={2} value={sp} onChange={(v) => set({ special: special.map((x, j) => (j === i ? v : x)) })} /></Field></div>
            ))}
            <button type="button" className={`${smallGhost} sm:col-span-2`} onClick={() => set({ special: [...special, ""] })}><Icon name="plus" size={16} />특약 추가</button>
          </Card>

          <Card title={`착공 전 현장 확인표 · ${CHECK_ITEMS.filter(([kk]) => c.check?.[kk] === true).length}/9 확인`} note="별지 2로 계약서에 붙어요. 사진·영상은 카카오톡으로 고객에게 보내 두세요.">
            {CHECK_ITEMS.map(([kk, t, hint]) => (
              <div key={kk} className="sm:col-span-2"><Toggle on={c.check?.[kk] === true} onChange={(v) => set({ check: { ...(c.check ?? {}), [kk]: v } })} text={t} sub={hint || undefined} /></div>
            ))}
            <Field k="예상 폐기물량(톤)" hint="5톤 이상이면 건설폐기물 배출자 신고"><Num value={String(c.check?.waste ?? "")} onChange={(v) => set({ check: { ...(c.check ?? {}), waste: v } })} suffix="톤" /></Field>
          </Card>
        </Slot>
      </>} side={<>
        <Slot n={4}>
          <Card id="sec-amount" title="합계(계약금액)">
            <div className="grid gap-1 sm:col-span-2">
              <p className="text-[28px] font-bold leading-tight tabular-nums text-[#191f28]">{won(k.total)}</p>
              <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[14px] text-[#4e5968]">
                <dt>공급가액</dt><dd className="text-right tabular-nums">{won(k.supply)}</dd>
                <dt>부가세</dt><dd className="text-right tabular-nums">{c.vat === "none" ? "미적용" : won(k.vat)}</dd>
                <dt>계약금</dt><dd className="text-right tabular-nums">{won(k.pays.dep)}</dd>
                {num(pay.mid) ? <><dt>중도금</dt><dd className="text-right tabular-nums">{won(k.pays.mid)}</dd></> : null}
                <dt>잔금</dt><dd className="text-right tabular-nums">{won(k.pays.bal)}</dd>
              </dl>
              {k.total >= 15e6 && <p className="mt-1 text-[13px] text-[#a35c00]">계약금액이 1,500만원 이상이에요. 철거 단독 공사는 건설업(구조물해체·비계공사업) 등록이 필요해요.</p>}
            </div>
          </Card>

          <Card id="sec-pay" title="부가세·폐기물·지급">
            <Field k="부가가치세" wide><Pick labelText="부가가치세" value={c.vat === "incl" || c.vat === "none" ? c.vat : "excl"} onChange={(kk) => set({ vat: kk })} items={Object.entries(CONTRACT_VAT).map(([key, l]) => ({ key, label: l }))} /></Field>
            <Field k="폐기물 처리비" wide><Pick labelText="폐기물 처리비" value={c.waste === "incl" ? "incl" : "sep"} onChange={(kk) => set({ waste: kk })} items={Object.entries(WASTE).map(([key, l]) => ({ key, label: l }))} /></Field>
            {c.waste !== "incl" && <Field k="별도 정산 기준" wide><Text value={c.wasteNote} onChange={(v) => set({ wasteNote: v })} placeholder="예: 1톤 차량 1대당 ____원" max={160} /></Field>}
            <div className="grid gap-2 sm:col-span-2">
              <p className="flex items-center justify-between text-[14px] font-semibold text-[#191f28]">대금 지급<span className={`text-[13px] ${pctSum === 100 ? "text-[#0e7a3e]" : "text-[#d22030]"}`}>합 {pctSum}%</span></p>
              <div className="flex flex-wrap gap-1.5">
                {PAY_PRESETS.map((pp) => {
                  const on = num(pay.dep) === pp[0] && num(pay.mid) === pp[1] && num(pay.bal) === pp[2];
                  return <button key={pp.join(",")} type="button" aria-pressed={on} onClick={() => set({ pay: { ...pay, dep: pp[0], mid: pp[1], bal: pp[2] } })}
                    className={`h-10 rounded-[10px] px-3 text-[14px] font-semibold ring-1 ${on ? "bg-[#23392f] text-white ring-[#23392f]" : "bg-white text-[#4e5968] ring-[#e5e8eb]"}`}>{payPresetLabel(pp)}</button>;
                })}
              </div>
            </div>
            <Field k="계약금 %"><Num value={pay.dep} onChange={(v) => set({ pay: { ...pay, dep: Number(v) || 0 } })} suffix="%" /></Field>
            <Field k="중도금 %"><Num value={pay.mid} onChange={(v) => set({ pay: { ...pay, mid: Number(v) || 0 } })} suffix="%" /></Field>
            <Field k="잔금 %"><Num value={pay.bal} onChange={(v) => set({ pay: { ...pay, bal: Number(v) || 0 } })} suffix="%" /></Field>
            <Field k="중도금 시점"><Text value={pay.midWhen} onChange={(v) => set({ pay: { ...pay, midWhen: v } })} placeholder="예: 철거 50% 완료 시" max={40} /></Field>
            <Field k="잔금(완료 확인 후 일)" hint="0이면 완료 확인 당일"><Num value={pay.balDays} onChange={(v) => set({ pay: { ...pay, balDays: Number(v) || 0 } })} suffix="일" /></Field>
          </Card>
        </Slot>
        <Slot n={6}>
          <Card title="작업자·일정">
            {crew.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 sm:col-span-2" role="group" aria-label="작업자">
                {[...crew, ...staff.filter((x) => !crew.includes(x))].map((n) => {
                  const on = staff.includes(n);
                  return <button key={n} type="button" aria-pressed={on} onClick={() => set({ staff: on ? staff.filter((x) => x !== n) : [...staff, n] })}
                    className={`h-10 rounded-[10px] px-3.5 text-[14px] font-semibold ring-1 ${on ? "bg-[#23392f] text-white ring-[#23392f]" : "bg-white text-[#4e5968] ring-[#e5e8eb]"}`}>{on ? "✓ " : ""}{n}</button>;
                })}
                <p className="w-full text-[12px] text-[#8b95a1]">{"고른 팀장은 이 계약서를 '내 현장'으로 봐요(금액 없이). 작업자는 계약서 내용(확인코드)에 들어가지 않아요."}</p>
              </div>
            ) : <p className="text-[13px] text-[#8b95a1] sm:col-span-2">계약서 앱 작업자 명단이 비어 있어요.</p>}
            <Field k="일정 메모" wide><Area rows={2} value={c.schedMemo} onChange={(v) => set({ schedMemo: v })} /></Field>
          </Card>
        </Slot>
      </>} />

      <SaveBar left={won(amount)} sub={`${k.vat > 0 ? `공급가 ${won(k.supply)} + 부가세 ${won(k.vat)}` : VAT_LABEL[c.vat ?? "excl"] ?? ""}${dirty || !id ? " · 저장 전" : " · 저장됨"}`} onSave={() => void save()} saving={saving} disabled={!dirty && Boolean(id)} label={id ? "저장" : "계약서 만들기"} />

      <Sheet open={presets} title="자주 쓰는 작업" onClose={() => setPresets(false)}>
        <ul className="grid divide-y divide-[#f2f4f6] rounded-2xl bg-white ring-1 ring-[#e5e8eb]">
          {(meta?.presets ?? []).map((p, i) => (
            <li key={i}>
              <button type="button" className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-[#f9fafb]"
                onClick={() => { addItem(p); toast(`'${p.name}' 넣었어요.`, "neutral"); }}>
                <span className="min-w-0"><span className="block truncate text-[15px] font-medium text-[#191f28]">{p.name}</span><span className="block truncate text-[13px] text-[#8b95a1]">{[p.desc, p.unit].filter(Boolean).join(" · ")}</span></span>
                <span className="shrink-0 text-[14px] font-semibold tabular-nums">{p.price ? won(num(p.price)) : ""}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[12px] text-[#8b95a1]">계약서 앱 설정에 저장된 작업 묶음이에요.</p>
      </Sheet>
    </Page>
  );
}
