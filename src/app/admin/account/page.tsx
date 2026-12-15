import type { Metadata } from "next";
import Account from "./Account";

export const metadata: Metadata = { title: "내 계정", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default function AccountPage() {
  return <Account />;
}
