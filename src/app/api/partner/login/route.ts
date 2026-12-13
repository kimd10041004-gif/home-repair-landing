import { NextRequest, NextResponse } from "next/server";
import { PARTNER_COOKIE, cookieOptions, partnerRpc } from "@/lib/partnerApi";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const rl = checkRateLimit(`partner-login:${getClientIp(req)}`, 10, 60_000);
  if (!rl.allowed) return NextResponse.json({ error: "LOCKED" }, { status: 429 });
  let body: { login?: unknown; pass?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "BAD_INPUT" }, { status: 400 });
  }
  const login = typeof body.login === "string" ? body.login.trim().slice(0, 40) : "";
  const pass = typeof body.pass === "string" ? body.pass.slice(0, 200) : "";
  if (!login || !pass) return NextResponse.json({ error: "BAD_PASS" }, { status: 400 });
  const r = await partnerRpc("partner_signin", { p_login: login, p_pass: pass, p_device: (req.headers.get("user-agent") ?? "").slice(0, 80) });
  if (!r.ok || typeof r.session !== "string") return NextResponse.json({ error: r.error ?? "UNAVAILABLE" }, { status: r.error === "UNAVAILABLE" ? 503 : 401 });
  const res = NextResponse.json({ ok: true, me: r.me });
  res.cookies.set(PARTNER_COOKIE, r.session, cookieOptions());
  return res;
}
