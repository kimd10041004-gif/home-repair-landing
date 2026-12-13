import { NextRequest, NextResponse } from "next/server";
import { PARTNER_COOKIE, partnerRpc } from "@/lib/partnerApi";

type Ctx = { params: Promise<{ id: string }> };

/** 업체가 아직 시작 전인 현장 요청을 취소한다. */
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const tok = req.cookies.get(PARTNER_COOKIE)?.value;
  if (!tok) return NextResponse.json({ error: "BAD_SESSION" }, { status: 401 });
  if (!/^j[A-Za-z0-9_-]{8,20}$/.test(id)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const r = await partnerRpc("partner_job_cancel", { p_token: tok, p_id: id });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.error === "BAD_SESSION" ? 401 : 400 });
  return NextResponse.json({ ok: true });
}
