import type { Metadata } from "next";
import { Suspense } from "react";
import ContractEditor from "../../ContractEditor";

export const metadata: Metadata = { title: "계약서 고치기", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function EditContractPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Suspense><ContractEditor id={id} /></Suspense>;
}
