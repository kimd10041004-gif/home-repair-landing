"use client";

// 계약서 쓰기·고치기(작성 중 계약서만). 계약서 앱과 같은 표(contracts)에 같은 모양으로 저장한다(db/docs_v2.sql oa_doc_contract_save).
// - 서명 끝난 계약서는 고치지 않는다(바뀐 내용은 계약서 앱의 변경 계약으로).
// - 서명 요청은 계약서 앱에서 보낸다: 손님 서명 화면이 계약서 내용을 검사하는 코드가 계약서 앱 본체에 있어서.
// - 계약 조건 숫자(취소·지체·하자 등)·공급자·원가는 여기서 바꾸지 않고 기본값·원래 값 그대로 둔다.
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CHECK_LABEL, CLIENT_KIND, CONTRACT_SITE_TYPES, VAT_LABEL, WASTE, contractFromQuote, contractSum, num, won, type ContractData, type ContractDetail, type ContractItem, type DocMeta, type QuoteDetail } from "@/lib/docsShared";
import { ask, DetailLayout, ghostOnWhite, Slot, Icon, Notice, Page, PageHead, Sheet, Skeleton, smallGhost, toast } from "../../ds";
import { Area, Card, Field, Num, Pick, SaveBar, Text, Toggle, useBase, useLeaveGuard, withAs, Won, linkLeadDoc } from "../form";

type Editable = Pick<ContractData, "title" | "client" | "site" | "work" | "items" | "vat" | "discount" | "pay" | "waste" | "wasteNote" | "keep" | "special" | "check" | "staff" | "schedMemo"> & { quoteId?: string };
const KEYS: (keyof Editable)[] = ["title", "client", "site", "work", "items", "vat", "discount", "pay", "waste", "wasteNote", "keep", "special", "check", "staff", "schedMemo", "quoteId"];
const pick = (d: ContractData & { quoteId?: string }): Editable => Object.fromEntries(KEYS.filter((k) => k in d).map((k) => [k, (d as Record<string, unknown>)[k]])) as Editable;
const UNITS = ["식", "평", "m2", "m", "EA", "set", "대", "개"];

export default function ContractEditor({ id }: { id?: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const base = useBase();
  const fromQuote = id ? null : sp.get("quote");
  // 상담에서 이어 온 계약서면 저장할 때 그 상담에 이어 둔다
  const lead = (sp.get("lead") ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40);
  const lq = lead ? `lead=${lead}` : "";
  const [meta, setMeta] = useState<DocMeta | null>(null);
  const [c, setC] = useState<Editable | null>(null);
  const [full, setFull] = useState<ContractData | null>(null);
  const [orig, setOrig] = useState("");
  const [status, setStatus] = useState("draft");
  const [hasReq, setHasReq] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [presets, setPresets] = useState(false);

  useEffect(() => {
    let m: DocMeta | null = null;
    const start = (e: Editable, f: ContractData | null) => { setC(e); setFull(f); setOrig(id ? JSON.stringify(e) : ""); };
    fetch("/api/admin/docs/meta", { cache: "no-store" }).then((r) => r.json()).then((x: DocMeta) => { m = x; setMeta(x); })
      .catch(() => undefined)
      .finally(() => {
        const dep = m?.defaults.dep ?? 30;
        const blank: Editable = {
          title: "", client: { kind: "person", name: "", phone: "", birth: "", addr: "", bizname: "", bizno: "" },
          site: { addr: "", type: "", typeEtc: "", py: "", m2: "", year: "" }, work: { name: "", start: "", end: "", tFrom: m?.defaults.tFrom ?? "09:00", tTo: m?.defaults.tTo ?? "17:00" },
          items: [{ name: "", desc: "", qty: "1", unit: "식", price: 0, waste: "" }], vat: "excl", discount: 0, pay: { dep, mid: 0, bal: 100 - dep, balDays: 0, midWhen: "" },
          waste: "incl", wasteNote: "", keep: "", special: [], staff: [], schedMemo: "",
        };
        if (id) {
          fetch(`/api/admin/docs/c/${id}`, { cache: "no-store" })
            .then(async (x) => ({ ok: x.ok, body: await x.json().catch(() => null) }))
            .then(({ ok, body }) => {
              if (!ok || !body) { setErr(body?.error ?? "계약서를 불러오지 못했어요."); return; }
              const r = body as ContractDetail;
              setStatus(r.status);
              setHasReq(r.requests.some((x) => x.status === "pending"));
              start({ ...blank, ...pick(r.data) }, r.data);
            })
            .catch(() => setErr("계약서를 불러오지 못했어요. 인터넷 연결을 확인해 주세요."));
        } else if (fromQuote) {
          fetch(`/api/admin/docs/q/${fromQuote}`, { cache: "no-store" })
            .then(async (x) => ({ ok: x.ok, body: await x.json().catch(() => null) }))
            .then(({ ok, body }) => {
              if (!ok || !body) { setErr(body?.error ?? "견적서를 불러오지 못했어요."); return; }
              const fq = contractFromQuote(fromQuote, (body as QuoteDetail).data);
              start({ ...blank, ...pick(fq), client: { ...blank.client, ...fq.client }, site: { ...blank.site, ...fq.site }, work: { ...blank.work, ...fq.work }, pay: fq.pay ? { ...blank.pay, ...fq.pay } : blank.pay }, null);
            })
            .catch(() => setErr("견적서를 불러오지 못했어요."));
        } else start(blank, null);
      });
  }, [id, fromQuote]);

  const dirty = c !== null && JSON.stringify(c) !== orig;
  useLeaveGuard(dirty && Boolean(id));
  const amount = useMemo(() => (c ? contractSum(c as ContractData) : 0), [c]);
  const back = id ? { href: withAs(`/admin/docs/c/${id}${lq ? `?${lq}` : ""}`), label: "계약서" } : fromQuote ? { href: withAs(`/admin/docs/q/${fromQuote}${lq ? `?${lq}` : ""}`), label: "견적서" } : lead ? { href: withAs(`/admin/leads/${lead}`), label: "상담" } : { href: withAs("/admin/docs"), label: "계약·견적" };
  const head = <PageHead section="contract" back={back} title={id ? "계약서 고치기" : "새 계약서"} sub={fromQuote ? "견적서 내용으로 채웠어요. 확인하고 고쳐 주세요." : undefined} />;

  if (err) return <Page>{head}<Notice tone="danger">{err}</Notice></Page>;
  if (!c) return <Page>{head}<Skeleton rows={6} /></Page>;
  if (meta && !meta.canEditContract) return <Page>{head}<Notice tone="warn">계약서를 쓰고 고칠 권한이 없어요. 사장님이나 실장이 할 수 있어요.</Notice></Page>;
  if (status === "signed") return <Page>{head}<Notice tone="warn">서명이 끝난 계약서는 여기서 고치지 않아요. 바뀐 내용은 계약서 앱의 변경 계약으로 손님 서명을 받아요.</Notice></Page>;

  const set = (p: Partial<Editable>) => setC((x) => (x ? { ...x, ...p } : x));
  const items = c.items ?? [];
  const setItem = (i: number, p: Partial<ContractItem>) => set({ items: items.map((it, j) => (j === i ? { ...it, ...p } : it)) });
  const client = c.client ?? {};
  const biz = client.kind === "biz";
  const pay = c.pay ?? {};
  const pctSum = num(pay.dep) + num(pay.mid) + num(pay.bal);
  const pii = meta ? meta.pii : true;
  const crew = meta?.crew ?? [];
  const staff = c.staff ?? [];
  const special = c.special ?? [];
  const typeKnown = !c.site?.type || CONTRACT_SITE_TYPES.includes(c.site.type);

  async function removeItem(i: number) {
    const it = items[i];
    if ((it.name || it.price) && !(await ask({ title: `'${it.name || `항목 ${i + 1}`}'을 뺄까요?`, ok: "빼기", danger: true }))) return;
    set({ items: items.filter((_, j) => j !== i) });
  }

  async function save() {
    if (!c) return;
    const problems: string[] = [];
    if (!(client.name?.trim() || client.bizname?.trim())) problems.push(biz ? "상호" : "손님 이름");
    if (!c.site?.addr?.trim()) problems.push("현장 주소");
    if (!items.some((it) => it.name?.trim())) problems.push("작업 항목 하나 이상");
    if (problems.length) { toast(`${problems.join(", ")}을 적어 주세요.`, "danger"); return; }
    if (pctSum !== 100) { toast(`계약금·중도금·잔금 비율 합이 ${pctSum}%예요. 100%로 맞춰 주세요.`, "danger"); return; }
    if (c.work?.start && c.work?.end && c.work.end < c.work.start) { toast("공사 끝날이 시작일보다 빨라요.", "danger"); return; }
    if (hasReq && !(await ask({ title: "보낸 서명 링크가 취소돼요", text: "손님께 보낸 서명 링크는 지금 내용과 달라져서 쓸 수 없게 돼요. 저장한 뒤 계약서 앱에서 서명 요청을 다시 보내 주세요.", ok: "저장", danger: true }))) return;
    const body: Editable = {
      ...c,
      title: c.title?.trim() || [c.site?.addr?.trim(), c.work?.name?.trim() || "철거 공사"].filter(Boolean).join(" "),
      items: items.filter((it) => it.name?.trim() || it.price),
      special: special.map((s) => s.trim()).filter(Boolean),
    };
    if (!pii && body.client) { const { phone: _p, birth: _b, bizno: _z, ...rest } = body.client; void _p; void _b; void _z; body.client = rest; }
    setSaving(true);
    try {
      const r = await fetch(`/api/admin/docs/c/${id ?? "new"}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: body }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { toast(j.error ?? "저장하지 못했어요.", "danger"); return; }
      setOrig(JSON.stringify(c));
      const linked = lead && !id ? await linkLeadDoc(lead, { kind: "contract", id: j.id, no: j.no ?? "" }) : false;
      toast(j.voided ? "저장했어요. 보낸 서명 링크는 취소됐어요." : id ? "저장했어요." : `계약서 ${j.no ?? ""}를 만들었어요.${linked ? " 상담에도 이어 뒀어요." : ""}`);
      router.push(withAs(`${base}/docs/c/${j.id}${lq ? `?${lq}` : ""}`));
    } finally { setSaving(false); }
  }

  return (
    <Page wide>
      {head}
      {hasReq && <Notice tone="warn">손님께 서명 링크를 보낸 계약서예요. 고쳐서 저장하면 그 링크는 취소되고, 계약서 앱에서 다시 보내야 해요.</Notice>}

      <DetailLayout main={<>
        <Slot n={1}>
          <Card title="손님(도급인)" note={pii ? "생년월일·이름이 비어 있으면 손님이 본인인증할 때 인증한 정보로 채워져요." : "손님 연락처 권한이 없어 전화·생년월일·사업자번호는 보이지 않고, 저장해도 바뀌지 않아요."}>
            <Field k="구분" wide><Pick labelText="손님 구분" value={biz ? "biz" : "person"} onChange={(k) => set({ client: { ...client, kind: k } })} items={[{ key: "person", label: CLIENT_KIND.person }, { key: "biz", label: CLIENT_KIND.biz }]} /></Field>
            {biz && <Field k="상호"><Text value={client.bizname} onChange={(v) => set({ client: { ...client, bizname: v } })} max={60} /></Field>}
            <Field k={biz ? "대표 이름" : "이름"}><Text value={client.name} onChange={(v) => set({ client: { ...client, name: v } })} max={40} /></Field>
            {pii && <Field k="전화"><Text value={client.phone} onChange={(v) => set({ client: { ...client, phone: v } })} type="tel" inputMode="tel" placeholder="010-0000-0000" max={20} /></Field>}
            {pii && !biz && <Field k="생년월일" hint="비워 두면 본인인증한 생년월일로 채워져요"><Text value={client.birth} onChange={(v) => set({ client: { ...client, birth: v } })} inputMode="numeric" placeholder="예: 1980-01-01" max={10} /></Field>}
            {pii && biz && <Field k="사업자번호"><Text value={client.bizno} onChange={(v) => set({ client: { ...client, bizno: v } })} inputMode="numeric" placeholder="000-00-00000" max={20} /></Field>}
            <Field k="손님 주소" wide hint="현장과 같으면 비워 두세요"><Text value={client.addr} onChange={(v) => set({ client: { ...client, addr: v } })} max={120} /></Field>
          </Card>

          <Card title="현장">
            <Field k="주소" wide><Text value={c.site?.addr} onChange={(v) => set({ site: { ...c.site, addr: v } })} placeholder="예: 화성시 동탄 ○○아파트 101동 1203호" max={120} /></Field>
            <Field k="유형" wide>
              <Pick labelText="현장 유형" value={typeKnown ? c.site?.type ?? "" : "기타"} onChange={(k) => set({ site: { ...c.site, type: k } })} items={CONTRACT_SITE_TYPES.map((t) => ({ key: t, label: t }))} />
            </Field>
            {(c.site?.type === "기타" || !typeKnown) && <Field k="유형 직접 적기" wide><Text value={typeKnown ? c.site?.typeEtc : c.site?.type} onChange={(v) => set({ site: { ...c.site, type: "기타", typeEtc: v } })} max={40} /></Field>}
            <Field k="면적(평)"><Num value={c.site?.py} onChange={(v) => set({ site: { ...c.site, py: v } })} suffix="평" /></Field>
            <Field k="면적(㎡)"><Num value={c.site?.m2} onChange={(v) => set({ site: { ...c.site, m2: v } })} suffix="㎡" /></Field>
            <Field k="준공 연도"><Num value={c.site?.year} onChange={(v) => set({ site: { ...c.site, year: v } })} placeholder="예: 1998" /></Field>
          </Card>

          <Card title="공사">
            <Field k="공사 이름" wide><Text value={c.work?.name} onChange={(v) => set({ work: { ...c.work, name: v } })} placeholder="예: 아파트 전체 철거" max={80} /></Field>
            <Field k="시작일"><Text type="date" value={c.work?.start} onChange={(v) => set({ work: { ...c.work, start: v, end: c.work?.end && c.work.end >= v ? c.work.end : v } })} /></Field>
            <Field k="끝날"><Text type="date" value={c.work?.end} onChange={(v) => set({ work: { ...c.work, end: v } })} /></Field>
            <Field k="작업 시작 시각"><Text type="time" value={c.work?.tFrom} onChange={(v) => set({ work: { ...c.work, tFrom: v } })} /></Field>
            <Field k="작업 끝 시각"><Text type="time" value={c.work?.tTo} onChange={(v) => set({ work: { ...c.work, tTo: v } })} /></Field>
          </Card>

        </Slot>
        <Slot n={3}>
          <section className="grid gap-2">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-[15px] font-bold text-[#191f28]">작업 범위 <span className="font-medium text-[#8b95a1]">{items.length}개</span></h2>
              {(meta?.presets.length ?? 0) > 0 && <button type="button" className={smallGhost} onClick={() => setPresets(true)}><Icon name="plus" size={16} />자주 쓰는 작업</button>}
            </div>
            <ol className="grid gap-2">
              {items.map((it, i) => (
                <li key={i} className="grid gap-3 rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(17,24,39,0.05)]">
                  <div className="flex items-center justify-between"><span className="text-[13px] font-semibold text-[#8b95a1]">{i + 1}</span>
                    <button type="button" onClick={() => void removeItem(i)} className="h-9 rounded-lg px-2.5 text-[14px] font-semibold text-[#d22030] active:bg-[#ffeeee]">빼기</button></div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field k="작업"><Text value={it.name} onChange={(v) => setItem(i, { name: v })} placeholder="예: 주방 철거" max={80} /></Field>
                    <Field k="설명"><Text value={it.desc} onChange={(v) => setItem(i, { desc: v })} placeholder="예: 상하부장·타일" max={160} /></Field>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-[110px_110px_minmax(0,1fr)]">
                    <Field k="수량"><Num value={it.qty} onChange={(v) => setItem(i, { qty: v })} /></Field>
                    <Field k="단위">
                      <select className="mt-1.5 block h-12 w-full rounded-xl border border-[#e5e8eb] bg-white px-3 text-base" value={it.unit ?? ""} onChange={(e) => setItem(i, { unit: e.target.value })}>
                        {[...UNITS, ...(it.unit && !UNITS.includes(it.unit) ? [it.unit] : [])].map((u) => <option key={u} value={u}>{u}</option>)}
                      </select>
                    </Field>
                    <div className="col-span-2 sm:col-span-1"><Field k="금액(이 줄 합계)"><Won value={it.price} onChange={(v) => setItem(i, { price: Number(v) || 0 })} /></Field></div>
                  </div>
                </li>
              ))}
            </ol>
            <button type="button" className={`${ghostOnWhite} w-full`} onClick={() => set({ items: [...items, { name: "", desc: "", qty: "1", unit: "식", price: 0, waste: "" }] })}><Icon name="plus" size={18} />작업 더하기</button>
          </section>

        </Slot>
        <Slot n={5}>
          <Card title="특약" note="한 칸에 한 조항씩 적어요. 계약서에 그대로 들어가요.">
            {special.map((s, i) => (
              <div key={i} className="flex items-start gap-2 sm:col-span-2">
                <div className="min-w-0 flex-1"><Area rows={2} value={s} onChange={(v) => set({ special: special.map((x, j) => (j === i ? v : x)) })} /></div>
                <button type="button" aria-label={`특약 ${i + 1} 빼기`} onClick={() => set({ special: special.filter((_, j) => j !== i) })} className="mt-1.5 h-12 rounded-xl px-2 text-[14px] font-semibold text-[#d22030] active:bg-[#ffeeee]">빼기</button>
              </div>
            ))}
            <button type="button" className={`${smallGhost} sm:col-span-2`} onClick={() => set({ special: [...special, ""] })}><Icon name="plus" size={16} />특약 더하기</button>
          </Card>

          <Card title="폐기물·남길 것">
            <Field k="폐기물" wide><Pick labelText="폐기물" value={c.waste === "sep" ? "sep" : "incl"} onChange={(k) => set({ waste: k })} items={Object.entries(WASTE).map(([key, l]) => ({ key, label: l }))} /></Field>
            <Field k="폐기물 메모" wide><Text value={c.wasteNote} onChange={(v) => set({ wasteNote: v })} max={160} /></Field>
            <Field k="남길 것" wide hint="철거하지 않고 남길 것(예: 붙박이장, 보일러)"><Text value={c.keep} onChange={(v) => set({ keep: v })} max={200} /></Field>
          </Card>

          <Card title="현장 확인" note="항목 이름은 계약서 앱 원래 문구를 못 봐서 짐작한 이름이에요. 계약서에는 계약서 앱 문구로 나가요.">
            {Object.keys(CHECK_LABEL).filter((k) => k !== "waste").map((k) => (
              <Toggle key={k} on={c.check?.[k] === true} onChange={(v) => set({ check: { ...(c.check ?? {}), [k]: v } })} text={CHECK_LABEL[k]} />
            ))}
          </Card>
        </Slot>
      </>} side={<>
        <Slot n={4}>
          <Card title="금액">
            <div className="grid gap-2 sm:col-span-2">
              <p className="flex justify-between text-[14px] text-[#6b7684]"><span>작업 금액 합</span><span className="tabular-nums">{won(items.reduce((s, it) => s + num(it.price as unknown as string), 0))}</span></p>
              <Field k="할인"><Won value={c.discount} onChange={(v) => set({ discount: Number(v) || 0 })} /></Field>
              <Field k="부가세"><Pick labelText="부가세" value={c.vat === "incl" ? "incl" : "excl"} onChange={(k) => set({ vat: k })} items={[{ key: "excl", label: VAT_LABEL.excl }, { key: "incl", label: VAT_LABEL.incl }]} /></Field>
              <div className="rounded-xl bg-[#f2f4f6] p-3">
                <p className="text-[13px] font-semibold text-[#6b7684]">계약 금액(참고) · {VAT_LABEL[c.vat === "incl" ? "incl" : "excl"]}</p>
                <p className="text-[24px] font-bold tabular-nums text-[#191f28]">{won(amount)}</p>
                <p className="text-[12px] text-[#8b95a1]">작업 금액 합 − 할인. 계약서에 적히는 금액은 계약서 앱이 계산해요.</p>
              </div>
            </div>
          </Card>

          <Card title="대금" aside={<span className={`text-[13px] font-semibold ${pctSum === 100 ? "text-[#0e7a3e]" : "text-[#d22030]"}`}>합 {pctSum}%</span>}>
            <Field k="계약금"><Num value={pay.dep} onChange={(v) => set({ pay: { ...pay, dep: Number(v) || 0 } })} suffix="%" /></Field>
            <Field k="중도금"><Num value={pay.mid} onChange={(v) => set({ pay: { ...pay, mid: Number(v) || 0 } })} suffix="%" /></Field>
            <Field k="잔금"><Num value={pay.bal} onChange={(v) => set({ pay: { ...pay, bal: Number(v) || 0 } })} suffix="%" /></Field>
            {num(pay.mid) > 0 && <Field k="중도금 받는 때"><Text value={pay.midWhen} onChange={(v) => set({ pay: { ...pay, midWhen: v } })} placeholder="예: 철거 중간" max={40} /></Field>}
            <Field k="잔금 기한" hint="공사 끝나고 며칠 안에(0이면 끝난 날)"><Num value={pay.balDays} onChange={(v) => set({ pay: { ...pay, balDays: Number(v) || 0 } })} suffix="일" /></Field>
            {pctSum !== 100 && <button type="button" className={`${smallGhost} sm:col-span-2`} onClick={() => set({ pay: { ...pay, bal: Math.max(0, 100 - num(pay.dep) - num(pay.mid)) } })}>잔금을 {Math.max(0, 100 - num(pay.dep) - num(pay.mid))}%로 맞추기</button>}
          </Card>

        </Slot>
        <Slot n={6}>
          <Card title="작업자·일정">
            {crew.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 sm:col-span-2" role="group" aria-label="작업자">
                {[...crew, ...staff.filter((s) => !crew.includes(s))].map((n) => {
                  const on = staff.includes(n);
                  return <button key={n} type="button" aria-pressed={on} onClick={() => set({ staff: on ? staff.filter((x) => x !== n) : [...staff, n] })}
                    className={`h-10 rounded-[10px] px-3.5 text-[14px] font-semibold ring-1 ${on ? "bg-[#23392f] text-white ring-[#23392f]" : "bg-white text-[#4e5968] ring-[#e5e8eb]"}`}>{on ? "✓ " : ""}{n}</button>;
                })}
                <p className="w-full text-[12px] text-[#8b95a1]">{"고른 팀장은 이 계약서를 '내 현장'으로 봐요(금액 없이)."}</p>
              </div>
            ) : <p className="text-[13px] text-[#8b95a1] sm:col-span-2">계약서 앱 작업자 명단이 비어 있어요.</p>}
            <Field k="일정 메모" wide><Area rows={2} value={c.schedMemo} onChange={(v) => set({ schedMemo: v })} /></Field>
          </Card>

          <Card title="계약 조건" note="취소·지체·하자 같은 조건을 바꿔야 하면 계약서 앱에서 고쳐요.">
            <p className="text-[13px] leading-relaxed text-[#4e5968] sm:col-span-2">
              {full ? "이 계약서에 저장된 조건 그대로예요." : "가장 최근 계약서와 같은 조건이 들어가요. 지체·지연 비율은 계약서 앱 설정을 따라요."}
              {" "}공급자(다다철거) 정보는 계약서 앱 설정에서 가져와요.
            </p>
          </Card>
        </Slot>
      </>} />

      <SaveBar left={won(amount)} sub={dirty || !id ? `${VAT_LABEL[c.vat === "incl" ? "incl" : "excl"]} · 저장하면 '작성 중' 계약서로 남아요` : "모두 저장됐어요"} onSave={() => void save()} saving={saving} disabled={!dirty && Boolean(id)} label={id ? "저장" : "계약서 만들기"} />

      <Sheet open={presets} title="자주 쓰는 작업" onClose={() => setPresets(false)}>
        <ul className="grid divide-y divide-[#f2f4f6] rounded-2xl bg-white ring-1 ring-[#e5e8eb]">
          {(meta?.presets ?? []).map((p, i) => (
            <li key={i}>
              <button type="button" className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-[#f9fafb]"
                onClick={() => { set({ items: [...items.filter((it) => it.name || it.price), { name: p.name ?? "", desc: p.desc ?? "", qty: "1", unit: p.unit ?? "식", price: num(p.price), waste: p.waste ?? "" }] }); toast(`'${p.name}' 넣었어요.`, "neutral"); }}>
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
