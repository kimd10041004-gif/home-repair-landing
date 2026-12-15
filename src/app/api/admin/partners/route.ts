import { NextRequest, NextResponse } from "next/server";
import { partnerAdminRpc } from "@/lib/partnerApi";
import { PTN_KINDS, type PtnKind } from "@/lib/ptnShared";
import { needActor } from "@/lib/orgServer";
import { canAt, DEFAULT_COMPANY } from "@/lib/orgShared";
import { requestTermsChange } from "@/lib/approvals";
import { listLeads } from "@/lib/leads";

// 인증은 middleware.ts가 처리한다(/api/admin/*). 사장님만 들어온다.
// 업체 명부는 계약서 DB의 ptn_partners 하나다(업체용 사이트와 같은 명부).

export async function GET() {
  const [list, jobs] = await Promise.all([partnerAdminRpc("pa_org_list", {}), partnerAdminRpc("pa_job_list", {})]);
  if (!list.ok || !jobs.ok) return NextResponse.json({ error: list.error ?? jobs.error ?? "UNAVAILABLE" }, { status: 503 });
  // 업체 현장이 상담으로 이어졌으면(업체 화면에서 맡긴 일) 그 상담 id·상태를 붙인다. 상담을 못 읽어도 목록은 보여 준다
  const rows = (Array.isArray(jobs.data) ? jobs.data : []) as { id: string; org_id: string }[];
  const leads = await listLeads().catch(() => []);
  const byJob = new Map(leads.filter((l) => l.partnerJob && l.partner?.id).map((l) => [`${l.partner!.id}/${l.partnerJob}`, l]));
  const withLead = rows.map((j) => {
    const l = byJob.get(`${j.org_id}/${j.id}`);
    return l ? { ...j, lead: { id: l.id, status: l.status, assigned: Boolean(l.assignee) } } : j;
  });
  return NextResponse.json(
    { list: { data: list.data, found: list.found, kinds: list.kinds, idv_live: list.idv_live }, jobs: withLead },
    { headers: { "Cache-Control": "no-store" } },
  );
}

const s = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : undefined);
const STATUS = ["invited", "applied", "review", "active", "stopped"];
const MODES = ["fee", "discount", "unit", "referral"];

function settleOf(v: unknown): Record<string, unknown> | undefined {
  if (!v || typeof v !== "object" || Array.isArray(v)) return undefined;
  const o = v as Record<string, unknown>;
  const rate = Number(o.rate);
  const od = Number(o.objectDays);
  return {
    mode: MODES.includes(String(o.mode)) ? o.mode : "fee",
    rate: Number.isFinite(rate) ? Math.min(100, Math.max(0, Math.round(rate * 10) / 10)) : 0,
    base: s(o.base, 80) ?? "",
    vat: o.vat === "incl" ? "incl" : "excl",
    close: s(o.close, 80) ?? "",
    stmt: s(o.stmt, 80) ?? "",
    pay: s(o.pay, 200) ?? "",
    objectDays: Number.isFinite(od) ? Math.min(30, Math.max(3, Math.round(od))) : 7,
  };
}

/** 업체 등록·수정 (종류, 이름, 다른 이름, 연락처, 메모, 상태, 정산 조건) */
export async function POST(req: NextRequest) {
  let b: Record<string, unknown>;
  try {
    b = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "BAD_INPUT" }, { status: 400 });
  }
  const p: Record<string, unknown> = {};
  const id = s(b.id, 40);
  if (id) p.id = id;
  if (typeof b.kind === "string" && PTN_KINDS.includes(b.kind as PtnKind)) p.kind = b.kind;
  else if (!id) return NextResponse.json({ error: "BAD_KIND" }, { status: 400 });
  if (b.name !== undefined) p.name = s(b.name, 60) ?? "";
  if (Array.isArray(b.aliases)) p.aliases = b.aliases.filter((x): x is string => typeof x === "string").map((x) => x.trim().slice(0, 60)).filter(Boolean).slice(0, 10);
  if (b.phone !== undefined) p.phone = s(b.phone, 20) ?? "";
  if (b.memo !== undefined) p.memo = s(b.memo, 500) ?? "";
  if (typeof b.status === "string" && STATUS.includes(b.status)) p.status = b.status;
  const st = settleOf(b.settle);
  if (st) p.settle = st;
  if (!id && b.test === true) p.test = true;
  // 이미 있는 업체의 정산 조건·종류 바꾸기는 업체 승인 권한(ptn.approve)이 있어야 바로 된다. 없으면 승인 요청으로 돌린다.
  let pending: number | null = null;
  if (id && (p.settle || p.kind)) {
    const a = await needActor(req);
    if (a instanceof NextResponse) return a;
    if (!canAt(a, "ptn.approve", { company: DEFAULT_COMPANY, branch: null, team: null, owner: null })) {
      const list = await partnerAdminRpc("pa_org_list", {});
      const cur = ((list.data as { id: string; kind: string; settle?: Record<string, unknown> }[]) ?? []).find((x) => x.id === id);
      if (!cur) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
      const norm = (o: Record<string, unknown> | undefined) => JSON.stringify(settleOf(o ?? {}));
      const changed = (p.kind && p.kind !== cur.kind) || (p.settle && norm(p.settle as Record<string, unknown>) !== norm(cur.settle));
      const want = { kind: (p.kind as string | undefined) ?? cur.kind, settle: (p.settle as Record<string, unknown> | undefined) ?? cur.settle ?? {} };
      delete p.settle;
      delete p.kind;
      if (changed) {
        const rq = await requestTermsChange(a, id, want);
        if (!rq.ok) return NextResponse.json({ error: rq.error === "ALREADY" ? "이 업체의 정산 조건 바꾸기 요청이 이미 승인을 기다려요." : rq.error }, { status: rq.status ?? 400 });
        pending = rq.id ?? null;
      }
    }
  }
  if (Object.keys(p).length <= (id ? 1 : 0)) return NextResponse.json({ ok: true, id, pending });
  const r = await partnerAdminRpc("pa_org_save", { p_org: p });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json({ ok: true, id: r.id ?? r.data, pending });
}
