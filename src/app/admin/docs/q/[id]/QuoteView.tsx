"use client";

// 견적서 한 장: 견적서 도구가 저장한 내용을 그대로 보여 준다(다시 계산하지 않음). 고치기·대표 승인은 견적서 도구에서.
import { useEffect, useState } from "react";
import { CONTRACT_APP } from "../../../adminLinks";
import { CLIENT_KIND, VAT_LABEL, dayShort, msText, num, won, type QuoteDetail } from "@/lib/docsShared";
import { Chip, ContactBar, DetailLayout, Group, Icon, MoreMenu, NextCard, Notice, Page, PageHead, Row, Skeleton, Slot, ghostOnWhite, useNotice, NoticeLine } from "../../../ds";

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
  const say = useNotice();
  useEffect(() => {
    fetch(`/api/admin/docs/q/${id}`, { cache: "no-store" })
      .then(async (x) => ({ ok: x.ok, body: await x.json().catch(() => null) }))
      .then(({ ok, body }) => (ok && body ? setR(body as QuoteDetail) : setErr(body?.error ?? "견적서를 불러오지 못했어요.")))
      .catch(() => setErr("견적서를 불러오지 못했어요. 인터넷 연결을 확인해 주세요."));
  }, [id]);

  const head = <PageHead section="contract" back={{ href: "/admin/docs?tab=q", label: "계약·견적" }} title="견적서" />;
  if (err) return <Page>{head}<Notice tone="danger">{err}</Notice></Page>;
  if (!r) return <Page>{head}<Skeleton rows={5} /></Page>;

  const d = r.data;
  const q = d.quote ?? {};
  const items = q.items ?? [];
  const approved = Boolean(q.approval?.at);
  const vat = q.vat ? VAT_LABEL[q.vat] ?? q.vat : d.vatLabel;
  const customer = q.customer || d.customer || "";
  const phone = q.phone ?? "";

  async function copySummary() {
    const text = [`견적서 ${q.no || d.no || ""}`.trim(), `손님: ${customer}`, `현장: ${q.site || d.site || ""}${q.siteType ? ` (${q.siteType})` : ""}`, `견적 금액: ${won(d.total)} ${vat ?? ""}`.trim()].join("\n");
    try { await navigator.clipboard.writeText(text); say.ok("견적 요약을 복사했어요."); } catch { say.info(text); }
  }

  return (
    <Page wide>
      <PageHead section="contract" back={{ href: "/admin/docs?tab=q", label: "계약·견적" }}
        eyebrow={<span className="flex items-center gap-1.5"><Chip tone={approved ? "success" : "neutral"}>{approved ? "대표 승인" : "승인 전"}</Chip>{q.sample ? <Chip>예시 견적</Chip> : null}{(q.no || d.no) ? <span className="text-[13px] text-[#8b95a1]">No. {q.no || d.no}</span> : null}</span>}
        title={q.title || d.title || q.site || "견적서"}
        sub={[customer, q.date || d.date ? `견적일 ${dayShort(q.date || d.date)}` : "", r.updated ? `저장 ${msText(r.updated)}` : ""].filter(Boolean).join(" · ")}
        right={<MoreMenu items={[
          { label: "견적서 도구에서 열기", sub: "고치기·대표 승인·PDF", onClick: () => window.open(CONTRACT_APP.quote, "_blank", "noopener") },
          { label: "견적 요약 복사", sub: "손님·현장·금액", onClick: () => void copySummary() },
        ]} />}
      />
      <NoticeLine n={say.notice} />

      <DetailLayout
        main={<>
          <Slot n={1}>
            {phone ? <ContactBar phone={phone} name={customer ? `${customer} 손님` : "손님"} /> : null}
            <div className="grid gap-1 rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(17,24,39,0.05)]">
              <p className="text-[13px] font-semibold text-[#8b95a1]">견적 금액{vat ? ` · ${vat}` : ""}</p>
              <p className="text-[28px] font-bold leading-tight tabular-nums text-[#191f28]">{won(d.total) || "금액 없음"}</p>
              <p className="text-[13px] text-[#8b95a1]">견적서 도구가 계산해 저장한 금액이에요.{q.roundDown ? " 끝자리 버림 켜짐." : ""}{q.discount ? ` 할인 ${q.discount}` : ""}</p>
            </div>
            <NextCard tone={approved ? "done" : "none"} title={approved ? "대표 승인됨" : undefined}
              text={approved ? `${msText(q.approval?.at)}에 대표 승인·서명했어요. 손님께 보내고 계약서로 이어 가요.` : "아직 대표 승인 전이에요. 견적서 도구에서 내용을 확인하고 승인해요."}
              action={<a href={CONTRACT_APP.quote} target="_blank" rel="noopener noreferrer" className={`${ghostOnWhite} w-full`}>견적서 도구에서 열기<Icon name="ext" size={16} /></a>} />
          </Slot>
          <Slot n={3}>
            <Group title={<>항목 <span className="font-medium text-[#8b95a1]">{items.length}개</span></>} footer="줄 금액은 단가 × 수량이에요. 합계는 위 견적 금액(견적서 도구 계산값)을 따라요.">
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
              <KV k="유형" v={q.siteType || d.siteType} />
              <KV k="면적" v={q.area} />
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
              <KV k="부가세" v={vat} />
              <KV k="유효 기간" v={q.validDays ? `${q.validDays}일` : undefined} />
              <KV k="증빙" v={q.proof} sub={q.proofWhen || undefined} />
              <KV k="입금 계좌" v={q.account} />
            </Group>
          </Slot>
        </>}
      />
    </Page>
  );
}
