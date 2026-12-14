"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { LEAD_SOURCE_LABEL, LEAD_SOURCES, LEAD_STATUS_LABEL, leadSource, type Lead, type LeadSource, type LeadStatus } from "@/lib/leadShared";
import { manwon } from "@/lib/pricing";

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
const BADGE: Record<LeadStatus, string> = {
  new: "bg-[#e85c2c] text-white",
  contacted: "bg-amber-100 text-amber-900",
  visit: "bg-sky-100 text-sky-900",
  quoted: "bg-indigo-100 text-indigo-900",
  won: "bg-[#23392f] text-white",
  lost: "bg-slate-200 text-slate-600",
};

export function ago(iso: string): string {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 1) return "방금";
  if (m < 60) return `${m}분 전`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}시간 전`;
  const d = Math.round(h / 24);
  return d < 31 ? `${d}일 전` : new Date(iso).toLocaleDateString("ko-KR");
}

/** 진행 중인데 오래 멈춘 상담 표시: 새 문의는 3시간, 견적 보냄은 3일, 상담 중은 5일 */
function staleText(l: Lead): string | null {
  const h = (Date.now() - Date.parse(l.status === "new" ? l.createdAt : l.updatedAt)) / 3600000;
  if (l.status === "new" && h >= 3) return "아직 연락 전";
  if (l.status === "quoted" && h >= 72) return `견적 뒤 ${Math.floor(h / 24)}일`;
  if ((l.status === "contacted" || l.status === "visit") && h >= 120) return `${Math.floor(h / 24)}일째 멈춤`;
  return null;
}

function fetchLeads(): Promise<{ ok: boolean; data: unknown }> {
  return fetch("/api/admin/leads", { cache: "no-store" })
    .then(async (r) => ({ ok: r.ok, data: await r.json() }))
    .catch(() => ({ ok: false, data: { error: "접수함을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요." } }));
}

const input = "min-h-12 w-full rounded-lg border border-slate-300 px-3 text-base";

/** 셀인해·당근·전화로 받은 문의를 직접 넣는 칸 */
function ManualForm({ onDone, onCancel }: { onDone: (id: string) => void; onCancel: () => void }) {
  const [f, setF] = useState({ source: "" as LeadSource | "", name: "", phone: "", area: "", wantDate: "", memo: "", called: true });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof typeof f, v: string | boolean) => setF((p) => ({ ...p, [k]: v }));
  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/admin/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...f, status: f.called ? "contacted" : "new" }),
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
    <section aria-labelledby="manual-h" className="mt-4 rounded-xl border border-[#23392f] bg-white p-4">
      <h2 id="manual-h" className="font-bold">문의 직접 넣기</h2>
      <p className="mt-1 text-xs text-slate-500">셀인해·당근·전화로 받은 문의도 여기 모아 두면 견적·계약까지 한 흐름으로 볼 수 있어요.</p>
      <fieldset className="mt-3">
        <legend className="text-sm font-semibold">어디서 온 문의인가요?</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {LEAD_SOURCES.filter((s) => s !== "web").map((s) => (
            <button key={s} type="button" aria-pressed={f.source === s} onClick={() => set("source", s)} className={`min-h-11 rounded-lg border px-3 text-sm font-semibold ${f.source === s ? "border-[#23392f] bg-[#23392f] text-white" : "border-slate-300 bg-white"}`}>{LEAD_SOURCE_LABEL[s]}</button>
          ))}
        </div>
      </fieldset>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <label className="col-span-2 text-sm font-semibold">현장 지역 <span className="font-normal text-slate-500">(필수)</span>
          <input value={f.area} onChange={(e) => set("area", e.target.value)} placeholder="예: 용인 수지구 풍덕천동" className={`mt-1 ${input}`} />
        </label>
        <label className="text-sm font-semibold">손님 이름
          <input value={f.name} onChange={(e) => set("name", e.target.value)} autoComplete="off" className={`mt-1 ${input}`} />
        </label>
        <label className="text-sm font-semibold">전화번호
          <input value={f.phone} onChange={(e) => set("phone", e.target.value)} inputMode="tel" autoComplete="off" placeholder="010-" className={`mt-1 ${input}`} />
        </label>
        <label className="col-span-2 text-sm font-semibold">희망 날짜
          <input type="date" value={f.wantDate} onChange={(e) => set("wantDate", e.target.value)} className={`mt-1 ${input}`} />
        </label>
        <label className="col-span-2 text-sm font-semibold">메모
          <textarea value={f.memo} onChange={(e) => set("memo", e.target.value)} rows={3} placeholder="예: 33평 아파트 전체 철거, 엘베 있음, 셀인해 채팅으로 평면도 받음" className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-base" />
        </label>
      </div>
      <label className="mt-3 flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={f.called} onChange={(e) => set("called", e.target.checked)} className="h-5 w-5" />
        이미 손님과 연락했어요 (&lsquo;상담 중&rsquo;으로 넣기)
      </label>
      {err && <p className="mt-2 rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{err}</p>}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <button type="button" onClick={onCancel} className="min-h-12 rounded-lg border border-slate-300 font-semibold">닫기</button>
        <button type="button" onClick={() => void submit()} disabled={busy || !f.source || f.area.trim().length < 2} className="col-span-2 min-h-12 rounded-lg bg-[#23392f] font-semibold text-white disabled:opacity-40">{busy ? "넣는 중" : "접수함에 넣기"}</button>
      </div>
    </section>
  );
}

/** base: 예시 화면(/admin-demo)에서는 그 주소 아래로 움직인다. */
export default function LeadsInbox({ base = "/admin" }: { base?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState(() => (TABS.some((t) => t.id === params.get("tab")) ? (params.get("tab") as string) : "open"));
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(params.get("new") === "1");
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
        .filter((l) => !query || [l.area, l.name, l.phone.replace(/-/g, ""), l.memo, l.note, l.quote?.type ?? "", LEAD_SOURCE_LABEL[leadSource(l)]].some((v) => v.includes(query))),
    [leads, t, query, owner, staff?.me],
  );

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 pb-28 text-slate-900">
      <div className="flex items-end justify-between gap-2">
        <h1 className="text-2xl font-bold">상담</h1>
        <div className="flex gap-2">
          <button type="button" onClick={() => void load()} className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm">새로고침</button>
          {!adding && <button type="button" onClick={() => setAdding(true)} className="min-h-10 rounded-lg bg-[#23392f] px-3 text-sm font-semibold text-white">+ 직접 넣기</button>}
        </div>
      </div>
      <p className="mt-1 text-sm text-slate-500">홈페이지 신청과 직접 넣은 문의(셀인해·당근·전화·소개·업체)가 함께 모여요.</p>

      {adding && <ManualForm onCancel={() => setAdding(false)} onDone={(id) => router.push(`${base}/leads/${id}`)} />}

      <label className="mt-4 block">
        <span className="sr-only">상담 찾기</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="지역·이름·전화번호·메모로 찾기" className={input} />
      </label>

      <div className="-mx-4 mt-3 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="상담 단계">
        {TABS.map((x) => {
          const c = (leads ?? []).filter((l) => x.match(l.status)).length;
          return (
            <button key={x.id} type="button" role="tab" aria-selected={tab === x.id} onClick={() => setTab(x.id)} className={`min-h-10 shrink-0 rounded-lg px-3 text-sm ${tab === x.id ? "bg-slate-900 text-white" : "bg-slate-100"}`}>
              {x.label} {leads ? c : ""}
            </button>
          );
        })}
      </div>

      {staff && staff.people.length > 1 && (
        <div className="mt-2 flex gap-1" role="group" aria-label="담당">
          {([["all", "담당 전체"], ["me", "내가 맡은 것"], ["none", "안 맡긴 것"]] as const).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={owner === k} onClick={() => setOwner(k)} className={`min-h-10 rounded-lg border px-3 text-sm ${owner === k ? "border-[#23392f] bg-[#23392f] text-white" : "border-slate-200 bg-white text-slate-700"}`}>{label}</button>
          ))}
        </div>
      )}

      {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!leads && !error && <p className="mt-6 text-sm text-slate-500">불러오는 중...</p>}
      {leads && shown.length === 0 && <p className="mt-6 text-sm text-slate-500">{query ? "찾는 상담이 없어요." : "해당하는 상담이 없어요."}</p>}
      <ul className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
        {shown.map((l) => {
          const stale = staleText(l);
          const src = leadSource(l);
          return (
            <li key={l.id}>
              <Link href={`/admin/leads/${l.id}`} className={`flex gap-3 py-4 ${l.status === "new" ? "-mx-2 bg-[#fff7f3] px-2" : ""}`}>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-semibold ${BADGE[l.status]}`}>{LEAD_STATUS_LABEL[l.status]}</span>
                    <b className="truncate">{l.area}</b>
                  </div>
                  <p className="mt-1 truncate text-sm text-slate-600">
                    {[l.quote?.type, l.quote ? `예상 ${manwon(l.quote.total)}` : "", l.photos.length ? `사진 ${l.photos.length}장` : "", l.name].filter(Boolean).join(" · ") || l.memo || "내용 없음"}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    <span className="mr-1 rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600">{LEAD_SOURCE_LABEL[src]}</span>
                    {ago(l.createdAt)}{l.wantDate ? ` · 희망 ${l.wantDate}` : ""}
                    {staff && staff.people.length > 1 ? ` · ${l.assignee ? `담당 ${nameOf(l.assignee)}` : "안 맡김"}` : ""}
                    {stale && <span className="ml-1 font-semibold text-[#c2410c]">· {stale}</span>}
                  </p>
                </div>
                <span className="self-center text-slate-300" aria-hidden="true">›</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="mt-6 text-xs leading-5 text-slate-400">개인정보 보관: 상담이 끝난 신청은 마지막 변경일부터 1년이 지나면 자동으로 지워집니다.</p>
    </div>
  );
}
