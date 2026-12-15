"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { activeTab, MAIN_TABS } from "./adminLinks";
import { DialogHost, Icon, SECTIONS, sectionOf, type IconName } from "./ds";
import GlobalSearch, { type MenuEntry } from "./GlobalSearch";
import SidePane, { useEmbedded } from "./SidePane";
import { plainHref, rememberVisit, setRecentOwner } from "./recent";

/** 최근 본 화면에 남길 곳: 한 건을 여는 화면(목록·새로 쓰기·고치기는 빼고) */
const DETAIL = /^\/admin\/(leads|sites|sales|staff|partners)\/[^/]+$|^\/admin\/docs\/[cq]\/[^/]+$/;

/** 관리자 메뉴. 휴대폰은 아래 탭, PC는 위 메뉴. 위 막대는 지금 있는 구역의 색·이름과 '찾기' 버튼. */
const TAB_SECTION: Record<string, keyof typeof SECTIONS> = {
  "/admin": "today", "/admin/leads": "leads", "/admin/sales": "sales", "/admin/sites": "sites", "/admin/schedule": "schedule", "/admin/more": "more",
};

export default function AdminNav({ path: pathProp, tabs, staffName, menus, who }: { path?: string; tabs?: string[]; staffName?: string; menus?: MenuEntry[]; /** 로그인한 사람(최근 본 화면을 사람마다 따로) */ who?: string }) {
  const routePath = usePathname() ?? "";
  // 최근 본 화면 주인: 렌더 중에 정해 두어 아래 효과(남기기)와 찾기 목록이 같은 사람 것을 쓴다
  if (typeof window !== "undefined") setRecentOwner(who ?? "");
  const path = pathProp ?? routePath;
  const [searching, setSearching] = useState(false);
  const embedded = useEmbedded();
  // 전체 화면의 찾기 칸 등 다른 곳에서도 찾기를 연다. PC는 Ctrl+K(맥 ⌘K)로도
  useEffect(() => {
    const open = () => setSearching(true);
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearching(true); } };
    window.addEventListener("admin:search", open);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("admin:search", open); window.removeEventListener("keydown", onKey); };
  }, []);
  // 한 건을 여는 화면이면 제목을 읽어 '최근 본 화면'에 남기고, 옆 칸 안이면 바깥에 제목을 알린다
  useEffect(() => {
    const href = plainHref(window.location.pathname, window.location.search);
    const detail = DETAIL.test(href.split("?")[0]) && !/\/(new)$/.test(href.split("?")[0]);
    const inFrame = window.self !== window.top;
    if (!detail && !inFrame) return;
    let done = false;
    const tries = [300, 900, 2000, 4000].map((ms) => setTimeout(() => {
      if (done) return;
      const h = document.querySelector("main h1, h1")?.textContent?.trim() ?? "";
      if (!h || /불러오는 중/.test(h)) return;
      done = true;
      if (detail) rememberVisit(href, h);
      if (inFrame) { try { window.parent.postMessage({ type: "admin:side-title", title: h, href }, window.location.origin); } catch { /* 괜찮음 */ } }
    }, ms));
    return () => tries.forEach(clearTimeout);
  }, [routePath]);
  // 옆 칸 안이면 예시 화면 띠 등 겉치레를 숨긴다(globals.css의 html.admin-embed)
  useEffect(() => {
    if (!embedded) return;
    document.documentElement.classList.add("admin-embed");
    return () => document.documentElement.classList.remove("admin-embed");
  }, [embedded]);
  if (path.startsWith("/admin/login") || path.startsWith("/admin/setup")) return null;
  // 옆 칸 안에 띄운 화면은 메뉴 없이(찾기는 Ctrl+K로 그대로)
  if (embedded) return <><GlobalSearch open={searching} onClose={() => setSearching(false)} menus={menus ?? MAIN_TABS.map((t) => ({ label: t.label, href: t.href }))} /><DialogHost /></>;
  // 탭 목록이 없으면(예시 화면) 사장님처럼: 영업은 '전체'에
  const shown = MAIN_TABS.filter((t) => (tabs ? tabs.includes(t.href) : t.href !== "/admin/sales"));
  const at = activeTab(path);
  const on = shown.some((t) => t.href === at) ? at : "/admin/more";
  const here = SECTIONS[sectionOf(path)];
  // 위 막대는 PC에서 늘 같은 폭(목록↔상세로 옮겨도 메뉴가 움직이지 않게). 목록 본문이 이 폭을 두 칸으로 쓴다
  const wide = true;
  const menuList: MenuEntry[] = menus ?? shown.map((t) => ({ label: t.label, href: t.href }));
  // 큰 PC 화면(1024px 이상)에서는 '전체' 안의 자주 쓰는 곳도 위 메뉴에 바로(권한 있는 것만). 휴대폰 아래 탭은 그대로
  const p0 = path.replace(/^\/admin-demo/, "/admin");
  const extra = ([
    { href: "/admin/sales", label: "영업", icon: "sales", section: "sales" },
    { href: "/admin/partners", label: "업체", icon: "partners", section: "partners" },
    { href: "/admin/approvals", label: "승인", icon: "approvals", section: "approvals" },
  ] as const).filter((x) => !shown.some((t) => t.href === x.href) && menuList.some((m) => m.href === x.href));
  const extraOn = extra.find((x) => p0 === x.href || p0.startsWith(`${x.href}/`))?.href;
  // PC 메뉴에 이미 있는 구역이면(그 메뉴가 하얗게 켜짐) 구역 칩은 휴대폰에서만
  const inNav = shown.some((t) => TAB_SECTION[t.href] === sectionOf(path));
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#e5e8eb]/70 bg-[#f2f4f6]/90 backdrop-blur-md">
        <div className={`mx-auto flex max-w-2xl ${wide ? "wide:max-w-5xl" : ""} items-center gap-2 px-4 py-1.5`}>
          <Link href="/admin" aria-label="다다 관리 처음으로" className="flex min-h-11 items-center gap-2">
            <span className="grid h-8 w-9 place-items-center rounded-lg bg-[#23392f] text-[12px] font-black tracking-[-0.04em] text-white">다다</span>
          </Link>
          {/* 목록 화면에서 큰 제목이 위로 지나가면 구역 이름. 상세 화면은 '‹ 뒤로'가 있어 비워 둔다 */}
          {/* 지금 있는 메뉴: 그 구역 색 칩(아이콘 + 이름). 늘 보인다 */}
          <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full py-1 pl-2 pr-2.5 text-[14px] font-bold ${inNav ? "md:hidden" : extraOn ? "lg:hidden" : ""}`} style={{ background: here.tint, color: here.color }}>
            <Icon name={here.icon} size={16} /><span className="truncate">{here.label}</span>
          </span>
          <span className="nav-who hidden truncate rounded-md bg-white px-2 py-0.5 text-[12px] font-semibold text-[#4e5968] ring-1 ring-[#e5e8eb] min-[400px]:inline">{staffName ?? "사장님"}</span>
          <nav aria-label="관리자 메뉴" className="ml-auto hidden gap-1 md:flex">
            {[...shown.filter((t) => t.href !== "/admin/more").map((t) => ({ href: t.href as string, label: t.label as string, icon: t.icon as IconName, color: SECTIONS[TAB_SECTION[t.href] ?? "more"].color, active: !extraOn && on === t.href, pcOnly: false })),
              ...extra.map((x) => ({ href: x.href as string, label: x.label as string, icon: x.icon as IconName, color: SECTIONS[x.section].color, active: extraOn === x.href, pcOnly: true })),
              ...shown.filter((t) => t.href === "/admin/more").map((t) => ({ href: t.href as string, label: t.label as string, icon: t.icon as IconName, color: SECTIONS.more.color, active: !extraOn && on === t.href, pcOnly: false })),
            ].map((t) => (
              <Link key={t.href} href={t.href} aria-current={t.active ? "page" : undefined} title={t.label} className={`${t.pcOnly ? "hidden lg:flex" : "flex"} min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold ${t.active ? "bg-white text-[#191f28] shadow-[0_1px_2px_rgba(0,0,0,0.06)]" : "text-[#4e5968] hover:bg-white/60"}`}><span style={{ color: t.color }}><Icon name={t.icon} size={17} /></span><span className="nav-lbl">{t.label}</span></Link>
            ))}
          </nav>
          <button type="button" onClick={() => setSearching(true)} aria-label="찾기: 메뉴·손님·현장·업체" className="ml-auto inline-flex h-11 items-center gap-1.5 rounded-full bg-white px-3.5 text-[14px] font-semibold text-[#4e5968] shadow-[0_1px_2px_rgba(0,0,0,0.06)] md:ml-2">
            <Icon name="search" size={18} />찾기<kbd className="nav-kbd ml-1 hidden rounded-md bg-[#f2f4f6] px-1.5 py-0.5 text-[11px] font-semibold text-[#8b95a1] lg:inline">Ctrl K</kbd>
          </button>
        </div>
      </header>
      <GlobalSearch open={searching} onClose={() => setSearching(false)} menus={menuList} />
      <SidePane menus={menuList} />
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
