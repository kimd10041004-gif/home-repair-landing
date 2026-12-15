// 알림 보낼 사람 고르기(서버 전용): 그 일을 볼 권한이 있는 직원에게만 보낸다. 사장님 기기는 따로(notifyOwner).
import { orgRpc } from "./orgApi";
import { canAt, type Actor, type Ctx, type MemberSnap, type Perms } from "./orgShared";
import { notifyOwner, notifyPeople, type PushMessage } from "./push";

type Row = { id: string; name: string; m: MemberSnap[]; r: Record<string, Perms> };

/** 활동 중인 직원들(사장님 빼고)을 권한 확인용 Actor로. DB에 못 닿으면 빈 목록(알림만 빠진다). */
export async function staffActors(): Promise<Actor[]> {
  const r = await orgRpc("oa_people_perms", {}, 5000);
  if (!r.ok || !Array.isArray(r.people)) return [];
  return (r.people as Row[]).map((p) => ({ root: false as const, id: p.id, name: p.name, m: p.m, r: p.r }));
}

/** 그 일(ctx)에 대해 perm이 있는 직원 id */
export async function whoCan(perm: string, ctx: Ctx, except?: string | null): Promise<string[]> {
  return (await staffActors()).filter((a) => a.id !== except && canAt(a, perm, ctx)).map((a) => a.id);
}

/** 사장님 + 그 일을 볼 수 있는 직원에게. 어떤 실패도 밖으로 던지지 않는다. */
export async function notifyWho(perm: string, ctx: Ctx, msg: PushMessage, opts: { owner?: boolean; except?: string | null } = {}): Promise<void> {
  try {
    const ids = await whoCan(perm, ctx, opts.except);
    await Promise.all([opts.owner === false ? null : notifyOwner(msg), notifyPeople(ids, msg)]);
  } catch (error) {
    console.error("[notify] failed", error);
  }
}
