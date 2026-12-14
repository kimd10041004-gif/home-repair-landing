// 계약·견적 보기(관리자 화면 '계약' 칸) 공용 타입·이름표.
// 자료는 계약서 앱(dada-contract) DB를 그대로 읽는다(db/docs_v1.sql). 여기서는 고치지 않는다.
// 계약서 앱 화면 코드(op.js·quote.js)는 아직 못 봐서, 이름표 중 원본에서 확인 못 한 것은 UNVERIFIED에 적어 둔다.

export type DocReq = { status: string; viewed?: number | null; signed?: number | null; created?: number | null; expires?: number | null; signer?: string | null };

export type ContractSum = {
  id: string; no?: string; title?: string; status: string; date?: string; kind?: string;
  client?: string; clientKind?: string; addr?: string; start?: string; end?: string; workName?: string;
  sum?: number; vat?: string; signedAt?: number; created?: number; updated?: number; staff?: string[];
  req?: DocReq; idvAlert?: number; changes?: number; doneSign?: string; done?: boolean;
};

export type QuoteSum = {
  id: string; no?: string; title?: string; customer?: string; site?: string; siteType?: string;
  total?: number; vatLabel?: string; date?: string; updated?: number; approved?: boolean; sample?: boolean;
};

export type DocList = { ok: boolean; role?: "owner" | "manager" | "leader" | null; canContract: boolean; canQuote: boolean; quoteOwn?: boolean; contracts: ContractSum[]; quotes: QuoteSum[] };

export type ContractItem = { name?: string; desc?: string; qty?: string; unit?: string; price?: number; waste?: string };
export type ContractData = {
  id?: string; no?: string; title?: string; status?: string; date?: string; kind?: string;
  client?: { kind?: string; name?: string; bizname?: string; bizno?: string; birth?: string; phone?: string; addr?: string };
  fill?: { name?: string; bizname?: string; phone?: string; addr?: string; birth?: string };
  site?: { addr?: string; type?: string; typeEtc?: string; py?: string; m2?: string; year?: string };
  work?: { name?: string; start?: string; end?: string; tFrom?: string; tTo?: string };
  items?: ContractItem[];
  vat?: string; discount?: number;
  pay?: { dep?: number; mid?: number; bal?: number; midWhen?: string; balDays?: number };
  payments?: { id?: string; kind?: string; date?: string; amount?: number; method?: string; payer?: string; memo?: string }[];
  cancel?: { before?: number; after?: number; days?: number; refund?: number };
  late?: number; delay?: number; defectM?: number; confirmDays?: number; noticeDays?: number; tv?: number; tol?: number;
  waste?: string; wasteNote?: string; keep?: string; special?: string[];
  check?: Record<string, boolean | string>;
  consents?: Record<string, boolean>;
  staff?: string[]; crewDays?: Record<string, unknown>; crewWage?: Record<string, number>; schedMemo?: string;
  costs?: { id?: string; label?: string; amount?: number; memo?: string }[];
  sup?: { name?: string; brand?: string; rep?: string; bizno?: string; addr?: string; phone?: string; lic?: string; ins?: string; insCo?: string; insLimit?: string; bank?: string; acct?: string; holder?: string };
  done?: { date?: string; memo?: string; signer?: string; who?: string; via?: string; at?: number; fix?: unknown[]; ck?: Record<string, unknown> };
  sub?: Record<string, unknown>; plumb?: { co?: string; who?: string };
  signedAt?: number; signer?: string; reqLink?: string; reqAt?: number; created?: number; updated?: number;
  idv?: { at?: string; test?: boolean };
  _lim?: boolean;
};

export type ContractDetail = {
  ok: boolean; role: "owner" | "manager" | "leader"; status: string; updated?: number; data: ContractData;
  requests: DocReq[];
  idvLog: { at: number; result: string; src?: string; test?: boolean; party?: string; seen?: boolean; cur?: boolean }[];
  changes: { no: number; status: string; signer?: string; signed?: number; viewed?: number; created?: number; expires?: number; snap?: Record<string, unknown> }[];
  doneSigns: DocReq[];
  papers: { kind: string; status: string; signer?: string; signed?: number; viewed?: number; created?: number; applied?: boolean }[];
  access?: { status: string; created?: number; filled?: number; purge?: number; deleted?: number; reason?: string } | null;
  progress: { link?: { views: number; lastView?: number; created?: number } | null; posts: number };
  files: { kind: string; name?: string; size?: number; created?: number }[];
  /** 이 계약서로 만든 현장 일지(같은 계약 번호). 볼 수 없으면 null */
  site?: { id: string; title: string; status: string } | null;
  /** 현장 일지를 만들 수 있는 사람인지 */
  canMakeSite?: boolean;
};

export type QuoteItem = { id?: string; key?: string; name?: string; spec?: string; qty?: string; unit?: string; price?: string; areaLink?: boolean };
export type QuoteData = {
  /** 쓴 직원(새 화면에서 만든 견적서). '맡은 것만' 견적 권한이 자기 견적서를 찾을 때 */
  by?: string;
  id?: string; no?: string; title?: string; customer?: string; site?: string; siteType?: string; total?: number; vatLabel?: string; date?: string; updatedAt?: number; device?: string;
  quote?: {
    title?: string; no?: string; date?: string; customer?: string; customerType?: string; custCeo?: string; custEmail?: string; custRegno?: string; phone?: string; bizKind?: string;
    site?: string; siteType?: string; area?: string; floor?: string; elevator?: string; parking?: string; workTime?: string; schedule?: string;
    items?: QuoteItem[]; stages?: { id?: string; name?: string; pct?: string; when?: string }[];
    vat?: string; discount?: string; roundDown?: boolean; validDays?: string; include?: string; exclude?: string; remarks?: string;
    proof?: string; proofWhen?: string; account?: string; tpl?: string; sample?: boolean; titleAuto?: boolean; approval?: { at?: number };
  };
};
export type QuoteDetail = { ok: boolean; updated?: number; data: QuoteData };

/** 계약서 상태 */
// draft·request·signed는 계약서 앱 저장 함수(op_save)가 받는 세 가지(12/14 DB 함수에서 확인)
export const CONTRACT_STATUS: Record<string, string> = { draft: "작성 중", request: "서명 대기", sent: "서명 대기", signed: "서명 완료", void: "취소", done: "공사 끝" };
/** 서명 요청·완료 확인·변경 계약 상태 */
export const REQ_STATUS: Record<string, string> = { pending: "서명 대기", sent: "서명 대기", viewed: "손님이 열어봄", signed: "서명 완료", void: "취소", expired: "기한 지남" };
export const reqText = (r?: DocReq | null): string => (!r ? "" : r.status === "pending" && r.viewed ? "손님이 열어봄" : REQ_STATUS[r.status] ?? r.status);

export const VAT_LABEL: Record<string, string> = { incl: "부가세 포함", excl: "부가세 별도" };
export const CLIENT_KIND: Record<string, string> = { person: "개인", biz: "사업자" };
export const PAY_KIND: Record<string, string> = { dep: "계약금", mid: "중도금", bal: "잔금", ext: "추가 공사" };
export const PAPER_KIND: Record<string, string> = { service: "용역 계약서", labor: "근로 계약서", partner: "업체 계약서", subcon: "하도급 계약서" };
/** 본인인증 결과(계약서 앱 기록표 idvlog-1.js와 같은 말) */
export const IDV_RESULT: Record<string, [string, "bad" | "good" | ""]> = {
  ok: ["본인인증 완료", "good"], name_mismatch: ["이름이 계약서와 다름", "bad"], birth_mismatch: ["생년월일이 계약서와 다름", "bad"],
  used: ["이미 쓴 인증으로 시도", "bad"], reset: ["고객이 다시 인증하려고 비움", ""], signed: ["서명 완료", "good"], cancel: ["인증 창을 닫음", ""],
  fail: ["인증을 마치지 못함", ""], not_verified: ["인증을 끝내지 않음", ""], stale: ["인증한 지 오래되어 다시 요청", ""], net: ["인터넷 연결 문제", ""], sdk: ["인증 창을 열지 못함", ""],
};
/** 현장 확인 항목(계약서 check) */
export const CHECK_LABEL: Record<string, string> = {
  elev: "엘리베이터 사용", mgmt: "관리사무소 신고", util: "전기·수도 차단", breaker: "차단기 위치", wall: "벽체 확인", keep: "남길 것 확인",
  license: "인허가 확인", photo: "철거 전 사진", year: "건물 연식 확인", waste: "폐기물",
};
/** 현장 진입 정보 상태 */
export const ACCESS_STATUS: Record<string, string> = { pending: "손님 입력 기다림", filled: "입력됨", deleted: "지움" };
/** 첨부 사진 종류는 계약서 앱이 적은 이름 그대로(철거 전 내부 등) */

/** 원본 화면 코드를 못 봐서 이름을 짐작한 것들(보고서에 그대로 적는다) */
export const UNVERIFIED = [
  "결제 종류 'ext'를 '추가 공사'로 표시",
  "현장 확인 항목 10개 이름(엘리베이터 사용 등): 항목 키만 있고 원래 문구는 화면 코드에 있음",
  "동의 항목(c3·c11·c15·c18): 무슨 조항인지 원래 문구를 못 봐서 번호로만 표시",
  "계약 금액 합계: 항목 금액을 더한 값. 부가세·할인을 어떻게 더하는지는 원본 계산을 못 봐서 따로 계산하지 않음",
  "견적 항목의 '평수 따라'(areaLink): 켜면 수량이 면적을 따라가는 것으로 짐작(운영 견적서에는 켜진 항목이 없음)",
  "현장 유형·증빙 코드 이름: apt(아파트)·cash(현금영수증)·tax(세금계산서)·final만 운영 자료에서 봄, 나머지는 짐작",
  "새 계약서의 계약 금액(항목 합 − 할인)은 참고용. 계약서 앱이 부가세·대금 금액을 어떻게 나눠 적는지는 본체 코드를 못 봐서 따라 하지 않음",
  "취소·지체·하자·확인 기간 숫자의 단위(%·일·개월): 이름으로 짐작",
];

export function won(n?: number | null): string {
  return typeof n === "number" && Number.isFinite(n) ? `${Math.round(n).toLocaleString("ko-KR")}원` : "";
}
export function num(s?: string | number | null): number {
  if (typeof s === "number") return Number.isFinite(s) ? s : 0;
  const v = Number(String(s ?? "").replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(v) ? v : 0;
}
/** 밀리초 → 12/14 오후 3:20 (서울) */
export function msText(ms?: number | null): string {
  if (!ms) return "";
  const t = new Date(ms + 9 * 3600_000).toISOString();
  const h = Number(t.slice(11, 13));
  return `${Number(t.slice(5, 7))}/${Number(t.slice(8, 10))} ${h < 12 ? "오전" : "오후"} ${h % 12 || 12}:${t.slice(14, 16)}`;
}
/** YYYY-MM-DD → 12/14 */
export const dayShort = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}` : s ?? "");

/** 목록에서 보는 계약 단계 */
export type ContractStage = "wait" | "signed" | "done" | "other";
export function contractStage(c: ContractSum): ContractStage {
  if (c.status === "void") return "other";
  if (c.done || c.status === "done") return "done";
  if (c.status === "signed" || c.req?.status === "signed") return "signed";
  if (c.req && c.req.status !== "void") return "wait";
  return "other";
}

/** 쓰기 화면에 필요한 것(db/docs_v2.sql oa_doc_meta) */
export type DocMeta = {
  ok: boolean; canEditQuote: boolean; canEditContract: boolean; canApprove: boolean; hasSig: boolean; pii: boolean;
  /** 견적 권한이 '맡은 것만'(상담 직원): 내가 쓴 견적서만 보고 고침 */ quoteOwn?: boolean;
  defaults: { dep?: number; late?: number; delay?: number; tFrom?: string; tTo?: string };
  presets: { name?: string; desc?: string; unit?: string; waste?: string; price?: number }[];
  crew: string[];
  quoteItems: { name: string; spec?: string; unit?: string; price?: string; uses: number }[];
};
export type QuoteBody = NonNullable<QuoteData["quote"]>;

/** 견적 현장 유형 코드(apt는 운영 자료에서 봄, 나머지는 짐작) */
export const SITE_TYPE: Record<string, string> = { apt: "아파트", villa: "빌라", house: "주택", store: "상가", office: "사무실", etc: "기타" };
/** 계약서 현장 유형(계약서에는 한글로 적혀 있음: 상가·기타 등) */
export const CONTRACT_SITE_TYPES = ["아파트", "빌라", "주택", "상가", "사무실", "기타"];
export const PROOF: Record<string, string> = { cash: "현금영수증", tax: "세금계산서", none: "필요 없음" };
export const PROOF_WHEN: Record<string, string> = { final: "잔금 받을 때", each: "받을 때마다" };
export const WASTE: Record<string, string> = { incl: "폐기물 처리 포함", sep: "폐기물 처리 따로" };

/** 견적 합계: 항목 단가×수량 합 − 할인, '만 원 아래 버림'이면 만 원 아래 버림 (서버 _doc_quote_total과 같은 식) */
export function quoteSum(q: QuoteBody): { sum: number; discount: number; total: number } {
  const sum = (q.items ?? []).reduce((s, it) => s + num(it.price) * num(it.qty), 0);
  const dt = q.discount ?? "";
  const discount = /%/.test(dt) ? Math.round((sum * num(dt)) / 100) : num(dt);
  let total = Math.max(sum - discount, 0);
  if (q.roundDown) total = Math.floor(total / 10000) * 10000;
  return { sum, discount, total: Math.round(total) };
}
/** 견적 제목 자동: "주소 유형 철거" */
export const quoteAutoTitle = (q: QuoteBody) => [q.site?.trim(), q.siteType ? SITE_TYPE[q.siteType] ?? "" : ""].filter(Boolean).join(" ") + " 철거";

/** 견적서 → 새 계약서 초안(서버가 기본 조건·공급자를 채움) */
export function contractFromQuote(qid: string, d: QuoteData): ContractData & { quoteId: string } {
  const q = d.quote ?? {};
  const s = quoteSum(q);
  const stage = (re: RegExp) => (q.stages ?? []).find((x) => re.test(x.name ?? ""));
  const dep = num(stage(/계약/)?.pct), mid = num(stage(/중도/)?.pct), bal = num(stage(/잔금/)?.pct);
  const okPay = dep + mid + bal === 100;
  const biz = q.customerType === "biz";
  const name = (q.title || d.title || "").replace(/\s*견적(서)?$/, "");
  return {
    quoteId: qid,
    title: name,
    client: { kind: biz ? "biz" : "person", name: biz ? q.custCeo || "" : q.customer || d.customer || "", bizname: biz ? q.customer || "" : "", bizno: q.custRegno || "", phone: q.phone || "", addr: "" },
    site: { addr: q.site || d.site || "", type: q.siteType ? SITE_TYPE[q.siteType] ?? "기타" : "", py: q.area || "" },
    work: { name, start: "", end: "" },
    items: (q.items ?? []).filter((it) => (it.name ?? "").trim()).map((it) => ({
      name: it.name ?? "", desc: it.spec ?? "", qty: it.qty ?? "", unit: it.unit ?? "", price: Math.round(num(it.price) * num(it.qty)), waste: "",
    })),
    vat: q.vat === "incl" ? "incl" : "excl",
    discount: s.discount + (q.roundDown ? s.sum - s.discount - s.total : 0),
    ...(okPay ? { pay: { dep, mid, bal, midWhen: stage(/중도/)?.when ?? "", balDays: 0 } } : {}),
  };
}
/** 계약 금액(참고): 항목 금액 합 − 할인 */
export const contractSum = (c: ContractData) => Math.max((c.items ?? []).reduce((s, it) => s + (typeof it.price === "number" ? it.price : num(it.price as unknown as string)), 0) - (c.discount ?? 0), 0);
