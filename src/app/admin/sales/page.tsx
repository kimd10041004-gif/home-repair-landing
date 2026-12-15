import type { Metadata } from "next";
import { Suspense } from "react";
import SalesList from "./SalesList";
import { Skeleton } from "../ds";

export const metadata: Metadata = { title: "영업 연락", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function SalesPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-2xl px-4 pt-5"><Skeleton rows={4} /></div>}>
      <SalesList />
    </Suspense>
  );
}
