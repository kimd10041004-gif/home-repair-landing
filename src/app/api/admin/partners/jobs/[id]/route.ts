import { NextRequest, NextResponse } from "next/server";
import { partnerAdminRpc } from "@/lib/partnerApi";

type Ctx = { params: Promise<{ id: string }> };
const STATUS = ["requested", "quoted", "contracted", "working", "done", "canceled"];

/** 업체 현장 상태·견적 금액·계약서 연결·현장 일지 연결·메모 */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!/^j[A-Za-z0-9_-]{8,20}$/.test(id)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  let b: Record<string, unknown>;
  try {
    b = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "BAD_INPUT" }, { status: 400 });
  }
  const patch: Record<string, string> = {};
  if (typeof b.status === "string" && STATUS.includes(b.status)) patch.status = b.status;
  if (typeof b.contract_id === "string") patch.contract_id = b.contract_id.trim().slice(0, 40);
  if (typeof b.fieldlog_id === "string") patch.fieldlog_id = b.fieldlog_id.trim().slice(0, 64);
  if (typeof b.owner_note === "string") patch.owner_note = b.owner_note.slice(0, 500);
  if (b.quote_total === null || b.quote_total === "") patch.quote_total = "";
  else if (typeof b.quote_total === "number" && Number.isFinite(b.quote_total) && b.quote_total >= 0) patch.quote_total = String(Math.round(b.quote_total));
  const r = await partnerAdminRpc("pa_job_update", { p_id: id, p_patch: patch });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json({ ok: true });
}
