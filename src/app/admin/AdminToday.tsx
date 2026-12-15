"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { josa, particle } from "@/lib/josa";
import { siteTextOn, stages, todos, type TodayData } from "@/lib/todayShared";
import { SALES_KIND_LABEL, crewHas, type SalesKind } from "@/lib/orgShared";
import { LEAD_STATUS_LABEL, visitText } from "@/lib/leadShared";
import { CONTRACT_APP } from "./adminLinks";
import { Chip, Empty, ErrorState, Group, Icon, MiniChips, Notice, Page, PageHead, Row, Skeleton, callBtn, crewText, type Tone } from "./ds";

const ERR_TEXT: Record<string, string> = { leads: "상담 접수함", sites: "현장 일지", jobs: "업체 일감", partners: "업체 할 일", sales: "영업 연락", docs: "계약서" };
const ALL_CAN = { leads: true, addLead: true, sites: true, addSite: true, sched: true, ptn: true, sales: false, addSales: false, contractApp: true, quote: true };

function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T12:00:00+09:00`);
  d.setUTCDate(d.getUTCDate() + n);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(d);
}
function dayTitle(ymd: string): string {
  return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "short" }).format(new Date(`${ymd}T12:00:00+09:00`));
}

function fetchToday(): Promise<{ ok: boolean; data: unknown }> {
  return fetch("/api/admin/today", { cache: "no-store" })
    .then(async (r) => ({ ok: r.ok, data: await r.json() }))
    .catch(() => ({ ok: false, data: null }));
}

const TODO_TONE: Record<string, Tone> = { urgent: "urgent", normal: "wait", info: "none" };
/** 큰 카드 버튼 이름: '열기' 대신 할 일 그대로 */
const OPEN_LABEL: Record<string, string> = { pnote: "메모 보기", lead: "상담 열기", next: "상담 열기", quoted: "상담 열기", stale: "상담 열기", late: "완료 처리하기", crew: "팀장 정하기", job: "견적 요청 보기", ptn: "업체에서 보기", idv: "계약서 열기", sign: "계약서 열기", wait: "계약서 열기", mksite: "계약서 열기", donesign: "계약서 열기", owe: "계약서 열기" };
const openLabel = (id: string) => OPEN_LABEL[id.split("-")[0]] ?? "열기";

/** 묶음 오른쪽 '전체 보기 ›' (모든 묶음이 같은 모양) */
// 할 일 종류(할 일 id 앞부분으로 나눔). 할 일이 많을 때 종류별로 골라 본다
type Area = "all" | "lead" | "site" | "doc" | "ptn";
const AREA_OF: Record<string, Exclude<Area, "all">> = { pnote: "lead", lead: "lead", next: "lead", quoted: "lead", stale: "lead", late: "site", crew: "site", idv: "doc", sign: "doc", wait: "doc", mksite: "doc", donesign: "doc", owe: "doc", job: "ptn", ptn: "ptn" };
const AREA_LABEL: Record<Exclude<Area, "all">, string> = { lead: "상담", site: "현장", doc: "계약서", ptn: "업체" };
const areaOf = (id: string) => AREA_OF[id.split("-")[0]] ?? "lead";

function SeeAll({ href, children = "전체 보기" }: { href: string; children?: React.ReactNode }) {
  return <Link href={href} className="-my-2 inline-flex min-h-11 items-center gap-0.5 text-[14px] font-medium text-[#6b7684]">{children}<Icon name="chev" size={16} /></Link>;
}

export default function AdminToday() {
  const [data, setData] = useState<TodayData | null>(null);
  // 권한이 없는 화면에서 돌아왔을 때 한 줄 안내(주소에 denied=1)
  const [denied] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("denied") === "1");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [area, setArea] = useState<Area>("all");
  // 직원이 맡은 상담 묶음 펼치기·담당 이름
  const [staffOpen, setStaffOpen] = useState(false);
  const [names, setNames] = useState<Record<string, string>>({});
  // 처음 들어온 직원에게 한 번만: 내가 할 수 있는 일·메뉴 안내(닫으면 이 기기에서 다시 안 뜸)
  const [welcomeGone, setWelcomeGone] = useState<Record<string, boolean>>({});

  const apply = useCallback((r: { ok: boolean; data: unknown }) => {
    if (r.ok) {
      setData(r.data as TodayData);
      setError(null);
    } else setError("불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.");
  }, []);
  const load = useCallback(() => { setBusy(true); return fetchToday().then(apply).finally(() => setBusy(false)); }, [apply]);

  // 담당 직원 이름(직원이 맡은 상담을 '박예시 담당'으로 보여 줄 때). 못 읽어도 '직원'으로
  useEffect(() => {
    fetch("/api/admin/staff/people", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
      .then((d: { people?: { id: string; name: string }[] } | null) => setNames(Object.fromEntries((d?.people ?? []).map((p) => [p.id, p.name]))))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    fetchToday().then(apply);
    const onShow = () => {
      if (document.visibilityState === "visible") fetchToday().then(apply);
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [apply]);

  if (!data)
    return (
      <Page wide>
        <PageHead section="today" eyebrow={dayTitle(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date()))} title="할 일" />
        {error ? <ErrorState text={error} onRetry={() => { setError(null); void load(); }} /> : <Skeleton rows={4} />}
      </Page>
    );

  const all = todos(data);
  // 다른 직원이 맡은 상담 일(새 문의·다시 연락·견적 답·멈춤)은 내 할 일에서 빼서 '직원이 맡은 상담'으로 따로 묶는다.
  // 담당이 없는 상담은 내 일(담당을 정하거나 직접 연락)
  const leadOf = new Map(data.leads.map((l) => [l.id, l]));
  const otherOf = (t: { id: string }) => {
    if (areaOf(t.id) !== "lead" || !data.me?.id) return undefined;
    const l = leadOf.get(t.id.slice(t.id.indexOf("-") + 1));
    return l?.assignee && l.assignee !== data.me.id ? l.assignee : undefined;
  };
  const list = all.filter((t) => !otherOf(t));
  const staffList = all.filter((t) => otherOf(t));
  const staffNames = [...new Set(staffList.map((t) => otherOf(t)!))].map((id) => names[id] ?? (id === "p-root" ? "사장님" : "직원"));
  const st = stages(data);
  const me = data.me ?? { root: true, name: "사장님", can: ALL_CAN };
  const can = me.can;
  const due = data.sales ?? [];
  const daysLate = (ymd: string) => Math.round((Date.parse(`${data.today}T00:00:00Z`) - Date.parse(`${ymd}T00:00:00Z`)) / 86400000);
  const approvals = data.approvals ?? 0;
  const total = list.length + due.length + approvals;
  const urgentCount = list.filter((t) => t.tone === "urgent").length + due.filter((x) => daysLate(x.next_at) > 0).length + approvals;
  const tomorrow = addDays(data.today, 1);
  const onDay = (day: string) => data.sites.map((s) => ({ s, text: siteTextOn(day, s) })).filter((x): x is { s: (typeof data.sites)[number]; text: string } => Boolean(x.text));
  // 팀장: 계약서 앱 일정에 내 이름이 들어간 현장이 '내 현장'. 오늘·내일 목록에서 먼저 보여 준다.
  const leader = Boolean(me.leader && me.crew);
  const isMine = (s: { crewName: string }) => leader && crewHas(s.crewName, me.crew ?? null);
  const mineFirst = <T extends { s: { crewName: string } }>(xs: T[]) => [...xs].sort((a, b) => Number(isMine(b.s)) - Number(isMine(a.s)));
  // 상담 방문 약속(그날 시각 순)
  const visitsOn = (day: string) => data.leads.filter((l) => l.visitAt?.startsWith(day)).sort((a, b) => (a.visitAt ?? "").localeCompare(b.visitAt ?? ""));
  const todaySites = mineFirst(onDay(data.today));
  const tomorrowSites = mineFirst(onDay(tomorrow));
  const myOpen = data.sites.filter((s) => !s.schedOnly && s.status !== "done" && isMine(s));
  const myToday = todaySites.find((x) => isMine(x.s));
  // 맨 위 큰 카드: 역할에 맞는 일. 영업 담당(현장 권한 없음)은 날짜 지난 내 연락처가 먼저
  const salesFirst = can.sales && !can.sites;
  const lateSales = due.filter((x) => daysLate(x.next_at) > 0).sort((a, b) => a.next_at.localeCompare(b.next_at));
  const heroSales = salesFirst ? lateSales[0] : undefined;
  // 팀장: 오늘 내 현장이 있으면 그 현장을 맨 위에(급한 서류 일은 바로 아래 목록에)
  const heroSite = !heroSales && leader && myToday ? myToday : undefined;
  const top = heroSales || heroSite ? undefined : list[0];
  const rest = heroSales || heroSite ? list : list.slice(1);
  // 종류 고르기: 할 일에 있는 종류만, 고른 종류가 없어지면 전체로
  const areas = (["lead", "site", "doc", "ptn"] as const).filter((k) => rest.some((t) => areaOf(t.id) === k));
  const pick: Area = area !== "all" && areas.includes(area) ? area : "all";
  const shownRest = pick === "all" ? rest : rest.filter((t) => areaOf(t.id) === pick);
  const dueShown = heroSales ? due.filter((x) => x.id !== heroSales.id) : due;
  const showFlow = can.leads && can.sites;
  // 영업 연락처 한 줄 설명: 어떤 곳 · 지역 · 연락 몇 번
  const salesSub = (x: (typeof due)[number]) => [SALES_KIND_LABEL[x.kind as SalesKind], x.region, x.touches ? `연락 ${x.touches}번` : x.touches === 0 ? "아직 연락 전" : ""].filter(Boolean).join(" · ");
  const salesCall = (x: (typeof due)[number]) => (x.phone ? <a href={`tel:${x.phone.replace(/[^0-9+]/g, "")}`} className={callBtn}><Icon name="phone" size={16} />전화</a> : undefined);
  // 영업 담당: 내 영업 연락처에서 넘어온 상담이 어떻게 되고 있는지(이번 달 들어온 것·계약)
  const mySalesLeads = salesFirst ? data.leads.filter((l) => l.fromSales) : [];
  const monthKey = data.today.slice(0, 7);
  const salesMonthIn = mySalesLeads.filter((l) => l.createdAt.slice(0, 7) === monthKey).length;
  const salesMonthWon = mySalesLeads.filter((l) => l.status === "won" && l.updatedAt.slice(0, 7) === monthKey).length;
  const salesOpen = mySalesLeads.filter((l) => l.status !== "won" && l.status !== "lost").sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  // 바로 하기: 역할에 맞는 큰 버튼 하나 + 나머지는 줄 목록
  const shortcuts: { label: string; sub?: string; href: string; ext?: boolean }[] = [];
  if (can.addLead) shortcuts.push({ label: "새 상담 넣기", sub: "전화·당근·셀인해로 받은 문의", href: "/admin/leads?new=1" });
  if (can.addSales) shortcuts.push({ label: "새 연락처 넣기", sub: "영업 목록에 새로 넣어요", href: "/admin/sales?new=1" });
  if (can.quote) shortcuts.push({ label: "새 견적서", sub: "상담 화면에서 쓰면 손님 정보가 채워지고 그 상담에 이어져요", href: "/admin/docs/q/new" });
  if (data.docs) shortcuts.push({ label: "계약·견적", sub: "작성 중 계약서, 서명 진행, 받을 돈, 본인인증 기록", href: "/admin/docs" });
  if (can.addSite) shortcuts.push({ label: "새 현장 만들기", sub: "현장 목록에서 새로 만들어요", href: "/admin/sites?new=1" });
  if (can.contractApp) shortcuts.push({ label: "계약서 앱", sub: me.root ? "완료 확인 서명·받은 돈 기록·손님 휴대폰으로 바로 서명받기·인건비" : "완료 확인 서명·받은 돈 기록·손님 휴대폰으로 바로 서명받기. 이 아이디·비밀번호로 들어가요", href: CONTRACT_APP.home, ext: true });
  if (!me.root) shortcuts.push({ label: "내 계정", sub: "비밀번호·알림", href: "/admin/account" });

  const hero = (
    <>
      {/* 1. 가장 먼저 할 일 하나를 크게 */}
      {heroSales && (
        <div className="grid gap-4 rounded-2xl bg-white p-5">
          <Link href={`/admin/sales/${heroSales.id}`} className="grid gap-2">
            <span><Chip tone="danger">먼저 하세요</Chip></span>
            <span className="block text-[20px] font-bold leading-snug tracking-[-0.01em] text-[#191f28]">{heroSales.name} 연락</span>
            <span className="block text-[15px] text-[#6b7684]">연락할 날이 {daysLate(heroSales.next_at)}일 지났어요{salesSub(heroSales) ? ` · ${salesSub(heroSales)}` : ""}</span>
          </Link>
          <div className={heroSales.phone ? "grid grid-cols-2 gap-2 wide:flex" : "grid wide:flex"}>
            {heroSales.phone && <a href={`tel:${heroSales.phone.replace(/[^0-9+]/g, "")}`} className="inline-flex h-12 items-center justify-center gap-1.5 rounded-xl bg-[#f2f4f6] px-6 text-[15px] font-semibold text-[#191f28]"><Icon name="phone" size={18} />전화</a>}
            <Link href={`/admin/sales/${heroSales.id}`} className="inline-flex h-12 items-center justify-center rounded-xl bg-[#23392f] px-6 text-[15px] font-semibold text-white">연락하고 기록 남기기</Link>
          </div>
        </div>
      )}
      {heroSite && (
        <div className="grid gap-4 rounded-2xl bg-white p-5">
          <Link href={`/admin/sites/${heroSite.s.id}`} className="grid gap-2">
            <span><Chip tone="accent">오늘 내 현장</Chip></span>
            <span className="block text-[20px] font-bold leading-snug tracking-[-0.01em] text-[#191f28]">{heroSite.s.title}</span>
            <span className="block text-[15px] text-[#6b7684]">{heroSite.text}{heroSite.s.customer ? ` · ${heroSite.s.customer}` : ""}</span>
          </Link>
          <Link href={`/admin/sites/${heroSite.s.id}#post`} className="inline-flex h-12 items-center justify-center rounded-xl bg-[#23392f] text-[15px] font-semibold text-white wide:justify-self-start wide:px-8">현장 일지 열고 소식 올리기</Link>
        </div>
      )}
      {top && (can.leads || can.sites || can.ptn) && (
        <div className="grid gap-4 rounded-2xl bg-white p-5">
          <Link href={top.href} className="grid gap-2">
            <span><Chip tone={top.tone === "urgent" ? "danger" : top.tone === "normal" ? "warn" : "neutral"}>{top.tone === "urgent" ? "먼저 하세요" : "다음 할 일"}</Chip></span>
            <span className="block text-[20px] font-bold leading-snug tracking-[-0.01em] text-[#191f28]">{top.title}</span>
            <span className="block text-[15px] text-[#6b7684]">{top.detail}</span>
          </Link>
          {top.action
            ? <div className="grid grid-cols-2 gap-2 wide:flex"><Link href={top.href} className="inline-flex h-12 items-center justify-center rounded-xl bg-[#f2f4f6] px-6 text-[15px] font-semibold text-[#191f28]">{openLabel(top.id)}</Link><a href={top.action.href} className="inline-flex h-12 items-center justify-center gap-1.5 rounded-xl bg-[#23392f] px-6 text-[15px] font-semibold text-white transition-transform active:scale-[0.97]"><Icon name="phone" size={18} />손님께 {top.action.label}</a></div>
            : <Link href={top.href} className="inline-flex h-12 items-center justify-center rounded-xl bg-[#23392f] text-[15px] font-semibold text-white wide:justify-self-start wide:px-8">{openLabel(top.id)}</Link>}
        </div>
      )}

    </>
  );
  const appr = (approvals > 0 || (data.myRequests ?? 0) > 0) && (
    <Group title="승인">
      {approvals > 0 && <Row tone="urgent" strong title={`승인 기다림 ${approvals}건`} sub="요청을 보고 승인하거나 거절해 주세요" href="/admin/approvals" />}
      {(data.myRequests ?? 0) > 0 && <Row tone="wait" title={`내가 보낸 요청 ${data.myRequests}건`} sub="승인을 기다리고 있어요" href="/admin/approvals" />}
    </Group>
  );

  const flow = showFlow && (
    <section aria-labelledby="flow-h" className="grid gap-2">
      <h2 id="flow-h" className="px-1 text-[15px] font-bold">단계별 건수</h2>
      <div className="grid gap-px overflow-hidden rounded-2xl bg-[#f2f4f6]">
        {[{ name: "상담", items: st.slice(0, 3) }, { name: "현장", items: st.slice(3) }].map((g) => (
          <ol key={g.name} aria-label={g.name} className="grid grid-cols-[44px_repeat(3,minmax(0,1fr))] gap-px">
            <li className="grid place-items-center bg-white text-[13px] font-bold text-[#8b95a1]">{g.name}</li>
            {g.items.map((x) => {
              const hot = Boolean(x.count && (x.key === "new" || x.key === "quoted"));
              return (
                <li key={x.key} className="bg-white">
                  <Link href={x.href} className="flex h-full flex-col px-3 py-3 active:bg-[#f9fafb]">
                    <span className="truncate text-[13px] font-semibold text-[#4e5968]">{x.label}</span>
                    <span className={`mt-1 text-[24px] font-bold leading-none tabular-nums ${hot ? "text-[#d22030]" : x.count ? "text-[#191f28]" : "text-[#c9ced4]"}`}>{x.count}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        ))}
      </div>
    </section>
  );

  const mineGroup = leader && (
    <Group title="내 현장" aside={<SeeAll href="/admin/sites?mine=1" />}
      footer={me.linked ? `계약서 앱 일정에 '${me.crew}'${particle(me.crew ?? "", "로")} 적힌 현장이에요.` : `팀장 이름이 아직 연결되지 않아 직원 이름 '${me.crew}'${particle(me.crew ?? "", "로")} 찾고 있어요. 계약서 앱에 다른 이름으로 적혀 있으면 안 보여요. 사장님께 '직원 › 팀장 이름 연결'을 부탁해 주세요.`}>
      {myOpen.length === 0
        ? <Row title="진행 중인 내 현장이 없어요" sub={me.linked ? undefined : "이름이 연결되면 여기에 떠요"} />
        : myOpen.slice(0, 5).map((s) => <Row key={s.id} title={s.title} sub={`${s.startDate ? `${Number(s.startDate.slice(5, 7))}/${Number(s.startDate.slice(8, 10))}` : "날짜 미정"}${s.endDate && s.endDate !== s.startDate ? `~${Number(s.endDate.slice(5, 7))}/${Number(s.endDate.slice(8, 10))}` : ""} · 공정 ${s.done}/${s.total}`} href={`/admin/sites/${s.id}`}
          action={<Link href={`/admin/sites/${s.id}#post`} className={callBtn}><Icon name="plus" size={16} />소식</Link>} />)}
    </Group>
  );

  // 할 일이 비었을 때 '무엇이 없는지'는 내가 보는 것만 말한다(상담만 보는 직원에게 현장 얘기 안 함)
  const emptyWhat = [can.leads && "새 문의", can.leads && "다시 연락할 상담", can.sites && "날짜 지난 현장", can.addSite && "팀장 안 정한 현장", can.ptn && "업체 요청"].filter(Boolean) as string[];
  const emptyText = emptyWhat.length ? `${emptyWhat.join(", ")}${particle(emptyWhat[emptyWhat.length - 1], "이")} 없어요` : undefined;

  // 처음 온 직원 안내(사장님은 안 봄)
  const wKey = `dada.admin.welcome.${me.id ?? "me"}`;
  const showWelcome = !me.root && !welcomeGone[wKey] && typeof window !== "undefined" && !localStorage.getItem(wKey);
  const closeWelcome = () => { try { localStorage.setItem(wKey, "1"); } catch { /* 저장 못 해도 이번엔 닫기 */ } setWelcomeGone((x) => ({ ...x, [wKey]: true })); };
  const canList = [
    can.leads && (can.addLead ? "상담: 문의 받기·손님 연락·기록" : "상담: 맡은 상담 보기"),
    can.sales && "영업: 연락할 곳 관리·상담으로 넘기기",
    can.sites && (leader ? "현장: 내 현장 일지에 사진·소식 올리기" : "현장: 현장 일지 만들고 관리"),
    can.sched && "일정: 2주 일정 보기",
    can.quote && "견적서 쓰기",
    can.contractApp && "계약서 앱: 같은 아이디로 들어가요",
    can.ptn && "업체: 요청·정산 보기",
  ].filter(Boolean) as string[];
  const welcome = showWelcome && (
    <section aria-labelledby="welcome-h" className="grid gap-3 rounded-2xl bg-white p-5 ring-1 ring-[#d7e5dc]">
      <div className="grid gap-1">
        <span><Chip tone="accent">처음 오셨네요</Chip></span>
        <h2 id="welcome-h" className="text-[19px] font-bold leading-snug tracking-[-0.01em]">{me.name}님, 이 화면이 매일 볼 &apos;오늘&apos;이에요</h2>
        <p className="text-[14px] leading-relaxed text-[#6b7684]">할 일이 생기면 위에서부터 떠요. 맨 위 카드부터 처리하면 돼요.</p>
      </div>
      {canList.length > 0 && (
        <div className="grid gap-1.5 rounded-xl bg-[#f7f8fa] p-3.5">
          <p className="text-[13px] font-semibold text-[#4e5968]">내 역할로 할 수 있는 일</p>
          <ul className="grid gap-1 text-[14px] leading-snug text-[#333d4b]">{canList.map((x) => <li key={x} className="flex gap-2"><span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#23392f]" />{x}</li>)}</ul>
        </div>
      )}
      <p className="text-[13px] leading-relaxed text-[#6b7684]">휴대폰에서는 아래 메뉴, 컴퓨터에서는 왼쪽 메뉴로 옮겨 다녀요. 위의 &apos;찾기&apos;로 손님 이름·전화번호·메뉴를 바로 찾을 수 있어요. 안 보이는 메뉴가 필요하면 사장님께 권한을 부탁해 주세요.</p>
      <div className="grid grid-cols-2 gap-2 wide:flex">
        <Link href="/admin/account" className="inline-flex h-11 items-center justify-center rounded-xl bg-[#f2f4f6] px-5 text-[15px] font-semibold text-[#191f28]">내 계정 보기</Link>
        <button type="button" onClick={closeWelcome} className="inline-flex h-11 items-center justify-center rounded-xl bg-[#23392f] px-5 text-[15px] font-semibold text-white">알겠어요</button>
      </div>
    </section>
  );

  const work = (
    <>
      {/* 4. 나머지 할 일 */}
      {(can.leads || can.sites || can.ptn) && (list.length === 0
        ? <Empty title="지금 할 일이 없어요" text={emptyText} />
        : rest.length > 0 && (
          <Group title={top || heroSales || heroSite ? "이어서 할 일" : "지금 할 일"} footer="빨간 점은 늦었거나 급한 일, 노란 점은 오늘 할 일, 회색 점은 시간 날 때 할 일이에요.">
            {areas.length > 1 && rest.length >= 6 && (
              <li className="list-none px-4 py-3">
                <MiniChips label="종류" value={pick} onChange={setArea}
                  items={[{ key: "all" as Area, label: `전체 ${rest.length}` }, ...areas.map((k) => ({ key: k as Area, label: `${AREA_LABEL[k]} ${rest.filter((t) => areaOf(t.id) === k).length}` }))]} />
              </li>
            )}
            {shownRest.map((t) => (
              <Row key={t.id} tone={TODO_TONE[t.tone]} title={t.title} sub={t.detail} href={t.href}
                action={t.action ? <a href={t.action.href} className={callBtn}><Icon name="phone" size={16} />{t.action.label}</a> : undefined} />
            ))}
          </Group>
        ))}

      {/* 4-1. 직원이 맡은 상담: 내 할 일은 아니고, 늦은 게 있는지만 보기 */}
      {staffList.length > 0 && (
        <Group title="직원이 맡은 상담" aside={<SeeAll href="/admin/leads" />}>
          <Row tone={staffList.some((t) => t.tone === "urgent") ? "urgent" : "wait"} onClick={() => setStaffOpen((x) => !x)}
            title={`${staffNames.slice(0, 3).join(", ")}${staffNames.length > 3 ? ` 외 ${staffNames.length - 3}명` : ""} · ${staffList.length}건`}
            sub={staffList.some((t) => t.tone === "urgent") ? `늦거나 급한 것 ${staffList.filter((t) => t.tone === "urgent").length}건 · 담당자가 처리해요` : "담당자가 처리해요"}
            right={<span className="text-[14px] font-medium text-[#4e5968]">{staffOpen ? "접기" : "펼치기"}</span>} />
          {staffOpen && staffList.map((t) => {
            const who = otherOf(t)!;
            return <Row key={t.id} tone={TODO_TONE[t.tone]} title={t.title} sub={t.detail} href={t.href} right={<Chip tone="neutral">{names[who] ?? "직원"} 담당</Chip>} />;
          })}
        </Group>
      )}

      {/* 5. 영업 연락 */}
      {can.sales && (
        dueShown.length === 0
          ? <Group title="오늘 연락할 곳" aside={<SeeAll href="/admin/sales" />}><Row title={heroSales ? "위 한 곳 말고는 없어요" : "오늘 연락할 곳이 없어요"} sub={can.addSales && !heroSales ? "새로 연락할 곳을 넣어 보세요" : undefined} /></Group>
          : (
            <Group title="오늘 연락할 곳" aside={<SeeAll href="/admin/sales" />}>
              {dueShown.slice(0, 8).map((x) => {
                const late = daysLate(x.next_at);
                return <Row key={x.id} tone={late > 0 ? "urgent" : "wait"} title={x.name} sub={salesSub(x) || undefined} href={`/admin/sales/${x.id}`}
                  right={<Chip tone={late > 0 ? "danger" : "neutral"}>{late > 0 ? `${late}일 지남` : "오늘"}</Chip>} action={salesCall(x)} />;
              })}
              {dueShown.length > 8 && <Row title={<span className="text-[#4e5968]">{dueShown.length - 8}곳 더 보기</span>} href="/admin/sales" />}
            </Group>
          )
      )}

      {/* 5-1. 영업 담당: 내 영업으로 들어온 상담 */}
      {salesFirst && can.leads && (
        <Group title="내 영업으로 들어온 상담" aside={<SeeAll href="/admin/leads" />}>
          <Row title={`이번 달 ${salesMonthIn}건 들어옴 · 계약 ${salesMonthWon}건`} sub={mySalesLeads.length ? `진행 중 ${salesOpen.length}건` : "영업 연락처 화면에서 '상담으로 넘기기'를 하면 여기 모여요"} />
          {salesOpen.slice(0, 5).map((l) => (
            <Row key={l.id} title={l.area || "지역 미정"} sub={[l.fromSales, l.name].filter(Boolean).join(" · ")} href={`/admin/leads/${l.id}`} right={<Chip tone={l.status === "quoted" ? "info" : "neutral"}>{LEAD_STATUS_LABEL[l.status]}</Chip>} />
          ))}
        </Group>
      )}

      {/* 6. 오늘·내일 현장(영업 담당은 잡힌 게 있을 때만) */}
      {(can.sites || can.sched || can.leads) && !(salesFirst && todaySites.length === 0 && tomorrowSites.length === 0 && visitsOn(data.today).length === 0 && visitsOn(tomorrow).length === 0) && (
        todaySites.length === 0 && tomorrowSites.length === 0 && visitsOn(data.today).length === 0 && visitsOn(tomorrow).length === 0
          ? <Group title="오늘·내일 현장" aside={can.sched ? <SeeAll href="/admin/schedule">2주 일정</SeeAll> : undefined}><Row title="잡힌 현장이 없어요" sub="오늘과 내일 모두 비어 있어요" /></Group>
          : [
            { day: data.today, rows: todaySites, label: "오늘" },
            { day: tomorrow, rows: tomorrowSites, label: "내일" },
          ].map(({ day, rows, label }, i) => (
            <Group key={day} title={<>{label} 일정 <span className="font-medium text-[#8b95a1]">{dayTitle(day)}</span></>} aside={i === 0 && can.sched ? <SeeAll href="/admin/schedule">2주 일정</SeeAll> : undefined}>
              {visitsOn(day).map((l) => (
                <Row key={`v-${l.id}`} title={`${l.area} 방문`} sub={[visitText(l.visitAt).replace(/^\d+\/\d+ /, ""), l.name].filter(Boolean).join(" · ")} href={`/admin/leads/${l.id}`} right={<Chip tone="info">방문</Chip>} />
              ))}
              {rows.length === 0 && visitsOn(day).length === 0 ? <Row title={<span className="font-medium text-[#8b95a1]">일정 없음</span>} />
                : rows.map(({ s, text }) => (
                  <Row key={s.id} title={s.title} sub={text} href={s.schedOnly ? undefined : `/admin/sites/${s.id}`}
                    right={isMine(s) ? <Chip tone="accent">내 현장</Chip> : s.crewName ? <span className="text-[14px] font-medium text-[#4e5968]">{crewText(s.crewName)}</span> : <Chip tone="danger">팀장 미정</Chip>} />
                ))}
            </Group>
          ))
      )}
    </>
  );

  const go = shortcuts.length > 0 && (
    <Group title="바로 하기">
      {shortcuts.map((x) => x.ext
        ? <li key={x.label}><a href={x.href} target="_blank" rel="noopener noreferrer" className="flex min-h-[60px] items-center gap-3 px-4 py-3 active:bg-[#f9fafb]"><span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold">{x.label}</span>{x.sub && <span className="block text-[13px] text-[#8b95a1]">{x.sub}</span>}</span><span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-[#8b95a1]">새 창<Icon name="ext" size={15} /></span></a></li>
        : <Row key={x.label} title={x.label} sub={x.sub} href={x.href} lead={x.label.startsWith("새 ") ? <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#eaf1ec] text-[#23392f]"><Icon name="plus" size={18} /></span> : undefined} />)}
    </Group>
  );

  return (
    <Page wide>
      <PageHead section="today"
        eyebrow={dayTitle(data.today)}
        title={total ? `할 일 ${total}건` : "급한 일 없어요"}
        sub={total ? (urgentCount ? <><b className="font-semibold text-[#d22030]">{urgentCount === total ? (total > 1 ? "모두" : "") : `${urgentCount}건은`} 오늘 꼭</b> 봐야 해요</> : "급한 건 없어요. 위에서부터 처리하면 돼요") : emptyText ? `${emptyText}. 새 일이 오면 여기에 떠요` : "새 일이 오면 여기에 떠요"}
        right={<button type="button" onClick={() => void load()} aria-label="새로고침" className={`grid h-11 w-11 place-items-center rounded-full bg-white text-[#4e5968] ring-1 ring-[#e5e8eb] ${busy ? "animate-spin" : ""}`}><Icon name="refresh" size={19} /></button>}
      />

      {denied && <Notice>그 화면은 내 역할로 열 수 없어요. 필요하면 관리자에게 권한을 부탁해 주세요.</Notice>}
      {data.errors.length > 0 && <Notice tone="warn">{josa(data.errors.map((e) => ERR_TEXT[e] ?? e).join(", "), "을")} 불러오지 못해 빠진 내용이 있어요.</Notice>}

      {/* 휴대폰: 한 줄로. PC: 왼쪽(먼저 할 일·승인·단계·바로 하기) / 오른쪽(할 일 목록·연락·현장) */}
      <div className="grid gap-6 wide:grid-cols-2 wide:items-start">
        <div className="grid gap-6">{welcome}{hero}{leader ? <>{mineGroup}{appr}</> : appr}{flow}{go && <div className="hidden wide:grid">{go}</div>}</div>
        <div className="grid gap-6">{work}{go && <div className="grid wide:hidden">{go}</div>}</div>
      </div>
    </Page>
  );
}
