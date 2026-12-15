import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor, orgJson, readBody } from "@/lib/orgServer";

// 계약서 하나의 '업체 일감': 어느 업체에서 받은 일인지 잇기·바꾸기·풀기. 이으면 서명 끝난 계약서가 그 업체 월 정산에 들어간다.
// 계약서 내용은 바꾸지 않는다(이은 기록은 따로). 보기: 계약서를 볼 수 있고 업체를 볼 수 있는 사람. 고치기: 업체 고칠 권한(DB가 확인, db/docs_v4.sql)
type Ctx = { params: Promise<{ kind: string; id: string }> };
const ID_RE = /^[A-Za-z0-9_-]{4,40}$/;
const notFound = () => NextResponse.json({ error: "찾을 수 없어요. 지워졌거나 볼 권한이 없을 수 있어요." }, { status: 404 });

export async function GET(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { kind, id } = await params;
  if (kind !== "c" || !ID_RE.test(id)) return notFound();
  const r = await orgRpc("oa_doc_ptn_link", { p_actor: actorArg(a), p_cid: id });
  return r.error === "NOT_FOUND" ? notFound() : orgJson(r);
}

const ERR: Record<string, [string, number]> = {
  NO_PERM: ["업체 일감을 고칠 권한이 없어요. 사장님·실장이 정해요.", 403],
  NOT_FOUND: ["찾을 수 없어요. 지워졌거나 볼 권한이 없을 수 있어요.", 404],
  BAD_PARTNER: ["이을 수 없는 업체예요. 일감 주는 업체·고객사·소개처만 이을 수 있어요.", 400],
  STOPPED: ["거래를 멈춘 업체예요. 업체 화면에서 다시 거래 중으로 바꾼 뒤 이어 주세요.", 409],
};

export async function PUT(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { kind, id } = await params;
  const b = await readBody(req);
  if (kind !== "c" || !ID_RE.test(id) || !b) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  const partner = typeof b.partnerId === "string" ? b.partnerId.trim() : "";
  if (partner && !ID_RE.test(partner)) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  const r = await orgRpc("oa_doc_ptn_link_save", { p_actor: actorArg(a), p_cid: id, p_partner: partner });
  if (r.error && ERR[String(r.error)]) { const [text, status] = ERR[String(r.error)]; return NextResponse.json({ error: text, code: r.error }, { status }); }
  return orgJson(r);
}
