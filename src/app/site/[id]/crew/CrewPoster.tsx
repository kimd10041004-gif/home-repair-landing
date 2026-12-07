"use client";

import { useState } from "react";
import type { FieldLog } from "@/lib/fieldLog";
import EntryComposer, { KINDS, type NewEntry } from "@/components/fieldlog/EntryComposer";

function fmt(iso: string): string {
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}

// 팀장용: 이 현장에 소식과 사진만 올린다. 지우기·수정은 사장님(관리자)만 할 수 있다.
export default function CrewPoster({ initial, crewKey }: { initial: FieldLog; crewKey: string }) {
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

  return (
    <div className="admin-page mx-auto max-w-xl px-4 py-6 pb-20 text-slate-900">
      <p className="text-xs font-semibold tracking-wide text-[#8b6343]">다다철거 · 팀장용</p>
      <h1 className="mt-1 text-xl font-bold">{log.title}</h1>
      <p className="mt-1 text-sm text-slate-500">여기 올린 소식과 사진은 고객님 현장 일지에 바로 보입니다. 이 링크는 고객님께 보내지 마세요.</p>
      {msg && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm" role="status">{msg}</p>}
      {log.status === "done" ? (
        <p className="mt-6 rounded-lg bg-slate-100 p-4 text-sm">공사 완료 처리된 현장이라 더 올릴 수 없습니다. 추가할 내용은 사장님께 말씀해 주세요.</p>
      ) : (
        <div className="mt-5"><EntryComposer upload={upload} post={post} allowTimeEdit={false} /></div>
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
