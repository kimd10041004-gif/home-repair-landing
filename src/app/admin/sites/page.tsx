import type { Metadata } from "next";
import { Suspense } from "react";
import SitesList from "./SitesList";

export const metadata: Metadata = { title: "현장", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function AdminSitesPage() {
  return (
    <Suspense fallback={<p className="mx-auto max-w-2xl px-4 py-6 text-sm text-slate-500">불러오는 중...</p>}>
      <SitesList />
    </Suspense>
  );
}
