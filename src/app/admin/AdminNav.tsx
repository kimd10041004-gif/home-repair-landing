"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/admin/leads", label: "상담 접수함" },
  { href: "/admin/schedule", label: "일정" },
  { href: "/admin/sites", label: "현장 일지" },
  { href: "/admin/partners", label: "업체" },
  { href: "/admin", label: "사이트 관리" },
];

export default function AdminNav() {
  const path = usePathname() ?? "";
  if (path.startsWith("/admin/login")) return null;
  const active = (href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));
  return (
    <nav className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur" aria-label="관리자 메뉴">
      <div className="mx-auto flex max-w-2xl gap-1 overflow-x-auto px-3 py-2">
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} className={`flex min-h-11 shrink-0 items-center rounded-lg px-4 text-sm font-semibold ${active(l.href) ? "bg-[#23392f] text-white" : "text-slate-600"}`}>{l.label}</Link>
        ))}
      </div>
    </nav>
  );
}
