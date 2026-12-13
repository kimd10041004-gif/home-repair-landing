import { NextRequest, NextResponse } from "next/server";
import { partnerAdminRpc } from "@/lib/partnerApi";

/** 업체 증거 기록: 가입 서명·사업자 조회·본인인증·정산서·전체 기록(지울 수 없음) */
export async function GET(req: NextRequest) {
  const id = (req.nextUrl.searchParams.get("id") ?? "").trim().slice(0, 40);
  if (!/^[A-Za-z0-9_-]{4,40}$/.test(id)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 400 });
  const r = await partnerAdminRpc("pa_ptn_evidence", { p_id: id });
  if (!r.ok) return NextResponse.json({ error: r.error ?? "UNAVAILABLE" }, { status: 400 });
  return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
}
