"use client";

// 손님께 보내는 견적서 그림: 계약서 앱 견적서 도구와 같은 그림(같은 코드로 그림). 저장·카톡 보내기·인쇄.
import { useEffect, useState } from "react";
import { DocOverlay } from "../../DocPaper";
import { Notice, Skeleton, btn, ghostOnWhite, toast } from "../../../ds";
import { bizFromSettings, renderQuotePng } from "@/lib/quotePaper";

const FONT_CSS = "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;600;700&family=Noto+Serif+KR:wght@700;900&display=swap";

export default function QuotePaper({ id, open, onClose, name }: { id: string; open: boolean; onClose: () => void; name: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    let off = false, made: string | null = null;
    // 견적서 도구와 같은 글꼴
    if (!document.querySelector(`link[href="${FONT_CSS}"]`)) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = FONT_CSS; document.head.appendChild(l); }
    void (async () => {
      try {
        const r = await fetch(`/api/admin/docs/q/${id}/paper`, { cache: "no-store" });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) { if (!off) setErr(d.error ?? "견적서를 불러오지 못했어요."); return; }
        const b = await renderQuotePng(d.quote, bizFromSettings(d.biz));
        if (off) return;
        made = URL.createObjectURL(b); setBlob(b); setUrl(made);
      } catch { if (!off) setErr("견적서 그림을 만들지 못했어요. 다시 열어 주세요."); }
    })();
    return () => { off = true; if (made) URL.revokeObjectURL(made); setUrl(null); setBlob(null); setErr(null); };
  }, [open, id]);
  const file = `다다철거_견적서_${name}`.replace(/[\\/:*?"<>|\s·]+/g, "_").replace(/_+/g, "_") + ".png";
  async function share() {
    if (!blob) return;
    const f = new File([blob], file, { type: "image/png" });
    const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
    if (nav.share && nav.canShare?.({ files: [f] })) { try { await nav.share({ files: [f], title: "다다철거 견적서" }); return; } catch (e) { if (e instanceof Error && e.name === "AbortError") return; } }
    save(); toast("이 기기는 바로 보내기가 안 돼서 그림을 저장했어요. 카톡에서 사진으로 보내 주세요.", "neutral");
  }
  function save() { if (!url) return; const a = document.createElement("a"); a.href = url; a.download = file; a.click(); }
  return (
    <DocOverlay open={open} title="손님께 보내는 견적서" onClose={onClose}>
      {err ? <Notice tone="danger">{err}</Notice> : !url ? <Skeleton rows={8} /> : (
        <div className="grid gap-3">
          <div className="grid grid-cols-3 gap-2 print:hidden">
            <button type="button" onClick={() => void share()} className={`${btn} w-full`}>카톡으로 보내기</button>
            <button type="button" onClick={save} className={`${ghostOnWhite} w-full`}>그림 저장</button>
            <button type="button" onClick={() => window.print()} className={`${ghostOnWhite} w-full`}>인쇄·PDF</button>
          </div>
          <p className="text-[13px] text-[#6b7684] print:hidden">계약서 앱 견적서 도구와 같은 그림이에요(같은 코드로 그려요).</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="견적서 그림" className="w-full rounded-xl bg-white shadow-[0_1px_3px_rgba(17,24,39,0.08)]" />
        </div>
      )}
    </DocOverlay>
  );
}
