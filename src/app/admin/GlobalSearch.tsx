"use client";

// 어느 화면에서든 메뉴·자주 하는 일·상담·견적서·계약서·현장·업체·영업·직원을 찾아 바로 들어간다.
// 볼 권한이 없는 목록은 서버가 막으므로(403) 조용히 빠진다. PC는 Ctrl+K로 열고 ↑↓·Enter로 고르며, '옆에 열기'로 지금 화면 옆에 띄운다.

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { crewText, Icon, SECTIONS, sectionOf, type IconName, type SectionKey } from "./ds";
import { STATUS_LABEL as PTN_STATUS } from "@/lib/ptnShared";
import { useRouter } from "next/navigation";
import { openSide, SideButton } from "./SidePane";
import { clearRecent, useRecent } from "./recent";

export type MenuEntry = { label: string; desc?: string; href: string; external?: boolean; icon?: string; section?: string };
type Hit = { key: string; label: string; sub: string; href: string; external?: boolean; section: SectionKey; icon?: IconName };

const norm = (v: string) => v.toLowerCase().replace(/[\s\-·.,()]/g, "");

async function getJson(url: string): Promise<unknown> {
  try {
    const r = await fetch(url, { cache: "no-store" });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

type Rec = Record<string, unknown>;

const KIND: [RegExp, string][] = [[/^\/admin\/leads\//, "상담"], [/^\/admin\/sites\//, "현장"], [/^\/admin\/sales\//, "영업"], [/^\/admin\/staff\//, "직원"], [/^\/admin\/partners\//, "업체"], [/^\/admin\/docs\/q\//, "견적서"], [/^\/admin\/docs\/c\//, "계약서"]];
function recentSub(href: string, at: number): string {
  const kind = KIND.find(([re]) => re.test(href))?.[1] ?? "";
  const mins = Math.max(0, Math.round((Date.now() - at) / 60000));
  const ago = mins < 1 ? "방금" : mins < 60 ? `${mins}분 전` : mins < 1440 ? `${Math.round(mins / 60)}시간 전` : `${Math.round(mins / 1440)}일 전`;
  return [kind, ago].filter(Boolean).join(" · ");
}
const str = (v: unknown) => (typeof v === "string" ? v : "");

export default function GlobalSearch({ open, onClose, menus }: { open: boolean; onClose: () => void; menus: MenuEntry[] }) {
  const [q, setQ] = useState("");
  const [data, setData] = useState<{ leads: Rec[]; sites: Rec[]; partners: Rec[]; sales: Rec[]; contracts: Rec[]; quotes: Rec[]; people: Rec[] } | null>(null);
  const [cur, setCur] = useState(0);
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const has = (h: string) => menus.some((m) => m.href === h);
  const recent = useRecent();

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = setTimeout(() => input.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; clearTimeout(t); window.removeEventListener("keydown", onKey); };
  }, [open, onClose]);

  // 처음 열 때 한 번 불러온다
  useEffect(() => {
    if (!open || data || loading) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    void Promise.all([
      has("/admin/leads") ? getJson("/api/admin/leads") : null,
      has("/admin/sites") ? getJson("/api/admin/sites") : null,
      has("/admin/partners") ? getJson("/api/admin/partners") : null,
      has("/admin/sales") ? getJson("/api/admin/sales") : null,
      has("/admin/docs") ? getJson("/api/admin/docs") : null,
      has("/admin/staff") ? getJson("/api/admin/staff") : null,
    ]).then(([l, s, p, sa, dc, st]) => {
      const arr = (v: unknown) => (Array.isArray(v) ? (v as Rec[]) : []);
      setData({
        leads: arr(l),
        sites: arr(s),
        partners: arr((p as { list?: { data?: unknown } } | null)?.list?.data),
        sales: arr((sa as { items?: unknown } | null)?.items ?? sa),
        contracts: arr((dc as { contracts?: unknown } | null)?.contracts),
        quotes: arr((dc as { quotes?: unknown } | null)?.quotes),
        people: arr((st as { people?: unknown } | null)?.people).filter((x) => x.status !== "removed"),
      });
      setLoading(false);
    });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const hits = useMemo(() => {
    const k = norm(q.trim());
    const out: { title: string; rows: Hit[]; total?: number; clear?: boolean }[] = [];
    const menuRows: Hit[] = menus
      .filter((m) => !k || norm(`${m.label}${m.desc ?? ""}`).includes(k))
      .map((m) => ({ key: `m-${m.href}-${m.label}`, label: m.label, sub: m.desc ?? "", href: m.href, external: m.external, section: (m.section as SectionKey) ?? (m.external ? "contract" : sectionOf(m.href)), icon: m.icon as IconName | undefined }));
    // 자주 하는 일: 권한 있는 것만, 찾는 말에 맞는 것만
    const acts: { label: string; sub: string; href: string; need: string; section: SectionKey; icon?: IconName }[] = [
      { label: "새 상담 넣기", sub: "전화·방문 문의를 바로 적기", href: "/admin/leads?new=1", need: "/admin/leads", section: "leads" },
      { label: "새 연락처 넣기", sub: "영업 목록에 연락할 곳 넣기", href: "/admin/sales?new=1", need: "/admin/sales", section: "sales" },
      { label: "오늘 연락할 곳", sub: "날짜 된 영업 연락처", href: "/admin/sales", need: "/admin/sales", section: "sales" },
      { label: "견적서 쓰기", sub: "새 견적서(지난 견적 항목 불러오기)", href: "/admin/docs/q/new", need: "/admin/docs/q/new", section: "contract", icon: "doc" },
      { label: "계약서 쓰기", sub: "새 계약서(견적서에서 채우기도)", href: "/admin/docs/c/new", need: "/admin/docs/c/new", section: "contract", icon: "pen" },
      { label: "서명 기다리는 계약서", sub: "보낸 서명 요청 확인", href: "/admin/docs?tab=c", need: "/admin/docs", section: "contract", icon: "doc" },
      { label: "오늘 현장", sub: "작업 중인 현장 일지", href: "/admin/sites?tab=working", need: "/admin/sites", section: "sites" },
      { label: "2주 일정", sub: "팀장 미정·예정일 지난 현장", href: "/admin/schedule", need: "/admin/schedule", section: "schedule" },
      { label: "승인할 것", sub: "지급·정산 조건·지우기 요청", href: "/admin/approvals", need: "/admin/approvals", section: "approvals" },
      { label: "업체 정산", sub: "업체별 월 정산서·지급 기록", href: "/admin/partners?tab=month", need: "/admin/partners?tab=month", section: "partners", icon: "won" },
      { label: "조직도·직원", sub: "회사·지점·팀, 직원 추가", href: "/admin/staff?tab=org", need: "/admin/staff", section: "staff" },
    ];
    // 영업이 주 일인 사람(현장 권한 없음)은 영업 일이 먼저, 나머지는 영업 일을 뒤로. 찾는 말이 없으면 6개만(나머지는 적으면 나와요)
    const salesFirst = has("/admin/sales") && !has("/admin/sites");
    const actAll = acts.filter((a) => has(a.need) && (!k || norm(`${a.label}${a.sub}`).includes(k)))
      .sort((x, y) => (salesFirst ? 0 : Number(x.section === "sales") - Number(y.section === "sales")));
    const actRows: Hit[] = (k ? actAll : actAll.slice(0, 6))
      .map((a) => ({ key: `x-${a.href}`, label: a.label, sub: a.sub, href: a.href, section: a.section, icon: a.icon }));
    // 최근 본 화면(이 기기에만 남김): 찾는 말이 없을 때 맨 위에. 지금 메뉴 권한으로 갈 수 있는 곳만
    const allowed = (href: string) => menus.some((m) => !m.external && (href === m.href || href.startsWith(`${m.href.split("?")[0]}/`)));
    const recentRows: Hit[] = (k ? [] : recent).filter((r) => allowed(r.href)).slice(0, 6)
      .map((r) => ({ key: `r-${r.href}`, label: r.title, sub: recentSub(r.href, r.at), href: r.href, section: sectionOf(r.href), icon: r.href.startsWith("/admin/docs/q/") ? "doc" : r.href.startsWith("/admin/docs/c/") ? "pen" : undefined }));
    if (recentRows.length) out.push({ title: "최근 본 화면", rows: recentRows, clear: true });
    if (actRows.length) out.push({ title: "자주 하는 일", rows: actRows, ...(actAll.length > actRows.length ? { total: actAll.length } : {}) });
    if (menuRows.length) out.push({ title: "메뉴", rows: menuRows });
    if (!k || !data) return out;
    const pick = (title: string, list: Rec[], f: (r: Rec) => Hit | null) => {
      const rows = list.map(f).filter((x): x is Hit => Boolean(x));
      if (rows.length) out.push({ title, rows: rows.slice(0, 6), total: rows.length });
    };
    pick("상담", data.leads, (r) => (norm([str(r.area), str(r.name), str(r.phone), str(r.memo)].join(" ")).includes(k) ? { key: `l-${r.id}`, label: str(r.area) || "상담", sub: [str(r.name), str(r.phone)].filter(Boolean).join(" · "), href: `/admin/leads/${r.id}`, section: "leads" } : null));
    pick("현장", data.sites, (r) => (norm([str(r.title), str(r.customer), str(r.crewName), str(r.contractNo)].join(" ")).includes(k) ? { key: `s-${r.id}`, label: str(r.title) || "현장", sub: [str(r.customer), str(r.crewName) && crewText(str(r.crewName))].filter(Boolean).join(" · "), href: `/admin/sites/${r.id}`, section: "sites" } : null));
    pick("업체", data.partners.filter((r) => !r.test), (r) => (norm([str(r.name), ...(Array.isArray(r.aliases) ? (r.aliases as string[]) : []), str(r.phone), str(r.rep)].join(" ")).includes(k) ? { key: `p-${r.id}`, label: str(r.name), sub: [str(r.kindLabel), PTN_STATUS[str(r.status) as keyof typeof PTN_STATUS] ?? "", str(r.phone)].filter(Boolean).join(" · "), href: `/admin/partners/${r.id}`, section: "partners" } : null));
    pick("견적서", data.quotes, (r) => (norm([str(r.no), str(r.title), str(r.customer), str(r.site)].join(" ")).includes(k) ? { key: `q-${r.id}`, label: str(r.title) || str(r.site) || "견적서", sub: [str(r.customer), str(r.no), typeof r.total === "number" ? `${(r.total as number).toLocaleString("ko-KR")}원` : ""].filter(Boolean).join(" · "), href: `/admin/docs/q/${r.id}`, section: "contract", icon: "doc" } : null));
    pick("계약서", data.contracts, (r) => (norm([str(r.no), str(r.title), str(r.client), str(r.addr), str(r.workName)].join(" ")).includes(k) ? { key: `c-${r.id}`, label: str(r.title) || str(r.addr) || "계약서", sub: [str(r.client), str(r.no), ({ draft: "작성 중", request: "서명 요청", signed: "서명 완료" } as Record<string, string>)[str(r.status)] ?? ""].filter(Boolean).join(" · "), href: `/admin/docs/c/${r.id}`, section: "contract", icon: "pen" } : null));
    pick("직원", data.people, (r) => (norm([str(r.name), str(r.phone), str(r.login)].join(" ")).includes(k) ? { key: `u-${r.id}`, label: str(r.name) || "직원", sub: [str(r.login), str(r.phone)].filter(Boolean).join(" · "), href: `/admin/staff/${r.id}`, section: "staff" } : null));
    pick("영업", data.sales, (r) => (norm([str(r.name), str(r.contact_name), str(r.phone), str(r.region)].join(" ")).includes(k) ? { key: `a-${r.id}`, label: str(r.name), sub: [str(r.contact_name), str(r.region)].filter(Boolean).join(" · "), href: `/admin/sales/${r.id}`, section: "sales" } : null));
    return out;
  }, [q, data, menus, recent]); // eslint-disable-line react-hooks/exhaustive-deps

  const flat = hits.flatMap((g) => g.rows);
  // 찾는 말이 바뀌면 첫 줄부터
  useEffect(() => { setCur(0); }, [q]); // eslint-disable-line react-hooks/set-state-in-effect
  const go = (h: Hit, side?: boolean) => {
    onClose();
    if (h.external) { window.open(h.href, "_blank", "noopener"); return; }
    if (side) { openSide(h.href); return; }
    const demo = window.location.pathname.startsWith("/admin-demo");
    router.push(demo ? "/admin-demo" + h.href.slice("/admin".length) + (h.href.includes("?") ? "&" : "?") + window.location.search.slice(1) : h.href);
  };
  const onKeys = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setCur((c) => Math.min(flat.length - 1, c + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setCur((c) => Math.max(0, c - 1)); }
    else if (e.key === "Enter" && flat[cur]) { e.preventDefault(); go(flat[cur], e.shiftKey); }
  };
  if (!open) return null;
  const count = flat.length;
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-[#f2f4f6]" role="dialog" aria-modal="true" aria-label="찾기">
      <div className="flex items-center gap-2 bg-white px-3 pb-3 pt-[calc(env(safe-area-inset-top)+12px)] shadow-[0_1px_0_#e5e8eb]">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">메뉴·손님·현장·업체 찾기</span>
          <Icon name="search" size={19} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8b95a1]" />
          <input ref={input} type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKeys} placeholder="손님·전화번호·현장·견적서·계약서·업체·직원·메뉴" enterKeyHint="search"
            className="block h-12 w-full rounded-xl bg-[#f2f4f6] pl-11 pr-3 text-[16px] text-[#191f28] outline-none placeholder:text-[#8b95a1]" />
        </label>
        <button type="button" onClick={onClose} className="h-12 shrink-0 rounded-xl px-3 text-[15px] font-semibold text-[#4e5968]">닫기</button>
      </div>
      <div className="flex-1 overflow-y-auto px-4 pb-10 pt-4">
        <div className="mx-auto grid max-w-2xl gap-5">
          {!q.trim() && <p className="px-1 text-[14px] text-[#6b7684]">손님 이름·전화번호·현장·견적서·계약서 번호·업체·직원 이름을 적어 보세요. <span className="hidden lg:inline">↑↓로 고르고 Enter로 열어요. Shift+Enter는 지금 화면 옆에 나란히 열어요.</span></p>}
          {q.trim() && loading && <p className="px-1 text-[14px] text-[#8b95a1]">목록을 불러오는 중이에요…</p>}
          {q.trim() && !loading && count === 0 && (
            <div className="grid justify-items-center gap-1 rounded-2xl bg-white px-4 py-10 text-center">
              <p className="text-[16px] font-bold">&lsquo;{q.trim()}&rsquo;로 찾은 게 없어요</p>
              <p className="text-[14px] text-[#8b95a1]">띄어쓰기 없이 짧게, 또는 전화번호 끝 4자리로 찾아 보세요</p>
            </div>
          )}
          {hits.map((g) => (
            <section key={g.title} className="grid gap-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-[14px] font-bold text-[#4e5968]">{g.title} <span className="font-medium text-[#8b95a1]">{g.total ?? g.rows.length}</span></h2>
                {g.clear && <button type="button" onClick={clearRecent} className="rounded-md px-2 py-1 text-[13px] font-semibold text-[#8b95a1] hover:bg-white">지우기</button>}
              </div>
              <ul className="divide-y divide-[#f2f4f6] overflow-hidden rounded-2xl bg-white">
                {g.rows.map((h) => {
                  const idx = flat.indexOf(h);
                  const inner = (
                    <>
                      <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: (SECTIONS[h.section] ?? SECTIONS.more).tint, color: (SECTIONS[h.section] ?? SECTIONS.more).color }}><Icon name={h.icon ?? (SECTIONS[h.section] ?? SECTIONS.more).icon} size={20} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[16px] font-semibold text-[#191f28]">{h.label}</span>
                        {h.sub && <span className="block truncate text-[13px] text-[#8b95a1]">{h.sub}</span>}
                      </span>
                      <span aria-hidden className="shrink-0 text-[#c9ced4]">{h.external ? <Icon name="ext" size={16} /> : <Icon name="chev" size={18} />}</span>
                    </>
                  );
                  const cls = `flex min-h-[60px] min-w-0 flex-1 items-center gap-3 px-4 py-2.5 active:bg-[#f9fafb] ${idx === cur ? "bg-[#f2f6f4]" : ""}`;
                  return (
                    <li key={h.key} className="flex items-center" onMouseEnter={() => setCur(idx)}>
                      {h.external
                        ? <a href={h.href} target="_blank" rel="noopener noreferrer" onClick={onClose} className={cls}>{inner}</a>
                        : <Link href={h.href} onClick={onClose} className={cls}>{inner}</Link>}
                      {!h.external && <span className="pr-3"><SideButton href={h.href} onDone={onClose} /></span>}
                    </li>
                  );
                })}
                {(g.total ?? 0) > g.rows.length && <li className="px-4 py-3 text-[13px] text-[#8b95a1]">{(g.total ?? 0) - g.rows.length}건 더 있어요 · 한 단어를 더 넣으면 좁혀져요</li>}
              </ul>
            </section>
          ))}
          <p className="px-1 text-[12px] text-[#b0b8c1]">내 역할로 볼 수 있는 것만 찾아져요.</p>
        </div>
      </div>
    </div>
  );
}
