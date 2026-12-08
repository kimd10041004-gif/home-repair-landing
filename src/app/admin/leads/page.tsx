import type { Metadata } from "next";
import LeadsInbox from "./LeadsInbox";

export const metadata: Metadata = { title: "상담 접수함", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function LeadsPage() {
  return <LeadsInbox />;
}
