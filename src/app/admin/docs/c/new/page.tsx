import type { Metadata } from "next";
import { Suspense } from "react";
import ContractEditor from "../ContractEditor";

export const metadata: Metadata = { title: "새 계약서", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function NewContractPage() {
  return <Suspense><ContractEditor /></Suspense>;
}
