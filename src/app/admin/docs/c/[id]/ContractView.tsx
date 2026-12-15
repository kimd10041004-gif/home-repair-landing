"use client";

// 계약서 한 장: 계약서 앱의 계약 내용과 서명 진행(서명 요청·본인인증 기록·변경 계약·완료 확인·서류)을 한 화면에.
// 고치기·서명 요청·추가 공사(변경 계약)·본문 보기는 여기서. 손님 서명·본인인증 화면과 '이 휴대폰으로 바로 서명받기'는 계약서 앱 그대로.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CONTRACT_APP } from "../../../adminLinks";
import {
  ACCESS_STATUS, CHECK_ITEMS, CHECK_LABEL, CLIENT_KIND, CONSENT_LABEL, CONTRACT_STATUS, IDV_RESULT, PAPER_KIND, PAY_KIND, REQ_STATUS, VAT_LABEL, WASTE,
  consentKeys, contractCalc, contractMissing, dayShort, msText, num, payState, reqText, won, ymdKst, type ContractDetail, type ContractData, type DocMeta,
} from "@/lib/docsShared";
import { useBase, useLeadParam, withAs } from "../../form";
import { DocOverlay, DocPaper } from "../../DocPaper";
import { SideButton } from "../../../SidePane";
import ChangeOrders from "./ChangeOrders";
import PartnerJob from "./PartnerJob";
import { DoneCard, PayCard, ProfitCard, type PayOpen } from "./ContractMoney";
import { contractBlocks, type BodyBlock } from "@/lib/contractBody";
import { ask, ErrorState, Chip, ContactBar, DetailLayout, Empty, Group, Icon, MoreMenu, NextCard, Notice, Page, PageHead, Row, Sheet, Skeleton, Slot, btn, btnBlock, ghostOnWhite, smallGhost, useNotice, NoticeLine, type ChipTone } from "../../../ds";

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
  const [openedAt] = useState(() => Date.now()); // 추가 공사 서명 링크 기간 비교(화면 연 때 기준)
  const [meta, setMeta] = useState<DocMeta | null>(null);
  const [making, setMaking] = useState(false);
  const [tick, setTick] = useState(0);
  // 입금 기록·완료확인서 창(지금 할 일 카드에서도 연다)
  const [payOpen, setPayOpen] = useState<PayOpen>(null);
  const [doneOpen, setDoneOpen] = useState(false);
  // 방금 만든 서명 링크(카톡으로 보낼 글과 함께)
  const [sent, setSent] = useState<{ link: string; text: string; hash: string } | null>(null);
  // 계약서 본문(계약서 앱과 같은 조항·별지) / 완료확인서
  const [doc, setDoc] = useState<{ kind: "body" | "done"; blocks: BodyBlock[] | null; err?: string } | null>(null);
  async function openDoc(kind: "body" | "done") {
    setDoc({ kind, blocks: null });
    try {
      const x = await fetch(`/api/admin/docs/c/${id}/body`, { cache: "no-store" });
      const d = await x.json().catch(() => ({}));
      if (!x.ok) { setDoc({ kind, blocks: null, err: d.error ?? "본문을 불러오지 못했어요." }); return; }
      // 오래된 계약서에 빠진 칸이 있어도 본문이 그려지게(계약서 앱 newContract 처음 값으로 빈 칸만 채움, 있는 내용은 그대로)
      const base = { client: {}, site: {}, work: {}, items: [], special: [], check: {}, pay: { dep: 0, mid: 0, bal: 0, midWhen: "", balDays: 0 }, cancel: { days: 3, before: 5, after: 10, refund: 7 }, wasteNote: "", keep: "" };
      const data = { ...base, ...d.data, work: { name: "", ...(d.data?.work ?? {}) } };
      setDoc({ kind, blocks: contractBlocks(data, d.settings, kind === "done" ? { only: "done" } : undefined) });
    } catch { setDoc({ kind, blocks: null, err: "본문을 불러오지 못했어요. 인터넷 연결을 확인해 주세요." }); }
  }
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
  }, [id, tick]);

  if (err) return <Page><PageHead section="contract" back={back} title="계약서" /><ErrorState text={err} onRetry={() => location.reload()} back={back} /></Page>;
  if (!r) return <Page><PageHead section="contract" back={back} title="계약서" /><Skeleton rows={5} /></Page>;

  const c: ContractData = r.data;
  const lim = r.role === "leader";
  const items = c.items ?? [];
  const k = contractCalc(c);
  const paid = (c.payments ?? []).reduce((s, p) => s + num(p.amount), 0);
  const req = r.requests.find((x) => x.status !== "void");
  const alerts = r.idvLog.filter((x) => !x.seen && IDV_RESULT[x.result]?.[1] === "bad").length;
  const client = c.client ?? {};
  const shownName = client.bizname || c.fill?.bizname || client.name || c.fill?.name || "";
  const phone = client.phone || c.fill?.phone || "";
  const period = c.work?.start ? `${dayShort(c.work.start)}${c.work.end && c.work.end !== c.work.start ? ` ~ ${dayShort(c.work.end)}` : ""}` : "";
  const time = c.work?.tFrom ? `${c.work.tFrom}${c.work.tTo ? ` ~ ${c.work.tTo}` : ""}` : "";

  // 서명 요청 전에 비어 있는 칸(작성 중일 때만). 링크를 만들기 전에 미리 알려 주고 그 칸으로 바로 보낸다
  const miss = r.status === "draft" && c.kind !== "plumb" ? contractMissing(c) : [];
  // 손님이 서명했거나 합의한 추가 공사까지 더한 받을 돈, 남은 돈(팀장 화면은 금액을 안 보여 주므로 문구에도 안 넣음)
  const coExt = (r.changes ?? []).filter((x) => x.status === "signed" || x.status === "agreed").reduce((a, x) => a + (Number((x.snap as { total?: unknown } | undefined)?.total) || 0), 0);
  const grand = k.total + coExt;
  const left = Math.max(0, grand - paid);
  const coWait = (r.changes ?? []).filter((x) => x.status === "pending" && (x.expires ?? 0) > openedAt).length;
  const balWhen = num(c.pay?.balDays) ? `완료 확인 후 ${num(c.pay?.balDays)}일 안에` : "완료 확인 날";
  const leftText = lim || !left ? "" : ` 받을 돈이 ${won(left)} 남았어요.`;
  // 계약금·중도금·잔금·추가 공사 단계별 받은 돈과 기한(계약서 앱 payState와 같은 규칙). 설비 업체 계약·팀장 화면은 빼요
  const extDue = (r.changes ?? []).filter((x) => x.status === "signed" || x.status === "agreed").map((x) => String((x.snap as { due?: unknown } | undefined)?.due ?? "")).filter(Boolean).sort()[0];
  const ps = !lim && r.status === "signed" && k.total > 0 && !(c.kind === "plumb" && c.pmode !== "sub")
    ? payState({ total: k.total, pay: c.pay, got: paid, date: c.date, end: c.work?.end, ext: coExt, extDue }, ymdKst(openedAt)) : null;
  const overStage = ps?.stages.find((x) => x.over);
  const stageOf = (key: string) => ps?.stages.find((x) => x.key === key);
  const stageSub = (key: string) => {
    const x = stageOf(key);
    if (!x) return undefined;
    if (!x.rem) return "받았어요";
    return `${x.paid ? `${won(x.paid)} 받음 · ` : ""}${won(x.rem)} 남음${x.due ? ` · ${dayShort(x.due)}${x.over ? " 지남" : "까지"}` : ""}`;
  };
  // 지금 할 일 한 줄
  const next = alerts ? { tone: "urgent" as const, text: `계약서와 다른 분이 본인인증한 기록이 ${alerts}건 있어요. 아래 '본인인증 기록'을 보고 손님께 확인해 주세요. 확인 표시는 계약서 앱에서 해요.` }
    : r.status === "signed" && !c.done && r.site?.status === "done"
      ? { tone: "urgent" as const, text: `현장 일지에서 공사를 완료로 바꿨어요. 손님과 함께 완료확인서를 쓰고 서명을 받아 주세요.${leftText ? `${leftText} 잔금은 ${balWhen} 받기로 했어요.` : ""}` }
    : overStage ? { tone: "urgent" as const, text: `${overStage.label} ${won(overStage.rem)}을 받을 날(${dayShort(overStage.due)})이 지났어요.${ps && ps.out > overStage.rem ? ` 남은 돈은 모두 ${won(ps.out)}이에요.` : ""} 받았으면 '입금 확인'으로 기록하고, 아직이면 손님께 연락해 주세요.` }
    : r.status === "signed" && !c.done && coWait ? { tone: "wait" as const, text: `추가 공사 ${coWait}건이 손님 서명을 기다리고 있어요. 서명하면 계약 금액에 더해져요.` }
    : r.status === "signed" && !c.done ? (r.site
        ? { tone: "none" as const, text: "서명이 끝난 계약이에요. 공사 소식·사진은 현장 일지에 올리고, 공사가 끝나면 완료확인서를 쓰고 손님 서명을 받아요." }
        : { tone: r.canMakeSite ? "urgent" as const : "none" as const, text: r.canMakeSite ? "서명이 끝났어요. 현장 일지를 만들면 공사 일정·팀장·사진을 이어서 챙길 수 있어요." : "서명이 끝난 계약이에요. 현장 일지는 현장을 맡은 분이 만들어요." })
    : r.status === "signed" && c.done && r.extra && !r.extra.doneSig && num(c.tv) >= 2 ? { tone: "urgent" as const, text: `완료확인서를 썼어요${c.done.date ? ` (${dayShort(c.done.date)})` : ""}. 손님 서명이 아직이에요. 아래 완료확인서에서 서명 링크를 보내거나, 현장이면 계약서 앱에서 바로 서명받아요.` }
    : c.done && leftText ? { tone: "urgent" as const, text: `공사 완료 확인이 끝났어요${c.done.date ? ` (${dayShort(c.done.date)})` : ""}.${leftText} 받으면 '입금 확인'으로 기록해 주세요.` }
    : c.done ? { tone: "done" as const, text: `공사 완료 확인이 끝났어요${c.done.date ? ` (${dayShort(c.done.date)})` : ""}.${!lim && (c.payments ?? []).length ? " 받을 돈도 다 받았어요." : ""}` }
    : req ? { tone: "wait" as const, text: req.viewed ? "손님이 서명 링크를 열어봤어요. 서명을 기다리는 중이에요." : "손님이 아직 서명 링크를 열지 않았어요. 필요하면 다시 알려 주세요." }
    : miss.length ? { tone: "urgent" as const, text: `서명 요청을 보내려면 먼저 ${miss.map((m) => m.label).join(", ")}을(를) 채워 주세요.` }
    : { tone: "wait" as const, text: "작성 중인 계약서예요. 내용을 확인하고 '서명 요청 링크 만들기'를 누른 뒤 카톡으로 손님께 보내요." };
  const canEdit = Boolean(meta?.canEditContract) && r.status !== "signed" && r.status !== "void";
  const editHref = withAs(`/admin/docs/c/${id}/edit`);
  // 받은 돈 기록: 대표·실장 / 완료확인서: 대표·실장·담당 팀장(계약서 앱과 같음)
  const canPay = r.role === "owner" || r.role === "manager";
  const canDone = r.status === "signed";
  const coExtSupply = (r.changes ?? []).filter((x) => x.status === "signed" || x.status === "agreed").reduce((a, x) => a + (Number((x.snap as { supply?: unknown } | undefined)?.supply) || 0), 0);
  const payMsgId = (pid: string) => { const i = (c.payments ?? []).findIndex((p) => p.id === pid); if (i >= 0) void payMsg(i); };
  // 계약서 지우기(서명 전, 사진·서류 없는 것만. DB 보관함에 남음)
  async function delContract() {
    if (!(await ask({ title: "이 계약서를 지울까요?", text: "서명 요청 링크가 있으면 함께 취소돼요. 지운 계약서는 보관함에 남아 되살릴 수 있어요.", ok: "지우기", danger: true }))) return;
    const x = await fetch(`/api/admin/docs/c/${id}`, { method: "DELETE" });
    const d = await x.json().catch(() => ({}));
    if (!x.ok) { say.err(d.error ?? "지우지 못했어요."); return; }
    router.push(withAs(lead ? `/admin/leads/${lead}` : "/admin/docs"));
  }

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

  // 서명 요청 링크 만들기(계약서 앱과 같은 확인코드·같은 손님 서명 화면)
  async function makeRequest() {
    if (!(await ask({ title: "서명 요청 링크를 만들까요?", text: "링크를 만든 뒤 계약서를 고치면 그 링크는 취소돼요. 손님께는 다음 화면에서 카톡으로 보내요. 링크는 14일 동안 쓸 수 있어요.", ok: "링크 만들기" }))) return;
    setMaking(true);
    say.clear();
    try {
      const x = await fetch(`/api/admin/docs/c/${id}/request`, { method: "POST" });
      const d = await x.json().catch(() => ({}));
      if (!x.ok) { say.err(d.error ?? "서명 요청을 만들지 못했어요."); return; }
      setSent({ link: d.link, text: d.text, hash: d.hash });
      setTick((n) => n + 1);
    } finally { setMaking(false); }
  }
  async function shareReq(link: string, text: string) {
    if (navigator.share) { try { await navigator.share({ title: "다다철거 계약서", text, url: link }); return; } catch (e) { if (e instanceof Error && e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(`${text}\n${link}`); say.ok("보낼 글과 링크를 복사했어요. 카톡에 붙여 넣어 보내 주세요."); } catch { say.info(`${text}\n${link}`); }
  }
  const reqMsg = (cc: ContractData) => `[${cc.sup?.brand || cc.sup?.name || "다다철거"}] ${(cc.client?.kind === "biz" ? cc.client?.bizname : cc.client?.name) ? `${cc.client?.kind === "biz" ? cc.client?.bizname : cc.client?.name}님, ` : ""}철거공사 계약서입니다. 링크에서 내용을 확인하시고 동의·서명해 주세요.`;

  // 계약서 앱으로만 할 수 있는 일(바로 서명받기·서명 그림 PDF 등): 앱은 계약서 한 장으로 바로 가는 주소가 없어서,
  // 계약 번호를 복사해 두고 앱을 연다(앱 목록 찾기 칸이 계약 번호로도 찾아요).
  async function openAppFor(what: string) {
    window.open(CONTRACT_APP.home, "_blank", "noopener");
    if (!c.no) return;
    try { await navigator.clipboard.writeText(c.no); say.ok(`계약 번호 ${c.no}를 복사했어요. 계약서 앱 목록 찾기 칸에 붙여 넣으면 이 계약서가 나와요. 열어서 ${what}.`); }
    catch { say.info(`계약서 앱 목록 찾기 칸에 ${c.no}를 넣으면 이 계약서가 나와요. 열어서 ${what}.`); }
  }
  // 입금 확인 문자(계약서 앱 payShare와 같은 글)
  async function payMsg(i: number) {
    const p = (c.payments ?? [])[i];
    if (!p) return;
    const got = (c.payments ?? []).slice(0, i + 1).reduce((s2, x) => s2 + num(x.amount), 0);
    const ps2 = payState({ total: k.total, pay: c.pay, got, date: c.date, end: c.work?.end, ext: coExt, extDue }, ymdKst(openedAt));
    const who = client.kind === "biz" ? client.bizname || c.fill?.bizname : client.name || c.fill?.name;
    const d = p.date && /^\d{4}-\d{2}-\d{2}/.test(p.date) ? `${p.date.slice(0, 4)}년 ${Number(p.date.slice(5, 7))}월 ${Number(p.date.slice(8, 10))}일` : "";
    const n = ps2.next;
    const txt = `[${c.sup?.brand || c.sup?.name || "다다철거"}] ${who ? `${who}님, ` : ""}${d ? `${d}에 ` : ""}보내 주신 ${PAY_KIND[p.kind ?? ""] ?? ""} ${won(num(p.amount))} 입금 확인했습니다. 감사합니다.\n`
      + (ps2.out ? `남은 금액: ${won(ps2.out)}${n ? ` (${n.label}${n.due ? `, ${Number(n.due.slice(5, 7))}월 ${Number(n.due.slice(8, 10))}일${n.over ? " 기한" : "까지"}` : ""})` : ""}` : "계약금액을 모두 받았습니다.")
      + `\n공사: ${c.title || c.site?.addr || ""}`;
    if (navigator.share) { try { await navigator.share({ text: txt }); return; } catch (e) { if (e instanceof Error && e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(txt); say.ok("입금 확인 문자를 복사했어요. 카톡이나 문자에 붙여 넣어 보내 주세요."); } catch { say.info(txt); }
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
          !lim && { label: "계약서 본문 보기", sub: "조항·별지 전체, 인쇄·PDF 저장", onClick: () => void openDoc("body") },
          !lim && !!c.done && { label: "완료확인서 보기", sub: "확인 항목·보수할 곳·잔금", onClick: () => void openDoc("done") },
          { label: "계약서 앱에서 열기", sub: c.no ? "계약 번호를 복사해 두고 열어요(앱 찾기 칸에 붙여 넣기)" : "바로 서명받기·서명 그림 있는 PDF", onClick: () => void openAppFor("필요한 일을 해 주세요") },
          !lim && !!c.reqLink && { label: "서명 링크 복사", sub: "손님께 다시 보낼 때", onClick: () => void copyLink() },
          canPay && r.status !== "signed" && !!meta?.canEditContract && { label: "이 계약서 지우기", sub: (r.extra?.files ?? 0) > 0 ? "사진·서류가 붙어 있어 계약서 앱에서만 지워요" : "보관함에 남아요", onClick: () => void delContract() },
        ]} /></span>}
      />
      <NoticeLine n={say.notice} />

      <DetailLayout
        main={<>
          <Slot n={1}>
            {phone ? <ContactBar phone={phone} name={shownName ? `${shownName}${client.kind === "biz" ? "" : " 손님"}` : "손님"} /> : null}
            <NextCard tone={next.tone} text={next.text} action={
              <div className="grid gap-2">
                {overStage && canPay && <button type="button" onClick={() => setPayOpen({ kind: overStage.key })} className={`${btn} w-full`}>{overStage.label} 입금 확인</button>}
                {canEdit && miss.length > 0 && <a href={`${editHref}#sec-${miss[0].sec}`} className={`${btn} w-full`}>{miss[0].label} 채우기</a>}
                {canEdit && r.status === "draft" && c.kind !== "plumb" && <button type="button" disabled={making} onClick={() => void makeRequest()} className={`${miss.length ? ghostOnWhite : btn} w-full`}>{making ? "링크 만드는 중…" : "서명 요청 링크 만들기"}</button>}
                {!lim && r.status === "request" && c.reqLink && <button type="button" onClick={() => void shareReq(c.reqLink as string, reqMsg(c))} className={`${btn} w-full`}>카톡으로 서명 링크 보내기</button>}
                {r.status === "signed" && r.site && <span className="flex gap-2"><a href={withAs(`${base}/sites/${r.site.id}`)} className={`${overStage ? ghostOnWhite : btn} min-w-0 flex-1`}>현장 일지 열기</a><SideButton href={`/admin/sites/${r.site.id}`} className="h-12" /></span>}
                {r.status === "signed" && !r.site && r.canMakeSite && <button type="button" disabled={making} onClick={() => void makeSite()} className={`${btn} w-full`}>{making ? "만드는 중…" : "현장 일지 만들기"}</button>}
                {canEdit && r.status === "draft" && <a href={editHref} className={`${ghostOnWhite} w-full`}>계약서 고치기</a>}
                {!lim && <button type="button" onClick={() => void openDoc("body")} className={`${ghostOnWhite} w-full`}><Icon name="doc" size={18} />계약서 본문 보기</button>}
                {r.status === "signed" && !c.done && canDone && r.site?.status === "done" && <button type="button" onClick={() => setDoneOpen(true)} className={`${btn} w-full`}>완료확인서 쓰기</button>}
                {r.status === "signed" && c.done && r.extra && !r.extra.doneSig && num(c.tv) >= 2 && <a href="#donecard" className={`${btn} w-full`}>완료확인서 서명받기</a>}
                {ps && ps.out > 0 && c.done && !overStage && canPay && <button type="button" onClick={() => setPayOpen({})} className={`${ghostOnWhite} w-full`}>입금 확인</button>}
                <a href={CONTRACT_APP.home} target="_blank" rel="noopener noreferrer" className={`${ghostOnWhite} w-full`}>{r.status === "draft" ? "계약서 앱에서 열기(이 휴대폰으로 바로 서명받기)" : "계약서 앱에서 열기"}<Icon name="ext" size={16} /></a>
              </div>} />
          </Slot>

          <Slot n={3}>
            <Group title="공사">
              <KV k="공사명" v={c.work?.name} />
              <KV k="공사 기간" v={period} sub={time ? `작업 시간 ${time}` : undefined} />
              <KV k="현장 주소" v={c.site?.addr} />
              <KV k="건물" v={[c.site?.type === "기타" ? c.site?.typeEtc || "기타" : c.site?.type, c.site?.py ? `${c.site.py}평` : "", c.site?.m2 ? `${c.site.m2}㎡` : "", c.site?.year ? `${c.site.year}년` : ""].filter(Boolean).join(" · ")} />
              <KV k="작업자" v={(c.staff ?? []).join(", ")} />
              <KV k="일정 메모" v={c.schedMemo} />
            </Group>

            <Group title={<>공사 내역 <span className="font-medium text-[#8b95a1]">{items.length}개</span></>} footer={lim ? "팀장 화면에는 금액이 보이지 않아요(계약서 앱과 같아요)." : "줄 금액은 수량 × 단가예요(계약서 앱과 같은 계산)."}>
              {items.length ? items.map((it, i) => (
                <Row key={i} title={it.name || `항목 ${i + 1}`} sub={[it.desc, [it.qty, it.unit].filter(Boolean).join(" "), !lim && num(it.price) ? `단가 ${won(num(it.price))}` : "", it.waste ? `폐기물 ${it.waste}` : ""].filter(Boolean).join(" · ") || undefined}
                  right={!lim ? won(num(it.qty) * num(it.price)) : undefined} />
              )) : <li className="px-4 py-4 text-[14px] text-[#8b95a1]">항목이 없어요.</li>}
            </Group>

            {!lim && (
              <Group title="계약 금액" footer={k.stamp ? `계약금액이 1,000만원을 넘어 인지세 ${won(k.stamp)}(각자 절반)가 붙어요.` : undefined}>
                <Row title="합계(계약금액)" strong right={won(k.total)} rightSub={VAT_LABEL[c.vat ?? "excl"]} />
                {c.quoteNo ? <Row title="견적서에서 만듦" sub={c.quoteNo} href={(c as { quoteId?: string }).quoteId ? withAs(`/admin/docs/q/${(c as { quoteId?: string }).quoteId}${lead ? `?lead=${lead}` : ""}`) : undefined} right={(c as { quoteId?: string }).quoteId ? <Chip tone="accent">보기</Chip> : undefined} /> : null}
                {c.discount ? <Row title="할인" right={`-${won(num(c.discount))}`} /> : null}
                <Row title="공급가액" right={won(k.supply)} />
                <Row title="부가세" right={c.vat === "none" ? "미적용" : won(k.vat)} />
                {k.pays.dep ? <Row title="계약금" sub={`${num(c.pay?.dep)}% · 계약할 때`} right={won(k.pays.dep)} rightSub={stageSub("dep")} /> : null}
                {k.pays.mid ? <Row title="중도금" sub={`${num(c.pay?.mid)}%${c.pay?.midWhen ? ` · ${c.pay.midWhen}` : ""}`} right={won(k.pays.mid)} rightSub={stageSub("mid")} /> : null}
                {k.pays.bal ? <Row title="잔금" sub={`${num(c.pay?.bal)}% · ${num(c.pay?.balDays) ? `완료 확인 후 ${num(c.pay?.balDays)}일 이내` : "완료 확인 당일"}`} right={won(k.pays.bal)} rightSub={stageSub("bal")} /> : null}
                {coExt > 0 && <Row title="추가 공사" sub={`손님 서명·합의${extDue ? ` · ${dayShort(extDue)} 받기로` : ""}`} right={won(coExt)} rightSub={stageSub("ext")} />}
                {coExt > 0 && <Row title="추가 공사 포함 받을 돈" strong right={won(grand)} />}
                {(c.payments ?? []).length > 0 && <Row title="받은 돈 합계" strong right={won(paid)} rightSub={left > 0 ? `남은 돈 ${won(left)}` : "다 받았어요"} href="#paycard" />}
              </Group>
            )}

            {ps && !lim && <PayCard cid={id} c={c} ps={ps} canPay={canPay} coExt={coExt} open={payOpen} setOpen={setPayOpen} payMsg={payMsgId} onChanged={() => setTick((n) => n + 1)} />}

            {r.status === "signed" && num(c.tv) >= 2 && <DoneCard cid={id} c={c} r={r} lim={lim} canEdit={canDone} open={doneOpen} setOpen={setDoneOpen} onChanged={() => setTick((n) => n + 1)} onView={() => void openDoc("done")} />}

            {r.role === "owner" && c.kind !== "plumb" && <ProfitCard cid={id} c={c} r={r} coExtSupply={coExtSupply} onChanged={() => setTick((n) => n + 1)} />}

            {(c.special ?? []).some((t) => t.trim()) && (
              <Group title="특약사항">
                {(c.special ?? []).filter((t) => t.trim()).map((t, i) => <li key={i} className="px-4 py-3 text-[15px] leading-relaxed text-[#191f28]">{i + 1}. {t}</li>)}
              </Group>
            )}

            <Group title="계약 조건" footer="이름은 계약서 앱 입력 화면과 같아요. 조항 문구는 손님 서명 화면·계약서 PDF에 들어가요.">
              <KV k="지연이자" v={c.late !== undefined ? `연 ${c.late}%` : undefined} />
              <KV k="지체상금" v={c.delay !== undefined ? `1일 1,000분의 ${c.delay}` : undefined} sub="총액은 계약금액의 10% 상한" />
              <KV k="착공 전 해제" v={c.cancel ? `착공 ${c.cancel.days ?? "-"}일 전까지 ${c.cancel.before ?? "-"}% 공제, 그 뒤 ${c.cancel.after ?? "-"}% 공제` : undefined} sub={c.cancel?.refund !== undefined ? `계약금 반환 기한 ${c.cancel.refund}일` : undefined} />
              <KV k="완료 확인" v={c.confirmDays !== undefined ? `${c.confirmDays}일` : undefined} />
              <KV k="하자 보수" v={c.defectM !== undefined ? `${c.defectM}개월` : undefined} />
              <KV k="이행 최고" v={c.noticeDays !== undefined ? `${c.noticeDays}일` : undefined} />
              {num(c.tv) >= 2 && <KV k="완료 기준" v={c.tol !== undefined ? `돌출 잔재 ${c.tol}mm 이하` : undefined} />}
              <KV k="폐기물 처리비" v={c.waste ? WASTE[c.waste] ?? c.waste : undefined} sub={c.waste === "sep" && c.wasteNote ? c.wasteNote : undefined} />
              <KV k="남기는 물건·설비" v={c.keep} />
            </Group>

            {c.check && (
              <Group title={<>착공 전 현장 확인표 <span className="font-medium text-[#8b95a1]">{CHECK_ITEMS.filter(([k2]) => c.check?.[k2] === true).length}/9 확인</span></>} footer="계약서 별지 2로 붙어요.">
                {CHECK_ITEMS.map(([k2, t, hint]) => (
                  <Row key={k2} title={t} sub={hint || undefined} right={<Chip tone={c.check?.[k2] === true ? "success" : "neutral"}>{c.check?.[k2] === true ? "확인" : "안 함"}</Chip>} />
                ))}
                {c.check.waste ? <Row title={CHECK_LABEL.waste} right={`${c.check.waste}톤`} /> : null}
              </Group>
            )}

            {r.status === "signed" && c.consents && (
              <Group title="도급인 동의">
                {consentKeys(c.tv).map((k2) => <Row key={k2} title={CONSENT_LABEL[k2] ?? k2} right={<Chip tone={c.consents?.[k2] ? "success" : "danger"}>{c.consents?.[k2] ? "동의" : "없음"}</Chip>} />)}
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
              {r.doneSigns.map((x, i) => (
                <Row key={`d-${i}`} title="공사 완료 확인" chip={{ text: REQ_STATUS[x.status] ?? x.status, tone: x.status === "signed" ? "success" : "warn" }}
                  sub={[x.created ? `보냄 ${msText(x.created)}` : "", x.signed ? `서명 ${msText(x.signed)}` : ""].filter(Boolean).join(" · ") || undefined} />
              ))}
              {c.done && <Row title="완료확인서" href="#donecard" chip={r.extra?.doneSig ? { text: "손님 서명", tone: "success" } : { text: "손님 서명 전", tone: "warn" }} sub={[c.done.date ? `확인일 ${dayShort(c.done.date)}` : "", c.done.signer, c.done.via === "link" ? "링크 서명" : ""].filter(Boolean).join(" · ") || undefined} />}
            </Group>

            <ChangeOrders cid={id} list={r.changes} canEdit={Boolean(meta?.canEditContract)} status={r.status} origTotal={contractCalc(c).total} contractVat={c.vat}
              workStart={c.work?.start} workEnd={c.work?.end} title={c.title || c.site?.addr || "현장"} onChanged={() => setTick((n) => n + 1)} lim={lim} />

            {!lim && <PartnerJob cid={id} />}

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

          </Slot>
        </>}
      />
      {!items.length && !c.title && <Empty title="내용이 거의 없는 계약서예요" text="계약서 앱에서 작성 중일 수 있어요." />}
      <Sheet open={Boolean(sent)} title="서명 요청 링크를 만들었어요" onClose={() => setSent(null)}>
        {sent && <>
          <p className="-mt-2 text-[14px] text-[#6b7684]">손님이 링크를 열면 본인인증 뒤 계약서를 읽고 동의·서명해요(계약서 앱과 같은 화면). 확인코드 <b className="font-mono">{sent.hash}</b></p>
          <p className="whitespace-pre-line rounded-xl bg-white p-3.5 text-[14px] leading-snug text-[#191f28] ring-1 ring-[#e5e8eb]">{sent.text}{"\n"}{sent.link}</p>
          <button type="button" className={btnBlock} onClick={() => void shareReq(sent.link, sent.text)}>카톡으로 보내기</button>
          <button type="button" className={`${ghostOnWhite} w-full`} onClick={() => { void navigator.clipboard?.writeText(sent.link).then(() => say.ok("링크를 복사했어요."), () => say.info(sent.link)); }}>링크만 복사</button>
        </>}
      </Sheet>
      <DocOverlay open={!!doc} title={doc?.kind === "done" ? "완료확인서" : "계약서 본문"} onClose={() => setDoc(null)}>
        {doc?.err ? <Notice tone="danger">{doc.err}</Notice> : doc?.blocks ? <DocPaper blocks={doc.blocks}
          note={<p className="text-[13px] text-[#6b7684]">계약서 앱과 같은 글이에요. 서명 그림이 들어간 PDF는 계약서 앱에서 받아요.</p>} /> : <Skeleton rows={8} />}
      </DocOverlay>
    </Page>
  );
}
