import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFieldLog } from "@/lib/fieldLog";
import { currentActor } from "@/lib/actor";
import { canEditSite, canSeeSite, canSetTeam, maskSite } from "@/lib/siteAccess";
import { hasAny, myCrewName } from "@/lib/orgShared";
import { visibleLeads } from "@/lib/leadAccess";
import FieldLogEditor from "./FieldLogEditor";

export const metadata: Metadata = { title: "현장 일지 편집", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function EditSitePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const { id } = await params;
  const [log, a] = await Promise.all([getFieldLog(id), currentActor()]);
  if (!log || !a || !canSeeSite(a, log)) notFound();
  const existed = (await searchParams).from === "existing";
  // 이 현장으로 이어진 상담(상담을 볼 수 있는 사람만). 연락처는 볼 수 있을 때만 넘긴다
  const l = hasAny(a, "inq.view") ? (await visibleLeads(a).catch(() => [])).find((x) => x.siteId === id) : undefined;
  const lead = l ? { id: l.id, area: l.area, phone: (l as { piiHidden?: boolean }).piiHidden ? "" : l.phone } : null;
  return <FieldLogEditor initial={maskSite(a, log)} canEdit={canEditSite(a, log)} canTeam={canSetTeam(a, log)} crew={canSetTeam(a, log) ? null : myCrewName(a)} lead={lead} initialMsg={existed ? "이 계약서로 이미 만든 현장 일지가 있어 그 현장을 열었습니다." : undefined} />;
}
