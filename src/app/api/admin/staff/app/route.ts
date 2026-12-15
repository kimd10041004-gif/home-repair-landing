import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor, orgJson, readBody } from "@/lib/orgServer";

// 계약서 앱 인원표(팀장 이름)와 직원 계정 연결 상태. POST {action:"auto"} = 이름이 같은 사람 한 번에 연결
export async function GET(req: NextRequest) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  return orgJson(await orgRpc("oa_app_roster", { p_actor: actorArg(a) }));
}

export async function POST(req: NextRequest) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const b = await readBody(req);
  if (!b || b.action !== "auto") return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  return orgJson(await orgRpc("oa_app_link_auto", { p_actor: actorArg(a) }));
}
