"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeTab, MAIN_TABS } from "./adminLinks";
import { DialogHost, Icon, SECTIONS, sectionOf, type IconName } from "./ds";
import GlobalSearch, { type MenuEntry } from "./GlobalSearch";

const TAB_SECTION: Record<string, keyof typeof SECTIONS> = {
  "/admin": "today", "/admin/leads": "leads", "/admin/sales": "sales", "/admin/sites": "sites", "/admin/schedule": "schedule", "/admin/more": "more",
};

/** 관리자 메뉴. 휴대폰은 아래 탭, PC는 위 메뉴. 위 막대는 지금 있는 구역의 색·이름과 '찾기' 버튼. */
export default function AdminNav({ path: pathProp, tabs, staffName, menus }: { path?: string; tabs?: string[]; staffName?: string; menus?: MenuEntry[] }) {
  const routePath = usePathname() ?? "";
  const path = pathProp ?? routePath;
  const [searching, setSearching] = useState(false);
  // 전체 화면의 찾기 칸 등 다른 곳에서도 찾기를 연다
  // 큰 제목이 위로 지나가면 위 막대에 구역 이름이 나타난다(아이폰 설정처럼). 처음엔 아이콘만
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 56);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [path]);
  useEffect(() => {
    const open = () => setSearching(true);
    window.addEventListener("admin:search", open);
    return () => window.removeEventListener("admin:search", open);
  }, []);
  if (path.startsWith("/admin/login") || path.startsWith("/admin/setup")) return null;
  // 탭 목록이 없으면(예시 화면) 사장님처럼: 영업은 '전체'에
  const shown = MAIN_TABS.filter((t) => (tabs ? tabs.includes(t.href) : t.href !== "/admin/sales"));
  const at = activeTab(path);
  const on = shown.some((t) => t.href === at) ? at : "/admin/more";
  const here = SECTIONS[sectionOf(path)];
  // 목록 화면(큰 제목이 구역 이름)에서만 처음에 숨긴다. 상세 화면은 제목이 사람·현장 이름이라 늘 보인다
  const topLevel = path.replace(/^\/admin-demo/, "/admin").split("/").filter(Boolean).length <= 2;
  const menuList: MenuEntry[] = menus ?? shown.map((t) => ({ label: t.label, href: t.href }));
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-black/[0.04] backdrop-blur-md" style={{ background: `${here.tint}f2` }}>
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-1.5 md:max-w-4xl">
          <Link href="/admin" aria-label="다다 관리 처음으로" className="flex min-h-11 items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#23392f] text-[11px] font-black text-white">DA</span>
          </Link>
          <span className="flex min-w-0 items-center gap-1.5 text-[16px] font-bold" style={{ color: here.color }}>
            <Icon name={here.icon} size={18} />
            <span className={`truncate transition-opacity duration-200 ${scrolled || !topLevel ? "opacity-100" : "opacity-0"}`} aria-hidden={!scrolled && topLevel}>{here.label}</span>
          </span>
          {staffName ? <span className="truncate rounded-md bg-white/80 px-2 py-0.5 text-[12px] font-semibold text-[#4e5968]">{staffName}</span> : null}
          <nav aria-label="관리자 메뉴" className="ml-auto hidden gap-1 md:flex">
            {shown.map((t) => (
              <Link key={t.href} href={t.href} aria-current={on === t.href ? "page" : undefined} className={`flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold ${on === t.href ? "bg-white text-[#191f28]" : "text-[#4e5968] hover:bg-white/60"}`}>{t.label}</Link>
            ))}
          </nav>
          <button type="button" onClick={() => setSearching(true)} aria-label="찾기: 메뉴·손님·현장·업체" className="ml-auto inline-flex h-11 items-center gap-1.5 rounded-full bg-white px-3.5 text-[14px] font-semibold text-[#4e5968] shadow-[0_1px_2px_rgba(0,0,0,0.06)] md:ml-2">
            <Icon name="search" size={18} />찾기
          </button>
        </div>
      </header>
      <GlobalSearch open={searching} onClose={() => setSearching(false)} menus={menuList} />
      <DialogHost />
      <nav aria-label="관리자 메뉴" className="fixed inset-x-0 bottom-0 z-40 rounded-t-[20px] bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_#e5e8eb,0_-6px_20px_rgba(0,0,0,0.04)] backdrop-blur md:hidden">
        <ul className="mx-auto grid max-w-2xl" style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}>
          {shown.map((t) => {
            const active = on === t.href;
            const sc = SECTIONS[TAB_SECTION[t.href] ?? "more"];
            return (
              <li key={t.href}>
                <Link href={t.href} aria-current={active ? "page" : undefined} className="flex min-h-[58px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold" style={{ color: active ? sc.color : "#8b95a1" }}>
                  <span className="grid h-7 w-12 place-items-center rounded-full" style={{ background: active ? sc.tint : "transparent" }}>
                    <Icon name={t.icon as IconName} size={22} />
                  </span>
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
