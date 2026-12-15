import type { Metadata } from "next";
import QuoteEditor from "../QuoteEditor";

export const metadata: Metadata = { title: "새 견적서", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function NewQuotePage() {
  return <QuoteEditor />;
}
