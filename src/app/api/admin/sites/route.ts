import { NextRequest, NextResponse } from "next/server";
import { listFieldLogs, newFieldLogId, sanitizeFieldLog, saveFieldLog } from "@/lib/fieldLog";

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
  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    /* 빈 본문이면 기본값으로 만든다 */
  }
  try {
    const log = sanitizeFieldLog(body, newFieldLogId());
    return NextResponse.json(await saveFieldLog(log), { status: 201 });
  } catch (error) {
    console.error("[api/admin/sites] create failed", error);
    return NextResponse.json({ error: "현장을 만들지 못했습니다." }, { status: 500 });
  }
}
