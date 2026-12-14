import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor } from "@/lib/orgServer";
import type { Person } from "@/lib/orgShared";

// 담당자 고르기용 이름 목록. 직원을 볼 권한이 없으면 자기 자신만.
export async function GET(req: NextRequest) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const r = await orgRpc("oa_org", { p_actor: actorArg(a) });
  if (r.error) return NextResponse.json({ me: a.id, people: [{ id: a.id, name: a.name }] });
  const people = ((r.people as Person[]) ?? []).filter((p) => p.status === "active").map((p) => ({ id: p.id, name: p.name, roles: p.members.map((m) => m.role) }));
  const teams = ((r.teams as { id: string; name: string; status: string; company_id: string; branch_id: string | null }[]) ?? []).filter((t) => t.status === "active").map((t) => ({ id: t.id, name: t.name, company: t.company_id, branch: t.branch_id }));
  return NextResponse.json({ me: a.id, people, teams });
}
