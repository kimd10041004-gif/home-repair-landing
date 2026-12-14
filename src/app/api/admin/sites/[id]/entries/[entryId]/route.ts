import { NextRequest, NextResponse } from "next/server";
import { guardSite } from "@/lib/siteAccess";
import { deleteEntry, getFieldLog, isValidFieldLogId } from "@/lib/fieldLog";

type Ctx = { params: Promise<{ id: string; entryId: string }> };

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { id, entryId } = await params;
  const g = await guardSite(req, id, "edit");
  if (g instanceof NextResponse) return g;
  if (!isValidFieldLogId(id) || !/^[0-9a-f-]{36}$/.test(entryId)) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  try {
    const ok = await deleteEntry(id, entryId);
    if (!ok) return NextResponse.json({ error: "이미 지워진 소식입니다." }, { status: 404 });
    return NextResponse.json(await getFieldLog(id));
  } catch (error) {
    console.error("[api/admin/sites/:id/entries/:entryId] delete failed", error);
    return NextResponse.json({ error: "지우지 못했습니다." }, { status: 500 });
  }
}
