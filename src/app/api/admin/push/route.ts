import { NextRequest, NextResponse } from "next/server";
import { countSubscriptions, isValidSubscription, notifyOwner, notifyPeople, pushPublicKey, removeSubscription, saveSubscription } from "@/lib/push";
import { actorOf } from "@/lib/actor";

// GET: 알림 설정 상태(공개 키, 내 기기 수) / POST: 이 기기 등록 / DELETE: 해지 / PATCH: 시험 알림
// 직원 기기는 그 사람 것으로 저장하고, 그 사람이 볼 수 있는 일만 알린다(lib/notify.ts).
export async function GET(req: NextRequest) {
  const a = await actorOf(req);
  if (!a) return NextResponse.json({ error: "다시 로그인해 주세요." }, { status: 401 });
  const key = pushPublicKey();
  return NextResponse.json({ enabled: Boolean(key), publicKey: key, devices: key ? await countSubscriptions(a.root ? null : a.id).catch(() => 0) : 0 });
}

export async function POST(req: NextRequest) {
  const a = await actorOf(req);
  if (!a) return NextResponse.json({ error: "다시 로그인해 주세요." }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { subscription?: unknown; device?: unknown } | null;
  if (!body || !isValidSubscription(body.subscription)) return NextResponse.json({ error: "알림 등록 정보가 올바르지 않습니다." }, { status: 400 });
  await saveSubscription(body.subscription, typeof body.device === "string" ? body.device : "", a.root ? null : a.id);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof body?.endpoint !== "string") return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  await removeSubscription(body.endpoint);
  return NextResponse.json({ ok: true });
}

export async function PATCH(req: NextRequest) {
  const a = await actorOf(req);
  if (!a) return NextResponse.json({ error: "다시 로그인해 주세요." }, { status: 401 });
  const msg = { title: "다다 관리 알림 시험", body: "이 알림이 보이면 설정이 끝났습니다.", url: "/admin", tag: "test" };
  return NextResponse.json(a.root ? await notifyOwner(msg) : await notifyPeople([a.id], msg));
}
