import type { Metadata } from "next";
import StaffPerson from "./StaffPerson";

export const metadata: Metadata = { title: "직원", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function StaffPersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StaffPerson id={id} />;
}
