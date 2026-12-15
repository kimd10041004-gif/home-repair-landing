import { NextRequest, NextResponse } from "next/server";
import { partnerAdminRpc } from "@/lib/partnerApi";
import { joinUrl } from "@/lib/ptnShared";

/** 업체 가입 링크 만들기. 새로 만들면 이전 링크는 닫힌다. 업체에게 보내는 일은 사장님이 직접 한다. */
export async function POST(req: NextRequest) {
  let b: Record<string, unknown>;
  try {
    b = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "BAD_INPUT" }, { status: 400 });
  }
  const id = typeof b.id === "string" ? b.id.trim().slice(0, 40) : "";
  if (!id) return NextResponse.json({ error: "NOT_FOUND" }, { status: 400 });
  // 사업자 조회·본인인증 끄기는 시험 업체에만 먹힌다(DB가 실제 업체는 무시함).
  const q = (b.req ?? {}) as Record<string, unknown>;
  const r = await partnerAdminRpc("pa_ptn_invite", { p_id: id, p_req: { biz: q.biz !== false, idv: q.idv !== false } });
  if (!r.ok || typeof r.token !== "string") return NextResponse.json({ error: r.error ?? "UNAVAILABLE" }, { status: 400 });
  return NextResponse.json({ ok: true, url: joinUrl(r.token) });
}
