import { NextRequest, NextResponse } from "next/server";
import { guardSite } from "@/lib/siteAccess";
import { appendEntry, getFieldLog, sanitizeEntry } from "@/lib/fieldLog";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const g = await guardSite(req, id, "edit");
  if (g instanceof NextResponse) return g;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }
  const log = await getFieldLog(id);
  if (!log) return NextResponse.json({ error: "현장을 찾을 수 없습니다." }, { status: 404 });
  const entry = sanitizeEntry(body, "admin");
  if (!entry) return NextResponse.json({ error: "내용이나 사진을 넣어 주세요." }, { status: 400 });
  try {
    const { entries: _ignored, ...meta } = log;
    void _ignored;
    await appendEntry(meta, entry);
    return NextResponse.json(await getFieldLog(id), { status: 201 });
  } catch (error) {
    console.error("[api/admin/sites/:id/entries] append failed", error);
    return NextResponse.json({ error: "소식을 올리지 못했습니다." }, { status: 500 });
  }
}
