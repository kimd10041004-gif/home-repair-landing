"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeTab, MAIN_TABS } from "./adminLinks";

function Icon({ name, on }: { name: string; on: boolean }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: on ? 2.4 : 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      {name === "today" && (<><rect x="3.5" y="5" width="17" height="15" rx="2.5" {...p} /><path d="M3.5 9.5h17M8 3v4M16 3v4M8 14l2.5 2.5L16 12" {...p} /></>)}
      {name === "leads" && (<><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 3.5V17A2.5 2.5 0 0 1 4 14.5z" {...p} /><path d="M8.5 9h7M8.5 12.5h4.5" {...p} /></>)}
      {name === "sales" && (<><path d="M5 4.5h3l1.5 4-2 1.3a11 11 0 0 0 5.7 5.7l1.3-2 4 1.5v3a2 2 0 0 1-2 2A15.5 15.5 0 0 1 3 6.5a2 2 0 0 1 2-2z" {...p} /><path d="M15 4a5 5 0 0 1 5 5M15 7.5a1.5 1.5 0 0 1 1.5 1.5" {...p} /></>)}
      {name === "sites" && (<><path d="M4 20V9.5L12 4l8 5.5V20" {...p} /><path d="M9.5 20v-6h5v6" {...p} /></>)}
      {name === "schedule" && (<><rect x="3.5" y="5" width="17" height="15" rx="2.5" {...p} /><path d="M3.5 9.5h17M8 3v4M16 3v4M7.5 13h2M11 13h2M14.5 13h2M7.5 16.5h2M11 16.5h2" {...p} /></>)}
      {name === "more" && (<><circle cx="6" cy="12" r="1.4" {...p} /><circle cx="12" cy="12" r="1.4" {...p} /><circle cx="18" cy="12" r="1.4" {...p} /></>)}
    </svg>
  );
}

/** 관리자 메뉴. 휴대폰은 아래 탭, PC는 위 메뉴. 순서가 현장 흐름(오늘 → 상담 → 현장 → 일정)과 같다. */
export default function AdminNav({ path: pathProp, tabs, staffName }: { path?: string; tabs?: string[]; staffName?: string }) {
  const routePath = usePathname() ?? "";
  const path = pathProp ?? routePath;
  if (path.startsWith("/admin/login") || path.startsWith("/admin/setup")) return null;
  // 탭 목록이 없으면(예시 화면) 사장님처럼: 영업은 더보기에
  const shown = MAIN_TABS.filter((t) => (tabs ? tabs.includes(t.href) : t.href !== "/admin/sales"));
  const at = activeTab(path);
  const on = shown.some((t) => t.href === at) ? at : "/admin/more";
  return (
    <>
      <header className="sticky top-0 z-40 bg-[#f2f4f6]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-2 md:max-w-4xl">
          <Link href="/admin" className="mr-2 flex min-h-11 items-center gap-2 text-[17px] font-bold tracking-tight text-[#191f28]">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#23392f] text-[11px] font-black text-white">DA</span>
            다다 관리
          </Link>
          {staffName ? <span className="truncate rounded-md bg-white px-2 py-0.5 text-[12px] font-semibold text-[#4e5968]">{staffName}</span> : null}
          <nav aria-label="관리자 메뉴" className="ml-auto hidden gap-1 md:flex">
            {shown.map((t) => (
              <Link key={t.href} href={t.href} aria-current={on === t.href ? "page" : undefined} className={`flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold ${on === t.href ? "bg-white text-[#191f28]" : "text-[#6b7684] hover:bg-white/60"}`}>{t.label}</Link>
            ))}
          </nav>
        </div>
      </header>
      <nav aria-label="관리자 메뉴" className="fixed inset-x-0 bottom-0 z-40 rounded-t-[20px] bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_#e5e8eb,0_-6px_20px_rgba(0,0,0,0.04)] backdrop-blur md:hidden">
        <ul className="mx-auto grid max-w-2xl" style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}>
          {shown.map((t) => {
            const active = on === t.href;
            return (
              <li key={t.href}>
                <Link href={t.href} aria-current={active ? "page" : undefined} className={`flex min-h-[58px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${active ? "text-[#191f28]" : "text-[#b0b8c1]"}`}>
                  <Icon name={t.icon} on={active} />
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
