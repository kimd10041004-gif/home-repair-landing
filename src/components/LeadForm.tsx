"use client";

import { useRef, useState } from "react";
import { SITE } from "@/lib/constants";
import type { QuoteInput, QuoteResult } from "@/lib/pricing";
import { compressImageFile } from "@/app/admin/imageCompress";

const TYPE_LABEL: Record<string, string> = {
  store: "매장·카페 원상복구",
  food: "음식점 원상복구",
  office: "사무실 철거",
  apartment: "아파트 전체 철거",
  oneroom: "원룸 철거",
  officetel: "오피스텔 철거",
};

function newId(): string {
  const a = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => a[b % a.length]).join("");
}

// 계산 결과 아래에서 여는 상담 신청서. 계산 내용이 자동으로 붙는다.
export default function LeadForm({ input, result, summary }: { input: QuoteInput; result: QuoteResult; summary: string }) {
  const [id] = useState(newId);
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [area, setArea] = useState("");
  const [wantDate, setWantDate] = useState("");
  const [memo, setMemo] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(0);
  const [consent, setConsent] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const trapRef = useRef<HTMLInputElement>(null);

  const typeKey = input.kind === "store" ? input.storeType : input.homeType;
  const typeLabel = input.kind === "store" ? (input.storeType === "partial" ? "상가 부분 철거" : TYPE_LABEL[typeKey]) : input.homeType === "partial" ? "집 부분 철거" : TYPE_LABEL[typeKey];

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const room = 10 - photos.length;
    const list = Array.from(files).slice(0, Math.max(0, room));
    if (!list.length) { setError("사진은 10장까지 올릴 수 있어요."); return; }
    setError(null);
    setUploading((n) => n + list.length);
    for (const f of list) {
      try {
        const c = await compressImageFile(f, { maxDimension: 1600, quality: 0.8 });
        const fd = new FormData();
        fd.append("file", c);
        const res = await fetch("/api/leads/photos", { method: "POST", body: fd, headers: { "x-lead-id": id } });
        const data = await res.json();
        if (res.ok) setPhotos((p) => [...p, data.url as string]);
        else setError(data.error ?? "사진을 올리지 못했어요.");
      } catch {
        setError("사진을 올리는 중 연결이 끊겼어요. 다시 시도해 주세요.");
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (fileRef.current) fileRef.current.value = "";
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!consent) { setError("개인정보 수집·이용에 동의해 주세요."); return; }
    setSending(true);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id, phone, name, area, wantDate, memo, photos, consent: true, website: trapRef.current?.value ?? "",
          quote: { kind: input.kind, type: typeLabel, pyeong: input.kind === "store" ? input.storePy : input.homePy, total: result.total, pay: result.pay, subsidy: result.subsidy, summary },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "접수하지 못했어요.");
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "접수하지 못했어요. 전화로 연락 주세요.");
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <div className="lead-done" role="status">
        <strong>상담 신청이 접수됐어요.</strong>
        <p>대표가 직접 보고 연락드립니다. 급하시면 바로 전화 주세요.</p>
        <a className="calc-secondary" href={`tel:${SITE.phone}`}>전화 {SITE.phone}</a>
      </div>
    );
  }

  return (
    <form className="lead-form" onSubmit={submit} noValidate>
      <p className="lead-head">위 계산 내용이 함께 전달돼요.</p>
      <label htmlFor="lead-phone">연락처 <b>필수</b></label>
      <input id="lead-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="010-0000-0000" value={phone} onChange={(e) => setPhone(e.target.value)} required />
      <label htmlFor="lead-area">공사 지역 <b>필수</b></label>
      <input id="lead-area" autoComplete="address-level2" placeholder="예: 인천 연수구 송도동" value={area} onChange={(e) => setArea(e.target.value)} required />
      <div className="lead-two">
        <div>
          <label htmlFor="lead-name">성함 <span>선택</span></label>
          <input id="lead-name" autoComplete="name" placeholder="예: 김OO" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label htmlFor="lead-date">희망 날짜 <span>선택</span></label>
          <input id="lead-date" type="date" value={wantDate} onChange={(e) => setWantDate(e.target.value)} />
        </div>
      </div>
      <label>현장 사진 <span>선택 · 10장까지</span></label>
      <button type="button" className="lead-photo-btn" onClick={() => fileRef.current?.click()} disabled={uploading > 0 || photos.length >= 10}>
        {uploading > 0 ? `사진 올리는 중... ${uploading}장 남음` : photos.length ? `+ 사진 더 올리기 (${photos.length}/10)` : "+ 사진 찍기 / 고르기"}
      </button>
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => onFiles(e.target.files)} />
      {photos.length > 0 && (
        <ul className="lead-thumbs">
          {photos.map((u, i) => (
            <li key={u}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u} alt={`첨부 사진 ${i + 1}`} />
              <button type="button" aria-label={`사진 ${i + 1} 빼기`} onClick={() => setPhotos(photos.filter((x) => x !== u))}>×</button>
            </li>
          ))}
        </ul>
      )}
      <p className="lead-hint">방 전체가 나오게 한 장, 철거할 부분 가까이 한 장씩 찍어 주시면 견적이 정확해져요.</p>
      <label htmlFor="lead-memo">더 알려주실 내용 <span>선택</span></label>
      <textarea id="lead-memo" rows={3} placeholder="예: 엘리베이터 없는 3층, 주말 작업 원해요" value={memo} onChange={(e) => setMemo(e.target.value)} />
      <input ref={trapRef} name="website" tabIndex={-1} autoComplete="off" className="lead-trap" aria-hidden="true" />
      <label className="calc-check lead-consent">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>개인정보 수집·이용에 동의합니다 <b>필수</b></span>
      </label>
      <button type="button" className="lead-terms-toggle" onClick={() => setShowTerms((v) => !v)} aria-expanded={showTerms}>{showTerms ? "내용 접기" : "내용 보기"}</button>
      {showTerms && (
        <div className="lead-terms">
          <p><b>수집 항목</b> 연락처, 공사 지역, 성함·희망 날짜·현장 사진·요청 내용(선택), 계산한 견적 내용</p>
          <p><b>이용 목적</b> 철거 상담, 방문 견적, 일정 조율</p>
          <p><b>보관 기간</b> 상담이 끝난 날부터 1년. 그 뒤 바로 지웁니다. 계약이 되면 계약 관련 기록은 관련 법령이 정한 기간 동안 보관합니다.</p>
          <p>동의하지 않으셔도 전화·카톡으로 상담받으실 수 있어요. <a href="/privacy" target="_blank" rel="noopener noreferrer">개인정보처리방침</a></p>
        </div>
      )}
      {error && <p className="lead-error" role="alert">{error}</p>}
      <button type="submit" className="primary-button" disabled={sending || uploading > 0}>{sending ? "보내는 중..." : uploading > 0 ? "사진 다 올라가면 눌러 주세요" : "상담 신청 보내기"}</button>
    </form>
  );
}
