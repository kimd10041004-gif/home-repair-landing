"use client";

// 업체 관리 화면 부품: 목록(PartnersAdmin)과 업체 상세(PartnerDetail)가 같이 쓴다.

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { JOB_STATUS_TEXT, TYPE_TEXT, type JobData, type JobStatus } from "@/lib/partnerShared";
import { LEAD_STAGE_LABEL, type LeadStatus } from "@/lib/leadShared";
import {
  type PickContract, type PickSite,
  EVENT_LABEL, KIND_LABEL, PTN_KINDS, STATUS_LABEL, accountMessage, calcLabel, joinMessage, monthLabel, ptnErrorText, seoulMonth, addMonth, settleRows, stmtMessage,
  type PtnKind, type PtnList, type PtnPartner, type PtnStatus, type PtnUser, type Settle, type StmtState,
} from "@/lib/ptnShared";

export type Job = {
  id: string; org_id: string; org_name: string; org_is_test: boolean; org_kind?: PtnKind; status: JobStatus; data: JobData; contract_id: string | null;
  fieldlog_id: string | null; owner_note: string | null; quote_total: number | null; created_at: string; contract: { no?: string; status?: string } | null;
  /** 상담으로 이어졌으면(업체 화면에서 맡긴 일) 그 상담. 업체 화면에 상담의 담당자·진행이 보인다 */
  lead?: { id: string; status: LeadStatus; assigned: boolean };
};
type Evidence = {
  joins: { status: string; signer: string | null; signed_at: string | null; doc_hash: string | null; snapshot: { settle?: Settle } | null;
    consents: { terms_ver?: string; bizchk?: { b_no?: string; status?: string; at?: string }; idv?: { name?: string; at?: string; test?: boolean } } | null }[];
  statements: { month: string; status: string; due_at: string; deemed: boolean; answer: { reason?: string } | null; totals: { amount: number; calc: number } | null }[];
  log: { at: string; ev: string }[];
  users: { login: string; name: string; active: boolean; created_at: string }[];
};

// 화면 규칙 (업체 관리 전체): 글자 15px 기본·13px 보조, 칸 높이 48px, 모서리 12px, 강조색은 진녹색 하나
import { input, label, btn, btnBlock, ghost, ask, fmtPhone, phoneOk, fmtWonInput, Skeleton, Icon } from "../ds";
export { input, label, btn, btnBlock, ghost };
export const won = (n: number | null | undefined) => `${Math.round(Number(n) || 0).toLocaleString("ko-KR")}원`;
export const day = (s: string | null | undefined) => (s ? new Date(s).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
export const date = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" }) : "");

export const STATUS_TONE: Record<PtnStatus, string> = {
  invited: "bg-[#fff4e0] text-[#a35c00]", applied: "bg-[#fff4e0] text-[#a35c00]", review: "bg-[#ffeeee] text-[#d22030]",
  active: "bg-[#e5f6ec] text-[#0b6332]", stopped: "bg-[#e5e8eb] text-[#333d4b]",
};

export async function call<T = Record<string, unknown>>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const b = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(ptnErrorText(b.error));
  return b;
}
export const errMsg = (e: unknown) => (e instanceof Error ? e.message : ptnErrorText(undefined));

export function copy(text: string, done: (m: string) => void) {
  navigator.clipboard.writeText(text).then(() => done("복사했어요. 카카오톡이나 문자에 붙여 넣어 보내 주세요."), () => done("복사가 안 돼요. 글을 길게 눌러 직접 복사해 주세요."));
}

/** 업체 명부·업체 현장 요청 불러오기 */
export function usePartners() {
  const [list, setList] = useState<PtnList | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [err, setErr] = useState("");
  const [needConnect, setNeedConnect] = useState(false);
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
  return { list, jobs, err, needConnect, load };
}

/** 지급 승인 요청 상태(업체id:YYYY-MM → 기다림/승인됨). 정산 줄에 보여 준다. 볼 수 없으면 빈 값 */
export function usePayApprovals(): Record<string, "pending" | "approved"> {
  const [m, setM] = useState<Record<string, "pending" | "approved">>({});
  useEffect(() => {
    let live = true;
    fetch("/api/admin/approvals?kind=pay&open=1", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { items?: { target: string; kind: string; status: string }[] } | null) => {
        if (!live || !b?.items) return;
        const out: Record<string, "pending" | "approved"> = {};
        for (const x of b.items) if (x.kind === "pay" && (x.status === "pending" || x.status === "approved")) out[x.target] = x.status;
        setM(out);
      })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  return m;
}
export const PAY_WAIT_TEXT = { pending: "지급 승인 기다림", approved: "지급 승인됨 · 보낸 뒤 기록" } as const;

export function Badge({ p }: { p: PtnPartner }) {
  return (
    <>
      {p.test && <span className="rounded bg-[#fff4e0] px-1.5 text-xs text-[#a35c00]">시험</span>}
      <span className={`rounded px-1.5 text-xs font-semibold ${STATUS_TONE[p.status]}`}>{STATUS_LABEL[p.status]}</span>
    </>
  );
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return <tr className="border-t border-[#e5e8eb] align-top"><th className="w-28 py-1.5 pr-2 text-left font-semibold text-[#4e5968]">{k}</th><td className="break-all py-1.5">{children}</td></tr>;
}

export function Section({ title, aside, children, id }: { title: string; aside?: React.ReactNode; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="grid gap-2 rounded-2xl bg-white p-4">
      <div className="flex items-center justify-between gap-2"><h2 className="font-bold">{title}</h2>{aside}</div>
      {children}
    </section>
  );
}

// ── 계약서·현장 일지 고르기 목록 (화면에서 한 번만 불러옴) ──────────────────────
type Pick = { contracts: PickContract[]; sites: PickSite[]; errors: string[] };
let pickCache: Promise<Pick> | null = null;
function loadPick(): Promise<Pick> {
  pickCache ??= call<Pick>("/api/admin/partners/pick", "GET").catch((e) => { pickCache = null; throw e; });
  return pickCache;
}
const SITE_STATUS: Record<string, string> = { scheduled: "예정", working: "진행 중", done: "완료" };

// ── 업체 현장 요청 한 건 ──────────────────────────────────────────────────────
/** 업체 현장 요청 한 건: 내용과 처리 칸 (시트 안에 넣어 씀) */
export function JobForm({ j, onSaved, onLinked, base = "/admin" }: { j: Job; onSaved: () => void; onLinked?: () => void; base?: string }) {
  const [leadId, setLeadId] = useState(j.lead?.id ?? "");
  const [taking, setTaking] = useState(false);
  const [takeMsg, setTakeMsg] = useState("");
  async function take() {
    setTaking(true); setTakeMsg("");
    try {
      const r = await call<{ lead: string; existed?: boolean }>(`/api/admin/partners/jobs/${j.id}/lead`, "POST", {});
      setLeadId(r.lead);
      setTakeMsg(r.existed ? "이미 상담으로 들어가 있어요." : "상담으로 넣었어요. 담당자를 정하면 업체 화면에 이름이 보여요.");
      onLinked?.();
    } catch (e) { setTakeMsg(errMsg(e)); } finally { setTaking(false); }
  }
  const [st, setSt] = useState<JobStatus>(j.status);
  const [total, setTotal] = useState(j.quote_total != null ? String(j.quote_total) : "");
  const [cid, setCid] = useState(j.contract_id ?? "");
  const [fl, setFl] = useState(j.fieldlog_id ?? "");
  const [note, setNote] = useState(j.owner_note ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const open = true;
  const [pick, setPick] = useState<Pick | null>(null);
  const [pickErr, setPickErr] = useState(false);
  useEffect(() => {
    if (!open || pick) return;
    let live = true;
    loadPick().then((r) => { if (live) setPick(r); }, () => { if (live) setPickErr(true); });
    return () => { live = false; };
  }, [open, pick]);
  function chooseContract(id: string) {
    setCid(id);
    const c = pick?.contracts.find((x) => x.id === id);
    // 계약서에서 만든 현장 일지가 있으면 같이 고른다
    if (c?.no && !fl) { const site = pick?.sites.find((x) => x.contractNo && x.contractNo === c.no); if (site) setFl(site.id); }
    if (id && (st === "requested" || st === "quoted")) setSt("contracted");
  }
  const d = j.data;
  async function save(patch?: Partial<{ status: JobStatus }>) {
    setBusy(true); setMsg("");
    try {
      // 견적 요청에 금액만 넣고 저장해도 '견적 보냄'으로 넘어가게 (상태를 따로 바꾸는 걸 잊기 쉬움)
      const next = patch?.status ?? (st === "requested" && total !== "" ? "quoted" : st);
      await call(`/api/admin/partners/jobs/${j.id}`, "PATCH", { status: next, quote_total: total === "" ? "" : Number(total), contract_id: cid, fieldlog_id: fl, owner_note: note });
      setSt(next);
      setMsg("저장했어요."); onSaved();
    } catch (e) { setMsg(errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <div className="grid gap-4">
      <div className="grid gap-1 rounded-xl bg-[#f9fafb] p-3 text-[15px]">
        <p className="text-[13px] text-[#6b7684]">{j.org_name}{j.org_is_test ? " · 시험 업체" : ""} · {date(j.created_at)} 요청 · {leadId ? "상담으로 넘어감" : JOB_STATUS_TEXT[j.status]}</p>
        <p className="font-semibold">{d.title}</p>
        <p className="text-[#4e5968]">{[d.addr, d.type ? TYPE_TEXT[d.type] ?? d.type : "", d.py ? `${d.py}평` : "", d.wish ? `희망 ${d.wish}` : ""].filter(Boolean).join(" · ")}</p>
        {d.client && <p className="text-[#4e5968]">업체 고객 {d.client}</p>}
        {d.est?.total != null && <p className="text-[#4e5968]">단가표 예상 {won(d.est.total)} (부가세 포함)</p>}
        {d.memo && <p className="mt-1 whitespace-pre-wrap text-[#333d4b]">{d.memo}</p>}
      </div>
      {leadId ? (
        <div className="grid gap-2 rounded-xl border border-[#d6e4dc] bg-[#f3f8f5] p-3 text-[15px]">
          <p className="font-semibold text-[#23392f]">상담으로 이어진 요청이에요{j.lead ? ` · ${LEAD_STAGE_LABEL[j.lead.status]}${j.lead.assigned ? "" : " · 담당 미정"}` : ""}</p>
          <p className="text-[14px] text-[#4e5968]">상담의 담당자 이름·휴대폰, 진행 단계, 방문·공사 날짜, 보낸 견적, 계약서 서명 상태가 업체 화면에 자동으로 보여요. 손님 연락처·상담 메모는 안 보여요.</p>
          <Link className={btnBlock} href={`${base}/leads/${leadId}`}>상담 열기</Link>
          {takeMsg && <p className="text-[14px] text-[#4e5968]">{takeMsg}</p>}
        </div>
      ) : j.status !== "canceled" ? (
        <div className="grid gap-2 rounded-xl border border-[#e5e8eb] p-3 text-[15px]">
          <p className="font-semibold">아직 상담으로 안 들어간 요청이에요</p>
          <p className="text-[14px] text-[#4e5968]">상담으로 받으면 담당자를 정하고 견적서·계약서를 이어 쓸 수 있어요. 업체 화면에는 담당자 이름·휴대폰과 진행 단계가 보여요.</p>
          <button type="button" className={btnBlock} disabled={taking} onClick={() => void take()}>{taking ? "넣는 중…" : "상담으로 받기"}</button>
          {takeMsg && <p className="text-[14px] text-[#4e5968]">{takeMsg}</p>}
        </div>
      ) : null}
      <details className="grid gap-4" open={!leadId}>
      <summary className="cursor-pointer text-[15px] text-[#6b7684]">{leadId ? "직접 적기(예전 방식: 견적 금액·계약서·현장 일지·메모)" : "직접 적기"}</summary>
      <div className="mt-3 grid gap-4">
      <label className={label}>다다 견적 (부가세 포함, 원)<input className={`${input} text-right tabular-nums`} inputMode="numeric" value={fmtWonInput(total)} onChange={(e) => setTotal(e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 10))} placeholder={d.est?.total != null ? `예상 ${d.est.total.toLocaleString("ko-KR")}` : "예: 1650000"} /></label>
      {pickErr ? (
        <>
          <label className={label}>계약서 id (목록을 못 불러와 직접 입력)<input className={input} value={cid} onChange={(e) => setCid(e.target.value.trim())} /></label>
          <label className={label}>현장 일지 id<input className={input} value={fl} onChange={(e) => setFl(e.target.value.trim())} /></label>
        </>
      ) : (
        <>
          <label className={label}>계약서
            <select className={input} value={cid} disabled={!pick} onChange={(e) => chooseContract(e.target.value)}>
              <option value="">{pick ? "아직 없음" : "불러오는 중…"}</option>
              {cid && pick && !pick.contracts.some((c) => c.id === cid) && <option value={cid}>{j.contract?.no ?? "지금 연결된 계약서"}</option>}
              {pick?.contracts.map((c) => <option key={c.id} value={c.id}>{[c.no, c.who, c.title, c.status === "signed" ? "서명 완료" : c.status ? "서명 전" : ""].filter(Boolean).join(" · ")}</option>)}
            </select>
          </label>
          <label className={label}>현장 일지
            <select className={input} value={fl} disabled={!pick} onChange={(e) => { setFl(e.target.value); if (e.target.value && st === "contracted") setSt("working"); }}>
              <option value="">{pick ? "아직 없음" : "불러오는 중…"}</option>
              {fl && pick && !pick.sites.some((x) => x.id === fl) && <option value={fl}>지금 연결된 현장 일지</option>}
              {pick?.sites.map((x) => <option key={x.id} value={x.id}>{[x.title, x.startDate, SITE_STATUS[x.status] ?? ""].filter(Boolean).join(" · ")}</option>)}
            </select>
          </label>
        </>
      )}
      <label className={label}>업체에 보일 메모<input className={input} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="선택" /></label>
      <details className="text-[15px]">
        <summary className="cursor-pointer text-[#6b7684]">상태 직접 바꾸기 (지금: {JOB_STATUS_TEXT[st]})</summary>
        <select className={`${input} mt-2`} value={st} onChange={(e) => setSt(e.target.value as JobStatus)} aria-label="상태">{(Object.keys(JOB_STATUS_TEXT) as JobStatus[]).map((x) => <option key={x} value={x}>{JOB_STATUS_TEXT[x]}</option>)}</select>
      </details>
      <p className="text-[13px] text-[#6b7684]">
        {st === "requested" && total !== "" ? "저장하면 \"견적 보냄\"으로 바뀌고 업체 화면에 금액이 보여요. " : ""}
        {cid && cid !== (j.contract_id ?? "") ? "계약서를 고르면 \"계약 완료\"로 바뀌어요. " : ""}
        정산서에는 계약서 앱 일정에 업체 이름이 적힌 일감만 들어가요.
      </p>
      <button type="button" className={btnBlock} disabled={busy || !open} onClick={() => save()}>{busy ? "저장 중…" : "저장"}</button>
      {msg && <p className="text-center text-[15px] text-[#4e5968]">{msg}</p>}
      </div>
      </details>
    </div>
  );
}

// ── 정산 조건·정보 고치기 ──────────────────────────────────────────────────
export function EditPanel({ p, kinds, onSaved }: { p: PtnPartner; kinds: PtnList["kinds"]; onSaved: (msg: string) => void; onClose?: () => void }) {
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
    if (status === "stopped" && p.status !== "stopped" && !(await ask({ title: `${p.name} 거래를 중지할까요?`, text: "업체 계정 로그인도 모두 끊겨요.", ok: "중지하기", danger: true }))) return;
    setBusy(true); setMsg("");
    try {
      const r = await call<{ pending?: number | null }>("/api/admin/partners", "POST", { id: p.id, kind, name, aliases: aliases.split(",").map((x) => x.trim()).filter(Boolean), phone, memo, status, settle: s });
      onSaved(r.pending ? "정산 조건은 승인 요청을 보냈어요. 승인되면 바뀌어요. 다른 내용은 저장했어요." : "저장했어요.");
    } catch (e) { setMsg(errMsg(e)); } finally { setBusy(false); }
  }
  return (
    <div className="grid gap-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <label className={label}>업체 종류<select className={input} value={kind} onChange={(e) => changeKind(e.target.value as PtnKind)}>{PTN_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}</select></label>
        <label className={label}>상태<select className={input} value={status} onChange={(e) => setStatus(e.target.value as PtnStatus)}>{(Object.keys(STATUS_LABEL) as PtnStatus[]).map((k) => <option key={k} value={k}>{STATUS_LABEL[k]}</option>)}</select></label>
        <label className={label}>이름<input className={input} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
        <label className={label}>연락처<input className={input} type="tel" inputMode="tel" autoComplete="off" value={phone} maxLength={14} aria-invalid={!phoneOk(phone)} onChange={(e) => setPhone(fmtPhone(e.target.value))} placeholder="010-0000-0000" /></label>
        <label className={`${label} sm:col-span-2`}>다른 이름 <span className="text-[#6b7684]">(쉼표로. 일정에 적힌 이름과 맞출 때 씀)</span><input className={input} value={aliases} onChange={(e) => setAliases(e.target.value)} /></label>
        <label className={`${label} sm:col-span-2`}>메모<input className={input} value={memo} maxLength={500} onChange={(e) => setMemo(e.target.value)} /></label>
      </div>
      <p className="mt-2 text-[13px] font-semibold text-[#6b7684]">정산 조건</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {s.mode !== "unit" && <label className={label}>요율(%)<input className={input} inputMode="decimal" value={s.rate ?? 0} onChange={(e) => setK("rate", Number(e.target.value.replace(/[^0-9.]/g, "")) || 0)} /></label>}
        <label className={label}>부가세<select className={input} value={s.vat ?? "excl"} onChange={(e) => setK("vat", e.target.value as Settle["vat"])}><option value="excl">별도</option><option value="incl">포함</option></select></label>
        <label className={label}>이의 기간(일)<input className={input} inputMode="numeric" value={s.objectDays ?? 7} onChange={(e) => setK("objectDays", Math.max(3, Math.min(30, Number(e.target.value.replace(/\D/g, "")) || 7)))} /></label>
      </div>
      <label className={label}>계산 기준<input className={input} value={s.base ?? ""} onChange={(e) => setK("base", e.target.value)} /></label>
      <label className={label}>마감<input className={input} value={s.close ?? ""} onChange={(e) => setK("close", e.target.value)} /></label>
      <label className={label}>정산서 발송<input className={input} value={s.stmt ?? ""} onChange={(e) => setK("stmt", e.target.value)} /></label>
      <label className={label}>지급일<input className={input} value={s.pay ?? ""} onChange={(e) => setK("pay", e.target.value)} /></label>
      <p className="text-[13px] text-[#8b95a1]">정산 조건을 바꿔도 이미 서명한 가입 문서는 그대로 남아요. 바뀐 조건은 새 가입 링크로 다시 동의받아야 해요. 업체 승인 권한이 없으면 저장할 때 승인 요청으로 가요.</p>
      <button type="button" className={btnBlock} disabled={busy} onClick={save}>{busy ? "저장 중…" : "저장"}</button>
      {msg && <p className="text-center text-[15px] text-[#d22030]">{msg}</p>}
    </div>
  );
}

// ── 가입 링크 ──────────────────────────────────────────────────────────────
export function InvitePanel({ p, idvLive, onDone }: { p: PtnPartner; idvLive: boolean; onDone: () => void }) {
  const [biz, setBiz] = useState(true);
  const [idv, setIdv] = useState(true);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const locked = !p.test && !idvLive;
  async function make() {
    if (p.join?.status === "pending" && !(await ask({ title: "가입 링크를 새로 만들까요?", text: "지금 보낸 링크는 닫혀요. 업체에 새 링크를 다시 보내야 해요.", ok: "새로 만들기" }))) return;
    setBusy(true); setMsg("");
    try { const r = await call<{ url: string }>("/api/admin/partners/invite", "POST", { id: p.id, req: { biz, idv } }); setUrl(r.url); onDone(); }
    catch (e) { setMsg(errMsg(e)); } finally { setBusy(false); }
  }
  const text = url ? joinMessage(p.name, url) : "";
  return (
    <div className="grid gap-2">
      <p className="text-[15px] text-[#4e5968]">업체가 링크를 열어 국세청 사업자 확인, 대표자 본인인증, 약관·정산 조건 서명을 해요. 14일 동안 열려요. 보내는 일은 사장님이 직접 해 주세요.</p>
      {locked && <p className="rounded-xl bg-[#fff4e0] p-2 text-[15px] text-[#a35c00]">본인인증이 아직 시험 모드라 실제 업체 가입 링크는 잠겨 있어요. KG이니시스 실제 인증이 열리면 만들 수 있어요.</p>}
      {p.test && !url && (
        <div className="flex flex-wrap gap-4 text-[15px]">
          <label className="flex items-center gap-2"><input type="checkbox" checked={biz} onChange={(e) => setBiz(e.target.checked)} /> 사업자 조회 넣기</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={idv} onChange={(e) => setIdv(e.target.checked)} /> 본인인증(시험) 넣기</label>
        </div>
      )}
      {url ? (
        <div className="grid gap-2">
          <p className="text-[15px] font-semibold">업체에 보낼 문구</p>
          <p className="whitespace-pre-wrap break-all rounded-xl bg-white p-3 text-[15px]">{text}</p>
          <div className="flex flex-wrap gap-2"><button type="button" className={btn} onClick={() => copy(text, setMsg)}>문구 복사</button><button type="button" className={ghost} onClick={() => copy(url, setMsg)}>주소만 복사</button><a className={`${ghost} inline-flex items-center`} href={url} target="_blank" rel="noopener noreferrer">열어 보기<Icon name="ext" size={16} /></a></div>
        </div>
      ) : (
        <button type="button" className={btn} disabled={busy || locked} onClick={make}>{busy ? "만드는 중…" : p.join ? "가입 링크 새로 만들기" : "가입 링크 만들기"}</button>
      )}
      {msg && <p className="text-[15px] text-[#4e5968]">{msg}</p>}
    </div>
  );
}

// ── 월 정산서 만들기 ────────────────────────────────────────────────────────
type StmtRes = { url: string; totals: { count: number; amount: number; base?: number; calc: number }; objectDays: number };

export function StatementMaker({ p, month: m0, onDone }: { p: PtnPartner; month?: string; onDone: () => void }) {
  const [month, setMonth] = useState(m0 ?? addMonth(seoulMonth(), -1));
  const [res, setRes] = useState<StmtRes | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const existing = (p.stmt_months ?? {})[month];
  const cur = seoulMonth();
  const notOver = month >= cur;
  const lbl = calcLabel(p.settle);
  async function make() {
    if (notOver) { setMsg(`${monthLabel(month)}은 아직 끝나지 않았어요. 달이 끝난 뒤에 만들어 주세요.`); return; }
    if (existing && !(await ask({ title: `${monthLabel(month)} 정산서를 다시 만들까요?`, text: "먼저 보낸 정산서는 무효가 되고, 업체에 새 링크를 다시 보내야 해요.", ok: "다시 만들기", danger: true }))) return;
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
    <div className="grid gap-3 rounded-2xl bg-white p-4">
      {!res ? (
        <>
          <p className="text-[15px] text-[#4e5968]">그 달 이 업체 일감(이 업체와 이은 서명 계약서, 계약서 앱 일정에 적은 일감)으로 정산서를 만들어요{p.test ? " (시험 업체는 예시 현장 3건)" : ""}.</p>
          <div className="flex flex-wrap items-end gap-2">
            <label className={label}>정산 월<input className={input} type="month" value={month} max={addMonth(cur, -1)} onChange={(e) => { setMonth(e.target.value); setMsg(""); }} /></label>
            <button type="button" className={btn} disabled={busy || notOver} onClick={make}>{busy ? "만드는 중…" : "정산서 만들기"}</button>
          </div>
        </>
      ) : (
        <div className="grid gap-2">
          <p className="text-[15px]">{monthLabel(month)} {res.totals.count}건 · 일정 금액 {won(res.totals.amount)}{res.totals.base != null && res.totals.base !== res.totals.amount ? ` · 정산 기준(부가세 ${p.settle?.vat === "incl" ? "포함" : "별도"}) ${won(res.totals.base)}` : ""}{p.settle?.mode !== "unit" ? <> · {lbl.label} <b>{won(res.totals.calc)}</b></> : null}</p>
          <p className="text-[15px] font-semibold">업체에 보낼 문구</p>
          <p className="whitespace-pre-wrap break-all rounded-xl bg-[#f9fafb] p-3 text-[15px]">{text}</p>
          <p className="text-[13px] text-[#6b7684]">약관상 &quot;기한 안에 답이 없으면 확인으로 본다&quot;는 안내를 정산서마다 따로 알려야 해서, 이 문구 그대로 보내 주세요.</p>
          <div className="flex flex-wrap gap-2"><button type="button" className={btn} onClick={() => copy(text, setMsg)}>문구 복사</button><a className={`${ghost} inline-flex items-center`} href={res.url} target="_blank" rel="noopener noreferrer">열어 보기<Icon name="ext" size={16} /></a></div>
        </div>
      )}
      {msg && <p className="text-[15px] text-[#4e5968]">{msg}</p>}
    </div>
  );
}

// ── 정산 지급·입금 확인 ────────────────────────────────────────────────────
/** 정산서 한 달 치의 지급(다다→업체) 또는 입금(고객사→다다) 확인. 기록은 지울 수 없어서 저장 전에 한 번 묻는다. */
export function PaidPanel({ p, month, s, onDone }: { p: PtnPartner; month: string; s: StmtState; onDone: () => void }) {
  const receive = p.settle?.mode === "discount";
  const expected = receive ? (Number(s.amount) || 0) - (Number(s.calc) || 0) : p.settle?.mode === "unit" ? Number(s.amount) || 0 : Number(s.calc) || 0;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
  const [open, setOpen] = useState(false);
  const [on, setOn] = useState(today);
  const [amount, setAmount] = useState(String(expected));
  const [memo, setMemo] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const verb = receive ? "입금" : "지급";
  if (s.paid) {
    const diff = Number(s.paid.amount) !== expected;
    return <p className="text-[15px] text-[#0e7a3e]">{verb} 확인 {date(`${s.paid.on}T00:00:00+09:00`)} · {won(s.paid.amount)}{diff ? ` (정산서 ${won(expected)}와 다름)` : ""}{s.paid.memo ? ` · ${s.paid.memo}` : ""}</p>;
  }
  const ready = s.status === "confirmed" || s.deemed;
  async function save() {
    const n = Number(amount);
    if (!Number.isFinite(n) || amount === "") { setMsg("금액을 숫자로 넣어 주세요."); return; }
    if (!(await ask({ title: `${won(n)} ${verb}을 기록할까요?`, text: `${p.name} ${monthLabel(month)}, ${on}. 기록은 고칠 수 없고, 다시 기록하면 새 기록이 더해져요.`, ok: "기록하기" }))) return;
    setBusy(true); setMsg("");
    try { await call("/api/admin/partners/paid", "POST", { id: p.id, month, on, amount: n, memo }); setOpen(false); onDone(); }
    catch (e) { setMsg(errMsg(e)); } finally { setBusy(false); }
  }
  if (!open) return (
    <div className="grid gap-2">
      {!receive && <PayApproval p={p} month={month} expected={expected} onApproved={(n) => setAmount(String(n))} />}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={ready ? btn : ghost} onClick={() => setOpen(true)}>{receive ? "입금 확인 기록" : "지급 완료 기록"}</button>
        {!ready && <span className="text-[13px] text-[#6b7684]">업체 확인 전이에요. 확인 서명이나 이의 기간이 지난 뒤 {verb}하는 게 안전해요.</span>}
      </div>
    </div>
  );
  return (
    <div className="grid gap-3 rounded-2xl bg-white p-4">
      <div className="grid grid-cols-2 gap-2">
        <label className={label}>{verb}일<input className={input} type="date" value={on} max={today} onChange={(e) => setOn(e.target.value)} /></label>
        <label className={label}>{verb} 금액(원)<input className={`${input} text-right tabular-nums`} inputMode="numeric" value={fmtWonInput(amount)} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 11))} placeholder="0" /></label>
      </div>
      <label className={label}>메모 <span className="text-[#6b7684]">(선택, 예: 국민은행 이체)</span><input className={input} value={memo} maxLength={200} onChange={(e) => setMemo(e.target.value)} /></label>
      <p className="text-[13px] text-[#6b7684]">정산서 금액 {won(expected)}. 계좌번호는 적지 마세요.</p>
      <div className="flex gap-2"><button type="button" className={btn} disabled={busy} onClick={save}>기록하기</button><button type="button" className={ghost} onClick={() => setOpen(false)}>닫기</button></div>
      {msg && <p className="text-[15px] text-[#d22030]">{msg}</p>}
    </div>
  );
}

// ── 지급 승인(지급 승인 권한이 없는 직원) ────────────────────────────────────
type PayAppr = { id: number; status: string; amount: number | null; requester: string | null; decider: string | null; decisionNote: string; mine: boolean };
/** 지급 승인 권한이 없으면: 승인 요청 → 승인되면 그 금액으로 지급 기록. 사장님·승인 권한자에게는 아무것도 안 보인다. */
function PayApproval({ p, month, expected, onApproved }: { p: PtnPartner; month: string; expected: number; onApproved: (amount: number) => void }) {
  const [st, setSt] = useState<{ can: boolean; items: PayAppr[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [note, setNote] = useState("");
  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/admin/approvals?kind=pay&target=${encodeURIComponent(`${p.id}:${month}`)}`, { cache: "no-store" });
      const d = (await r.json()) as { canApprove?: { pay?: boolean }; items?: PayAppr[] };
      if (!r.ok) return setSt(null);
      setSt({ can: Boolean(d.canApprove?.pay), items: d.items ?? [] });
      const ok = (d.items ?? []).find((x) => x.status === "approved");
      if (ok?.amount != null) onApproved(Number(ok.amount));
    } catch {
      setSt(null);
    }
  }, [p.id, month, onApproved]);
  useEffect(() => {
    let live = true;
    void (async () => { if (live) await load(); })();
    return () => { live = false; };
  }, [load]);
  if (!st || st.can) return null;
  const open = st.items.find((x) => x.status === "pending" || x.status === "approved");
  const last = st.items[0];
  async function request() {
    setBusy(true); setMsg("");
    try { await call("/api/admin/approvals", "POST", { kind: "pay", partner: p.id, month, amount: expected, note }); await load(); }
    catch (e) { setMsg(errMsg(e)); } finally { setBusy(false); }
  }
  if (open?.status === "approved") return <p className="rounded-xl bg-[#e5f6ec] p-3 text-[14px] text-[#0e7a3e]">지급 승인됨 · {won(open.amount)}{open.decider ? ` · ${open.decider}` : ""}. 돈을 보낸 뒤 아래에서 지급 완료를 기록해 주세요.</p>;
  if (open?.status === "pending") return <p className="rounded-xl bg-[#fff4e0] p-3 text-[14px] text-[#a35c00]">지급 승인 기다림 · {won(open.amount)}. 승인되면 알림이 가요.</p>;
  return (
    <div className="grid gap-2 rounded-xl bg-[#f9fafb] p-3">
      <p className="text-[14px] text-[#333d4b]">지급은 승인을 받은 뒤 해요. 정산서 금액 {won(expected)}으로 요청해요.{last?.status === "rejected" ? ` 지난 요청은 거절됐어요${last.decisionNote ? `: ${last.decisionNote}` : ""}.` : ""}</p>
      <input className={input} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="메모 (선택)" />
      <button type="button" className={btn} disabled={busy || expected <= 0} onClick={() => void request()}>{busy ? "보내는 중" : "지급 승인 요청"}</button>
      {msg && <p className="text-[14px] text-[#d22030]">{msg}</p>}
    </div>
  );
}

// ── 증거 기록 ──────────────────────────────────────────────────────────────
export function EvidencePanel({ p }: { p: PtnPartner }) {
  const [ev, setEv] = useState<Evidence | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    let live = true;
    call<Evidence>(`/api/admin/partners/evidence?id=${encodeURIComponent(p.id)}`, "GET").then((r) => { if (live) setEv(r); }, (e) => { if (live) setMsg(errMsg(e)); });
    return () => { live = false; };
  }, [p.id]);
  if (msg) return <p className="rounded-xl bg-[#fff4e0] p-3 text-[15px] text-[#a35c00]">{msg}</p>;
  if (!ev) return <Skeleton />;
  const j = ev.joins.find((x) => x.status === "signed");
  const c = j?.consents ?? {};
  return (
    <div className="grid gap-3 text-[15px]">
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
        ) : <p className="text-[#6b7684]">아직 가입 서명이 없어요.</p>}
      </div>
      {j?.snapshot?.settle && <div><p className="font-bold">동의한 정산 조건</p><table className="w-full"><tbody>{settleRows(j.snapshot.settle).map(([k, v]) => <Row key={k} k={k}>{v}</Row>)}</tbody></table></div>}
      {ev.users.length > 0 && <div><p className="font-bold">업체 계정</p><table className="w-full"><tbody>{ev.users.map((u) => <Row key={u.login} k={u.login}>{u.name} · {u.active ? "사용 중" : "멈춤"} · 만든 날 {day(u.created_at)}</Row>)}</tbody></table></div>}
      <div><p className="font-bold">전체 기록 (지울 수 없음)</p><table className="w-full"><tbody>{ev.log.map((l, i) => <Row key={i} k={day(l.at)}>{EVENT_LABEL[l.ev] ?? l.ev}</Row>)}</tbody></table></div>
      <button type="button" className={`${ghost} justify-self-start`} onClick={() => window.print()}>인쇄·PDF로 저장</button>
    </div>
  );
}

// ── 업체 계정 ──────────────────────────────────────────────────────────────
export function AccountsPanel({ p, onSaved }: { p: PtnPartner; onSaved: () => void }) {
  const [login, setLogin] = useState("");
  const [name, setName] = useState("");
  const [pass, setPass] = useState("");
  const [adding, setAdding] = useState(!(p.users ?? []).length);
  const [msg, setMsg] = useState("");
  const [made, setMade] = useState("");
  const users = p.users ?? [];
  const guide = made ? accountMessage(p.name, made) : "";
  async function add(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    try {
      await call("/api/admin/partners/users", "POST", { org_id: p.id, login, name, pass });
      setMade(login);
      setMsg("");
      setLogin(""); setName(""); setPass(""); setAdding(false); onSaved();
    } catch (e2) { setMsg(errMsg(e2)); }
  }
  async function toggle(u: PtnUser) {
    if (!(await ask(u.active ? { title: `${u.name} 계정을 멈출까요?`, text: "그 사람 로그인이 바로 끊겨요. 언제든 다시 열 수 있어요.", ok: "멈추기", danger: true } : { title: `${u.name} 계정을 다시 열까요?`, ok: "다시 열기" }))) return;
    try { await call("/api/admin/partners/users", "POST", { id: u.id, org_id: p.id, login: u.login, name: u.name, active: !u.active }); onSaved(); } catch (e) { setMsg(errMsg(e)); }
  }
  return (
    <div className="grid gap-2">
      {users.map((u) => (
        <div key={u.id} className="flex items-center justify-between gap-2 rounded-xl bg-white p-3 text-[15px]">
          <span><b>{u.name}</b> · {u.login}{u.locked ? " · 잠김" : ""}{!u.active ? " · 멈춤" : ""}<br /><span className="text-[#6b7684]">{u.last_login ? `최근 로그인 ${date(u.last_login)}` : "아직 로그인 안 함"}</span></span>
          <button type="button" className={ghost} onClick={() => toggle(u)}>{u.active ? "멈추기" : "다시 열기"}</button>
        </div>
      ))}
      {adding ? (
        <form onSubmit={add} className="grid gap-2 sm:grid-cols-3">
          <input className={input} placeholder="아이디(영문 소문자)" value={login} onChange={(e) => setLogin(e.target.value.toLowerCase())} autoCapitalize="none" aria-label="아이디" />
          <input className={input} placeholder="담당자 이름" value={name} onChange={(e) => setName(e.target.value)} aria-label="담당자 이름" />
          <input className={input} placeholder="처음 비밀번호 8자 이상" type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} aria-label="처음 비밀번호" />
          <button type="submit" className={`${btn} sm:col-span-3`}>담당자 계정 만들기</button>
        </form>
      ) : <button type="button" className={`${ghost} justify-self-start`} onClick={() => setAdding(true)}>+ 담당자 계정 추가</button>}
      {made && (
        <div className="grid gap-2 rounded-xl bg-[#e5f6ec] p-3">
          <p className="text-[15px] font-semibold">계정을 만들었어요. 담당자에게 보낼 안내</p>
          <p className="whitespace-pre-wrap break-all rounded-xl bg-[#f9fafb] p-3 text-[15px]">{guide}</p>
          <p className="text-xs text-[#4e5968]">처음 비밀번호는 이 문구에 넣지 않았어요. 전화나 따로 보내는 문자로 알려 주세요.</p>
          <div className="flex flex-wrap gap-2"><button type="button" className={btn} onClick={() => copy(guide, setMsg)}>안내 복사</button><button type="button" className={ghost} onClick={() => setMade("")}>닫기</button></div>
        </div>
      )}
      {msg && <p className="text-[15px] text-[#4e5968]">{msg}</p>}
    </div>
  );
}

// ── 업체 등록 ──────────────────────────────────────────────────────────────
export function AddPartner({ kind, name: name0 = "", onSaved }: { kind: PtnKind; name?: string; onSaved: (k: PtnKind, id: string) => void; onClose?: () => void }) {
  const [k, setK] = useState<PtnKind>(kind);
  const [name, setName] = useState(name0);
  const [phone, setPhone] = useState("");
  const [test, setTest] = useState(false);
  const [msg, setMsg] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    try { const r = await call<{ id: string }>("/api/admin/partners", "POST", { kind: k, name, phone, test }); onSaved(k, r.id); }
    catch (e2) { setMsg(errMsg(e2)); }
  }
  return (
    <form onSubmit={save} className="grid w-full gap-4">
      <label className={label}>업체 종류<select className={input} value={k} onChange={(e) => setK(e.target.value as PtnKind)}>{PTN_KINDS.map((x) => <option key={x} value={x}>{KIND_LABEL[x]}</option>)}</select></label>
      <label className={label}>이름<input className={input} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} required /></label>
      <label className={label}>연락처 <span className="text-[#6b7684]">(선택)</span><input className={input} type="tel" inputMode="tel" autoComplete="off" value={phone} maxLength={14} aria-invalid={!phoneOk(phone)} onChange={(e) => setPhone(fmtPhone(e.target.value))} placeholder="010-0000-0000" /></label>
      <label className="flex items-center gap-2 self-end text-[15px]"><input type="checkbox" checked={test} onChange={(e) => setTest(e.target.checked)} /> 시험 업체(연습용)</label>
      <p className="text-xs text-[#6b7684] sm:col-span-2">정산 조건은 종류별 기본값으로 들어가고, 등록 뒤 업체 화면에서 바꿀 수 있어요.</p>
      <button type="submit" className={btnBlock}>등록</button>
      {msg && <p className="text-[15px] text-[#d22030] sm:col-span-2">{msg}</p>}
    </form>
  );
}

export function ConnectCard({ onDone }: { onDone: () => void }) {
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function connect(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg("");
    try { await call("/api/admin/partners/connect", "POST", { pass }); setPass(""); onDone(); }
    catch (e2) { setMsg(errMsg(e2)); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={connect} className="grid gap-2 rounded-xl border border-[#ffe0a3] bg-[#fff4e0] p-4">
      <p className="font-bold">업체 기능 연결</p>
      <p className="text-[15px] text-[#4e5968]">처음 한 번만 해요. 계약서 앱(관리자 사이트) 비밀번호를 넣으면 이 홈페이지가 계약서 DB의 업체 명부에 연결돼요. 비밀번호는 확인에만 쓰고 저장하지 않아요.</p>
      <input className={input} type="password" autoComplete="current-password" placeholder="계약서 앱 비밀번호" value={pass} onChange={(e) => setPass(e.target.value)} required />
      <button type="submit" className={btn} disabled={busy}>{busy ? "연결 중…" : "업체 기능 연결"}</button>
      {msg && <p className="text-[15px] text-[#a35c00]">{msg}</p>}
    </form>
  );
}
