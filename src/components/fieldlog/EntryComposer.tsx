"use client";

import { useRef, useState } from "react";
import type { FieldEntryKind, FieldPhase, FieldPhoto } from "@/lib/fieldLog";
import { compressImageFile } from "@/app/admin/imageCompress";

export const KINDS: { value: FieldEntryKind; label: string; template: string }[] = [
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
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 16);
}

export type NewEntry = { at: string; kind: FieldEntryKind; text: string; photos: FieldPhoto[] };

type Props = {
  upload: (file: File) => Promise<{ url?: string; error?: string }>;
  post: (entry: NewEntry) => Promise<boolean>;
  allowTimeEdit?: boolean;
};

// 소식 올리기 화면. 사장님(관리자)과 팀장(현장 링크)이 같이 쓴다.
export default function EntryComposer({ upload, post, allowTimeEdit = true }: Props) {
  const [kind, setKind] = useState<FieldEntryKind>("arrive");
  const [text, setText] = useState(KINDS[0].template);
  const [at, setAt] = useState<string | null>(null); // null = 올리는 순간의 시각
  const [phase, setPhase] = useState<FieldPhase>("before");
  const [spot, setSpot] = useState("거실");
  const [photos, setPhotos] = useState<FieldPhoto[]>([]);
  const [uploading, setUploading] = useState(0);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files).slice(0, 15);
    const tag = { phase, spot };
    setError(null);
    setUploading((n) => n + list.length);
    for (const f of list) {
      try {
        const c = await compressImageFile(f, { maxDimension: 1600, quality: 0.82 });
        const r = await upload(c);
        if (r.url) setPhotos((p) => [...p, { url: r.url!, ...tag }]);
        else setError(r.error ?? "사진을 올리지 못했습니다.");
      } catch {
        setError("사진을 올리는 중 연결이 끊겼습니다. 다시 시도해 주세요.");
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (fileRef.current) fileRef.current.value = "";
  }

  async function submit() {
    if (!text.trim() && photos.length === 0) return;
    setPosting(true);
    setError(null);
    const iso = at ? new Date(`${at}:00+09:00`).toISOString() : new Date().toISOString();
    const ok = await post({ at: iso, kind, text: text.trim(), photos });
    setPosting(false);
    if (ok) {
      setPhotos([]);
      setKind("progress");
      setText("");
      setAt(null);
      setPhase("after");
    }
  }

  const chip = (on: boolean) => `min-h-11 rounded-[10px] border px-3 text-[14px] font-semibold transition-colors ${on ? "border-[1.5px] border-[#23392f] bg-[#eaf1ec] text-[#23392f]" : "border-[#e5e8eb] bg-white text-[#4e5968] active:bg-[#f2f4f6]"}`;

  return (
    <section className="rounded-2xl bg-white p-4">
      <h2 className="text-[17px] font-bold text-[#191f28]">소식 올리기</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {KINDS.map((k) => (
          <button key={k.value} type="button" className={chip(kind === k.value)} onClick={() => { setKind(k.value); if (k.template) setText(k.template); else if (KINDS.some((x) => x.template && x.template === text)) setText(""); }}>{k.label}</button>
        ))}
      </div>
      <label className="mt-4 block text-sm font-semibold" htmlFor="fl-text">내용</label>
      <textarea id="fl-text" value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="예: 거실 마루 철거를 마쳤습니다. 내일은 주방을 합니다." className="w-full rounded-lg border border-[#e5e8eb] p-3 text-base" />

      {allowTimeEdit && (
        <div className="mt-3 text-sm">
          {at === null ? (
            <button type="button" className="min-h-11 text-[#6b7684] underline underline-offset-2" onClick={() => setAt(nowLocal())}>시간: 지금 올리는 시각으로 · 바꾸기</button>
          ) : (
            <div className="flex items-center gap-2">
              <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} className="min-h-11 flex-1 rounded-lg border border-[#e5e8eb] px-3" aria-label="소식 시간" />
              <button type="button" className="min-h-11 rounded-lg border border-[#e5e8eb] px-3" onClick={() => setAt(null)}>지금으로</button>
            </div>
          )}
        </div>
      )}

      <div className="mt-4 rounded-xl bg-[#f7f8fa] p-3">
        <p className="text-sm font-semibold">사진 · 먼저 아래 두 줄을 고르고 찍으세요</p>
        <div className="mt-2 flex flex-wrap gap-2">{PHASES.map((p) => <button key={p.value} type="button" className={chip(phase === p.value)} onClick={() => setPhase(p.value)}>{p.label}</button>)}</div>
        <div className="mt-2 flex flex-wrap gap-2">{SPOTS.map((s) => <button key={s} type="button" className={chip(spot === s)} onClick={() => setSpot(s)}>{s}</button>)}</div>
        <input value={spot} onChange={(e) => setSpot(e.target.value)} className="mt-2 min-h-11 w-full rounded-lg border border-[#e5e8eb] px-3 text-base" placeholder="위치 직접 입력" aria-label="사진 위치" />
        <p className="mt-2 text-[12.5px] leading-5 text-[#8b95a1]">같은 위치에 &lsquo;철거 전&rsquo;과 &lsquo;철거 후&rsquo; 사진이 둘 다 있으면, 고객님 화면에서 밀어서 비교할 수 있게 됩니다.</p>
        <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading > 0} className="mt-3 min-h-14 w-full rounded-lg border-2 border-dashed border-[#c9ced4] bg-white text-[#4e5968] active:bg-[#f2f4f6] text-base font-semibold disabled:opacity-60">
          {uploading > 0 ? `사진 올리는 중... ${uploading}장 남음` : `+ ${PHASES.find((p) => p.value === phase)?.label} · ${spot || "위치"} 사진 찍기/고르기`}
        </button>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => onFiles(e.target.files)} />
        {photos.length > 0 && (
          <ul className="mt-3 grid grid-cols-3 gap-2">
            {photos.map((p, i) => (
              <li key={p.url} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" className="aspect-square w-full rounded-lg object-cover" />
                <span className="absolute bottom-0 left-0 bg-black/70 px-1 text-[10px] text-white">{PHASES.find((x) => x.value === p.phase)?.label} · {p.spot}</span>
                <button type="button" onClick={() => setPhotos(photos.filter((_, j) => j !== i))} className="absolute right-1 top-1 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white" aria-label="사진 빼기"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg></button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {error && <p className="mt-3 rounded-xl bg-[#ffeeee] p-3 text-[14px] text-[#b0182a]" role="alert">{error}</p>}
      <button type="button" onClick={submit} disabled={posting || uploading > 0 || (!text.trim() && photos.length === 0)} className="mt-4 h-14 w-full rounded-xl bg-[#23392f] text-[17px] font-bold text-white active:opacity-80 disabled:opacity-40">
        {posting ? "올리는 중..." : uploading > 0 ? "사진 다 올라가면 눌러 주세요" : "고객님께 소식 올리기"}
      </button>
    </section>
  );
}
