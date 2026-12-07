"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import type { FieldEntry, FieldEntryKind, FieldLog, FieldPhase, FieldPhoto } from "@/lib/fieldLog";
import { compressImageFile } from "../../imageCompress";

const KINDS: { value: FieldEntryKind; label: string; template: string }[] = [
  { value: "arrive", label: "팀 도착", template: "팀이 현장에 도착했습니다. 엘리베이터·복도 보양부터 시작합니다." },
  { value: "start", label: "작업 시작", template: "보양을 마치고 철거를 시작합니다." },
  { value: "progress", label: "진행 소식", template: "" },
  { value: "finish", label: "오늘 마무리", template: "오늘 작업을 마쳤습니다. 현장 정리와 폐기물 반출까지 끝냈습니다." },
  { value: "note", label: "안내", template: "" },
];
const PHASES: { value: FieldPhase; label: string }[] = [
  { value: "before", label: "철거 전" },
  { value: "during", label: "작업 중" },
  { value: "after", label: "철거 후" },
];
const SPOTS = ["거실", "주방", "안방", "작은방", "욕실", "현관", "베란다", "홀", "카운터", "공용부"];

function nowLocal(): string {
  const d = new Date();
  const kst = new Date(d.getTime() + 9 * 3600_000);
  return kst.toISOString().slice(0, 16);
}
function localToIso(v: string): string {
  // 입력값은 한국 시간 기준으로 해석한다.
  return new Date(`${v}:00+09:00`).toISOString();
}
function fmt(iso: string): string {
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}

export default function FieldLogEditor({ initial }: { initial: FieldLog }) {
  const [log, setLog] = useState<FieldLog>(initial);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [kind, setKind] = useState<FieldEntryKind>("arrive");
  const [text, setText] = useState(KINDS[0].template);
  const [at, setAt] = useState(nowLocal());
  const [phase, setPhase] = useState<FieldPhase>("before");
  const [spot, setSpot] = useState("거실");
  const [photos, setPhotos] = useState<FieldPhoto[]>([]);
  const [uploading, setUploading] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  async function save(next: FieldLog, note = "저장했습니다.") {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/sites/${log.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "저장하지 못했습니다.");
      setLog(data);
      setMsg(note);
      return true;
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "저장하지 못했습니다.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files).slice(0, 12);
    setUploading((n) => n + list.length);
    for (const f of list) {
      try {
        const c = await compressImageFile(f, { maxDimension: 1600, quality: 0.82 });
        const fd = new FormData();
        fd.append("file", c);
        const res = await fetch("/api/admin/photos", { method: "POST", body: fd });
        const data = await res.json();
        if (res.ok) setPhotos((p) => [...p, { url: data.url, phase, spot }]);
        else setMsg(data.error ?? "사진 업로드 실패");
      } catch {
        setMsg("사진 업로드 중 오류가 났습니다.");
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (fileRef.current) fileRef.current.value = "";
  }

  async function post() {
    if (!text.trim() && photos.length === 0) return;
    const entry: FieldEntry = { id: crypto.randomUUID(), at: localToIso(at), kind, text: text.trim(), photos };
    const status = log.status === "scheduled" && (kind === "arrive" || kind === "start") ? "working" : log.status;
    const ok = await save({ ...log, status, entries: [...log.entries, entry] }, "소식을 올렸습니다. 고객님 링크에 바로 보입니다.");
    if (ok) {
      setPhotos([]);
      setKind("progress");
      setText("");
      setAt(nowLocal());
    }
  }

  async function removeEntry(id: string) {
    if (!confirm("이 소식을 지울까요?")) return;
    await save({ ...log, entries: log.entries.filter((e) => e.id !== id) }, "지웠습니다.");
  }

  async function complete() {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
    await save({ ...log, status: "done", completedAt: log.completedAt || today }, "공사 완료로 바꿨습니다. 고객님 화면에 완료 확인서가 나옵니다.");
  }

  async function share() {
    const link = `${window.location.origin}/site/${log.id}`;
    const textMsg = `[다다철거] ${log.customer ? `${log.customer}, ` : ""}${log.title} 현장 일지입니다. 공사 소식과 사진을 이 링크에서 보실 수 있어요.\n${link}`;
    if (navigator.share) {
      try { await navigator.share({ title: "다다철거 현장 일지", text: textMsg }); return; } catch { /* 취소 */ }
    }
    try { await navigator.clipboard.writeText(textMsg); setMsg("링크와 안내 문구를 복사했습니다. 카톡에 붙여넣으세요."); } catch { setMsg(link); }
  }

  async function removeSite() {
    if (!confirm("이 현장 일지를 통째로 지울까요? 고객님 링크도 열리지 않게 됩니다.")) return;
    const res = await fetch(`/api/admin/sites/${log.id}`, { method: "DELETE" });
    if (res.ok) window.location.href = "/admin/sites";
  }

  const input = "min-h-12 w-full rounded-lg border border-slate-300 px-3";
  const chip = (on: boolean) => `min-h-11 rounded-lg border px-3 text-sm ${on ? "border-[#23392f] bg-[#23392f] text-white" : "border-slate-300 bg-white"}`;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 pb-40 text-slate-900">
      <Link href="/admin/sites" className="text-sm text-slate-500">← 현장 목록</Link>
      <h1 className="mt-3 text-2xl font-bold">{log.title}</h1>

      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={share} className="min-h-12 rounded-lg bg-[#23392f] px-4 font-semibold text-white">고객님께 링크 보내기</button>
        <a href={`/site/${log.id}`} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center rounded-lg border border-slate-300 px-4">고객 화면 보기 ↗</a>
      </div>

      {msg && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm" role="status">{msg}</p>}

      <section className="mt-8 rounded-xl border border-slate-300 bg-white p-4">
        <h2 className="text-lg font-bold">소식 올리기</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {KINDS.map((k) => <button key={k.value} type="button" className={chip(kind === k.value)} onClick={() => { setKind(k.value); if (k.template) setText(k.template); else if (KINDS.some((x) => x.template === text)) setText(""); }}>{k.label}</button>)}
        </div>
        <label className="mt-4 block text-sm font-semibold">시간</label>
        <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} className={input} />
        <label className="mt-4 block text-sm font-semibold">내용</label>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="예: 거실 마루 철거를 마쳤습니다. 내일은 주방을 합니다." className="w-full rounded-lg border border-slate-300 p-3" />

        <div className="mt-4 rounded-lg bg-slate-50 p-3">
          <p className="text-sm font-semibold">사진</p>
          <div className="mt-2 flex flex-wrap gap-2">{PHASES.map((p) => <button key={p.value} type="button" className={chip(phase === p.value)} onClick={() => setPhase(p.value)}>{p.label}</button>)}</div>
          <div className="mt-2 flex flex-wrap gap-2">{SPOTS.map((s) => <button key={s} type="button" className={chip(spot === s)} onClick={() => setSpot(s)}>{s}</button>)}</div>
          <input value={spot} onChange={(e) => setSpot(e.target.value)} className={`${input} mt-2`} placeholder="위치 직접 입력" aria-label="사진 위치" />
          <p className="mt-2 text-xs text-slate-500">같은 위치에 &lsquo;철거 전&rsquo;과 &lsquo;철거 후&rsquo; 사진이 둘 다 있으면 고객님 화면에서 밀어서 비교할 수 있게 됩니다.</p>
          <button type="button" onClick={() => fileRef.current?.click()} className="mt-3 min-h-12 w-full rounded-lg border-2 border-dashed border-slate-400 bg-white font-semibold">{uploading > 0 ? `올리는 중... (${uploading})` : `+ ${PHASES.find((p) => p.value === phase)?.label} · ${spot} 사진 추가`}</button>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => onFiles(e.target.files)} />
          {photos.length > 0 && (
            <ul className="mt-3 grid grid-cols-3 gap-2">
              {photos.map((p, i) => (
                <li key={p.url} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt="" className="aspect-square w-full rounded object-cover" />
                  <span className="absolute bottom-0 left-0 bg-black/70 px-1 text-[10px] text-white">{PHASES.find((x) => x.value === p.phase)?.label} · {p.spot}</span>
                  <button type="button" onClick={() => setPhotos(photos.filter((_, j) => j !== i))} className="absolute right-0 top-0 h-7 w-7 bg-black/70 text-white" aria-label="사진 빼기">×</button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button type="button" onClick={post} disabled={saving || uploading > 0 || (!text.trim() && photos.length === 0)} className="mt-4 min-h-14 w-full rounded-lg bg-[#8b6343] text-lg font-bold text-white disabled:opacity-50">{saving ? "올리는 중..." : "고객님께 소식 올리기"}</button>
      </section>

      <section className="mt-8">
        <h2 className="text-lg font-bold">올린 소식 ({log.entries.length})</h2>
        <ul className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
          {[...log.entries].reverse().map((e) => (
            <li key={e.id} className="flex gap-3 py-3">
              <div className="flex-1">
                <p className="text-xs text-slate-500">{fmt(e.at)} · {KINDS.find((k) => k.value === e.kind)?.label}</p>
                <p className="mt-1 whitespace-pre-line text-sm">{e.text}</p>
                {e.photos.length > 0 && <p className="mt-1 text-xs text-slate-500">사진 {e.photos.length}장</p>}
              </div>
              <button type="button" onClick={() => removeEntry(e.id)} className="h-10 shrink-0 rounded border border-slate-300 px-3 text-xs">지우기</button>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-8 rounded-xl border border-slate-300 bg-white p-4">
        <h2 className="text-lg font-bold">현장 정보</h2>
        <label className="mt-3 block text-sm font-semibold">현장 이름</label>
        <input value={log.title} onChange={(e) => setLog({ ...log, title: e.target.value })} className={input} />
        <label className="mt-3 block text-sm font-semibold">고객님 호칭 (선택)</label>
        <input value={log.customer} onChange={(e) => setLog({ ...log, customer: e.target.value })} placeholder="예: 김OO 고객님" className={input} />
        <label className="mt-3 block text-sm font-semibold">작업 범위</label>
        <textarea value={log.scope} onChange={(e) => setLog({ ...log, scope: e.target.value })} rows={3} placeholder="예: 거실·주방·욕실 2칸 철거, 공용부 보양, 폐기물 반출" className="w-full rounded-lg border border-slate-300 p-3" />
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div><label className="block text-sm font-semibold">시작일</label><input type="date" value={log.startDate} onChange={(e) => setLog({ ...log, startDate: e.target.value })} className={input} /></div>
          <div><label className="block text-sm font-semibold">완료 예정일</label><input type="date" value={log.endDate} onChange={(e) => setLog({ ...log, endDate: e.target.value })} className={input} /></div>
        </div>
        <label className="mt-3 block text-sm font-semibold">상태</label>
        <select value={log.status} onChange={(e) => setLog({ ...log, status: e.target.value as FieldLog["status"] })} className={input}>
          <option value="scheduled">공사 예정</option>
          <option value="working">철거 진행 중</option>
          <option value="done">공사 완료</option>
        </select>
        {log.status === "done" && (<><label className="mt-3 block text-sm font-semibold">완료일</label><input type="date" value={log.completedAt} onChange={(e) => setLog({ ...log, completedAt: e.target.value })} className={input} /></>)}
        <button type="button" onClick={() => save(log)} disabled={saving} className="mt-4 min-h-12 w-full rounded-lg bg-[#23392f] font-semibold text-white disabled:opacity-50">현장 정보 저장</button>
        {log.status !== "done" && <button type="button" onClick={complete} disabled={saving} className="mt-2 min-h-12 w-full rounded-lg border border-[#23392f] font-semibold">공사 완료 처리 (완료 확인서 열기)</button>}
      </section>

      <button type="button" onClick={removeSite} className="mt-10 text-sm text-red-600 underline">이 현장 일지 삭제</button>
    </div>
  );
}
