import { NextResponse } from "next/server";
import { adminKeyHash, partnerAdminRpc, partnerRpc } from "@/lib/partnerApi";

// 업체 기능 처음 연결(사장님 비밀번호 없이).
// - 이 서버가 SESSION_SECRET으로 만든 관리 키의 지문만 계약서 DB에 보낸다. 키 원본과 지문은 응답에 넣지 않는다.
// - 계약서 DB(pa_claim_key)는 등록된 키가 하나도 없고, DB 관리자가 몇 분만 열어 둔 '연결 창'이 열려 있을 때만 받아들인다.
//   창은 한 번 쓰면 닫힌다. 창이 닫혀 있으면 이 주소는 아무 일도 하지 않는다.
// - 등록 뒤 바로 그 키로 업체 목록을 불러 보고, 성공해야 verified: true.
export async function GET() {
  const hash = await adminKeyHash();
  if (!hash) return NextResponse.json({ ok: false, error: "NOT_CONFIGURED" }, { status: 503 });
  const r = await partnerRpc("pa_claim_key", { p_hash: hash });
  if (!r.ok) return NextResponse.json({ ok: false, error: r.error ?? "UNAVAILABLE" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  const v = await partnerAdminRpc("pa_org_list", {});
  return NextResponse.json({ ok: true, verified: v.ok === true }, { headers: { "Cache-Control": "no-store" } });
}
