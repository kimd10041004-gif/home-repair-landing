// 계약·견적 보기(관리자 화면 '계약' 칸) 공용 타입·이름표.
// 자료는 계약서 앱(dada-contract) DB를 그대로 읽는다(db/docs_v1.sql). 여기서는 고치지 않는다.
// 이름표·계산식은 계약서 앱 원본(12/15 운영본: core.js·op.js·quote.js·catalog.js)과 같게 맞췄다. 원본 위치는 각 상수 위에 적었다.

export type DocReq = { status: string; viewed?: number | null; signed?: number | null; created?: number | null; expires?: number | null; signer?: string | null };

export type ContractSum = {
  id: string; no?: string; title?: string; status: string; date?: string; kind?: string;
  client?: string; clientKind?: string; addr?: string; start?: string; end?: string; workName?: string;
  sum?: number; vat?: string; signedAt?: number; created?: number; updated?: number; staff?: string[];
  req?: DocReq; idvAlert?: number; changes?: number; doneSign?: string; done?: boolean;
  /** docs_v5: 받은 돈 재료(팀장에게는 없음) */
  pmode?: string; pay?: { dep?: string | number; mid?: string | number; bal?: string | number; balDays?: string | number }; got?: number; ext?: number; extDue?: string;
};

export type QuoteSum = {
  id: string; no?: string; title?: string; customer?: string; site?: string; siteType?: string;
  total?: number; vatLabel?: string; date?: string; updated?: number; approved?: boolean; sample?: boolean; contractAt?: number;
};

export type DocList = { ok: boolean; role?: "owner" | "manager" | "leader" | null; canContract: boolean; canQuote: boolean; quoteOwn?: boolean; contracts: ContractSum[]; quotes: QuoteSum[] };

/** 계약 항목: price는 단가(원), 줄 금액 = 수량 × 단가 */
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
  payments?: { id?: string; at?: number; kind?: string; date?: string; amount?: number; method?: string; payer?: string; memo?: string }[];
  cancel?: { before?: number; after?: number; days?: number; refund?: number };
  late?: number; delay?: number; defectM?: number; confirmDays?: number; noticeDays?: number; tv?: number; tol?: number;
  waste?: string; wasteNote?: string; keep?: string; special?: string[];
  check?: Record<string, boolean | string>;
  consents?: Record<string, boolean>;
  staff?: string[]; crewDays?: Record<string, unknown>; crewWage?: Record<string, number>; schedMemo?: string;
  costs?: { id?: string; label?: string; amount?: number; memo?: string; proof?: string; vin?: number | string; nd?: boolean }[];
  sched?: { start?: string; end?: string };
  sup?: { name?: string; brand?: string; rep?: string; bizno?: string; addr?: string; phone?: string; lic?: string; ins?: string; insCo?: string; insLimit?: string; bank?: string; acct?: string; holder?: string };
  done?: { date?: string; memo?: string; signer?: string; who?: string; via?: string; at?: number; fix?: DoneFix[]; ck?: Record<string, unknown> };
  sub?: Record<string, unknown>; plumb?: { co?: string; who?: string }; pmode?: string; quoteNo?: string; linkNo?: string;
  signedAt?: number; signer?: string; reqLink?: string; reqAt?: number; created?: number; updated?: number;
  idv?: { at?: string; test?: boolean };
  _lim?: boolean;
};

export type DoneFix = { t?: string; amt?: string | number; due?: string; doneAt?: string };

export type ContractDetail = {
  ok: boolean; role: "owner" | "manager" | "leader"; status: string; updated?: number; data: ContractData;
  requests: DocReq[];
  idvLog: { at: number; result: string; src?: string; test?: boolean; party?: string; seen?: boolean; cur?: boolean }[];
  changes: { id?: string; by?: string; no: number; status: string; signer?: string; signed?: number; viewed?: number; created?: number; expires?: number; snap?: Record<string, unknown> }[];
  doneSigns: DocReq[];
  papers: { kind: string; status: string; signer?: string; signed?: number; viewed?: number; created?: number; applied?: boolean }[];
  access?: { status: string; created?: number; filled?: number; purge?: number; deleted?: number; reason?: string } | null;
  progress: { link?: { views: number; lastView?: number; created?: number } | null; posts: number };
  files: { kind: string; name?: string; size?: number; created?: number }[];
  /** docs_v8: 완료확인서 서명 여부·사람 등록 일당(대표만)·링크 서명이 내용과 안 맞는지 */
  extra?: { doneSig: boolean; doneSsig: boolean; supSig: boolean; files: number; wages: { name: string; wage: number; role?: string }[]; unmatched: boolean } | null;
  /** 이 계약서로 만든 현장 일지(같은 계약 번호). 볼 수 없으면 null */
  site?: { id: string; title: string; status: string } | null;
  /** 현장 일지를 만들 수 있는 사람인지 */
  canMakeSite?: boolean;
};

export type QuoteItem = { id?: string; key?: string; name?: string; spec?: string; qty?: string; unit?: string; price?: string; areaLink?: boolean;
  /** 고객 글 자동 채우기가 붙인 '확인할 것'(견적서 도구와 같음). 항목을 고치면 지워진다 */ check?: string; zone?: string };
export type QuoteData = {
  /** 쓴 직원(새 화면에서 만든 견적서). '맡은 것만' 견적 권한이 자기 견적서를 찾을 때 */
  by?: string;
  id?: string; no?: string; title?: string; customer?: string; site?: string; siteType?: string; total?: number; vatLabel?: string; date?: string; updatedAt?: number; device?: string;
  quote?: {
    title?: string; no?: string; date?: string; customer?: string; customerType?: string; custCeo?: string; custEmail?: string; custRegno?: string; phone?: string; bizKind?: string;
    site?: string; siteType?: string; area?: string; floor?: string; elevator?: string; parking?: string; workTime?: string; schedule?: string;
    items?: QuoteItem[]; stages?: { id?: string; name?: string; pct?: string; when?: string }[];
    vat?: string; discount?: string; roundDown?: boolean; validDays?: string; include?: string; exclude?: string; remarks?: string;
    proof?: string; proofWhen?: string; account?: string; tpl?: string; sample?: boolean; titleAuto?: boolean; approval?: { at?: number; sig?: unknown };
    /** 이 견적으로 계약서를 만든 때(견적서 도구 목록의 '계약서 만듦') */ contractAt?: number;
    /** 업체별 견적 기준을 적용한 견적서(새 관리 화면). 계약서 앱 견적서 도구는 이 칸을 쓰지 않고 그대로 둔다 */
    partner?: QuotePartner;
  };
};
export type QuoteDetail = { ok: boolean; updated?: number; data: QuoteData };
/** 견적서에 적용한 업체 기준: 업체·할인율(합계에 따라 할인 금액이 따라감, 손으로 고치면 auto=false) */
export type QuotePartner = { id: string; name: string; pct?: number; auto?: boolean };

/** 계약서 상태 */
// draft·request·signed는 계약서 앱 저장 함수(op_save)가 받는 세 가지(12/14 DB 함수에서 확인)
// 계약서 앱 목록 이름표(op.js LAB): 작성 중 · 서명 요청 · 서명 완료
export const CONTRACT_STATUS: Record<string, string> = { draft: "작성 중", request: "서명 요청", sent: "서명 요청", signed: "서명 완료", void: "취소", done: "공사 끝" };
/** 서명 요청·완료 확인·변경 계약 상태 */
export const REQ_STATUS: Record<string, string> = { pending: "서명 대기", sent: "서명 대기", viewed: "손님이 열어봄", signed: "서명 완료", void: "취소", expired: "기한 지남" };
export const reqText = (r?: DocReq | null): string => (!r ? "" : r.status === "pending" && r.viewed ? "손님이 열어봄" : REQ_STATUS[r.status] ?? r.status);

/** 부가세 표기(견적서 quote.js compute().label과 같은 말. 계약서 incl·none도 같은 말로) */
export const VAT_LABEL: Record<string, string> = { excl: "부가세 별도", add: "부가세 포함", incl: "부가세 포함", none: "부가세 미적용" };
/** 계약서 부가세 고르기(op.js s2) */
export const CONTRACT_VAT: Record<string, string> = { excl: "별도(10% 더함)", incl: "단가에 포함", none: "미적용" };
/** 견적서 부가세 고르기(quote.js 5단계) */
export const QUOTE_VAT: Record<string, [string, string]> = {
  excl: ["VAT 별도", "합계는 공급가액만 적고 ‘부가세 별도’로 표기해요. 부가세 포함 금액은 참고로 같이 찍혀요."],
  add: ["VAT 10% 더해서 청구", "공급가액 + 부가세 10% = 합계금액."],
  incl: ["단가에 VAT 포함", "입력한 단가에 부가세가 들어 있어요. 합계에서 공급가액·부가세를 나눠 적어요."],
  none: ["부가세 미적용", "간이과세자·면세 등 부가세를 따로 받지 않는 경우. 부가세 줄을 표시하지 않아요."],
};
export const CLIENT_KIND: Record<string, string> = { person: "개인", biz: "사업자" };
// core.js PAY_KIND
export const PAY_KIND: Record<string, string> = { dep: "계약금", mid: "중도금", bal: "잔금", etc: "기타", ext: "추가 공사" };
/** 입금 방법·비용 종류·증빙(계약서 앱 payDialog·COST_KIND·PROOFS와 같은 글자) */
export const PAY_METHODS = ["계좌이체", "현금", "카드", "기타"];
export const COST_KIND = ["폐기물 처리", "장비·차량", "자재", "식대", "기타"];
export const PROOFS = ["세금계산서", "카드", "현금영수증", "없음"];
/** 계약서 앱 vatIn·costParts: 세금계산서·카드·현금영수증이면 낸 돈의 1/11을 돌려받을 매입세액으로 뺀다 */
export function costParts(x: { label?: string; id?: string; amount?: number | string; proof?: string; vin?: number | string; nd?: boolean }): { supply: number; vat: number } {
  if (x.label === "하도급" && String(x.id ?? "").startsWith("sub-")) return { supply: num(x.amount), vat: 0 };
  const v = x.nd ? 0 : x.vin != null && x.vin !== "" ? num(x.vin) : PROOFS.slice(0, 3).includes(x.proof ?? "") ? Math.round(num(x.amount) / 11) : 0;
  return { supply: num(x.amount) - v, vat: v };
}
/** 완료확인서 확인 항목(계약서 앱 core.js DONE_CK와 같은 글) */
export function doneChecks(c: { kind?: string; tol?: number | string }): [string, string][] {
  return c.kind === "plumb"
    ? [["scope", "별지 1 범위의 설비 공사를 마쳤다"], ["press", "급수·급탕 배관 수압 시험에서 압력이 떨어지지 않았다"], ["drain", "배수 배관 통수 시험에서 새거나 막힌 곳이 없다"], ["work", "수전·보일러 등 기기가 정상 작동한다"], ["keep", "주변 마감·남기는 설비에 손상이 없다"], ["clean", "폐배관·폐자재를 반출하고 청소했다"]]
    : [["scope", "별지 1 범위의 철거를 마쳤다"], ["out", "철거물·폐기물을 현장 밖으로 반출했다"], ["clean", "1차 청소(쓸기·진공 청소)를 마쳤다"], ["tol", `철거면의 돌출 잔재가 ${num(c.tol)}mm 이하다`], ["keep", "남기는 물건·설비에 손상이 없다"], ["common", "공용부 보양재를 걷고 청소했다"]];
}
export const PAPER_KIND: Record<string, string> = { service: "용역 계약서", labor: "근로 계약서", partner: "업체 계약서", subcon: "하도급 계약서" };
/** 본인인증 결과(계약서 앱 기록표 idvlog-1.js와 같은 말) */
export const IDV_RESULT: Record<string, [string, "bad" | "good" | ""]> = {
  ok: ["본인인증 완료", "good"], name_mismatch: ["이름이 계약서와 다름", "bad"], birth_mismatch: ["생년월일이 계약서와 다름", "bad"],
  used: ["이미 쓴 인증으로 시도", "bad"], reset: ["고객이 다시 인증하려고 비움", ""], signed: ["서명 완료", "good"], cancel: ["인증 창을 닫음", ""],
  fail: ["인증을 마치지 못함", ""], not_verified: ["인증을 끝내지 않음", ""], stale: ["인증한 지 오래되어 다시 요청", ""], net: ["인터넷 연결 문제", ""], sdk: ["인증 창을 열지 못함", ""],
};
/** 착공 전 현장 확인표(op.js s4check, 계약서 별지 2). [키, 이름, 도움말] 순서 그대로 */
export const CHECK_ITEMS: [string, string, string][] = [
  ["mgmt", "관리사무소 공사신고·입주민 동의 완료", "도급인이 할 일입니다"],
  ["elev", "엘리베이터 사용 시간·차량 주차 위치 확인", ""],
  ["wall", "비내력벽·확장 철거 시 행위허가·신고 완료", "포함되면 허가서 사본을 받은 뒤 착수"],
  ["year", "준공 연도 확인", "2008년 이전이면 석면 의심 자재 점검"],
  ["photo", "기존 균열·누수 자국·파손 부위 촬영", "공용부 포함. 기존 하자 면책(제14조②)의 근거"],
  ["util", "전기·가스·수도 차단 위치와 남길 회로 확인", ""],
  ["keep", "남길 물건·설비 표시 확인", ""],
  ["breaker", "브레이커·콘크리트 절단기 5일 이상 사용 여부 확인", "해당하면 구청 특정공사 사전신고 대상인지 확인"],
  ["license", "1,500만원 이상이면 건설업 등록 확인", ""],
];
export const CHECK_LABEL: Record<string, string> = { ...Object.fromEntries(CHECK_ITEMS.map(([k, l]) => [k, l])), waste: "예상 폐기물량(톤)" };
/** 도급인 동의 항목(core.js 서명 화면 [필수] 줄). 계약서 판(tv) 2 이상은 6개, 1판은 4개 */
export const CONSENT_LABEL: Record<string, string> = {
  all: "계약서 전체 내용을 읽고 이해함", c3: "부가세·금액(제3조)", c11: "추가·변경 공사(제11조)", c15: "완료 확인·잔금(제4조·제15조)",
  c18: "청약 철회 안내(제18조)", priv: "개인정보 수집·이용 동의",
};
export const consentKeys = (tv?: number) => (num(tv) >= 2 ? ["all", "c3", "c11", "c15", "c18", "priv"] : ["all", "c15", "c18", "priv"]);
/** 현장 진입 정보 상태 */
export const ACCESS_STATUS: Record<string, string> = { pending: "손님 입력 기다림", filled: "입력됨", deleted: "지움" };
/** 첨부 사진 종류는 계약서 앱이 적은 이름 그대로(철거 전 내부 등) */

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

/** 견적 현장 유형(catalog.js TYPES·TYPE_ORDER). 운영 견적서도 이 네 가지 */
export const SITE_TYPE: Record<string, string> = { apt: "아파트", oneroom: "원룸", officetel: "오피스텔", store: "상가" };
const EXCL_COMMON = "사다리차·양중 (필요 시 고객 수배)\n석면 함유 자재 확인 시 해체·처리비 별도 협의\n견적 범위 밖 추가 철거 (현장 협의 후 진행)";
const INCL_HOME = "철거 인건비 및 장비\n철거 시 급·배수 캡 마감\n작업 후 기본 청소";
/** 견적 유형별 처음 값(catalog.js TYPES: 면적·엘리베이터·주차·작업 시간·포함·제외) */
export const QUOTE_TYPE_DEFAULTS: Record<string, { area: string; elevator: string; parking: string; workTime: string; include: string; exclude: string }> = {
  apt: { area: "32", elevator: "있음", parking: "가능", workTime: "평일 주간", include: INCL_HOME, exclude: "관리사무소 공사 신고 및 입주민 동의서\n" + EXCL_COMMON },
  oneroom: { area: "7", elevator: "없음 (계단 반출)", parking: "협의", workTime: "평일 주간", include: INCL_HOME, exclude: "건물주(임대인) 공사 승인\n" + EXCL_COMMON },
  officetel: { area: "12", elevator: "있음", parking: "협의", workTime: "평일 주간", include: INCL_HOME, exclude: "관리사무소 공사 신고 (작업 시간 제한 시 일정 조정)\n" + EXCL_COMMON },
  store: { area: "20", elevator: "있음", parking: "협의", workTime: "야간·주말", include: "철거 인건비 및 장비\n사업장 폐기물 반출·처리 (원상복구 평당 단가에 포함)\n철거 후 바닥 정리 및 기본 청소",
    exclude: "임대차 계약상 원상복구 범위 밖 시설\n항목에 없는 덕트·간판·외부 시설물\n원상복구 후 도장·바닥재 등 마감 공사\n건물 관리단 공사 신고\n" + EXCL_COMMON },
};
export const QUOTE_REMARKS = "현장 확인 기준 견적이며, 철거 중 숨은 하자가 나오면 협의 후 조정될 수 있습니다.";
/** 견적 단위(catalog.js UNITS) */
export const QUOTE_UNITS = ["평", "㎡", "m", "자", "식", "set", "EA", "개", "실", "구", "틀", "대", "회", "시간", "현장", "톤", "인", "일"];
/** 계약서 건물 유형(core.js TYPES). 계약서에는 한글 이름 그대로 적힌다 */
export const CONTRACT_SITE_TYPES = ["아파트", "빌라·다세대", "오피스텔", "원룸", "상가", "기타"];
/** 증빙(catalog.js PROOF·PROOF_WHEN) */
export const PROOF: Record<string, string> = { tax: "전자세금계산서 발행", cash: "현금영수증 발행", card: "카드 결제 가능", none: "증빙 미발행" };
export const PROOF_WHEN: Record<string, string> = { each: "대금 받을 때마다 발행", final: "잔금 입금 후 한 번에 발행", done: "작업 완료일 기준 발행" };
/** 계약서 폐기물 처리비(op.js s2) */
export const WASTE: Record<string, string> = { sep: "별도 정산", incl: "금액에 포함" };
/** 항목별 폐기물 표시(op.js s2) */
export const ITEM_WASTE: [string, string][] = [["", "폐기물 —"], ["포함", "폐기물 포함"], ["별도", "폐기물 별도"]];
/** 대금 지급 빠른 고르기(op.js s2): [계약, 중도, 잔금] */
export const PAY_PRESETS: [number, number, number][] = [[30, 0, 70], [50, 0, 50], [10, 40, 50], [0, 0, 100]];
export const payPresetLabel = (p: [number, number, number]) => (p[0] ? `계약 ${p[0]}${p[1] ? ` · 중도 ${p[1]}` : ""} · 잔금 ${p[2]}` : "완료 후 일시불");

// 견적서 숫자 읽기(quote.js toInt·toQty)
const toInt = (s: unknown) => { const n = parseInt(String(s ?? "").replace(/[^\d]/g, ""), 10); return Number.isFinite(n) ? n : 0; };
const toQty = (s: unknown) => { const n = parseFloat(String(s ?? "").replace(/[^\d.]/g, "")); return Number.isFinite(n) ? n : 0; };

export type QuoteCalc = { rows: { name: string; spec: string; unit: string; qty: number; price: number; amt: number }[]; sum: number; disc: number; net: number; supply: number; vat: number; total: number; ref: number; mode: string; label: string; discount: number };
/** 견적 합계(quote.js compute와 같은 식): 줄마다 반올림(수량×단가), 할인은 금액만(합계보다 크면 합계까지), 만원 미만 절사는 할인에 더함, 부가세 방식대로 합계 */
export function quoteSum(q: QuoteBody): QuoteCalc {
  const rows = (q.items ?? []).map((it) => { const qty = toQty(it.qty), price = toInt(it.price); return { name: it.name ?? "", spec: it.spec ?? "", unit: it.unit ?? "", qty, price, amt: Math.round(qty * price) }; })
    .filter((r) => r.name.trim() || r.amt);
  const sum = rows.reduce((a, r) => a + r.amt, 0);
  let disc = Math.min(toInt(q.discount), sum), net = sum - disc;
  if (q.roundDown) { const r = net % 10000; net -= r; disc += r; }
  const mode = q.vat || "excl";
  let supply = net, vat = 0, total = net, ref = 0;
  if (mode === "add") { vat = Math.round(net * 0.1); total = net + vat; }
  else if (mode === "incl") { supply = Math.round(net / 1.1); vat = net - supply; total = net; }
  else if (mode === "excl") ref = net + Math.round(net * 0.1);
  return { rows, sum, disc, net, supply, vat, total, ref, mode, label: VAT_LABEL[mode] ?? "", discount: disc };
}
/** 견적 제목 자동: "주소 유형 철거" */
// catalog.js TYPES[type].tpls의 공사명(철거 종류를 고르면 붙는 이름)
const TPL_TITLE: Record<string, Record<string, string>> = {
  apt: { full: "아파트 내부 전체 철거", bath: "아파트 욕실 철거", bathset: "아파트 욕실 철거·방수·설비", kitchen: "아파트 주방 철거", expand: "아파트 거실 확장", floor: "아파트 바닥재 철거" },
  oneroom: { full: "원룸 내부 전체 철거", bath: "원룸 욕실 철거", kitchen: "원룸 주방·붙박이장 철거", floor: "원룸 도배·바닥재 철거" },
  officetel: { full: "오피스텔 내부 전체 철거", bath: "오피스텔 욕실 철거", ubr: "오피스텔 UBR 욕실 철거", builtin: "오피스텔 빌트인·주방 철거" },
  store: { restore: "상가 원상복구 철거", food: "음식점 원상복구 철거", office: "사무실 인테리어 철거", partial: "상가 부분 철거" },
};
/** 견적 공사명 추천(quote.js autoTitle와 같은 식): "철거 종류 이름 (상가면 업종, 평수)" */
export const quoteAutoTitle = (q: QuoteBody & { tpl?: string }) => {
  const type = q.siteType ?? "apt";
  const base = TPL_TITLE[type]?.[q.tpl ?? ""] ?? `${SITE_TYPE[type] ?? "현장"} 철거`;
  const a = toQty(q.area);
  return base + (a ? ` (${type === "store" && q.bizKind ? `${q.bizKind}, ` : ""}${a.toLocaleString("ko-KR", { maximumFractionDigits: 1 })}평)` : "");
};

/** 비율 합(소수 둘째 자리까지). 33.3+33.3+33.4처럼 소수 비율을 더하면 컴퓨터 계산으로 99.99999…가 되는 일을 막는다(quote.js stageAmounts·DB numeric과 같은 결과) */
export const pctTotal = (xs: unknown[]) => Math.round(xs.reduce<number>((a, x) => a + num(x as string), 0) * 100) / 100;

/** 견적서 대금 단계 → 계약서 대금(계약금·중도금·잔금). 합이 100%가 아니거나 0·음수 단계가 있으면 undefined(계약서 기본 비율 그대로).
 *  - 1단계: 이름이 계약금·선금·착수면 계약금 100%, 아니면 잔금 100%(원본 op.js는 늘 잔금)
 *  - 4단계 이상: 원본은 버렸다. 첫 단계=계약금, 마지막=잔금, 사이 단계는 중도금으로 더하고 시점에 단계별로 적는다 */
export function payFromStages(stages: { name?: string; pct?: string; when?: string }[] | undefined): { pay: { dep: number; mid: number; bal: number; midWhen?: string }; plan?: string } | undefined {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const st = (stages ?? []).map((x) => ({ name: (x.name ?? "").trim(), when: (x.when ?? "").trim(), p: r2(num(x.pct)) })).filter((x) => x.p !== 0);
  if (!st.length || st.some((x) => !(x.p > 0)) || pctTotal(st.map((x) => x.p)) !== 100) return undefined;
  if (st.length === 1) return { pay: /계약|선금|착수/.test(st[0].name) ? { dep: 100, mid: 0, bal: 0 } : { dep: 0, mid: 0, bal: 100 } };
  const dep = st[0].p, mids = st.slice(1, -1);
  // 잔금은 100에서 뺀 값(소수 둘째 자리): 화면·DB 어디서 더해도 정확히 100
  const mid = r2(pctTotal(mids.map((x) => x.p)));
  const bal = mids.length ? r2(100 - dep - mid) : r2(100 - dep);
  if (!mids.length) return { pay: { dep, mid: 0, bal } };
  if (mids.length === 1) return { pay: { dep, mid, bal, midWhen: mids[0].when } };
  const each = (x: { name: string; when: string; p: number }, i: number) => `${x.name || `중도금${i + 1}`} ${x.p}%${x.when ? ` ${x.when}` : ""}`;
  const short = mids.map((x, i) => `${x.name || `중도금${i + 1}`} ${x.p}%`).join("·");
  return { pay: { dep, mid, bal, midWhen: short.length <= 40 ? short : `${mids.length}회 나눠 받음(특약 참고)` },
    plan: `대금 지급: ${st.map((x, i) => (i === 0 ? `${x.name || "계약금"} ${x.p}%${x.when ? ` ${x.when}` : ""}` : i === st.length - 1 ? `${x.name || "잔금"} ${x.p}%${x.when ? ` ${x.when}` : ""}` : each(x, i - 1))).join(", ")}` };
}

/** 견적서 → 새 계약서(op.js fromQuote와 같게, 아래 세 곳은 고침). 서버가 newContract 기본값(조건·공급자)을 채운다
 *  - 대금 비율: payFromStages(소수 비율 합 오차, 4단계 이상)
 *  - 수량이 소수라 '수량 × 단가'가 원 단위로 안 떨어지는 줄: 견적서는 줄마다 반올림하고 계약서는 안 해서 합계·부가세·대금이 견적서와 달라졌다.
 *    그 줄만 '1식 × 견적 금액'으로 옮기고 원래 수량·단가는 설명에 남긴다(계약서 합계 = 견적서 합계) */
const own = (m: Record<string, string>, k?: string) => (k && Object.prototype.hasOwnProperty.call(m, k) ? m[k] : "");
export function contractFromQuote(qid: string, d: QuoteData): ContractData & { quoteId: string; quoteNo: string; plan?: string } {
  const q = d.quote ?? {};
  const c = quoteSum(q);
  const biz = q.customerType === "biz";
  const py = num(q.area);
  const pp = payFromStages(q.stages);
  const fmtQ = (n: number) => n.toLocaleString("ko-KR", { maximumFractionDigits: 4 });
  return {
    quoteId: qid, quoteNo: q.no || d.no || "",
    client: biz ? { kind: "biz", bizname: q.customer || "", name: q.custCeo || "", bizno: q.custRegno || "", phone: q.phone || "" } : { kind: "person", name: q.customer || "", phone: q.phone || "" },
    site: { addr: q.site || "", type: own(SITE_TYPE, q.siteType) || "기타",
      ...(py > 0 ? { py: String(py), m2: String(Math.round(py * 3.3058 * 10) / 10) } : {}) },
    // 견적서 제목 끝의 '견적'은 계약서 공사명에 맞지 않아 뺀다(예: '○○ 아파트 철거 견적' → '○○ 아파트 철거')
    work: { name: (q.title || "").replace(/\s*견적(서)?\s*$/, "").trim() },
    items: c.rows.map((r) => {
      const waste = /폐기물 포함/.test(r.spec || "") ? "포함" : /폐기물 별도/.test(r.spec || "") ? "별도" : "";
      const qty = String(r.qty || "");
      if (num(qty) * r.price === r.amt) return { name: r.name || "", desc: r.spec || "", unit: r.unit || "식", qty, price: r.price, waste };
      const was = `${fmtQ(r.qty)}${r.unit || ""} × ${won(r.price)}`;
      return { name: r.name || "", desc: r.spec ? `${was} · ${r.spec}` : was, unit: "식", qty: "1", price: r.amt, waste };
    }),
    discount: c.disc,
    vat: own({ excl: "excl", add: "excl", incl: "incl", none: "none" }, q.vat) || "excl",
    ...(pp ? { pay: pp.pay } : {}),
    ...(pp?.plan ? { plan: pp.plan } : {}),
  };
}

/** 상담(홈페이지 문의)에서 계약서로 넘길 내용: 손님 이름·전화(연락처를 볼 수 있을 때만)·지역·평수·유형 */
export type LeadForDoc = { name?: string; phone?: string; area?: string; piiHidden?: boolean; quote?: { kind?: string; type?: string; pyeong?: number } | null };
export function siteTypeOfLead(l: LeadForDoc): string {
  const t = l.quote?.type ?? "";
  if (l.quote?.kind === "store") return "상가";
  return /아파트/.test(t) ? "아파트" : /빌라|다세대/.test(t) ? "빌라·다세대" : /오피스텔/.test(t) ? "오피스텔" : /원룸/.test(t) ? "원룸" : /상가|매장|사무실|음식/.test(t) ? "상가" : "";
}

type Prefill = ContractData & { quoteId?: string; quoteNo?: string };
/** 새 계약서 처음 값 만들기: 계약서 앱 기본값(blank) ← 견적서 내용 ← 비어 있는 칸만 상담 내용.
 *  견적서에 쓴 값은 상담 값으로 덮지 않는다. 연락처를 볼 수 없는 사람(piiHidden)에게는 전화를 채우지 않는다 */
export function contractPrefill<T extends Prefill>(blank: T, fq?: (ContractData & { quoteId: string; quoteNo: string; plan?: string }) | null, lead?: LeadForDoc | null): T {
  const out: T = { ...blank, client: { ...blank.client }, site: { ...blank.site }, work: { ...blank.work }, pay: { ...blank.pay }, special: [...(blank.special ?? [])] };
  if (fq) {
    const { plan, ...rest } = fq;
    Object.assign(out, rest, { client: { ...out.client, ...fq.client }, site: { ...out.site, ...fq.site }, work: { ...out.work, ...fq.work }, pay: fq.pay ? { ...out.pay, ...fq.pay } : out.pay, special: out.special });
    if (plan) { const sp = out.special ?? []; const i = sp.findIndex((x) => !x?.trim()); if (i >= 0) sp[i] = plan; else sp.push(plan); out.special = sp; }
  }
  if (lead) {
    const cl = out.client ?? {}, si = out.site ?? {};
    // 사업자 손님은 상담 이름이 대표자인지 알 수 없어 이름을 넣지 않는다
    if (cl.kind !== "biz" && !cl.name?.trim() && lead.name?.trim()) cl.name = lead.name.trim();
    if (!cl.phone?.trim() && !lead.piiHidden && lead.phone?.trim()) cl.phone = lead.phone.trim();
    if (!si.addr?.trim() && lead.area?.trim()) si.addr = lead.area.trim();
    const lp = Number(lead.quote?.pyeong) || 0;
    if (!(num(si.py) > 0) && lp > 0) { si.py = String(lp); si.m2 = String(Math.round(lp * 3.3058 * 10) / 10); }
    const lt = siteTypeOfLead(lead);
    if (!fq && lt) si.type = lt;
    out.client = cl; out.site = si;
  }
  return out;
}

/** 계약 금액(core.js calc와 같은 식): 항목 수량×단가 합 − 할인, 부가세 방식, 계약금·중도금·잔금(마지막 단계가 나머지), 인지세 */
export function contractCalc(c: ContractData) {
  const base = (c.items ?? []).reduce((a, it) => a + num(it.qty) * num(it.price), 0) - num(c.discount);
  let supply: number, vat: number, total: number;
  if (c.vat === "excl") { supply = base; vat = Math.round(base * 0.1); total = supply + vat; }
  else if (c.vat === "incl") { total = base; supply = Math.round(base / 1.1); vat = total - supply; }
  else { supply = base; vat = 0; total = base; }
  const p = c.pay ?? {};
  const keys = (["dep", "mid", "bal"] as const).filter((k) => num(p[k]) > 0);
  const pays = { dep: 0, mid: 0, bal: 0 };
  let acc = 0;
  keys.forEach((k, i) => { if (i === keys.length - 1) pays[k] = total - acc; else { pays[k] = Math.round((total * num(p[k])) / 100); acc += pays[k]; } });
  // 비율 합은 소수 둘째 자리까지(DB 서명 요청 검사와 같은 값). 금액 계산은 원본 그대로
  const pct = pctTotal([p.dep, p.mid, p.bal]);
  const stamp = total > 1e7 ? (total <= 3e7 ? 20000 : total <= 5e7 ? 40000 : total <= 1e8 ? 70000 : total <= 1e9 ? 150000 : 350000) : 0;
  return { base, supply, vat, total, pays, pct, stamp };
}
/** 계약 금액(합계) */
export const contractSum = (c: ContractData) => contractCalc(c).total;

/** 서명 요청 전에 채워야 하는 칸(계약서 앱 missing(c, true) 중 화면에서 볼 수 있는 것. 공급자·사장님 서명은 서버가 봄).
 *  sec는 계약서 고치기 화면의 칸 위치(#sec-…)로 바로 가기용 */
export function contractMissing(c: Partial<ContractData>): { label: string; sec: string }[] {
  const k = contractCalc(c as ContractData), m: { label: string; sec: string }[] = [];
  if (!c.site?.addr?.trim()) m.push({ label: "현장 주소", sec: "site" });
  if (!c.work?.start || !c.work?.end) m.push({ label: "공사 기간", sec: "work" });
  if (!(k.total > 0)) m.push({ label: "공사 금액", sec: "items" });
  if (k.pct !== 100) m.push({ label: "지급 비율 100%", sec: "pay" });
  return m;
}

// ── 받은 돈·남은 돈(계약서 앱 core.js payState + op.js 추가 공사 판과 같은 규칙) ─────────────
// 받은 돈을 계약금 → 중도금 → 잔금 → 추가 공사 순서로 채운다. 기한이 지나도 남아 있으면 연체.
// 기한: 계약금 = 계약일, 중도금 = 공사 끝나는 날, 잔금 = 공사 끝나는 날 + 잔금 기한(일), 추가 공사 = 확인서의 가장 이른 받는 날(없으면 잔금 기한)
export type PayStage = { key: "dep" | "mid" | "bal" | "ext"; label: string; amt: number; paid: number; rem: number; due: string; over: boolean };
export type PayState = { total: number; got: number; out: number; extra: number; over: number; stages: PayStage[]; next?: PayStage };
export type PayInput = { total: number; pay?: { dep?: string | number; mid?: string | number; bal?: string | number; balDays?: string | number }; got: number; date?: string; end?: string; ext?: number; extDue?: string };

export function addDaysYmd(s: string, n: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return "";
  const d = new Date(`${s}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function payState(x: PayInput, today: string): PayState {
  const p = x.pay ?? {};
  const keys = (["dep", "mid", "bal"] as const).filter((k) => num(p[k]) > 0);
  const amts: Record<PayStage["key"], number> = { dep: 0, mid: 0, bal: 0, ext: Math.max(0, num(x.ext)) };
  let acc = 0;
  keys.forEach((k, i) => { if (i === keys.length - 1) amts[k] = x.total - acc; else { amts[k] = Math.round((x.total * num(p[k])) / 100); acc += amts[k]; } });
  const end = x.end && /^\d{4}-\d{2}-\d{2}$/.test(x.end) ? x.end : "";
  const bd = end ? addDaysYmd(end, num(p.balDays)) : "";
  const due: Record<PayStage["key"], string> = { dep: x.date ?? "", mid: end, bal: bd, ext: x.extDue || bd };
  let left = Math.max(0, x.got);
  const stages = (["dep", "mid", "bal", "ext"] as const).filter((k) => amts[k] > 0).map((k) => {
    const amt = amts[k], paid = Math.min(amt, left);
    left -= paid;
    const rem = amt - paid;
    return { key: k, label: k === "ext" ? "추가 공사" : PAY_KIND[k], amt, paid, rem, due: due[k], over: rem > 0 && Boolean(due[k]) && due[k] < today };
  });
  const total = x.total + amts.ext;
  return { total, got: x.got, out: Math.max(0, total - x.got), extra: Math.max(0, x.got - total), over: stages.filter((s) => s.over).reduce((a, s) => a + s.rem, 0), stages, next: stages.find((s) => s.rem > 0) };
}
/** 목록 한 줄의 받은 돈 상태. 계약서 앱 목록처럼 서명 끝난 계약서만(설비 업체 계약 제외), 금액을 볼 수 있는 사람에게만 */
export function payOfSum(c: ContractSum, today: string): PayState | null {
  if (c.status !== "signed" || typeof c.sum !== "number" || !c.sum || typeof c.got !== "number") return null;
  if (c.kind === "plumb" && c.pmode !== "sub") return null;
  return payState({ total: c.sum, pay: c.pay, got: c.got, date: c.date, end: c.end, ext: c.ext, extDue: c.extDue }, today);
}
/** 계약서 앱 목록 paytag와 같은 말: '미수 ○원 · 잔금 12/20까지' / '연체 ○원 · 잔금 12/10 지남' / '완납' */
export function payTag(ps: PayState): { text: string; tone: "done" | "due" | "over" } {
  if (!ps.out) return { text: "다 받음", tone: "done" };
  // 기한 지난 돈이 있으면 그 돈과 단계를 먼저(남은 돈 전체를 '지남'으로 읽지 않게)
  const o = ps.stages.find((s) => s.over);
  if (o) return { text: `기한 지남 ${won(ps.over)} · ${o.label} ${dayShort(o.due)}${ps.out > ps.over ? ` · 남은 돈 ${won(ps.out)}` : ""}`, tone: "over" };
  const n = ps.next;
  return { text: `받을 돈 ${won(ps.out)}${n ? ` · ${n.label}${n.due ? ` ${dayShort(n.due)}까지` : ""}` : ""}`, tone: "due" };
}
/** 오늘 날짜(한국 시간) YYYY-MM-DD */
export const ymdKst = (ms: number) => new Date(ms + 9 * 3600000).toISOString().slice(0, 10);

/** 금액 한글(견적서 도구 hangul과 같음): 1230000 → "일백이십삼만" (견적서에 "일금 …원정") */
export function wonHangul(n: number): string {
  n = Math.floor(Math.max(0, n));
  if (n === 0) return "영";
  const d = ["", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"], small = ["", "십", "백", "천"], big = ["", "만", "억", "조"];
  let s = "", i = 0;
  while (n > 0) {
    let chunk = n % 10000, c = "", k = 0;
    if (chunk) { while (chunk > 0) { const dig = chunk % 10; if (dig) c = d[dig] + small[k] + c; chunk = Math.floor(chunk / 10); k++; } s = c + big[i] + s; }
    n = Math.floor(n / 10000); i++;
  }
  return s;
}
/** 단계별 금액(견적서 도구 stageAmounts와 같음): 비율 합이 100이면 천 원 아래 버리고 끝 단계가 나머지 */
export function stageAmounts(stages: { pct?: string }[], total: number): { amounts: number[]; sumPct: number } {
  const pcts = stages.map((s) => toQty(s.pct));
  const sumPct = Math.round(pcts.reduce((a, b) => a + b, 0) * 100) / 100;
  if (sumPct === 100 && stages.length) {
    const out = pcts.map((p) => Math.floor((total * p) / 100 / 1000) * 1000);
    out[out.length - 1] = total - out.slice(0, -1).reduce((a, b) => a + b, 0);
    return { amounts: out, sumPct };
  }
  return { amounts: pcts.map((p) => Math.round((total * p) / 100)), sumPct };
}
/** 견적 유효기간 끝나는 날(견적서 도구 validity와 같음): "2026. 12. 29.까지 (14일)" */
export function quoteValidity(date?: string, validDays?: string): string {
  const n = toInt(validDays), m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? "");
  if (!n || !m) return "";
  const dt = new Date(+m[1], +m[2] - 1, +m[3] + n);
  return `${dt.getFullYear()}. ${dt.getMonth() + 1}. ${dt.getDate()}.까지 (${n}일)`;
}
/** 현장 유형별 면적 칸 이름(catalog.js areaLabel) */
export const AREA_LABEL: Record<string, string> = { apt: "면적 (공급 평형)", oneroom: "면적 (전용 평)", officetel: "면적 (전용 평)", store: "면적 (전용 평)" };
/** 견적서 도구 선택지(승강기·작업 시간·주차·업종·지급 시점). 빈 값 = 표시 안 함 */
export const QUOTE_ELEVATOR = ["있음", "없음 (계단 반출)", "사다리차 필요"];
export const QUOTE_WORKTIME = ["평일 주간", "야간", "주말", "야간·주말", "협의"];
export const QUOTE_PARKING = ["가능", "불가 (원거리 대기)", "협의"];
export const QUOTE_BIZKIND = ["음식점", "카페", "주점", "사무실", "학원", "병원·의원", "미용실", "매장(판매점)", "헬스·필라테스", "PC방"];
export const QUOTE_WHEN = ["계약 시", "착공 당일", "작업 중간", "작업 완료 후", "작업 완료 확인 후 3일 이내"];
/** 견적서 도구 결제 일정 빠른 선택(30·70, 50·50, 10·40·50, 일시불) */
export function stagePreset(sp: string): { name: string; pct: string; when: string }[] {
  const p = sp.split(",");
  const names = p.length === 1 ? ["완료 후 일시불"] : p.length === 2 ? ["계약금", "잔금"] : ["계약금", "중도금", "잔금"];
  const whens = p.length === 1 ? ["작업 완료 후"] : p.length === 2 ? ["계약 시", "작업 완료 후"] : ["계약 시", "작업 중간", "작업 완료 후"];
  return p.map((v, i) => ({ name: names[i], pct: v, when: whens[i] }));
}
/** 증빙 경고(견적서 도구 updateProofUI와 같은 문구 뜻) */
export function proofAlert(q: QuoteBody): string {
  if (q.proof !== "tax") return "";
  if (q.customerType !== "biz") return "손님이 개인이면 세금계산서 대신 현금영수증을 주로 발행해요. 사업자 손님이면 손님 구분에서 ‘사업자’를 고르고 사업자등록번호를 넣어 주세요.";
  if (!String(q.custRegno ?? "").trim()) return "세금계산서를 발행하려면 손님 사업자등록번호가 필요해요.";
  if (!String(q.custEmail ?? "").trim()) return "전자세금계산서를 받을 손님 이메일이 비어 있어요.";
  if (q.vat === "none") return "세금계산서를 발행하면서 ‘부가세 미적용’으로 되어 있어요. 일반과세자라면 부가세 방식을 다시 확인해 주세요.";
  return "";
}

/** 완료확인서 잔금 계산(계약서 앱 core.js doneCalc): 보수비만큼 잔금에서 남겨 두고, 보수를 마치면 받는다 */
export function doneCalc(c: ContractData) {
  const k = contractCalc(c), dn = c.done ?? {}, bal = num(c.pay?.bal) ? k.pays.bal : 0;
  const fx = (dn.fix ?? []).filter((x) => String(x?.t ?? "").trim());
  const held = Math.min(bal, fx.filter((x) => !x.doneAt).reduce((a, x) => a + num(x.amt), 0));
  const heldAll = Math.min(bal, fx.reduce((a, x) => a + num(x.amt), 0));
  return { bal, held: heldAll, open: held, now: bal - heldAll };
}
/** 일정 기간(계약서 앱 schedOf)과 사람별 인건비(crewOf): 이 현장 일당·일한 날이 없으면 사람 등록 일당·일정 날수 */
export function crewOf(c: ContractData, wages: { name: string; wage: number }[]) {
  const st = c.sched?.start || c.work?.start || "", en = c.sched?.end || c.work?.end || st;
  const days = st ? Math.round((Date.parse(`${en || st}T00:00:00Z`) - Date.parse(`${st}T00:00:00Z`)) / 864e5) + 1 : 0;
  return (c.staff ?? []).map((name) => {
    const dd = c.crewDays && c.crewDays[name] != null ? num(c.crewDays[name] as number) : days;
    const w = c.crewWage && c.crewWage[name] != null ? num(c.crewWage[name]) : num(wages.find((x) => x.name === name)?.wage);
    return { name, days: dd, wage: w, cost: dd * w, ownWage: !!(c.crewWage && c.crewWage[name] != null), ownDays: !!(c.crewDays && c.crewDays[name] != null) };
  });
}
