// 상담 신청 공용 타입·이름표 (화면과 서버가 같이 쓴다. 저장소 코드는 leads.ts)

export type LeadStatus = "new" | "contacted" | "visit" | "quoted" | "won" | "lost";
/** 목록·칩에 보이는 단계 이름(상담 탭 이름과 같다). 연락함·방문 예정은 '상담 중' 안의 세부 상태 */
export const LEAD_STAGE_LABEL: Record<LeadStatus, string> = { new: "새 문의", contacted: "상담 중", visit: "상담 중", quoted: "견적 보냄", won: "계약", lost: "보류·취소" };
/** 세부 상태가 단계 이름과 다를 때만 붙이는 말 */
export const leadSubStatus = (s: LeadStatus): string => (s === "contacted" ? "연락함" : s === "visit" ? "방문 예정" : "");

export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  new: "새 문의",
  contacted: "연락함",
  visit: "방문 예정",
  quoted: "견적 보냄",
  won: "계약",
  lost: "보류·취소",
};

/** 상담이 들어온 곳. 예전 신청(값 없음)은 홈페이지로 본다. */
export type LeadSource = "web" | "sellinhae" | "daangn" | "phone" | "referral" | "partner" | "etc";
export const LEAD_SOURCE_LABEL: Record<LeadSource, string> = {
  web: "홈페이지",
  sellinhae: "셀인해",
  daangn: "당근",
  phone: "전화·문자",
  referral: "소개",
  partner: "업체",
  etc: "기타",
};
export const LEAD_SOURCES = Object.keys(LEAD_SOURCE_LABEL) as LeadSource[];
export const leadSource = (l: { source?: LeadSource }): LeadSource => l.source ?? "web";

/** 진행 중으로 보는 상태(접수함 '진행 중' 칸, 관리자 홈 흐름 막대) */
export const OPEN_STATUSES: LeadStatus[] = ["new", "contacted", "visit", "quoted"];

export type LeadQuote = {
  kind: "store" | "home";
  type: string; // 화면에 보이는 유형 이름
  pyeong: number;
  total: number;
  pay: number;
  subsidy: number;
  summary: string;
};

export type LeadSubmission = {
  id: string;
  createdAt: string;
  name: string;
  phone: string;
  area: string;
  wantDate: string; // YYYY-MM-DD 또는 ""
  memo: string;
  photos: string[];
  quote: LeadQuote | null;
  consentAt: string; // 손님이 직접 낸 신청만. 사장님이 직접 넣은 상담은 ""
  source?: LeadSource;
  /** 직접 넣은 직원(org_people.id). 맡은 사람이 바뀌어도 넣은 사람은 진행 상황을 볼 수 있다(고치기는 맡은 사람만). 홈페이지 신청·사장님은 없음 */
  by?: string;
  /** 영업 연락할 곳에서 받은 일감이면 그곳(영업 실적·'내가 가져온 일'에 쓴다) */
  fromSales?: { id: string; name: string };
  /** 업체 명부(ptn_partners)의 업체에서 받은 일이면 그 업체. 견적서 '업체 기준'을 처음부터 고르고, 계약서·월 정산까지 이어진다 */
  partner?: { id: string; name: string };
  /** 업체가 홈페이지 업체 화면으로 맡긴 현장(partner_jobs.id). 업체 화면에 이 상담의 담당자·진행 단계가 보인다 */
  partnerJob?: string;
  /** 업체 화면에서 요청을 넣은 업체 담당자(이름·연락받을 번호). 손님 연락처가 아니다 */
  partnerContact?: { name: string; phone: string };
};

export type LeadState = {
  status: LeadStatus; note: string; siteId: string; updatedAt: string;
  /** 맡은 직원(org_people.id). 없으면 아직 안 맡김 */
  assignee?: string;
  /** 어느 회사·지점 상담인지. 예전 상담은 없음 → 다다철거 본점으로 본다 */
  company?: string; branch?: string;
  /** 방문 약속(2026-12-16T14:00, 서울 시각). 일정·오늘 화면에 뜬다 */
  visitAt?: string;
  /** 보낸 견적 금액(원, 선택) */
  quoteAmount?: number;
  /** 직원이 고친 손님 정보(처음 받은 신청은 그대로 두고 위에 덮어 보여 준다) */
  edits?: { name?: string; phone?: string; area?: string; memo?: string };
  /** 다음 연락 약속(2026-12-16T10:00, 서울 시각). 부재중이면 다시 걸 때. 계약·보류되면 지워진다 */
  nextAt?: string;
  /** 연락·진행 기록(오래된 것부터, 최근 60개). 누가 언제 무엇을 했는지 */
  log?: LeadLogItem[];
  /** 나중에 고친 '어느 업체 일인지'(처음 신청 파일은 그대로). "none"이면 업체 일이 아님으로 고친 것 */
  partnerSet?: { id: string; name: string } | "none";
  /** 이 상담으로 쓴 견적서·계약서(관리 화면 '계약·견적'). 번호·금액은 적을 때 값 */
  docs?: LeadDocs;
};

/** 상담에 이어 둔 견적서·계약서 */
export type LeadDocLink = { id: string; no: string; total?: number };
export type LeadDocs = { quote?: LeadDocLink; contract?: LeadDocLink };
/** 상담에 이어 붙일 서류 하나(API로 보내는 모양) */
export type LeadDocInput = { kind: "quote" | "contract"; id: string; no: string; total?: number };

/** 서류 링크 모양 검사: 견적서 id는 q…, 계약서 id는 계약서 앱 것(영문·숫자) */
export function cleanDocInput(v: unknown): LeadDocInput | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Record<string, unknown>;
  const kind = r.kind === "quote" || r.kind === "contract" ? r.kind : null;
  const id = typeof r.id === "string" && /^[A-Za-z0-9_-]{4,40}$/.test(r.id) ? r.id : "";
  const no = typeof r.no === "string" ? r.no.trim().slice(0, 40) : "";
  if (!kind || !id) return null;
  const total = typeof r.total === "number" && Number.isFinite(r.total) && r.total >= 0 && r.total < 1e11 ? Math.round(r.total) : undefined;
  return { kind, id, no, ...(total !== undefined ? { total } : {}) };
}
export const DOC_KIND_LABEL = { quote: "견적서", contract: "계약서" } as const;
/** 연락 기록에 남길 말: '견적서 DD-…(1,230,000원)' */
export const docLogText = (d: LeadDocInput) => `${DOC_KIND_LABEL[d.kind]} ${d.no || "새로"}${d.total ? ` (${d.total.toLocaleString("ko-KR")}원)` : ""}`;

/** 연락 기록 종류: 연락 결과 4가지 + 자동으로 남는 진행 기록 */
export type LeadContactKind = "call" | "noanswer" | "sms" | "chat";
export const LEAD_CONTACT_KINDS: LeadContactKind[] = ["call", "noanswer", "sms", "chat"];
export const LEAD_CONTACT_LABEL: Record<LeadContactKind, string> = { call: "통화함", noanswer: "안 받음", sms: "문자 보냄", chat: "채팅함" };
export type LeadLogItem = {
  at: string; // ISO
  by: string; // org_people.id 또는 p-root
  byName?: string;
  kind: LeadContactKind | "status" | "visit" | "next" | "doc" | "partner";
  text?: string;
};

/** 마지막으로 연락이 닿은 뒤 '안 받음'이 몇 번 이어졌는지 */
export function noAnswerStreak(log?: LeadLogItem[]): number {
  let n = 0;
  for (const x of [...(log ?? [])].reverse()) {
    if (x.kind === "noanswer") n++;
    else if (x.kind === "call" || x.kind === "sms" || x.kind === "chat") break;
  }
  return n;
}

/** 지금(서울) 기준 'YYYY-MM-DDTHH:mm' */
export function seoulNowMinute(now = Date.now()): string {
  return new Date(now + 9 * 3600_000).toISOString().slice(0, 16);
}
/** 다음 연락 때가 됐는지(지금 이전 또는 같은 시각) */
export const nextDue = (nextAt?: string, now = Date.now()): boolean => Boolean(nextAt && nextAt <= seoulNowMinute(now));

/** 방문 약속 글자: 12/16 오후 2시 */
export function visitText(v?: string): string {
  if (!v) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(v);
  if (!m) return "";
  const h = Number(m[4]);
  return `${Number(m[2])}/${Number(m[3])} ${h < 12 ? "오전" : "오후"} ${h % 12 || 12}시${m[5] !== "00" ? ` ${Number(m[5])}분` : ""}`;
}
export type Lead = LeadSubmission & LeadState & {
  /** 이 사람에게는 손님 이름·전화가 가려져 보임(손님 연락처 권한 없음) */
  piiHidden?: boolean;
};

