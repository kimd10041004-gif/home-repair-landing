import { NextResponse } from "next/server";

// 포트원 V2 결제 조회로 결과를 확인한다. 비밀 키(PORTONE_API_SECRET)가 없으면 확인하지 않고 "unverified"만 돌려준다.
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("paymentId") || "";
  if (!/^dada-(dep|mid|bal)-[a-z0-9-]{4,40}$/.test(id)) return NextResponse.json({ status: "failed" }, { status: 400 });
  const secret = process.env.PORTONE_API_SECRET;
  if (!secret) return NextResponse.json({ status: "unverified" });
  const r = await fetch(`https://api.portone.io/payments/${encodeURIComponent(id)}`, { headers: { Authorization: `PortOne ${secret}` }, cache: "no-store" });
  if (!r.ok) return NextResponse.json({ status: "unverified" });
  const p = (await r.json()) as { status?: string; orderName?: string; amount?: { total?: number } };
  const status = p.status === "PAID" ? "paid" : p.status === "FAILED" || p.status === "CANCELLED" ? "failed" : "pending";
  return NextResponse.json({ status, amount: p.amount?.total, orderName: p.orderName });
}
