"use client";

// 업체 관리: 업체 명부는 하나(계약서 DB의 ptn_partners)다.
// 여기서 업체 등록·정산 조건·가입 링크·월 정산서·증거 기록·업체 계정·업체 현장 요청을 모두 다룬다.
// 업체가 실제로 서명하는 가입 화면과 정산서 화면은 업체용 사이트에 있다(링크로 연결).

import { useCallback, useEffect, useState } from "react";
import { JOB_STATUS_TEXT, TYPE_TEXT, type JobData, type JobStatus } from "@/lib/partnerShared";
import {
  EVENT_LABEL, KIND_DESC, KIND_LABEL, PORTAL_KINDS, PTN_KINDS, SELF_JOIN, STATUS_LABEL, ptnErrorText, settleLine, settleRows, stmtMessage,
  type PtnKind, type PtnList, type PtnPartner, type PtnStatus, type PtnUser, type Settle,
} from "@/lib/ptnShared";

type Job = {
  id: string; org_id: string; org_name: string; org_is_test: boolean; org_kind?: PtnKind; status: JobStatus; data: JobData; contract_id: string | null;
  fieldlog_id: string | null; owner_note: string | null; quote_total: number | null; created_at: string; contract: { no?: string; status?: string } | null;
};
type Evidence = {
  partner: { name: string };
  joins: { status: string; signer: string | null; signed_at: string | null; doc_hash: string | null; snapshot: { settle?: Settle } | null;
    consents: { terms_ver?: string; bizchk?: { b_no?: string; status?: string; at?: string }; idv?: { name?: string; at?: string; test?: boolean } } | null }[];
  statements: { month: string; status: string; due_at: string; deemed: boolean; answer: { reason?: string } | null; totals: { amount: number; calc: number } | null }[];
  log: { at: string; ev: string }[];
  users: { login: string; name: string; active: boolean; created_at: string }[];
};

const input = "min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base";
const btn = "min-h-11 rounded-lg bg-[#23392f] px-4 text-sm font-semibold text-white disabled:opacity-50";
const ghost = "min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 disabled:opacity-50";
const won = (n: number | null | undefined) => `${Math.round(Number(n) || 0).toLocaleString("ko-KR")}원`;
const day = (s: string | null | undefined) => (s ? new Date(s).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const thisMonth = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit" }).format(new Date()).slice(0, 7);
const STATUS_TONE: Record<PtnStatus, string> = {
  invited: "bg-amber-100 text-amber-900", applied: "bg-amber-100 text-amber-900", review: "bg-amber-100 text-amber-900",
  active: "bg-emerald-100 text-emerald-900", stopped: "bg-slate-200 text-slate-700",
};

async function call<T = Record<string, unknown>>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const b = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(ptnErrorText(b.error));
  return b;
}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : ptnErrorText(undefined));

function copy(text: string, done: (m: string) => void) {
  navigator.clipboard.writeText(text).then(() => done("복사했어요."), () => done("복사가 안 돼요. 글을 길게 눌러 직접 복사해 주세요."));
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return <tr className="border-t border-slate-200 align-top"><th className="w-28 py-1.5 pr-2 text-left font-semibold text-slate-600">{k}</th><td className="break-all py-1.5">{children}</td></tr>;
}

// ── 업체 현장 요청 ──────────────────────────────────────────────────────────
function JobRow({ j, onSaved }: { j: Job; onSaved: () => void }) {
  const [st, setSt] = useState<JobStatus>(j.status);
  const [total, setTotal] = useState(j.quote_total != null ? String(j.quote_total) : "");
  const [cid, setCid] = useState(j.contract_id ?? "");
  const [fl, setFl] = useState(j.fieldlog_id ?? "");
  const [note, setNote] = useState(j.owner_note ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [open, setOpen] = useState(false);
  const d = j.data;
  async function save() {
    setBusy(true); setMsg("");
    try {
      await call(`/api/admin/partners/jobs/${j.id}`, "PATCH", { status: st, quote_total: total === "" ? "" : Number(total), contract_id: cid, fieldlog_id: fl, owner_note: note });
      setMsg("저장했어요."); onSaved();
    } catch (e) { setMsg(errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <li className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-slate-500">{j.org_name}{j.org_kind ? ` · ${KIND_LABEL[j.org_kind]}` : ""}{j.org_is_test ? " · 시험 업체" : ""} · {new Date(j.created_at).toLocaleDateString("ko-KR")}</p>
          <p className="font-bold">{d.title}</p>
          <p className="text-sm text-slate-600">{d.addr}{d.type ? ` · ${TYPE_TEXT[d.type] ?? d.type}` : ""}{d.py ? ` · ${d.py}평` : ""}{d.wish ? ` · 희망 ${d.wish}` : ""}</p>
          {d.est?.total != null && <p className="text-sm text-slate-600">단가표 예상 {d.est.total.toLocaleString("ko-KR")}원(부가세 포함)</p>}
          {d.client && <p className="text-sm text-slate-600">업체 고객: {d.client}</p>}
          {d.memo && <p className="mt-1 whitespace-pre-wrap rounded-lg bg-slate-50 p-2 text-sm">{d.memo}</p>}
        </div>
        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold">{JOB_STATUS_TEXT[j.status]}</span>
      </div>
      {open ? (
        <>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="text-sm">상태<select className={input} value={st} onChange={(e) => setSt(e.target.value as JobStatus)}>{(Object.keys(JOB_STATUS_TEXT) as JobStatus[]).map((s) => <option key={s} value={s}>{JOB_STATUS_TEXT[s]}</option>)}</select></label>
        <label className="text-sm">다다 견적(부가세 포함, 원)<input className={input} inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value.replace(/\D/g, "").slice(0, 10))} /></label>
        <label className="text-sm">계약서 id <span className="text-slate-500">{j.contract ? `· ${j.contract.no ?? ""} ${j.contract.status === "signed" ? "서명 완료" : ""}` : ""}</span><input className={input} value={cid} onChange={(e) => setCid(e.target.value.trim())} placeholder="계약서 앱의 계약서 id" /></label>
        <label className="text-sm">현장 일지 id<input className={input} value={fl} onChange={(e) => setFl(e.target.value.trim())} placeholder="현장 일지 주소 /site/ 뒤 글자" /></label>
        <label className="text-sm sm:col-span-2">업체에 보일 메모<input className={input} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} /></label>
      </div>
      <div className="mt-2 flex items-center gap-3"><button type="button" className={btn} disabled={busy} onClick={save}>저장</button><button type="button" className={ghost} onClick={() => setOpen(false)}>접기</button>{msg && <span className="text-sm text-slate-600">{msg}</span>}</div>
            </>
      ) : (
        <div className="mt-3 flex items-center gap-3">
          <button type="button" className={btn} onClick={() => setOpen(true)}>처리하기</button>
          <span className="text-sm text-slate-500">{j.quote_total != null ? `다다 견적 ${j.quote_total.toLocaleString("ko-KR")}원` : "견적 금액·계약서·현장 일지 연결"}</span>
          {msg && <span className="text-sm text-slate-600">{msg}</span>}
        </div>
      )}
    </li>
  );
}

// ── 업체 한 곳의 패널들 ────────────────────────────────────────────────────
function EditPanel({ p, kinds, onSaved }: { p: PtnPartner; kinds: PtnList["kinds"]; onSaved: (msg: string) => void }) {
  const [kind, setKind] = useState<PtnKind>(p.kind);
  const [name, setName] = useState(p.name);
  const [aliases, setAliases] = useState(p.aliases.join(", "));
  const [phone, setPhone] = useState(p.phone ?? "");
  const [memo, setMemo] = useState(p.memo ?? "");
  const [status, setStatus] = useState<PtnStatus>(p.status);
  const [s, setS] = useState<Settle>(p.settle ?? {});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const setK = <K extends keyof Settle>(k: K, v: Settle[K]) => setS((o) => ({ ...o, [k]: v }));
  function changeKind(k: PtnKind) {
    setKind(k);
    setS(k === p.kind ? p.settle : kinds[k]);
  }
  async function save() {
    if (status === "stopped" && p.status !== "stopped" && !window.confirm(`${p.name} 거래를 중지할까요? 업체 계정 로그인도 모두 끊겨요.`)) return;
    setBusy(true); setMsg("");
    try {
      await call("/api/admin/partners", "POST", { id: p.id, kind, name, aliases: aliases.split(",").map((x) => x.trim()).filter(Boolean), phone, memo, status, settle: s });
      onSaved("저장했어요.");
    } catch (e) { setMsg(errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <div className="grid gap-2 rounded-lg bg-slate-50 p-3">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-sm">업체 종류<select className={input} value={kind} onChange={(e) => changeKind(e.target.value as PtnKind)}>{PTN_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></label>
        <label className="text-sm">상태<select className={input} value={status} onChange={(e) => setStatus(e.target.value as PtnStatus)}>{(Object.keys(STATUS_LABEL) as PtnStatus[]).map((k) => <option key={k} value={k}>{STATUS_LABEL[k]}</option>)}</select></label>
        <label className="text-sm">이름<input className={input} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
        <label className="text-sm">연락처<input className={input} inputMode="tel" value={phone} maxLength={14} onChange={(e) => setPhone(e.target.value.replace(/[^0-9-]/g, ""))} /></label>
        <label className="text-sm sm:col-span-2">다른 이름 <span className="text-slate-500">(쉼표로. 일정에 적힌 이름과 맞출 때 씀)</span><input className={input} value={aliases} onChange={(e) => setAliases(e.target.value)} /></label>
        <label className="text-sm sm:col-span-2">메모<input className={input} value={memo} maxLength={500} onChange={(e) => setMemo(e.target.value)} /></label>
      </div>
      <p className="mt-1 text-sm font-bold">정산 조건</p>
      <div className="grid gap-2 sm:grid-cols-3">
        {s.mode !== "unit" && <label className="text-sm">요율(%)<input className={input} inputMode="decimal" value={s.rate ?? 0} onChange={(e) => setK("rate", Number(e.target.value.replace(/[^0-9.]/g, "")) || 0)} /></label>}
        <label className="text-sm">부가세<select className={input} value={s.vat ?? "excl"} onChange={(e) => setK("vat", e.target.value as Settle["vat"])}><option value="excl">별도</option><option value="incl">포함</option></select></label>
        <label className="text-sm">이의 기간(일)<input className={input} inputMode="numeric" value={s.objectDays ?? 7} onChange={(e) => setK("objectDays", Math.max(3, Math.min(30, Number(e.target.value.replace(/\D/g, "")) || 7)))} /></label>
      </div>
      <label className="text-sm">계산 기준<input className={input} value={s.base ?? ""} onChange={(e) => setK("base", e.target.value)} /></label>
      <label className="text-sm">마감<input className={input} value={s.close ?? ""} onChange={(e) => setK("close", e.target.value)} /></label>
      <label className="text-sm">정산서 발송<input className={input} value={s.stmt ?? ""} onChange={(e) => setK("stmt", e.target.value)} /></label>
      <label className="text-sm">지급일<input className={input} value={s.pay ?? ""} onChange={(e) => setK("pay", e.target.value)} /></label>
      <p className="text-xs text-slate-500">정산 조건을 바꿔도 이미 서명한 가입 문서는 그대로 남아요. 바뀐 조건은 새 가입 링크로 다시 동의받아야 해요.</p>
      <div className="flex items-center gap-3"><button type="button" className={btn} disabled={busy} onClick={save}>저장</button>{msg && <span className="text-sm text-red-700">{msg}</span>}</div>
    </div>
  );
}

function InvitePanel({ p, idvLive, onDone }: { p: PtnPartner; idvLive: boolean; onDone: () => void }) {
  const [biz, setBiz] = useState(true);
  const [idv, setIdv] = useState(true);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const locked = !p.test && !idvLive;
  async function make() {
    if (p.join?.status === "pending" && !window.confirm("새 링크를 만들면 지금 링크는 닫혀요. 만들까요?")) return;
    setBusy(true); setMsg("");
    try { const r = await call<{ url: string }>("/api/admin/partners/invite", "POST", { id: p.id, req: { biz, idv } }); setUrl(r.url); onDone(); }
    catch (e) { setMsg(errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <div className="grid gap-2 rounded-lg bg-slate-50 p-3">
      <p className="text-sm text-slate-700">업체가 링크를 열어 국세청 사업자 확인, 대표자 본인인증, 약관·정산 조건 서명을 해요. 14일 동안 열려요. 업체에게 보내는 일은 사장님이 직접 해 주세요.</p>
      {locked && <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900">본인인증이 아직 시험 모드라 실제 업체 가입 링크는 잠겨 있어요. KG이니시스 실제 인증이 열리면 만들 수 있어요.</p>}
      {p.test && !url && (
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={biz} onChange={(e) => setBiz(e.target.checked)} /> 사업자 조회 넣기</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={idv} onChange={(e) => setIdv(e.target.checked)} /> 본인인증(시험) 넣기</label>
        </div>
      )}
      {url ? (
        <div className="grid gap-2">
          <p className="break-all rounded-lg bg-white p-2 font-mono text-xs">{url}</p>
          <div className="flex flex-wrap gap-2"><button type="button" className={btn} onClick={() => copy(url, setMsg)}>주소 복사</button><a className={`${ghost} inline-flex items-center`} href={url} target="_blank" rel="noopener noreferrer">열어 보기 ↗</a></div>
        </div>
      ) : (
        <button type="button" className={btn} disabled={busy || locked} onClick={make}>{busy ? "만드는 중…" : "가입 링크 만들기"}</button>
      )}
      {msg && <p className="text-sm text-slate-700">{msg}</p>}
    </div>
  );
}

type StmtRes = { url: string; totals: { count: number; amount: number; calc: number }; objectDays: number };

function StatementPanel({ p, onDone }: { p: PtnPartner; onDone: () => void }) {
  const [month, setMonth] = useState(thisMonth());
  const [res, setRes] = useState<StmtRes | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function make() {
    setBusy(true); setMsg("");
    const lines = p.test ? [
      { date: `${month}-03`, title: "시험 현장 A · 아파트 내부 철거", amount: 500000 },
      { date: `${month}-10`, title: "시험 현장 B · 욕실 철거", amount: 800000, paid: true, paidAt: `${month}-12` },
      { date: `${month}-21`, title: "시험 현장 C · 상가 원상복구", amount: 200000 },
    ] : null;
    try { setRes(await call<StmtRes>("/api/admin/partners/statement", "POST", { id: p.id, month, lines })); onDone(); }
    catch (e) { setMsg(errMsg(e)); } finally { setBusy(false); }
  }
  const text = res ? stmtMessage(p.name, month, res.url, res.objectDays) : "";
  return (
    <div className="grid gap-2 rounded-lg bg-slate-50 p-3">
      <p className="text-sm text-slate-700">그 달 일정에 적힌 이 업체 일감으로 정산서를 만들어요{p.test ? " (시험 업체는 예시 현장 3건)" : ""}. 같은 달을 다시 만들면 이전 정산서는 무효가 돼요.</p>
      {!res ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-sm">정산 월<input className={input} type="month" value={month} onChange={(e) => setMonth(e.target.value)} /></label>
          <button type="button" className={btn} disabled={busy} onClick={make}>{busy ? "만드는 중…" : "정산서 만들기"}</button>
        </div>
      ) : (
        <div className="grid gap-2">
          <p className="text-sm">{res.totals.count}건 · 공사금액 {won(res.totals.amount)} · 계산 금액 <b>{won(res.totals.calc)}</b></p>
          <p className="text-sm font-bold">업체에 보낼 문구</p>
          <p className="whitespace-pre-wrap rounded-lg bg-white p-2 text-sm">{text}</p>
          <p className="text-xs text-slate-500">약관상 &quot;기한 안에 답이 없으면 확인으로 본다&quot;는 안내를 정산서마다 따로 알려야 해서, 이 문구 그대로 보내 주세요. 보내는 일은 사장님이 해 주세요.</p>
          <div className="flex flex-wrap gap-2"><button type="button" className={btn} onClick={() => copy(text, setMsg)}>문구 복사</button><a className={`${ghost} inline-flex items-center`} href={res.url} target="_blank" rel="noopener noreferrer">열어 보기 ↗</a></div>
        </div>
      )}
      {msg && <p className="text-sm text-slate-700">{msg}</p>}
    </div>
  );
}

function EvidencePanel({ p }: { p: PtnPartner }) {
  const [ev, setEv] = useState<Evidence | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    let live = true;
    call<Evidence>(`/api/admin/partners/evidence?id=${encodeURIComponent(p.id)}`, "GET").then((r) => { if (live) setEv(r); }, (e) => { if (live) setMsg(errMsg(e)); });
    return () => { live = false; };
  }, [p.id]);
  if (msg) return <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{msg}</p>;
  if (!ev) return <p className="p-3 text-sm text-slate-500">불러오는 중…</p>;
  const j = ev.joins.find((x) => x.status === "signed");
  const c = j?.consents ?? {};
  return (
    <div className="grid gap-3 rounded-lg bg-slate-50 p-3 text-sm">
      <div>
        <p className="font-bold">가입 문서</p>
        {j ? (
          <table className="w-full"><tbody>
            <Row k="서명">{j.signer ?? ""} · {day(j.signed_at)}</Row>
            <Row k="사업자 조회">{c.bizchk?.status ? `${c.bizchk.b_no ?? ""} · ${c.bizchk.status} · ${day(c.bizchk.at)}` : "건너뜀 (시험)"}</Row>
            <Row k="본인인증">{c.idv?.name ? `${c.idv.name} · ${day(c.idv.at)}${c.idv.test ? " (시험 인증)" : ""}` : "건너뜀 (시험)"}</Row>
            <Row k="동의">약관 {c.terms_ver ?? ""} · 정산 조건 · 개인정보 · 전자 서명</Row>
            <Row k="문서 고유값"><span className="font-mono text-xs">{j.doc_hash}</span></Row>
          </tbody></table>
        ) : <p className="text-slate-500">아직 가입 서명이 없어요.</p>}
      </div>
      {j?.snapshot?.settle && (
        <div><p className="font-bold">동의한 정산 조건</p><table className="w-full"><tbody>{settleRows(j.snapshot.settle).map(([k, v]) => <Row key={k} k={k}>{v}</Row>)}</tbody></table></div>
      )}
      {ev.statements.length > 0 && (
        <div><p className="font-bold">월 정산서</p><table className="w-full"><tbody>{ev.statements.map((s) => (
          <Row key={s.month + s.due_at} k={s.month}>{won(s.totals?.amount)} · {s.status === "confirmed" ? "확인 서명" : s.status === "objected" ? `이의: ${s.answer?.reason ?? ""}` : s.deemed ? "기간 지나 확인 간주" : `답 대기 (${day(s.due_at)}까지)`}</Row>
        ))}</tbody></table></div>
      )}
      {ev.users.length > 0 && (
        <div><p className="font-bold">업체 계정</p><table className="w-full"><tbody>{ev.users.map((u) => <Row key={u.login} k={u.login}>{u.name} · {u.active ? "사용 중" : "멈춤"} · 만든 날 {day(u.created_at)}</Row>)}</tbody></table></div>
      )}
      <div><p className="font-bold">전체 기록 (지울 수 없음)</p><table className="w-full"><tbody>{ev.log.map((l, i) => <Row key={i} k={day(l.at)}>{EVENT_LABEL[l.ev] ?? l.ev}</Row>)}</tbody></table></div>
    </div>
  );
}

function AccountsPanel({ p, onSaved }: { p: PtnPartner; onSaved: () => void }) {
  const [login, setLogin] = useState("");
  const [name, setName] = useState("");
  const [pass, setPass] = useState("");
  const [msg, setMsg] = useState("");
  const users = p.users ?? [];
  async function add(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    try { await call("/api/admin/partners/users", "POST", { org_id: p.id, login, name, pass }); setLogin(""); setName(""); setPass(""); setMsg("계정을 만들었어요. 아이디와 비밀번호를 담당자에게 직접 전해 주세요."); onSaved(); }
    catch (e2) { setMsg(errMsg(e2)); }
  }
  async function toggle(u: PtnUser) {
    if (!window.confirm(u.active ? `${u.name} 계정을 멈출까요?` : `${u.name} 계정을 다시 열까요?`)) return;
    try { await call("/api/admin/partners/users", "POST", { id: u.id, org_id: p.id, login: u.login, name: u.name, active: !u.active }); onSaved(); } catch (e) { setMsg(errMsg(e)); }
  }
  return (
    <div className="grid gap-2 rounded-lg bg-slate-50 p-3">
      <p className="text-sm text-slate-700">업체 담당자가 홈페이지 <b>업체 전용</b>에서 로그인해 현장을 맡기고 진행 상황을 봐요.</p>
      {users.map((u) => (
        <div key={u.id} className="flex items-center justify-between gap-2 text-sm">
          <span>{u.name} · {u.login}{u.locked ? " · 잠김" : ""}{!u.active ? " · 멈춤" : ""}{u.last_login ? ` · 최근 ${new Date(u.last_login).toLocaleDateString("ko-KR")}` : ""}</span>
          <button type="button" className={ghost} onClick={() => toggle(u)}>{u.active ? "멈추기" : "다시 열기"}</button>
        </div>
      ))}
      <form onSubmit={add} className="grid gap-2 sm:grid-cols-3">
        <input className={input} placeholder="아이디(영문)" value={login} onChange={(e) => setLogin(e.target.value.toLowerCase())} autoCapitalize="none" />
        <input className={input} placeholder="담당자 이름" value={name} onChange={(e) => setName(e.target.value)} />
        <input className={input} placeholder="처음 비밀번호 8자 이상" type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} />
        <button type="submit" className={`${btn} sm:col-span-3`}>담당자 계정 만들기</button>
      </form>
      {msg && <p className="text-sm text-slate-700">{msg}</p>}
    </div>
  );
}

type Panel = "edit" | "invite" | "stmt" | "evidence" | "accounts" | null;

function PartnerCard({ p, list, onSaved }: { p: PtnPartner; list: PtnList; onSaved: () => void }) {
  const [panel, setPanel] = useState<Panel>(null);
  const [note, setNote] = useState("");
  const j = p.join;
  const signed = j?.status === "signed";
  const portal = PORTAL_KINDS.includes(p.kind);
  const tab = (k: Exclude<Panel, null>, label: string) => (
    <button type="button" className={`${ghost} ${panel === k ? "!border-[#23392f] !bg-[#23392f] !text-white" : ""}`} aria-pressed={panel === k} onClick={() => { setPanel(panel === k ? null : k); setNote(""); }}>{label}</button>
  );
  const joinText = !j ? "가입 링크 없음" : signed ? `가입 서명 ${day(j.signed_at)}` : `가입 링크 대기 · 열람 ${j.views}회`;
  async function approve() {
    try { await call("/api/admin/partners", "POST", { id: p.id, status: "active" }); onSaved(); } catch (e) { setNote(errMsg(e)); }
  }
  return (
    <li className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <p className="font-bold">{p.name}</p>
        {p.test && <span className="rounded bg-amber-100 px-1.5 text-xs text-amber-800">시험</span>}
        <span className={`rounded px-1.5 text-xs font-semibold ${STATUS_TONE[p.status]}`}>{STATUS_LABEL[p.status]}</span>
      </div>
      <p className="mt-0.5 text-sm text-slate-600">{settleLine(p.settle)} · {joinText}</p>
      <p className="text-sm text-slate-600">
        일정 속 일감 {p.jobs}건{p.jobs_amount ? ` · ${won(p.jobs_amount)}` : ""}
        {portal ? ` · 업체 계정 ${(p.users ?? []).length}개 · 맡긴 현장 진행 ${p.open_jobs ?? 0}곳` : ""}
        {p.stmts?.count ? ` · 정산서 ${p.stmts.count}건${p.stmts.waiting ? `(답 대기 ${p.stmts.waiting})` : ""}${p.stmts.objected ? ` · 이의 ${p.stmts.objected}` : ""}` : ""}
      </p>
      {p.aliases.length > 0 && <p className="text-xs text-slate-500">다른 이름: {p.aliases.join(", ")}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {tab("edit", "정보·정산 조건")}
        {tab("invite", "가입 링크")}
        {signed && tab("stmt", "월 정산서")}
        {portal && tab("accounts", "업체 계정")}
        {tab("evidence", "증거 기록")}
        {p.status === "review" && <button type="button" className={btn} onClick={approve}>승인</button>}
      </div>
      {note && <p className="mt-2 text-sm text-slate-700">{note}</p>}
      {panel && (
        <div className="mt-3">
          {panel === "edit" && <EditPanel p={p} kinds={list.kinds} onSaved={(m) => { setNote(m); setPanel(null); onSaved(); }} />}
          {panel === "invite" && <InvitePanel p={p} idvLive={!!list.idv_live} onDone={onSaved} />}
          {panel === "stmt" && <StatementPanel p={p} onDone={onSaved} />}
          {panel === "accounts" && <AccountsPanel p={p} onSaved={onSaved} />}
          {panel === "evidence" && <EvidencePanel p={p} />}
        </div>
      )}
    </li>
  );
}

function AddPartner({ kind, onSaved }: { kind: PtnKind; onSaved: (k: PtnKind) => void }) {
  const [open, setOpen] = useState(false);
  const [k, setK] = useState<PtnKind>(kind);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [test, setTest] = useState(false);
  const [msg, setMsg] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    try { await call("/api/admin/partners", "POST", { kind: k, name, phone, test }); setName(""); setPhone(""); setTest(false); setOpen(false); onSaved(k); }
    catch (e2) { setMsg(errMsg(e2)); }
  }
  if (!open) return <button type="button" className={ghost} onClick={() => { setK(kind); setOpen(true); }}>+ 업체 등록</button>;
  return (
    <form onSubmit={save} className="grid w-full gap-2 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2">
      <p className="font-bold sm:col-span-2">업체 등록</p>
      <label className="text-sm">업체 종류<select className={input} value={k} onChange={(e) => setK(e.target.value as PtnKind)}>{PTN_KINDS.map((x) => <option key={x} value={x}>{KIND_LABEL[x]}</option>)}</select></label>
      <label className="text-sm">이름<input className={input} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} required /></label>
      <label className="text-sm">연락처 <span className="text-slate-500">(선택)</span><input className={input} inputMode="tel" value={phone} maxLength={14} onChange={(e) => setPhone(e.target.value.replace(/[^0-9-]/g, ""))} /></label>
      <label className="flex items-center gap-2 self-end text-sm"><input type="checkbox" checked={test} onChange={(e) => setTest(e.target.checked)} /> 시험 업체(연습용)</label>
      <p className="text-xs text-slate-500 sm:col-span-2">정산 조건은 종류별 기본값으로 들어가고, 등록 뒤 &quot;정보·정산 조건&quot;에서 바꿀 수 있어요.</p>
      <div className="flex gap-2 sm:col-span-2"><button type="submit" className={btn}>등록</button><button type="button" className={ghost} onClick={() => setOpen(false)}>닫기</button></div>
      {msg && <p className="text-sm text-red-700 sm:col-span-2">{msg}</p>}
    </form>
  );
}

function FoundList({ list, onSaved }: { list: PtnList; onSaved: (k: PtnKind) => void }) {
  const [kinds, setKinds] = useState<Record<string, PtnKind>>({});
  const [msg, setMsg] = useState("");
  if (!list.found.length) return null;
  async function reg(co: string) {
    const k = kinds[co] ?? "jobgiver";
    try { await call("/api/admin/partners", "POST", { kind: k, name: co }); setMsg(`${co}을(를) ${KIND_LABEL[k]}(으)로 등록했어요.`); onSaved(k); }
    catch (e) { setMsg(errMsg(e)); }
  }
  return (
    <section className="grid gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
      <h2 className="font-bold">일정에서 찾은 미분류 업체 {list.found.length}곳</h2>
      <p className="text-sm text-slate-700">계약서 앱 일정의 일감 기록에만 있고 명부에 없는 이름이에요. 종류를 골라 등록하면 가입 링크와 월 정산서를 만들 수 있어요. 이미 있는 업체의 다른 이름이면 그 업체의 &quot;다른 이름&quot;에 넣어 주세요.</p>
      <ul className="grid gap-2">
        {list.found.map((f) => (
          <li key={f.co} className="flex flex-wrap items-center gap-2 rounded-lg bg-white p-2">
            <span className="min-w-0 flex-1"><b>{f.co}</b> <span className="text-sm text-slate-600">일감 {f.jobs}건 · {won(f.amount)}</span></span>
            <select className={`${input} w-auto`} aria-label={`${f.co} 업체 종류`} value={kinds[f.co] ?? "jobgiver"} onChange={(e) => setKinds((o) => ({ ...o, [f.co]: e.target.value as PtnKind }))}>{PTN_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select>
            <button type="button" className={btn} onClick={() => reg(f.co)}>등록</button>
          </li>
        ))}
      </ul>
      {msg && <p className="text-sm text-slate-700">{msg}</p>}
    </section>
  );
}

function ConnectCard({ onDone }: { onDone: () => void }) {
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function connect(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg("");
    try { await call("/api/admin/partners/connect", "POST", { pass }); setPass(""); onDone(); }
    catch (e2) { setMsg(errMsg(e2)); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={connect} className="grid gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
      <p className="font-bold">업체 기능 연결</p>
      <p className="text-sm text-slate-700">처음 한 번만 해요. 계약서 앱(관리자 사이트) 비밀번호를 넣으면 이 홈페이지가 계약서 DB의 업체 명부에 연결돼요. 비밀번호는 확인에만 쓰고 저장하지 않아요.</p>
      <input className={input} type="password" autoComplete="current-password" placeholder="계약서 앱 비밀번호" value={pass} onChange={(e) => setPass(e.target.value)} required />
      <button type="submit" className={btn} disabled={busy}>{busy ? "연결 중…" : "업체 기능 연결"}</button>
      {msg && <p className="text-sm text-amber-900">{msg}</p>}
    </form>
  );
}

export default function PartnersAdmin() {
  const [list, setList] = useState<PtnList | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [err, setErr] = useState("");
  const [needConnect, setNeedConnect] = useState(false);
  const [tab, setTab] = useState<PtnKind>("jobgiver");
  const [showTest, setShowTest] = useState(false);
  const load = useCallback(async () => {
    const res = await fetch("/api/admin/partners", { cache: "no-store" });
    const b = (await res.json().catch(() => ({}))) as { list?: PtnList; jobs?: Job[]; error?: string };
    setNeedConnect(b.error === "FORBIDDEN");
    if (!res.ok || !b.list) {
      setErr(b.error === "FORBIDDEN" ? "" : ptnErrorText(b.error));
      setList((l) => l ?? { data: [], found: [], kinds: {} as PtnList["kinds"] });
      return;
    }
    setErr(""); setList(b.list); setJobs(b.jobs ?? []);
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);
  const openJobs = jobs.filter((j) => j.status !== "done" && j.status !== "canceled");
  const all = list?.data ?? [];
  const testCount = all.filter((p) => p.test).length;
  const visible = (p: PtnPartner) => showTest || !p.test;
  const shown = all.filter((p) => p.kind === tab && visible(p));
  const count = (k: PtnKind) => all.filter((p) => p.kind === k && visible(p)).length;
  const saved = (k?: PtnKind) => { if (k) setTab(k); void load(); };
  return (
    <main className="mx-auto grid max-w-2xl gap-5 px-4 py-6 pb-28">
      <div>
        <h1 className="text-2xl font-bold">업체</h1>
        <p className="text-sm text-slate-600">업체 명부는 여기 하나예요. 가입 서명과 정산서 확인은 업체가 받은 링크에서 해요.</p>
      </div>
      {!list && <p className="text-slate-500">불러오는 중…</p>}
      {err && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{err}</p>}
      {needConnect && <ConnectCard onDone={() => void load()} />}
      {list && list.idv_live === false && all.some((p) => !p.test) && (
        <p className="rounded-lg bg-slate-100 p-3 text-sm text-slate-700">본인인증이 아직 시험 모드라 실제 업체 가입 링크는 잠겨 있어요. 명부 정리, 업체 계정, 현장 요청은 지금도 쓸 수 있어요.</p>
      )}

      <section className="grid gap-2">
        <h2 className="font-bold">업체 현장 요청 {openJobs.length ? `(${openJobs.length})` : ""}</h2>
        {openJobs.length ? <ul className="grid gap-2">{openJobs.map((j) => <JobRow key={j.id} j={j} onSaved={() => void load()} />)}</ul> : <p className="text-sm text-slate-500">진행 중인 업체 현장 요청이 없어요.</p>}
      </section>

      {list && <FoundList list={list} onSaved={saved} />}

      {list && (
        <section className="grid gap-3">
          <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
            <div className="flex gap-2" role="tablist" aria-label="업체 종류">
              {PTN_KINDS.map((k) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                  className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold ${tab === k ? "bg-[#23392f] text-white" : "border border-slate-300 bg-white text-slate-700"}`}>
                  {KIND_LABEL[k]} {count(k)}
                </button>
              ))}
            </div>
          </div>
          <p className="text-sm text-slate-600">{KIND_DESC[tab]}</p>
          {shown.length ? <ul className="grid gap-2">{shown.map((p) => <PartnerCard key={p.id} p={p} list={list} onSaved={() => void load()} />)}</ul> : <p className="text-sm text-slate-500">아직 없어요.</p>}
          <div className="flex flex-wrap items-center gap-3">
            <AddPartner kind={tab} onSaved={saved} />
            {testCount > 0 && <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={showTest} onChange={(e) => setShowTest(e.target.checked)} /> 시험 업체 {testCount}곳 보기</label>}
          </div>
          {(tab === "client" || tab === "referrer") && (
            <div className="rounded-lg bg-slate-50 p-3 text-sm">
              <p className="font-bold">직접 신청 주소</p>
              <p className="text-slate-600">홈페이지에 붙이면 업체가 스스로 가입 신청을 해요. 신청한 업체는 &quot;승인 대기&quot;로 들어오고, 사장님이 승인해야 거래 중이 돼요.</p>
              <p className="mt-1 break-all font-mono text-xs">{SELF_JOIN[tab]}</p>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
