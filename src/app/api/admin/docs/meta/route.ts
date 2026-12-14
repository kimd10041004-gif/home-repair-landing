import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor, orgJson } from "@/lib/orgServer";

// 견적서·계약서 쓰기 화면에 필요한 것: 고칠 수 있는지, 기본 조건, 계약 항목 묶음, 작업자 이름, 지난 견적에 자주 쓴 항목
export async function GET(req: NextRequest) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  return orgJson(await orgRpc("oa_doc_meta", { p_actor: actorArg(a) }));
}
