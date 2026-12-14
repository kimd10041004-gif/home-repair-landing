import type { Metadata } from "next";
import { Suspense } from "react";
import { currentActor } from "@/lib/actor";
import { canAt, DEFAULT_BRANCH, DEFAULT_COMPANY, myCrewName } from "@/lib/orgShared";
import SitesList from "./SitesList";
import { Skeleton } from "../ds";

export const metadata: Metadata = { title: "현장", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminSitesPage() {
  const a = await currentActor();
  // 새 현장은 회사 전체 현장을 고칠 수 있는 사람만(팀장은 맡은 현장만 고친다)
  const canAdd = Boolean(a && canAt(a, "site.edit", { company: DEFAULT_COMPANY, branch: DEFAULT_BRANCH, team: null, owner: null }));
  return (
    <Suspense fallback={<div className="mx-auto max-w-2xl px-4 pt-5"><Skeleton rows={4} /></div>}>
      <SitesList canAdd={canAdd} crew={a && !canAdd ? myCrewName(a) : null} linked={Boolean(a && !a.root && a.appName)} />
    </Suspense>
  );
}
