import type { Metadata } from "next";
import AdminToday from "./AdminToday";

export const metadata: Metadata = {
  title: "오늘",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

// 관리자 첫 화면: 오늘 할 일과 현장 흐름(상담 → 견적 → 착수 전 → 공사 중 → 완료).
export default function AdminHomePage() {
  return <AdminToday />;
}
