import { after, NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor, orgJson, readBody } from "@/lib/orgServer";
import { notifyPeople } from "@/lib/push";

type Ctx = { params: Promise<{ id: string }> };
const ID_RE = /^s[A-Za-z0-9_-]{6,20}$/;

export async function GET(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { id } = await params;
  if (!ID_RE.test(id)) return NextResponse.json({ error: "찾을 수 없어요." }, { status: 404 });
  const r = await orgRpc("oa_sales_get", { p_actor: actorArg(a), p_id: id });
  return r.error === "NOT_FOUND" ? NextResponse.json({ error: "찾을 수 없어요." }, { status: 404 }) : orgJson(r);
}

/** 고치기(이름·연락처·상태·다음 연락일·담당·연락 거절) */
export async function PUT(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { id } = await params;
  const b = await readBody(req);
  if (!ID_RE.test(id) || !b) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  const before = await orgRpc("oa_sales_get", { p_actor: actorArg(a), p_id: id });
  const r = await orgRpc("oa_sales_save", { p_actor: actorArg(a), p_data: { ...b, id } });
  if (r.error === "NOT_FOUND") return NextResponse.json({ error: "찾을 수 없어요." }, { status: 404 });
  const prevOwner = (before.item as { owner?: string } | undefined)?.owner ?? null;
  const owner = (r.item as { owner?: string; name?: string } | undefined)?.owner ?? null;
  if (r.ok && owner && owner !== prevOwner && owner !== a.id && owner !== "p-root") {
    const name = String((r.item as { name?: string }).name ?? "");
    after(() => notifyPeople([owner], { title: "영업 연락할 곳을 맡았어요", body: name, url: `/admin/sales/${id}`, tag: `sales-${id}` }));
  }
  return orgJson(r);
}

/** 연락 기록 남기기 */
export async function POST(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { id } = await params;
  const b = await readBody(req);
  if (!ID_RE.test(id) || !b) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  const r = await orgRpc("oa_sales_touch", { p_actor: actorArg(a), p_id: id, p_data: b });
  return r.error === "NOT_FOUND" ? NextResponse.json({ error: "찾을 수 없어요." }, { status: 404 }) : orgJson(r);
}
