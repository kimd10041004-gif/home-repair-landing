import type { Metadata } from "next";
import ContractView from "./ContractView";

export const metadata: Metadata = { title: "계약서", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ContractPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ContractView id={id} />;
}
