"use client";

// 계약서 한 장: 계약서 앱의 계약 내용과 서명 진행(서명 요청·본인인증 기록·변경 계약·완료 확인·서류)을 한 화면에.
// 작성 중 계약서는 '고치기'(새 화면)로, 서명 요청·변경 계약·완료 확인은 계약서 앱 버튼으로.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CONTRACT_APP } from "../../../adminLinks";
import {
  ACCESS_STATUS, CHECK_LABEL, CLIENT_KIND, CONTRACT_STATUS, IDV_RESULT, PAPER_KIND, PAY_KIND, REQ_STATUS, VAT_LABEL,
  contractSum, dayShort, msText, num, reqText, won, type ContractDetail, type ContractData, type DocMeta,
} from "@/lib/docsShared";
import { useBase, useLeadParam, withAs } from "../../form";
import { Chip, ContactBar, DetailLayout, Empty, Group, Icon, MoreMenu, NextCard, Notice, Page, PageHead, Row, Skeleton, Slot, btn, ghostOnWhite, smallGhost, useNotice, NoticeLine, type ChipTone } from "../../../ds";

/** 이름: 값 한 줄(값이 없으면 안 그림) */
function KV({ k, v, sub }: { k: string; v?: React.ReactNode; sub?: React.ReactNode }) {
  if (v === undefined || v === null || v === "") return null;
  return (
    <li className="flex items-start justify-between gap-4 px-4 py-3">
      <span className="shrink-0 text-[14px] text-[#6b7684]">{k}</span>
      <span className="min-w-0 text-right text-[15px] font-medium leading-snug text-[#191f28] [overflow-wrap:anywhere]">{v}{sub ? <span className="block text-[13px] font-normal text-[#8b95a1]">{sub}</span> : null}</span>
    </li>
  );
}

const statusChip = (s: string): { text: string; tone: ChipTone } => ({ text: CONTRACT_STATUS[s] ?? s, tone: s === "signed" ? "success" : s === "void" ? "neutral" : "warn" });

export default function ContractView({ id }: { id: string }) {
  const [r, setR] = useState<ContractDetail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [meta, setMeta] = useState<DocMeta | null>(null);
  const [making, setMaking] = useState(false);
  const say = useNotice();
  const router = useRouter();
  const base = useBase();
  const lead = useLeadParam();
  const back = lead ? { href: `/admin/leads/${lead}`, label: "상담" } : { href: "/admin/docs", label: "계약·견적" };
  useEffect(() => {
    fetch("/api/admin/docs/meta", { cache: "no-store" }).then((x) => x.json()).then(setMeta).catch(() => undefined);
    fetch(`/api/admin/docs/c/${id}`, { cache: "no-store" })
      .then(async (x) => ({ ok: x.ok, body: await x.json().catch(() => null) }))
      .then(({ ok, body }) => (ok && body ? setR(body as ContractDetail) : setErr(body?.error ?? "계약서를 불러오지 못했어요.")))
      .catch(() => setErr("계약서를 불러오지 못했어요. 인터넷 연결을 확인해 주세요."));
  }, [id]);

  if (err) return <Page><PageHead section="contract" back={back} title="계약서" /><Notice tone="danger">{err}</Notice></Page>;
  if (!r) return <Page><PageHead section="contract" back={back} title="계약서" /><Skeleton rows={5} /></Page>;

  const c: ContractData = r.data;
  const lim = r.role === "leader";
  const items = c.items ?? [];
  const sum = items.reduce((s, it) => s + (typeof it.price === "number" ? it.price : 0), 0);
  const paid = (c.payments ?? []).reduce((s, p) => s + num(p.amount), 0);
  const req = r.requests.find((x) => x.status !== "void");
  const alerts = r.idvLog.filter((x) => !x.seen && IDV_RESULT[x.result]?.[1] === "bad").length;
  const client = c.client ?? {};
  const shownName = client.bizname || c.fill?.bizname || client.name || c.fill?.name || "";
  const phone = client.phone || c.fill?.phone || "";
  const period = c.work?.start ? `${dayShort(c.work.start)}${c.work.end && c.work.end !== c.work.start ? ` ~ ${dayShort(c.work.end)}` : ""}` : "";
  const time = c.work?.tFrom ? `${c.work.tFrom}${c.work.tTo ? ` ~ ${c.work.tTo}` : ""}` : "";

  // 지금 할 일 한 줄
  const next = alerts ? { tone: "urgent" as const, text: `계약서와 다른 분이 본인인증한 기록이 ${alerts}건 있어요. 아래 '본인인증 기록'을 보고 손님께 확인해 주세요. 확인 표시는 계약서 앱에서 해요.` }
    : r.status === "signed" && !c.done ? (r.site
        ? { tone: "none" as const, text: "서명이 끝난 계약이에요. 공사 소식·사진은 현장 일지에 올리고, 공사가 끝나면 계약서 앱에서 완료 확인 서명을 받아요." }
        : { tone: r.canMakeSite ? "urgent" as const : "none" as const, text: r.canMakeSite ? "서명이 끝났어요. 현장 일지를 만들면 공사 일정·팀장·사진을 이어서 챙길 수 있어요." : "서명이 끝난 계약이에요. 현장 일지는 현장을 맡은 분이 만들어요." })
    : c.done ? { tone: "done" as const, text: `공사 완료 확인이 끝났어요${c.done.date ? ` (${dayShort(c.done.date)})` : ""}.` }
    : req ? { tone: "wait" as const, text: req.viewed ? "손님이 서명 링크를 열어봤어요. 서명을 기다리는 중이에요." : "손님이 아직 서명 링크를 열지 않았어요. 필요하면 다시 알려 주세요." }
    : { tone: "wait" as const, text: "작성 중인 계약서예요. 내용을 확인하고 계약서 앱에서 손님께 서명 요청을 보내요." };
  const canEdit = Boolean(meta?.canEditContract) && r.status !== "signed" && r.status !== "void";
  const editHref = withAs(`/admin/docs/c/${id}/edit`);

  // 서명 끝난 계약서로 현장 일지 만들기(같은 계약 번호 현장이 있으면 그 현장으로)
  async function makeSite() {
    setMaking(true);
    say.clear();
    try {
      const x = await fetch("/api/admin/sites/from-contract", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ contractId: id }) });
      const d = await x.json();
      if (!x.ok) throw new Error(d.error);
      router.push(withAs(`${base}/sites/${d.id}`));
    } catch (e) {
      say.err(e instanceof Error && e.message ? e.message : "현장 일지를 만들지 못했어요.");
      setMaking(false);
    }
  }

  async function copyLink() {
    if (!c.reqLink) return;
    try { await navigator.clipboard.writeText(c.reqLink); say.ok("서명 링크를 복사했어요."); } catch { say.info(c.reqLink); }
  }

  return (
    <Page wide>
      <PageHead section="contract" back={back}
        eyebrow={<span className="flex items-center gap-1.5"><Chip tone={statusChip(r.status).tone}>{statusChip(r.status).text}</Chip>{c.vat && !lim ? <Chip>{VAT_LABEL[c.vat] ?? c.vat}</Chip> : null}{c.no ? <span className="text-[13px] text-[#8b95a1]">No. {c.no}</span> : null}</span>}
        title={c.title || c.site?.addr || "계약서"}
        sub={[shownName, period ? `공사 ${period}` : "", c.date ? `계약일 ${dayShort(c.date)}` : ""].filter(Boolean).join(" · ")}
        right={<span className="flex items-center gap-2">{canEdit && <a href={editHref} className={smallGhost}>고치기</a>}<MoreMenu items={[
          { label: "계약서 앱에서 열기", sub: "고치기·서명 요청·변경 계약·완료 확인", onClick: () => window.open(CONTRACT_APP.home, "_blank", "noopener") },
          !lim && !!c.reqLink && { label: "서명 링크 복사", sub: "손님께 다시 보낼 때", onClick: () => void copyLink() },
        ]} /></span>}
      />
      <NoticeLine n={say.notice} />

      <DetailLayout
        main={<>
          <Slot n={1}>
            {phone ? <ContactBar phone={phone} name={shownName ? `${shownName}${client.kind === "biz" ? "" : " 손님"}` : "손님"} /> : null}
            <NextCard tone={next.tone} text={next.text} action={
              <div className="grid gap-2">
                {r.status === "signed" && r.site && <a href={withAs(`${base}/sites/${r.site.id}`)} className={`${btn} w-full`}>현장 일지 열기</a>}
                {r.status === "signed" && !r.site && r.canMakeSite && <button type="button" disabled={making} onClick={() => void makeSite()} className={`${btn} w-full`}>{making ? "만드는 중…" : "현장 일지 만들기"}</button>}
                {canEdit && !req && <a href={editHref} className={`${btn} w-full`}>계약서 고치기</a>}
                <a href={CONTRACT_APP.home} target="_blank" rel="noopener noreferrer" className={`${ghostOnWhite} w-full`}>{canEdit && !req ? "계약서 앱에서 서명 요청 보내기" : "계약서 앱에서 열기"}<Icon name="ext" size={16} /></a>
              </div>} />
          </Slot>

          <Slot n={3}>
            <Group title="공사">
              <KV k="공사명" v={c.work?.name} />
              <KV k="공사 기간" v={period} sub={time ? `작업 시간 ${time}` : undefined} />
              <KV k="현장 주소" v={c.site?.addr} />
              <KV k="건물" v={[c.site?.type === "etc" ? c.site?.typeEtc : c.site?.type, c.site?.py ? `${c.site.py}평` : "", c.site?.m2 ? `${c.site.m2}㎡` : "", c.site?.year ? `${c.site.year}년` : ""].filter(Boolean).join(" · ")} />
              <KV k="작업자" v={(c.staff ?? []).join(", ")} />
              <KV k="일정 메모" v={c.schedMemo} />
            </Group>

            <Group title={<>작업 범위 <span className="font-medium text-[#8b95a1]">{items.length}개</span></>} footer={lim ? "팀장 화면에는 금액이 보이지 않아요(계약서 앱과 같아요)." : "금액은 계약서에 적힌 항목 금액을 더한 값이에요. 부가세·할인 반영은 계약서 원본을 따라요."}>
              {items.length ? items.map((it, i) => (
                <Row key={i} title={it.name || `항목 ${i + 1}`} sub={[it.desc, [it.qty, it.unit].filter(Boolean).join(" "), it.waste ? `폐기물 ${it.waste}` : ""].filter(Boolean).join(" · ") || undefined}
                  right={!lim && typeof it.price === "number" ? won(it.price) : undefined} />
              )) : <li className="px-4 py-4 text-[14px] text-[#8b95a1]">항목이 없어요.</li>}
              {!lim && items.length > 0 && <Row title="항목 합계" strong right={won(sum)} rightSub={c.vat ? VAT_LABEL[c.vat] : undefined} />}
              {!lim && c.discount ? <Row title="할인" right={`-${won(c.discount)}`} /> : null}
              {!lim && c.discount ? <Row title="할인 뒤 금액" strong right={won(contractSum(c))} rightSub="참고" /> : null}
            </Group>

            {!lim && (
              <Group title="대금">
                <KV k="계약금" v={c.pay?.dep !== undefined ? `${c.pay.dep}%` : undefined} />
                <KV k="중도금" v={c.pay?.mid ? `${c.pay.mid}%` : undefined} sub={c.pay?.midWhen || undefined} />
                <KV k="잔금" v={c.pay?.bal !== undefined ? `${c.pay.bal}%` : undefined} sub={c.pay?.balDays !== undefined ? `잔금 기한 ${c.pay.balDays}일` : undefined} />
                {(c.payments ?? []).map((p, i) => (
                  <Row key={p.id ?? i} lead={<span aria-hidden className="mt-[8px] h-2 w-2 shrink-0 self-start rounded-full bg-[#1f9d55]" />}
                    title={`${PAY_KIND[p.kind ?? ""] ?? p.kind ?? "받은 돈"} 받음`} sub={[p.date ? dayShort(p.date) : "", p.method, p.payer, p.memo].filter(Boolean).join(" · ") || undefined} right={won(num(p.amount))} />
                ))}
                {(c.payments ?? []).length > 0 && <Row title="받은 돈 합계" strong right={won(paid)} />}
              </Group>
            )}

            {(c.special ?? []).length > 0 && (
              <Group title="특약">
                {(c.special ?? []).map((t, i) => <li key={i} className="px-4 py-3 text-[15px] leading-relaxed text-[#191f28]">{i + 1}. {t}</li>)}
              </Group>
            )}

            <Group title="계약 조건" footer="숫자는 계약서에 저장된 값 그대로예요(단위·조항 문구는 계약서 앱의 계약서 화면에서 확인해 주세요).">
              <KV k="취소" v={c.cancel ? [c.cancel.days !== undefined ? `기준 ${c.cancel.days}일` : "", c.cancel.before !== undefined ? `기준 전 ${c.cancel.before}` : "", c.cancel.after !== undefined ? `기준 뒤 ${c.cancel.after}` : "", c.cancel.refund !== undefined ? `환불 ${c.cancel.refund}` : ""].filter(Boolean).join(" · ") : undefined} />
              <KV k="지체" v={[c.delay !== undefined ? `지연 ${c.delay}` : "", c.late !== undefined ? `지체상금 ${c.late}` : ""].filter(Boolean).join(" · ")} />
              <KV k="하자 보수" v={c.defectM !== undefined ? `${c.defectM}개월` : undefined} />
              <KV k="완료 확인 기간" v={c.confirmDays !== undefined ? `${c.confirmDays}일` : undefined} />
              <KV k="미리 알림" v={c.noticeDays !== undefined ? `${c.noticeDays}일 전` : undefined} />
              <KV k="폐기물" v={c.waste} sub={c.wasteNote || undefined} />
              <KV k="남길 것" v={c.keep} />
            </Group>

            {c.check && Object.keys(c.check).length > 0 && (
              <Group title="현장 확인" footer="항목 이름은 아직 계약서 앱 원본 문구와 맞춰 보지 못했어요.">
                {Object.entries(c.check).map(([k, v]) => (
                  <Row key={k} title={CHECK_LABEL[k] ?? k} right={typeof v === "boolean" ? <Chip tone={v ? "success" : "neutral"}>{v ? "확인" : "안 함"}</Chip> : String(v)} />
                ))}
              </Group>
            )}
          </Slot>
        </>}
        side={<>
          <Slot n={2}>
            <Group title="서명 진행">
              {r.requests.length ? r.requests.map((x, i) => (
                <Row key={i} title="계약서 서명" chip={{ text: reqText(x), tone: x.status === "signed" ? "success" : x.status === "void" ? "neutral" : "warn" }}
                  sub={[x.created ? `보냄 ${msText(x.created)}` : "", x.viewed ? `열어봄 ${msText(x.viewed)}` : "", x.signed ? `서명 ${msText(x.signed)}` : ""].filter(Boolean).join(" · ") || undefined}
                  meta={[x.signer ? `서명한 분 ${x.signer}` : "", x.status !== "signed" && x.expires ? `링크 기한 ${msText(x.expires)}` : ""].filter(Boolean).join(" · ") || undefined} />
              )) : <li className="px-4 py-4 text-[14px] text-[#8b95a1]">서명 요청을 아직 보내지 않았어요.</li>}
              {r.changes.map((x) => (
                <Row key={`co-${x.no}`} title={`변경 계약 ${x.no}`} chip={{ text: REQ_STATUS[x.status] ?? x.status, tone: x.status === "signed" ? "success" : "warn" }}
                  sub={[x.created ? `보냄 ${msText(x.created)}` : "", x.signed ? `서명 ${msText(x.signed)}` : ""].filter(Boolean).join(" · ") || undefined} />
              ))}
              {r.doneSigns.map((x, i) => (
                <Row key={`d-${i}`} title="공사 완료 확인" chip={{ text: REQ_STATUS[x.status] ?? x.status, tone: x.status === "signed" ? "success" : "warn" }}
                  sub={[x.created ? `보냄 ${msText(x.created)}` : "", x.signed ? `서명 ${msText(x.signed)}` : ""].filter(Boolean).join(" · ") || undefined} />
              ))}
              {c.done && <Row title="완료 확인" chip={{ text: "끝남", tone: "success" }} sub={[c.done.date ? dayShort(c.done.date) : "", c.done.signer, c.done.via, c.done.memo].filter(Boolean).join(" · ") || undefined} />}
            </Group>

            {!lim && (r.idvLog.length > 0 || c.idv) && (
              <Group title={<>본인인증 기록{alerts ? <Chip tone="danger">확인 필요 {alerts}</Chip> : null}</>} footer="'확인했어요' 표시는 계약서 앱에서 해요. 이름·생년월일은 여기서 보이지 않아요.">
                {c.idv?.at && <Row title="본인인증" sub={`${c.idv.at.slice(0, 16).replace("T", " ")}${c.idv.test ? " · 테스트 인증" : ""}`} right={<Chip tone="success">완료</Chip>} />}
                {r.idvLog.slice(0, 8).map((x, i) => {
                  const m = IDV_RESULT[x.result] ?? [x.result, ""];
                  return <Row key={i} title={<span className={m[1] === "bad" ? "text-[#d22030]" : m[1] === "good" ? "text-[#0e7a3e]" : ""}>{m[0]}</span>}
                    sub={[msText(x.at), x.src === "screen" ? "고객 화면 보고" : "", x.test ? "테스트 인증" : "", x.cur === false ? "이전 링크" : ""].filter(Boolean).join(" · ")}
                    right={!x.seen && m[1] === "bad" ? <Chip tone="danger">새로</Chip> : undefined} />;
                })}
              </Group>
            )}

          </Slot>
          <Slot n={4}>
            <Group title="손님">
              <KV k="구분" v={client.kind ? CLIENT_KIND[client.kind] ?? client.kind : undefined} />
              <KV k="상호" v={client.bizname || c.fill?.bizname} />
              <KV k="이름" v={client.name || c.fill?.name} />
              <KV k="사업자번호" v={client.bizno} />
              <KV k="생년월일" v={client.birth || c.fill?.birth} />
              <KV k="주소" v={client.addr || c.fill?.addr} />
              {!phone && !client.name && !c.fill?.name ? <li className="px-4 py-3 text-[14px] text-[#8b95a1]">손님 정보가 가려져 있어요.</li> : null}
            </Group>

            {(r.papers.length > 0 || r.access || r.progress.link || r.progress.posts > 0 || r.files.length > 0) && (
              <Group title="딸린 것">
                {r.papers.map((p, i) => <Row key={`p-${i}`} title={PAPER_KIND[p.kind] ?? p.kind} chip={{ text: REQ_STATUS[p.status] ?? p.status, tone: p.status === "signed" ? "success" : "warn" }} sub={[p.signer, p.signed ? `서명 ${msText(p.signed)}` : p.created ? `보냄 ${msText(p.created)}` : ""].filter(Boolean).join(" · ") || undefined} />)}
                {r.access && <Row title="현장 진입 정보" chip={{ text: ACCESS_STATUS[r.access.status] ?? r.access.status, tone: r.access.status === "filled" ? "success" : "neutral" }} sub={[r.access.filled ? `입력 ${msText(r.access.filled)}` : "", r.access.purge && !r.access.deleted ? `${msText(r.access.purge)} 자동 삭제` : "", r.access.reason].filter(Boolean).join(" · ") || undefined} />}
                {(r.progress.link || r.progress.posts > 0) && <Row title="손님 진행 공유" sub={[r.progress.link ? `링크 열람 ${r.progress.link.views}번` : "링크 없음", `소식 ${r.progress.posts}개`].join(" · ")} />}
                {r.files.length > 0 && <Row title="첨부 사진·서류" sub={Object.entries(r.files.reduce<Record<string, number>>((m, f) => ({ ...m, [f.kind]: (m[f.kind] ?? 0) + 1 }), {})).map(([k, n]) => `${k} ${n}`).join(" · ")} />}
              </Group>
            )}

            {c.sup && (
              <Group title="공급자(다다철거)">
                <KV k="상호" v={[c.sup.name, c.sup.brand].filter(Boolean).join(" · ")} />
                <KV k="대표" v={c.sup.rep} />
                <KV k="사업자번호" v={c.sup.bizno} />
                <KV k="면허" v={c.sup.lic} />
                <KV k="보험" v={[c.sup.ins, c.sup.insCo, c.sup.insLimit].filter(Boolean).join(" · ")} />
                <KV k="입금 계좌" v={c.sup.bank ? `${c.sup.bank} ${c.sup.acct ?? ""}${c.sup.holder ? ` (${c.sup.holder})` : ""}` : undefined} />
              </Group>
            )}

            {r.role === "owner" && ((c.costs ?? []).length > 0 || (c.crewWage && Object.keys(c.crewWage).length > 0)) && (
              <Group title="사장님만 보는 것" footer="원가·인건비는 실장·팀장 화면에 보이지 않아요.">
                {(c.costs ?? []).map((x, i) => <Row key={x.id ?? i} title={x.label || "비용"} sub={x.memo || undefined} right={won(num(x.amount))} />)}
                {c.crewWage && Object.entries(c.crewWage).map(([n, w]) => <Row key={`w-${n}`} title={`${n} 일당`} right={won(num(w))} />)}
              </Group>
            )}
          </Slot>
        </>}
      />
      {!items.length && !c.title && <Empty title="내용이 거의 없는 계약서예요" text="계약서 앱에서 작성 중일 수 있어요." />}
    </Page>
  );
}
