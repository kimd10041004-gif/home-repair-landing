import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import DemoShell from "../DemoShell";
import { DEFAULT_SITE_DATA } from "@/lib/siteData";

export const metadata: Metadata = { title: "관리자 예시 화면", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// 미리보기 배포에서만 여는 예시 화면. 운영(bandeutjipsuri.co.kr)에서는 없는 주소로 막는다.
export default async function AdminDemoPage({ params }: { params: Promise<{ p?: string[] }> }) {
  if (process.env.VERCEL_ENV === "production") notFound();
  const { p } = await params;
  return (
    <Suspense fallback={null}>
      <DemoShell path={p ?? []} siteData={(p ?? [])[0] === "site" ? DEFAULT_SITE_DATA : undefined} />
    </Suspense>
  );
}
