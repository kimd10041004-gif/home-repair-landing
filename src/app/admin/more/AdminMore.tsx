"use client";

import { useRouter } from "next/navigation";
import PushToggle from "../PushToggle";
import { MORE_GROUPS, type MoreGroup } from "../adminLinks";
import { Group, Page, PageHead, Row, SectionBadge, ghostOnWhite, sectionOf } from "../ds";

export default function AdminMore({ groups = MORE_GROUPS, root = true, name = "사장님" }: { groups?: MoreGroup[]; root?: boolean; name?: string }) {
  const router = useRouter();
  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }
  return (
    <Page>
      <PageHead section="more" title="더보기" />
      <div className="flex items-center gap-3 rounded-2xl bg-white p-4">
        <span aria-hidden className="grid h-12 w-12 place-items-center rounded-full bg-[#eaf1ec] text-[18px] font-bold text-[#23392f]">{name.slice(0, 1)}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-bold">{name}</span>
          <span className="block text-[14px] text-[#8b95a1]">{root ? "사장님 계정 · 모든 권한" : "직원 계정"}</span>
        </span>
      </div>
      {groups.map((g) => (
        <Group key={g.title} title={g.title} footer={g.note || undefined}>
          {g.links.map((l) => l.external ? (
            <li key={l.label}>
              <a href={l.href} target="_blank" rel="noopener noreferrer" className="flex min-h-[60px] items-center gap-3 px-4 py-3 active:bg-[#f9fafb]">
                <SectionBadge section="contract" size={36} />
                <span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold">{l.label}</span><span className="block truncate text-[14px] text-[#6b7684]">{l.desc}</span></span>
                <span aria-hidden className="shrink-0 text-[#b0b8c1]">↗</span><span className="sr-only">(새 창)</span>
              </a>
            </li>
          ) : <Row key={l.label} title={l.label} sub={l.desc} href={l.href} lead={<SectionBadge section={sectionOf(l.href)} size={36} />} />)}
        </Group>
      ))}
      <section className="grid gap-2">
        <h2 className="px-1 text-[15px] font-bold">이 휴대폰</h2>
        <PushToggle />
        {!root && <p className="px-1 text-[13px] leading-snug text-[#8b95a1]">내가 볼 수 있는 일만 알려요(맡은 상담, 승인 요청 결과 등).</p>}
      </section>
      <button type="button" onClick={() => void logout()} className={`${ghostOnWhite} w-full text-[#6b7684]`}>로그아웃</button>
    </Page>
  );
}
