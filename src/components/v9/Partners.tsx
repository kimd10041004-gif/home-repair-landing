"use client";

import { useRef, useState } from "react";
import Mark from "./Mark";

/* 업체 계정 첫 화면 예시 (시안). 실제 업체 데이터가 아니라 화면 설명용 예시. */
type Row = { name: string; kind: string; state: string; tone: "wait" | "go" | "done"; next: string; amount: string };
const ROWS: Record<"now" | "wait" | "done", Row[]> = {
  now: [
    { name: "예시 · ○○아파트 32평", kind: "집 전체 철거", state: "철거 2일차", tone: "go", next: "주방 철거 중 · 사진 4장", amount: "계약 완료" },
    { name: "예시 · ○○동 카페 18평", kind: "매장 원상복구", state: "내일 착수", tone: "go", next: "공용부 보양 포함", amount: "계약 완료" },
  ],
  wait: [
    { name: "예시 · ○○빌라 욕실 1칸", kind: "부분 철거", state: "견적 승인 대기", tone: "wait", next: "담당자 승인 필요", amount: "견적서 도착" },
    { name: "예시 · ○○오피스텔 원룸", kind: "집 전체 철거", state: "서명 대기", tone: "wait", next: "업체 대표 서명 필요", amount: "계약서 도착" },
  ],
  done: [
    { name: "예시 · ○○상가 1층 40평", kind: "매장 원상복구", state: "완료", tone: "done", next: "완료 확인서·전후 사진", amount: "입금 확인" },
  ],
};
const TABS = [["now", "진행 중"], ["wait", "내 차례"], ["done", "끝난 현장"]] as const;

export function PartnerBoard() {
  const [t, setT] = useState<"now" | "wait" | "done">("wait");
  return (
    <div className="pboard card" aria-label="업체 계정 첫 화면 예시">
      <div className="pb-head"><Mark /><b>업체 계정</b><small>예시 화면</small></div>
      <div className="pb-sum">
        <div><b>2</b><span>진행 중</span></div>
        <div className="hot"><b>2</b><span>내 차례</span></div>
        <div><b>1</b><span>이번 달 완료</span></div>
      </div>
      <div className="stabs" role="tablist" aria-label="현장 목록">
        {TABS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={t === k} onClick={() => setT(k)}>{l}</button>)}
      </div>
      <ul className="pb-list">
        {ROWS[t].map((r) => (
          <li key={r.name}>
            <div className="pb-top"><b>{r.name}</b><span className={`pb-st ${r.tone}`}>{r.state}</span></div>
            <p>{r.kind} · {r.next}</p>
            <div className="pb-act">
              <span>{r.amount}</span>
              {r.tone === "wait" && <span className="pb-btn">{r.state === "서명 대기" ? "계약서 열기" : "견적 승인하기"}</span>}
              {r.tone === "go" && <span className="pb-link">현장 일지 보기 →</span>}
              {r.tone === "done" && <span className="pb-link">서류 받기 →</span>}
            </div>
          </li>
        ))}
      </ul>
      <div className="pb-new">+ 새 현장 등록</div>
    </div>
  );
}

/* 업체 계정 신청 → 기존 상담 접수함(/api/leads)에 '[업체 신청]'으로 들어가고 사장님 휴대폰 알림이 간다. */
const KIND_LABEL: Record<string, string> = { interior: "인테리어·리모델링", store: "상가 인테리어", lease: "임대·관리", refer: "현장 소개(폐업정리·이사·청소)", etc: "기타" };
const VOL_LABEL: Record<string, string> = { "1-2": "1~2곳", "3-5": "3~5곳", "6+": "6곳 이상" };

function newId(): string {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => a[b % a.length]).join("");
}

export function PartnerApply() {
  const [id] = useState(newId);
  const [f, setF] = useState({ company: "", bizno: "", person: "", phone: "", kind: "interior", volume: "1-2", area: "", memo: "" });
  const [consent, setConsent] = useState(false);
  const [terms, setTerms] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const trap = useRef<HTMLInputElement>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (f.company.trim().length < 2) { setError("상호를 적어 주세요."); return; }
    if (!consent) { setError("개인정보 수집·이용에 동의해 주세요."); return; }
    setSending(true);
    try {
      const memo = [
        "[업체 신청]",
        `상호: ${f.company.trim()}`,
        f.bizno.trim() && `사업자등록번호: ${f.bizno.trim()}`,
        `업종: ${KIND_LABEL[f.kind] ?? f.kind}`,
        `한 달 철거 현장: ${VOL_LABEL[f.volume] ?? f.volume}`,
        f.memo.trim() && `메모: ${f.memo.trim()}`,
      ].filter(Boolean).join("\n");
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, phone: f.phone, name: `${f.person.trim()} (${f.company.trim()})`.slice(0, 30), area: f.area, memo, photos: [], consent: true, website: trap.current?.value ?? "" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "접수하지 못했어요.");
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "접수하지 못했어요. 카톡이나 전화로 연락 주세요.");
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <div className="card memo papply" role="status">
        <b style={{ fontSize: 18 }}>업체 계정 신청이 접수됐어요.</b>
        <p className="papply-note" style={{ fontSize: 15 }}>사업자 상태를 확인한 뒤 담당자 휴대폰으로 연락드려요. 급한 현장은 카톡으로 사진부터 보내 주세요.</p>
      </div>
    );
  }

  return (
    <form className="card memo papply" onSubmit={submit} noValidate>
      <label>상호 <small>필수</small><input value={f.company} onChange={set("company")} autoComplete="organization" placeholder="예: ○○인테리어" required /></label>
      <label>사업자등록번호 <small>선택</small><input value={f.bizno} onChange={set("bizno")} inputMode="numeric" placeholder="000-00-00000" /></label>
      <div className="p2">
        <label>담당자 <small>선택</small><input value={f.person} onChange={set("person")} autoComplete="name" /></label>
        <label>휴대폰 <small>필수</small><input value={f.phone} onChange={set("phone")} type="tel" inputMode="tel" autoComplete="tel" placeholder="010-0000-0000" required /></label>
      </div>
      <label>업종
        <select value={f.kind} onChange={set("kind")}>
          {Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </label>
      <div className="p2">
        <label>한 달 철거 현장
          <select value={f.volume} onChange={set("volume")}>{Object.entries(VOL_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        <label>주로 하는 지역 <small>필수</small><input value={f.area} onChange={set("area")} placeholder="예: 서울 강남·송파" required /></label>
      </div>
      <label>더 알려주실 내용 <small>선택</small><textarea rows={2} value={f.memo} onChange={set("memo")} placeholder="예: 다음 달 아파트 현장 3곳 예정" /></label>
      <input ref={trap} name="website" tabIndex={-1} autoComplete="off" className="lead-trap" aria-hidden="true" />
      <label className="pconsent"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>개인정보 수집·이용에 동의합니다 <small>필수</small></span></label>
      <button type="button" className="pterms-btn" onClick={() => setTerms(!terms)} aria-expanded={terms}>{terms ? "내용 접기" : "내용 보기"}</button>
      {terms && (
        <div className="papply-note">
          <p><b>수집 항목</b> 상호, 휴대폰, 지역, 사업자등록번호·담당자·업종·현장 수·요청 내용(선택)</p>
          <p><b>이용 목적</b> 업체 계정 상담과 사업자 확인, 철거 일정 조율</p>
          <p><b>보관 기간</b> 상담이 끝난 날부터 1년. 그 뒤 바로 지웁니다. 계약이 되면 계약 관련 기록은 관련 법령이 정한 기간 동안 보관합니다.</p>
          <p>동의하지 않으셔도 카톡·전화로 상담받으실 수 있어요. <a href="/privacy" target="_blank" rel="noopener noreferrer">개인정보처리방침</a></p>
        </div>
      )}
      {error && <p className="papply-err" role="alert">{error}</p>}
      <button type="submit" className="btn brand" disabled={sending}>{sending ? "보내는 중..." : "업체 계정 신청"}</button>
    </form>
  );
}
