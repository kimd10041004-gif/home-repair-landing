import { NextRequest, NextResponse } from "next/server";
import { deleteFieldLog, getFieldLog, isValidFieldLogId, sanitizeMeta, saveMeta } from "@/lib/fieldLog";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const log = await getFieldLog(id);
  if (!log) return NextResponse.json({ error: "현장을 찾을 수 없습니다." }, { status: 404 });
  return NextResponse.json(log);
}

// 현장 정보(이름·고객·범위·날짜·상태)만 바꾼다. 소식은 entries 경로로 따로 추가·삭제한다.
export async function PUT(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isValidFieldLogId(id)) return NextResponse.json({ error: "잘못된 현장입니다." }, { status: 400 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }
  try {
    const prev = await getFieldLog(id);
    if (!prev) return NextResponse.json({ error: "현장을 찾을 수 없습니다." }, { status: 404 });
    const { entries, ...prevMeta } = prev;
    const next = sanitizeMeta(body, prevMeta);
    await saveMeta(next);
    return NextResponse.json({ ...next, entries });
  } catch (error) {
    console.error("[api/admin/sites/:id] save failed", error);
    return NextResponse.json({ error: "저장 중 오류가 발생했습니다." }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isValidFieldLogId(id)) return NextResponse.json({ error: "잘못된 현장입니다." }, { status: 400 });
  try {
    await deleteFieldLog(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/admin/sites/:id] delete failed", error);
    return NextResponse.json({ error: "삭제하지 못했습니다." }, { status: 500 });
  }
}
