import { NextRequest, NextResponse } from "next/server";
import { adminKeyHash, partnerRpc } from "@/lib/partnerApi";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

// 인증은 middleware.ts가 처리한다(/api/admin/*).
// 사장님이 계약서 앱 비밀번호를 직접 넣으면, 이 서버의 관리 키 지문을 계약서 DB에 등록한다.
// 비밀번호는 계약서 DB의 사장님 확인(10번 틀리면 15분 잠김)에만 쓰고 저장하지 않는다.
export async function POST(req: NextRequest) {
  if (!checkRateLimit(`partner-connect:${getClientIp(req)}`, 5, 60_000).allowed) return NextResponse.json({ error: "LOCKED" }, { status: 429 });
  let b: { pass?: unknown };
  try {
    b = (await req.json()) as typeof b;
  } catch {
    return NextResponse.json({ error: "BAD_INPUT" }, { status: 400 });
  }
  const pass = typeof b.pass === "string" ? b.pass.slice(0, 200) : "";
  if (!pass) return NextResponse.json({ error: "BAD_PASS" }, { status: 400 });
  const hash = await adminKeyHash();
  if (!hash) return NextResponse.json({ error: "NOT_CONFIGURED" }, { status: 503 });
  const r = await partnerRpc("pa_register_key", { p_pass: pass, p_hash: hash });
  if (!r.ok) return NextResponse.json({ error: r.error ?? "UNAVAILABLE" }, { status: r.error === "UNAVAILABLE" ? 503 : 400 });
  return NextResponse.json({ ok: true });
}
