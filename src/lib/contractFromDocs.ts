// 관리 화면 '계약·견적'에 있는 계약서(같은 DB)를 골라 현장 일지·상담과 잇는다.
// 서명 링크를 붙여 넣는 길(contractImport)과 같은 요약을 만든다. 볼 수 없는 계약서는 DB(oa_doc_contract)가 막는다.
import { orgRpc } from "./orgApi";
import { actorArg } from "./actor";
import type { Actor } from "./orgShared";
import { summarize, type ContractImportError, type ContractSummary, type Raw } from "./contractImport";

export async function contractSummaryById(a: Actor, id: string): Promise<{ ok: true; data: ContractSummary } | { ok: false; error: ContractImportError }> {
  if (!/^[A-Za-z0-9_-]{2,40}$/.test(id)) return { ok: false, error: "NOT_FOUND" };
  const r = await orgRpc("oa_doc_contract", { p_actor: actorArg(a), p_id: id });
  if (r.error === "NOT_FOUND" || r.error === "FORBIDDEN") return { ok: false, error: "NOT_FOUND" };
  if (!r.ok) return { ok: false, error: "UNAVAILABLE" };
  if (r.status !== "signed") return { ok: false, error: "NOT_SIGNED" };
  return { ok: true, data: summarize((r.data ?? {}) as Raw) };
}

/** 요청 본문에서 계약서 id 또는 서명 링크 꺼내기 */
export async function readContractRef(req: Request): Promise<{ link: string; contractId: string }> {
  try {
    const b = (await req.json()) as { link?: unknown; contractId?: unknown };
    return { link: String(b.link ?? ""), contractId: typeof b.contractId === "string" ? b.contractId : "" };
  } catch {
    return { link: "", contractId: "" };
  }
}
