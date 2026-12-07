import type { Metadata } from "next";
import { notFound } from "next/navigation";
import FieldLogView from "@/components/FieldLogView";
import { getFieldLog, kstDayKey, publicLog } from "@/lib/fieldLog";
import "../../dada.css";
import "../../dada-tools.css";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const log = await getFieldLog(id);
  return {
    title: log ? `${log.title} · 현장 일지` : "현장 일지",
    description: "다다철거 고객 전용 현장 일지",
    robots: { index: false, follow: false },
    openGraph: { title: log ? `${log.title} · 다다철거 현장 일지` : "다다철거 현장 일지", description: "공사 소식과 전후 사진을 이 링크에서 확인하세요." },
  };
}

export default async function SitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const log = await getFieldLog(id);
  if (!log) notFound();
  return <FieldLogView log={publicLog(log)} today={kstDayKey(new Date().toISOString())} />;
}
