import { NextRequest, NextResponse } from "next/server";
import { createFieldLog, listFieldLogs } from "@/lib/fieldLog";
import { actorOf } from "@/lib/actor";
import { canSeeSite, maskSite } from "@/lib/siteAccess";
import { canAt, DEFAULT_BRANCH, DEFAULT_COMPANY } from "@/lib/orgShared";

// 로그인·주소 권한은 middleware.ts가, 현장 하나하나를 볼 수 있는지는 여기서 거른다.
export async function GET(req: NextRequest) {
  const a = await actorOf(req);
  if (!a) return NextResponse.json({ error: "다시 로그인해 주세요." }, { status: 401 });
  try {
    return NextResponse.json((await listFieldLogs()).filter((l) => canSeeSite(a, l)).map((l) => maskSite(a, l)));
  } catch (error) {
    console.error("[api/admin/sites] list failed", error);
    return NextResponse.json({ error: "현장 목록을 불러오지 못했습니다." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const a = await actorOf(req);
  // 새 현장은 다다철거 본점에 만들어진다(지점별 현장 만들기는 지점을 켤 때). 본점 현장을 만들 수 있는 사람만.
  if (!a || !canAt(a, "site.edit", { company: DEFAULT_COMPANY, branch: DEFAULT_BRANCH, team: null })) return NextResponse.json({ error: "현장을 만들 권한이 없어요." }, { status: 403 });
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    /* 빈 본문이면 기본값 */
  }
  try {
    const str = (v: unknown) => (typeof v === "string" ? v : "");
    const log = await createFieldLog(str(body.title).trim(), str(body.startDate), str(body.endDate));
    return NextResponse.json(log, { status: 201 });
  } catch (error) {
    console.error("[api/admin/sites] create failed", error);
    return NextResponse.json({ error: "현장을 만들지 못했습니다." }, { status: 500 });
  }
}
