"use client";

import { useState } from "react";

export type ZipPhoto = { src: string; name: string };

// 현장 사진을 한 파일(ZIP)로 내려받는다. 폐업 지원금 정산에 철거 전·후 사진을 낼 때 쓰라고 만든 버튼.
export default function PhotoZipButton({ photos, fileName, note }: { photos: ZipPhoto[]; fileName: string; note: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [progress, setProgress] = useState(0);

  async function download() {
    setState("busy");
    setProgress(0);
    try {
      const { default: JSZip } = await import("jszip");
      const zip = new JSZip();
      zip.file("공사내역.txt", note);
      let done = 0;
      for (const p of photos) {
        const res = await fetch(p.src);
        if (res.ok) zip.file(p.name, await res.blob());
        done++;
        setProgress(Math.round((done / photos.length) * 100));
      }
      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setState("done");
    } catch {
      setState("error");
    }
  }

  return (
    <div className="zip-box">
      <button type="button" className="calc-secondary" style={{ width: "100%" }} onClick={download} disabled={state === "busy"}>
        {state === "busy" ? `사진 묶는 중... ${progress}%` : `현장 사진 ${photos.length}장 한 번에 받기`}
      </button>
      <p>{state === "done" ? "내려받았어요. 휴대폰은 '파일' 앱의 다운로드 폴더에 있습니다." : state === "error" ? "내려받지 못했어요. 잠시 후 다시 눌러 주세요." : "철거 전·후 사진과 공사내역이 한 파일로 묶입니다. 폐업 지원금 정산 서류로 쓰세요."}</p>
    </div>
  );
}
