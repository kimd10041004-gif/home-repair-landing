import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor, orgJson } from "@/lib/orgServer";

// 계약·견적 목록(읽기만). 누가 무엇을 보는지는 DB(oa_doc_list)가 계약서 앱 규칙대로 거른다.
export async function GET(req: NextRequest) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  return orgJson(await orgRpc("oa_doc_list", { p_actor: actorArg(a) }));
}
