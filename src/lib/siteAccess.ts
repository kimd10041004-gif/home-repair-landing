// 현장 일지 권한: 회사·지점·팀 기준. 서버 전용. (현장 일지는 Blob에 있어 DB가 거를 수 없다)
import { NextRequest, NextResponse } from "next/server";
import type { FieldMeta } from "./fieldLog";
import { getFieldLog } from "./fieldLog";
import { actorOf } from "./actor";
import { canAt, DEFAULT_BRANCH, DEFAULT_COMPANY, type Actor, type Ctx } from "./orgShared";

export const siteCtx = (m: Pick<FieldMeta, "company" | "branch" | "team">): Ctx => ({
  company: m.company ?? DEFAULT_COMPANY,
  branch: m.branch ?? DEFAULT_BRANCH,
  team: m.team ?? null,
  owner: null,
});

export const canSeeSite = (a: Actor, m: Pick<FieldMeta, "company" | "branch" | "team">) => canAt(a, "site.view", siteCtx(m));
export const canEditSite = (a: Actor, m: Pick<FieldMeta, "company" | "branch" | "team">) => canAt(a, "site.edit", siteCtx(m));
/** 팀을 정하거나 바꾸려면 팀 범위보다 넓게 고칠 수 있어야 한다 */
export const canSetTeam = (a: Actor, m: Pick<FieldMeta, "company" | "branch">) => canAt(a, "site.edit", { ...siteCtx({ ...m, team: undefined }), team: null });

/** 현장 하나에 대한 요청: 볼 수 없으면 404, 고칠 수 없으면 403 */
export async function guardSite(req: NextRequest, id: string, need: "view" | "edit"): Promise<{ actor: Actor } | NextResponse> {
  const a = await actorOf(req);
  if (!a) return NextResponse.json({ error: "다시 로그인해 주세요." }, { status: 401 });
  if (a.root) return { actor: a };
  const log = await getFieldLog(id);
  if (!log || !canSeeSite(a, log)) return NextResponse.json({ error: "현장을 찾을 수 없습니다." }, { status: 404 });
  if (need === "edit" && !canEditSite(a, log)) return NextResponse.json({ error: "이 현장을 고칠 권한이 없어요." }, { status: 403 });
  return { actor: a };
}

/** 손님 연락처 권한이 없으면 현장의 고객 이름을 가린다 */
export function maskSite<T extends Pick<FieldMeta, "company" | "branch" | "team" | "customer">>(a: Actor, m: T): T {
  if (canAt(a, "cust.pii", siteCtx(m))) return m;
  const c = m.customer.replace(/\s*고객님$/, "");
  return { ...m, customer: c ? `${c[0]}** 고객님` : "" };
}
