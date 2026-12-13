"use client";

import { useState } from "react";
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

/* 업체 계정 신청 (시안: 접수하지 않음) */
export function PartnerApply() {
  const [sent, setSent] = useState(false);
  return (
    <form className="card memo papply" onSubmit={(e) => { e.preventDefault(); setSent(true); }}>
      <label>상호<input name="company" autoComplete="organization" placeholder="예: ○○인테리어" /></label>
      <label>사업자등록번호<input name="bizno" inputMode="numeric" placeholder="000-00-00000" /></label>
      <div className="p2">
        <label>담당자<input name="person" autoComplete="name" /></label>
        <label>휴대폰<input name="phone" type="tel" inputMode="tel" autoComplete="tel" /></label>
      </div>
      <label>업종
        <select name="kind" defaultValue="interior">
          <option value="interior">인테리어·리모델링</option>
          <option value="store">상가 인테리어</option>
          <option value="lease">임대·관리</option>
          <option value="refer">현장 소개(폐업정리·이사·청소)</option>
          <option value="etc">기타</option>
        </select>
      </label>
      <div className="p2">
        <label>한 달 철거 현장
          <select name="volume" defaultValue="1-2"><option value="1-2">1~2곳</option><option value="3-5">3~5곳</option><option value="6+">6곳 이상</option></select>
        </label>
        <label>주로 하는 지역<input name="area" placeholder="예: 서울 강남·송파" /></label>
      </div>
      <button type="submit" className="btn brand">업체 계정 신청</button>
      {sent
        ? <p className="papply-note" role="status">시안이라 아직 접수되지 않아요. 지금은 카카오톡으로 상호와 연락처를 보내 주세요.</p>
        : <p className="papply-note">시안 화면이에요. 신청 내용은 저장되지 않아요.</p>}
    </form>
  );
}
