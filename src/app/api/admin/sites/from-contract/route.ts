import { NextRequest, NextResponse } from "next/server";
import { CONTRACT_ERROR_TEXT, fetchContractSummary } from "@/lib/contractImport";
import { contractSummaryById, readContractRef } from "@/lib/contractFromDocs";
import { createFieldLog, listFieldLogs } from "@/lib/fieldLog";
import { actorOf } from "@/lib/actor";
import { canAt, DEFAULT_BRANCH, DEFAULT_COMPANY } from "@/lib/orgShared";
import { listLeads, updateLeadState } from "@/lib/leads";
import { canEditLead } from "@/lib/leadAccess";
import type { Actor } from "@/lib/orgShared";

// 서명 완료된 계약서(관리 화면에서 고른 것 또는 서명 링크)로 현장 일지를 만든다. 같은 계약 번호로 이미 만든 현장이 있으면 그 현장을 돌려준다.
export async function POST(req: NextRequest) {
  const a = await actorOf(req);
  if (!a || !canAt(a, "site.edit", { company: DEFAULT_COMPANY, branch: DEFAULT_BRANCH, team: null })) return NextResponse.json({ error: "현장을 만들 권한이 없어요." }, { status: 403 });
  const { link, contractId } = await readContractRef(req);
  const r = contractId ? await contractSummaryById(a, contractId) : await fetchContractSummary(link);
  if (!r.ok) return NextResponse.json({ error: CONTRACT_ERROR_TEXT[r.error], code: r.error }, { status: r.error === "UNAVAILABLE" ? 502 : 400 });
  try {
    if (r.data.contractNo) {
      const existing = (await listFieldLogs()).find((l) => l.contractNo === r.data.contractNo);
      if (existing) {
        const lead = contractId ? await linkLead(a, contractId, existing.id, r.data.contractNo) : null;
        return NextResponse.json({ id: existing.id, existed: true, ...(lead ? { lead } : {}) });
      }
    }
    const d = r.data;
    const plan = d.startDate ? [{ date: d.startDate, text: "보양 · 철거 시작" }] : [];
    const log = await createFieldLog(d.title, d.startDate, d.endDate, { customer: d.customer, scope: d.scope, contractNo: d.contractNo, plan });
    const lead = contractId ? await linkLead(a, contractId, log.id, d.contractNo) : null;
    return NextResponse.json({ id: log.id, existed: false, ...(lead ? { lead } : {}) }, { status: 201 });
  } catch (error) {
    console.error("[api/admin/sites/from-contract] failed", error);
    return NextResponse.json({ error: "현장 일지를 만들지 못했습니다." }, { status: 500 });
  }
}

// 이 계약서를 이어 둔 상담이 아직 '계약' 전이면 같이 '계약'으로 바꾸고 현장 일지를 잇는다(상담 화면에서 계약 연결하기를 따로 안 눌러도 되게).
// 상담을 고칠 수 있는 사람일 때만. 못 하면 조용히 넘어간다(현장 일지는 이미 만들어짐).
async function linkLead(a: Actor, contractId: string, siteId: string, contractNo: string): Promise<string | null> {
  try {
    const lead = (await listLeads()).find((l) => l.docs?.contract?.id === contractId && l.status !== "won" && l.status !== "lost");
    if (!lead || !canEditLead(a, lead)) return null;
    const note = !contractNo || lead.note.includes(contractNo) ? lead.note : `${lead.note ? lead.note + "\n" : ""}계약서 ${contractNo} 연결`;
    await updateLeadState(lead.id, { status: "won", siteId: lead.siteId || siteId, note, _by: a.id, _byName: a.root ? "사장님" : a.name });
    return lead.id;
  } catch (e) {
    console.error("[api/admin/sites/from-contract] lead link failed", e);
    return null;
  }
}
