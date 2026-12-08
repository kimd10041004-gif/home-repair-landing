import type { Metadata } from "next";
import { notFound } from "next/navigation";
import FieldLogView from "@/components/FieldLogView";
import { getFieldLog, kstDayKey, kstTime, publicLog } from "@/lib/fieldLog";
import "../../dada.css";
import "../../dada-tools.css";

export const dynamic = "force-dynamic";

// 카톡·문자로 링크를 보내면 보이는 미리보기: 현장 이름 + 진행 상태, 최근 소식, 최신 현장 사진
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const log = await getFieldLog(id);
  if (!log) return { title: "현장 일지", robots: { index: false, follow: false } };
  const ck = log.checklist ?? [];
  const doneCk = ck.filter((c) => c.done).length;
  const state = log.status === "done" ? "공사 완료" : log.status === "working" ? (ck.length && doneCk ? `진행 중 · 공정 ${doneCk}/${ck.length}` : "철거 진행 중") : "공사 예정";
  const last = [...log.entries].reverse().find((e) => e.text);
  const description = last ? `${kstTime(last.at)} ${last.text.replace(/\s+/g, " ").slice(0, 70)}` : "공사 소식과 전후 사진을 이 링크에서 확인하세요.";
  const photos = log.entries.flatMap((e) => e.photos);
  const cover = [...photos].reverse().find((p) => p.phase === "after") ?? photos[photos.length - 1];
  const images = cover ? [{ url: cover.url, width: 1200, height: 900, alt: `${log.title} 현장 사진` }] : [{ url: "/dada/social.png", width: 1200, height: 630, alt: "다다철거" }];
  return {
    title: `${log.title} · 현장 일지`,
    description,
    robots: { index: false, follow: false },
    openGraph: { title: `${log.title} — ${state}`, description, siteName: "다다철거 현장 일지", type: "website", url: `/site/${id}`, images },
    twitter: { card: cover ? "summary_large_image" : "summary", title: `${log.title} — ${state}`, description, images: images.map((i) => i.url) },
  };
}

export default async function SitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const log = await getFieldLog(id);
  if (!log) notFound();
  return <FieldLogView log={publicLog(log)} today={kstDayKey(new Date().toISOString())} />;
}
