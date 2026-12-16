import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor } from "@/lib/orgServer";

type Ctx = { params: Promise<{ kind: string; id: string }> };
const ERR: Record<string, [string, number]> = {
  NOT_READY: ["이 칸은 곧 열려요. 그동안은 계약서 앱에서 써 주세요.", 503],
  FORBIDDEN: ["서류·사진은 사장님·실장만 다뤄요.", 403],
  NOT_FOUND: ["찾을 수 없어요.", 404],
  BAD_INPUT: ["사진(JPG·PNG)이나 PDF, 10MB까지만 올릴 수 있어요.", 400],
  INCOMPLETE: ["다 올라가지 않았어요. 다시 올려 주세요.", 409],
  TOO_MANY: ["보관할 수 있는 서류 수가 가득 찼어요.", 409],
};
const ok = (kind: string, id: string) => kind === "c" && /^[A-Za-z0-9_-]{1,40}$/.test(id);
const OPS = new Set(["get", "begin", "chunk", "finish", "delete"]);

// 계약서 '서류·사진'(계약서 앱 op_doc_*와 같은 표·같은 암호화·512KB 조각, docs_v9). 손님에게는 보이지 않는다.
export async function GET(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { kind, id } = await params;
  if (!ok(kind, id)) return NextResponse.json({ error: ERR.NOT_FOUND[0] }, { status: 404 });
  const r = await orgRpc("oa_doc_file", { p_actor: actorArg(a), p_cid: id, p_op: "list", p_arg: {} });
  if (r.error) { const [m, s] = ERR[String(r.error)] ?? ["불러오지 못했어요.", 503]; return NextResponse.json({ error: m, code: r.error }, { status: s }); }
  return NextResponse.json({ ok: true, data: r.data ?? [] }, { headers: { "Cache-Control": "no-store" } });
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
  if (!OPS.has(op)) return NextResponse.json({ error: ERR.BAD_INPUT[0] }, { status: 400 });
  const r = await orgRpc("oa_doc_file", { p_actor: actorArg(a), p_cid: id, p_op: op, p_arg: arg });
  if (r.error) { const [m, s] = ERR[String(r.error)] ?? ["처리하지 못했어요. 잠시 뒤 다시 해 주세요.", 503]; return NextResponse.json({ error: m, code: r.error }, { status: s }); }
  return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
}
