import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLead } from "@/lib/leads";
import LeadDetail from "./LeadDetail";

export const metadata: Metadata = { title: "상담 신청", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const lead = await getLead(id);
  if (!lead) notFound();
  return <LeadDetail initial={lead} />;
}
