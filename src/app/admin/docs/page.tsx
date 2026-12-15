import type { Metadata } from "next";
import { Suspense } from "react";
import DocsList from "./DocsList";
import { Skeleton } from "../ds";

export const metadata: Metadata = { title: "계약·견적", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function DocsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-2xl px-4 pt-5"><Skeleton rows={4} /></div>}>
      <DocsList />
    </Suspense>
  );
}
