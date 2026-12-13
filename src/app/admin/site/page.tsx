import type { Metadata } from "next";
import { getSiteDataForAdmin } from "@/lib/siteData";
import AdminDashboard from "../AdminDashboard";

export const metadata: Metadata = {
  title: "홈페이지 내용",
  robots: { index: false, follow: false },
};

// 홈페이지 사진·가격·문구 편집. 매번 최신 데이터를 보여 줘야 하므로 캐시하지 않는다.
export const dynamic = "force-dynamic";

export default async function AdminSitePage() {
  const data = await getSiteDataForAdmin();
  return <AdminDashboard initialData={data} />;
}
