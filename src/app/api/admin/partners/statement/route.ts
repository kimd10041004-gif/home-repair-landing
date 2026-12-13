import { NextRequest, NextResponse } from "next/server";
import { partnerAdminRpc } from "@/lib/partnerApi";
import { stmtUrl } from "@/lib/ptnShared";

/** 월 정산서 만들기. 일정의 업체 일감으로 계산한다(시험 업체만 예시 줄을 넣을 수 있음). */
export async function POST(req: NextRequest) {
  let b: Record<string, unknown>;
  try {
    b = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "BAD_INPUT" }, { status: 400 });
  }
  const id = typeof b.id === "string" ? b.id.trim().slice(0, 40) : "";
  const month = typeof b.month === "string" ? b.month.trim() : "";
  if (!id) return NextResponse.json({ error: "NOT_FOUND" }, { status: 400 });
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return NextResponse.json({ error: "BAD_MONTH" }, { status: 400 });
  const lines = Array.isArray(b.lines) ? b.lines.slice(0, 50) : null;
  const r = await partnerAdminRpc("pa_ptn_stmt_make", { p_id: id, p_month: month, p_lines: lines });
  if (!r.ok || typeof r.token !== "string") return NextResponse.json({ error: r.error ?? "UNAVAILABLE" }, { status: 400 });
  return NextResponse.json({ ok: true, url: stmtUrl(r.token), totals: r.totals, objectDays: r.objectDays ?? 7 });
}
