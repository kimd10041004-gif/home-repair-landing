import { NextRequest, NextResponse } from "next/server";
import { listLeads, sanitizeManual, saveSubmission, updateLeadState } from "@/lib/leads";

// 인증은 middleware.ts가 처리한다(/api/admin/*).
export async function GET() {
  try {
    return NextResponse.json(await listLeads());
  } catch (error) {
    console.error("[api/admin/leads] list failed", error);
    return NextResponse.json({ error: "접수함을 불러오지 못했습니다." }, { status: 500 });
  }
}

/** 사장님이 셀인해·당근·전화로 받은 문의를 접수함에 직접 넣는다. 알림은 보내지 않는다. */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }
  const parsed = sanitizeManual(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    await saveSubmission(parsed.lead);
    const status = (body as Record<string, unknown>).status;
    // 이미 통화한 문의는 '연락함'으로 바로 넣을 수 있다.
    if (status === "contacted") await updateLeadState(parsed.lead.id, { status: "contacted" });
    return NextResponse.json({ id: parsed.lead.id }, { status: 201 });
  } catch (error) {
    console.error("[api/admin/leads] manual save failed", error);
    return NextResponse.json({ error: "저장하지 못했습니다. 잠시 후 다시 해 주세요." }, { status: 500 });
  }
}
