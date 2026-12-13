// 예시 화면(/admin-demo) 전용 가짜 데이터. 실제 손님·업체 정보가 아니다. 날짜는 오늘 기준으로 만든다.
import type { Lead } from "@/lib/leadShared";
import type { FieldCheckItem, FieldLog } from "@/lib/fieldLog";

// fieldLog.ts는 서버 저장소 코드를 같이 불러오므로 체크리스트 기본값만 여기 둔다(같은 이름).
const defaultChecklist = (): FieldCheckItem[] => ["엘리베이터·복도 보양", "철거 작업", "폐기물 반출", "현장 청소·정리", "철거 후 사진"].map((label, i) => ({ id: `c${i + 1}`, label, done: false }));

const ymd = (n: number) => {
  const d = new Date(Date.now() + n * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(d);
};
const ago = (h: number) => new Date(Date.now() - h * 3600000).toISOString();
let n = 0;
const id = (p: string) => `${p}Demo${String(++n).padStart(4, "0")}xxxxxxxxxxxxxx`.slice(0, 24);

function lead(o: Partial<Lead> & Pick<Lead, "area" | "status">, hours: number, updHours = hours): Lead {
  return { id: id("L"), createdAt: ago(hours), name: "", phone: "", wantDate: "", memo: "", photos: [], quote: null, consentAt: ago(hours), note: "", siteId: "", updatedAt: ago(updHours), ...o };
}

export function demoLeads(): Lead[] {
  return [
    lead({ area: "예시 수원시 영통구 매탄동", status: "new", name: "예시 고객A", phone: "010-0000-0001", wantDate: ymd(9), quote: { kind: "home", type: "아파트 전체", pyeong: 25, total: 1750000, pay: 1750000, subsidy: 0, summary: "- 아파트 전체 철거 (25평 × 7만원): 1,750,000원" } }, 0.5),
    lead({ area: "예시 인천 연수구 연수동", status: "new", source: "daangn", memo: "상가 20평 원상복구 문의, 채팅으로 사진 받음", consentAt: "" }, 6),
    lead({ area: "예시 용인 수지구 풍덕천동", status: "quoted", source: "sellinhae", name: "예시 고객B", phone: "010-0000-0002", wantDate: ymd(25), consentAt: "", note: "33평, 엘베 있음. 견적 451만 보냄" }, 120, 80),
    lead({ area: "예시 서울 관악구 신림동", status: "contacted", source: "phone", name: "예시 고객C", phone: "010-0000-0003", consentAt: "" }, 30, 28),
    lead({ area: "예시 성남 분당구 정자동", status: "visit", name: "예시 고객D", phone: "010-0000-0004", wantDate: ymd(4) }, 50, 20),
    lead({ area: "예시 화성 동탄", status: "won", source: "referral", name: "예시 고객E", phone: "010-0000-0005", consentAt: "" }, 200, 150),
    lead({ area: "예시 부천 중동", status: "lost", name: "예시 고객F", phone: "010-0000-0006" }, 400, 300),
  ];
}

function site(title: string, o: Partial<FieldLog>): FieldLog {
  const checklist = defaultChecklist();
  return { id: id("S"), title, customer: "", scope: "", startDate: ymd(0), endDate: ymd(0), status: "scheduled", completedAt: "", plan: [], crewName: "", checklist, crewKey: "demo", createdAt: ago(100), updatedAt: ago(10), entries: [], ...o };
}

export function demoSites(): FieldLog[] {
  const done = defaultChecklist().map((c, i) => ({ ...c, done: i < 3 }));
  return [
    site("예시 동탄 아파트 전체 철거", { customer: "예시 고객E 고객님", startDate: ymd(0), endDate: ymd(2), status: "working", crewName: "예시팀장", checklist: done, plan: [{ date: ymd(0), text: "보양·주방 철거" }, { date: ymd(1), text: "욕실 철거·반출" }, { date: ymd(2), text: "청소·사진" }] }),
    site("예시 신림 상가 원상복구", { startDate: ymd(-6), endDate: ymd(-1), status: "working", crewName: "예시팀장" }),
    site("예시 정자동 욕실 철거", { startDate: ymd(2), endDate: ymd(2) }),
    site("예시 영통 원룸 철거", { startDate: ymd(-8), endDate: ymd(-7), status: "done", completedAt: ymd(-7), crewName: "예시팀장", checklist: defaultChecklist().map((c) => ({ ...c, done: true })) }),
  ];
}
