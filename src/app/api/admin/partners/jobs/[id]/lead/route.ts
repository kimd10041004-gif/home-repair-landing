import { NextRequest, NextResponse } from "next/server";
import { partnerAdminRpc } from "@/lib/partnerApi";
import { actorOf } from "@/lib/actor";
import { canAt, DEFAULT_BRANCH, DEFAULT_COMPANY } from "@/lib/orgShared";
import { leadFromJob, leadsForJobs } from "@/lib/partnerPortal";
import type { JobData } from "@/lib/partnerShared";

type Ctx = { params: Promise<{ id: string }> };

/**
 * 업체가 맡긴 현장을 상담으로 받기(예전 요청·시험 업체 요청처럼 상담으로 안 들어간 것).
 * 이미 이어진 상담이 있으면 그것을 돌려준다. 업체 고치기(미들웨어) + 상담 넣기 권한이 있어야 한다.
 */
export async function POST(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!/^j[A-Za-z0-9_-]{8,20}$/.test(id)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const a = await actorOf(req);
  if (!a) return NextResponse.json({ error: "다시 로그인해 주세요." }, { status: 401 });
  if (!canAt(a, "inq.edit", { company: DEFAULT_COMPANY, branch: DEFAULT_BRANCH, team: null, owner: null })) {
    return NextResponse.json({ error: "NO_LEAD_PERM" }, { status: 403 });
  }
  const r = await partnerAdminRpc("pa_job_list", {});
  if (!r.ok) return NextResponse.json({ error: r.error ?? "UNAVAILABLE" }, { status: 503 });
  const job = (Array.isArray(r.data) ? (r.data as { id: string; org_id: string; org_name: string; status: string; data: JobData }[]) : []).find((j) => j.id === id);
  if (!job) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  if (job.status === "canceled") return NextResponse.json({ error: "JOB_CANCELED" }, { status: 400 });
  const had = (await leadsForJobs(job.org_id, [id])).get(id);
  if (had) return NextResponse.json({ ok: true, lead: had.id, existed: true });
  const l = await leadFromJob(job, { id: job.org_id, name: job.org_name });
  return NextResponse.json({ ok: true, lead: l.id });
}
