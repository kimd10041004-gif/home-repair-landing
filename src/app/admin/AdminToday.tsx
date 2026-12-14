"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { siteTextOn, stages, todos, type TodayData } from "@/lib/todayShared";
import { CONTRACT_APP } from "./adminLinks";
import { Chip, Empty, Group, Icon, SECTIONS, Notice, Page, PageHead, Row, Skeleton, smallBtn, btnBlock, type Tone } from "./ds";

const ERR_TEXT: Record<string, string> = { leads: "상담 접수함", sites: "현장 일지", jobs: "업체 일감", partners: "업체 할 일", sales: "영업 연락" };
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

export default function AdminToday() {
  const [data, setData] = useState<TodayData | null>(null);
  // 권한이 없는 화면에서 돌아왔을 때 한 줄 안내(주소에 denied=1)
  const [denied] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("denied") === "1");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const apply = useCallback((r: { ok: boolean; data: unknown }) => {
    if (r.ok) {
      setData(r.data as TodayData);
      setError(null);
    } else setError("불러오지 못했어요. 인터넷 연결을 확인하고 새로고침해 주세요.");
  }, []);
  const load = useCallback(() => { setBusy(true); return fetchToday().then(apply).finally(() => setBusy(false)); }, [apply]);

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
      <Page>
        <PageHead section="today" title="오늘" />
        {error ? <Notice tone="danger">{error}</Notice> : <Skeleton rows={4} />}
      </Page>
    );

  const list = todos(data);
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
  const todaySites = onDay(data.today);
  const tomorrowSites = onDay(tomorrow);
  const top = list[0];
  const rest = list.slice(1);
  const showFlow = can.leads && can.sites;

  // 바로 하기: 역할에 맞는 큰 버튼 하나 + 나머지는 줄 목록
  const primary = can.addLead ? { href: "/admin/leads?new=1", label: "문의 직접 넣기" } : can.addSales ? { href: "/admin/sales?new=1", label: "연락할 곳 추가" } : null;
  const shortcuts: { label: string; sub?: string; href: string; ext?: boolean }[] = [];
  if (can.addLead && can.addSales) shortcuts.push({ label: "연락할 곳 추가", sub: "영업 목록에 새로 넣어요", href: "/admin/sales?new=1" });
  if (can.quote) shortcuts.push({ label: "견적서 만들기", sub: "계약서 앱에서 열려요", href: CONTRACT_APP.quote, ext: true });
  if (can.addSite) shortcuts.push({ label: "현장 일지 만들기", sub: "현장 목록에서 새로 만들어요", href: "/admin/sites" });
  if (can.contractApp) shortcuts.push({ label: "계약서 앱", sub: me.root ? "견적서·계약서·인건비. 직원도 같은 아이디로 들어가요" : "이 아이디·비밀번호로 들어가요", href: CONTRACT_APP.home, ext: true });
  if (!me.root) shortcuts.push({ label: "내 계정", sub: "비밀번호·알림", href: "/admin/account" });

  return (
    <Page>
      <PageHead section="today"
        eyebrow={dayTitle(data.today)}
        title={total ? <>할 일 <span className={urgentCount ? "text-[#d22030]" : ""}>{total}건</span></> : "급한 일 없어요"}
        sub={total ? (urgentCount ? (urgentCount === total ? "모두 오늘 꼭 봐야 해요" : `그중 ${urgentCount}건은 오늘 꼭 봐야 해요`) : "급한 건 없어요. 위에서부터 처리하면 돼요") : "새 문의·밀린 현장·승인 요청이 모두 비어 있어요"}
        right={<button type="button" onClick={() => void load()} aria-label="새로고침" className={`grid h-10 w-10 place-items-center rounded-full bg-white text-[#4e5968] ring-1 ring-[#e5e8eb] ${busy ? "animate-spin" : ""}`}><Icon name="refresh" size={19} /></button>}
      />

      {denied && <Notice>그 화면은 내 역할로 열 수 없어요. 필요하면 관리자에게 권한을 부탁해 주세요.</Notice>}
      {data.errors.length > 0 && <Notice tone="warn">{data.errors.map((e) => ERR_TEXT[e] ?? e).join(", ")}을(를) 불러오지 못해 빠진 내용이 있어요.</Notice>}

      {/* 1. 가장 먼저 할 일 하나를 크게 */}
      {top && (can.leads || can.sites || can.ptn) && (
        <div className="grid gap-4 rounded-2xl bg-white p-5">
          <Link href={top.href} className="grid gap-2">
            <span><Chip tone={top.tone === "urgent" ? "danger" : top.tone === "normal" ? "warn" : "neutral"}>{top.tone === "urgent" ? "먼저 하세요" : "다음 할 일"}</Chip></span>
            <span className="block text-[20px] font-bold leading-snug tracking-[-0.01em] text-[#191f28]">{top.title}</span>
            <span className="block text-[15px] text-[#6b7684]">{top.detail}</span>
          </Link>
          {top.action
            ? <div className="grid grid-cols-2 gap-2"><Link href={top.href} className="inline-flex h-12 items-center justify-center rounded-xl bg-[#f2f4f6] text-[15px] font-semibold text-[#191f28]">열기</Link><a href={top.action.href} className="inline-flex h-12 items-center justify-center gap-1.5 rounded-xl bg-[#23392f] text-[15px] font-semibold text-white"><Icon name="phone" size={18} />{top.action.label}</a></div>
            : <Link href={top.href} className="inline-flex h-12 items-center justify-center rounded-xl bg-[#23392f] text-[15px] font-semibold text-white">열기</Link>}
        </div>
      )}

      {/* 2. 승인 */}
      {(approvals > 0 || (data.myRequests ?? 0) > 0) && (
        <Group title="승인" icon="approvals">
          {approvals > 0 && <Row tone="urgent" strong title={`승인 기다림 ${approvals}건`} sub="지급·상담 지우기 요청을 확인해 주세요" href="/admin/approvals" />}
          {(data.myRequests ?? 0) > 0 && <Row tone="wait" title={`내가 보낸 요청 ${data.myRequests}건`} sub="승인을 기다리고 있어요" href="/admin/approvals" />}
        </Group>
      )}

      {/* 3. 현장 흐름: 단계별 건수 */}
      {showFlow && (
        <section aria-labelledby="flow-h" className="grid gap-2">
          <h2 id="flow-h" className="px-1 text-[15px] font-bold">현장 흐름 <span className="text-[13px] font-medium text-[#8b95a1]">상담 3단계 → 현장 3단계</span></h2>
          <ol className="grid grid-cols-3 gap-px overflow-hidden rounded-2xl bg-[#f2f4f6] sm:grid-cols-6">
            {st.map((x, i) => {
              const hot = Boolean(x.count && (x.key === "new" || x.key === "quoted"));
              const sec = SECTIONS[i < 3 ? "leads" : "sites"];
              return (
                <li key={x.key} className="bg-white">
                  <Link href={x.href} className="flex h-full flex-col px-3.5 py-3 active:bg-[#f9fafb]">
                    <span className="flex items-center gap-1 text-[13px] font-semibold" style={{ color: sec.color }}><Icon name={sec.icon} size={14} />{x.label}</span>
                    <span className={`mt-1 text-[24px] font-bold leading-none tabular-nums ${hot ? "text-[#d22030]" : x.count ? "text-[#191f28]" : "text-[#c9ced4]"}`}>{x.count}</span>
                    <span className="mt-1 truncate text-[12px] text-[#8b95a1]">{x.hint}</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {/* 4. 나머지 할 일 */}
      {(can.leads || can.sites || can.ptn) && (list.length === 0
        ? <Empty title="지금 할 일이 없어요" text="새 문의, 날짜 지난 현장, 팀장 안 정한 현장이 없어요" />
        : rest.length > 0 && (
          <Group icon="today" title="지금 할 일" aside={<span className="tabular-nums text-[#8b95a1]">{rest.length}건 더</span>}>
            {rest.map((t) => (
              <Row key={t.id} tone={TODO_TONE[t.tone]} title={t.title} sub={t.detail} href={t.action ? undefined : t.href}
                action={t.action ? <span className="flex items-center gap-2"><Link href={t.href} className={`${smallBtn} bg-[#f2f4f6] text-[#191f28]`}>열기</Link><a href={t.action.href} className={smallBtn}>{t.action.label}</a></span> : undefined} />
            ))}
          </Group>
        ))}

      {/* 5. 영업 연락 */}
      {can.sales && (
        due.length === 0
          ? <Group icon="sales" title="오늘 연락할 곳" aside={<Link href="/admin/sales">영업 전체</Link>}><Row title="오늘 연락할 곳이 없어요" sub={can.addSales ? "새로 연락할 곳을 추가해 보세요" : undefined} /></Group>
          : (
            <Group icon="sales" title="오늘 연락할 곳" aside={<Link href="/admin/sales">영업 전체</Link>}>
              {due.slice(0, 8).map((x) => {
                const late = daysLate(x.next_at);
                return <Row key={x.id} tone={late > 0 ? "urgent" : "wait"} title={x.name} href={`/admin/sales/${x.id}`}
                  right={<Chip tone={late > 0 ? "danger" : "neutral"}>{late > 0 ? `${late}일 지남` : "오늘"}</Chip>} />;
              })}
              {due.length > 8 && <Row title={<span className="text-[#4e5968]">{due.length - 8}곳 더 보기</span>} href="/admin/sales" />}
            </Group>
          )
      )}

      {/* 6. 오늘·내일 현장 */}
      {(can.sites || can.sched) && (
        todaySites.length === 0 && tomorrowSites.length === 0
          ? <Group icon="sites" title="오늘·내일 현장" aside={can.sched ? <Link href="/admin/schedule">2주 일정</Link> : undefined}><Row title="잡힌 현장이 없어요" sub="오늘과 내일 모두 비어 있어요" /></Group>
          : [
            { day: data.today, rows: todaySites, label: "오늘" },
            { day: tomorrow, rows: tomorrowSites, label: "내일" },
          ].map(({ day, rows, label }, i) => (
            <Group key={day} icon="sites" title={<>{label} 현장 <span className="font-medium text-[#8b95a1]">{dayTitle(day)}</span></>} aside={i === 0 && can.sched ? <Link href="/admin/schedule">2주 일정</Link> : undefined}>
              {rows.length === 0 ? <Row title={<span className="font-medium text-[#8b95a1]">일정 없음</span>} />
                : rows.map(({ s, text }) => (
                  <Row key={s.id} title={s.title} sub={text} href={s.schedOnly ? undefined : `/admin/sites/${s.id}`}
                    right={s.crewName ? <span className="text-[14px] font-medium text-[#4e5968]">{s.crewName} 팀장</span> : <Chip tone="danger">팀장 미정</Chip>} />
                ))}
            </Group>
          ))
      )}

      {/* 7. 바로 하기: 큰 버튼 하나 + 나머지 */}
      {(primary || shortcuts.length > 0) && (
        <section aria-labelledby="go-h" className="grid gap-2">
          <h2 id="go-h" className="px-1 text-[15px] font-bold">바로 하기</h2>
          {primary && <Link href={primary.href} className={btnBlock}><Icon name="plus" size={20} />{primary.label}</Link>}
          {shortcuts.length > 0 && (
            <ul className="divide-y divide-[#f2f4f6] overflow-hidden rounded-2xl bg-white">
              {shortcuts.map((x) => x.ext
                ? <li key={x.label}><a href={x.href} target="_blank" rel="noopener noreferrer" className="flex min-h-[60px] items-center gap-3 px-4 py-3 active:bg-[#f9fafb]"><span className="min-w-0 flex-1"><span className="block text-[16px] font-semibold">{x.label}</span>{x.sub && <span className="block text-[13px] text-[#8b95a1]">{x.sub}</span>}</span><span aria-hidden className="text-[#b0b8c1]">↗</span></a></li>
                : <Row key={x.label} title={x.label} sub={x.sub} href={x.href} />)}
            </ul>
          )}
        </section>
      )}
    </Page>
  );
}
