import type { Metadata } from "next";
import QuoteEditor from "../../QuoteEditor";

export const metadata: Metadata = { title: "견적서 고치기", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function EditQuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <QuoteEditor id={id} />;
}
