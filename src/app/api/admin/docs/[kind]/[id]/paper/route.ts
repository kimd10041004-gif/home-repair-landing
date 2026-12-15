import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor } from "@/lib/orgServer";

type Ctx = { params: Promise<{ kind: string; id: string }> };

// 손님께 보내는 견적서 그림 자료(견적 내용·대표 승인 서명·공급자 정보·도장). 견적서를 볼 수 있는 사람만.
export async function GET(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { kind, id } = await params;
  if (kind !== "q" || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return NextResponse.json({ error: "견적서를 찾을 수 없어요." }, { status: 404 });
  const r = await orgRpc("oa_doc_quote_paper", { p_actor: actorArg(a), p_id: id });
  if (r.error === "NOT_FOUND" || r.error === "FORBIDDEN") return NextResponse.json({ error: "견적서를 찾을 수 없어요." }, { status: 404 });
  if (r.error) return NextResponse.json({ error: "견적서 자료를 불러오지 못했어요. 잠시 뒤 다시 해 주세요." }, { status: 503 });
  return NextResponse.json({ ok: true, quote: r.quote, biz: r.biz }, { headers: { "Cache-Control": "no-store" } });
}
