import { NextRequest, NextResponse } from "next/server";
import { deleteFieldLog, getFieldLog, isValidFieldLogId, sanitizeMeta, saveMeta } from "@/lib/fieldLog";
import { canSetTeam, guardSite } from "@/lib/siteAccess";
import { canAt } from "@/lib/orgShared";
import { maskSite, siteCtx } from "@/lib/siteAccess";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const g = await guardSite(req, id, "view");
  if (g instanceof NextResponse) return g;
  const log = await getFieldLog(id);
  if (!log) return NextResponse.json({ error: "현장을 찾을 수 없습니다." }, { status: 404 });
  return NextResponse.json(maskSite(g.actor, log));
}

// 현장 정보(이름·고객·범위·날짜·상태)만 바꾼다. 소식은 entries 경로로 따로 추가·삭제한다.
export async function PUT(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isValidFieldLogId(id)) return NextResponse.json({ error: "잘못된 현장입니다." }, { status: 400 });
  const g = await guardSite(req, id, "edit");
  if (g instanceof NextResponse) return g;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }
  try {
    const prev = await getFieldLog(id);
    if (!prev) return NextResponse.json({ error: "현장을 찾을 수 없습니다." }, { status: 404 });
    const { entries, ...prevMeta } = prev;
    const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
    if ("team" in b && (b.team ?? "") !== (prev.team ?? "") && !canSetTeam(g.actor, prev)) return NextResponse.json({ error: "맡은 팀을 바꿀 권한이 없어요." }, { status: 403 });
    const next = sanitizeMeta(body, prevMeta);
    // 고객 이름이 가려져 보이는 사람이 저장할 때 가려진 이름으로 덮어쓰지 않게
    if (maskSite(g.actor, prevMeta).customer !== prevMeta.customer && "customer" in b) next.customer = prevMeta.customer;
    await saveMeta(next);
    return NextResponse.json(maskSite(g.actor, { ...next, entries }));
  } catch (error) {
    console.error("[api/admin/sites/:id] save failed", error);
    return NextResponse.json({ error: "저장 중 오류가 발생했습니다." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  if (!isValidFieldLogId(id)) return NextResponse.json({ error: "잘못된 현장입니다." }, { status: 400 });
  const g = await guardSite(req, id, "edit");
  if (g instanceof NextResponse) return g;
  const cur = await getFieldLog(id);
  // 현장 지우기는 팀 범위보다 넓게 고칠 수 있는 사람만
  if (cur && !canAt(g.actor, "site.edit", { ...siteCtx(cur), team: null })) return NextResponse.json({ error: "현장을 지울 권한이 없어요." }, { status: 403 });
  try {
    await deleteFieldLog(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/admin/sites/:id] delete failed", error);
    return NextResponse.json({ error: "삭제하지 못했습니다." }, { status: 500 });
  }
}
