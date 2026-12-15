// 상담(접수함) 권한: 누가 어떤 상담을 보고, 고치고, 맡길 수 있는지. 서버 전용.
// 상담은 Blob에 있어서 DB가 거를 수 없으므로 여기서 orgShared 규칙(DB와 같은 규칙)으로 거른다.
import type { Lead } from "./leadShared";
import { canAt, DEFAULT_BRANCH, DEFAULT_COMPANY, maskName, maskPhone, scopeRank, type Actor, type Ctx } from "./orgShared";
import { listLeads, updateLeadState } from "./leads";
import { orgRpc } from "./orgApi";
import { actorArg } from "./actor";
import { notifyPeople } from "./push";

export const leadCtx = (l: Pick<Lead, "company" | "branch" | "assignee">): Ctx => ({
  company: l.company ?? DEFAULT_COMPANY,
  branch: l.branch ?? DEFAULT_BRANCH,
  team: null,
  owner: l.assignee || null,
});

/**
 * 볼 수 있는지: 맡은 사람 기준 범위 안이거나, '맡은 것만' 권한이라도 내가 직접 넣은(가져온) 상담이면 진행 상황은 본다.
 * 넣은 사람이 보는 것은 보기만이다. 고치기·연락처는 맡은 사람 기준(canEditLead·maskLead) 그대로.
 */
export const canSeeLead = (a: Actor, l: Lead) => canAt(a, "inq.view", leadCtx(l)) || isMyLead(a, l);
/** 내가 직접 넣은 상담(맡은 사람이 바뀌었어도) */
export const isMyLead = (a: Actor, l: Pick<Lead, "by" | "company" | "branch">) =>
  !a.root && Boolean(l.by) && l.by === a.id && canAt(a, "inq.view", { ...leadCtx({ ...l, assignee: undefined }), owner: l.by ?? null });
export const canEditLead = (a: Actor, l: Lead) => canAt(a, "inq.edit", leadCtx(l));

/** 다른 사람에게 맡기거나 맡긴 것을 바꾸려면: 그 상담을 '맡은 것만'보다 넓게 고칠 수 있어야 한다 */
export function canAssignLead(a: Actor, l: Lead): boolean {
  if (a.root) return true;
  const c = leadCtx(l);
  return a.m.some((m) => {
    const s = a.r[m.r]?.["inq.edit"];
    if (scopeRank(s) < 2) return false;
    return canAt({ ...a, m: [m] }, "inq.edit", { ...c, owner: null });
  });
}

/** 손님 연락처를 볼 수 있는지. 없으면 이름·전화를 가린다. */
export const canSeePii = (a: Actor, l: Lead) => canAt(a, "cust.pii", leadCtx(l));

export function maskLead<T extends Lead>(a: Actor, l: T): T {
  if (canSeePii(a, l)) return l;
  return { ...l, name: maskName(l.name), phone: maskPhone(l.phone), piiHidden: true };
}

export async function visibleLeads(a: Actor): Promise<Lead[]> {
  const all = await listLeads();
  return all.filter((l) => canSeeLead(a, l)).map((l) => maskLead(a, l));
}

/** 기록 남기기. 실패해도 일은 막지 않는다(기록 실패는 서버 로그로). */
export async function logLead(a: Actor, action: "lead.view" | "lead.assign" | "lead.handover" | "lead.delete", l: Pick<Lead, "id" | "company">, detail: Record<string, unknown> = {}) {
  const r = await orgRpc("oa_log_add", { p_actor: actorArg(a), p_company: l.company ?? DEFAULT_COMPANY, p_action: action, p_type: "lead", p_id: l.id, p_detail: detail }, 4000);
  if (r.error) console.error("[leadAccess] log failed", action, r.error);
}

/** 한 사람이 맡은 상담을 다른 사람에게 한 번에 넘긴다(그만둘 때·휴가). 넘길 권한이 있는 상담만. */
export async function handoverLeads(a: Actor, from: string, to: string): Promise<{ moved?: number; skipped?: number; error?: string; status?: number }> {
  // 받는 사람이 직원 목록에서 보이는 사람인지 확인(다른 회사 사람에게 넘기지 않게)
  const org = await orgRpc("oa_org", { p_actor: actorArg(a) });
  if (org.error) return { error: "직원을 볼 권한이 없어요.", status: 403 };
  const people = (org.people as { id: string; status: string }[]) ?? [];
  if (!people.some((p) => p.id === to && p.status === "active")) return { error: "넘겨받을 사람을 다시 골라 주세요.", status: 400 };
  const all = await listLeads();
  const mine = all.filter((l) => l.assignee === from);
  let moved = 0;
  for (const l of mine) {
    if (!canAssignLead(a, l)) continue;
    await updateLeadState(l.id, { assignee: to });
    await logLead(a, "lead.handover", l, { from, to });
    moved++;
  }
  if (moved && to !== "p-root") await notifyPeople([to], { title: `상담 ${moved}건을 넘겨받았어요`, body: "맡은 상담 목록에서 확인해 주세요.", url: "/admin/leads?who=me", tag: "handover" });
  return { moved, skipped: mine.length - moved };
}
