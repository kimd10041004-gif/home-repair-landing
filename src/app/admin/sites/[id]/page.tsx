import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFieldLog } from "@/lib/fieldLog";
import FieldLogEditor from "./FieldLogEditor";

export const metadata: Metadata = { title: "현장 일지 편집", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function EditSitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const log = await getFieldLog(id);
  if (!log) notFound();
  return <FieldLogEditor initial={log} />;
}
