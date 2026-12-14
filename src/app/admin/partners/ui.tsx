"use client";

// 업체 관리 화면의 기본 모양. 모든 업체 화면이 이것만 써서 같은 모양을 유지한다.
// - 글자: 제목 24px, 목록 15px, 보조 13px
// - 목록: 흰 카드 안에 줄로 나눈 묶음(아이폰 설정 화면처럼), 한 줄 높이 56px 이상
// - 색: 강조는 진녹색 하나. 빨강·주황·초록은 상태 점에만 쓴다.
// - 입력은 화면 안에 펼치지 않고 아래에서 올라오는 시트에서 한다.

import { useEffect, useId, useRef } from "react";
import Link from "next/link";

export type Tone = "urgent" | "wait" | "done" | "none";
const DOT: Record<Tone, string> = { urgent: "bg-red-500", wait: "bg-amber-400", done: "bg-emerald-500", none: "bg-slate-300" };
const TONE_TEXT: Record<Tone, string> = { urgent: "text-red-600", wait: "text-amber-700", done: "text-emerald-700", none: "text-slate-500" };

export function PageHead({ title, sub, back, right }: { title: string; sub?: React.ReactNode; back?: { href: string; label: string }; right?: React.ReactNode }) {
  return (
    <header className="grid gap-1">
      {back && <Link href={back.href} className="-ml-1 inline-flex h-9 items-center gap-0.5 justify-self-start px-1 text-[15px] font-medium text-[#23392f]"><span aria-hidden className="text-xl leading-none">‹</span>{back.label}</Link>}
      <div className="flex items-end justify-between gap-3">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
        {right}
      </div>
      {sub && <p className="text-[15px] text-slate-500">{sub}</p>}
    </header>
  );
}

/** 여러 줄을 묶은 흰 카드. title은 카드 위 작은 머리말 */
export function Group({ title, aside, footer, children, id }: { title?: string; aside?: React.ReactNode; footer?: React.ReactNode; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="grid gap-1.5 scroll-mt-28">
      {(title || aside) && (
        <div className="flex items-baseline justify-between px-1">
          {title && <h2 className="text-[13px] font-semibold text-slate-500">{title}</h2>}
          {aside}
        </div>
      )}
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl bg-white">{children}</ul>
      {footer && <p className="px-1 text-[13px] leading-snug text-slate-500">{footer}</p>}
    </section>
  );
}

/** 목록 한 줄. href나 onClick이 있으면 누를 수 있고 오른쪽에 › 가 붙는다 */
export function Row({ title, sub, right, rightSub, tone, href, onClick, strong }: {
  title: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode; rightSub?: React.ReactNode; tone?: Tone; href?: string; onClick?: () => void; strong?: boolean;
}) {
  const body = (
    <>
      {tone && <span aria-hidden className={`mt-[7px] h-2 w-2 shrink-0 self-start rounded-full ${DOT[tone]}`} />}
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-[15px] ${strong ? "font-semibold" : "font-medium"} text-slate-900`}>{title}</span>
        {sub && <span className={`mt-0.5 block text-[13px] leading-snug ${tone && tone !== "none" ? TONE_TEXT[tone] : "text-slate-500"}`}>{sub}</span>}
      </span>
      {(right || rightSub) && (
        <span className="shrink-0 text-right">
          {right && <span className="block text-[15px] font-semibold tabular-nums text-slate-900">{right}</span>}
          {rightSub && <span className="block text-[13px] text-slate-500">{rightSub}</span>}
        </span>
      )}
      {(href || onClick) && <span aria-hidden className="shrink-0 text-lg text-slate-300">›</span>}
    </>
  );
  const cls = "flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left";
  return (
    <li>
      {href ? <Link href={href} className={`${cls} active:bg-slate-50`}>{body}</Link>
        : onClick ? <button type="button" onClick={onClick} className={`${cls} active:bg-slate-50`}>{body}</button>
        : <div className={cls}>{body}</div>}
    </li>
  );
}

/** 위쪽 탭 (2~4개) */
export function Segmented<T extends string>({ items, value, onChange, label }: { items: { key: T; label: string; count?: number; quiet?: boolean }[]; value: T; onChange: (k: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="grid rounded-xl bg-slate-200/70 p-1" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((t) => (
        <button key={t.key} type="button" role="tab" aria-selected={value === t.key} onClick={() => onChange(t.key)}
          className={`h-9 rounded-lg text-[14px] font-semibold ${value === t.key ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}>
          {t.label}{t.count ? <span className={`ml-1 tabular-nums ${t.quiet ? "text-slate-400" : "text-red-600"}`}>{t.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** 할 일 하나를 크게: 설명 한 줄과 버튼 하나 */
export function NextCard({ title, text, tone = "none", action }: { title?: string; text: string; tone?: Tone; action?: React.ReactNode }) {
  return (
    <div className="grid gap-3 rounded-2xl bg-white p-4">
      <div className="flex items-start gap-2.5">
        <span aria-hidden className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${DOT[tone]}`} />
        <div>
          <p className="text-[13px] font-semibold text-slate-500">{title ?? "다음 할 일"}</p>
          <p className="mt-0.5 text-[15px] font-medium leading-snug text-slate-900">{text}</p>
        </div>
      </div>
      {action}
    </div>
  );
}

export function Empty({ title, text }: { title: string; text?: string }) {
  return (
    <div className="grid justify-items-center gap-1 rounded-2xl bg-white px-4 py-10 text-center">
      <span aria-hidden className="grid h-10 w-10 place-items-center rounded-full bg-emerald-50 text-lg text-emerald-600">✓</span>
      <p className="mt-1 text-[15px] font-semibold text-slate-900">{title}</p>
      {text && <p className="text-[13px] text-slate-500">{text}</p>}
    </div>
  );
}

/** 아래에서 올라오는 시트. 입력과 자세한 내용은 모두 여기서 */
export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    window.addEventListener("keydown", onKey);
    panel.current?.focus();
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-labelledby={id}>
      <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div ref={panel} tabIndex={-1} className="relative flex max-h-[88vh] w-full max-w-lg flex-col rounded-t-3xl bg-[#f6f5f1] outline-none md:rounded-3xl">
        <div className="flex items-center justify-between gap-2 px-5 pb-2 pt-4">
          <h2 id={id} className="text-[17px] font-bold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full bg-slate-200/80 text-slate-600" aria-label="닫기">✕</button>
        </div>
        <div className="overflow-y-auto px-5 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-2">{children}</div>
      </div>
    </div>
  );
}

export const wonText = (n: number | null | undefined) => `${Math.round(Number(n) || 0).toLocaleString("ko-KR")}원`;
