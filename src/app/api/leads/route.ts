import { after, NextRequest, NextResponse } from "next/server";
import { isValidLeadId, sanitizeSubmission, saveSubmission } from "@/lib/leads";
import { notifyWho } from "@/lib/notify";
import { DEFAULT_BRANCH, DEFAULT_COMPANY } from "@/lib/orgShared";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { manwon } from "@/lib/pricing";

// 손님 상담 신청 접수. 저장 후 사장님 휴대폰으로 알림을 보낸다(응답을 늦추지 않도록 after).
export async function POST(req: NextRequest) {
  const { allowed, retryAfterSeconds } = checkRateLimit(`lead:${getClientIp(req)}`, 5, 10 * 60_000);
  if (!allowed) return NextResponse.json({ error: "신청이 너무 잦아요. 잠시 후 다시 시도하시거나 전화로 연락 주세요." }, { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } });
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  }
  if (typeof body.website === "string" && body.website) return NextResponse.json({ ok: true }); // 스팸 봇용 빈칸
  const id = typeof body.id === "string" ? body.id : "";
  if (!isValidLeadId(id)) return NextResponse.json({ error: "잘못된 요청입니다. 새로고침 후 다시 시도해 주세요." }, { status: 400 });
  const parsed = sanitizeSubmission(body, id);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    await saveSubmission(parsed.lead);
  } catch (error) {
    console.error("[api/leads] save failed", error);
    return NextResponse.json({ error: "접수 중 오류가 났습니다. 전화나 카톡으로 연락 주세요." }, { status: 500 });
  }
  const l = parsed.lead;
  // 사장님 + 맡기기 전 상담을 볼 수 있는 직원(회사·지점 범위)에게
  after(() =>
    notifyWho("inq.view", { company: DEFAULT_COMPANY, branch: DEFAULT_BRANCH, team: null, owner: null }, {
      title: l.memo.startsWith("[업체 신청]") ? "새 업체 계정 신청" : "새 상담 신청",
      body: [l.area, l.quote?.type, l.quote ? `예상 ${manwon(l.quote.total)}` : "", l.photos.length ? `사진 ${l.photos.length}장` : ""].filter(Boolean).join(" · "),
      url: `/admin/leads/${l.id}`,
      tag: `lead-${l.id}`,
    }),
  );
  return NextResponse.json({ ok: true }, { status: 201 });
}
