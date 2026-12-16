import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor } from "@/lib/orgServer";

type Ctx = { params: Promise<{ kind: string; id: string }> };

const OPS = new Set(["pay.add", "pay.del", "cost.add", "cost.del", "wage.set", "done.save", "done.fix"]);
const ERR: Record<string, [string, number]> = {
  FORBIDDEN: ["이 기록은 권한이 있는 사람만 할 수 있어요.", 403],
  NOT_FOUND: ["찾을 수 없어요. 그사이 지워졌을 수 있어요.", 404],
  NOT_SIGNED: ["완료확인서는 서명이 끝난 계약서에만 써요.", 409],
  SUBCON: ["하도급계약서에서 붙은 비용은 계약서 앱 하도급 쪽에서 고쳐요.", 409],
  BAD_INPUT: ["입력한 내용을 확인해 주세요.", 400],
};

// 계약서 한 장에 받은 돈·비용·인건비·완료확인서 기록(계약서 앱 입금 관리·인건비·수익·완료확인서 카드와 같은 내용, docs_v8).
// 서명 끝난 계약서도 되고, 서명·계약 내용은 건드리지 않는다. 누가 무엇을 할 수 있는지는 DB가 계약서 앱 규칙대로 거른다.
export async function POST(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { kind, id } = await params;
  if (kind !== "c" || !/^[A-Za-z0-9_-]{1,40}$/.test(id)) return NextResponse.json({ error: ERR.NOT_FOUND[0] }, { status: 404 });
  let body: Record<string, unknown> = {};
  try { body = (await req.json()) as Record<string, unknown>; } catch { /* 빈 본문 */ }
  const op = String(body.op ?? "");
  const arg = body.arg;
  if (!OPS.has(op) || !arg || typeof arg !== "object" || Array.isArray(arg)) return NextResponse.json({ error: ERR.BAD_INPUT[0] }, { status: 400 });
  const r = await orgRpc("oa_doc_contract_act", { p_actor: actorArg(a), p_id: id, p_op: op, p_arg: arg });
  if (r.error) {
    const [m, s] = ERR[String(r.error)] ?? ["저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.", 503];
    return NextResponse.json({ error: m, code: r.error }, { status: s });
  }
  return NextResponse.json({ ok: true, updated: r.updated, reset: r.reset });
}
