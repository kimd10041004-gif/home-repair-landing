"use client";

// 영업 연락: 먼저 연락할 업체·고객사 목록. 첫 칸은 '오늘 연락할 곳'(다음 연락일이 오늘이거나 지난 곳).
import { AddButton, callBtn, FilterChips, ListLayout, Page, SearchBox, fmtPhone, phoneOk, Skeleton } from "../ds";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SALES_KIND_LABEL, SALES_STATUS_LABEL, type SalesKind, type SalesTarget } from "@/lib/orgShared";
import { Empty, Group, PageHead, Row, Sheet, type Tone } from "../partners/ui";
import { btnBlock, input, label } from "../partners/parts";
import { call, errText } from "../staff/shared";

type Tab = "today" | "warm" | "all" | "won" | "closed";
const TABS: { key: Tab; label: string }[] = [
  { key: "today", label: "오늘" },
  { key: "warm", label: "관심" },
  { key: "won", label: "거래 중" },
  { key: "closed", label: "보류·거절" },
  { key: "all", label: "전체" },
];
export const seoulToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
const closed = (t: SalesTarget) => t.dnc || t.status === "refused" || t.status === "paused";
const inTab = (t: SalesTarget, tab: Tab, today: string) =>
  tab === "today" ? !closed(t) && t.status !== "won" && Boolean(t.next_at && t.next_at <= today)
    : tab === "warm" ? !closed(t) && (t.status === "interested" || t.status === "meeting")
    : tab === "won" ? t.status === "won"
    : tab === "closed" ? closed(t)
    : !closed(t);

export function dueText(next: string | null, today: string): { text: string; tone: Tone } {
  if (!next) return { text: "날짜 없음", tone: "none" };
  const d = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${next}T00:00:00Z`)) / 86400000);
  if (d > 0) return { text: `${d}일 지남`, tone: "urgent" };
  if (d === 0) return { text: "오늘", tone: "wait" };
  if (d === -1) return { text: "내일", tone: "none" };
  return { text: `${Number(next.slice(5, 7))}/${Number(next.slice(8))}`, tone: "none" };
}

export default function SalesList({ base = "/admin" }: { base?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [items, setItems] = useState<SalesTarget[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(() => (TABS.some((t) => t.key === params.get("tab")) ? (params.get("tab") as Tab) : "today"));
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(params.get("new") === "1");
  const today = seoulToday();
  // 내가 맡은 곳은 '담당 ○○'을 빼고 보여 준다
  const [myName, setMyName] = useState("");
  useEffect(() => {
    fetch("/api/admin/me", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
      .then((d: { root?: boolean; name?: string; person?: { name: string } } | null) => setMyName(d ? (d.root ? (d.name ?? "") : (d.person?.name ?? "")) : ""))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let live = true;
    call<{ items: SalesTarget[] }>("/api/admin/sales", "GET")
      .then((r) => live && setItems(r.items))
      .catch((e) => live && setError(errText(e)));
    return () => {
      live = false;
    };
  }, []);

  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t.key, (items ?? []).filter((x) => inTab(x, t.key, today)).length])) as Record<Tab, number>, [items, today]);
  const query = q.trim().replace(/-/g, "");
  const shown = (items ?? [])
    .filter((x) => inTab(x, tab, today))
    .filter((x) => !query || [x.name, x.region, x.contact_name, x.phone, x.note, SALES_KIND_LABEL[x.kind]].some((v) => (v ?? "").replace(/-/g, "").includes(query)));
  const go = (t: Tab) => {
    setTab(t);
    router.replace(`${base}/sales?tab=${t}`, { scroll: false });
  };

  return (
    <Page wide>
      <PageHead section="sales" title="영업 연락" sub="먼저 연락할 업체·고객사. 연락할 때마다 기록을 남기면 다음 연락일이 정해져요." right={<AddButton label="새 연락처" onClick={() => setAdding(true)} />} />
      <ListLayout side={<>
        <SearchBox value={q} onChange={setQ} placeholder="이름·지역·전화로 찾기" label="영업 연락 찾기" />
        <FilterChips label="영업 칸" value={tab} onChange={go} items={TABS.map((t) => ({ key: t.key, label: t.label, count: counts[t.key], hot: t.key === "today" }))} />
      </>}>
      {error && <p className="rounded-2xl bg-[#ffeeee] p-4 text-[15px] text-[#d22030]">{error}</p>}
      {!items && !error && <Skeleton />}
      {items && (
        <Group footer={tab === "closed" ? "연락 거절한 곳은 다시 연락하지 않아요. 기록은 남아 있어요." : undefined}>
          {shown.length ? shown.map((x) => {
            const d = dueText(x.next_at, today);
            return (
              <Row key={x.id} href={`${base}/sales/${x.id}`} tone={x.dnc ? "none" : d.tone}
                title={x.name}
                sub={[SALES_KIND_LABEL[x.kind], x.region, SALES_STATUS_LABEL[x.status], x.ownerName ? (x.ownerName === myName ? "" : `담당 ${x.ownerName}`) : "담당 없음"].filter(Boolean).join(" · ")}
                right={x.dnc ? "거절" : x.status === "won" ? "거래 중" : <span className={d.tone === "urgent" ? "text-[#d22030]" : undefined}>{d.text}</span>} rightSub={x.touches ? `연락 ${x.touches}번` : "아직 연락 전"}
                action={tab === "today" && x.phone && !x.dnc ? <a href={`tel:${x.phone.replace(/[^0-9+]/g, "")}`} className={callBtn} aria-label={`${x.name}에 전화`}>전화</a> : undefined} />
            );
          }) : <li><Empty title={tab === "today" ? "오늘 연락할 곳이 없어요" : "해당하는 곳이 없어요"} text={tab === "today" ? "새 연락처를 넣거나 '전체'에서 다음 연락일을 정해 보세요." : undefined} /></li>}
        </Group>
      )}
      </ListLayout>
      <Sheet open={adding} title="새 연락처 넣기" onClose={() => setAdding(false)}>
        {adding && <SalesForm onSaved={(id) => router.push(`${base}/sales/${id}`)} />}
      </Sheet>
    </Page>
  );
}

/** 연락할 곳 추가·고치기 */
export function SalesForm({ t, onSaved }: { t?: SalesTarget; onSaved: (id: string) => void }) {
  const [f, setF] = useState({
    name: t?.name ?? "", kind: (t?.kind ?? "interior") as SalesKind, contact_name: t?.contact_name ?? "", phone: t?.phone ?? "",
    region: t?.region ?? "", source: t?.source ?? "", next_at: t?.next_at ?? seoulToday(), note: t?.note ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const hidden = t?.piiHidden;
  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      const body: Record<string, unknown> = { ...f };
      if (hidden) {
        delete body.phone;
        delete body.contact_name;
      }
      const r = t ? await call<{ id: string }>(`/api/admin/sales/${t.id}`, "PUT", body) : await call<{ id: string }>("/api/admin/sales", "POST", body);
      onSaved(r.id);
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-4">
      <label className={label}>업체·가게 이름<input className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="예: OO인테리어" /></label>
      <label className={label}>종류
        <select className={input} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as SalesKind })}>
          {Object.entries(SALES_KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      {!hidden && (
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>상대 담당자 <span className="text-[#8b95a1]">(선택)</span><input className={input} value={f.contact_name} onChange={(e) => setF({ ...f, contact_name: e.target.value })} placeholder="예: 김실장" /></label>
          <label className={label}>전화 <span className="text-[#8b95a1]">(선택)</span><input className={input} type="tel" inputMode="tel" autoComplete="off" value={f.phone} aria-invalid={!phoneOk(f.phone)} onChange={(e) => setF({ ...f, phone: fmtPhone(e.target.value) })} placeholder="010-0000-0000" /></label>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label className={label}>지역<input className={input} value={f.region} onChange={(e) => setF({ ...f, region: e.target.value })} placeholder="예: 마포·서대문" /></label>
        <label className={label}>어디서 찾았나<input className={input} value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} placeholder="예: 네이버 지도" /></label>
      </div>
      <label className={label}>다음 연락일<input type="date" className={input} value={f.next_at} onChange={(e) => setF({ ...f, next_at: e.target.value })} /></label>
      <label className={label}>메모 <span className="text-[#8b95a1]">(선택)</span><textarea className="mt-1.5 block w-full rounded-xl border border-[#e5e8eb] bg-white p-3 text-base" rows={3} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="예: 상가 원상복구 많이 함, 대표가 오전에 통화 가능" /></label>
      {err && <p className="rounded-xl bg-[#ffeeee] p-3 text-[14px] text-[#d22030]" role="alert">{err}</p>}
      <button type="button" className={btnBlock} disabled={busy || !f.name.trim()} onClick={() => void submit()}>{busy ? "저장하는 중" : t ? "저장" : "넣기"}</button>
    </div>
  );
}
