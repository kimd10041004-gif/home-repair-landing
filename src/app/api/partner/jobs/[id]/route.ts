import { NextRequest, NextResponse } from "next/server";
import { PARTNER_COOKIE, partnerRpc } from "@/lib/partnerApi";
import { cancelLinkedLead, leadsForJobs, withProgress } from "@/lib/partnerPortal";
import { cancelBlocked, stageOfJob, type PartnerJob, type PartnerMe } from "@/lib/partnerShared";

type Ctx = { params: Promise<{ id: string }> };

/** 업체가 아직 시작 전인 현장 요청을 취소한다. 다다가 계약을 진행 중이면 막고, 이어진 상담은 '보류·취소'로 바꾼다. */
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const tok = req.cookies.get(PARTNER_COOKIE)?.value;
  if (!tok) return NextResponse.json({ error: "BAD_SESSION" }, { status: 401 });
  if (!/^j[A-Za-z0-9_-]{8,20}$/.test(id)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const h = await partnerRpc("partner_home", { p_token: tok });
  if (!h.ok) return NextResponse.json({ error: h.error }, { status: h.error === "BAD_SESSION" ? 401 : 400 });
  const me = h.me as PartnerMe;
  const mine = (Array.isArray(h.jobs) ? (h.jobs as PartnerJob[]) : []).find((j) => j.id === id);
  if (!mine) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const [job] = await withProgress(me.org_id, [mine]);
  if (cancelBlocked(stageOfJob(job))) return NextResponse.json({ error: "STARTED" }, { status: 400 });
  const r = await partnerRpc("partner_job_cancel", { p_token: tok, p_id: id });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.error === "BAD_SESSION" ? 401 : 400 });
  try {
    const lead = (await leadsForJobs(me.org_id, [id])).get(id);
    if (lead) await cancelLinkedLead(lead, me.org_name);
  } catch (e) {
    console.error("[api/partner/jobs] lead cancel failed", e);
  }
  return NextResponse.json({ ok: true });
}
