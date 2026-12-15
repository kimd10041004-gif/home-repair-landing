import type { Metadata } from "next";
import PartnerDashboard from "@/components/partner/PartnerDashboard";
import type { PartnerHome } from "@/lib/partnerShared";

export const metadata: Metadata = {
  title: "업체 계정 예시",
  robots: { index: false, follow: false },
};

// 업체 계정 화면 예시. 실제 업체·고객 데이터가 아니다(이름·번호 모두 가짜). 저장·취소 버튼은 동작하지 않는다.
const SAMPLE: PartnerHome = {
  me: { uid: "demo", name: "김담당", login: "demo", org_id: "demo", org_name: "예시 인테리어", discount_pct: 10, is_test: true },
  contact: { name: "다다철거", phone: "000-0000-0000" },
  jobs: [
    { id: "jdemo00001", status: "requested", data: { title: "예시 · ○○아파트 32평", addr: "성동구 ○○동", kind: "home", type: "apartment", py: 32, elevator: true, wish: "2026-12-22", est: { total: 3102000 }, by: "김담당" }, quote_total: null, owner_note: null, fieldlog_id: null, created_at: "2026-12-15T01:00:00Z", updated_at: "2026-12-15T01:00:00Z", contract: null,
      progress: { stage: "received" } },
    { id: "jdemo00002", status: "requested", data: { title: "예시 · ○○빌라 2층", addr: "광진구 ○○동", kind: "home", type: "apartment", py: 24, client: "박○○", memo: "욕실 2개, 베란다 확장 철거 포함", by: "김담당" }, quote_total: null, owner_note: null, fieldlog_id: null, created_at: "2026-12-14T02:00:00Z", updated_at: "2026-12-14T05:00:00Z", contract: null,
      progress: { stage: "visit", person: { name: "정예시", phone: "01000000001" }, next: { what: "방문 상담", when: "12/16 오후 2시" }, notes: [{ at: "2026-12-14T06:10:00Z", text: "방문 때 관리사무소에 엘리베이터 보양 미리 말해 두었어요", by: "김담당" }] } },
    { id: "jdemo00003", status: "requested", data: { title: "예시 · ○○동 카페 18평", addr: "마포구 ○○동", kind: "store", type: "food", py: 18, est: { total: 4455000 }, by: "김담당" }, quote_total: null, owner_note: "덕트 2m 추가해서 다시 계산했어요.", fieldlog_id: null, created_at: "2026-12-11T02:00:00Z", updated_at: "2026-12-12T02:00:00Z", contract: null,
      progress: { stage: "quoted", person: { name: "정예시", phone: "01000000001" }, quote: { no: "Q-예시-01", total: 4675000 } } },
    { id: "jdemo00004", status: "requested", data: { title: "예시 · ○○오피스텔 원룸", addr: "강서구 ○○동", kind: "home", type: "officetel", by: "이실장" }, quote_total: null, owner_note: null, fieldlog_id: null, created_at: "2026-12-08T02:00:00Z", updated_at: "2026-12-12T02:00:00Z", contract: null,
      progress: { stage: "signed", person: { name: "박예시", phone: "01000000002" }, next: { what: "공사 시작", when: "12/22" }, quote: { no: "Q-예시-02", total: 1419000 }, contract: { no: "DD-예시", state: "signed", start: "2026-12-22", end: "2026-12-23" } } },
    { id: "jdemo00005", status: "requested", data: { title: "예시 · ○○상가 1층", addr: "송파구 ○○동", kind: "store", type: "store", py: 30, by: "김담당" }, quote_total: null, owner_note: null, fieldlog_id: null, created_at: "2026-12-01T02:00:00Z", updated_at: "2026-12-14T02:00:00Z", contract: null,
      progress: { stage: "working", person: { root: true, name: "대표" }, next: { what: "공사 끝 예정", when: "12/17" }, quote: { total: 5280000 }, contract: { no: "DD-예시-2", state: "signed", start: "2026-12-14", end: "2026-12-17" } } },
  ],
};

export default function Page() {
  return (
    <div className="v9 v9-page papp">
      <PartnerDashboard home={SAMPLE} demo />
    </div>
  );
}
