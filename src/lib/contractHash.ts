// 계약서 확인코드: 계약서 앱 core.js의 hashOf(c)와 글자 하나까지 같게 만든다(서버 전용).
// 손님 서명 화면(/s/)이 받은 계약 내용으로 이 코드를 다시 계산해, 서명 요청에 적힌 코드와 같아야 서명을 받는다.
//   stable(): 객체 키를 정렬해 JSON 글자로(값이 undefined인 키는 뺌)
//   terms(): 서명·상태·입금·작업자 등 계약 '내용'이 아닌 칸을 뺀 것
//   hashOf(): SHA-256 앞 12자리를 대문자로, 4자리씩 '-'로
import { createHash } from "node:crypto";

const NOT_TERMS = ["sigs", "status", "signedAt", "updated", "created", "hash", "consents", "signer", "reqLink", "title", "reqAt", "unsignedByOwner", "fill", "payments", "staff", "sched", "schedMemo", "crewDays", "crewWage", "costs", "sub", "done", "idv", "subpay"];

export function stable(v: unknown): string {
  if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return "{" + Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + stable(o[k])).join(",") + "}";
  }
  return JSON.stringify(v);
}

export function terms(c: Record<string, unknown>): Record<string, unknown> {
  const t = JSON.parse(JSON.stringify(c)) as Record<string, unknown>;
  for (const k of NOT_TERMS) delete t[k];
  return t;
}

export function hashOf(c: Record<string, unknown>): string {
  const hex = createHash("sha256").update(stable(terms(c)), "utf8").digest("hex");
  return (hex.slice(0, 12).toUpperCase().match(/.{4}/g) as string[]).join("-");
}

// 완료확인서 확인코드: 계약서 앱 core.js의 doneTerms·doneHash와 글자 하나까지 같게(완료확인서 서명 화면 /d/가 다시 맞춰 본다).
//   확인일·확인한 항목·보수할 곳(내용·보수비·예정일)·메모·확인자와 계약 번호만. 서명·보수 완료 표시·입금 기록은 빠진다.
const numOf = (v: unknown) => { const n = Number(String(v ?? "").replace(/[^0-9.\-]/g, "")); return Number.isFinite(n) ? n : 0; };
export function doneTerms(c: Record<string, unknown>): Record<string, unknown> {
  const d = (c.done && typeof c.done === "object" ? c.done : {}) as Record<string, unknown>;
  const ck = (d.ck && typeof d.ck === "object" ? d.ck : {}) as Record<string, unknown>;
  const fix = Array.isArray(d.fix) ? (d.fix as Record<string, unknown>[]) : [];
  return {
    no: c.no || "",
    date: d.date || "",
    ck: Object.keys(ck).filter((k) => ck[k]).sort(),
    fix: fix.filter((x) => String(x?.t || "").trim()).map((x) => [String(x.t).trim(), numOf(x.amt), x.due || ""]),
    memo: String(d.memo || "").trim(),
    who: String(d.who || "").trim(),
  };
}
export function doneHash(c: Record<string, unknown>): string {
  const hex = createHash("sha256").update(stable(doneTerms(c)), "utf8").digest("hex");
  return (hex.slice(0, 12).toUpperCase().match(/.{4}/g) as string[]).join("-");
}
