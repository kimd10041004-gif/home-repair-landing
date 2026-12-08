import { put } from "@vercel/blob";

// 공개 견적 사진 업로드(api/upload)와 관리자 사진 업로드(api/admin/photos)가
// 공유하는 이미지 검증/재인코딩/저장 로직.
export const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};
export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

// EXIF에는 촬영 위치(GPS)·기기 정보 등 개인정보가 포함될 수 있으므로, JPEG/PNG/WEBP는
// sharp로 재인코딩하며 메타데이터를 모두 제거한다. GIF는 애니메이션이 깨질 위험이 있어
// 그대로 통과시킨다.
//
// sharp는 서버에서 네이티브 라이브러리(libvips)가 없으면 불러오기 자체가 실패한다(2026-12 Vercel에서 실제 발생).
// 그래서 필요할 때만 불러오고, 실패하면 JPEG는 아래 stripJpegMetadata로 위치정보만 직접 지운다.
// 업로드가 이미지 라이브러리 문제로 막히는 일은 없어야 한다.
type SharpFn = (input: Buffer) => { rotate(): { jpeg(o: object): { toBuffer(): Promise<Buffer> }; png(): { toBuffer(): Promise<Buffer> }; webp(o: object): { toBuffer(): Promise<Buffer> } } };
let sharpLoad: Promise<SharpFn | null> | null = null;
function loadSharp(): Promise<SharpFn | null> {
  sharpLoad ??= import("sharp")
    .then((m) => (m.default ?? m) as unknown as SharpFn)
    .catch((error) => {
      console.error("[uploadImage] sharp를 불러오지 못해 대체 처리로 진행합니다", error instanceof Error ? error.message.slice(0, 200) : error);
      return null;
    });
  return sharpLoad;
}

/** JPEG에서 EXIF(APP1)·IPTC(APP13) 구간을 잘라낸다. 화질 손실 없음. 형식이 이상하면 원본을 돌려준다. */
export function stripJpegMetadata(buf: Buffer): Buffer {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return buf;
  const parts: Buffer[] = [buf.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) return buf;
    const marker = buf[i + 1];
    if (marker === 0xda) { parts.push(buf.subarray(i)); return Buffer.concat(parts); } // 영상 데이터 시작: 나머지는 그대로
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { parts.push(buf.subarray(i, i + 2)); i += 2; continue; }
    const len = buf.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > buf.length) return buf;
    if (marker !== 0xe1 && marker !== 0xed) parts.push(buf.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  return buf;
}

export async function stripExifIfPossible(buffer: Buffer, mimeType: string): Promise<Buffer> {
  const sharp = mimeType === "image/gif" ? null : await loadSharp();
  try {
    if (sharp) {
      if (mimeType === "image/jpeg") return await sharp(buffer).rotate().jpeg({ quality: 90 }).toBuffer();
      if (mimeType === "image/png") return await sharp(buffer).rotate().png().toBuffer();
      if (mimeType === "image/webp") return await sharp(buffer).rotate().webp({ quality: 90 }).toBuffer();
    }
  } catch (error) {
    console.error("[uploadImage] EXIF 제거용 재인코딩 실패", error);
  }
  return mimeType === "image/jpeg" ? stripJpegMetadata(buffer) : buffer;
}

export async function validateAndProcessImage(
  file: File
): Promise<{ ok: true; buffer: Buffer; extension: string } | { ok: false; error: string; status: number }> {
  const extension = ALLOWED_IMAGE_TYPES[file.type];
  if (!extension) {
    return { ok: false, error: "이미지 파일(JPEG/PNG/WEBP/GIF)만 업로드할 수 있습니다.", status: 400 };
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_SIZE_BYTES) {
    return { ok: false, error: "파일 크기는 10MB 이하만 업로드할 수 있습니다.", status: 400 };
  }
  const originalBuffer = Buffer.from(await file.arrayBuffer());
  const processedBuffer = await stripExifIfPossible(originalBuffer, file.type);
  return { ok: true, buffer: processedBuffer, extension };
}

export async function uploadImageToBlob(pathPrefix: string, buffer: Buffer, extension: string, contentType: string) {
  const randomName = crypto.randomUUID();
  const filename = `${pathPrefix}/${randomName}.${extension}`;
  return put(filename, buffer, {
    access: "public",
    addRandomSuffix: true,
    contentType,
    maximumSizeInBytes: MAX_IMAGE_SIZE_BYTES,
  });
}
