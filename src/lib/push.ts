// ─────────────────────────────────────────────────────────────────────────
// 사장님 휴대폰 푸시 알림 (웹 푸시)
//
// 관리자 화면을 휴대폰 홈 화면에 추가한 뒤 '알림 받기'를 누르면, 그 기기의 구독 정보를
// Vercel Blob(push-subs/<해시>.json)에 저장한다. 구독에는 누구 기기인지(person)를 같이 적는다.
// - person 없음 = 사장님 기기(예전 구독 포함): notifyOwner가 보낸다.
// - person 있음 = 직원 기기: notifyPeople이 그 사람에게만 보낸다(볼 권한이 있는 일만 알린다).
// 필요한 환경변수: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY (없으면 알림 기능만 꺼지고 나머지는 정상 동작)
// ─────────────────────────────────────────────────────────────────────────

import webpush, { type PushSubscription } from "web-push";
import { del, list, put } from "@vercel/blob";

const ROOT = "push-subs/";

export function pushPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY || null;
}

function configured(): boolean {
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "https://www.bandeutjipsuri.co.kr", pub, priv);
  return true;
}

async function hash(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}

export function isValidSubscription(v: unknown): v is PushSubscription & { device?: string } {
  if (!v || typeof v !== "object") return false;
  const o = v as Record<string, unknown>;
  const keys = o.keys as Record<string, unknown> | undefined;
  if (typeof o.endpoint !== "string" || !keys || typeof keys.p256dh !== "string" || typeof keys.auth !== "string") return false;
  try {
    return new URL(o.endpoint).protocol === "https:";
  } catch {
    return false;
  }
}

export async function saveSubscription(sub: PushSubscription, device: string, person?: string | null): Promise<void> {
  const id = await hash(sub.endpoint);
  await put(`${ROOT}${id}.json`, JSON.stringify({ endpoint: sub.endpoint, keys: sub.keys, device: device.slice(0, 80), savedAt: new Date().toISOString(), ...(person ? { person } : {}) }), {
    access: "public",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
  });
}

export async function removeSubscription(endpoint: string): Promise<void> {
  const id = await hash(endpoint);
  const { blobs } = await list({ prefix: `${ROOT}${id}.json`, limit: 1 });
  if (blobs.length) await del(blobs.map((b) => b.url));
}

type StoredSub = PushSubscription & { device?: string; person?: string };

async function readSubs(): Promise<{ url: string; sub: StoredSub }[]> {
  const { blobs } = await list({ prefix: ROOT, limit: 1000 });
  const out = await Promise.all(
    blobs.map(async (b) => {
      try {
        const res = await fetch(b.url, { cache: "no-store" });
        return res.ok ? { url: b.url, sub: (await res.json()) as StoredSub } : null;
      } catch {
        return null;
      }
    }),
  );
  return out.filter((x): x is { url: string; sub: StoredSub } => Boolean(x));
}

/** 이 사람(없으면 사장님) 기기 수 */
export async function countSubscriptions(person?: string | null): Promise<number> {
  return (await readSubs()).filter((x) => (x.sub.person ?? null) === (person ?? null)).length;
}

export type PushMessage = { title: string; body: string; url: string; tag?: string };

async function sendTo(targets: { url: string; sub: StoredSub }[], msg: PushMessage): Promise<{ sent: number; failed: number }> {
  let sent = 0;
  let failed = 0;
  await Promise.all(
    targets.map(async ({ url, sub }) => {
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, JSON.stringify(msg), { TTL: 60 * 60 * 24, urgency: "high" });
        sent++;
      } catch (error) {
        failed++;
        const code = (error as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await del(url).catch(() => {}); // 해지된 기기는 지운다
        else console.error("[push] send failed", code ?? error);
      }
    }),
  );
  return { sent, failed };
}

/** 사장님 기기에 알림을 보낸다. 실패해도 throw하지 않는다(알림 때문에 접수가 실패하면 안 됨). */
export async function notifyOwner(msg: PushMessage): Promise<{ sent: number; failed: number }> {
  if (!configured()) return { sent: 0, failed: 0 };
  try {
    return await sendTo((await readSubs()).filter((x) => !x.sub.person), msg);
  } catch (error) {
    console.error("[push] notify failed", error);
    return { sent: 0, failed: 0 };
  }
}

/** 정한 직원들의 기기에만 알림을 보낸다. 실패해도 throw하지 않는다. */
export async function notifyPeople(personIds: string[], msg: PushMessage): Promise<{ sent: number; failed: number }> {
  if (!configured() || !personIds.length) return { sent: 0, failed: 0 };
  const want = new Set(personIds);
  try {
    return await sendTo((await readSubs()).filter((x) => x.sub.person && want.has(x.sub.person)), msg);
  } catch (error) {
    console.error("[push] notify people failed", error);
    return { sent: 0, failed: 0 };
  }
}
