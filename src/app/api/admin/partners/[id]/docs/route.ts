import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor, orgJson } from "@/lib/orgServer";

// 업체 상세 '이 업체 계약서': 이 업체와 이은 계약서(최근 50건). 주소 권한 ptn.view(middleware), DB가 다시 확인(db/docs_v4.sql)
type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{4,40}$/.test(id)) return NextResponse.json({ error: "찾을 수 없어요." }, { status: 404 });
  return orgJson(await orgRpc("oa_ptn_doc_jobs", { p_actor: actorArg(a), p_partner: id }));
}
