import { NextRequest, NextResponse } from "next/server";
import { CONTRACT_ERROR_TEXT, fetchContractSummary } from "@/lib/contractImport";
import { createFieldLog, listFieldLogs } from "@/lib/fieldLog";

// 서명 완료된 계약서 링크로 현장 일지를 만든다. 같은 계약 번호로 이미 만든 현장이 있으면 그 현장을 돌려준다.
export async function POST(req: NextRequest) {
  let link = "";
  try {
    link = String(((await req.json()) as { link?: unknown }).link ?? "");
  } catch {
    /* 빈 본문 */
  }
  const r = await fetchContractSummary(link);
  if (!r.ok) return NextResponse.json({ error: CONTRACT_ERROR_TEXT[r.error], code: r.error }, { status: r.error === "UNAVAILABLE" ? 502 : 400 });
  try {
    if (r.data.contractNo) {
      const existing = (await listFieldLogs()).find((l) => l.contractNo === r.data.contractNo);
      if (existing) return NextResponse.json({ id: existing.id, existed: true });
    }
    const d = r.data;
    const plan = d.startDate ? [{ date: d.startDate, text: "보양 · 철거 시작" }] : [];
    const log = await createFieldLog(d.title, d.startDate, d.endDate, { customer: d.customer, scope: d.scope, contractNo: d.contractNo, plan });
    return NextResponse.json({ id: log.id, existed: false }, { status: 201 });
  } catch (error) {
    console.error("[api/admin/sites/from-contract] failed", error);
    return NextResponse.json({ error: "현장 일지를 만들지 못했습니다." }, { status: 500 });
  }
}
