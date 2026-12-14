import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor } from "@/lib/orgServer";

type Ctx = { params: Promise<{ kind: string; id: string }> };

const badKind = (kind: string, id: string) => (kind !== "c" && kind !== "q") || !/^[A-Za-z0-9_-]{1,40}$/.test(id);
const notFound = () => NextResponse.json({ error: "찾을 수 없어요. 지워졌거나 볼 권한이 없을 수 있어요." }, { status: 404 });

// 계약서(c)·견적서(q) 한 장(읽기). 볼 수 없으면 없는 것처럼 404
export async function GET(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { kind, id } = await params;
  if (badKind(kind, id)) return notFound();
  const r = await orgRpc(kind === "c" ? "oa_doc_contract" : "oa_doc_quote", { p_actor: actorArg(a), p_id: id });
  if (r.error === "NOT_FOUND") return notFound();
  if (r.error) return NextResponse.json({ error: "계약서 앱 자료를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요." }, { status: 503 });
  return NextResponse.json(r);
}

const SAVE_ERR: Record<string, [string, number]> = {
  FORBIDDEN: ["고칠 권한이 없어요.", 403],
  NOT_FOUND: ["찾을 수 없어요. 지워졌거나 볼 권한이 없을 수 있어요.", 404],
  SIGNED: ["서명이 끝난 계약서는 여기서 고치지 않아요. 바뀐 내용은 계약서 앱의 변경 계약으로 받아요.", 409],
  BAD_INPUT: ["입력한 내용을 확인해 주세요.", 400],
};

// 저장: id가 new면 새로 만들기. 견적서는 {quote}, 계약서는 {data}. 누가 무엇을 바꿀 수 있는지는 DB(oa_doc_*_save)가 계약서 앱 규칙대로 거른다.
export async function PUT(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { kind, id } = await params;
  if (badKind(kind, id)) return notFound();
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    /* 빈 본문 */
  }
  const val = kind === "q" ? body.quote : body.data;
  if (!val || typeof val !== "object" || Array.isArray(val)) return NextResponse.json({ error: SAVE_ERR.BAD_INPUT[0] }, { status: 400 });
  const r = await orgRpc(kind === "q" ? "oa_doc_quote_save" : "oa_doc_contract_save", { p_actor: actorArg(a), p_id: id === "new" ? "" : id, [kind === "q" ? "p_quote" : "p_data"]: val });
  if (r.error) {
    const [text, status] = SAVE_ERR[String(r.error)] ?? ["저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.", 503];
    return NextResponse.json({ error: text, code: r.error }, { status });
  }
  return NextResponse.json(r);
}
