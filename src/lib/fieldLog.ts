// ─────────────────────────────────────────────────────────────────────────
// 현장 일지: 계약 고객에게 링크 하나로 공사 진행 상황을 보여준다.
//
// 저장 구조(Vercel Blob, 덮어쓰기 없음):
//   field-logs/<id>/meta-<시각>-<난수>.json   현장 정보. 바꿀 때마다 새 파일, 가장 최신이 유효
//   field-logs/<id>/e-<시각>-<entryId>.json   소식 1건 = 파일 1개
// 사장님·팀장이 동시에 올려도 서로 덮어쓰지 않고, 매번 새 파일 주소라 CDN 캐시로
// 옛 내용이 보이는 일도 없다. 목록 조회(list)는 토큰이 필요해 외부에서 훑을 수 없다.
//
// id: 고객 링크(/site/<id>)용 무작위 문자열
// crewKey: 팀장용 올리기 링크(/site/<id>/crew?k=<crewKey>) 열쇠. 그 현장에 소식·사진만 올릴 수 있다.
// ─────────────────────────────────────────────────────────────────────────

import { list, put, del } from "@vercel/blob";

export type FieldPhase = "before" | "during" | "after";
export type FieldPhoto = { url: string; phase: FieldPhase; spot: string };
export type FieldEntryKind = "arrive" | "start" | "progress" | "finish" | "note";
export type FieldEntry = { id: string; at: string; kind: FieldEntryKind; text: string; photos: FieldPhoto[]; by?: "admin" | "crew" };
export type FieldStatus = "scheduled" | "working" | "done";
export type FieldPlanItem = { date: string; text: string };
export type FieldCheckItem = { id: string; label: string; done: boolean; doneAt?: string; by?: "admin" | "crew" };

/** 새 현장에 기본으로 들어가는 공정 체크리스트 */
export const DEFAULT_CHECKLIST = ["엘리베이터·복도 보양", "철거 작업", "폐기물 반출", "현장 청소·정리", "철거 후 사진"];
export function defaultChecklist(): FieldCheckItem[] {
  return DEFAULT_CHECKLIST.map((label, i) => ({ id: `c${i + 1}`, label, done: false }));
}

export type FieldMeta = {
  id: string;
  title: string;
  customer: string;
  scope: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD (완료 예정)
  status: FieldStatus;
  completedAt: string; // YYYY-MM-DD
  plan?: FieldPlanItem[]; // 날짜별 작업 계획
  crewName?: string; // 담당 팀장
  addr?: string; // 현장 주소(관리자·팀장 화면에만. 고객님 화면에는 안 나간다)
  checklist?: FieldCheckItem[]; // 공정 체크리스트
  contractNo?: string; // 계약서 앱에서 불러온 경우 계약 번호(중복 생성 방지)
  company?: string; // 어느 회사 현장인지(없으면 다다철거)
  branch?: string; // 어느 지점(없으면 본점)
  team?: string; // 맡은 팀(org_teams.id). 팀장은 자기 팀 현장만 본다
  crewKey: string;
  createdAt: string;
  updatedAt: string;
};
export type FieldLog = FieldMeta & { entries: FieldEntry[] };
export type FieldLogSummary = FieldMeta & { entryCount: number };

export const ENTRY_KIND_LABEL: Record<FieldEntryKind, string> = {
  arrive: "팀 도착",
  start: "작업 시작",
  progress: "진행 소식",
  finish: "오늘 작업 마무리",
  note: "안내",
};
export const PHASE_LABEL: Record<FieldPhase, string> = { before: "철거 전", during: "작업 중", after: "철거 후" };
export const STATUS_LABEL: Record<FieldStatus, string> = { scheduled: "공사 예정", working: "철거 진행 중", done: "공사 완료" };

const ROOT = "field-logs/";
const ID_RE = /^[A-Za-z0-9]{20,40}$/;
const KINDS: FieldEntryKind[] = ["arrive", "start", "progress", "finish", "note"];
const PHASES: FieldPhase[] = ["before", "during", "after"];
const STATUSES: FieldStatus[] = ["scheduled", "working", "done"];

function randomToken(len = 24): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}
export const newFieldLogId = () => randomToken(24);
export const newCrewKey = () => randomToken(24);
export const isValidFieldLogId = (id: string) => ID_RE.test(id);

/** 길이가 같을 때만 비교하는 상수 시간 비교 */
export function sameKey(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

function s(v: unknown, max = 500): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}
function date(v: unknown): string {
  const x = s(v, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : "";
}
export function isBlobUrl(u: string): boolean {
  try {
    const url = new URL(u);
    return url.protocol === "https:" && url.hostname.endsWith(".public.blob.vercel-storage.com");
  } catch {
    return false;
  }
}
function stamp(): string {
  return String(Date.now()).padStart(13, "0");
}

export function sanitizeMeta(input: unknown, prev: FieldMeta): FieldMeta {
  const r = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const status = STATUSES.includes(r.status as FieldStatus) ? (r.status as FieldStatus) : prev.status;
  return {
    ...prev,
    title: s(r.title, 80).trim() || prev.title,
    customer: typeof r.customer === "string" ? s(r.customer, 40) : prev.customer,
    scope: typeof r.scope === "string" ? s(r.scope, 400) : prev.scope,
    startDate: "startDate" in r ? date(r.startDate) : prev.startDate,
    endDate: "endDate" in r ? date(r.endDate) : prev.endDate,
    status,
    completedAt: "completedAt" in r ? date(r.completedAt) : prev.completedAt,
    plan: Array.isArray(r.plan)
      ? r.plan
          .slice(0, 20)
          .map((p) => (p && typeof p === "object" ? { date: date((p as Record<string, unknown>).date), text: s((p as Record<string, unknown>).text, 80).trim() } : null))
          .filter((p): p is FieldPlanItem => Boolean(p && p.date && p.text))
          .sort((a, b) => a.date.localeCompare(b.date))
      : (prev.plan ?? []),
    crewName: typeof r.crewName === "string" ? s(r.crewName, 20).trim() : (prev.crewName ?? ""),
    addr: typeof r.addr === "string" ? s(r.addr, 100).trim() : prev.addr,
    checklist: Array.isArray(r.checklist) ? sanitizeChecklist(r.checklist, prev.checklist ?? []) : (prev.checklist ?? defaultChecklist()),
    contractNo: prev.contractNo,
    // 맡은 팀: 바꿀 수 있는지는 API(siteAccess)가 먼저 확인한다. 여기서는 값 모양만. 빈 값이면 팀 없음.
    team: r.team === "" ? undefined : typeof r.team === "string" && /^[a-z0-9][a-z0-9-]{1,39}$/.test(r.team) ? r.team : prev.team,
    crewKey: r.regenerateCrewKey === true ? newCrewKey() : prev.crewKey,
    updatedAt: new Date().toISOString(),
  };
}

/** 관리자가 고친 체크리스트(항목 이름·추가·삭제·순서). */
export function sanitizeChecklist(input: unknown[], prev: FieldCheckItem[]): FieldCheckItem[] {
  const prevById = new Map(prev.map((c) => [c.id, c]));
  const seen = new Set<string>();
  return input.slice(0, 15).flatMap((x): FieldCheckItem[] => {
    if (!x || typeof x !== "object") return [];
    const o = x as Record<string, unknown>;
    const label = s(o.label, 30).trim();
    if (!label) return [];
    let id = /^[a-z0-9]{1,12}$/.test(String(o.id)) ? String(o.id) : `c${randomToken(6).toLowerCase()}`;
    if (seen.has(id)) id = `c${randomToken(6).toLowerCase()}`;
    seen.add(id);
    // 체크 여부는 여기서 바꾸지 않는다(toggleCheck만 바꾼다). 관리자가 열어 둔 옛 화면으로 저장해도
    // 그 사이 팀장이 체크한 항목이 되돌아가지 않게 서버에 있는 상태를 그대로 쓴다.
    const old = prevById.get(id);
    return [{ id, label, done: old?.done ?? false, doneAt: old?.doneAt, by: old?.by }];
  });
}

export function sanitizeEntry(input: unknown, by: "admin" | "crew"): FieldEntry | null {
  if (!input || typeof input !== "object") return null;
  const o = input as Record<string, unknown>;
  const atRaw = s(o.at, 40);
  const atMs = Date.parse(atRaw);
  const at = Number.isNaN(atMs) ? new Date().toISOString() : new Date(atMs).toISOString();
  const photos: FieldPhoto[] = (Array.isArray(o.photos) ? o.photos : []).slice(0, 30).flatMap((p): FieldPhoto[] => {
    if (!p || typeof p !== "object") return [];
    const q = p as Record<string, unknown>;
    const url = s(q.url, 600);
    if (!isBlobUrl(url)) return [];
    return [{ url, phase: PHASES.includes(q.phase as FieldPhase) ? (q.phase as FieldPhase) : "during", spot: s(q.spot, 40) }];
  });
  const text = s(o.text, 1000).trim();
  if (!text && photos.length === 0) return null;
  return { id: crypto.randomUUID(), at, kind: KINDS.includes(o.kind as FieldEntryKind) ? (o.kind as FieldEntryKind) : "progress", text, photos, by };
}

// ── 저장소 ───────────────────────────────────────────────────────────────
type BlobItem = { pathname: string; url: string };

async function listAll(prefix: string): Promise<BlobItem[]> {
  const out: BlobItem[] = [];
  let cursor: string | undefined;
  do {
    const res = await list({ prefix, limit: 1000, cursor });
    out.push(...res.blobs.map((b) => ({ pathname: b.pathname, url: b.url })));
    cursor = res.hasMore ? res.cursor : undefined;
  } while (cursor);
  return out;
}

async function readJson<T>(url: string): Promise<T | null> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) return null;
  return (await res.json()) as T;
}

async function putJson(path: string, data: unknown) {
  await put(path, JSON.stringify(data), { access: "public", contentType: "application/json", addRandomSuffix: false });
}

const metaFiles = (items: BlobItem[]) => items.filter((b) => /\/meta-\d{13}-[A-Za-z0-9]+\.json$/.test(b.pathname)).sort((a, b) => a.pathname.localeCompare(b.pathname));
const entryFiles = (items: BlobItem[]) => items.filter((b) => /\/e-\d{13}-[0-9a-f-]{36}\.json$/.test(b.pathname));

export async function createFieldLog(title: string, startDate: string, endDate: string, extra: Partial<Pick<FieldMeta, "customer" | "scope" | "contractNo" | "plan">> = {}): Promise<FieldLog> {
  const now = new Date().toISOString();
  const meta: FieldMeta = {
    id: newFieldLogId(),
    title: title.slice(0, 80) || "다다철거 현장",
    customer: s(extra.customer, 40),
    scope: s(extra.scope, 400),
    startDate: date(startDate),
    endDate: date(endDate),
    status: "scheduled",
    completedAt: "",
    plan: extra.plan ?? [],
    crewName: "",
    checklist: defaultChecklist(),
    contractNo: s(extra.contractNo, 40) || undefined,
    crewKey: newCrewKey(),
    createdAt: now,
    updatedAt: now,
  };
  await putJson(`${ROOT}${meta.id}/meta-${stamp()}-${randomToken(6)}.json`, meta);
  return { ...meta, entries: [] };
}

async function loadMeta(id: string, items: BlobItem[]): Promise<FieldMeta | null> {
  const metas = metaFiles(items);
  const latest = metas[metas.length - 1];
  const meta = latest ? await readJson<FieldMeta>(latest.url) : null;
  // 체크리스트가 생기기 전에 만든 현장에도 기본 체크리스트를 보여 준다.
  return meta ? { ...meta, checklist: meta.checklist ?? defaultChecklist(), crewName: meta.crewName ?? "" } : null;
}

/** 현장 정보만(기록·사진 없이). 업체 화면 진행 보기처럼 날짜·상태만 필요할 때 */
export async function getFieldMeta(id: string): Promise<FieldMeta | null> {
  if (!isValidFieldLogId(id)) return null;
  try {
    return await loadMeta(id, await listAll(`${ROOT}${id}/`));
  } catch (error) {
    console.error("[fieldLog] meta failed", error);
    return null;
  }
}

export async function getFieldLog(id: string): Promise<FieldLog | null> {
  if (!isValidFieldLogId(id)) return null;
  try {
    const items = await listAll(`${ROOT}${id}/`);
    const meta = await loadMeta(id, items);
    if (!meta) return null;
    const entries = (await Promise.all(entryFiles(items).map((b) => readJson<FieldEntry>(b.url).catch(() => null)))).filter((e): e is FieldEntry => Boolean(e));
    entries.sort((a, b) => a.at.localeCompare(b.at));
    return { ...meta, entries };
  } catch (error) {
    console.error("[fieldLog] get failed", error);
    return null;
  }
}

export async function saveMeta(meta: FieldMeta): Promise<void> {
  await putJson(`${ROOT}${meta.id}/meta-${stamp()}-${randomToken(6)}.json`, meta);
  // 옛 현장 정보 파일은 최근 5개만 남긴다(되돌릴 여지).
  try {
    const metas = metaFiles(await listAll(`${ROOT}${meta.id}/`));
    const old = metas.slice(0, Math.max(0, metas.length - 5));
    if (old.length) await del(old.map((b) => b.url));
  } catch (error) {
    console.error("[fieldLog] prune meta failed (non-fatal)", error);
  }
}

/** 소식 추가. 예정 상태에서 도착·시작 소식이 오면 진행 중으로 바꾼다. */
export async function appendEntry(log: FieldMeta, entry: FieldEntry): Promise<void> {
  await putJson(`${ROOT}${log.id}/e-${stamp()}-${entry.id}.json`, entry);
  if (log.status === "scheduled" && (entry.kind === "arrive" || entry.kind === "start")) {
    await saveMeta({ ...log, status: "working", updatedAt: new Date().toISOString() });
  }
}

/** 체크리스트 한 항목 체크/해제. 체크하면 고객 화면에 소식도 한 줄 남긴다. 최신 현장 정보를 다시 읽어서 바꾼다. */
export async function toggleCheck(id: string, itemId: string, done: boolean, by: "admin" | "crew"): Promise<FieldLog | null> {
  const log = await getFieldLog(id);
  if (!log) return null;
  const { entries: _e, ...meta } = log;
  void _e;
  const list = meta.checklist ?? defaultChecklist();
  const item = list.find((c) => c.id === itemId);
  if (!item || item.done === done) return log;
  const now = new Date().toISOString();
  const next: FieldMeta = {
    ...meta,
    checklist: list.map((c) => (c.id === itemId ? { ...c, done, doneAt: done ? now : undefined, by: done ? by : undefined } : c)),
    status: done && meta.status === "scheduled" ? "working" : meta.status,
    updatedAt: now,
  };
  await saveMeta(next);
  if (done) {
    const entry: FieldEntry = { id: crypto.randomUUID(), at: now, kind: "progress", text: `✓ ${item.label} 완료`, photos: [], by };
    await putJson(`${ROOT}${id}/e-${stamp()}-${entry.id}.json`, entry);
  }
  return await getFieldLog(id);
}

export async function deleteEntry(id: string, entryId: string): Promise<boolean> {
  const items = entryFiles(await listAll(`${ROOT}${id}/`)).filter((b) => b.pathname.endsWith(`-${entryId}.json`));
  if (!items.length) return false;
  await del(items.map((b) => b.url));
  return true;
}

export async function deleteFieldLog(id: string): Promise<void> {
  const items = [...(await listAll(`${ROOT}${id}/`)), ...(await listAll(`field-photos/${id}/`))];
  if (items.length) await del(items.map((b) => b.url));
}

export async function listFieldLogs(): Promise<FieldLogSummary[]> {
  const items = await listAll(ROOT);
  const byId = new Map<string, BlobItem[]>();
  for (const b of items) {
    const id = b.pathname.slice(ROOT.length).split("/")[0];
    if (!isValidFieldLogId(id)) continue;
    byId.set(id, [...(byId.get(id) ?? []), b]);
  }
  const out = await Promise.all(
    [...byId.entries()].map(async ([id, files]) => {
      const meta = await loadMeta(id, files).catch(() => null);
      return meta ? { ...meta, entryCount: entryFiles(files).length } : null;
    }),
  );
  return out.filter((x): x is FieldLogSummary => Boolean(x)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** 고객 화면에 넘기기 전 팀장 열쇠를 뺀다. */
export function publicLog(log: FieldLog): FieldLog {
  // 고객님·팀장 링크 화면용: 팀장 열쇠와 현장 주소는 빼고 보낸다(주소는 팀장 화면에만 따로 넘긴다)
  const { addr: _a, ...rest } = log;
  void _a;
  return { ...rest, crewKey: "" };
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
/** 2026-12-10 → "12월 10일 (목)" */
export function shortDate(ymd: string): string {
  if (!ymd) return "";
  const d = new Date(`${ymd}T12:00:00+09:00`);
  return new Intl.DateTimeFormat("ko-KR", { timeZone: KST, month: "long", day: "numeric", weekday: "short" }).format(d);
}

/** 현장 사진 내려받기 프록시가 허용하는 주소: 이 현장 폴더(field-photos/<id>/)의 사진만 */
export function isSitePhotoUrl(u: string, id: string): boolean {
  try {
    const url = new URL(u);
    return url.protocol === "https:" && url.hostname.endsWith(".public.blob.vercel-storage.com") && url.pathname.startsWith(`/field-photos/${id}/`);
  } catch {
    return false;
  }
}

export function prettyDate(ymd: string): string {
  if (!ymd) return "";
  const [y, m, d] = ymd.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
}
