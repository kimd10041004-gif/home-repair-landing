import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLead } from "@/lib/leads";
import { currentActor } from "@/lib/actor";
import { canAssignLead, canEditLead, canSeeLead, leadCtx, logLead, maskLead } from "@/lib/leadAccess";
import { canAt } from "@/lib/orgShared";
import LeadDetail from "./LeadDetail";

export const metadata: Metadata = { title: "상담 신청", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [lead, a] = await Promise.all([getLead(id), currentActor()]);
  // 볼 수 없는 상담은 없는 것처럼
  if (!lead || !a || !canSeeLead(a, lead)) notFound();
  const shown = maskLead(a, lead);
  await logLead(a, "lead.view", lead, { pii: !shown.piiHidden });
  return <LeadDetail initial={shown} canEdit={canEditLead(a, lead)} canAssign={canAssignLead(a, lead)} canDelete={canAt(a, "inq.approve", leadCtx(lead))} />;
}
