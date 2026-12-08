"use client";

import { useEffect, useRef } from "react";

// 고객님이 마지막으로 이 현장 일지를 본 뒤에 올라온 소식에 '새 소식' 표시를 붙인다.
// 기록은 이 휴대폰(브라우저)에만 남는다. 화면 표시는 DOM에 직접 붙인다(서버 화면과 어긋나지 않게).
export default function NewSinceMarker({ siteId, latest }: { siteId: string; latest: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const key = `dada-fl-seen-${siteId}`;
    let seen = "";
    try {
      seen = localStorage.getItem(key) ?? "";
      if (latest) localStorage.setItem(key, latest);
    } catch {
      return;
    }
    if (!seen) return;
    let n = 0;
    document.querySelectorAll<HTMLElement>(".fl-entry[data-at]").forEach((el) => {
      if ((el.dataset.at ?? "") > seen) {
        el.classList.add("is-new");
        n++;
      }
    });
    if (n && ref.current) {
      ref.current.textContent = `지난번에 보신 뒤 새 소식 ${n}개가 올라왔어요.`;
      ref.current.hidden = false;
    }
  }, [siteId, latest]);
  return <p ref={ref} className="fl-newcount" role="status" hidden />;
}
