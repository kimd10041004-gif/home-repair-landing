"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { FieldLogSummary } from "@/lib/fieldLog";

const STATUS: Record<string, string> = { scheduled: "예정", working: "진행 중", done: "완료" };

export default function SitesList() {
  const router = useRouter();
  const [logs, setLogs] = useState<FieldLogSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [link, setLink] = useState("");
  const [importing, setImporting] = useState(false);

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
    if (res.ok) router.push(`/admin/sites/${data.id}`);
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
      router.push(`/admin/sites/${data.id}${data.existed ? "?from=existing" : ""}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "불러오지 못했습니다.");
      setImporting(false);
    }
  }

  return (
    <div className="admin-page mx-auto max-w-2xl px-4 py-8 pb-24 text-slate-900">
      <Link href="/admin" className="text-sm text-slate-500">← 관리자 홈</Link>
      <h1 className="mt-3 text-2xl font-bold">현장 일지</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">계약한 현장마다 일지를 만들고, 고객님께 링크를 보내 드리세요. 고객님은 링크로 도착·시작·마무리 소식과 전후 사진, 완료 확인서를 봅니다.</p>

      <div className="mt-6 rounded-xl border border-[#23392f] bg-white p-4">
        <label className="text-sm font-semibold" htmlFor="contract-link">계약서 링크로 만들기 <span className="font-normal text-slate-500">(추천)</span></label>
        <p className="mt-1 text-xs leading-5 text-slate-500">계약서 앱에서 손님께 보낸 서명 링크를 붙여 넣으세요. 서명이 끝난 계약서만 됩니다. 공사명·고객·작업 범위·날짜가 자동으로 채워집니다. 금액과 연락처는 가져오지 않습니다.</p>
        <div className="mt-2 flex gap-2">
          <input id="contract-link" value={link} onChange={(e) => setLink(e.target.value)} inputMode="url" placeholder="https://sign.bandeutjipsuri.co.kr/s/?t=…" className="min-h-12 min-w-0 flex-1 rounded-lg border border-slate-300 px-3" />
          <button type="button" onClick={fromContract} disabled={importing || !link.trim()} className="min-h-12 shrink-0 rounded-lg bg-[#23392f] px-4 font-semibold text-white disabled:opacity-50">{importing ? "불러오는 중" : "불러오기"}</button>
        </div>
      </div>

      <div className="mt-3 rounded-xl border border-slate-300 bg-white p-4">
        <label className="text-sm font-semibold" htmlFor="new-title">직접 만들기</label>
        <div className="mt-2 flex gap-2">
          <input id="new-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예: 인천 연수동 카페 원상복구" className="min-h-12 flex-1 rounded-lg border border-slate-300 px-3" />
          <button type="button" onClick={create} disabled={creating || !title.trim()} className="min-h-12 rounded-lg bg-[#23392f] px-4 font-semibold text-white disabled:opacity-50">{creating ? "만드는 중" : "만들기"}</button>
        </div>
      </div>

      {error && <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!logs && !error && <p className="mt-6 text-sm text-slate-500">불러오는 중...</p>}
      {logs && logs.length === 0 && <p className="mt-6 text-sm text-slate-500">아직 만든 현장이 없습니다.</p>}
      <ul className="mt-6 divide-y divide-slate-200 border-y border-slate-200">
        {logs?.map((l) => (
          <li key={l.id}>
            <Link href={`/admin/sites/${l.id}`} className="flex items-center justify-between gap-3 py-4">
              <span>
                <b className="block">{l.title}</b>
                <span className="text-xs text-slate-500">{l.customer || "고객 미입력"} · {l.startDate || "날짜 미정"} ~ {l.endDate} · 소식 {l.entryCount}개</span>
                <span className="block text-xs text-slate-500">{l.crewName ? `${l.crewName} 팀장 · ` : ""}공정 {(l.checklist ?? []).filter((c) => c.done).length}/{(l.checklist ?? []).length}</span>
              </span>
              <span className={`shrink-0 rounded px-2 py-1 text-xs font-semibold ${l.status === "done" ? "bg-slate-200" : l.status === "working" ? "bg-[#23392f] text-white" : "bg-amber-100"}`}>{STATUS[l.status]}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
