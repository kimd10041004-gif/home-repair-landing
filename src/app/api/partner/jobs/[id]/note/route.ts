import { NextRequest, NextResponse } from "next/server";
import { PARTNER_COOKIE, partnerRpc } from "@/lib/partnerApi";
import { addPartnerNote, leadsForJobs, partnerNotes } from "@/lib/partnerPortal";
import type { PartnerJob, PartnerMe } from "@/lib/partnerShared";

type Ctx = { params: Promise<{ id: string }> };

/**
 * 업체가 맡긴 현장에 메모를 남긴다(추가 요청·일정 변경 등). 다다 상담 기록에 남고 담당자에게 알림이 간다.
 * 자기 업체 현장이고, 상담으로 이어진 일일 때만. 끝났거나 취소된 일은 받지 않는다.
 */
export async function POST(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const tok = req.cookies.get(PARTNER_COOKIE)?.value;
  if (!tok) return NextResponse.json({ error: "BAD_SESSION" }, { status: 401 });
  if (!/^j[A-Za-z0-9_-]{8,20}$/.test(id)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  let text = "";
  try {
    const b = (await req.json()) as Record<string, unknown>;
    text = typeof b.text === "string" ? b.text.replace(/\s+/g, " ").trim().slice(0, 300) : "";
  } catch {
    return NextResponse.json({ error: "BAD_INPUT" }, { status: 400 });
  }
  if (text.length < 2) return NextResponse.json({ error: "BAD_INPUT" }, { status: 400 });
  const h = await partnerRpc("partner_home", { p_token: tok });
  if (!h.ok) return NextResponse.json({ error: h.error }, { status: h.error === "BAD_SESSION" ? 401 : 400 });
  const me = h.me as PartnerMe;
  const mine = (Array.isArray(h.jobs) ? (h.jobs as PartnerJob[]) : []).find((j) => j.id === id);
  if (!mine) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const lead = (await leadsForJobs(me.org_id, [id])).get(id);
  if (!lead || mine.status === "canceled" || lead.status === "lost") return NextResponse.json({ error: "NO_LEAD" }, { status: 400 });
  if (partnerNotes(lead).length >= 20) return NextResponse.json({ error: "TOO_MANY_NOTES" }, { status: 400 });
  await addPartnerNote(lead, text, { name: me.name, org: me.org_name });
  return NextResponse.json({ ok: true });
}
