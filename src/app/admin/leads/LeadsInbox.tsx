"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { LEAD_STATUS_LABEL, type Lead, type LeadStatus } from "@/lib/leadShared";
import { manwon } from "@/lib/pricing";
import PushToggle from "../PushToggle";

const TABS: { id: string; label: string; match: (s: LeadStatus) => boolean }[] = [
  { id: "open", label: "진행 중", match: (s) => s === "new" || s === "contacted" || s === "visit" || s === "quoted" },
  { id: "won", label: "계약", match: (s) => s === "won" },
  { id: "lost", label: "보류·취소", match: (s) => s === "lost" },
  { id: "all", label: "전체", match: () => true },
];
const BADGE: Record<LeadStatus, string> = {
  new: "bg-[#8b6343] text-white",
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

function fetchLeads(): Promise<{ ok: boolean; data: unknown }> {
  return fetch("/api/admin/leads", { cache: "no-store" })
    .then(async (r) => ({ ok: r.ok, data: await r.json() }))
    .catch(() => ({ ok: false, data: { error: "접수함을 불러오지 못했습니다. 인터넷 연결을 확인해 주세요." } }));
}

export default function LeadsInbox() {
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState("open");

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
  const shown = (leads ?? []).filter((l) => t.match(l.status));
  const newCount = (leads ?? []).filter((l) => l.status === "new").length;

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 pb-24 text-slate-900">
      <div className="flex items-end justify-between">
        <h1 className="text-2xl font-bold">상담 접수함</h1>
        <button type="button" onClick={() => void load()} className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm">새로고침</button>
      </div>
      <p className="mt-1 text-sm text-slate-500">홈페이지 계산기에서 들어온 상담 신청입니다.{newCount ? ` 새 문의 ${newCount}건.` : ""}</p>
      <PushToggle />

      <div className="mt-5 flex gap-1 overflow-x-auto" role="tablist">
        {TABS.map((x) => {
          const c = (leads ?? []).filter((l) => x.match(l.status)).length;
          return (
            <button key={x.id} type="button" role="tab" aria-selected={tab === x.id} onClick={() => setTab(x.id)} className={`min-h-10 shrink-0 rounded-lg px-3 text-sm ${tab === x.id ? "bg-slate-900 text-white" : "bg-slate-100"}`}>
              {x.label} {leads ? c : ""}
            </button>
          );
        })}
      </div>

      {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!leads && !error && <p className="mt-6 text-sm text-slate-500">불러오는 중...</p>}
      {leads && shown.length === 0 && <p className="mt-6 text-sm text-slate-500">해당하는 신청이 없습니다.</p>}
      <ul className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
        {shown.map((l) => (
          <li key={l.id}>
            <Link href={`/admin/leads/${l.id}`} className={`flex gap-3 py-4 ${l.status === "new" ? "bg-amber-50/60 -mx-2 px-2" : ""}`}>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className={`shrink-0 rounded px-2 py-0.5 text-xs font-semibold ${BADGE[l.status]}`}>{LEAD_STATUS_LABEL[l.status]}</span>
                  <b className="truncate">{l.area}</b>
                </div>
                <p className="mt-1 truncate text-sm text-slate-600">
                  {[l.quote?.type, l.quote ? `예상 ${manwon(l.quote.total)}` : "", l.photos.length ? `사진 ${l.photos.length}장` : "", l.name].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-0.5 text-xs text-slate-400">{ago(l.createdAt)}{l.wantDate ? ` · 희망 ${l.wantDate}` : ""}</p>
              </div>
              <span className="self-center text-slate-300" aria-hidden="true">›</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-6 text-xs leading-5 text-slate-400">개인정보 보관: 상담이 끝난 신청은 마지막 변경일부터 1년이 지나면 자동으로 지워집니다.</p>
    </div>
  );
}
