"use client";

// 최근 본 화면: 이 기기(브라우저)에만 남긴다. 찾기 첫 화면과 옆 칸 '다른 화면' 목록에 보여 준다.
// 서버로 보내지 않는다. '지우기'로 언제든 비운다.
// 한 기기를 여러 직원이 쓸 수 있으니 사람마다 따로 남기고(남의 최근 화면 이름이 안 보이게), 로그아웃하면 지운다.
import { useSyncExternalStore } from "react";

export type RecentItem = { href: string; title: string; at: number };

const BASE_KEY = "dada.recent";
const EV = "admin:recent";
// 지금 로그인한 사람(관리 화면 맨 위가 정한다). 정해지기 전에는 아무것도 보여 주지도 남기지도 않는다
let who = "";
const KEY_OF = (w: string) => `${BASE_KEY}.${w}`;
let KEY = "";
/** 지금 사람 정하기. 사람이 바뀌면 그 사람 목록으로 */
export function setRecentOwner(w: string) {
  const clean = /^[A-Za-z0-9_-]{2,40}$/.test(w) ? w : "";
  if (clean === who) return;
  who = clean;
  KEY = clean ? KEY_OF(clean) : "";
  // 화면을 그리는 중에 부르므로 알림(이벤트)은 보내지 않는다. 목록은 다음에 읽을 때 이 사람 것으로 바뀐다
  try { localStorage.removeItem(BASE_KEY); } catch { /* 예전(사람 구분 없던) 목록 지우기 */ }
}
const MAX = 12;

/** 주소를 실제 관리 화면 꼴(/admin...)로. 예시 화면의 as=·옆 칸 embed= 는 뺀다 */
export function plainHref(pathname: string, search = ""): string {
  const p = pathname.replace(/^\/admin-demo(?=\/|$)/, "/admin");
  const sp = new URLSearchParams(search);
  sp.delete("as");
  sp.delete("embed");
  const s = sp.toString();
  return s ? `${p}?${s}` : p;
}

function read(): RecentItem[] {
  if (!KEY) return [];
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => x && typeof x.href === "string" && typeof x.title === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

let cache: RecentItem[] | null = null;
let cacheRaw = "";
function snapshot(): RecentItem[] {
  let raw = "";
  try { raw = KEY ? (localStorage.getItem(KEY) ?? "") : ""; } catch { /* 없음 */ }
  raw = `${KEY}|${raw}`;
  if (cache && raw === cacheRaw) return cache;
  cacheRaw = raw;
  cache = read();
  return cache;
}
const EMPTY: RecentItem[] = [];

/** 화면을 봤다고 남긴다(같은 주소는 맨 앞으로) */
export function rememberVisit(href: string, title: string) {
  const t = title.trim().slice(0, 80);
  if (!KEY || !t || href.startsWith("/admin/login") || href.startsWith("/admin/setup")) return;
  try {
    const list = [{ href, title: t, at: Date.now() }, ...read().filter((x) => x.href !== href)].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(list));
    window.dispatchEvent(new Event(EV));
  } catch { /* 저장 못 해도 됨 */ }
}

export function clearRecent() {
  try { if (KEY) localStorage.removeItem(KEY); window.dispatchEvent(new Event(EV)); } catch { /* 괜찮음 */ }
}

/** 로그아웃할 때: 이 기기에 남은 모든 사람의 최근 본 화면을 지운다 */
export function clearAllRecent() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k && (k === BASE_KEY || k.startsWith(`${BASE_KEY}.`))) localStorage.removeItem(k);
    }
    window.dispatchEvent(new Event(EV));
  } catch { /* 괜찮음 */ }
}

export function useRecent(): RecentItem[] {
  return useSyncExternalStore(
    (cb) => { window.addEventListener(EV, cb); window.addEventListener("storage", cb); return () => { window.removeEventListener(EV, cb); window.removeEventListener("storage", cb); }; },
    snapshot,
    () => EMPTY,
  );
}
