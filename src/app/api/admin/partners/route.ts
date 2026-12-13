import { NextRequest, NextResponse } from "next/server";
import { partnerAdminRpc } from "@/lib/partnerApi";

// 인증은 middleware.ts가 처리한다(/api/admin/*). 사장님만 들어온다.
export async function GET() {
  const [orgs, jobs] = await Promise.all([partnerAdminRpc("pa_org_list", {}), partnerAdminRpc("pa_job_list", {})]);
  if (!orgs.ok || !jobs.ok) return NextResponse.json({ error: orgs.error ?? jobs.error ?? "UNAVAILABLE" }, { status: 503 });
  return NextResponse.json({ orgs: orgs.data, jobs: jobs.data }, { headers: { "Cache-Control": "no-store" } });
}

/** 업체 등록·수정 */
export async function POST(req: NextRequest) {
  let b: Record<string, unknown>;
  try {
    b = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "BAD_INPUT" }, { status: 400 });
  }
  const s = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const r = await partnerAdminRpc("pa_org_save", {
    p_org: {
      id: s(b.id, 40),
      name: s(b.name, 40),
      biz_no: s(b.biz_no, 14),
      kind: s(b.kind, 30),
      contact_name: s(b.contact_name, 20),
      contact_phone: s(b.contact_phone, 14),
      status: b.status === "paused" ? "paused" : "active",
      discount_pct: typeof b.discount_pct === "number" ? String(Math.trunc(b.discount_pct)) : "10",
      is_test: b.is_test === true,
      note: s(b.note, 500),
    },
  });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json({ ok: true, id: r.data });
}
