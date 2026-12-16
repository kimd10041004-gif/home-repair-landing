import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor, orgJson } from "@/lib/orgServer";

// 공급자 정보(견적서 도구 8번 칸: 상호·대표자·사업자등록번호·연락처·사업장 주소·카카오톡·직인). 계약서와 같은 사장님 설정에 있다(docs_v7)
export async function GET(req: NextRequest) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  return orgJson(await orgRpc("oa_doc_biz", { p_actor: actorArg(a) }));
}

const ERR: Record<string, [string, number]> = {
  FORBIDDEN: ["공급자 정보는 대표만 고칠 수 있어요.", 403],
  BAD_STAMP: ["직인 사진을 읽지 못했어요. JPG나 PNG 사진으로 다시 올려 주세요.", 400],
  BAD_INPUT: ["입력한 내용을 확인해 주세요. 한 칸에 120자까지예요.", 400],
};
const KEYS = ["name", "rep", "bizno", "phone", "addr", "kakao", "stamp"];

export async function PUT(req: NextRequest) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  let body: Record<string, unknown> = {};
  try { body = (await req.json()) as Record<string, unknown>; } catch { /* 빈 본문 */ }
  const biz: Record<string, string> = {};
  for (const k of KEYS) if (typeof body[k] === "string") biz[k] = body[k] as string;
  const r = await orgRpc("oa_doc_biz_save", { p_actor: actorArg(a), p_biz: biz });
  if (r.error) {
    const [text, status] = ERR[String(r.error)] ?? ["저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.", 503];
    return NextResponse.json({ error: text, code: r.error }, { status });
  }
  return NextResponse.json({ ok: true });
}
