"use client";

// 손님께 보내는 견적서 그림: 계약서 앱 견적서 도구와 같은 그림(같은 코드로 그림). 저장·카톡 보내기·인쇄.
import { useEffect, useState } from "react";
import { DocOverlay } from "../../DocPaper";
import { Notice, Skeleton, btn, ghostOnWhite, toast } from "../../../ds";
import { bizFromSettings, copyQuoteImage, ensureQuoteFonts, quoteFileName, renderQuotePng, saveQuoteImage, shareQuoteImage } from "@/lib/quotePaper";


export default function QuotePaper({ id, open, onClose }: { id: string; open: boolean; onClose: () => void; name?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [file, setFile] = useState("견적서.png");
  const [bizName, setBizName] = useState("");
  useEffect(() => {
    if (!open) return;
    let off = false, made: string | null = null;
    // 견적서 도구와 같은 글꼴
    ensureQuoteFonts();
    void (async () => {
      try {
        const r = await fetch(`/api/admin/docs/q/${id}/paper`, { cache: "no-store" });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) { if (!off) setErr(d.error ?? "견적서를 불러오지 못했어요."); return; }
        const bz = bizFromSettings(d.biz);
        const b = await renderQuotePng(d.quote, bz);
        if (off) return;
        setFile(quoteFileName(d.quote ?? {})); setBizName(bz.name ?? "");
        made = URL.createObjectURL(b); setBlob(b); setUrl(made);
      } catch { if (!off) setErr("견적서 그림을 만들지 못했어요. 다시 열어 주세요."); }
    })();
    return () => { off = true; if (made) URL.revokeObjectURL(made); setUrl(null); setBlob(null); setErr(null); };
  }, [open, id]);
  async function share() {
    if (!blob) return;
    if ((await shareQuoteImage(blob, file, bizName)) === "saved") toast("이 기기는 바로 보내기가 안 돼서 그림을 저장했어요. 카톡에서 사진으로 보내 주세요.", "neutral");
  }
  function save() { if (blob) saveQuoteImage(blob, file); }
  async function copy() { if (blob) toast(await copyQuoteImage(blob) ? "그림을 복사했어요. 카카오톡 PC 대화창에 붙여넣기(Ctrl+V) 하세요." : "이 화면에서는 그림 복사가 막혀 있어요. 그림 저장을 써 주세요.", "neutral"); }
  return (
    <DocOverlay open={open} title="손님께 보내는 견적서" onClose={onClose}>
      {err ? <Notice tone="danger">{err}</Notice> : !url ? <Skeleton rows={8} /> : (
        <div className="grid gap-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 print:hidden">
            <button type="button" onClick={() => void share()} className={`${btn} col-span-2 w-full sm:col-span-1`}>카톡으로 보내기</button>
            <button type="button" onClick={save} className={`${ghostOnWhite} w-full`}>그림 저장</button>
            <button type="button" onClick={() => void copy()} className={`${ghostOnWhite} w-full`}>그림 복사(PC 카톡)</button>
            <button type="button" onClick={() => window.print()} className={`${ghostOnWhite} col-span-2 w-full sm:col-span-1`}>인쇄·PDF</button>
          </div>
          <p className="text-[13px] text-[#6b7684] print:hidden">계약서 앱 견적서 도구와 같은 그림이에요(같은 코드로 그려요).</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="견적서 그림" className="w-full rounded-xl bg-white shadow-[0_1px_3px_rgba(17,24,39,0.08)]" />
        </div>
      )}
    </DocOverlay>
  );
}
