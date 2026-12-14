import { NextRequest, NextResponse, after } from "next/server";
import { getFieldLog, publicLog, sameKey, toggleCheck } from "@/lib/fieldLog";
import { notifyWho } from "@/lib/notify";
import { siteCtx } from "@/lib/siteAccess";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

// 팀장용: 공정 체크리스트 체크/해제. 체크하면 고객 화면에 소식이 한 줄 남고 사장님 휴대폰에 알림이 간다.
type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const { allowed, retryAfterSeconds } = checkRateLimit(`crew-check:${getClientIp(req)}`, 60, 10 * 60_000);
  if (!allowed) return NextResponse.json({ error: "잠시 후 다시 눌러 주세요." }, { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } });
  const current = await getFieldLog(id);
  if (!current || !sameKey(req.headers.get("x-crew-key") ?? "", current.crewKey)) return NextResponse.json({ error: "링크가 바뀌었거나 잘못됐습니다. 사장님께 새 링크를 받아 주세요." }, { status: 403 });
  if (current.status === "done") return NextResponse.json({ error: "공사 완료된 현장입니다." }, { status: 409 });
  const body = (await req.json().catch(() => ({}))) as { itemId?: unknown; done?: unknown };
  if (typeof body.itemId !== "string" || typeof body.done !== "boolean") return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  try {
    const log = await toggleCheck(id, body.itemId, body.done, "crew");
    if (!log) return NextResponse.json({ error: "현장을 찾을 수 없습니다." }, { status: 404 });
    const item = log.checklist?.find((c) => c.id === body.itemId);
    if (body.done && item) {
      const doneCount = log.checklist?.filter((c) => c.done).length ?? 0;
      after(() => notifyWho("site.view", siteCtx(log), { title: `✓ ${item.label} · ${log.title}`, body: `${log.crewName ? `${log.crewName} 팀장` : "팀장"} 체크 · 공정 ${doneCount}/${log.checklist?.length ?? 0}`, url: `/admin/sites/${id}`, tag: `site-${id}` }));
    }
    return NextResponse.json(publicLog(log));
  } catch (error) {
    console.error("[api/crew/:id/check] failed", error);
    return NextResponse.json({ error: "저장하지 못했습니다." }, { status: 500 });
  }
}
