import type { Metadata } from "next";
import { Suspense } from "react";
import StaffAdmin from "./StaffAdmin";
import { Skeleton } from "../ds";

export const metadata: Metadata = { title: "직원·권한", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function StaffPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-2xl px-4 pt-5"><Skeleton rows={4} /></div>}>
      <StaffAdmin />
    </Suspense>
  );
}
