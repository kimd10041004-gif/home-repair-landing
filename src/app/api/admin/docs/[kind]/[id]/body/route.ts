import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor } from "@/lib/orgServer";

type Ctx = { params: Promise<{ kind: string; id: string }> };

// 계약서 본문 보기(계약서 앱과 같은 조항·별지를 만들 자료). 사장님·실장만.
export async function GET(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { kind, id } = await params;
  if (kind !== "c" || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return NextResponse.json({ error: "계약서를 찾을 수 없어요." }, { status: 404 });
  const r = await orgRpc("oa_doc_contract_body", { p_actor: actorArg(a), p_id: id });
  if (r.error === "FORBIDDEN") return NextResponse.json({ error: "계약서 본문은 사장님·실장만 볼 수 있어요." }, { status: 403 });
  if (r.error === "NOT_FOUND") return NextResponse.json({ error: "계약서를 찾을 수 없어요." }, { status: 404 });
  if (r.error) return NextResponse.json({ error: "계약서 앱 자료를 불러오지 못했어요. 잠시 뒤 다시 해 주세요." }, { status: 503 });
  return NextResponse.json({ ok: true, data: r.data, settings: r.settings }, { headers: { "Cache-Control": "no-store" } });
}
