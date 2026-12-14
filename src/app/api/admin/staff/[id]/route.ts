import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor, orgJson, readBody, setupUrl } from "@/lib/orgServer";
import { handoverLeads } from "@/lib/leadAccess";

type Ctx = { params: Promise<{ id: string }> };
const ID_RE = /^p[A-Za-z0-9_-]{4,20}$/;

// 한 직원에게 하는 일: 막기·열기·그만둠(status), 비밀번호 정하기 링크(link), 계약서 앱 이름 연결(app_link), 맡은 상담 넘기기(handover)
export async function POST(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { id } = await params;
  if (!ID_RE.test(id)) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  const b = await readBody(req);
  if (!b) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  if (b.action === "status") return orgJson(await orgRpc("oa_person_status", { p_actor: actorArg(a), p_person: id, p_status: String(b.status ?? "") }));
  if (b.action === "link") {
    const r = await orgRpc("oa_person_setup_link", { p_actor: actorArg(a), p_person: id });
    if (r.error) return orgJson(r);
    return NextResponse.json({ ok: true, setupUrl: setupUrl(req, String(r.setup)) });
  }
  if (b.action === "app_link") {
    const name = typeof b.name === "string" ? b.name.trim().slice(0, 40) : "";
    return orgJson(await orgRpc("oa_app_link", { p_actor: actorArg(a), p_person: id, p_name: name }));
  }
  if (b.action === "handover") {
    const to = String(b.to ?? "");
    if (!ID_RE.test(to) || to === id) return NextResponse.json({ error: "넘겨받을 사람을 골라 주세요." }, { status: 400 });
    const r = await handoverLeads(a, id, to);
    return r.error ? NextResponse.json({ error: r.error }, { status: r.status ?? 400 }) : NextResponse.json({ ok: true, moved: r.moved, skipped: r.skipped });
  }
  return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
}
