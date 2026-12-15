import { NextRequest, NextResponse } from "next/server";
import { guardSite } from "@/lib/siteAccess";
import { toggleCheck } from "@/lib/fieldLog";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const g = await guardSite(req, id, "edit");
  if (g instanceof NextResponse) return g;
  const body = (await req.json().catch(() => ({}))) as { itemId?: unknown; done?: unknown };
  if (typeof body.itemId !== "string" || typeof body.done !== "boolean") return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  try {
    const log = await toggleCheck(id, body.itemId, body.done, "admin");
    if (!log) return NextResponse.json({ error: "현장을 찾을 수 없습니다." }, { status: 404 });
    return NextResponse.json(log);
  } catch (error) {
    console.error("[api/admin/sites/:id/check] failed", error);
    return NextResponse.json({ error: "저장하지 못했습니다." }, { status: 500 });
  }
}
