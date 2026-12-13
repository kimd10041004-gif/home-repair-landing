import { NextRequest, NextResponse } from "next/server";
import { partnerAdminRpc } from "@/lib/partnerApi";

/** 업체 담당자 계정 발급·수정(비밀번호 새로 정하기·멈추기) */
export async function POST(req: NextRequest) {
  let b: Record<string, unknown>;
  try {
    b = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "BAD_INPUT" }, { status: 400 });
  }
  const s = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const r = await partnerAdminRpc("pa_user_save", {
    p_u: {
      id: s(b.id, 40),
      org_id: s(b.org_id, 40),
      login: s(b.login, 20).toLowerCase(),
      name: s(b.name, 20),
      pass: typeof b.pass === "string" ? b.pass.slice(0, 200) : "",
      active: b.active !== false,
    },
  });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  return NextResponse.json({ ok: true, id: r.data });
}
