// ─────────────────────────────────────────────────────────────────────────
// 직원·권한 DB 함수(oa_*) 부르기. 미들웨어(Edge)에서도 쓰므로 Web Crypto·fetch만 쓴다.
// 관리 키는 partnerApi.ts와 같은 방법(SESSION_SECRET으로 만든 HMAC)으로 만든다. 서버 밖으로 나가지 않는다.
// ─────────────────────────────────────────────────────────────────────────
import type { ActorSnap, MemberSnap, Perms } from "./orgShared";

const SUPABASE_URL = process.env.DADA_SUPABASE_URL || "https://hhuwvspryrzdoiaqvrxk.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_BhvP_a8wHtFxBC7OM_QfFw_qO01hpgP";

export type OrgResult = { ok?: boolean; error?: string; [k: string]: unknown };

const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");

async function adminKey(): Promise<string | null> {
  const explicit = process.env.DADA_PARTNER_ADMIN_KEY ?? "";
  if (explicit.length >= 32) return explicit;
  const secret = process.env.SESSION_SECRET ?? "";
  if (secret.length < 16) return null;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode("dada-partner-admin-v1")));
}

/** oa_* 함수 부르기. 실패하면 { error } */
export async function orgRpc(fn: `oa_${string}`, args: Record<string, unknown>, timeoutMs = 8000): Promise<OrgResult> {
  if (!/^oa_[a-z_]+$/.test(fn)) return { error: "UNAVAILABLE" };
  const key = await adminKey();
  if (!key) return { error: "NOT_CONFIGURED" };
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_key: key, ...args }),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      console.error(`[orgRpc] ${fn} http ${res.status}`);
      // DB에 아직 없는 함수(반영 순서상 화면이 먼저 나간 경우): 화면에서 '곧 열려요'로 보이게
      if (res.status === 404) {
        const e = (await res.json().catch(() => null)) as { code?: string } | null;
        if (e?.code === "PGRST202") return { error: "NOT_READY" };
      }
      return { error: "UNAVAILABLE" };
    }
    const body = (await res.json().catch(() => null)) as OrgResult | null;
    return body && typeof body === "object" ? body : { error: "UNAVAILABLE" };
  } catch (e) {
    console.error(`[orgRpc] ${fn} failed`, e);
    return { error: "UNAVAILABLE" };
  }
}

type MeRow = { ok?: boolean; error?: string; ver?: number; person?: { name: string; appName?: string | null; members: { company: string; branch: string | null; team: string | null; role: string }[] }; roles?: Record<string, { name: string; perms: Perms }> };

/** DB의 oa_me 답을 세션에 담을 사본으로 줄인다 */
export function toSnap(me: MeRow): ActorSnap | null {
  if (!me.ok || !me.person) return null;
  const m: MemberSnap[] = me.person.members.map((x) => ({ c: x.company, b: x.branch, t: x.team, r: x.role }));
  const r: Record<string, Perms> = {};
  for (const [id, role] of Object.entries(me.roles ?? {})) r[id] = role.perms;
  return { n: me.person.name, m, r, an: me.person.appName ?? null };
}

/** 직원 세션 사본 새로 받기. 막혔거나 세션 번호가 다르면 { gone: true } */
export async function refreshSnap(personId: string, ver: number): Promise<{ snap: ActorSnap; ver: number } | { gone: true } | { failed: true }> {
  const me = (await orgRpc("oa_me", { p_person: personId, p_ver: ver }, 5000)) as MeRow;
  if (me.error === "SESSION_OLD" || me.error === "FORBIDDEN") return { gone: true };
  const snap = toSnap(me);
  if (!snap || typeof me.ver !== "number") return { failed: true };
  return { snap, ver: me.ver };
}
