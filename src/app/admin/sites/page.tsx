import type { Metadata } from "next";
import SitesList from "./SitesList";

export const metadata: Metadata = { title: "현장 일지 관리", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function AdminSitesPage() {
  return <SitesList />;
}
