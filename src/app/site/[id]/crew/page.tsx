import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getFieldLog, publicLog, sameKey } from "@/lib/fieldLog";
import CrewPoster from "./CrewPoster";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "현장 소식 올리기", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function CrewPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const { id } = await params;
  const k = (await searchParams).k;
  const key = typeof k === "string" ? k : "";
  const log = await getFieldLog(id);
  if (!log || !sameKey(key, log.crewKey)) notFound();
  return <CrewPoster initial={publicLog(log)} crewKey={key} addr={log.addr ?? ""} />;
}
