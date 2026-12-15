// 직원·권한 API 공용(서버 전용)
import { NextRequest, NextResponse } from "next/server";
import { actorOf } from "./actor";
import type { Actor } from "./orgShared";
import { orgError } from "./orgShared";
import type { OrgResult } from "./orgApi";

export async function readBody(req: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const b = await req.json();
    return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** 로그인한 사람. 없으면 401 응답 */
export async function needActor(req: NextRequest): Promise<Actor | NextResponse> {
  const a = await actorOf(req);
  return a ?? NextResponse.json({ error: "다시 로그인해 주세요." }, { status: 401 });
}

/** DB 답을 화면용 응답으로 */
export function orgJson(r: OrgResult, okStatus = 200): NextResponse {
  if (r.error) {
    const status = r.error === "NO_PERM" || r.error === "ROLE_TOO_HIGH" || r.error === "NOT_SELF" || r.error === "LOCKED_ROLE" ? 403 : r.error === "UNAVAILABLE" || r.error === "NOT_CONFIGURED" || r.error === "FORBIDDEN" ? 503 : 400;
    return NextResponse.json({ error: orgError(r.error), code: r.error }, { status });
  }
  return NextResponse.json(r, { status: okStatus });
}

/** 비밀번호 정하기 링크(원문 토큰은 이 응답에서만 한 번 보인다) */
export function setupUrl(req: NextRequest, token: string): string {
  const base = process.env.NODE_ENV === "production" && req.nextUrl.hostname.endsWith("bandeutjipsuri.co.kr") ? "https://www.bandeutjipsuri.co.kr" : req.nextUrl.origin;
  return `${base}/admin/setup?t=${encodeURIComponent(token)}`;
}

export const PASSWORD_MIN = 10;
export function passwordProblem(pw: unknown): string | null {
  if (typeof pw !== "string" || pw.length < PASSWORD_MIN) return `비밀번호는 ${PASSWORD_MIN}자 이상이어야 해요.`;
  if (new TextEncoder().encode(pw).length > 72) return "비밀번호가 너무 길어요. 한글은 24자, 영문·숫자는 72자까지예요.";
  if (/^(.)\1+$/.test(pw) || /^(0123456789|1234567890|qwertyuiop|password)/i.test(pw)) return "너무 쉬운 비밀번호예요.";
  return null;
}
