"use client";

// 최근 본 화면: 이 기기(브라우저)에만 남긴다. 찾기 첫 화면과 옆 칸 '다른 화면' 목록에 보여 준다.
// 서버로 보내지 않는다. '지우기'로 언제든 비운다.
import { useSyncExternalStore } from "react";

export type RecentItem = { href: string; title: string; at: number };

const KEY = "dada.recent";
const EV = "admin:recent";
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
  try { raw = localStorage.getItem(KEY) ?? ""; } catch { /* 없음 */ }
  if (cache && raw === cacheRaw) return cache;
  cacheRaw = raw;
  cache = read();
  return cache;
}
const EMPTY: RecentItem[] = [];

/** 화면을 봤다고 남긴다(같은 주소는 맨 앞으로) */
export function rememberVisit(href: string, title: string) {
  const t = title.trim().slice(0, 80);
  if (!t || href.startsWith("/admin/login") || href.startsWith("/admin/setup")) return;
  try {
    const list = [{ href, title: t, at: Date.now() }, ...read().filter((x) => x.href !== href)].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(list));
    window.dispatchEvent(new Event(EV));
  } catch { /* 저장 못 해도 됨 */ }
}

export function clearRecent() {
  try { localStorage.removeItem(KEY); window.dispatchEvent(new Event(EV)); } catch { /* 괜찮음 */ }
}

export function useRecent(): RecentItem[] {
  return useSyncExternalStore(
    (cb) => { window.addEventListener(EV, cb); window.addEventListener("storage", cb); return () => { window.removeEventListener(EV, cb); window.removeEventListener("storage", cb); }; },
    snapshot,
    () => EMPTY,
  );
}
