import { NextRequest, NextResponse } from "next/server";
import { PARTNER_COOKIE, partnerRpc } from "@/lib/partnerApi";
import { withProgress } from "@/lib/partnerPortal";
import { SITE } from "@/lib/constants";
import type { PartnerJob, PartnerMe } from "@/lib/partnerShared";

export async function GET(req: NextRequest) {
  const tok = req.cookies.get(PARTNER_COOKIE)?.value;
  if (!tok) return NextResponse.json({ error: "BAD_SESSION" }, { status: 401 });
  const r = await partnerRpc("partner_home", { p_token: tok });
  if (!r.ok) {
    const res = NextResponse.json({ error: r.error }, { status: r.error === "BAD_SESSION" ? 401 : 503 });
    if (r.error === "BAD_SESSION") res.cookies.delete(PARTNER_COOKIE);
    return res;
  }
  const me = r.me as PartnerMe;
  // 업체 로그인이 준 자기 업체 현장에만, 이어진 상담의 진행(담당자 이름·단계·일정·견적·계약)을 붙인다
  const jobs = await withProgress(me.org_id, (Array.isArray(r.jobs) ? r.jobs : []) as PartnerJob[]);
  return NextResponse.json({ me, jobs, contact: { name: SITE.name, phone: SITE.phone } }, { headers: { "Cache-Control": "no-store" } });
}
