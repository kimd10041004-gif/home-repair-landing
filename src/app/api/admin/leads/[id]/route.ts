import { NextRequest, NextResponse } from "next/server";
import { deleteLead, getLead, isValidLeadId, updateLeadState } from "@/lib/leads";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const lead = await getLead(id);
  return lead ? NextResponse.json(lead) : NextResponse.json({ error: "신청을 찾을 수 없습니다." }, { status: 404 });
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }
  try {
    const lead = await updateLeadState(id, body);
    return lead ? NextResponse.json(lead) : NextResponse.json({ error: "신청을 찾을 수 없습니다." }, { status: 404 });
  } catch (error) {
    console.error("[api/admin/leads/:id] update failed", error);
    return NextResponse.json({ error: "저장하지 못했습니다." }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isValidLeadId(id)) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  try {
    await deleteLead(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/admin/leads/:id] delete failed", error);
    return NextResponse.json({ error: "삭제하지 못했습니다." }, { status: 500 });
  }
}
