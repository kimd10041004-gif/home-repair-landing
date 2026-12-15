import { NextRequest, NextResponse } from "next/server";
import { partnerAdminRpc } from "@/lib/partnerApi";
import { actorOf, actorArg } from "@/lib/actor";
import { findPartner, payAllowed } from "@/lib/approvals";
import { orgRpc } from "@/lib/orgApi";

/**
 * 월 정산 지급(다다→업체) 또는 입금(고객사→다다) 확인 기록. 지울 수 없는 기록으로 남는다.
 * 지급(돈이 나감)은 사장님·지급 승인 권한자만 바로 기록하고, 다른 직원은 같은 업체·달·금액으로 승인받은 요청이 있어야 한다.
 */
export async function POST(req: NextRequest) {
  const a = await actorOf(req);
  if (!a) return NextResponse.json({ error: "다시 로그인해 주세요." }, { status: 401 });
  let b: Record<string, unknown>;
  try {
    b = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "BAD_INPUT" }, { status: 400 });
  }
  const id = typeof b.id === "string" ? b.id.trim().slice(0, 40) : "";
  const month = typeof b.month === "string" ? b.month.trim() : "";
  const on = typeof b.on === "string" ? b.on.trim() : "";
  const amount = typeof b.amount === "number" ? Math.round(b.amount) : NaN;
  const memo = typeof b.memo === "string" ? b.memo.slice(0, 200) : "";
  if (!id) return NextResponse.json({ error: "NOT_FOUND" }, { status: 400 });
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return NextResponse.json({ error: "BAD_MONTH" }, { status: 400 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) return NextResponse.json({ error: "BAD_DATE" }, { status: 400 });
  if (!Number.isFinite(amount) || amount < 0) return NextResponse.json({ error: "BAD_AMOUNT" }, { status: 400 });
  const p = await findPartner(id);
  if (!p) return NextResponse.json({ error: "NOT_FOUND" }, { status: 400 });
  let approval: number | undefined;
  if (p.mode !== "discount") {
    const ok = await payAllowed(a, id, month, amount);
    if (!ok.ok) return NextResponse.json({ error: ok.error }, { status: 403 });
    approval = ok.approval;
  }
  const r = await partnerAdminRpc("pa_ptn_stmt_paid", { p_id: id, p_month: month, p_on: on, p_amount: amount, p_memo: memo });
  if (!r.ok) return NextResponse.json({ error: r.error ?? "UNAVAILABLE" }, { status: 400 });
  if (approval) await orgRpc("oa_approval_done", { p_actor: actorArg(a), p_id: approval });
  return NextResponse.json({ ok: true });
}
