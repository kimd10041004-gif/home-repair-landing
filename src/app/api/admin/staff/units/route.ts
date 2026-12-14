import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor, orgJson, readBody } from "@/lib/orgServer";

// 회사·지점·팀 만들기·고치기·켜고 끄기
export async function POST(req: NextRequest) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const b = await readBody(req);
  if (!b || !["company", "branch", "team"].includes(String(b.kind))) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  const d = (b.data && typeof b.data === "object" ? b.data : {}) as Record<string, unknown>;
  const data = { id: d.id ?? "", name: d.name ?? "", status: d.status ?? "active", company: d.company ?? "", branch: d.branch ?? "", type: d.type ?? "", region: d.region ?? "" };
  return orgJson(await orgRpc("oa_unit_save", { p_actor: actorArg(a), p_kind: b.kind, p_data: data }));
}
