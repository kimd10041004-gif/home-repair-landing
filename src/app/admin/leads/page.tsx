import type { Metadata } from "next";
import { Suspense } from "react";
import LeadsInbox from "./LeadsInbox";
import { Skeleton } from "../ds";

export const metadata: Metadata = { title: "상담", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function LeadsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-2xl px-4 pt-5"><Skeleton rows={4} /></div>}>
      <LeadsInbox />
    </Suspense>
  );
}
