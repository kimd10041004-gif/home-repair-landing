"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { FieldLog } from "@/lib/fieldLog";
import EntryComposer, { KINDS, type NewEntry } from "@/components/fieldlog/EntryComposer";

function fmt(iso: string): string {
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}
function todayKst(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
}

async function shareOrCopy(title: string, text: string, setMsg: (m: string) => void) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return;
    } catch {
      /* 공유창을 닫은 경우 복사로 넘어간다 */
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    setMsg("링크와 안내 문구를 복사했습니다. 카톡에 붙여넣으세요.");
  } catch {
    setMsg(text);
  }
}

export default function FieldLogEditor({ initial }: { initial: FieldLog }) {
  const [log, setLog] = useState<FieldLog>(initial);
  const [form, setForm] = useState({ title: initial.title, customer: initial.customer, scope: initial.scope, startDate: initial.startDate, endDate: initial.endDate, status: initial.status, completedAt: initial.completedAt, plan: initial.plan ?? [] });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/admin/sites/${initial.id}`, { cache: "no-store" });
    if (res.ok) setLog(await res.json());
  }, [initial.id]);

  // 팀장이 올린 소식이 바로 보이도록, 화면으로 돌아올 때마다 다시 불러온다.
  useEffect(() => {
    const onFocus = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("focus", onFocus);
    return () => { document.removeEventListener("visibilitychange", onFocus); window.removeEventListener("focus", onFocus); };
  }, [refresh]);

  async function call(url: string, init: RequestInit, ok: string): Promise<boolean> {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init.headers ?? {}) } });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "처리하지 못했습니다.");
      if (data && data.id) setLog(data);
      setMsg(ok);
      return true;
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "처리하지 못했습니다. 인터넷 연결을 확인해 주세요.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File) {
    const fd = new FormData();
    fd.append("file", file);
    try {
      // 현장별 폴더(field-photos/<id>)에 저장해, 현장을 지우면 사진도 함께 지워지게 한다.
      const res = await fetch(`/api/crew/${log.id}/photos`, { method: "POST", body: fd, headers: { "x-crew-key": log.crewKey } });
      const data = await res.json();
      return res.ok ? { url: data.url as string } : { error: (data.error as string) ?? "업로드 실패" };
    } catch {
      return { error: "사진을 올리는 중 연결이 끊겼습니다." };
    }
  }

  const post = (entry: NewEntry) => call(`/api/admin/sites/${log.id}/entries`, { method: "POST", body: JSON.stringify(entry) }, "소식을 올렸습니다. 고객님 링크에 바로 보입니다.");
  const removeEntry = (id: string) => { if (confirm("이 소식을 지울까요?")) void call(`/api/admin/sites/${log.id}/entries/${id}`, { method: "DELETE" }, "지웠습니다."); };
  const saveInfo = (extra: Record<string, unknown> = {}, note = "현장 정보를 저장했습니다.") => call(`/api/admin/sites/${log.id}`, { method: "PUT", body: JSON.stringify({ ...form, ...extra }) }, note);

  async function complete() {
    const completedAt = form.completedAt || todayKst();
    setForm({ ...form, status: "done", completedAt });
    await saveInfo({ status: "done", completedAt }, "공사 완료로 바꿨습니다. 고객님 화면에 완료 확인서가 나옵니다.");
  }

  async function regenerateCrew() {
    if (!confirm("팀장용 링크를 새로 만들까요? 이전 링크는 더 이상 쓸 수 없게 됩니다.")) return;
    await saveInfo({ regenerateCrewKey: true }, "팀장용 링크를 새로 만들었습니다.");
  }

  function shareCustomer() {
    const link = `${window.location.origin}/site/${log.id}`;
    const who = form.customer ? `${form.customer}, ` : "";
    void shareOrCopy("다다철거 현장 일지", `[다다철거] ${who}${form.title} 현장 일지입니다. 공사 소식과 사진을 이 링크에서 보실 수 있어요.\n${link}`, setMsg);
  }
  function shareCrew() {
    const link = `${window.location.origin}/site/${log.id}/crew?k=${log.crewKey}`;
    void shareOrCopy("현장 소식 올리기", `[다다철거 팀장용] ${form.title} 현장 소식 올리는 링크입니다. 도착·시작·마무리 때 사진과 함께 올려 주세요. (고객님께 보내지 마세요)\n${link}`, setMsg);
  }

  async function removeSite() {
    if (!confirm("이 현장 일지를 통째로 지울까요? 고객님 링크와 팀장 링크도 열리지 않게 됩니다.")) return;
    const res = await fetch(`/api/admin/sites/${log.id}`, { method: "DELETE" });
    if (res.ok) window.location.href = "/admin/sites";
    else setMsg("삭제하지 못했습니다.");
  }

  const input = "min-h-12 w-full rounded-lg border border-slate-300 px-3 text-base";

  return (
    <div className="admin-page mx-auto max-w-2xl px-4 py-8 pb-24 text-slate-900">
      <Link href="/admin/sites" className="text-sm text-slate-500">← 현장 목록</Link>
      <h1 className="mt-3 text-2xl font-bold">{log.title}</h1>
      <p className="mt-1 text-sm text-slate-500">{log.status === "done" ? "공사 완료" : log.status === "working" ? "철거 진행 중" : "공사 예정"} · 소식 {log.entries.length}개</p>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" onClick={shareCustomer} className="min-h-12 rounded-lg bg-[#23392f] px-3 font-semibold text-white">고객님께 링크 보내기</button>
        <button type="button" onClick={shareCrew} className="min-h-12 rounded-lg border border-[#23392f] px-3 font-semibold">팀장에게 올리기 링크</button>
        <a href={`/site/${log.id}`} target="_blank" rel="noopener noreferrer" className="col-span-2 flex min-h-11 items-center justify-center rounded-lg border border-slate-300 text-sm">고객님 화면 미리 보기 ↗</a>
      </div>
      <p className="mt-2 text-xs leading-5 text-slate-500">팀장용 링크로는 이 현장에 소식·사진만 올릴 수 있고, 금액·다른 현장·관리자 화면은 볼 수 없습니다.</p>

      {msg && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm" role="status">{msg}</p>}

      {log.status !== "done" ? (
        <div className="mt-6"><EntryComposer upload={upload} post={post} /></div>
      ) : (
        <p className="mt-6 rounded-lg bg-slate-100 p-4 text-sm">공사 완료된 현장입니다. 소식을 더 올리려면 아래 현장 정보에서 상태를 &lsquo;철거 진행 중&rsquo;으로 바꾸세요.</p>
      )}

      <section className="mt-8">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">올라간 소식 ({log.entries.length})</h2>
          <button type="button" onClick={() => void refresh()} className="min-h-10 rounded border border-slate-300 px-3 text-sm">새로고침</button>
        </div>
        {log.entries.length === 0 && <p className="mt-3 text-sm text-slate-500">아직 올라온 소식이 없습니다.</p>}
        <ul className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
          {[...log.entries].reverse().map((e) => (
            <li key={e.id} className="flex gap-3 py-3">
              <div className="flex-1">
                <p className="text-xs text-slate-500">{fmt(e.at)} · {KINDS.find((k) => k.value === e.kind)?.label}{e.by === "crew" ? " · 팀장" : ""}</p>
                {e.text && <p className="mt-1 whitespace-pre-line text-sm">{e.text}</p>}
                {e.photos.length > 0 && (
                  <div className="mt-2 flex gap-1 overflow-x-auto">
                    {e.photos.map((p) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={p.url} src={p.url} alt="" className="h-14 w-14 shrink-0 rounded object-cover" />
                    ))}
                  </div>
                )}
              </div>
              <button type="button" disabled={busy} onClick={() => removeEntry(e.id)} className="h-10 shrink-0 rounded border border-slate-300 px-3 text-xs">지우기</button>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8 rounded-xl border border-slate-300 bg-white p-4">
        <h2 className="text-lg font-bold">현장 정보</h2>
        <label className="mt-3 block text-sm font-semibold" htmlFor="f-title">현장 이름 <span className="font-normal text-slate-500">(고객님께 보입니다)</span></label>
        <input id="f-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={input} />
        <label className="mt-3 block text-sm font-semibold" htmlFor="f-customer">고객님 호칭 (선택)</label>
        <input id="f-customer" value={form.customer} onChange={(e) => setForm({ ...form, customer: e.target.value })} placeholder="예: 김OO 고객님" className={input} />
        <label className="mt-3 block text-sm font-semibold" htmlFor="f-scope">작업 범위 <span className="font-normal text-slate-500">(완료 확인서에 들어갑니다)</span></label>
        <textarea id="f-scope" value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })} rows={3} placeholder="예: 거실·주방·욕실 2칸 철거, 공용부 보양, 폐기물 반출" className="w-full rounded-lg border border-slate-300 p-3 text-base" />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div><label className="block text-sm font-semibold" htmlFor="f-start">시작일</label><input id="f-start" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className={input} /></div>
          <div><label className="block text-sm font-semibold" htmlFor="f-end">완료 예정일</label><input id="f-end" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className={input} /></div>
        </div>
        <div className="mt-4">
          <p className="text-sm font-semibold">공사 계획 <span className="font-normal text-slate-500">(고객님 화면에 날짜별로 보입니다)</span></p>
          <ul className="mt-2 flex flex-col gap-2">
            {form.plan.map((p, i) => (
              <li key={i} className="flex gap-2">
                <input type="date" value={p.date} aria-label={`${i + 1}번째 계획 날짜`} onChange={(e) => setForm({ ...form, plan: form.plan.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)) })} className="min-h-11 w-36 shrink-0 rounded-lg border border-slate-300 px-2 text-sm" />
                <input value={p.text} aria-label={`${i + 1}번째 계획 내용`} placeholder="예: 보양, 거실·주방 철거" onChange={(e) => setForm({ ...form, plan: form.plan.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-base" />
                <button type="button" aria-label={`${i + 1}번째 계획 빼기`} onClick={() => setForm({ ...form, plan: form.plan.filter((_, j) => j !== i) })} className="h-11 w-11 shrink-0 rounded-lg border border-slate-300">×</button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => {
            const last = form.plan[form.plan.length - 1]?.date || form.startDate || todayKst();
            const next = form.plan.length ? new Date(new Date(`${last}T12:00:00+09:00`).getTime() + 86_400_000).toISOString().slice(0, 10) : last;
            setForm({ ...form, plan: [...form.plan, { date: next, text: "" }] });
          }} className="mt-2 min-h-11 w-full rounded-lg border border-dashed border-slate-400 text-sm">+ 하루 계획 추가</button>
        </div>
        <label className="mt-3 block text-sm font-semibold" htmlFor="f-status">상태</label>
        <select id="f-status" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as FieldLog["status"] })} className={input}>
          <option value="scheduled">공사 예정</option>
          <option value="working">철거 진행 중</option>
          <option value="done">공사 완료</option>
        </select>
        {form.status === "done" && (<><label className="mt-3 block text-sm font-semibold" htmlFor="f-done">완료일</label><input id="f-done" type="date" value={form.completedAt} onChange={(e) => setForm({ ...form, completedAt: e.target.value })} className={input} /></>)}
        <button type="button" onClick={() => void saveInfo()} disabled={busy} className="mt-4 min-h-12 w-full rounded-lg bg-[#23392f] font-semibold text-white disabled:opacity-50">현장 정보 저장</button>
        {log.status !== "done" && <button type="button" onClick={complete} disabled={busy} className="mt-2 min-h-12 w-full rounded-lg border border-[#23392f] font-semibold">공사 완료 처리 (완료 확인서 열기)</button>}
      </section>

      <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-sm">
        <button type="button" onClick={regenerateCrew} className="text-slate-600 underline">팀장용 링크 새로 만들기</button>
        <button type="button" onClick={removeSite} className="text-red-600 underline">이 현장 일지 삭제</button>
      </div>
    </div>
  );
}
