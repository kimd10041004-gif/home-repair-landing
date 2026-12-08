import { NextRequest, NextResponse } from "next/server";
import { isSitePhotoUrl, isValidFieldLogId } from "@/lib/fieldLog";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

// 현장 사진 한꺼번에 받기용 중계. 브라우저 보안 규칙상 사진 저장소에서 직접 묶을 수 없어 같은 주소로 한 장씩 넘겨준다.
// 이 현장 폴더의 사진만 허용한다(다른 주소를 대신 받아 주는 통로가 되지 않게).
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = req.nextUrl.searchParams.get("u") ?? "";
  if (!isValidFieldLogId(id) || !isSitePhotoUrl(u, id)) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  const { allowed } = checkRateLimit(`site-photo:${getClientIp(req)}`, 300, 10 * 60_000);
  if (!allowed) return NextResponse.json({ error: "잠시 후 다시 시도해 주세요." }, { status: 429 });
  const res = await fetch(u);
  if (!res.ok || !res.body) return NextResponse.json({ error: "사진을 찾을 수 없습니다." }, { status: 404 });
  return new NextResponse(res.body, { headers: { "Content-Type": res.headers.get("content-type") ?? "image/jpeg", "Cache-Control": "private, max-age=3600", "X-Robots-Tag": "noindex" } });
}
