import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor } from "@/lib/orgServer";
import { listFieldLogs } from "@/lib/fieldLog";
import { canSeeSite } from "@/lib/siteAccess";
import { canAt, DEFAULT_BRANCH, DEFAULT_COMPANY } from "@/lib/orgShared";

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
  if (kind === "c") {
    // 이 계약서로 만든 현장 일지(같은 계약 번호)와, 없으면 만들 수 있는지
    const no = String(((r.data ?? {}) as { no?: unknown }).no ?? "");
    const site = no ? await listFieldLogs().then((all) => all.find((l) => l.contractNo === no)).catch(() => undefined) : undefined;
    return NextResponse.json({ ...r, site: site && canSeeSite(a, site) ? { id: site.id, title: site.title, status: site.status } : null,
      canMakeSite: canAt(a, "site.edit", { company: DEFAULT_COMPANY, branch: DEFAULT_BRANCH, team: null }) });
  }
  return NextResponse.json(r);
}

const SAVE_ERR: Record<string, [string, number]> = {
  FORBIDDEN: ["고칠 권한이 없어요.", 403],
  NOT_FOUND: ["찾을 수 없어요. 지워졌거나 볼 권한이 없을 수 있어요.", 404],
  SIGNED: ["서명이 끝난 계약서는 여기서 고치지 않아요. 바뀐 내용은 계약서 앱의 변경 계약으로 받아요.", 409],
  BAD_INPUT: ["입력한 내용을 확인해 주세요.", 400],
  CHANGED: ["이 화면을 연 뒤 계약서 앱이나 다른 사람이 먼저 고쳤어요. 덮어쓰지 않으려고 저장하지 않았어요.", 409],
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
  // ver: 화면을 열 때 받은 updated. 그사이 다른 곳에서 고쳤으면 DB가 CHANGED로 막는다(docs_v6)
  const ver = typeof body.ver === "number" && Number.isFinite(body.ver) && id !== "new" ? Math.trunc(body.ver) : undefined;
  const r = await orgRpc(kind === "q" ? "oa_doc_quote_save" : "oa_doc_contract_save", { p_actor: actorArg(a), p_id: id === "new" ? "" : id, [kind === "q" ? "p_quote" : "p_data"]: val, ...(ver !== undefined ? { p_ver: ver } : {}) });
  if (r.error) {
    const [text, status] = SAVE_ERR[String(r.error)] ?? ["저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.", 503];
    return NextResponse.json({ error: text, code: r.error }, { status });
  }
  // 견적서로 새 계약서를 만들었으면, 견적서에서 고른 업체로 계약서를 잇는다(업체 일감 → 월 정산). 실패해도 계약서 저장은 그대로
  const qid = kind === "c" && id === "new" ? (val as Record<string, unknown>).quoteId : undefined;
  if (typeof qid === "string" && /^[A-Za-z0-9_-]{4,40}$/.test(qid) && typeof r.id === "string") {
    const l = await orgRpc("oa_doc_ptn_link_auto", { p_actor: actorArg(a), p_cid: r.id, p_qid: qid }).catch(() => null);
    const pt = l && !l.error && l.linked === true ? (l.partner as { id?: string; name?: string } | undefined) : undefined;
    if (pt?.name) return NextResponse.json({ ...r, partnerLinked: { id: pt.id, name: pt.name } });
  }
  return NextResponse.json(r);
}

// 견적서 지우기(견적서 도구 견적 목록의 '삭제'). 지운 견적서는 DB 보관함(doc_trash)에 통째로 남는다(docs_v7)
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { kind, id } = await params;
  if (kind !== "q" || badKind(kind, id)) return notFound();
  const r = await orgRpc("oa_doc_quote_delete", { p_actor: actorArg(a), p_id: id });
  if (r.error) {
    const [text, status] = SAVE_ERR[String(r.error)] ?? ["지우지 못했어요. 잠시 뒤 다시 눌러 주세요.", 503];
    return NextResponse.json({ error: text, code: r.error }, { status });
  }
  return NextResponse.json({ ok: true });
}
