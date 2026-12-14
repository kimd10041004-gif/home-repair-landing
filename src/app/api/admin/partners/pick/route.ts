import { NextResponse } from "next/server";
import { partnerAdminRpc } from "@/lib/partnerApi";
import { listFieldLogs } from "@/lib/fieldLog";
import type { PickContract, PickSite } from "@/lib/ptnShared";

// 업체 현장 요청에 이을 계약서(계약서 DB)와 현장 일지(홈페이지)를 목록으로 준다. 인증은 middleware.ts.
export async function GET() {
  const [c, s] = await Promise.all([
    partnerAdminRpc("pa_contract_pick", {}),
    listFieldLogs().catch((e) => {
      console.error("[api/admin/partners/pick] sites", e);
      return null;
    }),
  ]);
  const contracts = c.ok && Array.isArray(c.data) ? (c.data as PickContract[]) : [];
  const sites: PickSite[] = (s ?? [])
    .map((x) => ({ id: x.id, title: x.title, customer: x.customer, startDate: x.startDate, status: x.status, contractNo: x.contractNo ?? "" }))
    .sort((a, b) => (b.startDate || "").localeCompare(a.startDate || ""))
    .slice(0, 80);
  return NextResponse.json({ contracts, sites, errors: [...(c.ok ? [] : ["contracts"]), ...(s ? [] : ["sites"])] }, { headers: { "Cache-Control": "no-store" } });
}
