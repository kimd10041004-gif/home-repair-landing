// ─────────────────────────────────────────────────────────────────────────
// 사장님 휴대폰 푸시 알림 (웹 푸시)
//
// 관리자 화면을 휴대폰 홈 화면에 추가한 뒤 '알림 받기'를 누르면, 그 기기의 구독 정보를
// Vercel Blob(push-subs/<해시>.json)에 저장한다. 새 상담 신청·팀장 소식이 오면 모든 구독 기기에 보낸다.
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

export async function saveSubscription(sub: PushSubscription, device: string): Promise<void> {
  const id = await hash(sub.endpoint);
  await put(`${ROOT}${id}.json`, JSON.stringify({ endpoint: sub.endpoint, keys: sub.keys, device: device.slice(0, 80), savedAt: new Date().toISOString() }), {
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

export async function countSubscriptions(): Promise<number> {
  const { blobs } = await list({ prefix: ROOT, limit: 1000 });
  return blobs.length;
}

export type PushMessage = { title: string; body: string; url: string; tag?: string };

/** 모든 구독 기기에 알림을 보낸다. 실패해도 throw하지 않는다(알림 때문에 접수가 실패하면 안 됨). */
export async function notifyOwner(msg: PushMessage): Promise<{ sent: number; failed: number }> {
  if (!configured()) return { sent: 0, failed: 0 };
  let sent = 0;
  let failed = 0;
  try {
    const { blobs } = await list({ prefix: ROOT, limit: 1000 });
    await Promise.all(
      blobs.map(async (b) => {
        try {
          const res = await fetch(b.url, { cache: "no-store" });
          if (!res.ok) return;
          const sub = (await res.json()) as PushSubscription;
          await webpush.sendNotification(sub, JSON.stringify(msg), { TTL: 60 * 60 * 24, urgency: "high" });
          sent++;
        } catch (error) {
          failed++;
          const code = (error as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) await del(b.url).catch(() => {}); // 해지된 기기는 지운다
          else console.error("[push] send failed", code ?? error);
        }
      }),
    );
  } catch (error) {
    console.error("[push] notify failed", error);
  }
  return { sent, failed };
}
