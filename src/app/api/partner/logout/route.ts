import { NextRequest, NextResponse } from "next/server";
import { PARTNER_COOKIE, partnerRpc } from "@/lib/partnerApi";

export async function POST(req: NextRequest) {
  const tok = req.cookies.get(PARTNER_COOKIE)?.value;
  if (tok) await partnerRpc("partner_signout", { p_token: tok });
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(PARTNER_COOKIE);
  return res;
}
