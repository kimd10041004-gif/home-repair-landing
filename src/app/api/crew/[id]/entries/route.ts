import { after, NextRequest, NextResponse } from "next/server";
import { appendEntry, getFieldLog, publicLog, sameKey, sanitizeEntry } from "@/lib/fieldLog";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { notifyWho } from "@/lib/notify";
import { siteCtx } from "@/lib/siteAccess";
import { ENTRY_KIND_LABEL } from "@/lib/fieldLog";

// 팀장용 올리기: 현장별 열쇠(x-crew-key)로 그 현장에 소식만 추가할 수 있다. 수정·삭제는 관리자만.
type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const { allowed, retryAfterSeconds } = checkRateLimit(`crew-entry:${getClientIp(req)}`, 30, 10 * 60_000);
  if (!allowed) return NextResponse.json({ error: "잠시 후 다시 올려 주세요." }, { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } });
  const log = await getFieldLog(id);
  if (!log || !sameKey(req.headers.get("x-crew-key") ?? "", log.crewKey)) return NextResponse.json({ error: "링크가 바뀌었거나 잘못됐습니다. 사장님께 새 링크를 받아 주세요." }, { status: 403 });
  if (log.status === "done") return NextResponse.json({ error: "공사 완료된 현장입니다." }, { status: 409 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }
  const entry = sanitizeEntry(body, "crew");
  if (!entry) return NextResponse.json({ error: "내용이나 사진을 넣어 주세요." }, { status: 400 });
  try {
    const { entries: _ignored, ...meta } = log;
    void _ignored;
    await appendEntry(meta, entry);
    after(() => notifyWho("site.view", siteCtx(log), { title: `팀장 소식 · ${log.title}`, body: `${ENTRY_KIND_LABEL[entry.kind]}${entry.text ? ` — ${entry.text.slice(0, 60)}` : ""}${entry.photos.length ? ` (사진 ${entry.photos.length}장)` : ""}`, url: `/admin/sites/${id}`, tag: `site-${id}` }));
    const next = await getFieldLog(id);
    return NextResponse.json(next ? publicLog(next) : null, { status: 201 });
  } catch (error) {
    console.error("[api/crew/:id/entries] append failed", error);
    return NextResponse.json({ error: "소식을 올리지 못했습니다." }, { status: 500 });
  }
}
