// ─────────────────────────────────────────────────────────────────────────
// 상담 신청 접수함
//
// 저장 구조(Vercel Blob, 덮어쓰기 없음):
//   leads/<id>/lead.json                 손님이 보낸 신청서(바뀌지 않음)
//   leads/<id>/s-<시각>-<난수>.json       사장님이 바꾼 상태·메모(가장 최신이 유효)
//   lead-photos/<id>/...                 신청서에 붙인 사진
// 개인정보: 상담이 끝난(계약·취소) 뒤 1년, 새 문의로 남은 채 1년이 지나면 목록을 열 때 자동 삭제.
// ─────────────────────────────────────────────────────────────────────────

import { del, list, put } from "@vercel/blob";

import { cleanDocInput, docLogText, LEAD_CONTACT_KINDS, LEAD_SOURCES, LEAD_STATUS_LABEL, visitText, type Lead, type LeadContactKind, type LeadLogItem, type LeadQuote, type LeadSource, type LeadState, type LeadStatus, type LeadSubmission } from "./leadShared";
export { LEAD_STATUS_LABEL, type Lead, type LeadQuote, type LeadState, type LeadStatus, type LeadSubmission };

const STATUSES = Object.keys(LEAD_STATUS_LABEL) as LeadStatus[];
const ROOT = "leads/";
const PHOTO_ROOT = "lead-photos/";
const ID_RE = /^[A-Za-z0-9]{20,40}$/;
const RETENTION_MS = 365 * 24 * 3600 * 1000;

function token(len = 24): string {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(len)), (b) => a[b % a.length]).join("");
}
export const newLeadId = () => token(24);
export const isValidLeadId = (id: string) => ID_RE.test(id);

const s = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(v, 1e10)) : 0);

/** 휴대폰·일반 전화번호만 받는다. 숫자만 남겨 하이픈 형식으로 맞춘다. */
export function normalizePhone(raw: string): string | null {
  const d = raw.replace(/[^0-9]/g, "");
  if (/^01[016789]\d{7,8}$/.test(d)) return d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}` : `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  if (/^0\d{8,10}$/.test(d)) return d;
  return null;
}

export function isLeadPhotoUrl(u: string, leadId: string): boolean {
  try {
    const url = new URL(u);
    return url.protocol === "https:" && url.hostname.endsWith(".public.blob.vercel-storage.com") && url.pathname.startsWith(`/${PHOTO_ROOT}${leadId}/`);
  } catch {
    return false;
  }
}

export function sanitizeSubmission(input: unknown, id: string): { ok: true; lead: LeadSubmission } | { ok: false; error: string } {
  const r = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  if (r.consent !== true) return { ok: false, error: "개인정보 수집·이용에 동의해 주세요." };
  const phone = normalizePhone(s(r.phone, 20));
  if (!phone) return { ok: false, error: "연락받으실 전화번호를 확인해 주세요." };
  const area = s(r.area, 60);
  if (area.length < 2) return { ok: false, error: "공사할 지역(시·구·동)을 적어 주세요." };
  const wantDate = /^\d{4}-\d{2}-\d{2}$/.test(s(r.wantDate, 10)) ? s(r.wantDate, 10) : "";
  const photos = (Array.isArray(r.photos) ? r.photos : []).map((p) => s(p, 600)).filter((p) => isLeadPhotoUrl(p, id)).slice(0, 10);
  const q = r.quote && typeof r.quote === "object" ? (r.quote as Record<string, unknown>) : null;
  const quote: LeadQuote | null = q
    ? { kind: q.kind === "store" ? "store" : "home", type: s(q.type, 40), pyeong: n(q.pyeong), total: n(q.total), pay: n(q.pay), subsidy: n(q.subsidy), summary: s(q.summary, 3000) }
    : null;
  const now = new Date().toISOString();
  return { ok: true, lead: { id, createdAt: now, name: s(r.name, 30), phone, area, wantDate, memo: s(r.memo, 1000), photos, quote, consentAt: now } };
}

/**
 * 사장님이 관리자 화면에서 직접 넣는 상담(셀인해·당근·전화·소개·업체 문의).
 * 손님이 홈페이지에서 낸 신청이 아니므로 동의 시각(consentAt)은 비워 둔다. 보관 규칙(1년)은 같다.
 */
export function sanitizeManual(input: unknown): { ok: true; lead: LeadSubmission } | { ok: false; error: string } {
  const r = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const source = LEAD_SOURCES.includes(r.source as LeadSource) && r.source !== "web" ? (r.source as LeadSource) : null;
  if (!source) return { ok: false, error: "어디서 온 문의인지 골라 주세요." };
  const rawPhone = s(r.phone, 20);
  const phone = rawPhone ? normalizePhone(rawPhone) : "";
  if (phone === null) return { ok: false, error: "전화번호를 확인해 주세요. 모르면 비워 두셔도 돼요." };
  const area = s(r.area, 60);
  if (area.length < 2) return { ok: false, error: "현장 지역(시·구·동)을 적어 주세요." };
  const wantDate = /^\d{4}-\d{2}-\d{2}$/.test(s(r.wantDate, 10)) ? s(r.wantDate, 10) : "";
  const id = newLeadId();
  const now = new Date().toISOString();
  return { ok: true, lead: { id, createdAt: now, name: s(r.name, 30), phone, area, wantDate, memo: s(r.memo, 1000), photos: [], quote: null, consentAt: "", source } };
}

// ── 저장소 ───────────────────────────────────────────────────────────────
type BlobItem = { pathname: string; url: string; uploadedAt: Date };

async function listAll(prefix: string): Promise<BlobItem[]> {
  const out: BlobItem[] = [];
  let cursor: string | undefined;
  do {
    const res = await list({ prefix, limit: 1000, cursor });
    out.push(...res.blobs.map((b) => ({ pathname: b.pathname, url: b.url, uploadedAt: new Date(b.uploadedAt) })));
    cursor = res.hasMore ? res.cursor : undefined;
  } while (cursor);
  return out;
}

async function readJson<T>(url: string): Promise<T | null> {
  const res = await fetch(url, { cache: "no-store" });
  return res.ok ? ((await res.json()) as T) : null;
}

const putJson = (path: string, data: unknown) => put(path, JSON.stringify(data), { access: "public", contentType: "application/json", addRandomSuffix: false });

export async function saveSubmission(lead: LeadSubmission): Promise<void> {
  await putJson(`${ROOT}${lead.id}/lead.json`, lead);
}

const stateFiles = (items: BlobItem[]) => items.filter((b) => /\/s-\d{13}-[A-Za-z0-9]+\.json$/.test(b.pathname)).sort((a, b) => a.pathname.localeCompare(b.pathname));

async function assemble(files: BlobItem[]): Promise<Lead | null> {
  const sub = files.find((b) => b.pathname.endsWith("/lead.json"));
  if (!sub) return null;
  const states = stateFiles(files);
  const [submission, state] = await Promise.all([readJson<LeadSubmission>(sub.url), states.length ? readJson<LeadState>(states[states.length - 1].url) : Promise.resolve(null)]);
  if (!submission) return null;
  const st = state ?? { status: "new" as LeadStatus, note: "", siteId: "", updatedAt: submission.createdAt };
  // 직원이 고친 손님 정보는 처음 신청 위에 덮어 보여 준다(처음 신청 파일은 그대로)
  const e = st.edits ?? {};
  return withPartner({ ...submission, ...(e.name !== undefined ? { name: e.name } : {}), ...(e.phone !== undefined ? { phone: e.phone } : {}), ...(e.area ? { area: e.area } : {}), ...(e.memo !== undefined ? { memo: e.memo } : {}), ...st }, submission.partner);
}

/** 어느 업체 일인지: 나중에 고친 값(partnerSet)이 있으면 그것, 없으면 처음 넣을 때 값 */
function withPartner(l: Lead, first?: { id: string; name: string }): Lead {
  const ps = l.partnerSet;
  const partner = ps === "none" ? undefined : ps ?? first;
  const { partner: _p, ...rest } = l;
  void _p;
  return partner ? { ...rest, partner } : rest;
}

export async function getLead(id: string): Promise<Lead | null> {
  if (!isValidLeadId(id)) return null;
  return assemble(await listAll(`${ROOT}${id}/`));
}

export async function updateLeadState(id: string, input: unknown): Promise<Lead | null> {
  const prev = await getLead(id);
  if (!prev) return null;
  const r = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const state: LeadState = {
    status: STATUSES.includes(r.status as LeadStatus) ? (r.status as LeadStatus) : prev.status,
    note: typeof r.note === "string" ? r.note.slice(0, 2000) : prev.note,
    siteId: typeof r.siteId === "string" && /^[A-Za-z0-9]{20,40}$/.test(r.siteId) ? r.siteId : prev.siteId,
    updatedAt: new Date().toISOString(),
  };
  // 맡은 사람·소속: 누가 바꿀 수 있는지는 API(leadAccess)가 먼저 확인한다. 여기서는 값 모양만.
  const assignee = r.assignee === "" ? "" : typeof r.assignee === "string" && /^p[A-Za-z0-9_-]{4,20}$/.test(r.assignee) ? r.assignee : prev.assignee;
  if (assignee) state.assignee = assignee;
  const unit = (v: unknown, old?: string) => (typeof v === "string" && /^[a-z0-9][a-z0-9-]{1,39}$/.test(v) ? v : old);
  const company = unit(r.company, prev.company);
  const branch = unit(r.branch, prev.branch);
  if (company) state.company = company;
  if (branch) state.branch = branch;
  // 방문 약속: 'YYYY-MM-DDTHH:mm' 또는 ""(지우기). 안 보내면 그대로
  const visitAt = r.visitAt === "" ? "" : typeof r.visitAt === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(r.visitAt) ? r.visitAt : prev.visitAt;
  if (visitAt) state.visitAt = visitAt;
  // 어느 업체 일인지 고치기: 누가·어느 업체로 바꿀 수 있는지는 API가 먼저 확인한다. 여기서는 값 모양만
  const pr = r.partnerSet;
  const okP = (v: unknown): v is { id: string; name: string } => Boolean(v && typeof v === "object" && /^[A-Za-z0-9_-]{4,40}$/.test(String((v as { id?: unknown }).id)) && typeof (v as { name?: unknown }).name === "string");
  const partnerSet = pr === "none" ? "none" : okP(pr) ? { id: pr.id, name: pr.name.slice(0, 60) } : prev.partnerSet;
  if (partnerSet) state.partnerSet = partnerSet;
  const qa = r.quoteAmount === null ? undefined : typeof r.quoteAmount === "number" && Number.isFinite(r.quoteAmount) && r.quoteAmount >= 0 && r.quoteAmount < 1e10 ? Math.round(r.quoteAmount) : prev.quoteAmount;
  if (qa !== undefined) state.quoteAmount = qa;
  // 손님 정보 고치기(이름·전화·지역·메모): 보낸 칸만 바꾸고 나머지는 이전 고친 값 그대로
  const pe = prev.edits ?? {};
  const ne = (r.edits && typeof r.edits === "object" ? r.edits : {}) as Record<string, unknown>;
  const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : undefined);
  const edits = {
    ...pe,
    ...(str(ne.name, 40) !== undefined ? { name: str(ne.name, 40) } : {}),
    ...(str(ne.phone, 20) !== undefined ? { phone: (str(ne.phone, 20) as string).replace(/[^0-9-]/g, "") } : {}),
    ...(str(ne.area, 60) ? { area: str(ne.area, 60) } : {}),
    ...(str(ne.memo, 2000) !== undefined ? { memo: str(ne.memo, 2000) } : {}),
  };
  if (Object.keys(edits).length) state.edits = edits;
  // 다음 연락 약속: 계약·보류로 끝나면 지운다. 안 보내면 그대로
  const nextAt = state.status === "won" || state.status === "lost" ? "" : r.nextAt === "" ? "" : typeof r.nextAt === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(r.nextAt) ? r.nextAt : prev.nextAt;
  if (nextAt) state.nextAt = nextAt;
  // 연락·진행 기록: 이전 기록에 이번 변경을 이어 붙인다(누가는 API가 _by로 넣는다)
  const by = typeof r._by === "string" ? r._by.slice(0, 40) : "";
  const byName = typeof r._byName === "string" && r._byName ? r._byName.slice(0, 40) : undefined;
  const at = state.updatedAt;
  const add: LeadLogItem[] = [];
  // 업체가 업체 화면에서 남긴 메모(업체 화면 요청과 이어진 상담만, API가 먼저 확인)
  const pn = str(r.partnerNote, 300);
  if (pn) add.push({ at, by, byName, kind: "partner", text: `업체 메모 · ${pn}` });
  const c = (r.contact && typeof r.contact === "object" ? r.contact : null) as Record<string, unknown> | null;
  if (c && LEAD_CONTACT_KINDS.includes(c.kind as LeadContactKind)) add.push({ at, by, byName, kind: c.kind as LeadContactKind, ...(str(c.text, 200) ? { text: str(c.text, 200) } : {}) });
  if (state.status !== prev.status) add.push({ at, by, byName, kind: "status", text: `${LEAD_STATUS_LABEL[prev.status]} → ${LEAD_STATUS_LABEL[state.status]}` });
  if ((state.visitAt ?? "") !== (prev.visitAt ?? "")) add.push({ at, by, byName, kind: "visit", text: state.visitAt ? visitText(state.visitAt) : "약속 지움" });
  if (state.nextAt && state.nextAt !== prev.nextAt) add.push({ at, by, byName, kind: "next", text: visitText(state.nextAt) });
  // 처음 넣을 때 업체(처음 신청 파일 값). prev.partner는 고친 값이 덮였을 수 있다
  const firstP = prev.partnerSet === undefined ? prev.partner : await firstPartner(id);
  const pName = (v: LeadState["partnerSet"]) => (v === "none" ? "" : v?.name ?? firstP?.name ?? "");
  if (r.partnerSet !== undefined && pName(state.partnerSet) !== (prev.partner?.name ?? "")) add.push({ at, by, byName, kind: "partner", text: pName(state.partnerSet) ? `${pName(state.partnerSet)} 일로 바꿈` : "업체 일 아님으로 바꿈" });
  // 이어 둔 견적서·계약서: 보낸 것만 바꾸고 나머지는 그대로
  const doc = cleanDocInput(r.doc);
  const docs = { ...(prev.docs ?? {}), ...(doc ? { [doc.kind]: { id: doc.id, no: doc.no, ...(doc.total !== undefined ? { total: doc.total } : {}) } } : {}) };
  if (docs.quote || docs.contract) state.docs = docs;
  if (doc) {
    const was = prev.docs?.[doc.kind];
    if (!was || was.id !== doc.id || was.total !== doc.total) add.push({ at, by, byName, kind: "doc", text: docLogText(doc) });
  }
  const log = [...(prev.log ?? []), ...add].slice(-60);
  if (log.length) state.log = log;
  await putJson(`${ROOT}${id}/s-${String(Date.now()).padStart(13, "0")}-${token(6)}.json`, state);
  const e = state.edits ?? {};
  // prev에는 지난 값이 덮여 있고 지운 값(visitAt·quoteAmount)도 남아 있으니, 그 둘은 state 기준으로 다시 맞춘다
  const { visitAt: _v, quoteAmount: _q, nextAt: _n, log: _l, ...base } = prev;
  void _v; void _q; void _n; void _l;
  return withPartner({ ...base, ...(e.name !== undefined ? { name: e.name } : {}), ...(e.phone !== undefined ? { phone: e.phone } : {}), ...(e.area ? { area: e.area } : {}), ...(e.memo !== undefined ? { memo: e.memo } : {}), ...state }, firstP);
}

async function firstPartner(id: string): Promise<{ id: string; name: string } | undefined> {
  const sub = (await listAll(`${ROOT}${id}/`)).find((b) => b.pathname.endsWith("/lead.json"));
  return sub ? (await readJson<LeadSubmission>(sub.url))?.partner : undefined;
}

export async function deleteLead(id: string): Promise<void> {
  const items = [...(await listAll(`${ROOT}${id}/`)), ...(await listAll(`${PHOTO_ROOT}${id}/`))];
  if (items.length) await del(items.map((b) => b.url));
}

/** 접수함 목록. 보관 기간(1년)이 지난 신청은 이때 지운다. */
export async function listLeads(): Promise<Lead[]> {
  const items = await listAll(ROOT);
  const byId = new Map<string, BlobItem[]>();
  for (const b of items) {
    const id = b.pathname.slice(ROOT.length).split("/")[0];
    if (isValidLeadId(id)) byId.set(id, [...(byId.get(id) ?? []), b]);
  }
  const leads = (await Promise.all([...byId.values()].map((f) => assemble(f).catch(() => null)))).filter((l): l is Lead => Boolean(l));
  const now = Date.now();
  const expired = leads.filter((l) => now - Date.parse(l.updatedAt) > RETENTION_MS && l.status !== "visit" && l.status !== "quoted");
  for (const l of expired) {
    try {
      await deleteLead(l.id);
    } catch (error) {
      console.error("[leads] retention delete failed", error);
    }
  }
  // 신청서를 끝내 보내지 않아 주인 없이 남은 사진(2일 지난 것)도 정리한다.
  try {
    const orphan = (await listAll(PHOTO_ROOT)).filter((b) => !byId.has(b.pathname.slice(PHOTO_ROOT.length).split("/")[0]) && now - b.uploadedAt.getTime() > 2 * 24 * 3600 * 1000);
    if (orphan.length) await del(orphan.map((b) => b.url));
  } catch (error) {
    console.error("[leads] orphan photo cleanup failed", error);
  }
  const gone = new Set(expired.map((l) => l.id));
  return leads.filter((l) => !gone.has(l.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export const leadPhotoPrefix = (id: string) => `${PHOTO_ROOT}${id}`;
