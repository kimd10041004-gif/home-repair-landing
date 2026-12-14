import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor } from "@/lib/orgServer";

type Ctx = { params: Promise<{ kind: string; id: string }> };

// 견적서 대표 승인 켜기·끄기(사장님만, 사장님 서명이 계약서 앱 설정에 있어야)
export async function POST(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { kind, id } = await params;
  if (kind !== "q" || !/^[A-Za-z0-9_-]{1,40}$/.test(id)) return NextResponse.json({ error: "찾을 수 없어요." }, { status: 404 });
  let on = false;
  try {
    on = Boolean(((await req.json()) as { on?: unknown }).on);
  } catch {
    /* 빈 본문 */
  }
  const r = await orgRpc("oa_doc_quote_approve", { p_actor: actorArg(a), p_id: id, p_on: on });
  if (r.error === "NO_SIG") return NextResponse.json({ error: "사장님 서명이 아직 없어요. 계약서 앱 설정에서 서명을 한 번 그려 두면 승인할 수 있어요.", code: "NO_SIG" }, { status: 409 });
  if (r.error === "FORBIDDEN") return NextResponse.json({ error: "대표 승인은 사장님만 할 수 있어요." }, { status: 403 });
  if (r.error === "NOT_FOUND") return NextResponse.json({ error: "찾을 수 없어요." }, { status: 404 });
  if (r.error) return NextResponse.json({ error: "승인하지 못했어요. 잠시 뒤 다시 눌러 주세요." }, { status: 503 });
  return NextResponse.json(r);
}
