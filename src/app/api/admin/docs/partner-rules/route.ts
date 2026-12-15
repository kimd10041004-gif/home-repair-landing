import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor, orgJson } from "@/lib/orgServer";

// 견적서 쓰기 화면: 견적 기준이 정해진 업체(이름·종류·기준만). 견적을 쓸 수 없는 사람은 빈 목록(DB가 거른다).
export async function GET(req: NextRequest) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  return orgJson(await orgRpc("oa_doc_ptn_rules", { p_actor: actorArg(a) }));
}
