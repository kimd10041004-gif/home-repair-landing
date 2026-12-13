import type { Metadata } from "next";
import AdminMore from "./AdminMore";

export const metadata: Metadata = { title: "더보기", robots: { index: false, follow: false } };

export default function AdminMorePage() {
  return <AdminMore />;
}
