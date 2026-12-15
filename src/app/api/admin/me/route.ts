import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { createSessionToken, SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/edgeAuth";
import { needActor, orgJson, passwordProblem, readBody } from "@/lib/orgServer";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

// 내 계정: 누구로 로그인했는지, 비밀번호 바꾸기(직원은 직원 계정, 사장님은 계약서 앱과 같은 사장님 비밀번호)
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
  const { allowed } = checkRateLimit(`me-pw:${getClientIp(req)}`, 10, 10 * 60 * 1000);
  if (!allowed) return NextResponse.json({ error: "잠시 뒤 다시 해 주세요." }, { status: 429 });
  const b = await readBody(req);
  const bad = passwordProblem(b?.next);
  if (!b || bad) return NextResponse.json({ error: bad ?? "잘못된 요청입니다." }, { status: 400 });
  if (a.root) {
    // 사장님: 계약서 앱과 같은 비밀번호를 바꾼다(계약서 앱 사장님 로그인은 다시 해야 함)
    const r = await orgRpc("oa_owner_password", { p_old: String(b.current ?? ""), p_new: String(b.next) });
    if (r.error === "BAD_OLD_PASS") return NextResponse.json({ error: "지금 비밀번호가 맞지 않아요." }, { status: 400 });
    if (r.error === "LOCKED") return NextResponse.json({ error: "비밀번호를 여러 번 틀려 15분 동안 잠겼어요." }, { status: 423 });
    if (r.error) return NextResponse.json({ error: "지금은 바꿀 수 없어요. 직원·권한 3단계가 반영된 뒤에 돼요." }, { status: 503 });
    return NextResponse.json({ ok: true });
  }
  const s = await verifySessionToken(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (!s?.p || typeof s.v !== "number") return NextResponse.json({ error: "다시 로그인해 주세요." }, { status: 401 });
  const r = await orgRpc("oa_password_change", { p_person: a.id, p_ver: s.v, p_old: String(b.current ?? ""), p_new: String(b.next) });
  if (r.error === "BAD_OLD_PASS") return NextResponse.json({ error: "지금 비밀번호가 맞지 않아요." }, { status: 400 });
  if (r.error) return orgJson(r);
  // 이 기기는 로그인을 이어 가고, 다른 기기의 로그인은 끊긴다(세션 번호가 올라감)
  const token = await createSessionToken(s.u, { p: s.p, v: Number(r.ver), a: s.a, t: Date.now() }, s.exp);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE_NAME, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: Math.max(0, Math.floor((s.exp - Date.now()) / 1000)) });
  return res;
}
