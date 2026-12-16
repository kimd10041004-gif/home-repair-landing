import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor } from "@/lib/orgServer";

type Ctx = { params: Promise<{ kind: string; id: string }> };
const ERR: Record<string, [string, number]> = {
  NOT_READY: ["이 칸은 곧 열려요. 그동안은 계약서 앱에서 써 주세요.", 503],
  FORBIDDEN: ["사장님·실장·담당 팀장만 올려요.", 403],
  NOT_FOUND: ["계약서를 찾을 수 없어요.", 404],
  NOT_SIGNED: ["서명이 끝난 계약만 보낼 수 있어요.", 409],
  EMPTY: ["손님께 보일 말을 적어 주세요.", 400],
  BAD_INPUT: ["입력한 내용을 확인해 주세요.", 400],
};
const ok = (kind: string, id: string) => kind === "c" && /^[A-Za-z0-9_-]{1,40}$/.test(id);

// 고객 진행 상황(계약서 앱 op_prog_*와 같은 표·같은 손님 화면 /p/, docs_v9)
export async function GET(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { kind, id } = await params;
  if (!ok(kind, id)) return NextResponse.json({ error: ERR.NOT_FOUND[0] }, { status: 404 });
  const r = await orgRpc("oa_doc_prog", { p_actor: actorArg(a), p_cid: id, p_op: "get", p_arg: {} });
  if (r.error) { const [m, s] = ERR[String(r.error)] ?? ["불러오지 못했어요.", 503]; return NextResponse.json({ error: m }, { status: s }); }
  return NextResponse.json({ ok: true, data: r.data });
}
export async function POST(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { kind, id } = await params;
  if (!ok(kind, id)) return NextResponse.json({ error: ERR.NOT_FOUND[0] }, { status: 404 });
  let body: Record<string, unknown> = {};
  try { body = (await req.json()) as Record<string, unknown>; } catch { /* 빈 본문 */ }
  const op = String(body.op ?? "");
  const arg = body.arg && typeof body.arg === "object" && !Array.isArray(body.arg) ? body.arg : {};
  if (!["link", "revoke", "post", "delete"].includes(op)) return NextResponse.json({ error: ERR.BAD_INPUT[0] }, { status: 400 });
  const r = await orgRpc("oa_doc_prog", { p_actor: actorArg(a), p_cid: id, p_op: op, p_arg: arg });
  if (r.error) { const [m, s] = ERR[String(r.error)] ?? ["처리하지 못했어요. 잠시 뒤 다시 눌러 주세요.", 503]; return NextResponse.json({ error: m, code: r.error }, { status: s }); }
  return NextResponse.json(r);
}
