"use client";

import { useCallback, useEffect, useState } from "react";
import { JOB_STATUS_TEXT, TYPE_TEXT, type JobData, type JobStatus } from "@/lib/partnerShared";

type User = { id: string; login: string; name: string; active: boolean; last_login: string | null; locked: boolean };
type Org = {
  id: string; name: string; biz_no: string | null; kind: string | null; contact_name: string | null; contact_phone: string | null;
  status: "active" | "paused"; discount_pct: number; is_test: boolean; note: string | null; users: User[]; open_jobs: number;
};
type Job = {
  id: string; org_id: string; org_name: string; org_is_test: boolean; status: JobStatus; data: JobData; contract_id: string | null;
  fieldlog_id: string | null; owner_note: string | null; quote_total: number | null; created_at: string; contract: { no?: string; status?: string } | null;
};

const ERR: Record<string, string> = {
  NOT_CONFIGURED: "이 서버에는 관리 설정이 없어 업체 기능을 연결할 수 없어요.",
  FORBIDDEN: "업체 기능이 아직 계약서 DB에 연결되지 않았어요.",
  BAD_PASS: "계약서 앱 비밀번호가 맞지 않아요.",
  LOCKED: "비밀번호를 여러 번 틀려서 잠시 잠겼어요. 15분 뒤 다시 해 주세요.",
  BAD_INPUT: "입력한 내용을 다시 확인해 주세요.",
  BAD_LOGIN: "아이디는 영문 소문자·숫자 3~20자로 정해 주세요.",
  WEAK_PASS: "비밀번호는 8자 이상으로 정해 주세요.",
  LOGIN_TAKEN: "이미 쓰는 아이디예요.",
  NO_CONTRACT: "그 계약서 번호(id)를 찾을 수 없어요.",
  TOO_MANY: "더 만들 수 없어요.",
};
const msgOf = (e?: string) => (e && ERR[e]) || "잠시 연결이 안 돼요. 조금 뒤 다시 해 주세요.";
const input = "min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base";
const btn = "min-h-11 rounded-lg bg-[#23392f] px-4 text-sm font-semibold text-white disabled:opacity-50";
const ghost = "min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700";

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const b = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(msgOf(b.error));
  return b;
}

function JobRow({ j, onSaved }: { j: Job; onSaved: () => void }) {
  const [st, setSt] = useState<JobStatus>(j.status);
  const [total, setTotal] = useState(j.quote_total != null ? String(j.quote_total) : "");
  const [cid, setCid] = useState(j.contract_id ?? "");
  const [fl, setFl] = useState(j.fieldlog_id ?? "");
  const [note, setNote] = useState(j.owner_note ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const d = j.data;
  async function save() {
    setBusy(true); setMsg("");
    try {
      await call(`/api/admin/partners/jobs/${j.id}`, "PATCH", { status: st, quote_total: total === "" ? "" : Number(total), contract_id: cid, fieldlog_id: fl, owner_note: note });
      setMsg("저장했어요."); onSaved();
    } catch (e) { setMsg(e instanceof Error ? e.message : ""); } finally { setBusy(false); }
  }
  return (
    <li className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs text-slate-500">{j.org_name}{j.org_is_test ? " · 시험 업체" : ""} · {new Date(j.created_at).toLocaleDateString("ko-KR")}</p>
          <p className="font-bold">{d.title}</p>
          <p className="text-sm text-slate-600">{d.addr}{d.type ? ` · ${TYPE_TEXT[d.type] ?? d.type}` : ""}{d.py ? ` · ${d.py}평` : ""}{d.wish ? ` · 희망 ${d.wish}` : ""}</p>
          {d.est?.total != null && <p className="text-sm text-slate-600">단가표 예상 {d.est.total.toLocaleString("ko-KR")}원(10% 할인·부가세 포함)</p>}
          {d.client && <p className="text-sm text-slate-600">업체 고객: {d.client}</p>}
          {d.memo && <p className="mt-1 whitespace-pre-wrap rounded-lg bg-slate-50 p-2 text-sm">{d.memo}</p>}
        </div>
        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold">{JOB_STATUS_TEXT[j.status]}</span>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="text-sm">상태<select className={input} value={st} onChange={(e) => setSt(e.target.value as JobStatus)}>{(Object.keys(JOB_STATUS_TEXT) as JobStatus[]).map((s) => <option key={s} value={s}>{JOB_STATUS_TEXT[s]}</option>)}</select></label>
        <label className="text-sm">다다 견적(부가세 포함, 원)<input className={input} inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value.replace(/\D/g, "").slice(0, 10))} /></label>
        <label className="text-sm">계약서 id <span className="text-slate-500">{j.contract ? `· ${j.contract.no ?? ""} ${j.contract.status === "signed" ? "서명 완료" : ""}` : ""}</span><input className={input} value={cid} onChange={(e) => setCid(e.target.value.trim())} placeholder="계약서 앱의 계약서 id" /></label>
        <label className="text-sm">현장 일지 id<input className={input} value={fl} onChange={(e) => setFl(e.target.value.trim())} placeholder="현장 일지 주소 /site/ 뒤 글자" /></label>
        <label className="text-sm sm:col-span-2">업체에 보일 메모<input className={input} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} /></label>
      </div>
      <div className="mt-2 flex items-center gap-3"><button type="button" className={btn} disabled={busy} onClick={save}>저장</button>{msg && <span className="text-sm text-slate-600">{msg}</span>}</div>
    </li>
  );
}

function UserForm({ org, onSaved }: { org: Org; onSaved: () => void }) {
  const [login, setLogin] = useState("");
  const [name, setName] = useState("");
  const [pass, setPass] = useState("");
  const [msg, setMsg] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    try { await call("/api/admin/partners/users", "POST", { org_id: org.id, login, name, pass }); setLogin(""); setName(""); setPass(""); setMsg("계정을 만들었어요. 아이디와 비밀번호를 담당자에게 직접 전해 주세요."); onSaved(); }
    catch (e2) { setMsg(e2 instanceof Error ? e2.message : ""); }
  }
  return (
    <form onSubmit={save} className="mt-2 grid gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-3">
      <input className={input} placeholder="아이디(영문)" value={login} onChange={(e) => setLogin(e.target.value.toLowerCase())} autoCapitalize="none" />
      <input className={input} placeholder="담당자 이름" value={name} onChange={(e) => setName(e.target.value)} />
      <input className={input} placeholder="처음 비밀번호 8자 이상" type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} />
      <button type="submit" className={`${btn} sm:col-span-3`}>담당자 계정 만들기</button>
      {msg && <p className="text-sm text-slate-600 sm:col-span-3">{msg}</p>}
    </form>
  );
}

function OrgCard({ o, onSaved }: { o: Org; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  async function toggleUser(u: User) {
    if (!window.confirm(u.active ? `${u.name} 계정을 멈출까요?` : `${u.name} 계정을 다시 열까요?`)) return;
    try { await call("/api/admin/partners/users", "POST", { id: u.id, org_id: o.id, login: u.login, name: u.name, active: !u.active }); onSaved(); } catch (e) { window.alert(e instanceof Error ? e.message : ""); }
  }
  async function toggleOrg() {
    const next = o.status === "active" ? "paused" : "active";
    if (!window.confirm(next === "paused" ? `${o.name} 업체 계정을 멈출까요? 로그인이 모두 풀려요.` : `${o.name} 업체 계정을 다시 열까요?`)) return;
    try { await call("/api/admin/partners", "POST", { ...o, status: next }); onSaved(); } catch (e) { window.alert(e instanceof Error ? e.message : ""); }
  }
  return (
    <li className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-bold">{o.name} {o.is_test && <span className="ml-1 rounded bg-amber-100 px-1.5 text-xs text-amber-800">시험</span>} {o.status === "paused" && <span className="ml-1 rounded bg-slate-200 px-1.5 text-xs">멈춤</span>}</p>
          <p className="text-sm text-slate-600">{[o.kind, o.contact_name, o.contact_phone, o.biz_no].filter(Boolean).join(" · ")}</p>
          <p className="text-sm text-slate-600">할인 {o.discount_pct}% · 진행 중 현장 {o.open_jobs}곳 · 담당자 {o.users.length}명</p>
        </div>
        <button type="button" className={ghost} onClick={() => setOpen((v) => !v)}>{open ? "접기" : "관리"}</button>
      </div>
      {open && (
        <div className="mt-3 grid gap-2">
          {o.users.map((u) => (
            <div key={u.id} className="flex items-center justify-between gap-2 text-sm">
              <span>{u.name} · {u.login}{u.locked ? " · 잠김" : ""}{!u.active ? " · 멈춤" : ""}{u.last_login ? ` · 최근 ${new Date(u.last_login).toLocaleDateString("ko-KR")}` : ""}</span>
              <button type="button" className={ghost} onClick={() => toggleUser(u)}>{u.active ? "멈추기" : "다시 열기"}</button>
            </div>
          ))}
          <UserForm org={o} onSaved={onSaved} />
          <button type="button" className={ghost} onClick={toggleOrg}>{o.status === "active" ? "업체 계정 멈추기" : "업체 계정 다시 열기"}</button>
        </div>
      )}
    </li>
  );
}

function OrgForm({ onSaved }: { onSaved: () => void }) {
  const [f, setF] = useState({ name: "", biz_no: "", kind: "", contact_name: "", contact_phone: "", is_test: false });
  const [msg, setMsg] = useState("");
  const set = (k: keyof typeof f, v: string | boolean) => setF((p) => ({ ...p, [k]: v }));
  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    try { await call("/api/admin/partners", "POST", { ...f, discount_pct: 10 }); setF({ name: "", biz_no: "", kind: "", contact_name: "", contact_phone: "", is_test: false }); setMsg("업체를 등록했어요. 아래에서 담당자 계정을 만들어 주세요."); onSaved(); }
    catch (e2) { setMsg(e2 instanceof Error ? e2.message : ""); }
  }
  return (
    <form onSubmit={save} className="grid gap-2 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
      <p className="font-bold sm:col-span-2">업체 등록</p>
      <input className={input} placeholder="상호" value={f.name} onChange={(e) => set("name", e.target.value)} required />
      <input className={input} placeholder="사업자등록번호" inputMode="numeric" value={f.biz_no} onChange={(e) => set("biz_no", e.target.value)} />
      <input className={input} placeholder="업종(인테리어 등)" value={f.kind} onChange={(e) => set("kind", e.target.value)} />
      <input className={input} placeholder="담당자" value={f.contact_name} onChange={(e) => set("contact_name", e.target.value)} />
      <input className={input} placeholder="담당자 휴대폰" inputMode="tel" value={f.contact_phone} onChange={(e) => set("contact_phone", e.target.value)} />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.is_test} onChange={(e) => set("is_test", e.target.checked)} /> 시험 업체</label>
      <button type="submit" className={`${btn} sm:col-span-2`}>업체 등록(할인 10%)</button>
      {msg && <p className="text-sm text-slate-600 sm:col-span-2">{msg}</p>}
    </form>
  );
}

function ConnectCard({ onDone }: { onDone: () => void }) {
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function connect(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg("");
    try { await call("/api/admin/partners/connect", "POST", { pass }); setPass(""); onDone(); }
    catch (e2) { setMsg(e2 instanceof Error ? e2.message : ""); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={connect} className="grid gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
      <p className="font-bold">업체 기능 연결</p>
      <p className="text-sm text-slate-700">처음 한 번만 해요. 계약서 앱(관리자 사이트) 비밀번호를 넣으면 이 홈페이지가 계약서 DB의 업체 기능에 연결돼요. 비밀번호는 확인에만 쓰고 저장하지 않아요.</p>
      <input className={input} type="password" autoComplete="current-password" placeholder="계약서 앱 비밀번호" value={pass} onChange={(e) => setPass(e.target.value)} required />
      <button type="submit" className={btn} disabled={busy}>{busy ? "연결 중…" : "업체 기능 연결"}</button>
      {msg && <p className="text-sm text-amber-900">{msg}</p>}
    </form>
  );
}

export default function PartnersAdmin() {
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [err, setErr] = useState("");
  const [needConnect, setNeedConnect] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const load = useCallback(async () => {
    const res = await fetch("/api/admin/partners", { cache: "no-store" });
    const b = (await res.json().catch(() => ({}))) as { orgs?: Org[]; jobs?: Job[]; error?: string };
    setLoaded(true);
    setNeedConnect(b.error === "FORBIDDEN");
    if (!res.ok) return setErr(b.error === "FORBIDDEN" ? "" : msgOf(b.error));
    setErr(""); setOrgs(b.orgs ?? []); setJobs(b.jobs ?? []);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);
  const openJobs = jobs.filter((j) => j.status !== "done" && j.status !== "canceled");
  return (
    <main className="mx-auto grid max-w-2xl gap-5 px-4 py-6 pb-28">
      <h1 className="text-2xl font-bold">업체</h1>
      {!loaded && <p className="text-slate-500">불러오는 중…</p>}
      {err && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{err}</p>}
      {needConnect && <ConnectCard onDone={() => void load()} />}
      <section className="grid gap-2">
        <h2 className="font-bold">업체 현장 요청 {openJobs.length ? `(${openJobs.length})` : ""}</h2>
        {openJobs.length ? <ul className="grid gap-2">{openJobs.map((j) => <JobRow key={j.id} j={j} onSaved={() => void load()} />)}</ul> : <p className="text-sm text-slate-500">진행 중인 업체 현장이 없어요.</p>}
      </section>
      <section className="grid gap-2">
        <h2 className="font-bold">업체 {orgs.length ? `(${orgs.length})` : ""}</h2>
        <ul className="grid gap-2">{orgs.map((o) => <OrgCard key={o.id} o={o} onSaved={() => void load()} />)}</ul>
        <OrgForm onSaved={() => void load()} />
      </section>
    </main>
  );
}
