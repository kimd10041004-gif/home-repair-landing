"use client";

// PC(넓은 화면)에서 두 화면 나란히: 왼쪽은 지금 화면, 오른쪽에 다른 화면을 띄운다.
// 예: 상담을 보면서 옆에 견적서 쓰기, 현장 일지 옆에 계약서. 휴대폰·좁은 화면은 그냥 그 화면으로 간다.
// 오른쪽 화면은 같은 관리 화면을 메뉴 없이(embed=1) 띄운 것이라 로그인·권한이 그대로다.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon } from "./ds";

const EV = "admin:side";
const KEY = "dada.side";
const WKEY = "dada.sidew";
const WIDTHS = [40, 50, 60] as const;

/** 넓은 화면(1024px 이상)인지 */
export const wideScreen = () => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;

/** 메뉴 없이 옆 칸 안에서 열린 화면인지 */
export function useEmbedded(): boolean {
  return useSyncExternalStore(() => () => undefined, () => new URLSearchParams(window.location.search).get("embed") === "1" && window.self !== window.top, () => false);
}

/** 화면 주소를 지금 쓰는 곳(관리 화면 / 예시 화면)에 맞춤 */
function localHref(href: string): string {
  const demo = window.location.pathname.startsWith("/admin-demo");
  let h = href;
  if (demo && h.startsWith("/admin") && !h.startsWith("/admin-demo")) h = "/admin-demo" + h.slice("/admin".length);
  if (demo) { const as = new URLSearchParams(window.location.search).get("as"); if (as && !/[?&]as=/.test(h)) h += `${h.includes("?") ? "&" : "?"}as=${encodeURIComponent(as)}`; }
  return h;
}
const withEmbed = (h: string) => `${h}${h.includes("?") ? "&" : "?"}embed=1`;
const withoutEmbed = (h: string) => h.replace(/([?&])embed=1(&|$)/, (_, a, b) => (b ? a : "")).replace(/[?&]$/, "");

/** 옆에 열기. 좁은 화면이면 그 화면으로 이동 */
export function openSide(href: string) {
  if (typeof window === "undefined") return;
  // 옆 칸 안에서 누르면 바깥(큰 화면)의 옆 칸을 바꾼다
  if (window.self !== window.top) { try { window.top?.dispatchEvent(new CustomEvent(EV, { detail: href })); return; } catch { /* 다른 곳이면 아래로 */ } }
  if (!wideScreen()) { window.location.href = localHref(href); return; }
  window.dispatchEvent(new CustomEvent(EV, { detail: href }));
}

/** '옆에 열기' 작은 단추(넓은 화면에서만 보임) */
export function SideButton({ href, label = "옆에 열기", className = "" }: { href: string; label?: string; className?: string }) {
  return (
    <button type="button" data-side onClick={(e) => { e.preventDefault(); e.stopPropagation(); openSide(href); }} title={`${label}: 지금 화면 옆에 나란히`}
      className={`hidden h-9 shrink-0 items-center gap-1 rounded-[10px] bg-white px-2.5 text-[13px] font-semibold text-[#4e5968] ring-1 ring-[#e5e8eb] hover:bg-[#f9fafb] lg:inline-flex ${className}`}>
      <Icon name="grid" size={15} />{label}
    </button>
  );
}

export default function SidePane({ menus }: { menus: { label: string; href: string; external?: boolean }[] }) {
  const [href, setHref] = useState<string | null>(null);
  const [w, setW] = useState<number>(50);
  const [title, setTitle] = useState("");
  const frame = useRef<HTMLIFrameElement>(null);

  const open = useCallback((h: string | null) => {
    setHref(h);
    try { if (h) sessionStorage.setItem(KEY, h); else sessionStorage.removeItem(KEY); } catch { /* 저장 못 해도 됨 */ }
  }, []);

  // 처음: 지난번 옆 칸·폭 되살리기(넓은 화면만)
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      const v = Number(localStorage.getItem(WKEY)); if (WIDTHS.includes(v as 40)) setW(v);
      const s = sessionStorage.getItem(KEY); if (s && wideScreen()) setHref(s);
    } catch { /* 없으면 닫힌 채 */ }
    const on = (e: Event) => { const h = (e as CustomEvent<string>).detail; if (typeof h === "string" && h.startsWith("/admin")) open(h); };
    window.addEventListener(EV, on);
    // 화면이 좁아지면 접는다
    const mq = window.matchMedia("(min-width: 1024px)");
    const onMq = () => { if (!mq.matches) setHref(null); };
    mq.addEventListener("change", onMq);
    return () => { window.removeEventListener(EV, on); mq.removeEventListener("change", onMq); };
  }, [open]);

  // 두 칸일 때 왼쪽 화면이 오른쪽 칸만큼 비켜 준다
  useEffect(() => {
    const el = document.documentElement;
    if (href) { el.style.setProperty("--side-w", `${w}vw`); document.body.classList.add("admin-split"); }
    else document.body.classList.remove("admin-split");
    return () => document.body.classList.remove("admin-split");
  }, [href, w]);

  if (!href) return null;
  const src = withEmbed(localHref(href));
  const current = () => { try { const l = frame.current?.contentWindow?.location; return l ? withoutEmbed(l.pathname + l.search) : localHref(href); } catch { return localHref(href); } };
  const cycle = () => { const i = WIDTHS.indexOf(w as 40); const n = WIDTHS[(i + 1) % WIDTHS.length]; setW(n); try { localStorage.setItem(WKEY, String(n)); } catch { /* 괜찮음 */ } };
  const inside = menus.filter((m) => !m.external && m.href.startsWith("/admin"));
  return (
    <aside aria-label="옆 화면" className="fixed bottom-0 right-0 top-0 z-30 hidden flex-col border-l border-[#d1d6db] bg-[#f2f4f6] shadow-[-8px_0_24px_rgba(0,0,0,0.06)] lg:flex" style={{ width: `${w}vw` }}>
      <div className="flex items-center gap-1.5 border-b border-[#e5e8eb] bg-white px-2.5 py-1.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#eef1f4] text-[#4e5968]"><Icon name="grid" size={16} /></span>
        <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-[#191f28]" title={title}>{title || "옆 화면"}</span>
        <label className="sr-only" htmlFor="side-go">옆 화면 바꾸기</label>
        <select id="side-go" value="" onChange={(e) => { if (e.target.value) open(e.target.value); }} className="h-9 max-w-[9rem] rounded-[10px] bg-[#f2f4f6] px-2 text-[13px] font-semibold text-[#4e5968]">
          <option value="">다른 화면…</option>
          {inside.map((m) => <option key={m.href + m.label} value={m.href}>{m.label}</option>)}
        </select>
        <button type="button" onClick={cycle} title="옆 칸 폭 바꾸기" className="h-9 rounded-[10px] px-2 text-[13px] font-semibold text-[#4e5968] hover:bg-[#f2f4f6]">{w}%</button>
        <button type="button" title="이 화면을 크게(왼쪽으로)" onClick={() => { const c = current(); open(null); window.location.href = c; }} className="h-9 rounded-[10px] px-2 text-[13px] font-semibold text-[#4e5968] hover:bg-[#f2f4f6]">크게 보기</button>
        <button type="button" title="새 창으로" onClick={() => window.open(current(), "_blank", "noopener")} className="grid h-9 w-9 place-items-center rounded-[10px] text-[#4e5968] hover:bg-[#f2f4f6]" aria-label="새 창으로"><Icon name="ext" size={16} /></button>
        <button type="button" onClick={() => open(null)} className="grid h-9 w-9 place-items-center rounded-[10px] text-[#4e5968] hover:bg-[#f2f4f6]" aria-label="옆 화면 닫기"><Icon name="close" size={18} /></button>
      </div>
      <iframe ref={frame} key={src} src={src} title="옆 화면" className="min-h-0 w-full flex-1 border-0 bg-[#f2f4f6]"
        onLoad={() => { try { const d = frame.current?.contentDocument; setTitle((d?.querySelector("h1")?.textContent ?? d?.title ?? "").trim()); } catch { setTitle(""); } }} />
    </aside>
  );
}
