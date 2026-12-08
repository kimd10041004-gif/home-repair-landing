// ─────────────────────────────────────────────────────────────────────────
// 사진 형식 판별 + 개인정보 메타데이터 제거 (네이티브 모듈 없이 순수 코드로)
//
// 배경: sharp(네이티브 libvips)가 Vercel 서버 번들에서 로드되지 않아 업로드가 500으로
// 실패했다(2026-12-08 실서버 시험에서 확인). 재인코딩 없이 파일 구조만 다뤄서
// EXIF(촬영 위치 GPS·기기 정보)·XMP·IPTC·텍스트 메타데이터를 걷어낸다.
//
// - 형식은 브라우저가 보낸 Content-Type을 믿지 않고 파일 첫 바이트로 판별한다.
// - JPEG: APP1(EXIF/XMP)·APP13(IPTC)·COM 세그먼트 제거. 화질 손실 없음.
// - PNG : eXIf·tEXt·iTXt·zTXt·tIME 청크 제거.
// - WebP: EXIF·XMP 청크 제거 후 VP8X 플래그와 RIFF 크기 보정.
// - GIF : 위치 메타데이터를 담지 않는 형식이라 그대로 둔다.
// 구조가 깨진 파일은 받지 않는다(null 반환).
// ─────────────────────────────────────────────────────────────────────────

export type ImageKind = "jpeg" | "png" | "webp" | "gif";

export const IMAGE_MIME: Record<ImageKind, string> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
export const IMAGE_EXT: Record<ImageKind, string> = { jpeg: "jpg", png: "png", webp: "webp", gif: "gif" };

export function detectImageKind(b: Uint8Array): ImageKind | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return "png";
  if (b.length >= 12 && ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "webp";
  if (b.length >= 6 && (ascii(b, 0, 6) === "GIF87a" || ascii(b, 0, 6) === "GIF89a")) return "gif";
  return null;
}

function ascii(b: Uint8Array, at: number, len: number): string {
  let s = "";
  for (let i = 0; i < len && at + i < b.length; i++) s += String.fromCharCode(b[at + i]);
  return s;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function stripJpeg(b: Uint8Array): Uint8Array | null {
  const parts: Uint8Array[] = [b.subarray(0, 2)]; // SOI
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) return null;
    let marker = b[i + 1];
    // 채움 바이트(0xFF 연속)는 건너뛴다.
    while (marker === 0xff && i + 2 < b.length) {
      i++;
      marker = b[i + 1];
    }
    if (marker === undefined) return null;
    if (marker === 0xd9) {
      parts.push(b.subarray(i, i + 2));
      return concat(parts);
    }
    // 길이 없는 마커(RSTn, TEM)
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      parts.push(b.subarray(i, i + 2));
      i += 2;
      continue;
    }
    if (i + 4 > b.length) return null;
    const len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2 || i + 2 + len > b.length) return null;
    const seg = b.subarray(i, i + 2 + len);
    if (marker === 0xda) {
      // SOS: 여기서부터는 압축된 이미지 데이터. 나머지를 그대로 붙인다.
      parts.push(b.subarray(i));
      return concat(parts);
    }
    const drop = marker === 0xe1 /* APP1: EXIF, XMP */ || marker === 0xed /* APP13: IPTC */ || marker === 0xfe; /* COM */
    if (!drop) parts.push(seg);
    i += 2 + len;
  }
  return null;
}

function stripPng(b: Uint8Array): Uint8Array | null {
  const parts: Uint8Array[] = [b.subarray(0, 8)];
  let i = 8;
  const dropTypes = new Set(["eXIf", "tEXt", "iTXt", "zTXt", "tIME"]);
  let sawEnd = false;
  while (i + 12 <= b.length) {
    const len = ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
    const type = ascii(b, i + 4, 4);
    const end = i + 12 + len;
    if (end > b.length) return null;
    if (!dropTypes.has(type)) parts.push(b.subarray(i, end));
    i = end;
    if (type === "IEND") {
      sawEnd = true;
      break;
    }
  }
  return sawEnd ? concat(parts) : null;
}

function stripWebp(b: Uint8Array): Uint8Array | null {
  const chunks: Uint8Array[] = [];
  let i = 12;
  let vp8xIndex = -1;
  while (i + 8 <= b.length) {
    const type = ascii(b, i, 4);
    const size = b[i + 4] | (b[i + 5] << 8) | (b[i + 6] << 16) | ((b[i + 7] << 24) >>> 0);
    const padded = size + (size & 1);
    const end = i + 8 + padded;
    if (end > b.length + (size & 1)) return null;
    if (type !== "EXIF" && type !== "XMP ") {
      const c = b.slice(i, Math.min(end, b.length));
      if (type === "VP8X") vp8xIndex = chunks.length;
      chunks.push(c);
    }
    i = end;
  }
  if (vp8xIndex >= 0) {
    const v = chunks[vp8xIndex];
    if (v.length > 8) v[8] &= ~(0x08 | 0x04); // EXIF·XMP 있음 표시 끄기
  }
  const body = concat(chunks);
  const out = new Uint8Array(12 + body.length);
  out.set(b.subarray(0, 12), 0);
  out.set(body, 12);
  const riff = 4 + body.length;
  out[4] = riff & 0xff;
  out[5] = (riff >> 8) & 0xff;
  out[6] = (riff >> 16) & 0xff;
  out[7] = (riff >>> 24) & 0xff;
  return out;
}

/** 형식을 판별하고 메타데이터를 걷어낸다. 지원하지 않거나 깨진 파일이면 null. */
export function sanitizeImage(input: Uint8Array): { kind: ImageKind; bytes: Uint8Array } | null {
  const kind = detectImageKind(input);
  if (!kind) return null;
  try {
    const bytes = kind === "jpeg" ? stripJpeg(input) : kind === "png" ? stripPng(input) : kind === "webp" ? stripWebp(input) : input;
    return bytes ? { kind, bytes } : null;
  } catch {
    return null;
  }
}
