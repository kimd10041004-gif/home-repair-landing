"use client";

// 어느 화면에서든 메뉴·상담·현장·업체·영업을 찾아 바로 들어간다.
// 볼 권한이 없는 목록은 서버가 막으므로(403) 조용히 빠진다.

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { crewText, Icon, SECTIONS, sectionOf, type IconName, type SectionKey } from "./ds";
import { STATUS_LABEL as PTN_STATUS } from "@/lib/ptnShared";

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
const str = (v: unknown) => (typeof v === "string" ? v : "");

export default function GlobalSearch({ open, onClose, menus }: { open: boolean; onClose: () => void; menus: MenuEntry[] }) {
  const [q, setQ] = useState("");
  const [data, setData] = useState<{ leads: Rec[]; sites: Rec[]; partners: Rec[]; sales: Rec[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const has = (h: string) => menus.some((m) => m.href === h);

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
    ]).then(([l, s, p, sa]) => {
      const arr = (v: unknown) => (Array.isArray(v) ? (v as Rec[]) : []);
      setData({
        leads: arr(l),
        sites: arr(s),
        partners: arr((p as { list?: { data?: unknown } } | null)?.list?.data),
        sales: arr((sa as { items?: unknown } | null)?.items ?? sa),
      });
      setLoading(false);
    });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const hits = useMemo(() => {
    const k = norm(q.trim());
    const out: { title: string; rows: Hit[]; total?: number }[] = [];
    const menuRows: Hit[] = menus
      .filter((m) => !k || norm(`${m.label}${m.desc ?? ""}`).includes(k))
      .map((m) => ({ key: `m-${m.href}-${m.label}`, label: m.label, sub: m.desc ?? "", href: m.href, external: m.external, section: (m.section as SectionKey) ?? (m.external ? "contract" : sectionOf(m.href)), icon: m.icon as IconName | undefined }));
    if (menuRows.length) out.push({ title: "메뉴", rows: menuRows });
    if (!k || !data) return out;
    const pick = (title: string, list: Rec[], f: (r: Rec) => Hit | null) => {
      const rows = list.map(f).filter((x): x is Hit => Boolean(x));
      if (rows.length) out.push({ title, rows: rows.slice(0, 6), total: rows.length });
    };
    pick("상담", data.leads, (r) => (norm([str(r.area), str(r.name), str(r.phone), str(r.memo)].join(" ")).includes(k) ? { key: `l-${r.id}`, label: str(r.area) || "상담", sub: [str(r.name), str(r.phone)].filter(Boolean).join(" · "), href: `/admin/leads/${r.id}`, section: "leads" } : null));
    pick("현장", data.sites, (r) => (norm([str(r.title), str(r.customer), str(r.crewName), str(r.contractNo)].join(" ")).includes(k) ? { key: `s-${r.id}`, label: str(r.title) || "현장", sub: [str(r.customer), str(r.crewName) && crewText(str(r.crewName))].filter(Boolean).join(" · "), href: `/admin/sites/${r.id}`, section: "sites" } : null));
    pick("업체", data.partners.filter((r) => !r.test), (r) => (norm([str(r.name), ...(Array.isArray(r.aliases) ? (r.aliases as string[]) : []), str(r.phone), str(r.rep)].join(" ")).includes(k) ? { key: `p-${r.id}`, label: str(r.name), sub: [str(r.kindLabel), PTN_STATUS[str(r.status) as keyof typeof PTN_STATUS] ?? "", str(r.phone)].filter(Boolean).join(" · "), href: `/admin/partners/${r.id}`, section: "partners" } : null));
    pick("영업", data.sales, (r) => (norm([str(r.name), str(r.contact_name), str(r.phone), str(r.region)].join(" ")).includes(k) ? { key: `a-${r.id}`, label: str(r.name), sub: [str(r.contact_name), str(r.region)].filter(Boolean).join(" · "), href: `/admin/sales/${r.id}`, section: "sales" } : null));
    return out;
  }, [q, data, menus]);

  if (!open) return null;
  const count = hits.reduce((n, g) => n + g.rows.length, 0);
  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-[#f2f4f6]" role="dialog" aria-modal="true" aria-label="찾기">
      <div className="flex items-center gap-2 bg-white px-3 pb-3 pt-[calc(env(safe-area-inset-top)+12px)] shadow-[0_1px_0_#e5e8eb]">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">메뉴·손님·현장·업체 찾기</span>
          <Icon name="search" size={19} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8b95a1]" />
          <input ref={input} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="메뉴, 손님 이름, 전화번호, 현장, 업체" enterKeyHint="search"
            className="block h-12 w-full rounded-xl bg-[#f2f4f6] pl-11 pr-3 text-[16px] text-[#191f28] outline-none placeholder:text-[#8b95a1]" />
        </label>
        <button type="button" onClick={onClose} className="h-12 shrink-0 rounded-xl px-3 text-[15px] font-semibold text-[#4e5968]">닫기</button>
      </div>
      <div className="flex-1 overflow-y-auto px-4 pb-10 pt-4">
        <div className="mx-auto grid max-w-2xl gap-5">
          {!q.trim() && <p className="px-1 text-[14px] text-[#6b7684]">가고 싶은 메뉴를 누르거나, 손님 이름·전화번호·현장 이름·업체 이름을 적어 보세요.</p>}
          {q.trim() && loading && <p className="px-1 text-[14px] text-[#8b95a1]">목록을 불러오는 중이에요…</p>}
          {q.trim() && !loading && count === 0 && (
            <div className="grid justify-items-center gap-1 rounded-2xl bg-white px-4 py-10 text-center">
              <p className="text-[16px] font-bold">&lsquo;{q.trim()}&rsquo;로 찾은 게 없어요</p>
              <p className="text-[14px] text-[#8b95a1]">띄어쓰기 없이 짧게, 또는 전화번호 끝 4자리로 찾아 보세요</p>
            </div>
          )}
          {hits.map((g) => (
            <section key={g.title} className="grid gap-2">
              <h2 className="px-1 text-[14px] font-bold text-[#4e5968]">{g.title} <span className="font-medium text-[#8b95a1]">{g.total ?? g.rows.length}</span></h2>
              <ul className="divide-y divide-[#f2f4f6] overflow-hidden rounded-2xl bg-white">
                {g.rows.map((h) => {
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
                  const cls = "flex min-h-[60px] items-center gap-3 px-4 py-2.5 active:bg-[#f9fafb]";
                  return (
                    <li key={h.key}>
                      {h.external
                        ? <a href={h.href} target="_blank" rel="noopener noreferrer" onClick={onClose} className={cls}>{inner}</a>
                        : <Link href={h.href} onClick={onClose} className={cls}>{inner}</Link>}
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
