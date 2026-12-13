import type { Metadata, Viewport } from "next";
import AdminNav from "./AdminNav";

// 관리자 화면 전용: 휴대폰 홈 화면에 '다다 관리' 앱으로 추가할 수 있게 한다(아이폰 푸시 알림 조건).
export const metadata: Metadata = {
  manifest: "/admin.webmanifest",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "다다 관리", statusBarStyle: "default" },
};
export const viewport: Viewport = { themeColor: "#23392f" };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="admin-page min-h-screen bg-[#f3f1eb]">
      <AdminNav />
      {children}
    </div>
  );
}
