"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { LEAD_SOURCE_LABEL, LEAD_SOURCES, LEAD_STAGE_LABEL, leadSubStatus, leadSource, nextDue, noAnswerStreak, visitText, type Lead, type LeadSource, type LeadStatus } from "@/lib/leadShared";
import { manwon } from "@/lib/pricing";
import { AddButton, Empty, FilterChips, Group, Icon, ListLayout, MiniChips, Notice, Page, PageHead, Row, SearchBox, Sheet, Skeleton, btn, ghost, input as dsInput, label as dsLabel, textarea, type ChipTone, fmtPhone, phoneOk, shortDate, dayText } from "../ds";

/** 탭 순서 = 상담 흐름 순서. 관리자 홈 흐름 막대의 링크(?tab=)와 이름을 맞춘다. */
const TABS: { id: string; label: string; match: (s: LeadStatus) => boolean }[] = [
  { id: "open", label: "진행 중", match: (s) => s === "new" || s === "contacted" || s === "visit" || s === "quoted" },
  { id: "new", label: "새 문의", match: (s) => s === "new" },
  { id: "talk", label: "상담 중", match: (s) => s === "contacted" || s === "visit" },
  { id: "quoted", label: "견적 보냄", match: (s) => s === "quoted" },
  { id: "won", label: "계약", match: (s) => s === "won" },
  { id: "lost", label: "보류·취소", match: (s) => s === "lost" },
  { id: "all", label: "전체", match: () => true },
];
/** 단계마다 다른 색 하나(같은 색 = 같은 단계) */
export const STATUS_CHIP: Record<LeadStatus, ChipTone> = {
  new: "danger",
  contacted: "warn",
  visit: "warn",
  quoted: "info",
  won: "success",
  lost: "neutral",
};

export function ago(iso: string): string {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return "방금";
  if (m < 60) return `${m}분 전`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}시간 전`;
  const d = Math.round(h / 24);
  return d < 31 ? `${d}일 전` : dayText(iso);
}

/** 진행 중인데 오래 멈춘 상담 표시: 새 문의는 3시간, 견적 보냄은 3일, 상담 중은 5일 */
function staleText(l: Lead): string | null {
  // 다음 연락을 잡아 둔 상담, 연락해 봤는데 안 받은 새 문의는 '멈춤'이 아니다
  if (l.nextAt || (l.status === "new" && noAnswerStreak(l.log) > 0)) return null;
  const h = (Date.now() - Date.parse(l.status === "new" ? l.createdAt : l.updatedAt)) / 3600000;
  if (l.status === "new" && h >= 3) return "아직 연락 전";
  if (l.status === "quoted" && h >= 72) return `견적 보낸 지 ${Math.floor(h / 24)}일`;
  if ((l.status === "contacted" || l.status === "visit") && h >= 120) return `${Math.floor(h / 24)}일째 멈춤`;
  return null;
}

function fetchLeads(): Promise<{ ok: boolean; data: unknown }> {
  return fetch("/api/admin/leads", { cache: "no-store" })
    .then(async (r) => ({ ok: r.ok, data: await r.json() }))
    .catch(() => ({ ok: false, data: { error: "접수함을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요." } }));
}


/** 셀인해·당근·전화로 받은 문의를 직접 넣는 칸 */
function ManualForm({ onDone, onCancel, existing = [], base = "/admin", fromSales }: { onDone: (id: string) => void; onCancel: () => void; existing?: Lead[]; base?: string; fromSales?: { id: string; name: string } | null }) {
  // 영업 연락할 곳에서 받은 일감이면 출처는 '업체'로 미리 고른다(바꿀 수 있음)
  const [f, setF] = useState({ source: (fromSales ? "partner" : "") as LeadSource | "", name: "", phone: "", area: "", wantDate: "", memo: "", called: true });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f, v: string | boolean) => setF((p) => ({ ...p, [k]: v }));
  // 업체에서 받은 일이면 어느 업체인지(견적서 업체 기준·계약서 업체 일감·월 정산까지 이어짐). 견적서 쓰는 사람에게만 목록이 온다
  const [ptns, setPtns] = useState<{ id: string; name: string }[]>([]);
  const [ptn, setPtn] = useState("");
  useEffect(() => {
    if (fromSales) return;
    let live = true;
    fetch("/api/admin/docs/partner-rules", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
      .then((d) => live && setPtns(Array.isArray(d?.items) ? d.items.map((x: { id: string; name: string }) => ({ id: x.id, name: x.name })) : [])).catch(() => undefined);
    return () => { live = false; };
  }, [fromSales]);
  // 같은 번호로 이미 들어온 상담(내가 볼 수 있는 것 중). 두 번 넣지 않게 알려만 준다
  const digitsOf = (v: string) => v.replace(/[^0-9]/g, "");
  const dup = digitsOf(f.phone).length >= 10 ? existing.filter((l) => digitsOf(l.phone) === digitsOf(f.phone)) : [];
  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/admin/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...f, status: f.called ? "contacted" : "new", ...(fromSales ? { fromSales: fromSales.id } : {}), ...(!fromSales && f.source === "partner" && ptn ? { partner: ptn } : {}) }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      onDone(d.id);
    } catch (e) {
      setErr(e instanceof Error && e.message ? e.message : "저장하지 못했습니다.");
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-4">
      {fromSales
        ? <p className="-mt-2 rounded-xl bg-[#eef6f1] p-3 text-[14px] leading-relaxed text-[#23392f]"><b className="font-semibold">{fromSales.name}</b>에서 받은 일로 넣어요. 다른 사람이 맡아도 영업 화면에서 진행을 볼 수 있어요.</p>
        : <p className="-mt-2 text-[14px] text-[#6b7684]">셀인해·당근·전화로 받은 문의도 여기 모으면 견적·계약까지 한 흐름으로 볼 수 있어요.</p>}
      <fieldset>
        <legend className={dsLabel}>어디서 온 문의인가요?</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {LEAD_SOURCES.filter((s) => s !== "web").map((s) => (
            <button key={s} type="button" aria-pressed={f.source === s} onClick={() => set("source", s)} className={`inline-flex h-10 shrink-0 items-center rounded-full px-4 text-[14px] font-semibold transition-colors ${f.source === s ? "bg-[#23392f] text-white" : "bg-white text-[#4e5968] ring-1 ring-[#e5e8eb] active:bg-[#f2f4f6]"}`}>{LEAD_SOURCE_LABEL[s]}</button>
          ))}
        </div>
      </fieldset>
      {!fromSales && f.source === "partner" && ptns.length > 0 && (
        <label className={dsLabel}>어느 업체에서 받은 일인가요?
          <select value={ptn} onChange={(e) => setPtn(e.target.value)} className={dsInput}>
            <option value="">고르지 않음 · 명부에 없는 업체</option>
            {ptns.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <span className="mt-1 block text-[13px] font-normal text-[#6b7684]">고르면 견적서에 그 업체 기준이 처음부터 들어가고, 계약서·월 정산까지 이어져요.</span>
        </label>
      )}
      <label className={dsLabel}>현장 지역 (필수)
        <input value={f.area} onChange={(e) => set("area", e.target.value)} placeholder="예: 용인 수지구 풍덕천동" className={dsInput} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className={dsLabel}>손님 이름
          <input value={f.name} onChange={(e) => set("name", e.target.value)} autoComplete="off" className={dsInput} />
        </label>
        <label className={dsLabel}>전화번호
          <input type="tel" value={f.phone} aria-invalid={!phoneOk(f.phone)} onChange={(e) => set("phone", fmtPhone(e.target.value))} inputMode="tel" autoComplete="off" placeholder="010-0000-0000" className={dsInput} />
        </label>
      </div>
      {dup.length > 0 && (
        <div className="rounded-xl bg-[#fff8e6] p-3 text-[14px] leading-relaxed text-[#8a5a00]" role="status">
          같은 번호로 받은 상담이 {dup.length}건 있어요.{" "}
          {dup.slice(0, 2).map((l) => <a key={l.id} href={`${base}/leads/${l.id}`} className="font-semibold underline underline-offset-2">{l.area} ({LEAD_STAGE_LABEL[l.status] ?? l.status})</a>).reduce<React.ReactNode[]>((acc, el, i) => (i ? [...acc, ", ", el] : [el]), [])}
          <span className="block text-[13px]">같은 손님이면 새로 넣지 말고 그 상담에 이어서 적어 주세요.</span>
        </div>
      )}
      <label className={dsLabel}>희망 날짜
        <input type="date" value={f.wantDate} onChange={(e) => set("wantDate", e.target.value)} className={dsInput} />
      </label>
      <label className={dsLabel}>메모
        <textarea value={f.memo} onChange={(e) => set("memo", e.target.value)} rows={3} placeholder="예: 33평 아파트 전체 철거, 엘베 있음, 셀인해 채팅으로 평면도 받음" className={textarea} />
      </label>
      <label className="flex min-h-12 items-center gap-3 rounded-xl bg-white px-4 text-[15px] text-[#191f28]">
        <input type="checkbox" checked={f.called} onChange={(e) => set("called", e.target.checked)} className="h-5 w-5 accent-[#23392f]" />
        이미 손님과 연락했어요 (&lsquo;상담 중&rsquo;으로 넣기)
      </label>
      {err && <Notice tone="danger">{err}</Notice>}
      <div className="grid grid-cols-3 gap-2">
        <button type="button" onClick={onCancel} className={ghost}>닫기</button>
        <button type="button" onClick={() => void submit()} disabled={busy || !f.source || f.area.trim().length < 2} className={`col-span-2 ${btn}`}>{busy ? "넣는 중" : "상담에 넣기"}</button>
      </div>
    </div>
  );
}

/** base: 예시 화면(/admin-demo)에서는 그 주소 아래로 움직인다. */
export default function LeadsInbox({ base = "/admin" }: { base?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState(() => (TABS.some((t) => t.id === params.get("tab")) ? (params.get("tab") as string) : "open"));
  const [q, setQ] = useState(() => (params.get("q") ?? "").slice(0, 60));
  const [adding, setAdding] = useState(params.get("new") === "1");
  // 영업 화면의 '+ 일감 넣기'로 왔으면 그 영업처에서 받은 일로 넣는다(서버가 내가 볼 수 있는 영업처인지 다시 확인)
  const fromSales = (() => { const id = params.get("sales") ?? ""; return /^s[A-Za-z0-9_-]{6,20}$/.test(id) ? { id, name: (params.get("salesName") ?? "").slice(0, 60) || "영업 연락할 곳" } : null; })();
  const [owner, setOwner] = useState<"all" | "me" | "none">(() => (params.get("who") === "me" ? "me" : params.get("who") === "none" ? "none" : "all"));
  const [staff, setStaff] = useState<{ me: string; people: { id: string; name: string }[] } | null>(null);
  useEffect(() => {
    fetch("/api/admin/staff/people", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setStaff(d && Array.isArray(d.people) ? d : null))
      .catch(() => setStaff(null));
  }, []);
  const nameOf = (id?: string) => (id ? (staff?.people.find((p) => p.id === id)?.name ?? (id === "p-root" ? "사장님" : "직원")) : "");

  const apply = useCallback((r: { ok: boolean; data: unknown }) => {
    if (r.ok) {
      setLeads(r.data as Lead[]);
      setError(null);
    } else setError((r.data as { error?: string })?.error ?? "접수함을 불러오지 못했습니다.");
  }, []);
  const load = useCallback(() => fetchLeads().then(apply), [apply]);

  useEffect(() => {
    fetchLeads().then(apply);
    const onShow = () => { if (document.visibilityState === "visible") fetchLeads().then(apply); };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [apply]);

  const t = TABS.find((x) => x.id === tab)!;
  const query = q.trim().replace(/-/g, "");
  const shown = useMemo(
    () =>
      (leads ?? [])
        .filter((l) => t.match(l.status))
        .filter((l) => owner === "all" || (owner === "me" ? l.assignee === staff?.me : !l.assignee))
        .filter((l) => !query || [l.area, l.name, l.phone.replace(/-/g, ""), l.memo, l.note, l.quote?.type ?? "", LEAD_SOURCE_LABEL[leadSource(l)], l.partner?.name ?? "", l.fromSales?.name ?? ""].some((v) => v.includes(query)))
        // 다음 연락 시간이 된 상담을 맨 위로(나머지 순서는 그대로)
        .sort((a, b) => Number(nextDue(b.nextAt)) - Number(nextDue(a.nextAt))),
    [leads, t, query, owner, staff?.me],
  );

  const count = (id: string) => (leads ?? []).filter((l) => TABS.find((x) => x.id === id)!.match(l.status)).length;
  const newCount = count("new");
  const openCount = count("open");
  const multi = Boolean(staff && staff.people.length > 1);
  const dueCount = (leads ?? []).filter((l) => l.status !== "won" && l.status !== "lost" && nextDue(l.nextAt)).length;

  return (
    <Page wide>
      <PageHead section="leads"
        title="상담"
        sub={leads ? <>진행 중 {openCount}건 · {newCount ? <b className="font-semibold text-[#d22030]">새 문의 {newCount}건</b> : "새 문의 없음"}{dueCount ? <> · <b className="font-semibold text-[#d22030]">다시 연락 {dueCount}건</b></> : null}</> : "홈페이지 신청과 직접 넣은 문의가 함께 모여요"}
        right={<>
          <button type="button" onClick={() => void load()} aria-label="새로고침" className="grid h-11 w-11 place-items-center rounded-full bg-white text-[#4e5968] ring-1 ring-[#e5e8eb]"><Icon name="refresh" size={19} /></button>
          <AddButton label="새 상담" onClick={() => setAdding(true)} />
        </>}
      />

      {/* 휴대폰: 전화 받으면서 한 손 엄지로 바로 누르게 오른쪽 아래에도 '새 상담' */}
      {!adding && (
        <button type="button" onClick={() => setAdding(true)} aria-label="새 상담 넣기"
          className="fixed bottom-[calc(72px+env(safe-area-inset-bottom))] right-4 z-30 inline-flex h-14 items-center gap-1.5 rounded-full bg-[#23392f] pl-4 pr-5 text-[16px] font-bold text-white shadow-[0_6px_20px_rgba(35,57,47,0.35)] active:scale-[0.98] md:hidden">
          <Icon name="plus" size={20} />새 상담
        </button>
      )}
      <Sheet open={adding} title="새 상담 넣기" onClose={() => setAdding(false)}>
        <ManualForm existing={leads ?? []} base={base} fromSales={fromSales} onCancel={() => setAdding(false)} onDone={(id) => router.push(`${base}/leads/${id}`)} />
      </Sheet>

      <ListLayout side={<>
        <SearchBox value={q} onChange={setQ} placeholder="지역·이름·전화·업체·메모로 찾기" label="상담 찾기" />
        <FilterChips label="상담 단계" value={tab} onChange={setTab}
          items={TABS.map((x) => ({ key: x.id, label: x.label, count: leads ? count(x.id) : undefined, hot: x.id === "new" }))} />
        {multi && (
          <MiniChips label="담당" value={owner} onChange={setOwner}
            items={[{ key: "all", label: "모두" }, { key: "me", label: "나" }, { key: "none", label: "담당 없음" }]} />
        )}
      </>}>

      {error && <Notice tone="danger">{error}</Notice>}
      {!leads && !error && <Skeleton rows={5} />}
      {leads && shown.length === 0 && <Empty title={query ? "찾는 상담이 없어요" : leads.length === 0 ? "보이는 상담이 아직 없어요" : "해당하는 상담이 없어요"} text={query ? "다른 말로 찾아보세요" : leads.length === 0 ? "전화·당근으로 받은 문의는 '새 상담'으로 넣어 주세요. 맡은 상담만 보는 역할이면 배정받은 상담만 떠요." : undefined} />}
      {shown.length > 0 && (
        <Group footer="개인정보 보관: 상담이 끝난 신청은 마지막 변경일부터 1년이 지나면 자동으로 지워져요.">
          {shown.map((l) => {
            const stale = staleText(l);
            const due = l.status !== "won" && l.status !== "lost" && nextDue(l.nextAt);
            const missed = noAnswerStreak(l.log);
            const src = leadSource(l);
            return (
              <Row key={l.id} href={`/admin/leads/${l.id}`}
                chip={{ text: LEAD_STAGE_LABEL[l.status], tone: STATUS_CHIP[l.status] }}
                title={l.area}
                sub={[l.quote?.type, l.quote ? `예상 ${manwon(l.quote.total)}` : "", l.photos.length ? `사진 ${l.photos.length}장` : "", l.name].filter(Boolean).join(" · ") || l.memo || "내용 없음"}
                meta={<>{due ? <b className="font-semibold text-[#d22030]">다시 연락 {visitText(l.nextAt)} · </b> : l.nextAt && l.status !== "won" && l.status !== "lost" ? `다음 연락 ${visitText(l.nextAt)} · ` : ""}{missed ? `안 받음 ${missed}번 · ` : ""}{l.status === "visit" && l.visitAt ? `방문 ${visitText(l.visitAt)} · ` : leadSubStatus(l.status) ? `${leadSubStatus(l.status)} · ` : ""}{l.partner ? l.partner.name : LEAD_SOURCE_LABEL[src]} · {ago(l.createdAt)}{l.wantDate ? ` · 희망 ${shortDate(l.wantDate)}` : ""}{multi && l.assignee ? ` · 담당 ${l.assignee === staff?.me ? "나" : nameOf(l.assignee)}` : ""}{l.fromSales ? ` · 영업 ${l.fromSales.name}` : ""}{staff?.me && l.by === staff.me && l.assignee !== staff.me ? " · 내가 넣음(보기만)" : ""}{stale && <b className="font-semibold text-[#d22030]"> · {stale}</b>}</>}
              />
            );
          })}
        </Group>
      )}
      </ListLayout>
    </Page>
  );
}
