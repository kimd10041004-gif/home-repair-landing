import type { Metadata } from "next";
import SalesDetail from "./SalesDetail";

export const metadata: Metadata = { title: "영업 연락", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SalesDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SalesDetail id={id} />;
}
