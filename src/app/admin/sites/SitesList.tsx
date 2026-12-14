"use client";

import { withAs } from "../docs/form";
import { particle } from "@/lib/josa";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { FieldLogSummary } from "@/lib/fieldLog";
import { crewHas } from "@/lib/orgShared";
import { AddButton, Chip, crewText, Empty, FilterChips, Group, ListLayout, MiniChips, Notice, Page, PageHead, Row, SearchBox, Sheet, Skeleton, btnBlock, ghost, input, label, type ChipTone } from "../ds";

const STATUS_CHIP: Record<string, ChipTone> = { scheduled: "warn", working: "accent", done: "neutral" };

/** 현장 단계 이름(목록·상세·오늘 화면이 같은 말을 쓴다) */
export const SITE_STAGE: Record<string, string> = { scheduled: "착수 전", working: "공사 중", done: "완료" };
const STATUS = SITE_STAGE;
/** 12/16~12/18, 하루면 '12/16 하루' */
export function siteRange(start?: string, end?: string): string {
  if (!start) return "날짜 미정";
  const f = (x: string) => `${Number(x.slice(5, 7))}/${Number(x.slice(8, 10))}`;
  return !end || end === start ? `${f(start)} 하루` : `${f(start)}~${f(end)}`;
}
/** 탭 순서 = 현장 흐름 순서. 관리자 홈 흐름 막대 링크(?tab=)와 맞춘다. */
const TABS: { id: string; label: string; match: (s: FieldLogSummary["status"]) => boolean }[] = [
  { id: "open", label: "진행 중", match: (s) => s !== "done" },
  { id: "scheduled", label: "착수 전", match: (s) => s === "scheduled" },
  { id: "working", label: "공사 중", match: (s) => s === "working" },
  { id: "done", label: "완료", match: (s) => s === "done" },
  { id: "all", label: "전체", match: () => true },
];

/** 예시 화면(/admin-demo)이면 그 안의 같은 자리로(보는 사람 ?as= 유지) */
function demoHref(h: string): string {
  if (typeof window === "undefined" || !window.location.pathname.startsWith("/admin-demo")) return h;
  return withAs(h.replace(/^\/admin(?=\/|$)/, "/admin-demo"));
}

export default function SitesList({ canAdd = true, crew = null, linked = false }: { canAdd?: boolean; /** 팀장: 계약서 앱 일정의 내 이름 */ crew?: string | null; linked?: boolean }) {
  const router = useRouter();
  const [logs, setLogs] = useState<FieldLogSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [link, setLink] = useState("");
  const [importing, setImporting] = useState(false);
  const params = useSearchParams();
  const [tab, setTab] = useState(() => (TABS.some((t) => t.id === params.get("tab")) ? (params.get("tab") as string) : "open"));
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(() => canAdd && params.get("new") === "1");
  // 팀장은 처음부터 '내 현장'만(모두 보기로 바꿀 수 있음)
  const [who, setWho] = useState<"mine" | "all">(() => (crew && params.get("mine") !== "0" ? "mine" : "all"));
  const isMine = (l: FieldLogSummary) => Boolean(crew) && crewHas(l.crewName, crew);
  const t = TABS.find((x) => x.id === tab)!;
  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const pool = useMemo(() => (logs ?? []).filter((l) => who === "all" || isMine(l)), [logs, who, crew]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => pool.filter((l) => t.match(l.status)).filter((l) => !q.trim() || [l.title, l.customer, l.crewName ?? "", l.contractNo ?? ""].some((v) => v.includes(q.trim()))), [pool, t, q]);

  useEffect(() => {
    fetch("/api/admin/sites")
      .then(async (r) => (r.ok ? setLogs(await r.json()) : setError((await r.json()).error ?? "불러오지 못했습니다.")))
      .catch(() => setError("불러오지 못했습니다."));
  }, []);

  async function create() {
    if (!title.trim()) return;
    setCreating(true);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
    const res = await fetch("/api/admin/sites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: title.trim(), startDate: today, endDate: today }) });
    const data = await res.json();
    setCreating(false);
    if (res.ok) router.push(demoHref(`/admin/sites/${data.id}`));
    else setError(data.error ?? "만들지 못했습니다.");
  }

  async function fromContract() {
    if (!link.trim()) return;
    setImporting(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/sites/from-contract", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ link: link.trim() }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "불러오지 못했습니다.");
      router.push(demoHref(`/admin/sites/${data.id}${data.existed ? "?from=existing" : ""}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : "불러오지 못했습니다.");
      setImporting(false);
    }
  }

  const count = (id: string) => pool.filter((l) => TABS.find((x) => x.id === id)!.match(l.status)).length;
  const late = (l: FieldLogSummary) => l.status !== "done" && Boolean(l.endDate) && (l.endDate as string) < todayKey;
  const lateCount = pool.filter(late).length;
  const noCrew = pool.filter((l) => l.status !== "done" && !l.crewName).length;
  const range = (l: FieldLogSummary) => siteRange(l.startDate, l.endDate);

  return (
    <Page wide>
      <PageHead section="sites"
        title="현장"
        sub={logs ? [`진행 중 ${count("open")}곳`, lateCount ? `예정일 지남 ${lateCount}` : "", noCrew ? `팀장 미정 ${noCrew}` : ""].filter(Boolean).join(" · ") : "계약한 현장마다 일지를 만들고 고객님께 소식을 보내요"}
        right={canAdd ? <AddButton label="새 현장" onClick={() => setAdding(true)} /> : undefined}
      />

      <Sheet open={adding} title="새 현장 만들기" onClose={() => setAdding(false)}>
        <p className="-mt-2 text-[14px] text-[#6b7684]">고객님은 링크로 도착·시작·마무리 소식과 전후 사진, 완료 확인서를 봐요.</p>
        <div className="grid gap-3 rounded-2xl bg-white p-4">
          <p className="flex items-center gap-2 text-[16px] font-bold">계약서 링크로 만들기 <span className="rounded-md bg-[#eaf1ec] px-2 py-0.5 text-[12px] font-semibold text-[#23392f]">추천</span></p>
          <p className="-mt-1 text-[13px] leading-5 text-[#8b95a1]">손님께 보낸 서명 링크를 붙여 넣어요. 서명 끝난 계약서만 돼요. 공사명·고객·작업 범위·날짜가 채워지고, 금액과 연락처는 가져오지 않아요.</p>
          <label className={label} htmlFor="contract-link"><span className="sr-only">서명 링크</span>
            <input id="contract-link" value={link} onChange={(e) => setLink(e.target.value)} inputMode="url" placeholder="https://sign.bandeutjipsuri.co.kr/s/?t=…" className={input} />
          </label>
          <button type="button" onClick={() => void fromContract()} disabled={importing || !link.trim()} className={btnBlock}>{importing ? "불러오는 중" : "계약서로 만들기"}</button>
        </div>
        <div className="grid gap-3 rounded-2xl bg-white p-4">
          <p className="text-[16px] font-bold">직접 만들기</p>
          <label className={label} htmlFor="new-title">공사명
            <input id="new-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예: 인천 연수동 카페 원상복구" className={input} />
          </label>
          <button type="button" onClick={() => void create()} disabled={creating || !title.trim()} className={ghost}>{creating ? "만드는 중" : "이름으로 만들기"}</button>
        </div>
        {error && adding && <Notice tone="danger">{error}</Notice>}
      </Sheet>

      <ListLayout side={<>
        <SearchBox value={q} onChange={setQ} placeholder="공사명·고객·팀장으로 찾기" label="현장 찾기" />
        {crew && <MiniChips label="보기" value={who} onChange={setWho} items={[{ key: "mine", label: `내 현장 ${(logs ?? []).filter(isMine).length}` }, { key: "all", label: `우리 팀 모두 ${(logs ?? []).length}` }]} />}
        <FilterChips label="현장 단계" value={tab} onChange={setTab} items={TABS.map((x) => ({ key: x.id, label: x.label, count: logs ? count(x.id) : undefined }))} />
        {crew && !linked && who === "mine" && (
          <Notice>계약서 앱 팀장 이름이 아직 연결되지 않아 직원 이름 &apos;{crew}&apos;{particle(crew, "로")} 찾고 있어요. 계약서 앱에 다른 이름으로 적혀 있으면 안 보여요. 사장님께 &apos;직원 › 팀장 이름 연결&apos;을 부탁해 주세요.</Notice>
        )}
      </>}>

      {error && !adding && <Notice tone="danger">{error}</Notice>}
      {!logs && !error && <Skeleton rows={4} />}
      {logs && shown.length === 0 && <Empty title={logs.length === 0 ? "아직 만든 현장이 없어요" : who === "mine" && pool.length === 0 ? "내 이름이 적힌 현장이 없어요" : "해당하는 현장이 없어요"} text={logs.length === 0 && canAdd ? "오른쪽 위 '새 현장'을 눌러 시작해요" : who === "mine" && pool.length === 0 ? "'우리 팀 모두'를 누르면 팀 현장이 다 보여요" : undefined} />}
      {shown.length > 0 && (
        <Group>
          {shown.map((l) => {
            const ck = l.checklist ?? [];
            return (
              <Row key={l.id} href={`/admin/sites/${l.id}`}
                chip={{ text: STATUS[l.status], tone: STATUS_CHIP[l.status] }}
                title={l.title}
                sub={<>{l.customer ? `${l.customer} · ` : ""}{range(l)}{late(l) ? <b className="font-semibold text-[#d22030]"> · 예정일 지남</b> : null}</>}
                right={who === "all" && isMine(l) ? <Chip tone="accent">내 현장</Chip> : undefined}
                meta={<>{l.crewName ? crewText(l.crewName) : <b className="font-semibold text-[#d22030]">팀장 미정</b>} · 공정 {ck.filter((c) => c.done).length}/{ck.length}{l.entryCount ? ` · 현장 소식 ${l.entryCount}개` : ""}</>}
              />
            );
          })}
        </Group>
      )}
      </ListLayout>
    </Page>
  );
}
