import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor } from "@/lib/orgServer";

type Ctx = { params: Promise<{ kind: string; id: string }> };

// 계약서(c)·견적서(q) 한 장(읽기만). 볼 수 없으면 없는 것처럼 404
export async function GET(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { kind, id } = await params;
  if ((kind !== "c" && kind !== "q") || !/^[A-Za-z0-9_-]{1,40}$/.test(id)) return NextResponse.json({ error: "찾을 수 없어요." }, { status: 404 });
  const r = await orgRpc(kind === "c" ? "oa_doc_contract" : "oa_doc_quote", { p_actor: actorArg(a), p_id: id });
  if (r.error === "NOT_FOUND") return NextResponse.json({ error: "찾을 수 없어요. 지워졌거나 볼 권한이 없을 수 있어요." }, { status: 404 });
  if (r.error) return NextResponse.json({ error: "계약서 앱 자료를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요." }, { status: 503 });
  return NextResponse.json(r);
}
