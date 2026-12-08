import { NextRequest, NextResponse } from "next/server";
import { countSubscriptions, isValidSubscription, notifyOwner, pushPublicKey, removeSubscription, saveSubscription } from "@/lib/push";

// GET: 알림 설정 상태(공개 키, 등록 기기 수) / POST: 이 기기 등록 / DELETE: 해지 / PATCH: 시험 알림
export async function GET() {
  const key = pushPublicKey();
  return NextResponse.json({ enabled: Boolean(key), publicKey: key, devices: key ? await countSubscriptions().catch(() => 0) : 0 });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { subscription?: unknown; device?: unknown } | null;
  if (!body || !isValidSubscription(body.subscription)) return NextResponse.json({ error: "알림 등록 정보가 올바르지 않습니다." }, { status: 400 });
  await saveSubscription(body.subscription, typeof body.device === "string" ? body.device : "");
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof body?.endpoint !== "string") return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  await removeSubscription(body.endpoint);
  return NextResponse.json({ ok: true });
}

export async function PATCH() {
  const r = await notifyOwner({ title: "다다철거 알림 시험", body: "이 알림이 보이면 설정이 끝났습니다.", url: "/admin/leads", tag: "test" });
  return NextResponse.json(r);
}
