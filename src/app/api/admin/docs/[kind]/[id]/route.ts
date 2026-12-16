import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor } from "@/lib/orgServer";
import { listFieldLogs } from "@/lib/fieldLog";
import { canSeeSite } from "@/lib/siteAccess";
import { canAt, DEFAULT_BRANCH, DEFAULT_COMPANY } from "@/lib/orgShared";
import { doneHash } from "@/lib/contractHash";

type Ctx = { params: Promise<{ kind: string; id: string }> };

const badKind = (kind: string, id: string) => (kind !== "c" && kind !== "q") || !/^[A-Za-z0-9_-]{1,40}$/.test(id);
const notFound = () => NextResponse.json({ error: "찾을 수 없어요. 지워졌거나 볼 권한이 없을 수 있어요." }, { status: 404 });

// 계약서(c)·견적서(q) 한 장(읽기). 볼 수 없으면 없는 것처럼 404
export async function GET(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { kind, id } = await params;
  if (badKind(kind, id)) return notFound();
  let r = await orgRpc(kind === "c" ? "oa_doc_contract" : "oa_doc_quote", { p_actor: actorArg(a), p_id: id });
  if (r.error === "NOT_FOUND") return notFound();
  if (r.error) return NextResponse.json({ error: "계약서 앱 자료를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요." }, { status: 503 });
  if (kind === "c") {
    // 완료확인서: 링크로 들어온 손님 서명을 붙인다(계약서 앱 loadDS와 같이, 지금 내용의 확인코드가 서명한 링크의 코드와 같을 때만)
    let x = await orgRpc("oa_doc_contract_extra", { p_actor: actorArg(a), p_id: id }).catch(() => ({ error: "x" }) as Record<string, unknown>);
    const pend = Array.isArray(x.pendingApply) ? (x.pendingApply as { token: string; hash: string }[]) : [];
    if (pend.length && r.data && typeof r.data === "object") {
      const h = doneHash(r.data as Record<string, unknown>);
      const hit = pend.find((p) => p.hash === h);
      if (hit) {
        const ap = await orgRpc("oa_doc_contract_dsign_apply", { p_actor: actorArg(a), p_id: id, p_token: hit.token, p_hash: h }).catch(() => null);
        if (ap && ap.applied === true) {
          const r2 = await orgRpc("oa_doc_contract", { p_actor: actorArg(a), p_id: id });
          if (!r2.error) r = r2;
          x = await orgRpc("oa_doc_contract_extra", { p_actor: actorArg(a), p_id: id }).catch(() => ({ error: "x" }) as Record<string, unknown>);
        }
      }
    }
    // 서명 그림·토큰은 보내지 않고 있는지만
    const extra = x.error ? null : { doneSig: x.doneSig === true, doneSsig: x.doneSsig === true, supSig: x.supSig === true, files: Number(x.files ?? 0), wages: Array.isArray(x.wages) ? x.wages : [],
      // 링크로 서명했지만 그 뒤 완료확인서 내용이 바뀐 것(계약서 앱: '링크를 다시 보내 주세요')
      unmatched: Array.isArray(x.pendingApply) && x.pendingApply.length > 0 };
    // 이 계약서로 만든 현장 일지(같은 계약 번호)와, 없으면 만들 수 있는지
    const no = String(((r.data ?? {}) as { no?: unknown }).no ?? "");
    const site = no ? await listFieldLogs().then((all) => all.find((l) => l.contractNo === no)).catch(() => undefined) : undefined;
    return NextResponse.json({ ...r, extra, site: site && canSeeSite(a, site) ? { id: site.id, title: site.title, status: site.status } : null,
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
  if (badKind(kind, id)) return notFound();
  // 계약서는 서명 전·사진 없는 것만(docs_v8). 지운 문서는 DB 보관함(doc_trash)에 남는다
  const r = await orgRpc(kind === "q" ? "oa_doc_quote_delete" : "oa_doc_contract_delete", { p_actor: actorArg(a), p_id: id });
  if (r.error === "SIGNED") return NextResponse.json({ error: "서명이 끝난 계약서는 지우지 않아요. 계약을 없던 일로 하려면 계약서 앱에서 해 주세요.", code: r.error }, { status: 409 });
  if (r.error === "HAS_FILES") return NextResponse.json({ error: "사진·서류가 붙어 있어 지우지 않았어요. 지우면 사진도 함께 사라져요. 꼭 지워야 하면 계약서 앱에서 해 주세요.", code: r.error }, { status: 409 });
  if (r.error) {
    const [text, status] = SAVE_ERR[String(r.error)] ?? ["지우지 못했어요. 잠시 뒤 다시 눌러 주세요.", 503];
    return NextResponse.json({ error: text, code: r.error }, { status });
  }
  return NextResponse.json({ ok: true });
}
