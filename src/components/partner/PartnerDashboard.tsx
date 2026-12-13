"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { calcQuote, manwon, type QuoteInput } from "@/lib/pricing";
import { JOB_STATUS_TEXT, TYPE_TEXT, errorText, type JobStatus, type PartnerHome, type PartnerJob } from "@/lib/partnerShared";

const TABS: { key: "open" | "work" | "done"; label: string; has: JobStatus[] }[] = [
  { key: "open", label: "견적·계약", has: ["requested", "quoted"] },
  { key: "work", label: "공사", has: ["contracted", "working"] },
  { key: "done", label: "끝난 현장", has: ["done", "canceled"] },
];

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const day = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getMonth() + 1}월 ${d.getDate()}일`;
};

function contractText(j: PartnerJob): string | null {
  if (!j.contract) return null;
  const s = j.contract.status;
  if (s === "signed") return `계약서 서명 완료${j.contract.no ? ` · ${j.contract.no}` : ""}`;
  if (s === "sent" || s === "opened" || s === "pending") return "계약서 서명 대기";
  return "계약서 준비 중";
}

function JobCard({ j, onCancel, busy }: { j: PartnerJob; onCancel?: (id: string) => void; busy: boolean }) {
  const d = j.data;
  const kind = [d.type ? TYPE_TEXT[d.type] : null, d.py ? `${d.py}평` : null].filter(Boolean).join(" · ");
  const total = j.quote_total ?? d.est?.total ?? null;
  const ctext = contractText(j);
  return (
    <li className="pj card">
      <div className="pj-top">
        <b className="pj-title">{d.title}</b>
        <span className={`pj-st st-${j.status}`}>{JOB_STATUS_TEXT[j.status]}</span>
      </div>
      <p className="pj-sub">{d.addr}{kind ? ` · ${kind}` : ""}</p>
      <dl className="pj-dl">
        {total != null && (
          <div><dt>{j.quote_total != null ? "다다 견적" : "예상 금액"}</dt><dd>{won(total)} <small>부가세 포함</small></dd></div>
        )}
        {d.wish && <div><dt>희망일</dt><dd>{d.wish.replaceAll("-", ". ")}</dd></div>}
        {ctext && <div><dt>계약</dt><dd>{ctext}</dd></div>}
        {j.owner_note && <div><dt>다다 메모</dt><dd>{j.owner_note}</dd></div>}
      </dl>
      <div className="pj-foot">
        <small>{day(j.created_at)} 요청{d.by ? ` · ${d.by}` : ""}</small>
        <span className="pj-acts">
          {j.fieldlog_id && <Link className="pj-btn" href={`/site/${j.fieldlog_id}`} target="_blank">현장 일지 ↗</Link>}
          {onCancel && (j.status === "requested" || j.status === "quoted") && (
            <button type="button" className="pj-btn ghost" disabled={busy} onClick={() => onCancel(j.id)}>요청 취소</button>
          )}
        </span>
      </div>
    </li>
  );
}

type FormState = { title: string; addr: string; kind: "store" | "home"; type: string; py: string; elevator: boolean; wish: string; client: string; memo: string };
const EMPTY: FormState = { title: "", addr: "", kind: "home", type: "apartment", py: "", elevator: true, wish: "", client: "", memo: "" };

function NewJob({ onDone, onClose, demo }: { onDone: () => void; onClose: () => void; demo: boolean }) {
  const [f, setF] = useState<FormState>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((p) => ({ ...p, [k]: v }));
  const pyNum = Number(f.py);
  const needsPy = !["oneroom", "officetel", "partial"].includes(f.type);
  const est = useMemo(() => {
    if (f.type === "partial" || (needsPy && !(pyNum > 0))) return null;
    const q: QuoteInput = {
      kind: f.kind,
      storeType: (f.kind === "store" ? f.type : "store") as QuoteInput["storeType"],
      storePy: f.kind === "store" ? pyNum : 0,
      storeAdds: {},
      closing: false,
      closingWhen: "planned",
      homeType: (f.kind === "home" ? f.type : "apartment") as QuoteInput["homeType"],
      homePy: f.kind === "home" ? pyNum : 0,
      homeAdds: {},
      elevator: f.elevator,
    };
    const r = calcQuote(q);
    return r.ready ? r : null;
  }, [f.kind, f.type, f.elevator, pyNum, needsPy]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (f.title.trim().length < 1 || f.addr.trim().length < 2) return setErr("현장 이름과 주소를 넣어 주세요.");
    if (demo) return setErr("예시 화면이라 저장하지 않아요. 업체 계정에서는 여기서 바로 다다로 들어가요.");
    setBusy(true);
    try {
      const res = await fetch("/api/partner/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...f, py: pyNum > 0 ? pyNum : undefined }),
      });
      const b = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(errorText(b.error));
      setF(EMPTY);
      onDone();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : errorText(undefined));
    } finally {
      setBusy(false);
    }
  }

  const types = f.kind === "home"
    ? [["apartment", "아파트 전체"], ["oneroom", "원룸"], ["officetel", "오피스텔"], ["partial", "부분 철거"]]
    : [["store", "상가"], ["food", "음식점"], ["office", "사무실"], ["partial", "부분 철거"]];

  return (
    <form className="pnew card" onSubmit={submit}>
      <div className="pnew-head"><b>새 현장 맡기기</b><button type="button" className="pj-btn ghost" onClick={onClose}>닫기</button></div>
      <label>현장 이름<input value={f.title} maxLength={60} onChange={(e) => set("title", e.target.value)} placeholder="예: 래미안 102동 32평" required /></label>
      <label>주소<input value={f.addr} maxLength={80} onChange={(e) => set("addr", e.target.value)} placeholder="구·동까지 (예: 성동구 옥수동)" required /></label>
      <div className="pseg" role="group" aria-label="현장 종류">
        {(["home", "store"] as const).map((k) => (
          <button key={k} type="button" aria-pressed={f.kind === k} onClick={() => setF((p) => ({ ...p, kind: k, type: k === "home" ? "apartment" : "store" }))}>{k === "home" ? "주거" : "상가"}</button>
        ))}
      </div>
      <div className="pseg four" role="group" aria-label="철거 범위">
        {types.map(([v, l]) => <button key={v} type="button" aria-pressed={f.type === v} onClick={() => set("type", v)}>{l}</button>)}
      </div>
      {needsPy && <label>평수<input inputMode="decimal" value={f.py} onChange={(e) => set("py", e.target.value.replace(/[^0-9.]/g, "").slice(0, 6))} placeholder="공급면적 기준 평" /></label>}
      <label className="pchk"><input type="checkbox" checked={f.elevator} onChange={(e) => set("elevator", e.target.checked)} /> 엘리베이터 있음(공용부 보양 포함)</label>
      <label>희망 착수일<input type="date" value={f.wish} onChange={(e) => set("wish", e.target.value)} /></label>
      <label>업체 고객 이름 <small>(선택)</small><input value={f.client} maxLength={30} onChange={(e) => set("client", e.target.value)} placeholder="현장 일지에 보일 이름" /></label>
      <label>메모 <small>(욕실·확장·간판 등 추가 항목)</small><textarea rows={3} maxLength={1000} value={f.memo} onChange={(e) => set("memo", e.target.value)} /></label>
      {est ? (
        <div className="pest">
          <div><span>항목 합계</span><b>{won(est.gross)}</b></div>
          <div><span>업체 할인 10%</span><b>−{won(est.discount)}</b></div>
          <div><span>부가세</span><b>{won(est.vat)}</b></div>
          <div className="tot"><span>예상 금액</span><b>{won(est.total)}</b></div>
          <small>공개 단가표 기준 예상이에요. 추가 항목은 메모를 보고 다다가 견적서에 넣어요. 60만원 이상이면 진입비 {manwon(140000)}은 없어요.</small>
        </div>
      ) : (
        <p className="pest-none">{f.type === "partial" ? "부분 철거는 메모를 보고 다다가 견적을 보내요." : "평수를 넣으면 예상 금액이 나와요."}</p>
      )}
      {err && <p className="perr" role="alert">{err}</p>}
      <button type="submit" className="btn dark" disabled={busy}>{busy ? "보내는 중…" : "다다에 견적 요청"}</button>
    </form>
  );
}

export default function PartnerDashboard({ home, demo = false, onReload }: { home: PartnerHome; demo?: boolean; onReload?: () => void }) {
  const [tab, setTab] = useState<"open" | "work" | "done">("open");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const { me, jobs } = home;
  const count = (k: (typeof TABS)[number]) => jobs.filter((j) => k.has.includes(j.status)).length;
  const cur = TABS.find((t) => t.key === tab)!;
  const list = jobs.filter((j) => cur.has.includes(j.status));

  async function cancel(id: string) {
    if (demo) return setMsg("예시 화면이라 바뀌지 않아요.");
    if (!window.confirm("이 현장 요청을 취소할까요?")) return;
    setBusy(true);
    const res = await fetch(`/api/partner/jobs/${id}`, { method: "DELETE" });
    const b = (await res.json().catch(() => ({}))) as { error?: string };
    setBusy(false);
    setMsg(res.ok ? "요청을 취소했어요." : errorText(b.error));
    onReload?.();
  }

  async function logout() {
    if (demo) return;
    await fetch("/api/partner/logout", { method: "POST" });
    window.location.href = "/partners/login";
  }

  return (
    <div className="wrap papp-in">
      {(demo || me.is_test) && <p className="mock-note">{demo ? "예시 화면이에요 · 실제 업체 데이터가 아니에요" : "시험 업체 계정이에요"}</p>}
      <header className="papp-head">
        <div>
          <small>업체 계정</small>
          <h1>{me.org_name}</h1>
          <p>{me.name} 님{me.discount_pct > 0 ? ` · 모든 현장 ${me.discount_pct}% 할인` : me.kind_label ? ` · ${me.kind_label}` : ""}</p>
        </div>
        {!demo && <button type="button" className="pj-btn ghost" onClick={logout}>로그아웃</button>}
      </header>

      <div className="papp-sum">
        {TABS.map((t) => (
          <button key={t.key} type="button" aria-pressed={tab === t.key} onClick={() => setTab(t.key)}>
            <b>{count(t)}</b><span>{t.label}</span>
          </button>
        ))}
      </div>

      {adding ? (
        <NewJob demo={demo} onClose={() => setAdding(false)} onDone={() => { setAdding(false); setTab("open"); setMsg("요청을 보냈어요. 다다가 확인하고 견적을 보내요."); onReload?.(); }} />
      ) : (
        <button type="button" className="btn dark papp-add" onClick={() => { setAdding(true); setMsg(""); }}>+ 새 현장 맡기기</button>
      )}

      {msg && <p className="papp-msg" role="status">{msg}</p>}

      {list.length ? (
        <ul className="pj-list">{list.map((j) => <JobCard key={j.id} j={j} busy={busy} onCancel={cancel} />)}</ul>
      ) : (
        <p className="pj-empty">{tab === "open" ? "견적 중인 현장이 없어요. 새 현장을 맡겨 보세요." : tab === "work" ? "공사 중인 현장이 없어요." : "끝난 현장이 아직 없어요."}</p>
      )}

      <p className="papp-help">급한 일은 다다철거 대표 번호로 전화 주세요. 계약서 서명과 현장 일지는 다다가 문자로 링크를 보내 드려요.</p>
    </div>
  );
}
