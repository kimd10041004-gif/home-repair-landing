import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { verifyPassword, hashPassword } from "@/lib/auth";
import { createSessionToken, SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/edgeAuth";
import { needActor, orgJson, passwordProblem, readBody } from "@/lib/orgServer";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

// 내 계정: 누구로 로그인했는지, 비밀번호 바꾸기(직원만. 사장님 계정은 환경 설정으로 바꾼다)
export async function GET(req: NextRequest) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  if (a.root) return NextResponse.json({ root: true, name: a.name });
  const s = await verifySessionToken(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  const me = await orgRpc("oa_me", { p_person: a.id, p_ver: s?.v ?? -1 });
  return orgJson({ ...me, root: false });
}

export async function PUT(req: NextRequest) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  if (a.root) return NextResponse.json({ error: "사장님 계정 비밀번호는 여기서 바꾸지 않아요." }, { status: 400 });
  const { allowed } = checkRateLimit(`me-pw:${getClientIp(req)}`, 10, 10 * 60 * 1000);
  if (!allowed) return NextResponse.json({ error: "잠시 뒤 다시 해 주세요." }, { status: 429 });
  const b = await readBody(req);
  const bad = passwordProblem(b?.next);
  if (!b || bad) return NextResponse.json({ error: bad ?? "잘못된 요청입니다." }, { status: 400 });
  const s = await verifySessionToken(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (!s?.p || typeof s.v !== "number") return NextResponse.json({ error: "다시 로그인해 주세요." }, { status: 401 });
  const found = await orgRpc("oa_login_find", { p_login: s.u });
  if (!found.ok || found.id !== a.id || typeof found.hash !== "string") return NextResponse.json({ error: "다시 로그인해 주세요." }, { status: 401 });
  if (!(await verifyPassword(String(b.current ?? ""), found.hash))) return NextResponse.json({ error: "지금 비밀번호가 맞지 않아요." }, { status: 400 });
  const r = await orgRpc("oa_password_change", { p_person: a.id, p_ver: s.v, p_hash: await hashPassword(String(b.next)) });
  if (r.error) return orgJson(r);
  // 이 기기는 로그인을 이어 가고, 다른 기기의 로그인은 끊긴다(세션 번호가 올라감)
  const token = await createSessionToken(s.u, { p: s.p, v: Number(r.ver), a: s.a, t: Date.now() }, s.exp);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: Math.max(0, Math.floor((s.exp - Date.now()) / 1000)) });
  return res;
}
