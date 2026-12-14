import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor, orgJson, readBody } from "@/lib/orgServer";

// 역할 만들기·고치기·끄기. 누가 어떤 역할을 고칠 수 있는지는 DB가 확인한다.
export async function POST(req: NextRequest) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const b = await readBody(req);
  if (!b) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  const role = { id: b.id ?? "", company: b.company ?? "", name: b.name ?? "", about: b.about ?? "", perms: b.perms ?? {}, status: b.status ?? "active", side: b.side ?? "inside" };
  return orgJson(await orgRpc("oa_role_save", { p_actor: actorArg(a), p_role: role }));
}
