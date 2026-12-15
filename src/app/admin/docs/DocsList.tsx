"use client";

// 계약·견적 한눈에: 계약서 앱(dada-contract)에 있는 계약서·견적서를 새 관리 화면 모양으로 모아 본다(읽기만).
// 견적서·계약서 쓰기·고치기는 새 화면에서, 서명 요청·변경 계약·완료 확인·손님용 견적서(PDF)는 계약서 앱에서.
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CLIENT_KIND, contractStage, dayShort, msText, payOfSum, payTag, reqText, SITE_TYPE, VAT_LABEL, won, ymdKst, type ContractStage, type ContractSum, type DocList, type DocMeta, type QuoteSum } from "@/lib/docsShared";
import { withAs } from "./form";
import { Empty, FilterChips, Group, Icon, ListLayout, Notice, Page, PageHead, Row, SearchBox, Segmented, Skeleton, smallBtn, type ChipTone } from "../ds";

type StageKey = ContractStage | "all" | "owe";
const STAGES: { key: StageKey; label: string }[] = [
  { key: "other", label: "작성 중" },
  { key: "wait", label: "서명 대기" },
  { key: "signed", label: "서명 완료" },
  { key: "done", label: "공사 끝" },
  { key: "owe", label: "받을 돈 남음" },
  { key: "all", label: "전체" },
];
const STAGE_CHIP: Record<ContractStage, { text: string; tone: ChipTone }> = {
  wait: { text: "서명 대기", tone: "warn" },
  signed: { text: "서명 완료", tone: "success" },
  done: { text: "공사 끝", tone: "neutral" },
  other: { text: "작성 중", tone: "neutral" },
};

export default function DocsList() {
  const sp = useSearchParams();
  const [d, setD] = useState<DocList | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<"c" | "q">(sp.get("tab") === "q" ? "q" : "c");
  const [stage, setStage] = useState<StageKey>(() => (STAGES.some((s) => s.key === sp.get("st")) ? (sp.get("st") as StageKey) : "all"));
  const [today] = useState(() => ymdKst(Date.now()));
  const [q, setQ] = useState(() => (sp.get("q") ?? "").slice(0, 40));
  const [meta, setMeta] = useState<DocMeta | null>(null);

  useEffect(() => {
    fetch("/api/admin/docs/meta", { cache: "no-store" }).then((r) => r.json()).then(setMeta).catch(() => undefined);
    fetch("/api/admin/docs", { cache: "no-store" })
      .then(async (r) => ({ ok: r.ok, body: await r.json().catch(() => null) }))
      .then(({ ok, body }) => {
        if (!ok || !body) { setErr(body?.error ?? "계약서 앱 자료를 불러오지 못했어요."); return; }
        const x = body as DocList;
        setD(x);
        if (!x.canContract && x.canQuote) setTab("q");
      })
      .catch(() => setErr("계약서 앱 자료를 불러오지 못했어요. 인터넷 연결을 확인해 주세요."));
  }, []);

  const query = q.trim().replace(/-/g, "");
  const has = (vals: (string | undefined)[]) => !query || vals.some((v) => (v ?? "").replace(/-/g, "").includes(query));
  // 받을 돈 남음: 서명 끝난 계약서 중 남은 돈이 있는 것(기한 지난 것 먼저)
  const owes = (c: ContractSum) => Boolean(payOfSum(c, today)?.out);
  const inStage = (c: ContractSum, k: StageKey) => k === "all" || (k === "owe" ? owes(c) : contractStage(c) === k);
  const contracts = useMemo(() => {
    const L = (d?.contracts ?? []).filter((c) => inStage(c, stage) && has([c.title, c.client, c.addr, c.no, c.workName]));
    return stage === "owe" ? L.sort((a, b) => (payOfSum(b, today)?.over ?? 0) - (payOfSum(a, today)?.over ?? 0)) : L;
  }, [d, stage, query]); // eslint-disable-line react-hooks/exhaustive-deps
  const quotes = useMemo(() => (d?.quotes ?? []).filter((x) => has([x.title, x.customer, x.site, x.no, x.siteType])), [d, query]); // eslint-disable-line react-hooks/exhaustive-deps
  const count = (k: StageKey) => (d?.contracts ?? []).filter((c) => inStage(c, k)).length;
  const overN = (d?.contracts ?? []).filter((c) => (payOfSum(c, today)?.over ?? 0) > 0).length;
  const alerts = (d?.contracts ?? []).filter((c) => c.idvAlert).length;
  const canAdd = tab === "q" ? Boolean(meta?.canEditQuote) : Boolean(meta?.canEditContract);

  return (
    <Page wide>
      <PageHead section="contract" title="계약·견적"
        sub={d ? <>계약서 {d.contracts.length}건{d.canQuote ? ` · 견적서 ${d.quotes.length}건` : ""}{alerts ? <> · <b className="font-semibold text-[#d22030]">본인인증 확인 필요 {alerts}건</b></> : null}{overN ? <> · <b className="font-semibold text-[#d22030]">받을 날 지난 돈 {overN}건</b></> : null}</> : "계약서 앱의 계약서·견적서를 모아 봐요"}
        right={canAdd ? <a href={withAs(tab === "q" ? "/admin/docs/q/new" : "/admin/docs/c/new")} className={`${smallBtn} pl-2.5 pr-3.5`}><Icon name="plus" size={18} />{tab === "q" ? "새 견적서" : "새 계약서"}</a> : undefined}
      />

      {err && <Notice tone="danger">{err}</Notice>}
      {!d && !err && <Skeleton rows={5} />}
      {d && !d.canContract && !d.canQuote && <Empty title="볼 수 있는 계약서·견적서가 없어요" text="계약 보기나 견적 보기 권한이 있는 사람만 볼 수 있어요." />}

      {d?.quoteOwn && tab === "q" && <Notice>내가 쓴 견적서만 보여요. 상담 화면에서 &lsquo;견적서 쓰기&rsquo;로 쓰면 그 상담에 이어져요.</Notice>}
      {d && (d.canContract || d.canQuote) && (
        <ListLayout side={<>
          {d.canContract && d.canQuote && (
            <Segmented label="종류" value={tab} onChange={setTab}
              items={[{ key: "c", label: "계약서", count: d.contracts.length }, { key: "q", label: "견적서", count: d.quotes.length }]} />
          )}
          <SearchBox value={q} onChange={setQ} placeholder={tab === "c" ? "손님·현장·계약 번호로 찾기" : "손님·현장·견적 번호로 찾기"} label="찾기" />
          {tab === "c" && <FilterChips label="계약 단계" value={stage} onChange={setStage} items={STAGES.filter((s) => s.key !== "owe" || count("owe")).map((s) => ({ key: s.key, label: s.label, count: count(s.key), hot: s.key === "wait" || (s.key === "owe" && overN > 0) }))} />}
        </>}>
          {tab === "c" ? (
            contracts.length ? (
              <Group footer="계약서 쓰기·고치기, 서명 요청 링크, 추가 공사(변경 계약)는 여기서 해요. 공사 완료 확인 서명, 손님 휴대폰으로 바로 서명받기, 받은 돈 기록은 계약서 앱에서 해요. 받을 돈은 계약서 앱에 기록한 받은 돈으로 계산해요.">
                {contracts.map((c) => <ContractRow key={c.id} c={c} today={today} />)}
              </Group>
            ) : <Empty title={query ? "찾는 계약서가 없어요" : "해당하는 계약서가 없어요"} text={query ? "다른 말로 찾아보세요" : undefined} />
          ) : quotes.length ? (
            <Group footer="견적서 쓰기·고치기·대표 승인은 여기서, 손님께 보내는 견적서 모양(PDF)은 견적서 도구에서 해요.">
              {quotes.map((x) => <QuoteRow key={x.id} x={x} />)}
            </Group>
          ) : <Empty title={query ? "찾는 견적서가 없어요" : "견적서가 없어요"} text={query ? "다른 말로 찾아보세요" : undefined} />}
        </ListLayout>
      )}
    </Page>
  );
}

const PAY_TONE = { done: "text-[#0e7a3e]", due: "text-[#b25e09]", over: "text-[#d22030]" } as const;

function ContractRow({ c, today }: { c: ContractSum; today: string }) {
  const st = contractStage(c);
  const ps = payOfSum(c, today);
  const pt = ps ? payTag(ps) : null;
  const req = reqText(c.req);
  const period = c.start ? `${dayShort(c.start)}${c.end && c.end !== c.start ? `~${dayShort(c.end)}` : ""}` : "";
  return (
    <Row href={`/admin/docs/c/${c.id}`}
      chip={STAGE_CHIP[st]}
      title={c.title || c.addr || "제목 없는 계약서"}
      sub={[c.client ? `${c.client}${c.clientKind ? ` (${CLIENT_KIND[c.clientKind] ?? c.clientKind})` : ""}` : "", typeof c.sum === "number" ? `${won(c.sum)}${c.vat ? ` ${VAT_LABEL[c.vat] ?? ""}` : ""}` : "", period ? `공사 ${period}` : ""].filter(Boolean).join(" · ") || undefined}
      meta={<>
        {c.idvAlert ? <b className="font-semibold text-[#d22030]">본인인증 확인 필요 · </b> : null}
        {pt ? <b className={`font-semibold ${PAY_TONE[pt.tone]}`}>{pt.text} · </b> : null}
        {[st === "wait" && req ? req : "", c.signedAt ? `서명 ${msText(c.signedAt)}` : "", c.changes ? `변경 계약 ${c.changes}건` : "", c.doneSign === "signed" ? "완료 확인 서명" : c.doneSign ? "완료 확인 대기" : "", c.no ? `No. ${c.no}` : ""].filter(Boolean).join(" · ")}
      </>}
    />
  );
}

function QuoteRow({ x }: { x: QuoteSum }) {
  return (
    <Row href={`/admin/docs/q/${x.id}`}
      chip={x.approved ? { text: "대표 승인", tone: "success" } : { text: "승인 전", tone: "neutral" }}
      title={x.title || x.site || "제목 없는 견적서"}
      sub={[x.customer, x.siteType ? SITE_TYPE[x.siteType] ?? x.siteType : ""].filter(Boolean).join(" · ") || undefined}
      right={typeof x.total === "number" ? won(x.total) : undefined}
      rightSub={x.vatLabel}
      meta={[x.date ? `견적일 ${dayShort(x.date)}` : "", x.no ? `No. ${x.no}` : "", x.contractAt ? "계약서 만듦" : "", x.sample ? "예시 견적" : ""].filter(Boolean).join(" · ") || undefined}
    />
  );
}
