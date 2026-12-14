import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { hashPassword } from "@/lib/auth";
import { orgJson, passwordProblem, readBody } from "@/lib/orgServer";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

// 직원 비밀번호 정하기(로그인 전). 링크 하나로 한 번만. 비밀번호 원문은 저장하지 않고 해시만 DB로 보낸다.
const TOKEN_RE = /^S[A-Za-z0-9_-]{30,40}$/;

export async function GET(req: NextRequest) {
  const { allowed } = checkRateLimit(`setup:${getClientIp(req)}`, 30, 10 * 60 * 1000);
  if (!allowed) return NextResponse.json({ error: "잠시 뒤 다시 해 주세요." }, { status: 429 });
  const t = req.nextUrl.searchParams.get("t") ?? "";
  if (!TOKEN_RE.test(t)) return orgJson({ error: "BAD_LINK" });
  return orgJson(await orgRpc("oa_setup_check", { p_token: t }));
}

export async function POST(req: NextRequest) {
  const { allowed } = checkRateLimit(`setup:${getClientIp(req)}`, 30, 10 * 60 * 1000);
  if (!allowed) return NextResponse.json({ error: "잠시 뒤 다시 해 주세요." }, { status: 429 });
  const b = await readBody(req);
  const t = String(b?.t ?? "");
  if (!TOKEN_RE.test(t)) return orgJson({ error: "BAD_LINK" });
  const bad = passwordProblem(b?.password);
  if (bad) return NextResponse.json({ error: bad }, { status: 400 });
  return orgJson(await orgRpc("oa_setup_set", { p_token: t, p_hash: await hashPassword(String(b!.password)) }));
}
