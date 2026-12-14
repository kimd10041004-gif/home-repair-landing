import type { Metadata } from "next";
import ApprovalsInbox from "./ApprovalsInbox";

export const metadata: Metadata = { title: "승인함", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function ApprovalsPage() {
  return <ApprovalsInbox />;
}
