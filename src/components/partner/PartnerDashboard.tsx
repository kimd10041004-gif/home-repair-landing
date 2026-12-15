"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { calcQuote, manwon, type QuoteInput } from "@/lib/pricing";
import {
  CONTRACT_STATE_TEXT, PARTNER_STAGE_TEXT, PARTNER_STEPS, TYPE_TEXT, canCancelJob, errorText, phoneText, stageOfJob, stageTab, stepsDone,
  type PartnerContact, type PartnerHome, type PartnerJob, type PartnerStage,
} from "@/lib/partnerShared";

const TABS: { key: "open" | "work" | "done"; label: string }[] = [
  { key: "open", label: "견적·계약" },
  { key: "work", label: "공사" },
  { key: "done", label: "끝난 현장" },
];

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const day = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getMonth() + 1}월 ${d.getDate()}일`;
};
const md = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}` : "");

/** 예전 방식(다다가 직접 이은 계약서) 글자 */
function legacyContractText(j: PartnerJob): string | null {
  if (!j.contract) return null;
  const s = j.contract.status;
  if (s === "signed") return `서명 완료${j.contract.no ? ` · ${j.contract.no}` : ""}`;
  if (s === "sent" || s === "opened" || s === "pending" || s === "request") return "서명 기다리는 중";
  return "계약서 준비 중";
}

/** 진행 줄: 접수 → 담당 → 상담 → 견적 → 계약 → 공사 → 완료 */
function Steps({ stage }: { stage: PartnerStage }) {
  if (stage === "canceled") return null;
  const done = stepsDone(stage);
  // 계약 완료(공사 전)는 계약 칸까지 끝, 공사 칸은 아직 시작 전이라 강조하지 않는다
  const now = stage === "signed" ? -1 : done;
  return (
    <ol className="pj-steps" aria-label={`진행: ${PARTNER_STAGE_TEXT[stage]}`}>
      {PARTNER_STEPS.map((label, i) => (
        <li key={label} className={i < done ? "done" : i === now ? "now" : ""} aria-current={i === now ? "step" : undefined}>{label}</li>
      ))}
    </ol>
  );
}

/** 누가 맡았는지: 담당자 이름과 휴대폰(번호가 없으면 대표 번호) */
function Who({ j, stage, contact }: { j: PartnerJob; stage: PartnerStage; contact?: PartnerContact }) {
  const p = j.progress?.person;
  if (stage === "canceled" || stage === "done") return p ? <p className="pj-who-line">다다 담당 <b>{p.root ? "대표" : p.name}</b></p> : null;
  if (p) {
    const tel = p.phone || contact?.phone || "";
    return (
      <div className="pj-who">
        <span className="pj-av" aria-hidden>{p.root ? "대" : p.name.slice(0, 1)}</span>
        <span>
          <small>다다 담당</small>
          <b>{p.root ? "대표가 직접 맡고 있어요" : `${p.name} 님이 맡고 있어요`}</b>
          {tel && <small>{p.phone ? phoneText(p.phone) : `대표 번호 ${contact?.phone ?? ""}`}</small>}
        </span>
        {tel && <a className="pj-btn pj-call" href={`tel:${tel.replace(/[^0-9]/g, "")}`} aria-label={`${p.root ? "대표" : p.name}에게 전화`}>전화</a>}
      </div>
    );
  }
  if (stage === "received") {
    return (
      <div className="pj-who wait">
        <span className="pj-av" aria-hidden>?</span>
        <span><small>다다 담당</small><b>담당자를 정하고 있어요</b></span>
      </div>
    );
  }
  return null;
}

const noteTime = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" });
};

/** 다다 담당자에게 메모 남기기(추가 요청·일정 변경 등). 상담 기록에 남고 담당자에게 알림이 간다 */
function NoteBox({ j, onNote }: { j: PartnerJob; onNote: (id: string, text: string) => Promise<string | null> }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const notes = j.progress?.notes ?? [];
  async function send() {
    if (text.trim().length < 2) return setErr("두 글자 이상 적어 주세요.");
    setBusy(true); setErr("");
    const e = await onNote(j.id, text.trim());
    setBusy(false);
    if (e) return setErr(e);
    setText(""); setOpen(false);
  }
  return (
    <div className="pj-notes">
      {notes.length > 0 && (
        <ul aria-label="보낸 메모">
          {notes.map((n) => <li key={n.at}><small>{noteTime(n.at)}{n.by ? ` · ${n.by}` : ""}</small><span>{n.text}</span></li>)}
        </ul>
      )}
      {open ? (
        <div className="pj-note-form">
          <textarea rows={3} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} placeholder="예: 착수일을 23일로 미뤄 주세요 / 욕실 타일도 같이 철거해 주세요" aria-label="다다에 남길 메모" autoFocus />
          {err && <p className="perr" role="alert">{err}</p>}
          <div className="pj-acts">
            <button type="button" className="pj-btn ghost" onClick={() => { setOpen(false); setErr(""); }}>닫기</button>
            <button type="button" className="pj-btn" disabled={busy} onClick={() => void send()}>{busy ? "보내는 중…" : "담당자에게 보내기"}</button>
          </div>
          <small className="pj-note-help">담당자에게 알림이 가고 다다 상담 기록에 남아요. 급한 일은 전화가 더 빨라요.</small>
        </div>
      ) : (
        <button type="button" className="pj-note-open" onClick={() => setOpen(true)}>+ 다다에 메모 남기기</button>
      )}
    </div>
  );
}

function JobCard({ j, onCancel, onNote, busy, contact }: { j: PartnerJob; onCancel?: (id: string) => void; onNote?: (id: string, text: string) => Promise<string | null>; busy: boolean; contact?: PartnerContact }) {
  const d = j.data;
  const pg = j.progress;
  const stage = stageOfJob(j);
  const kind = [d.type ? TYPE_TEXT[d.type] : null, d.py ? `${d.py}평` : null].filter(Boolean).join(" · ");
  // 견적: 상담으로 이어진 일은 보낸 견적서, 아니면 다다가 직접 적은 금액
  const quote = pg ? pg.quote : j.quote_total != null ? { total: j.quote_total } : undefined;
  const c = pg?.contract;
  const ctext = c ? `${CONTRACT_STATE_TEXT[c.state]}${c.no ? ` · ${c.no}` : ""}` : pg ? null : legacyContractText(j);
  const work = c?.start ? `${md(c.start)}${c.end && c.end !== c.start ? ` ~ ${md(c.end)}` : ""}` : "";
  const siteId = pg?.siteId ?? j.fieldlog_id;
  return (
    <li className="pj card">
      <div className="pj-top">
        <b className="pj-title">{d.title}</b>
        <span className={`pj-st sg-${stage}`}>{PARTNER_STAGE_TEXT[stage]}</span>
      </div>
      <p className="pj-sub">{d.addr}{kind ? ` · ${kind}` : ""}</p>
      <Steps stage={stage} />
      <Who j={j} stage={stage} contact={contact} />
      <dl className="pj-dl">
        {pg?.next && <div className="pj-next"><dt>다음 일정</dt><dd><b>{pg.next.what} {pg.next.when}</b></dd></div>}
        {quote?.total != null && <div><dt>다다 견적</dt><dd>{won(quote.total)}{"no" in quote && quote.no ? <small> · {quote.no}</small> : null}</dd></div>}
        {ctext && <div><dt>계약서</dt><dd>{ctext}</dd></div>}
        {work && <div><dt>공사 날짜</dt><dd>{work}</dd></div>}
        {j.owner_note && <div><dt>다다 메모</dt><dd>{j.owner_note}</dd></div>}
      </dl>
      {onNote && j.progress && stage !== "canceled" && stage !== "done" && <NoteBox j={j} onNote={onNote} />}
      <details className="pj-more">
        <summary>맡긴 내용 보기</summary>
        <dl className="pj-dl">
          {d.wish && <div><dt>희망일</dt><dd>{d.wish.replaceAll("-", ". ")}</dd></div>}
          {d.est?.total != null && <div><dt>예상 금액</dt><dd>{won(d.est.total)} <small>부가세 포함, 화면 예상</small></dd></div>}
          {d.client && <div><dt>고객 이름</dt><dd>{d.client}</dd></div>}
          {d.memo && <div><dt>메모</dt><dd className="pj-memo">{d.memo}</dd></div>}
          {!d.wish && d.est?.total == null && !d.client && !d.memo && <div><dt>내용</dt><dd>현장 이름·주소만 적었어요</dd></div>}
        </dl>
      </details>
      <div className="pj-foot">
        <small>{day(j.created_at)} 요청{d.by ? ` · ${d.by}` : ""}</small>
        <span className="pj-acts">
          {siteId && <Link className="pj-btn" href={`/site/${siteId}`} target="_blank">현장 일지 ↗</Link>}
          {onCancel && canCancelJob(j) && (
            <button type="button" className="pj-btn ghost" disabled={busy} onClick={() => onCancel(j.id)}>요청 취소</button>
          )}
        </span>
      </div>
    </li>
  );
}

type FormState = { title: string; addr: string; kind: "store" | "home"; type: string; py: string; elevator: boolean; wish: string; client: string; memo: string; phone: string };
const EMPTY: FormState = { title: "", addr: "", kind: "home", type: "apartment", py: "", elevator: true, wish: "", client: "", memo: "", phone: "" };
/** 연락받을 번호는 이 기기에 기억해 다음 요청에 미리 채운다(서버에는 요청할 때만 보냄) */
const PHONE_KEY = "dada.partner.phone";
const savedPhone = () => { try { return localStorage.getItem(PHONE_KEY) ?? ""; } catch { return ""; } };

function NewJob({ onDone, onClose, demo }: { onDone: () => void; onClose: () => void; demo: boolean }) {
  const [f, setF] = useState<FormState>(() => ({ ...EMPTY, phone: typeof window === "undefined" ? "" : savedPhone() }));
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
      try { if (f.phone.trim()) localStorage.setItem(PHONE_KEY, f.phone.trim()); } catch { /* 저장 못 해도 요청은 됨 */ }
      setF({ ...EMPTY, phone: f.phone });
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
      <label>연락받을 휴대폰 <small>(다다 담당자가 전화할 번호)</small><input type="tel" inputMode="tel" autoComplete="tel" value={f.phone} maxLength={20} onChange={(e) => set("phone", e.target.value.replace(/[^0-9-]/g, ""))} placeholder="010-0000-0000" /></label>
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
  const { me, jobs, contact } = home;
  const tabOf = (j: PartnerJob) => stageTab(stageOfJob(j));
  const count = (k: (typeof TABS)[number]) => jobs.filter((j) => tabOf(j) === k.key).length;
  const list = jobs.filter((j) => tabOf(j) === tab);
  const waiting = jobs.filter((j) => stageOfJob(j) === "received").length;

  async function note(id: string, text: string): Promise<string | null> {
    if (demo) return "예시 화면이라 보내지 않아요. 업체 계정에서는 담당자에게 바로 알림이 가요.";
    const res = await fetch(`/api/partner/jobs/${id}/note`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
    const b = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) return errorText(b.error);
    setMsg("메모를 보냈어요. 담당자에게 알림이 갔어요.");
    onReload?.();
    return null;
  }

  // 다른 앱을 보다 돌아오면(문자·전화 뒤) 진행을 다시 불러온다
  useEffect(() => {
    if (demo || !onReload) return;
    let last = Date.now();
    const onVis = () => {
      if (document.visibilityState === "visible" && Date.now() - last > 30_000) { last = Date.now(); onReload(); }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [demo, onReload]);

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
        <NewJob demo={demo} onClose={() => setAdding(false)} onDone={() => { setAdding(false); setTab("open"); setMsg("요청을 보냈어요. 다다가 담당자를 정하면 이 화면에 이름과 진행이 떠요."); onReload?.(); }} />
      ) : (
        <button type="button" className="btn dark papp-add" onClick={() => { setAdding(true); setMsg(""); }}>+ 새 현장 맡기기</button>
      )}

      {msg && <p className="papp-msg" role="status">{msg}</p>}
      {waiting > 0 && tab === "open" && <p className="papp-hint">담당자를 정하는 중인 현장이 {waiting}건 있어요. 담당자가 정해지면 이 화면에 이름이 떠요.</p>}

      {list.length ? (
        <ul className="pj-list">{list.map((j) => <JobCard key={j.id} j={j} busy={busy} onCancel={cancel} onNote={note} contact={contact} />)}</ul>
      ) : (
        <p className="pj-empty">{tab === "open" ? "견적 중인 현장이 없어요. 새 현장을 맡겨 보세요." : tab === "work" ? "공사 중인 현장이 없어요." : "끝난 현장이 아직 없어요."}</p>
      )}

      <section className="pcontact card" aria-label="다다철거 연락처">
        <div>
          <small>{contact?.name ?? "다다철거"} 대표 번호</small>
          <b>{contact?.phone ?? "대표 번호로 연락해 주세요"}</b>
          <p>담당자가 정해지기 전이거나 담당자와 연락이 안 될 때는 이 번호로 전화 주세요.</p>
        </div>
        {contact?.phone && <a className="pj-btn" href={`tel:${contact.phone.replace(/[^0-9]/g, "")}`}>전화</a>}
      </section>
      <p className="papp-help">계약서 서명과 현장 일지는 다다가 문자로 링크를 보내 드려요. 이 화면에는 업체님이 맡긴 현장만 보여요.</p>
    </div>
  );
}
