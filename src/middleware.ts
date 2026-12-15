import { NextRequest, NextResponse } from "next/server";
import { createSessionToken, SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/edgeAuth";
import { allowed, routePerm, ROOT_ACTOR, type Actor } from "@/lib/orgShared";
import { refreshSnap } from "@/lib/orgApi";

// /admin(로그인·비밀번호 정하기 제외)과 /api/admin/*를 보호한다.
// - 사장님 계정: 지금처럼 모든 주소.
// - 직원 계정: 주소마다 필요한 권한(orgShared.routePerm)을 확인한다. 목록에 없는 주소는 사장님만.
//   직원 권한 사본은 1분마다 DB에서 새로 받는다(막거나 역할을 바꾸면 늦어도 1분 안에 적용).
// 이 미들웨어는 Edge 런타임에서 실행되므로 Web Crypto·fetch만 쓴다.
const REFRESH_MS = Number(process.env.ORG_REFRESH_MS) > 0 ? Number(process.env.ORG_REFRESH_MS) : 60 * 1000;
const STALE_LIMIT_MS = 10 * 60 * 1000; // DB에 잠깐 못 닿을 때 예전 사본을 쓸 수 있는 한계

function deny(req: NextRequest, pathname: string, status: 401 | 403, clear = false) {
  let res: NextResponse;
  if (pathname.startsWith("/api/admin")) {
    res = NextResponse.json({ error: status === 401 ? "다시 로그인해 주세요." : "이 일을 할 권한이 없어요." }, { status });
  } else if (status === 401) {
    const loginUrl = new URL("/admin/login", req.url);
    loginUrl.searchParams.set("next", pathname);
    res = NextResponse.redirect(loginUrl);
  } else {
    res = NextResponse.redirect(new URL("/admin?denied=1", req.url));
  }
  if (clear) res.cookies.set(SESSION_COOKIE_NAME, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 0 });
  return res;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const open = pathname === "/admin/login" || pathname === "/api/admin/login" || pathname === "/admin/setup" || pathname === "/api/admin/setup";
  if (open) return NextResponse.next();

  const session = await verifySessionToken(req.cookies.get(SESSION_COOKIE_NAME)?.value);
  if (!session) return deny(req, pathname, 401);

  // 사장님 계정
  if (!session.p) return NextResponse.next();

  // 직원 계정: 권한 사본이 오래됐으면 새로 받는다
  let payload = session;
  let refreshed = false;
  const age = Date.now() - (session.t ?? 0);
  if (age > REFRESH_MS) {
    const r = await refreshSnap(session.p, session.v ?? -1);
    if ("gone" in r) return deny(req, pathname, 401, true);
    if ("snap" in r) {
      payload = { ...session, a: r.snap, v: r.ver, t: Date.now() };
      refreshed = true;
    } else if (age > STALE_LIMIT_MS) {
      return deny(req, pathname, 401);
    }
  }
  const a = payload.a!;
  const actor: Actor = payload.p ? { root: false, id: payload.p, name: a.n, m: a.m, r: a.r } : ROOT_ACTOR;
  if (!allowed(actor, routePerm(pathname, req.method))) return deny(req, pathname, 403);

  if (!refreshed) return NextResponse.next();
  // 새 사본을 다음 요청부터 쓰도록 쿠키를 바꾼다. 이번 요청의 화면·API도 새 사본을 읽게 요청 쿠키도 바꾼다.
  const token = await createSessionToken(payload.u, { p: payload.p, v: payload.v, a: payload.a, t: payload.t }, payload.exp);
  const headers = new Headers(req.headers);
  const others = (req.headers.get("cookie") ?? "").split(/;\s*/).filter((c) => c && !c.startsWith(`${SESSION_COOKIE_NAME}=`));
  headers.set("cookie", [...others, `${SESSION_COOKIE_NAME}=${token}`].join("; "));
  const res = NextResponse.next({ request: { headers } });
  res.cookies.set(SESSION_COOKIE_NAME, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: Math.max(0, Math.floor((payload.exp - Date.now()) / 1000)) });
  return res;
}

export const config = {
  matcher: ["/admin", "/admin/:path*", "/api/admin/:path*"],
};
