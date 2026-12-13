import { NextRequest, NextResponse } from "next/server";
import { PARTNER_COOKIE, partnerRpc } from "@/lib/partnerApi";

export async function GET(req: NextRequest) {
  const tok = req.cookies.get(PARTNER_COOKIE)?.value;
  if (!tok) return NextResponse.json({ error: "BAD_SESSION" }, { status: 401 });
  const r = await partnerRpc("partner_home", { p_token: tok });
  if (!r.ok) {
    const res = NextResponse.json({ error: r.error }, { status: r.error === "BAD_SESSION" ? 401 : 503 });
    if (r.error === "BAD_SESSION") res.cookies.delete(PARTNER_COOKIE);
    return res;
  }
  return NextResponse.json({ me: r.me, jobs: r.jobs }, { headers: { "Cache-Control": "no-store" } });
}
