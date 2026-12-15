import type { Metadata } from "next";
import QuoteView from "./QuoteView";

export const metadata: Metadata = { title: "견적서", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function QuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <QuoteView id={id} />;
}
