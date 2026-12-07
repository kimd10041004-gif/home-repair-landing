// ─────────────────────────────────────────────────────────────────────────
// 현장 일지: 계약 고객에게 링크 하나로 공사 진행 상황을 보여준다.
//
// 저장: Vercel Blob에 현장마다 JSON 한 개(field-logs/<id>.json).
// id는 추측할 수 없는 무작위 문자열이며 고객 링크(/site/<id>)에 그대로 쓴다.
// Blob 목록 조회는 토큰이 있어야 하므로 외부에서 현장 목록을 훑을 수 없다.
// 공개 페이지는 실패해도 throw하지 않고 null을 돌려준다.
// ─────────────────────────────────────────────────────────────────────────

import { list, put, del } from "@vercel/blob";

export type FieldPhase = "before" | "during" | "after";
export type FieldPhoto = { url: string; phase: FieldPhase; spot: string };
export type FieldEntryKind = "arrive" | "start" | "progress" | "finish" | "note";
export type FieldEntry = { id: string; at: string; kind: FieldEntryKind; text: string; photos: FieldPhoto[] };
export type FieldStatus = "scheduled" | "working" | "done";

export type FieldLog = {
  id: string;
  title: string; // 예: "인천 연수동 상가 원상복구"
  customer: string; // 예: "김OO 고객님" (선택)
  scope: string; // 작업 범위 요약
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD (완료 예정)
  status: FieldStatus;
  completedAt: string; // YYYY-MM-DD, 완료 확인서용
  entries: FieldEntry[];
  createdAt: string;
  updatedAt: string;
};

export const ENTRY_KIND_LABEL: Record<FieldEntryKind, string> = {
  arrive: "팀 도착",
  start: "작업 시작",
  progress: "진행 소식",
  finish: "오늘 작업 마무리",
  note: "안내",
};
export const PHASE_LABEL: Record<FieldPhase, string> = { before: "철거 전", during: "작업 중", after: "철거 후" };
export const STATUS_LABEL: Record<FieldStatus, string> = { scheduled: "공사 예정", working: "철거 진행 중", done: "공사 완료" };

const PREFIX = "field-logs/";
const ID_RE = /^[A-Za-z0-9]{20,40}$/;

export function newFieldLogId(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export function isValidFieldLogId(id: string): boolean {
  return ID_RE.test(id);
}

function s(v: unknown, max = 500): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}
function date(v: unknown): string {
  const x = s(v, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : "";
}
function isBlobUrl(u: string): boolean {
  try {
    const url = new URL(u);
    return url.protocol === "https:" && url.hostname.endsWith(".public.blob.vercel-storage.com");
  } catch {
    return false;
  }
}

export function sanitizeFieldLog(input: unknown, id: string, prev?: FieldLog | null): FieldLog {
  const r = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const kinds: FieldEntryKind[] = ["arrive", "start", "progress", "finish", "note"];
  const phases: FieldPhase[] = ["before", "during", "after"];
  const statuses: FieldStatus[] = ["scheduled", "working", "done"];
  const entries: FieldEntry[] = (Array.isArray(r.entries) ? r.entries : []).slice(0, 300).flatMap((e): FieldEntry[] => {
    if (!e || typeof e !== "object") return [];
    const o = e as Record<string, unknown>;
    const at = s(o.at, 40);
    if (Number.isNaN(Date.parse(at))) return [];
    const photos: FieldPhoto[] = (Array.isArray(o.photos) ? o.photos : []).slice(0, 30).flatMap((p): FieldPhoto[] => {
      if (!p || typeof p !== "object") return [];
      const q = p as Record<string, unknown>;
      const url = s(q.url, 600);
      if (!isBlobUrl(url)) return [];
      const phase = phases.includes(q.phase as FieldPhase) ? (q.phase as FieldPhase) : "during";
      return [{ url, phase, spot: s(q.spot, 40) }];
    });
    return [{
      id: s(o.id, 60) || crypto.randomUUID(),
      at: new Date(at).toISOString(),
      kind: kinds.includes(o.kind as FieldEntryKind) ? (o.kind as FieldEntryKind) : "progress",
      text: s(o.text, 1000),
      photos,
    }];
  });
  entries.sort((a, b) => a.at.localeCompare(b.at));
  const now = new Date().toISOString();
  return {
    id,
    title: s(r.title, 80) || "다다철거 현장",
    customer: s(r.customer, 40),
    scope: s(r.scope, 400),
    startDate: date(r.startDate),
    endDate: date(r.endDate),
    status: statuses.includes(r.status as FieldStatus) ? (r.status as FieldStatus) : "scheduled",
    completedAt: date(r.completedAt),
    entries,
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
  };
}

async function readUrl(url: string): Promise<FieldLog | null> {
  const res = await fetch(`${url}?t=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) return null;
  return (await res.json()) as FieldLog;
}

export async function getFieldLog(id: string): Promise<FieldLog | null> {
  if (!isValidFieldLogId(id)) return null;
  try {
    const path = `${PREFIX}${id}.json`;
    const { blobs } = await list({ prefix: path, limit: 1 });
    const match = blobs.find((b) => b.pathname === path);
    return match ? await readUrl(match.url) : null;
  } catch (error) {
    console.error("[fieldLog] get failed", error);
    return null;
  }
}

export async function listFieldLogs(): Promise<FieldLog[]> {
  const { blobs } = await list({ prefix: PREFIX, limit: 1000 });
  const logs = await Promise.all(blobs.filter((b) => b.pathname.endsWith(".json")).map((b) => readUrl(b.url).catch(() => null)));
  return logs.filter((l): l is FieldLog => Boolean(l)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveFieldLog(log: FieldLog): Promise<FieldLog> {
  await put(`${PREFIX}${log.id}.json`, JSON.stringify(log), {
    access: "public",
    contentType: "application/json",
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 60,
  });
  return log;
}

export async function deleteFieldLog(id: string): Promise<void> {
  const path = `${PREFIX}${id}.json`;
  const { blobs } = await list({ prefix: path, limit: 1 });
  const match = blobs.find((b) => b.pathname === path);
  if (match) await del(match.url);
}

// ── 화면용 도우미 ─────────────────────────────────────────────────────────
const KST = "Asia/Seoul";
export function kstDate(iso: string): string {
  return new Intl.DateTimeFormat("ko-KR", { timeZone: KST, month: "long", day: "numeric", weekday: "short" }).format(new Date(iso));
}
export function kstTime(iso: string): string {
  return new Intl.DateTimeFormat("ko-KR", { timeZone: KST, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}
export function kstDayKey(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: KST }).format(new Date(iso));
}
export function prettyDate(ymd: string): string {
  if (!ymd) return "";
  const [y, m, d] = ymd.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
}
