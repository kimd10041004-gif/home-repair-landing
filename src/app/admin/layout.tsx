import type { Metadata, Viewport } from "next";
import AdminNav from "./AdminNav";
import { currentActor } from "@/lib/actor";
import { allowed, allowedTabs, routePerm, ROOT_ACTOR } from "@/lib/orgShared";
import { MAIN_TABS, MORE_GROUPS, menuEntries } from "./adminLinks";

// 관리자 화면 전용: 휴대폰 홈 화면에 '다다 관리' 앱으로 추가할 수 있게 한다(아이폰 푸시 알림 조건).
export const metadata: Metadata = {
  manifest: "/admin.webmanifest",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "다다 관리", statusBarStyle: "default" },
};
export const viewport: Viewport = { themeColor: "#23392f" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // 직원은 열 수 있는 메뉴만(로그인 전·비밀번호 정하기 화면은 메뉴 없음)
  const a = await currentActor();
  const who = a ?? ROOT_ACTOR;
  const tabs = a ? allowedTabs(a) : MAIN_TABS.map((t) => t.href).filter((h) => h !== "/admin/sales");
  const groups = MORE_GROUPS.map((g) => ({ ...g, links: g.links.filter((l) => allowed(who, l.perm ?? routePerm(l.href))) })).filter((g) => g.links.length);
  const menus = menuEntries([...tabs, ...(allowed(who, routePerm("/admin/sales")) ? ["/admin/sales"] : [])], groups);
  return (
    <div className="admin-page min-h-screen bg-[#f2f4f6]">
      {/* 관리 화면 글꼴: Pretendard(자체 호스팅, 쓰는 글자 조각만 내려받음) */}
      {/* eslint-disable-next-line @next/next/no-css-tags */}
      <link rel="stylesheet" href="/fonts/pretendard/pretendardvariable-dynamic-subset.css" precedence="default" />
      <AdminNav tabs={a ? tabs : undefined} staffName={a && !a.root ? a.name : undefined} menus={menus} who={a?.id} />
      {children}
    </div>
  );
}
