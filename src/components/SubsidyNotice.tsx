"use client";

import { useEffect, useRef, useState } from "react";

const KEY = "dada-subsidy-notice-hide";

function todayKST(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
}

// 첫 화면 지원금 공지. 하루 보지 않기를 누르면 그날(한국 시간)은 다시 뜨지 않는다.
export default function SubsidyNotice() {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let hidden = false;
    try {
      hidden = localStorage.getItem(KEY) === todayKST() || sessionStorage.getItem(KEY) === "1";
    } catch {
      /* 저장소가 막힌 브라우저는 매번 보여준다 */
    }
    if (hidden) return;
    const t = setTimeout(() => setOpen(true), 1200);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!open) return;
    dialogRef.current?.querySelector<HTMLElement>(".notice-go")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  function close(forToday: boolean) {
    try {
      if (forToday) localStorage.setItem(KEY, todayKST());
      else sessionStorage.setItem(KEY, "1");
    } catch {
      /* noop */
    }
    setOpen(false);
  }

  if (!open) return null;
  return (
    <div className="notice-backdrop" onClick={(e) => { if (e.target === e.currentTarget) close(false); }}>
      <div className="notice" role="dialog" aria-modal="true" aria-labelledby="notice-title" ref={dialogRef}>
        <button type="button" className="notice-x" aria-label="닫기" onClick={() => close(false)}>×</button>
        <p className="notice-tag">공지 · 2026 점포철거비</p>
        <h2 id="notice-title">폐업 지원금은<br /><span>가만히 있으면 안 나옵니다.</span></h2>
        <p>가게 철거비는 공단에서 <b>평당 20만원, 최대 600만원</b>까지 지원합니다. 대신 직접 신청해야 하고, 그해 예산이 다 쓰이면 접수가 끝나요.</p>
        <p>철거 날짜가 아직 남았어도 대상인지 먼저 확인해 두세요.</p>
        <a className="notice-go" href="/calculator?type=store#check" onClick={() => { try { sessionStorage.setItem(KEY, "1"); } catch { /* noop */ } }}>대상인지 1분 만에 확인 <span aria-hidden="true">→</span></a>
        <p className="notice-fine">2025년 7월 11일 이후 폐업 기준 · 부가세 제외 · 지원 여부와 금액은 소상공인시장진흥공단 심사로 결정</p>
        <div className="notice-foot">
          <button type="button" onClick={() => close(true)}>오늘 하루 보지 않기</button>
          <button type="button" onClick={() => close(false)}>닫기</button>
        </div>
      </div>
    </div>
  );
}
