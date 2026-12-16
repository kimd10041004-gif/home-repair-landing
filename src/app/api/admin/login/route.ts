import { NextRequest, NextResponse } from "next/server";
import { verifyPassword } from "@/lib/auth";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/edgeAuth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { orgRpc, toSnap } from "@/lib/orgApi";

const BAD = "아이디 또는 비밀번호가 올바르지 않습니다.";

function setCookie(res: NextResponse, token: string) {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 7일
  });
}

/** 직원 로그인: 비밀번호는 DB가 확인한다(계약서 앱과 같은 계정·같은 잠금). 맞으면 권한 사본을 세션에 담는다. */
async function staffLogin(login: string, password: string, ip: string): Promise<NextResponse> {
  const r = await orgRpc("oa_login", { p_login: login, p_pass: password, p_ip: ip });
  if (r.error === "LOCKED") return NextResponse.json({ error: "비밀번호를 5번 틀려서 15분 동안 잠겼어요. 잠시 뒤 다시 해 주세요." }, { status: 423 });
  if (r.error === "UNAVAILABLE" || r.error === "NOT_READY" || r.error === "NOT_CONFIGURED" || r.error === "FORBIDDEN") {
    return NextResponse.json({ error: "지금은 직원 로그인을 할 수 없어요. 잠시 뒤 다시 해 주세요." }, { status: 503 });
  }
  if (!r.ok || typeof r.id !== "string") return NextResponse.json({ error: BAD }, { status: 401 });
  const me = await orgRpc("oa_me", { p_person: r.id, p_ver: r.ver });
  const snap = toSnap(me as Parameters<typeof toSnap>[0]);
  if (!snap || typeof me.ver !== "number") return NextResponse.json({ error: "로그인하지 못했어요. 잠시 뒤 다시 해 주세요." }, { status: 503 });
  const token = await createSessionToken(login, { p: r.id, v: me.ver, a: snap, t: Date.now() });
  const res = NextResponse.json({ ok: true, staff: true });
  setCookie(res, token);
  return res;
}

const MAX_ATTEMPTS_PER_WINDOW = 10;
const WINDOW_MS = 10 * 60 * 1000; // 10분

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  // 한 곳(사무실)에서 직원 여럿이 로그인해도 막히지 않게 IP 전체는 넉넉히, 아이디별로는 촘촘히 센다.
  // 직원 계정은 DB도 5번 틀리면 15분 잠근다.
  const { allowed, retryAfterSeconds } = checkRateLimit(`admin-login:${ip}`, MAX_ATTEMPTS_PER_WINDOW * 4, WINDOW_MS);
  if (!allowed) {
    return NextResponse.json(
      { error: "로그인 시도가 너무 많습니다. 잠시 후 다시 시도해주세요." },
      { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
    );
  }

  const adminUsername = process.env.ADMIN_USERNAME;
  const adminPasswordHash = process.env.ADMIN_PASSWORD_HASH;
  if (!adminUsername || !adminPasswordHash) {
    console.error("[api/admin/login] ADMIN_USERNAME 또는 ADMIN_PASSWORD_HASH 환경변수가 설정되지 않았습니다.");
    return NextResponse.json({ error: "관리자 로그인이 아직 설정되지 않았습니다." }, { status: 500 });
  }

  let body: { username?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }

  const { username, password } = body;
  if (!username || !password) {
    return NextResponse.json({ error: "아이디와 비밀번호를 입력해주세요." }, { status: 400 });
  }
  const perUser = checkRateLimit(`admin-login:${ip}:${String(username).trim().toLowerCase().slice(0, 40)}`, MAX_ATTEMPTS_PER_WINDOW, WINDOW_MS);
  if (!perUser.allowed) {
    return NextResponse.json(
      { error: "로그인 시도가 너무 많습니다. 잠시 후 다시 시도해주세요." },
      { status: 429, headers: { "Retry-After": String(perUser.retryAfterSeconds) } }
    );
  }

  // 사장님 계정이 아니면 직원 계정으로 확인한다.
  if (username !== adminUsername) {
    const login = username.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(login)) return NextResponse.json({ error: BAD }, { status: 401 });
    return staffLogin(login, password, ip);
  }

  // 사장님은 두 비밀번호 다 된다: 관리 화면에 정해 둔 비밀번호(환경변수)를 먼저 보고, 아니면 계약서 앱 비밀번호(DB owner)를 본다.
  // 관리 화면 비밀번호를 먼저 보는 까닭: 반영한 날부터 사장님이 쓰던 비밀번호가 막히지 않게, 그리고
  // 관리 화면 로그인이 계약서 앱 비밀번호 틀린 횟수(잠금)에 쌓이지 않게.
  if (!(await verifyPassword(password, adminPasswordHash))) {
    const db = await orgRpc("oa_owner_login", { p_pass: password, p_ip: ip });
    if (db.ok !== true) {
      if (db.error === "LOCKED") return NextResponse.json({ error: "비밀번호를 10번 틀려서 15분 동안 잠겼어요. 잠시 뒤 다시 해 주세요." }, { status: 423 });
      return NextResponse.json({ error: BAD }, { status: 401 });
    }
  }

  const token = await createSessionToken(username);
  const res = NextResponse.json({ ok: true });
  setCookie(res, token);
  return res;
}
