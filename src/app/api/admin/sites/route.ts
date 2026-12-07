import { NextRequest, NextResponse } from "next/server";
import { createFieldLog, listFieldLogs } from "@/lib/fieldLog";

// 인증은 middleware.ts가 처리한다(/api/admin/*).
export async function GET() {
  try {
    return NextResponse.json(await listFieldLogs());
  } catch (error) {
    console.error("[api/admin/sites] list failed", error);
    return NextResponse.json({ error: "현장 목록을 불러오지 못했습니다." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    /* 빈 본문이면 기본값 */
  }
  try {
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    const log = await createFieldLog(str(body.title).trim(), str(body.startDate), str(body.endDate));
    return NextResponse.json(log, { status: 201 });
  } catch (error) {
    console.error("[api/admin/sites] create failed", error);
    return NextResponse.json({ error: "현장을 만들지 못했습니다." }, { status: 500 });
  }
}
