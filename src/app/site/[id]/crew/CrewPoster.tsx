"use client";

import { useState } from "react";
import type { FieldLog } from "@/lib/fieldLog";
import EntryComposer, { KINDS, type NewEntry } from "@/components/fieldlog/EntryComposer";

function fmt(iso: string): string {
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}

// 팀장용: 이 현장에 소식과 사진만 올린다. 지우기·수정은 사장님(관리자)만 할 수 있다.
/** 네이버 지도에서 주소 찾기 */
const mapUrl = (addr: string) => `https://map.naver.com/p/search/${encodeURIComponent(addr)}`;

export default function CrewPoster({ initial, crewKey, addr = "" }: { initial: FieldLog; crewKey: string; addr?: string }) {
  const [log, setLog] = useState(initial);
  const [msg, setMsg] = useState<string | null>(null);

  async function upload(file: File) {
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await fetch(`/api/crew/${log.id}/photos`, { method: "POST", body: fd, headers: { "x-crew-key": crewKey } });
      const data = await res.json();
      return res.ok ? { url: data.url as string } : { error: (data.error as string) ?? "업로드 실패" };
    } catch {
      return { error: "사진을 올리는 중 연결이 끊겼습니다. 다시 시도해 주세요." };
    }
  }

  async function post(entry: NewEntry) {
    setMsg(null);
    try {
      const res = await fetch(`/api/crew/${log.id}/entries`, { method: "POST", headers: { "Content-Type": "application/json", "x-crew-key": crewKey }, body: JSON.stringify(entry) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "올리지 못했습니다.");
      if (data?.id) setLog(data);
      setMsg("올렸습니다. 고객님 화면에 바로 보입니다.");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return true;
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "올리지 못했습니다. 인터넷 연결을 확인해 주세요.");
      return false;
    }
  }

  const [checking, setChecking] = useState<string | null>(null);
  async function toggle(itemId: string, done: boolean) {
    setChecking(itemId);
    setMsg(null);
    try {
      const res = await fetch(`/api/crew/${log.id}/check`, { method: "POST", headers: { "Content-Type": "application/json", "x-crew-key": crewKey }, body: JSON.stringify({ itemId, done }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "저장하지 못했습니다.");
      if (data?.id) setLog(data);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "저장하지 못했습니다. 인터넷 연결을 확인해 주세요.");
    } finally {
      setChecking(null);
    }
  }
  const checklist = log.checklist ?? [];
  const doneCount = checklist.filter((c) => c.done).length;
  const todayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const todayPlan = (log.plan ?? []).filter((p) => p.date === todayKey);

  return (
    <div className="admin-page mx-auto max-w-xl px-4 py-6 pb-20 text-slate-900">
      <p className="text-xs font-semibold tracking-wide text-[#8b6343]">다다철거 · 팀장용</p>
      <h1 className="mt-1 text-xl font-bold">{log.title}</h1>
      <p className="mt-1 text-sm text-slate-500">여기 올린 소식과 사진은 고객님 현장 일지에 바로 보입니다. 이 링크는 고객님께 보내지 마세요.</p>
      {addr && (
        <p className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-white p-3 text-sm ring-1 ring-slate-200">
          <span className="min-w-0"><b className="mr-1.5">주소</b>{addr}</span>
          <a href={mapUrl(addr)} target="_blank" rel="noreferrer" className="shrink-0 rounded-md bg-[#e5f6ec] px-3 py-2 font-semibold text-[#0e7a3e]">지도</a>
        </p>
      )}
      {msg && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm" role="status">{msg}</p>}
      {todayPlan.length > 0 && (
        <p className="mt-4 rounded-lg bg-[#23392f] p-3 text-sm text-white"><b className="mr-2">오늘 할 일</b>{" "}{todayPlan.map((p) => p.text).join(" · ")}</p>
      )}
      {checklist.length > 0 && log.status !== "done" && (
        <section className="mt-5 rounded-xl border border-slate-300 bg-white p-4" aria-labelledby="crew-ck">
          <div className="flex items-baseline justify-between">
            <h2 id="crew-ck" className="text-lg font-bold">공정 체크</h2>
            <span className="text-sm text-slate-500">{doneCount}/{checklist.length}</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">끝난 공정을 누르면 고객님 화면에 바로 표시되고 사장님께 알림이 갑니다.</p>
          <ul className="mt-3 space-y-2">
            {checklist.map((c) => (
              <li key={c.id}>
                <button type="button" disabled={checking !== null} aria-pressed={c.done} onClick={() => void toggle(c.id, !c.done)} className={`flex min-h-14 w-full items-center gap-3 rounded-lg border px-4 text-left text-base ${c.done ? "border-[#23392f] bg-[#e8ede4]" : "border-slate-300 bg-white"}`}>
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded border-2 ${c.done ? "border-[#23392f] bg-[#23392f] text-white" : "border-slate-400"}`} aria-hidden="true">{c.done ? "✓" : ""}</span>
                  <span className="flex-1 font-medium">{c.label}</span>
                  <span className="text-xs text-slate-500">{checking === c.id ? "저장 중..." : c.done ? "완료" : "누르면 완료"}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {log.status === "done" ? (
        <p className="mt-6 rounded-lg bg-slate-100 p-4 text-sm">공사 완료 처리된 현장이라 더 올릴 수 없습니다. 추가할 내용은 사장님께 말씀해 주세요.</p>
      ) : (
        <div className="mt-5 min-w-0"><EntryComposer upload={upload} post={post} allowTimeEdit={false} /></div>
      )}
      <section className="mt-8">
        <h2 className="text-base font-bold">올라간 소식 ({log.entries.length})</h2>
        <ul className="mt-2 divide-y divide-slate-200 border-y border-slate-200">
          {[...log.entries].reverse().slice(0, 20).map((e) => (
            <li key={e.id} className="py-3">
              <p className="text-xs text-slate-500">{fmt(e.at)} · {KINDS.find((k) => k.value === e.kind)?.label}{e.photos.length ? ` · 사진 ${e.photos.length}장` : ""}</p>
              {e.text && <p className="mt-1 whitespace-pre-line text-sm">{e.text}</p>}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-500">잘못 올린 소식은 사장님께 지워 달라고 말씀해 주세요.</p>
      </section>
    </div>
  );
}
