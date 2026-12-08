import { NextRequest, NextResponse } from "next/server";
import { getFieldLog, sameKey } from "@/lib/fieldLog";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { uploadImageToBlob, validateAndProcessImage } from "@/lib/uploadImage";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const { allowed, retryAfterSeconds } = checkRateLimit(`crew-photo:${getClientIp(req)}`, 80, 10 * 60_000);
  if (!allowed) return NextResponse.json({ error: "사진이 너무 많아요. 잠시 후 다시 올려 주세요." }, { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } });
  const log = await getFieldLog(id);
  if (!log || !sameKey(req.headers.get("x-crew-key") ?? "", log.crewKey)) return NextResponse.json({ error: "링크가 바뀌었거나 잘못됐습니다." }, { status: 403 });
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "파일이 없습니다." }, { status: 400 });
    const result = await validateAndProcessImage(file);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    const blob = await uploadImageToBlob(`field-photos/${id}`, result.buffer, result.extension, result.contentType);
    return NextResponse.json({ url: blob.url });
  } catch (error) {
    console.error("[api/crew/:id/photos] failed", error);
    return NextResponse.json({ error: "사진을 올리지 못했습니다." }, { status: 500 });
  }
}
