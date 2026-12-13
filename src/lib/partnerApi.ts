// ─────────────────────────────────────────────────────────────────────────
// 업체(고객사) 계정: 홈페이지 서버 → 계약서 DB(Supabase) 함수 호출 (서버 전용)
//
// - 업체 쪽 함수(partner_*)는 업체 로그인 토큰(P.…)으로 자기 업체 현장만 읽고 쓴다.
// - 사장님 관리 함수(pa_*)는 홈페이지 서버만 아는 관리 키(DADA_PARTNER_ADMIN_KEY)로만 열린다.
//   관리 키는 /admin 로그인(미들웨어) 뒤의 API 경로에서만 쓴다.
// - 공개(anon) 키는 계약서 앱 화면에도 들어 있는 키다. 비밀 키가 아니다.
// ─────────────────────────────────────────────────────────────────────────

// 로컬 시험 DB에 붙일 때만 DADA_SUPABASE_URL로 바꾼다(운영·미리보기에는 넣지 않음).
const SUPABASE_URL = process.env.DADA_SUPABASE_URL || "https://hhuwvspryrzdoiaqvrxk.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_BhvP_a8wHtFxBC7OM_QfFw_qO01hpgP";

export const PARTNER_COOKIE = "dada_partner";
export const PARTNER_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

export type RpcResult = { ok?: boolean; error?: string; [k: string]: unknown };

export async function partnerRpc(fn: string, args: Record<string, unknown>): Promise<RpcResult> {
  if (!/^(partner|pa)_[a-z_]+$/.test(fn)) return { error: "UNAVAILABLE" };
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error(`[partnerRpc] ${fn} http ${res.status}`);
      return { error: "UNAVAILABLE" };
    }
    const body = (await res.json().catch(() => null)) as RpcResult | null;
    return body && typeof body === "object" ? body : { error: "UNAVAILABLE" };
  } catch (e) {
    console.error(`[partnerRpc] ${fn} failed`, e);
    return { error: "UNAVAILABLE" };
  }
}

/**
 * 사장님 관리 키. 서버가 이미 가진 SESSION_SECRET으로 스스로 만든다(HMAC).
 * 키 원본은 서버 밖으로 나가지 않고, DB에는 사장님 비밀번호 확인 뒤 지문(sha256)만 등록된다.
 */
async function adminKey(): Promise<string | null> {
  const explicit = process.env.DADA_PARTNER_ADMIN_KEY ?? "";
  if (explicit.length >= 32) return explicit;
  const secret = process.env.SESSION_SECRET ?? "";
  if (secret.length < 16) return null;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode("dada-partner-admin-v1"));
  return Buffer.from(sig).toString("hex");
}

/** 관리 키의 지문(sha256 hex). DB 등록용. */
export async function adminKeyHash(): Promise<string | null> {
  const key = await adminKey();
  if (!key) return null;
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return Buffer.from(d).toString("hex");
}

/** 사장님 관리 함수 호출. 관리 키를 만들 수 없으면(설정 전) 호출하지 않는다. */
export async function partnerAdminRpc(fn: `pa_${string}`, args: Record<string, unknown>): Promise<RpcResult> {
  const key = await adminKey();
  if (!key) return { error: "NOT_CONFIGURED" };
  return partnerRpc(fn, { p_key: key, ...args });
}

export function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: PARTNER_COOKIE_MAX_AGE,
  };
}
