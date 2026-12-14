// 요청하고 승인하기(서버 전용): 승인 종류별로 '무엇을 요청하는지'를 서버가 직접 확인해서 만든다(화면이 보낸 제목·금액을 믿지 않음).
import { orgRpc } from "./orgApi";
import { actorArg } from "./actor";
import { partnerAdminRpc } from "./partnerApi";
import { deleteLead, getLead } from "./leads";
import { canEditLead, canSeeLead, leadCtx, logLead } from "./leadAccess";
import { canAt, DEFAULT_COMPANY, type Actor } from "./orgShared";
import { notifyWho } from "./notify";
import { notifyPeople } from "./push";

type Out = { ok?: boolean; id?: number; error?: string; status?: number };

const APPROVE_PERM = { pay: "pay.approve", "lead.delete": "inq.approve", "ptn.terms": "ptn.approve" } as const;
const won = (n: number) => `${Math.round(n).toLocaleString("ko-KR")}원`;

/** 업체 하나 찾기(명부 전체에서) */
export async function findPartner(id: string): Promise<{ id: string; name: string; mode: string } | null> {
  const r = await partnerAdminRpc("pa_org_list", {});
  const p = ((r.data as { id: string; name: string; settle?: { mode?: string } }[]) ?? []).find((x) => x.id === id);
  return p ? { id: p.id, name: p.name, mode: p.settle?.mode ?? "fee" } : null;
}

export async function requestApproval(a: Actor, b: Record<string, unknown>): Promise<Out> {
  if (b.kind === "pay") {
    const id = String(b.partner ?? "").slice(0, 40);
    const month = String(b.month ?? "");
    const amount = Math.round(Number(b.amount));
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !Number.isFinite(amount) || amount <= 0) return { error: "BAD_INPUT", status: 400 };
    const p = await findPartner(id);
    if (!p) return { error: "NOT_FOUND", status: 404 };
    if (p.mode === "discount") return { error: "BAD_KIND", status: 400 }; // 고객사는 받는 돈이라 지급 승인이 필요 없다
    const r = await orgRpc("oa_approval_request", {
      p_actor: actorArg(a), p_kind: "pay", p_company: DEFAULT_COMPANY, p_target: `${p.id}:${month}`,
      p_title: `${p.name} ${Number(month.slice(5))}월 지급 ${won(amount)}`, p_amount: amount,
      p_payload: { partner: p.id, month }, p_note: String(b.note ?? "").slice(0, 300), p_branch: null, p_owner: null,
    });
    if (r.ok) await notifyWho("pay.approve", { company: DEFAULT_COMPANY, branch: null, team: null, owner: null }, { title: "지급 승인 요청", body: `${p.name} ${Number(month.slice(5))}월 ${won(amount)} · ${a.name}`, url: "/admin/approvals", tag: `appr-${r.id}` }, { except: a.id });
    return r.ok ? { ok: true, id: Number(r.id) } : { error: String(r.error), status: 400 };
  }
  if (b.kind === "lead.delete") {
    const lead = await getLead(String(b.lead ?? ""));
    if (!lead || !canSeeLead(a, lead)) return { error: "NOT_FOUND", status: 404 };
    if (!canEditLead(a, lead)) return { error: "NO_PERM", status: 403 };
    const ctx = leadCtx(lead);
    const r = await orgRpc("oa_approval_request", {
      p_actor: actorArg(a), p_kind: "lead.delete", p_company: ctx.company, p_target: lead.id,
      p_title: `상담 지우기 · ${lead.area}`, p_amount: null, p_payload: { area: lead.area, status: lead.status },
      p_note: String(b.note ?? "").slice(0, 300), p_branch: ctx.branch ?? null, p_owner: ctx.owner ?? null,
    });
    if (r.ok) await notifyWho("inq.approve", { ...ctx, owner: null }, { title: "상담 지우기 요청", body: `${lead.area} · ${a.name}`, url: "/admin/approvals", tag: `appr-${r.id}` }, { except: a.id });
    return r.ok ? { ok: true, id: Number(r.id) } : { error: String(r.error), status: 400 };
  }
  return { error: "BAD_KIND", status: 400 };
}

/** 정산 조건 바꾸기 요청(업체 승인 권한이 없는 직원). 바꿀 조건은 payload에 두고, 승인되면 그대로 저장한다. */
export async function requestTermsChange(a: Actor, partnerId: string, next: { kind?: string; settle: Record<string, unknown> }, note = ""): Promise<Out> {
  const r0 = await partnerAdminRpc("pa_org_list", {});
  const p = ((r0.data as { id: string; name: string; kind: string; kindLabel?: string; settle?: Record<string, unknown> }[]) ?? []).find((x) => x.id === partnerId);
  if (!p) return { error: "NOT_FOUND", status: 404 };
  const before = { kind: p.kind, settle: p.settle ?? {} };
  const rate = (v: unknown) => (v == null ? "" : `${v}%`);
  const parts: string[] = [];
  if (next.kind && next.kind !== p.kind) parts.push(`종류 바꿈`);
  if (String(next.settle.rate ?? "") !== String(before.settle.rate ?? "")) parts.push(`요율 ${rate(before.settle.rate)}→${rate(next.settle.rate)}`);
  if (String(next.settle.vat ?? "") !== String(before.settle.vat ?? "")) parts.push(`부가세 ${next.settle.vat === "incl" ? "포함" : "별도"}`);
  if (!parts.length) parts.push("조건 문구");
  const r = await orgRpc("oa_approval_request", {
    p_actor: actorArg(a), p_kind: "ptn.terms", p_company: DEFAULT_COMPANY, p_target: p.id,
    p_title: `${p.name} 정산 조건 · ${parts.join(", ")}`.slice(0, 120), p_amount: null,
    p_payload: { partner: p.id, kind: next.kind ?? p.kind, settle: next.settle, before }, p_note: note.slice(0, 300), p_branch: null, p_owner: null,
  });
  if (r.ok) await notifyWho("ptn.approve", { company: DEFAULT_COMPANY, branch: null, team: null, owner: null }, { title: "정산 조건 승인 요청", body: `${p.name} · ${a.name}`, url: "/admin/approvals", tag: `appr-${r.id}` }, { except: a.id });
  return r.ok ? { ok: true, id: Number(r.id) } : { error: String(r.error), status: 400 };
}

/** 승인·거절·취소. 승인한 '상담 지우기'는 바로 지운다. 지급은 돈을 보낸 사람이 지급 기록을 남기면 끝난다. */
export async function decideApproval(a: Actor, id: number, decision: string, note: string): Promise<Out & { done?: boolean }> {
  const r = await orgRpc("oa_approval_decide", { p_actor: actorArg(a), p_id: id, p_decision: decision, p_note: note.slice(0, 300) });
  if (!r.ok) return { error: String(r.error), status: r.error === "NO_PERM" || r.error === "OWN_REQUEST" ? 403 : 400 };
  const requester = String(r.requestedBy ?? "");
  let done = false;
  if (decision === "approve" && r.kind === "lead.delete") {
    const lead = await getLead(String(r.target));
    if (lead) {
      await deleteLead(lead.id);
      await logLead(a, "lead.delete", lead, { area: lead.area, approval: id });
    }
    done = Boolean((await orgRpc("oa_approval_done", { p_actor: actorArg(a), p_id: id })).ok);
  }
  if (decision === "approve" && r.kind === "ptn.terms") {
    const pl = (r.payload ?? {}) as { partner?: string; kind?: string; settle?: Record<string, unknown> };
    if (pl.partner && pl.settle) {
      const saved = await partnerAdminRpc("pa_org_save", { p_org: { id: pl.partner, kind: pl.kind, settle: pl.settle } });
      if (saved.ok) done = Boolean((await orgRpc("oa_approval_done", { p_actor: actorArg(a), p_id: id })).ok);
    }
  }
  if (decision !== "cancel" && requester && requester !== "p-root") {
    const what = r.kind === "pay" ? "지급" : r.kind === "ptn.terms" ? "정산 조건 바꾸기" : "상담 지우기";
    const body = decision === "approve" ? (r.kind === "pay" ? "돈을 보낸 뒤 지급 기록을 남겨 주세요." : r.kind === "ptn.terms" ? (done ? "정산 조건을 바꿨어요." : "승인됐지만 저장하지 못했어요. 사장님께 알려 주세요.") : "상담을 지웠어요.") : note || "승인함에서 이유를 확인해 주세요.";
    await notifyPeople([requester], { title: `${what} ${decision === "approve" ? "승인됐어요" : "거절됐어요"}`, body, url: "/admin/approvals", tag: `appr-${id}` });
  }
  return { ok: true, done };
}

/** 지급 기록 전에: 사장님·지급 승인 권한자는 바로, 아니면 같은 업체·달·금액으로 승인된 요청이 있어야 한다 */
export async function payAllowed(a: Actor, partner: string, month: string, amount: number): Promise<{ ok: true; approval?: number } | { ok: false; error: string }> {
  if (canAt(a, APPROVE_PERM.pay, { company: DEFAULT_COMPANY, branch: null, team: null, owner: null })) return { ok: true };
  const r = await orgRpc("oa_approval_list", { p_actor: actorArg(a), p_filter: { kind: "pay", target: `${partner}:${month}`, open: true } });
  const ok = ((r.items as { id: number; status: string; amount: number | null }[]) ?? []).find((x) => x.status === "approved");
  if (!ok) return { ok: false, error: "NEED_APPROVAL" };
  if (Number(ok.amount) !== amount) return { ok: false, error: "AMOUNT_DIFF" };
  return { ok: true, approval: ok.id };
}
