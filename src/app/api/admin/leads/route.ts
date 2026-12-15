import { NextRequest, NextResponse } from "next/server";
import { sanitizeManual, saveSubmission, updateLeadState } from "@/lib/leads";
import { actorOf } from "@/lib/actor";
import { visibleLeads } from "@/lib/leadAccess";
import { bestScope, DEFAULT_BRANCH, DEFAULT_COMPANY, type Actor } from "@/lib/orgShared";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";

// 로그인·주소 권한은 middleware.ts가, 상담 하나하나를 볼 수 있는지는 여기서(leadAccess) 거른다.
export async function GET(req: NextRequest) {
  const a = await actorOf(req);
  if (!a) return NextResponse.json({ error: "다시 로그인해 주세요." }, { status: 401 });
  try {
    return NextResponse.json(await visibleLeads(a));
  } catch (error) {
    console.error("[api/admin/leads] list failed", error);
    return NextResponse.json({ error: "접수함을 불러오지 못했습니다." }, { status: 500 });
  }
}

/** 새 상담이 어느 회사·지점에 들어가고 누가 맡는지: 넣은 사람의 소속. '맡은 것만' 권한이면 넣은 사람이 맡는다. */
function placeFor(a: Actor): { company: string; branch: string; assignee?: string } {
  if (a.root) return { company: DEFAULT_COMPANY, branch: DEFAULT_BRANCH };
  const m = a.m.find((x) => a.r[x.r]?.["inq.edit"]) ?? a.m[0];
  const company = m?.c ?? DEFAULT_COMPANY;
  const branch = m?.b ?? (company === DEFAULT_COMPANY ? DEFAULT_BRANCH : "");
  return bestScope(a, "inq.edit") === "own" ? { company, branch, assignee: a.id } : { company, branch };
}

/** 셀인해·당근·전화로 받은 문의를 접수함에 직접 넣는다. 알림은 보내지 않는다. */
export async function POST(req: NextRequest) {
  const a = await actorOf(req);
  if (!a) return NextResponse.json({ error: "다시 로그인해 주세요." }, { status: 401 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }
  const parsed = sanitizeManual(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  // 넣은 직원(사장님은 빼고): 나중에 다른 사람이 맡아도 넣은 사람은 진행 상황을 본다
  if (!a.root) parsed.lead.by = a.id;
  // 영업 연락할 곳에서 받은 일감: 그곳을 내가 볼 수 있을 때만 잇는다(남의 영업처에 붙이지 못하게, DB가 범위를 확인)
  const salesId = (body as Record<string, unknown>).fromSales;
  if (typeof salesId === "string" && salesId) {
    if (!/^s[A-Za-z0-9_-]{6,20}$/.test(salesId)) return NextResponse.json({ error: "영업 연락할 곳을 다시 골라 주세요." }, { status: 400 });
    const t = await orgRpc("oa_sales_get", { p_actor: actorArg(a), p_id: salesId });
    const item = t.item as { id?: string; name?: string } | undefined;
    if (!t.ok || !item?.id) return NextResponse.json({ error: "영업 연락할 곳을 찾을 수 없어요." }, { status: 400 });
    parsed.lead.fromSales = { id: item.id, name: String(item.name ?? "").slice(0, 60) };
    // 업체 명부에 넣은 영업처면 그 업체에서 받은 일(견적서 업체 기준·계약서 업체 일감·월 정산까지 이어짐)
    const pid = (item as { partner_id?: unknown }).partner_id;
    if (typeof pid === "string" && /^[A-Za-z0-9_-]{4,40}$/.test(pid)) {
      const all = await orgRpc("oa_doc_ptn_rules", { p_actor: null }).catch(() => null);
      const hit = Array.isArray(all?.items) ? (all.items as { id: string; name: string }[]).find((x) => x.id === pid) : undefined;
      if (hit) parsed.lead.partner = { id: hit.id, name: String(hit.name).slice(0, 60) };
    }
  }
  // 상담 직원이 직접 고른 업체(견적서 쓰는 사람이 볼 수 있는 업체 목록 안에서만)
  const partnerId = (body as Record<string, unknown>).partner;
  if (!parsed.lead.partner && typeof partnerId === "string" && partnerId) {
    if (!/^[A-Za-z0-9_-]{4,40}$/.test(partnerId)) return NextResponse.json({ error: "업체를 다시 골라 주세요." }, { status: 400 });
    const mine = await orgRpc("oa_doc_ptn_rules", { p_actor: actorArg(a) }).catch(() => null);
    const hit = Array.isArray(mine?.items) ? (mine.items as { id: string; name: string }[]).find((x) => x.id === partnerId) : undefined;
    if (!hit) return NextResponse.json({ error: "업체를 찾을 수 없어요." }, { status: 400 });
    parsed.lead.partner = { id: hit.id, name: String(hit.name).slice(0, 60) };
  }
  try {
    await saveSubmission(parsed.lead);
    const status = (body as Record<string, unknown>).status;
    const place = placeFor(a);
    // 이미 통화한 문의는 '연락함'으로 바로 넣을 수 있다.
    await updateLeadState(parsed.lead.id, { ...(status === "contacted" ? { status: "contacted" } : {}), ...place, _by: a.id, _byName: a.root ? "사장님" : a.name });
    return NextResponse.json({ id: parsed.lead.id }, { status: 201 });
  } catch (error) {
    console.error("[api/admin/leads] manual save failed", error);
    return NextResponse.json({ error: "저장하지 못했습니다. 잠시 후 다시 해 주세요." }, { status: 500 });
  }
}
