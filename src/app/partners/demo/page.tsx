import type { Metadata } from "next";
import PartnerDashboard from "@/components/partner/PartnerDashboard";
import type { PartnerHome } from "@/lib/partnerShared";

export const metadata: Metadata = {
  title: "업체 계정 예시",
  robots: { index: false, follow: false },
};

// 업체 계정 화면 예시. 실제 업체·고객 데이터가 아니다. 저장·취소 버튼은 동작하지 않는다.
const SAMPLE: PartnerHome = {
  me: { uid: "demo", name: "김담당", login: "demo", org_id: "demo", org_name: "예시 인테리어", discount_pct: 10, is_test: true },
  jobs: [
    { id: "jdemo00001", status: "requested", data: { title: "예시 · ○○아파트 32평", addr: "성동구 ○○동", kind: "home", type: "apartment", py: 32, elevator: true, wish: "2026-12-22", est: { total: 3102000 }, by: "김담당" }, quote_total: null, owner_note: null, fieldlog_id: null, created_at: "2026-12-13T05:00:00Z", updated_at: "2026-12-13T05:00:00Z", contract: null },
    { id: "jdemo00002", status: "quoted", data: { title: "예시 · ○○동 카페 18평", addr: "마포구 ○○동", kind: "store", type: "food", py: 18, est: { total: 4455000 }, by: "김담당" }, quote_total: 4675000, owner_note: "덕트 2m 추가해서 다시 계산했어요. 계약서는 문자로 보낼게요.", fieldlog_id: null, created_at: "2026-12-11T02:00:00Z", updated_at: "2026-12-12T02:00:00Z", contract: { status: "sent" } },
    { id: "jdemo00003", status: "working", data: { title: "예시 · ○○오피스텔 원룸", addr: "강서구 ○○동", kind: "home", type: "officetel", by: "이실장" }, quote_total: 1419000, owner_note: null, fieldlog_id: "sample", created_at: "2026-12-08T02:00:00Z", updated_at: "2026-12-12T02:00:00Z", contract: { status: "signed", no: "DD-예시" } },
  ],
};

export default function Page() {
  return (
    <div className="v9 v9-page papp">
      <PartnerDashboard home={SAMPLE} demo />
    </div>
  );
}
