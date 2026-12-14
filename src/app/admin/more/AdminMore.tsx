"use client";

// '전체' 화면: 아래 탭에 없는 모든 메뉴를 일 묶음(일 받기 → 견적·계약 → 현장 → 돈 → 사람·관리)으로 한 화면에.
// 타일 하나 = 화면 하나. 빨간 숫자는 오늘 화면 자료(새 문의, 오늘 연락할 곳, 승인할 것, 업체 할 일).
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PushToggle from "../PushToggle";
import { ACCOUNT_LINK, MORE_GROUPS, type MoreGroup, type MoreLink } from "../adminLinks";
import { Group, Icon, Page, Row, SECTIONS, ask, sectionOf, type IconName, type SectionKey } from "../ds";
import type { TodayData } from "@/lib/todayShared";

type Counts = Partial<Record<NonNullable<MoreLink["count"]>, number>>;

function Tile({ l, count }: { l: MoreLink; count?: number }) {
  const sec = (l.section as SectionKey) ?? sectionOf(l.href);
  const sc = SECTIONS[sec] ?? SECTIONS.more;
  const name = l.short ?? l.label;
  const inner = (
    <>
      {count ? <span className="absolute right-2 top-2 min-w-5 rounded-full bg-[#f04452] px-1.5 text-center text-[11px] font-bold leading-5 text-white tabular-nums" aria-label={`${count}건`}>{count > 99 ? "99+" : count}</span> : null}
      <span aria-hidden className="grid h-10 w-10 place-items-center rounded-xl" style={{ background: sc.tint, color: sc.color }}>
        <Icon name={(l.icon as IconName) ?? sc.icon} size={22} />
      </span>
      <span className="text-[13px] font-semibold leading-tight tracking-[-0.02em] text-[#191f28]">{name}</span>
      {l.external && <span className="-mt-0.5 flex items-center gap-0.5 text-[10.5px] font-medium text-[#8b95a1]">계약서 앱<Icon name="ext" size={10} /></span>}
    </>
  );
  const cls = "relative flex min-h-[96px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-white px-1 py-3 text-center shadow-[0_1px_3px_rgba(17,24,39,0.05)] transition-transform active:scale-[0.96]";
  return l.external
    ? <a href={l.href} target="_blank" rel="noopener noreferrer" className={cls} aria-label={`${l.label} (계약서 앱, 새 창)`}>{inner}</a>
    : <Link href={l.href} className={cls}>{inner}</Link>;
}

export default function AdminMore({ groups = MORE_GROUPS, root = true, name = "사장님" }: { groups?: MoreGroup[]; root?: boolean; name?: string }) {
  const router = useRouter();
  const [counts, setCounts] = useState<Counts>({});
  useEffect(() => {
    let live = true;
    fetch("/api/admin/today", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d: TodayData | null) => {
      if (!live || !d) return;
      setCounts({
        leads: d.leads?.filter((x) => x.status === "new").length || 0,
        sales: d.sales?.length || 0,
        approvals: d.approvals || 0,
        ptn: d.ptn?.filter((x) => x.tone !== "info").length || 0,
      });
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  async function logout() {
    if (!(await ask({ title: "로그아웃할까요?", text: "다시 들어올 때 아이디·비밀번호를 넣어야 해요.", ok: "로그아웃" }))) return;
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }
  return (
    <Page>
      <header className="grid gap-3">
        <h1 className="text-[26px] font-bold leading-[34px] tracking-[-0.02em]">전체</h1>
        <button type="button" onClick={() => window.dispatchEvent(new Event("admin:search"))}
          className="flex h-12 items-center gap-2 rounded-xl bg-white px-3.5 text-left text-[15px] text-[#8b95a1] shadow-[0_1px_3px_rgba(17,24,39,0.05)] active:bg-[#f9fafb]">
          <Icon name="search" size={18} />메뉴·손님·현장·업체 찾기
        </button>
      </header>
      {groups.map((g) => (
        <section key={g.title} className="grid gap-2">
          <h2 className="px-1 text-[15px] font-bold text-[#4e5968]">{g.title}</h2>
          <ul className="grid grid-cols-3 gap-2 min-[400px]:grid-cols-4">
            {g.links.map((l) => <li key={l.label}><Tile l={l} count={l.count ? counts[l.count] : undefined} /></li>)}
          </ul>
          {g.note && g.links.some((l) => l.external) && <p className="px-1 text-[12.5px] leading-snug text-[#8b95a1]">{g.note}</p>}
        </section>
      ))}
      <Group title="내 계정·이 휴대폰">
        <Row title={name} sub={root ? "사장님 계정 · 모든 권한" : "직원 계정 · 비밀번호 바꾸기"} href={ACCOUNT_LINK.href}
          lead={<span aria-hidden className="grid h-10 w-10 place-items-center rounded-full bg-[#eaf1ec] text-[16px] font-bold text-[#23392f]">{name.slice(0, 1)}</span>} />
      </Group>
      <section className="grid gap-2">
        <PushToggle />
        {!root && <p className="px-1 text-[13px] leading-snug text-[#8b95a1]">내가 볼 수 있는 일만 알려요(맡은 상담, 승인 요청 결과 등).</p>}
      </section>
      <button type="button" onClick={() => void logout()} className="flex h-12 items-center justify-center gap-1.5 rounded-xl text-[15px] font-semibold text-[#6b7684] active:bg-white">
        <Icon name="logout" size={18} />로그아웃
      </button>
    </Page>
  );
}
