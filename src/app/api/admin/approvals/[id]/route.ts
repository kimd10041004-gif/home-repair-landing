import { NextRequest, NextResponse } from "next/server";
import { needActor, readBody } from "@/lib/orgServer";
import { decideApproval } from "@/lib/approvals";
import { orgError } from "@/lib/orgShared";

type Ctx = { params: Promise<{ id: string }> };

// 승인·거절(승인 권한자, 자기 요청 제외) 또는 취소(요청한 사람)
export async function POST(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { id } = await params;
  const b = await readBody(req);
  const decision = String(b?.decision ?? "");
  if (!/^\d{1,12}$/.test(id) || !["approve", "reject", "cancel"].includes(decision)) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  const r = await decideApproval(a, Number(id), decision, String(b?.note ?? ""));
  return r.ok ? NextResponse.json({ ok: true, done: r.done }) : NextResponse.json({ error: orgError(r.error), code: r.error }, { status: r.status ?? 400 });
}
