// ─────────────────────────────────────────────────────────────────────────
// 계약서 앱(admin/sign.bandeutjipsuri.co.kr, Supabase) → 현장 일지 연결
//
// 사장님이 서명 완료된 계약서 링크(https://sign.bandeutjipsuri.co.kr/s/?t=<24자>)를 붙여 넣으면
// 공사명·고객·작업 범위·날짜를 읽어 현장 일지를 채운다.
//
// - 계약서 DB의 읽기 전용 함수 fieldlog_contract_summary(2026-12-08 추가)로 읽는다.
//   서명 끝난 계약서의 기본 정보만 돌려주고, 계약서에 아무 표시도 남기지 않는다.
// - 그 함수가 없을 때만(404) 계약서 앱의 공개 함수 get_sign_request로 읽는다.
//   (get_sign_request는 아직 손님이 안 연 '서명 대기' 계약서를 '열어봄'으로 표시하므로 대비책으로만 쓴다.)
// - 금액·전화·생년월일·사업자번호·서명은 저장하지 않는다.
// 아래 키는 계약서 앱 화면에도 들어 있는 공개(anon) 키다. 비밀 키가 아니다.
// ─────────────────────────────────────────────────────────────────────────

const SUPABASE_URL = "https://hhuwvspryrzdoiaqvrxk.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_BhvP_a8wHtFxBC7OM_QfFw_qO01hpgP";

export type ContractSummary = {
  contractNo: string;
  title: string;
  customer: string;
  scope: string;
  startDate: string;
  endDate: string;
};

export type ContractImportError = "BAD_LINK" | "NOT_FOUND" | "NOT_SIGNED" | "EXPIRED" | "UNAVAILABLE";

export const CONTRACT_ERROR_TEXT: Record<ContractImportError, string> = {
  BAD_LINK: "계약서 링크가 아닙니다. 계약서 앱에서 손님께 보낸 서명 링크(sign.bandeutjipsuri.co.kr/s/?t=…)를 붙여 넣어 주세요.",
  NOT_FOUND: "계약서를 찾을 수 없습니다. 취소됐거나 링크가 잘못됐을 수 있어요.",
  NOT_SIGNED: "아직 서명이 끝나지 않은 계약서입니다. 손님 서명이 끝난 뒤 다시 넣어 주세요.",
  EXPIRED: "서명한 지 60일이 지나 계약서 앱에서 더 이상 읽을 수 없는 링크입니다. 현장 일지를 직접 만들어 주세요.",
  UNAVAILABLE: "계약서 앱에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.",
};

/** 링크나 토큰 문자열에서 24자 서명 토큰을 꺼낸다. */
export function parseSignToken(input: string): string | null {
  const raw = input.trim();
  if (/^[A-Za-z0-9_-]{24}$/.test(raw)) return raw;
  try {
    const u = new URL(raw);
    if (!/(^|\.)bandeutjipsuri\.co\.kr$|(^|\.)dada-contract\.vercel\.app$/.test(u.hostname)) return null;
    const t = (u.searchParams.get("t") ?? "").trim();
    return /^[A-Za-z0-9_-]{24}$/.test(t) ? t : null;
  } catch {
    return null;
  }
}

async function rpc(fn: string, token: string): Promise<{ status: number; body: unknown }> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_token: token }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

export type Raw = {
  no?: string;
  client_name?: string;
  client?: { name?: string };
  work?: { name?: string; start?: string; end?: string };
  site?: { addr?: string; type?: string; typeEtc?: string; py?: string };
  items?: { name?: string; desc?: string; qty?: string; unit?: string }[];
};

const str = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const ymd = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : "");

/** 주소에서 시·구·동 정도만 남긴다(현장 이름·카톡 미리보기에 번지까지 나가지 않게). */
export function shortArea(addr: string): string {
  const parts = addr.replace(/\([^)]*\)/g, " ").split(/\s+/).filter(Boolean);
  const keep: string[] = [];
  for (const p of parts) {
    if (/[0-9]/.test(p)) break;
    keep.push(p);
    if (/(동|읍|면|가|리)$/.test(p) && keep.length >= 2) break;
    if (keep.length >= 3) break;
  }
  if (keep[0]) keep[0] = keep[0].replace(/(특별자치시|특별자치도|특별시|광역시)$/, "");
  return keep.join(" ");
}

export function summarize(r: Raw): ContractSummary {
  const workName = str(r.work?.name, 60);
  const siteType = str(r.site?.type, 20) === "기타" ? str(r.site?.typeEtc, 20) : str(r.site?.type, 20);
  const area = shortArea(str(r.site?.addr, 120));
  const py = str(r.site?.py, 10);
  const title = workName || [area, siteType, "철거"].filter(Boolean).join(" ") || "계약 현장";
  const name = str(r.client_name ?? r.client?.name, 20);
  const items = (Array.isArray(r.items) ? r.items : [])
    .map((i) => [str(i?.name, 40), str(i?.desc, 60)].filter(Boolean).join(" — ") + (str(i?.qty, 10) ? ` (${str(i?.qty, 10)}${str(i?.unit, 6)})` : ""))
    .filter((t) => t.replace(/[—() ]/g, ""))
    .slice(0, 12);
  const scopeLines = [area && `현장: ${area}${siteType ? ` · ${siteType}` : ""}${py ? ` · ${py}평` : ""}`, ...items].filter(Boolean);
  return {
    contractNo: str(r.no, 40),
    title: title.slice(0, 80),
    customer: name ? `${name} 고객님` : "",
    scope: scopeLines.join("\n").slice(0, 400),
    startDate: ymd(r.work?.start),
    endDate: ymd(r.work?.end) || ymd(r.work?.start),
  };
}

export async function fetchContractSummary(input: string): Promise<{ ok: true; data: ContractSummary } | { ok: false; error: ContractImportError }> {
  const token = parseSignToken(input);
  if (!token) return { ok: false, error: "BAD_LINK" };
  try {
    // 1) 읽기 전용 함수(있으면)
    const a = await rpc("fieldlog_contract_summary", token);
    if (a.status === 200 && a.body && typeof a.body === "object") {
      const b = a.body as Raw & { error?: string };
      if (b.error === "NOT_SIGNED") return { ok: false, error: "NOT_SIGNED" };
      if (b.error === "EXPIRED") return { ok: false, error: "EXPIRED" };
      if (b.error) return { ok: false, error: "NOT_FOUND" };
      return { ok: true, data: summarize(b) };
    }
    if (a.status !== 404) return { ok: false, error: "UNAVAILABLE" };
    // 2) 계약서 앱 공개 함수
    const c = await rpc("get_sign_request", token);
    if (c.status !== 200 || !c.body || typeof c.body !== "object") return { ok: false, error: "UNAVAILABLE" };
    const body = c.body as { error?: string; status?: string; snapshot?: Raw };
    if (body.error === "EXPIRED") return { ok: false, error: body.status === "pending" ? "NOT_SIGNED" : "EXPIRED" };
    if (body.error) return { ok: false, error: "NOT_FOUND" };
    if (body.status !== "signed" || !body.snapshot) return { ok: false, error: "NOT_SIGNED" };
    return { ok: true, data: summarize(body.snapshot) };
  } catch (error) {
    console.error("[contractImport] failed", error instanceof Error ? error.message : error);
    return { ok: false, error: "UNAVAILABLE" };
  }
}
