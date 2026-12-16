"use client";

// 견적서 한 장. 고치기·대표 승인·계약서 만들기, 손님께 보내는 견적서 그림(견적서 도구와 같은 그림)까지 여기서.
import { useEffect, useState } from "react";
import { CONTRACT_APP } from "../../../adminLinks";
import { CLIENT_KIND, PROOF, PROOF_WHEN, SITE_TYPE, VAT_LABEL, dayShort, msText, num, quoteSum, won, type DocMeta, type QuoteDetail } from "@/lib/docsShared";
import { ask, ErrorState, btn, Chip, ContactBar, DetailLayout, Group, Icon, MoreMenu, NextCard, Page, PageHead, Row, Skeleton, Slot, ghostOnWhite, smallGhost, toast, useNotice, NoticeLine } from "../../../ds";
import { useLeadParam, withAs } from "../../form";
import QuotePaper from "./QuotePaper";

function KV({ k, v, sub }: { k: string; v?: React.ReactNode; sub?: React.ReactNode }) {
  if (v === undefined || v === null || v === "") return null;
  return (
    <li className="flex items-start justify-between gap-4 px-4 py-3">
      <span className="shrink-0 text-[14px] text-[#6b7684]">{k}</span>
      <span className="min-w-0 text-right text-[15px] font-medium leading-snug text-[#191f28] [overflow-wrap:anywhere]">{v}{sub ? <span className="block text-[13px] font-normal text-[#8b95a1]">{sub}</span> : null}</span>
    </li>
  );
}
/** 여러 줄 글(포함·제외·비고) */
function Lines({ title, text }: { title: string; text?: string }) {
  const lines = (text ?? "").split("\n").map((x) => x.replace(/^\s*[-•·]\s*/, "").trim()).filter(Boolean);
  if (!lines.length) return null;
  return (
    <Group title={title}>
      {lines.map((x, i) => <li key={i} className="px-4 py-3 text-[15px] leading-relaxed text-[#191f28]">{x}</li>)}
    </Group>
  );
}

export default function QuoteView({ id }: { id: string }) {
  const [r, setR] = useState<QuoteDetail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [meta, setMeta] = useState<DocMeta | null>(null);
  const [busy, setBusy] = useState(false);
  const [paper, setPaper] = useState(false);
  const [tick, setTick] = useState(0);
  const lead = useLeadParam();
  const back = lead ? { href: `/admin/leads/${lead}`, label: "상담" } : { href: "/admin/docs?tab=q", label: "계약·견적" };
  const say = useNotice();
  useEffect(() => {
    fetch("/api/admin/docs/meta", { cache: "no-store" }).then((x) => x.json()).then(setMeta).catch(() => undefined);
  }, []);
  useEffect(() => {
    fetch(`/api/admin/docs/q/${id}`, { cache: "no-store" })
      .then(async (x) => ({ ok: x.ok, body: await x.json().catch(() => null) }))
      .then(({ ok, body }) => (ok && body ? setR(body as QuoteDetail) : setErr(body?.error ?? "견적서를 불러오지 못했어요.")))
      .catch(() => setErr("견적서를 불러오지 못했어요. 인터넷 연결을 확인해 주세요."));
  }, [id, tick]);

  const head = <PageHead section="contract" back={back} title="견적서" />;
  if (err) return <Page>{head}<ErrorState text={err} onRetry={() => location.reload()} back={back} /></Page>;
  if (!r) return <Page>{head}<Skeleton rows={5} /></Page>;

  const d = r.data;
  const q = d.quote ?? {};
  const items = q.items ?? [];
  const approved = Boolean(q.approval?.at);
  const vat = q.vat ? VAT_LABEL[q.vat] ?? q.vat : d.vatLabel;
  const customer = q.customer || d.customer || "";
  const phone = q.phone ?? "";

  const calc = quoteSum(q);
  const editHref = withAs(`/admin/docs/q/${id}/edit${lead ? `?lead=${lead}` : ""}`);
  const toContract = withAs(`/admin/docs/c/new?quote=${id}${lead ? `&lead=${lead}` : ""}`);
  async function approve(on: boolean) {
    if (!on && !(await ask({ title: "대표 승인을 풀까요?", text: "손님께 이미 보냈다면 승인된 견적서로 남아 있어요. 다시 승인할 수 있어요.", ok: "승인 풀기", danger: true }))) return;
    if (on && !(await ask({ title: "이 견적서를 대표 승인할까요?", text: `${won(d.total)} ${vat ?? ""} · 사장님 서명이 견적서에 들어가요.`, ok: "승인" }))) return;
    setBusy(true);
    try {
      const x = await fetch(`/api/admin/docs/q/${id}/approve`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on }) });
      const j = await x.json().catch(() => ({}));
      if (!x.ok) { toast(j.error ?? "승인하지 못했어요.", "danger"); return; }
      toast(on ? "대표 승인했어요." : "대표 승인을 풀었어요.");
      setTick((n) => n + 1);
    } finally { setBusy(false); }
  }

  // 견적서 도구 견적 목록의 '복제'·'삭제'
  function duplicate() { window.location.href = withAs(`/admin/docs/q/new?copy=${id}${lead ? `&lead=${lead}` : ""}`); }
  async function remove() {
    if (!(await ask({ title: "이 견적서를 지울까요?", text: `${customer || "손님"} · ${won(d.total)}${q.contractAt ? " · 이 견적으로 만든 계약서는 그대로 남아요." : ""} 지운 견적서는 보관함에 남아 필요하면 되살릴 수 있어요.`, ok: "지우기", danger: true }))) return;
    setBusy(true);
    try {
      const x = await fetch(`/api/admin/docs/q/${id}`, { method: "DELETE" });
      const j = await x.json().catch(() => ({}));
      if (!x.ok) { toast(j.error ?? "지우지 못했어요.", "danger"); return; }
      toast("견적서를 지웠어요.");
      window.location.href = withAs(lead ? `/admin/leads/${lead}` : "/admin/docs?tab=q");
    } finally { setBusy(false); }
  }

  async function copySummary() {
    const text = [`견적서 ${q.no || d.no || ""}`.trim(), `손님: ${customer}`, `현장: ${q.site || d.site || ""}${q.siteType ? ` (${q.siteType})` : ""}`, `견적 금액: ${won(d.total)} ${vat ?? ""}`.trim()].join("\n");
    try { await navigator.clipboard.writeText(text); say.ok("견적 요약을 복사했어요."); } catch { say.info(text); }
  }

  return (
    <Page wide>
      <PageHead section="contract" back={back}
        eyebrow={<span className="flex items-center gap-1.5"><Chip tone={approved ? "success" : "neutral"}>{approved ? "대표 승인" : "승인 전"}</Chip>{q.sample ? <Chip>예시 견적</Chip> : null}{(q.no || d.no) ? <span className="text-[13px] text-[#8b95a1]">No. {q.no || d.no}</span> : null}{q.contractAt ? <Chip tone="success">계약서 만듦</Chip> : null}</span>}
        title={q.title || d.title || q.site || "견적서"}
        sub={[customer, q.date || d.date ? `견적일 ${dayShort(q.date || d.date)}` : "", r.updated ? `저장 ${msText(r.updated)}` : ""].filter(Boolean).join(" · ")}
        right={<span className="flex items-center gap-2">{meta?.canEditQuote && <a href={editHref} className={smallGhost}>고치기</a>}<MoreMenu items={[
          meta?.canEditContract && { label: "이 견적으로 계약서 만들기", sub: "손님·현장·항목·대금 비율을 채워 둬요", onClick: () => { window.location.href = toContract; } },
          meta?.canApprove && approved && { label: "대표 승인 풀기", onClick: () => void approve(false), danger: true },
          { label: "손님께 보내는 견적서", sub: "견적서 도구와 같은 그림, 카톡 보내기·저장", onClick: () => setPaper(true) },
          meta?.canEditQuote && { label: "복제해서 새 견적서", sub: "승인은 빼고 오늘 날짜·새 번호로", onClick: duplicate },
          { label: "견적서 도구에서 열기", sub: "예전 화면", onClick: () => window.open(CONTRACT_APP.quote, "_blank", "noopener") },
          { label: "견적 요약 복사", sub: "손님·현장·금액", onClick: () => void copySummary() },
          meta?.canEditQuote && { label: "견적서 지우기", sub: "보관함에 남아요", onClick: () => void remove(), danger: true },
        ]} /></span>}
      />
      <NoticeLine n={say.notice} />

      <DetailLayout
        main={<>
          <Slot n={1}>
            {phone ? <ContactBar phone={phone} name={customer ? `${customer} 손님` : "손님"} /> : null}
            <div className="grid gap-1 rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(17,24,39,0.05)]">
              <p className="text-[13px] font-semibold text-[#8b95a1]">견적 금액{vat ? ` · ${vat}` : ""}</p>
              <p className="text-[28px] font-bold leading-tight tabular-nums text-[#191f28]">{won(d.total) || "금액 없음"}</p>
              <p className="text-[13px] text-[#8b95a1]">항목 합 {won(calc.sum)}{calc.disc ? ` − 할인 ${won(calc.disc)}` : ""}{q.roundDown ? " (만원 미만 절사 포함)" : ""}</p>
              {(calc.mode === "add" || calc.mode === "incl") && <p className="text-[13px] text-[#8b95a1]">공급가액 {won(calc.supply)} · 부가세 {won(calc.vat)}</p>}
              {calc.mode === "excl" && calc.ref > 0 && <p className="text-[13px] text-[#8b95a1]">부가세 포함 시(참고) {won(calc.ref)}</p>}
              {calc.total !== d.total && <p className="text-[13px] font-semibold text-[#a35c00]">항목으로 다시 계산하면 {won(calc.total)}이에요. 저장된 금액과 달라요.</p>}
            </div>
            <NextCard tone={approved ? "done" : "wait"} title={approved ? "대표 승인됨" : undefined}
              text={approved ? `${msText(q.approval?.at)}에 대표 승인·서명했어요. 손님이 좋다고 하면 계약서로 이어 가요.`
                : meta?.canApprove ? "아직 대표 승인 전이에요. 내용을 확인하고 승인해요." : "아직 대표 승인 전이에요. 사장님이 승인해요."}
              action={<div className="grid gap-2">
                {meta?.canApprove && !approved && (meta.hasSig
                  ? <button type="button" className={`${btn} w-full`} disabled={busy} onClick={() => void approve(true)}>대표 승인</button>
                  : <p className="text-[13px] text-[#a35c00]">사장님 서명이 아직 없어 승인할 수 없어요. 계약서 앱 설정에서 서명을 한 번 그려 두세요.</p>)}
                {meta?.canEditContract && approved && <a href={toContract} className={`${btn} w-full`}>이 견적으로 계약서 만들기</a>}
                <button type="button" onClick={() => setPaper(true)} className={`${ghostOnWhite} w-full`}><Icon name="doc" size={18} />손님께 보내는 견적서 보기·보내기</button>
                {lead && <a href={withAs(`/admin/leads/${lead}`)} className={`${ghostOnWhite} w-full`}>상담으로 돌아가기</a>}
              </div>} />
            {lead && <p className="-mt-1 px-1 text-[13px] text-[#8b95a1]">손님께 보냈다면 상담 화면에서 &lsquo;견적 보냈어요&rsquo;를 눌러 주세요. 금액이 미리 채워져 있어요.</p>}
          </Slot>
          <Slot n={3}>
            <Group title={<>항목 <span className="font-medium text-[#8b95a1]">{items.length}개</span></>} footer="줄 금액은 단가 × 수량이에요.">
              {items.length ? items.map((it, i) => {
                const line = num(it.price) * (it.qty ? num(it.qty) : 0);
                return <Row key={it.id ?? i} title={it.name || `항목 ${i + 1}`}
                  sub={[it.spec, it.qty ? `${it.qty}${it.unit ? ` ${it.unit}` : ""}` : "", it.price ? `단가 ${won(num(it.price))}` : ""].filter(Boolean).join(" · ") || undefined}
                  right={line ? won(line) : undefined} />;
              }) : <li className="px-4 py-4 text-[14px] text-[#8b95a1]">항목이 없어요.</li>}
            </Group>
            {(q.stages ?? []).length > 0 && (
              <Group title="대금 나눠 받기">
                {(q.stages ?? []).map((s, i) => <Row key={s.id ?? i} title={s.name || `${i + 1}차`} sub={s.when || undefined} right={s.pct ? `${s.pct}%` : undefined} />)}
              </Group>
            )}
            <Lines title="포함" text={q.include} />
            <Lines title="제외" text={q.exclude} />
            <Lines title="비고" text={q.remarks} />
          </Slot>
        </>}
        side={<>
          <Slot n={2}>
            <Group title="현장">
              <KV k="주소" v={q.site || d.site} />
              <KV k="유형" v={(() => { const t = q.siteType || d.siteType; return t ? SITE_TYPE[t] ?? t : undefined; })()} />
              <KV k="면적" v={q.area ? (/^[0-9.]+$/.test(q.area) ? `${q.area}평` : q.area) : undefined} />
              <KV k="층" v={q.floor} />
              <KV k="엘리베이터" v={q.elevator} />
              <KV k="주차" v={q.parking} />
              <KV k="작업 시간" v={q.workTime} />
              <KV k="일정" v={q.schedule} />
            </Group>
            <Group title="손님">
              <KV k="구분" v={q.customerType ? CLIENT_KIND[q.customerType] ?? q.customerType : undefined} />
              <KV k="이름·상호" v={customer} />
              <KV k="대표" v={q.custCeo} />
              <KV k="사업자번호" v={q.custRegno} />
              <KV k="업종" v={q.bizKind} />
              <KV k="이메일" v={q.custEmail} />
            </Group>
            <Group title="견적 조건">
              <KV k="업체 기준" v={q.partner?.name} sub={q.partner?.pct ? `할인 ${q.partner.pct}%${q.partner.auto === false ? " (금액 직접 고침)" : ""}` : undefined} />
              <KV k="부가세" v={vat} />
              <KV k="유효 기간" v={q.validDays && q.validDays !== "0" ? `${q.validDays}일` : undefined} />
              <KV k="증빙" v={q.proof ? PROOF[q.proof] ?? q.proof : undefined} sub={q.proofWhen ? PROOF_WHEN[q.proofWhen] ?? q.proofWhen : undefined} />
              <KV k="입금 계좌" v={q.account} />
            </Group>
          </Slot>
        </>}
      />
      <QuotePaper id={id} open={paper} onClose={() => setPaper(false)} name={customer || q.site || "견적"} />
    </Page>
  );
}
