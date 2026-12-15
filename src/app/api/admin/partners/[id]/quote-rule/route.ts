import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor, orgJson, readBody } from "@/lib/orgServer";
import { cleanRule } from "@/lib/partnerQuote";

// 업체 하나의 견적 기준(업체마다 다른 단가·할인·진입비 등). 기본 단가표는 바꾸지 않는다.
// 주소 권한: 보기 ptn.view, 고치기 ptn.edit (middleware routePerm). DB가 다시 확인한다(db/docs_v3.sql).
type Ctx = { params: Promise<{ id: string }> };
const ID_RE = /^[A-Za-z0-9_-]{4,40}$/;

export async function GET(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { id } = await params;
  if (!ID_RE.test(id)) return NextResponse.json({ error: "찾을 수 없어요." }, { status: 404 });
  const r = await orgRpc("oa_ptn_qrule_get", { p_actor: actorArg(a), p_partner: id });
  return r.error === "NOT_FOUND" ? NextResponse.json({ error: "업체를 찾을 수 없어요." }, { status: 404 }) : orgJson(r);
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { id } = await params;
  const b = await readBody(req);
  if (!ID_RE.test(id) || !b) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  const c = cleanRule(b.rule);
  if (!c.ok) return NextResponse.json({ error: c.error }, { status: 400 });
  const r = await orgRpc("oa_ptn_qrule_save", { p_actor: actorArg(a), p_partner: id, p_rule: c.rule });
  return r.error === "NOT_FOUND" ? NextResponse.json({ error: "업체를 찾을 수 없어요." }, { status: 404 }) : orgJson(r);
}
