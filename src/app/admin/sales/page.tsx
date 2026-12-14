import type { Metadata } from "next";
import { Suspense } from "react";
import SalesList from "./SalesList";

export const metadata: Metadata = { title: "영업 연락", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function SalesPage() {
  return (
    <Suspense fallback={<p className="mx-auto max-w-2xl px-4 py-6 text-sm text-[#6b7684]">불러오는 중…</p>}>
      <SalesList />
    </Suspense>
  );
}
