import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor, orgJson, readBody } from "@/lib/orgServer";
import { requestApproval } from "@/lib/approvals";
import { orgError } from "@/lib/orgShared";

// 승인함: 내 요청 + 내가 승인할 수 있는 것(DB가 거른다)
export async function GET(req: NextRequest) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const q = req.nextUrl.searchParams;
  const kind = ["pay", "lead.delete"].includes(q.get("kind") ?? "") ? q.get("kind") : null;
  const target = /^[A-Za-z0-9_:-]{1,80}$/.test(q.get("target") ?? "") ? q.get("target") : null;
  return orgJson(await orgRpc("oa_approval_list", { p_actor: actorArg(a), p_filter: { kind, target, open: q.get("open") === "1" } }));
}

// 승인 요청 보내기
export async function POST(req: NextRequest) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const b = await readBody(req);
  if (!b) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  const r = await requestApproval(a, b);
  return r.ok ? NextResponse.json({ ok: true, id: r.id }, { status: 201 }) : NextResponse.json({ error: orgError(r.error), code: r.error }, { status: r.status ?? 400 });
}
