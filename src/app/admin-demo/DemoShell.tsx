"use client";

// 미리보기 전용 예시 화면. 진짜 관리자 화면 부품을 그대로 쓰되, 서버 대신 이 파일의 가짜 데이터로 답한다.
// 아무것도 저장하지 않고, 실제 손님·업체 정보도 없다. 운영 사이트에서는 page.tsx가 404로 막는다.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import AdminNav from "../admin/AdminNav";
import AdminToday from "../admin/AdminToday";
import LeadsInbox from "../admin/leads/LeadsInbox";
import LeadDetail from "../admin/leads/[id]/LeadDetail";
import SitesList from "../admin/sites/SitesList";
import FieldLogEditor from "../admin/sites/[id]/FieldLogEditor";
import ScheduleView from "../admin/schedule/ScheduleView";
import AdminMore from "../admin/more/AdminMore";
import PartnersAdmin from "../admin/partners/PartnersAdmin";
import { LEAD_SOURCES, type Lead, type LeadSource } from "@/lib/leadShared";
import type { FieldLog } from "@/lib/fieldLog";
import { demoLeads, demoSites } from "./fixtures";

const BASE = "/admin-demo";
type Db = { leads: Lead[]; sites: FieldLog[] };
let db: Db | null = null;

const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
const summary = (s: FieldLog) => ({ ...s, entryCount: s.entries.length });

async function handle(u: URL, method: string, body: unknown): Promise<Response> {
  const d = db!;
  const parts = u.pathname.replace(/^\/api\/admin\/?/, "").split("/").filter(Boolean);
  const b = (body ?? {}) as Record<string, unknown>;
  if (parts[0] === "today" && method === "GET")
    return json({
      today: today(),
      leads: d.leads.map((l) => ({ id: l.id, area: l.area, name: l.name, phone: l.phone, status: l.status, source: l.source ?? "web", createdAt: l.createdAt, updatedAt: l.updatedAt, wantDate: l.wantDate, total: l.quote?.total ?? 0, type: l.quote?.type ?? "", siteId: l.siteId })),
      sites: d.sites.map((s) => ({ id: s.id, title: s.title, customer: s.customer, status: s.status, startDate: s.startDate, endDate: s.endDate, completedAt: s.completedAt, crewName: s.crewName ?? "", done: (s.checklist ?? []).filter((c) => c.done).length, total: (s.checklist ?? []).length, plan: s.plan ?? [] })),
      jobs: [{ id: "J1", org: "예시 인테리어", status: "requested", title: "예시 상가 원상복구", addr: "예시 강남구", createdAt: new Date().toISOString() }],
      errors: [],
    });
  if (parts[0] === "leads") {
    if (!parts[1] && method === "GET") return json(d.leads);
    if (!parts[1] && method === "POST") {
      if (!LEAD_SOURCES.includes(b.source as LeadSource) || b.source === "web") return json({ error: "어디서 온 문의인지 골라 주세요." }, 400);
      if (String(b.area ?? "").trim().length < 2) return json({ error: "현장 지역(시·구·동)을 적어 주세요." }, 400);
      const now = new Date().toISOString();
      const l: Lead = { id: `LDemoNew${Date.now()}`.slice(0, 24).padEnd(24, "x"), createdAt: now, updatedAt: now, name: String(b.name ?? ""), phone: String(b.phone ?? ""), area: String(b.area), wantDate: String(b.wantDate ?? ""), memo: String(b.memo ?? ""), photos: [], quote: null, consentAt: "", source: b.source as LeadSource, status: b.status === "contacted" ? "contacted" : "new", note: "", siteId: "" };
      d.leads.unshift(l);
      return json({ id: l.id }, 201);
    }
    const l = d.leads.find((x) => x.id === parts[1]);
    if (l && !parts[2] && method === "PUT") {
      Object.assign(l, typeof b.status === "string" ? { status: b.status } : {}, typeof b.note === "string" ? { note: b.note } : {}, { updatedAt: new Date().toISOString() });
      return json(l);
    }
  }
  if (parts[0] === "sites") {
    if (!parts[1] && method === "GET") return json(d.sites.map(summary));
    const s = d.sites.find((x) => x.id === parts[1]);
    if (s && !parts[2] && method === "GET") return json(s);
    if (s && !parts[2] && method === "PUT") {
      Object.assign(s, b, { updatedAt: new Date().toISOString() });
      return json(s);
    }
  }
  if (parts[0] === "partners" && method === "GET")
    return json({
      orgs: [{ id: "O1", name: "예시 인테리어", biz_no: null, kind: "인테리어", contact_name: "예시 실장", contact_phone: "010-0000-0009", status: "active", discount_pct: 10, is_test: true, note: null, users: [], open_jobs: 1 }],
      jobs: [{ id: "J1", org_id: "O1", org_name: "예시 인테리어", org_is_test: true, status: "requested", data: { title: "예시 상가 원상복구", addr: "예시 강남구", kind: "store", type: "store", py: 20 }, contract_id: null, fieldlog_id: null, owner_note: null, quote_total: null, created_at: new Date().toISOString(), contract: null }],
    });
  if (parts[0] === "push" && method === "GET") return json({ publicKey: null, devices: 0 });
  return json({ error: "예시 화면이라 저장되지 않아요." }, 400);
}

function install() {
  if (db || typeof window === "undefined") return;
  db = { leads: demoLeads(), sites: demoSites() };
  const orig = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const u = new URL(url, window.location.origin);
    if (u.origin !== window.location.origin || !u.pathname.startsWith("/api/admin")) return orig(input, init);
    let body: unknown = null;
    try {
      body = typeof init?.body === "string" ? JSON.parse(init.body) : null;
    } catch {
      body = null;
    }
    await new Promise((r) => setTimeout(r, 150));
    return handle(u, (init?.method ?? "GET").toUpperCase(), body);
  };
}

export default function DemoShell({ path }: { path: string[] }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    install();
    // 화면 부품의 '/admin/...' 링크를 예시 주소로 돌린다(진짜 관리자 화면으로 나가지 않게).
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a");
      const href = a?.getAttribute("href") ?? "";
      if (!href.startsWith("/admin") || href.startsWith(BASE)) return;
      e.preventDefault();
      e.stopPropagation();
      router.push(BASE + href.slice("/admin".length));
    };
    window.addEventListener("click", onClick, true);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReady(true);
    return () => window.removeEventListener("click", onClick, true);
  }, [router]);

  const adminPath = "/admin" + (path.length ? `/${path.join("/")}` : "");
  const [a, b] = path;
  let screen: React.ReactNode = null;
  if (ready && db) {
    if (!a) screen = <AdminToday />;
    else if (a === "leads" && !b) screen = <LeadsInbox base={BASE} />;
    else if (a === "leads" && b) {
      const l = db.leads.find((x) => x.id === b);
      screen = l ? <LeadDetail key={b} initial={l} /> : <p className="p-6">없는 예시 상담이에요.</p>;
    } else if (a === "sites" && !b) screen = <SitesList />;
    else if (a === "sites" && b) {
      const s = db.sites.find((x) => x.id === b);
      screen = s ? <FieldLogEditor key={b} initial={s} /> : <p className="p-6">없는 예시 현장이에요.</p>;
    } else if (a === "schedule") screen = <ScheduleView logs={db.sites.map(summary)} today={today()} />;
    else if (a === "more") screen = <AdminMore />;
    else if (a === "partners") screen = <PartnersAdmin />;
    else screen = <p className="mx-auto max-w-2xl px-4 py-6 text-slate-600">홈페이지 내용 편집 화면은 예시에 없어요. 지금과 같아요.</p>;
  }
  return (
    <div className="admin-page min-h-screen bg-[#f3f1eb]">
      <p className="bg-[#e85c2c] px-4 py-2 text-center text-sm font-bold text-white">예시 화면이에요 · 가짜 데이터라 눌러도 저장되지 않아요</p>
      <AdminNav path={adminPath} />
      {screen ?? <p className="mx-auto max-w-2xl px-4 py-6 text-sm text-slate-500">불러오는 중...</p>}
    </div>
  );
}
