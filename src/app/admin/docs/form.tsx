"use client";

// 견적서·계약서 쓰기 화면에 같이 쓰는 입력 조각
import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { btn, fmtWonInput, input, label, textarea } from "../ds";

/** 지금 화면이 예시(/admin-demo)인지에 따라 앞부분 */
export function useBase(): string {
  const p = usePathname() ?? "";
  return p.startsWith("/admin-demo") ? "/admin-demo" : "/admin";
}
/** 예시 화면이면 ?as= 보는 사람 유지 */
export function withAs(href: string): string {
  if (typeof window === "undefined" || !window.location.pathname.startsWith("/admin-demo")) return href;
  const as = new URLSearchParams(window.location.search).get("as");
  return as ? `${href}${href.includes("?") ? "&" : "?"}as=${encodeURIComponent(as)}` : href;
}

/** 상담에서 넘어온 화면이면 그 상담 id(주소 ?lead=…). 처음 그릴 때는 ""(서버 그림과 맞춤) */
export function useLeadParam(): string {
  return useSyncExternalStore(noSub, () => (new URLSearchParams(window.location.search).get("lead") ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 40), () => "");
}
const noSub = () => () => undefined;

/** 상담에 견적서·계약서를 이어 둔다(상담 화면 '진행'에 보이고 연락 기록에 남음). 실패해도 서류 저장은 그대로 */
export async function linkLeadDoc(lead: string, doc: { kind: "quote" | "contract"; id: string; no: string; total?: number }): Promise<boolean> {
  if (!lead) return false;
  try {
    const r = await fetch(`/api/admin/leads/${lead}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ doc }) });
    return r.ok;
  } catch {
    return false;
  }
}

export function Field({ k, hint, children, wide }: { k: string; hint?: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <label className={`block min-w-0 ${wide ? "sm:col-span-2" : ""}`}>
      <span className={label}>{k}</span>
      {children}
      {hint ? <span className="mt-1 block text-[12px] text-[#8b95a1]">{hint}</span> : null}
    </label>
  );
}

export function Text({ value, onChange, placeholder, type = "text", inputMode, max = 200, invalid, list }: {
  value?: string; onChange: (v: string) => void; placeholder?: string; type?: string; inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"]; max?: number; invalid?: boolean;
  /** 고르기 목록(datalist id) */ list?: string;
}) {
  return <input className={input} type={type} inputMode={inputMode} value={value ?? ""} maxLength={max} placeholder={placeholder} aria-invalid={invalid || undefined} list={list} onChange={(e) => onChange(e.target.value)} />;
}
/** 정해진 선택지 + '표시 안 함'(빈 값). 지금 값이 목록에 없으면 그 값도 보여 준다(견적서 도구 select와 같음) */
export function Choice({ value, onChange, options, label: lb, blank = "표시 안 함" }: { value?: string; onChange: (v: string) => void; options: string[]; label: string; blank?: string }) {
  const v = value ?? "";
  return (
    <select aria-label={lb} className="mt-1.5 block h-12 w-full rounded-xl border border-[#e5e8eb] bg-white px-3 text-base" value={v} onChange={(e) => onChange(e.target.value)}>
      {[...options, ...(v && !options.includes(v) ? [v] : [])].map((o) => <option key={o} value={o}>{o}</option>)}
      <option value="">{blank}</option>
    </select>
  );
}

export function Area({ value, onChange, placeholder, rows = 3 }: { value?: string; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
  return <textarea className={textarea} rows={rows} value={value ?? ""} maxLength={2000} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />;
}

/** 원 단위 금액(쉼표 넣어 보이고 숫자만 저장) */
export function Won({ value, onChange, placeholder }: { value: string | number | undefined; onChange: (digits: string) => void; placeholder?: string }) {
  const digits = String(value ?? "").replace(/[^0-9]/g, "");
  return (
    <div className="relative">
      <input className={`${input} pr-9 text-right tabular-nums`} inputMode="numeric" value={fmtWonInput(digits)} placeholder={placeholder ?? "0"}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, "").slice(0, 12))} />
      <span aria-hidden className="pointer-events-none absolute bottom-0 right-3.5 top-1.5 flex items-center text-[15px] text-[#8b95a1]">원</span>
    </div>
  );
}

/** 숫자(소수 허용: 23.6평 등) */
export function Num({ value, onChange, placeholder, suffix }: { value?: string | number; onChange: (v: string) => void; placeholder?: string; suffix?: string }) {
  return (
    <div className="relative">
      <input className={`${input} ${suffix ? "pr-10" : ""} text-right tabular-nums`} inputMode="decimal" value={value ?? ""} placeholder={placeholder}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, "").slice(0, 10))} />
      {suffix ? <span aria-hidden className="pointer-events-none absolute bottom-0 right-3.5 top-1.5 flex items-center text-[14px] text-[#8b95a1]">{suffix}</span> : null}
    </div>
  );
}

/** 고르기 칩(하나) */
export function Pick<T extends string>({ items, value, onChange, labelText }: { items: { key: T; label: string }[]; value: T | ""; onChange: (k: T) => void; labelText: string }) {
  return (
    <div role="radiogroup" aria-label={labelText} className="mt-1.5 flex flex-wrap gap-1.5">
      {items.map((t) => (
        <button key={t.key} type="button" role="radio" aria-checked={value === t.key} onClick={() => onChange(t.key)}
          className={`h-10 rounded-[10px] px-3.5 text-[14px] font-semibold ring-1 transition-colors ${value === t.key ? "bg-[#23392f] text-white ring-[#23392f]" : "bg-white text-[#4e5968] ring-[#e5e8eb] active:bg-[#f2f4f6]"}`}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** 켜기·끄기 한 줄 */
export function Toggle({ on, onChange, text, sub }: { on: boolean; onChange: (v: boolean) => void; text: string; sub?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center justify-between gap-3 rounded-xl bg-white px-4 py-3 text-left ring-1 ring-[#e5e8eb]">
      <span className="min-w-0"><span className="block text-[15px] font-medium text-[#191f28]">{text}</span>{sub ? <span className="block text-[13px] text-[#8b95a1]">{sub}</span> : null}</span>
      <span aria-hidden className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-[#23392f]" : "bg-[#d1d6db]"}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-[left] ${on ? "left-6" : "left-1"}`} />
      </span>
    </button>
  );
}

/** 흰 카드 안 입력 묶음 */
export function Card({ title, aside, children, note, id }: { title: string; aside?: React.ReactNode; children: React.ReactNode; note?: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="grid scroll-mt-24 gap-2">
      <div className="flex items-baseline justify-between px-1"><h2 className="text-[15px] font-bold text-[#191f28]">{title}</h2>{aside}</div>
      <div className="grid gap-4 rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(17,24,39,0.05)] sm:grid-cols-2">{children}</div>
      {note ? <p className="px-1 text-[12px] leading-relaxed text-[#8b95a1]">{note}</p> : null}
    </section>
  );
}

/** 아래 고정 저장 줄(휴대폰은 아래 메뉴 위) */
export function SaveBar({ left, sub, onSave, saving, disabled, label: lb = "저장" }: { left: React.ReactNode; sub?: React.ReactNode; onSave: () => void; saving: boolean; disabled?: boolean; label?: string }) {
  return (
    <div className="fixed inset-x-0 bottom-[calc(58px+env(safe-area-inset-bottom))] z-30 px-3 pb-2 md:bottom-0 md:pb-4">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 rounded-2xl bg-white p-3 pl-4 shadow-[0_4px_20px_rgba(0,0,0,0.10)] wide:max-w-5xl">
        <div className="min-w-0" role="status">
          <p className="truncate text-[17px] font-bold tabular-nums text-[#191f28]">{left}</p>
          {sub ? <p className="truncate text-[12px] text-[#6b7684]">{sub}</p> : null}
        </div>
        <button type="button" onClick={onSave} disabled={saving || disabled} className={`${btn} shrink-0 px-6`}>{saving ? "저장 중" : lb}</button>
      </div>
    </div>
  );
}

/** 떠나기 전에 저장 안 한 내용 경고 */
export function useLeaveGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);
}

export const rid = () => Math.random().toString(36).slice(2, 10);

/** 고치기 화면에서 칸으로 바로 가기(#sec-…). 데이터가 늦게 그려져도 한 번 더 찾아 본다 */
export function jumpTo(sec: string) {
  const go = (n: number) => {
    const el = document.getElementById(`sec-${sec}`);
    if (!el) { if (n < 10) setTimeout(() => go(n + 1), 200); return; }
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    const f = el.querySelector<HTMLElement>("input:not([type=hidden]),textarea,select");
    if (f) setTimeout(() => f.focus({ preventScroll: true }), 350);
  };
  go(0);
}
