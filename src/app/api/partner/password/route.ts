import { NextRequest, NextResponse } from "next/server";
import { PARTNER_COOKIE, partnerRpc } from "@/lib/partnerApi";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const tok = req.cookies.get(PARTNER_COOKIE)?.value;
  if (!tok) return NextResponse.json({ error: "BAD_SESSION" }, { status: 401 });
  if (!checkRateLimit(`partner-pass:${getClientIp(req)}`, 10, 60_000).allowed) return NextResponse.json({ error: "LOCKED" }, { status: 429 });
  let b: { old?: unknown; next?: unknown };
  try {
    b = (await req.json()) as typeof b;
  } catch {
    return NextResponse.json({ error: "BAD_INPUT" }, { status: 400 });
  }
  const r = await partnerRpc("partner_pass_change", {
    p_token: tok,
    p_old: typeof b.old === "string" ? b.old.slice(0, 200) : "",
    p_new: typeof b.next === "string" ? b.next.slice(0, 200) : "",
  });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
