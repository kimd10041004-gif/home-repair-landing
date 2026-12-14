import { NextRequest, NextResponse } from "next/server";
import { getLead, updateLeadState } from "@/lib/leads";
import { actorOf } from "@/lib/actor";
import { canEditLead } from "@/lib/leadAccess";
import { CONTRACT_ERROR_TEXT, fetchContractSummary } from "@/lib/contractImport";
import { contractSummaryById, readContractRef } from "@/lib/contractFromDocs";
import { createFieldLog, getFieldLog, listFieldLogs } from "@/lib/fieldLog";

type Ctx = { params: Promise<{ id: string }> };

// 홈페이지 상담 신청을 전자 계약서(계약서 앱)와 잇는다.
// 서명 끝난 계약서(관리 화면에서 고르거나 서명 링크)를 받으면 계약서 내용으로 현장 일지를 만들고(같은 계약 번호면 그 현장),
// 상담 상태를 '계약'으로 바꾼다. 계약서에는 아무것도 쓰지 않는다(읽기 전용 함수만 쓴다).
export async function POST(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const lead = await getLead(id);
  const a = await actorOf(req);
  // 상담을 고칠 수 있는 사람만(주소 권한: 현장 만들기는 미들웨어가 확인)
  if (!lead || !a || !canEditLead(a, lead)) return NextResponse.json({ error: "신청을 찾을 수 없습니다." }, { status: 404 });
  // 관리 화면 '계약·견적'에서 고른 계약서(contractId) 또는 손님께 보낸 서명 링크(link)
  const { link, contractId } = await readContractRef(req);
  const r = contractId ? await contractSummaryById(a, contractId) : await fetchContractSummary(link);
  if (!r.ok) return NextResponse.json({ error: CONTRACT_ERROR_TEXT[r.error], code: r.error }, { status: r.error === "UNAVAILABLE" ? 502 : 400 });
  try {
    const d = r.data;
    let siteId = "";
    if (d.contractNo) siteId = (await listFieldLogs()).find((l) => l.contractNo === d.contractNo)?.id ?? "";
    if (!siteId && lead.siteId && (await getFieldLog(lead.siteId))) siteId = lead.siteId;
    if (!siteId) {
      const plan = d.startDate ? [{ date: d.startDate, text: "보양 · 철거 시작" }] : [];
      siteId = (await createFieldLog(d.title, d.startDate, d.endDate, { customer: d.customer, scope: d.scope, contractNo: d.contractNo, plan })).id;
    }
    const note = lead.note.includes(d.contractNo) || !d.contractNo ? lead.note : `${lead.note ? lead.note + "\n" : ""}계약서 ${d.contractNo} 연결`;
    await updateLeadState(id, { status: "won", siteId, note, _by: a.id, _byName: a.root ? "사장님" : a.name,
      ...(contractId ? { doc: { kind: "contract", id: contractId, no: d.contractNo } } : {}) });
    return NextResponse.json({ siteId, contractNo: d.contractNo });
  } catch (error) {
    console.error("[api/admin/leads/:id/contract] failed", error);
    return NextResponse.json({ error: "계약서를 연결하지 못했습니다." }, { status: 500 });
  }
}
