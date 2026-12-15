import { after, NextRequest, NextResponse } from "next/server";
import { notifyPeople } from "@/lib/push";
import { deleteLead, getLead, isValidLeadId, updateLeadState } from "@/lib/leads";
import { actorOf, actorArg } from "@/lib/actor";
import { canAssignLead, canEditLead, canSeeLead, leadCtx, logLead, maskLead } from "@/lib/leadAccess";
import { canAt } from "@/lib/orgShared";
import { orgRpc } from "@/lib/orgApi";

type Ctx = { params: Promise<{ id: string }> };
const NOT_FOUND = () => NextResponse.json({ error: "신청을 찾을 수 없습니다." }, { status: 404 });

export async function GET(req: NextRequest, { params }: Ctx) {
  const a = await actorOf(req);
  if (!a) return NextResponse.json({ error: "다시 로그인해 주세요." }, { status: 401 });
  const { id } = await params;
  const lead = await getLead(id);
  // 볼 수 없는 상담은 없는 것처럼(있는지도 알 수 없게)
  if (!lead || !canSeeLead(a, lead)) return NOT_FOUND();
  const shown = maskLead(a, lead);
  await logLead(a, "lead.view", lead, { pii: !shown.piiHidden });
  return NextResponse.json({ ...shown, canEdit: canEditLead(a, lead), canAssign: canAssignLead(a, lead) });
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  const a = await actorOf(req);
  if (!a) return NextResponse.json({ error: "다시 로그인해 주세요." }, { status: 401 });
  const { id } = await params;
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
    if (!body || typeof body !== "object") throw new Error();
  } catch {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }
  const lead = await getLead(id);
  if (!lead || !canSeeLead(a, lead)) return NOT_FOUND();
  if (!canEditLead(a, lead)) return NextResponse.json({ error: "이 상담을 고칠 권한이 없어요." }, { status: 403 });
  // 회사·지점 옮기기는 아직 사장님만(2단계 이후 지점 사이 넘기기)
  // _by·_byName(기록에 남는 사람)은 서버가 넣는다. 화면이 보낸 값은 버린다
  // partnerNote(업체 메모)는 업체 화면 API만 남긴다. 직원 화면에서 보낸 값은 버린다
  const { company: _c, branch: _b, _by: _x, _byName: _y, partnerNote: _pn, ...rest } = body;
  void _x; void _y; void _pn;
  const input: Record<string, unknown> = a.root ? { ...rest, ...(body.company !== undefined ? { company: body.company } : {}), ...(body.branch !== undefined ? { branch: body.branch } : {}) } : rest;
  input._by = a.id;
  input._byName = a.root ? "사장님" : a.name;
  void _c;
  void _b;
  // 손님 연락처를 볼 수 없는 사람은 이름·전화를 고칠 수 없다(지역·메모만)
  if (input.edits && typeof input.edits === "object" && maskLead(a, lead).piiHidden) {
    const { name: _n, phone: _p, ...e } = input.edits as Record<string, unknown>;
    void _n; void _p;
    input.edits = e;
  }
  // 어느 업체 일인지: 화면은 업체 id나 "none"만 보내고, 이름은 이 사람이 쓸 수 있는 업체 목록에서 서버가 넣는다
  if (input.partnerSet !== undefined) {
    const want = input.partnerSet;
    if (want === "none" || want === "") input.partnerSet = "none";
    else {
      if (typeof want !== "string" || !/^[A-Za-z0-9_-]{4,40}$/.test(want)) return NextResponse.json({ error: "업체를 다시 골라 주세요." }, { status: 400 });
      const mine = await orgRpc("oa_doc_ptn_rules", { p_actor: actorArg(a) }).catch(() => null);
      const hit = Array.isArray(mine?.items) ? (mine.items as { id: string; name: string }[]).find((x) => x.id === want) : undefined;
      if (!hit) return NextResponse.json({ error: "이 업체는 고를 수 없어요. 업체 목록에서 다시 골라 주세요." }, { status: 400 });
      input.partnerSet = { id: hit.id, name: String(hit.name).slice(0, 60) };
    }
  }
  const wantAssignee = typeof input.assignee === "string" ? input.assignee : undefined;
  if (wantAssignee !== undefined && wantAssignee !== (lead.assignee ?? "")) {
    if (!canAssignLead(a, lead)) return NextResponse.json({ error: "담당자를 바꿀 권한이 없어요." }, { status: 403 });
    if (wantAssignee) {
      // 받는 사람이 이 사람이 볼 수 있는 직원 중 하나인지(다른 회사 사람에게 넘기지 않게)
      const org = await orgRpc("oa_org", { p_actor: actorArg(a) });
      const people = (org.people as { id: string; status: string }[] | undefined) ?? [];
      if (!people.some((p) => p.id === wantAssignee && p.status === "active")) return NextResponse.json({ error: "담당자를 다시 골라 주세요." }, { status: 400 });
    }
  } else {
    delete input.assignee;
  }
  try {
    const updated = await updateLeadState(id, input);
    if (!updated) return NOT_FOUND();
    if (wantAssignee !== undefined && wantAssignee !== (lead.assignee ?? "")) {
      await logLead(a, "lead.assign", lead, { from: lead.assignee ?? "", to: wantAssignee });
      // 맡은 사람에게 알림(자기가 자기에게 맡긴 것은 빼고)
      if (wantAssignee && wantAssignee !== a.id && wantAssignee !== "p-root") after(() => notifyPeople([wantAssignee], { title: "상담을 맡았어요", body: lead.area, url: `/admin/leads/${lead.id}`, tag: `lead-${lead.id}` }));
    }
    return NextResponse.json({ ...maskLead(a, updated), canEdit: canEditLead(a, updated), canAssign: canAssignLead(a, updated) });
  } catch (error) {
    console.error("[api/admin/leads/:id] update failed", error);
    return NextResponse.json({ error: "저장하지 못했습니다." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const a = await actorOf(req);
  if (!a) return NextResponse.json({ error: "다시 로그인해 주세요." }, { status: 401 });
  const { id } = await params;
  if (!isValidLeadId(id)) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  const lead = await getLead(id);
  if (!lead || !canSeeLead(a, lead)) return NOT_FOUND();
  if (!canAt(a, "inq.approve", leadCtx(lead))) return NextResponse.json({ error: "상담을 지울 권한이 없어요." }, { status: 403 });
  try {
    await deleteLead(id);
    await logLead(a, "lead.delete", lead, { area: lead.area, status: lead.status });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/admin/leads/:id] delete failed", error);
    return NextResponse.json({ error: "삭제하지 못했습니다." }, { status: 500 });
  }
}
