import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor, orgJson } from "@/lib/orgServer";

// 업체 월 정산 '이 달 일감': 그 달 정산에 들어가는 줄(계약서·일정). 주소 권한 ptn.view(middleware), DB가 다시 확인(db/docs_v4.sql)
type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { id } = await params;
  const m = req.nextUrl.searchParams.get("m") ?? "";
  if (!/^[A-Za-z0-9_-]{4,40}$/.test(id) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) return NextResponse.json({ error: "찾을 수 없어요." }, { status: 404 });
  return orgJson(await orgRpc("oa_ptn_month_lines", { p_actor: actorArg(a), p_partner: id, p_month: m }));
}
