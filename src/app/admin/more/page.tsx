import type { Metadata } from "next";
import AdminMore from "./AdminMore";
import { currentActor } from "@/lib/actor";
import { allowed, routePerm, ROOT_ACTOR } from "@/lib/orgShared";
import { MORE_GROUPS } from "../adminLinks";

export const metadata: Metadata = { title: "더보기", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminMorePage() {
  const a = (await currentActor()) ?? ROOT_ACTOR;
  // 이 사람이 열 수 있는 메뉴만
  const groups = MORE_GROUPS.map((g) => ({ ...g, links: g.links.filter((l) => allowed(a, l.perm ?? routePerm(l.href))) })).filter((g) => g.links.length);
  return <AdminMore groups={groups} root={a.root} name={a.name} />;
}
