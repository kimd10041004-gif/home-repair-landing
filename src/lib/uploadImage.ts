import { put } from "@vercel/blob";
import { IMAGE_EXT, IMAGE_MIME, sanitizeImage } from "./imageMeta";

// 공개 견적 사진(api/upload), 관리자 사진(api/admin/photos), 현장 일지 사진(api/crew/[id]/photos)이
// 공유하는 이미지 검증·메타데이터 제거·저장 로직.
//
// 예전에는 sharp(네이티브 모듈)로 재인코딩했는데, Vercel 서버 번들에서 libvips가 로드되지 않아
// 업로드가 통째로 실패했다. 이제는 파일 첫 바이트로 형식을 판별하고(브라우저가 보낸 형식은 믿지 않음)
// EXIF·XMP·IPTC 메타데이터만 걷어낸다. 화질 손실이 없고 네이티브 모듈이 필요 없다.
export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

export async function validateAndProcessImage(
  file: File
): Promise<{ ok: true; buffer: Buffer; extension: string; contentType: string } | { ok: false; error: string; status: number }> {
  if (file.size <= 0 || file.size > MAX_IMAGE_SIZE_BYTES) {
    return { ok: false, error: "파일 크기는 10MB 이하만 업로드할 수 있습니다.", status: 400 };
  }
  const result = sanitizeImage(new Uint8Array(await file.arrayBuffer()));
  if (!result) {
    return { ok: false, error: "사진 파일(JPEG/PNG/WEBP/GIF)만 올릴 수 있습니다. 아이폰 HEIC 사진은 '가장 호환성 높은 형식'으로 찍거나 캡처해서 올려 주세요.", status: 400 };
  }
  return { ok: true, buffer: Buffer.from(result.bytes), extension: IMAGE_EXT[result.kind], contentType: IMAGE_MIME[result.kind] };
}

export async function uploadImageToBlob(pathPrefix: string, buffer: Buffer, extension: string, contentType: string) {
  const filename = `${pathPrefix}/${crypto.randomUUID()}.${extension}`;
  return put(filename, buffer, {
    access: "public",
    addRandomSuffix: true,
    contentType,
    maximumSizeInBytes: MAX_IMAGE_SIZE_BYTES,
  });
}
