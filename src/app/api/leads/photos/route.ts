import { NextRequest, NextResponse } from "next/server";
import { isValidLeadId, leadPhotoPrefix } from "@/lib/leads";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { uploadImageToBlob, validateAndProcessImage } from "@/lib/uploadImage";

// 상담 신청서에 붙일 현장 사진. 신청서 번호(x-lead-id) 폴더에 저장한다.
export async function POST(req: NextRequest) {
  const { allowed, retryAfterSeconds } = checkRateLimit(`lead-photo:${getClientIp(req)}`, 25, 10 * 60_000);
  if (!allowed) return NextResponse.json({ error: "사진이 너무 많아요. 잠시 후 다시 올려 주세요." }, { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } });
  const id = req.headers.get("x-lead-id") ?? "";
  if (!isValidLeadId(id)) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "파일이 없습니다." }, { status: 400 });
    const result = await validateAndProcessImage(file);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    const blob = await uploadImageToBlob(leadPhotoPrefix(id), result.buffer, result.extension, result.contentType);
    return NextResponse.json({ url: blob.url });
  } catch (error) {
    console.error("[api/leads/photos] failed", error);
    return NextResponse.json({ error: "사진을 올리지 못했습니다." }, { status: 500 });
  }
}
