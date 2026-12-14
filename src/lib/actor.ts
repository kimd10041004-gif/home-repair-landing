// 로그인한 사람(사장님 또는 직원)을 찾는다. 서버 화면·API 전용.
// 세션 쿠키는 미들웨어가 이미 확인했고, 직원이면 1분마다 DB에서 권한 사본을 새로 받는다.
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken, type SessionPayload } from "./edgeAuth";
import { ROOT_ACTOR, type Actor } from "./orgShared";

export function actorFromPayload(p: SessionPayload | null): Actor | null {
  if (!p) return null;
  if (!p.p) return ROOT_ACTOR;
  if (!p.a) return null;
  return { root: false, id: p.p, name: p.a.n, m: p.a.m, r: p.a.r, appName: p.a.an ?? null };
}

/** API 경로에서: 요청 쿠키로 */
export async function actorOf(req: NextRequest): Promise<Actor | null> {
  return actorFromPayload(await verifySessionToken(req.cookies.get(SESSION_COOKIE_NAME)?.value));
}

/** 서버 화면에서 */
export async function currentActor(): Promise<Actor | null> {
  const jar = await cookies();
  return actorFromPayload(await verifySessionToken(jar.get(SESSION_COOKIE_NAME)?.value));
}

/** DB 함수에 넘길 p_actor: 사장님은 null(DB가 root로 본다) */
export const actorArg = (a: Actor): string | null => (a.root ? null : a.id);
