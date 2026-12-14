import { after, NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor, orgJson, readBody } from "@/lib/orgServer";
import { notifyPeople } from "@/lib/push";

// 영업 연락할 곳 목록·추가. 누가 무엇을 보는지는 DB(sales.view 범위)가 거른다.
export async function GET(req: NextRequest) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  return orgJson(await orgRpc("oa_sales_list", { p_actor: actorArg(a), p_filter: {} }));
}

export async function POST(req: NextRequest) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const b = await readBody(req);
  if (!b) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  delete b.id;
  const r = await orgRpc("oa_sales_save", { p_actor: actorArg(a), p_data: b });
  const owner = (r.item as { owner?: string } | undefined)?.owner;
  if (r.ok && owner && owner !== a.id && owner !== "p-root") after(() => notifyPeople([owner], { title: "영업 연락할 곳을 맡았어요", body: String(b.name ?? ""), url: `/admin/sales/${r.id}`, tag: `sales-${r.id}` }));
  return orgJson(r, r.ok ? 201 : 200);
}
