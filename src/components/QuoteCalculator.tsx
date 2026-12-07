"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { SITE } from "@/lib/constants";
import {
  CLOSING_OPTIONS,
  PRICES,
  VAT_RATE,
  estimateSubsidy,
  m2ToPyeong,
  manwon,
  subsidyCap,
  won,
  type ClosingWhen,
} from "@/lib/pricing";

type Kind = "store" | "home";
type StoreType = "store" | "restaurant" | "office";
type HomeType = "apartment" | "oneroom" | "officetel" | "bathOnly";

const STORE_TYPES: { value: StoreType; label: string; sub: string; unit: number }[] = [
  { value: "store", label: "매장 · 카페 · 학원", sub: "평당 20만원", unit: PRICES.storePerPyeong },
  { value: "restaurant", label: "음식점", sub: "평당 25만원 · 주방·덕트 포함", unit: PRICES.restaurantPerPyeong },
  { value: "office", label: "사무실", sub: "평당 14만원", unit: PRICES.officePerPyeong },
];
const HOME_TYPES: { value: HomeType; label: string; sub: string }[] = [
  { value: "apartment", label: "아파트 · 빌라 전체", sub: "평당 7만원 · 폐기물 별도" },
  { value: "bathOnly", label: "욕실만", sub: "1칸 65만원 · 폐기물 포함" },
  { value: "oneroom", label: "원룸", sub: "1식 95만원" },
  { value: "officetel", label: "오피스텔", sub: "1식 130만원" },
];

type Line = { label: string; detail?: string; amount: number };

function clampNum(raw: string, max: number): number {
  const n = Number(raw.replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, max);
}

export default function QuoteCalculator({ initialKind }: { initialKind?: Kind }) {
  const [kind, setKind] = useState<Kind | null>(initialKind ?? null);

  // 상가
  const [storeType, setStoreType] = useState<StoreType>("store");
  const [areaRaw, setAreaRaw] = useState("");
  const [areaUnit, setAreaUnit] = useState<"py" | "m2">("py");
  const [closing, setClosing] = useState(true);
  const [closingWhen, setClosingWhen] = useState<ClosingWhen>("planned");

  // 주거
  const [homeType, setHomeType] = useState<HomeType>("apartment");
  const [homePyRaw, setHomePyRaw] = useState("");
  const [baths, setBaths] = useState(1);
  const [waterproof, setWaterproof] = useState(false);
  const [elevator, setElevator] = useState(true);

  const [copied, setCopied] = useState(false);

  const storePy = useMemo(() => {
    const v = clampNum(areaRaw, 2000);
    return areaUnit === "m2" ? Math.round(m2ToPyeong(v) * 10) / 10 : v;
  }, [areaRaw, areaUnit]);
  const homePy = clampNum(homePyRaw, 200);

  const result = useMemo(() => {
    const lines: Line[] = [];
    const notes: string[] = [];
    let subsidy = 0;
    let ready = false;

    if (kind === "store") {
      const t = STORE_TYPES.find((s) => s.value === storeType)!;
      if (storePy > 0) {
        ready = true;
        lines.push({ label: `${t.label} 원상복구 철거`, detail: `${storePy}평 × ${manwon(t.unit)}`, amount: Math.round(storePy * t.unit) });
      }
      notes.push("간판·덕트·전기 인입 철거 범위, 폐기물 양은 현장을 보고 확정합니다.");
      if (storeType === "restaurant") notes.push("음식점은 단가가 지원 기준(평당 20만원)보다 높아, 차액은 직접 부담하게 됩니다.");
    }

    if (kind === "home") {
      if (homeType === "apartment") {
        if (homePy > 0) {
          ready = true;
          lines.push({ label: "내부 전체 철거", detail: `${homePy}평 × 7만원`, amount: Math.round(homePy * PRICES.homePerPyeong) });
        }
      } else if (homeType === "oneroom") {
        ready = true;
        lines.push({ label: "원룸 내부 철거", detail: "1식", amount: PRICES.oneRoom });
      } else if (homeType === "officetel") {
        ready = true;
        lines.push({ label: "오피스텔 내부 철거", detail: "1식", amount: PRICES.officetel });
      } else {
        ready = baths > 0;
        lines.push({ label: "기본 진입비", detail: "부분 철거", amount: PRICES.baseVisit });
      }
      if (homeType === "apartment" || homeType === "bathOnly") {
        if (baths > 0) lines.push({ label: "욕실 전체 철거", detail: `${baths}칸 × 65만원 · 폐기물 포함`, amount: baths * PRICES.bathroom });
        if (baths > 0 && waterproof) lines.push({ label: "1차 액체방수 + 2차 도막방수", detail: `${baths}칸 × 23만원`, amount: baths * (PRICES.waterproof1 + PRICES.waterproof2) });
      }
      if (elevator) lines.push({ label: "엘리베이터 · 복도 보양", detail: "공용부", amount: PRICES.commonProtect });
      if (homeType === "apartment") {
        notes.push(`폐기물은 양을 보고 차량 단위로 받습니다. 1톤 ${manwon(PRICES.waste1t)} · 2.5톤 ${manwon(PRICES.waste25t)} · 5톤 ${manwon(PRICES.waste5t)}.`);
      } else if (homeType !== "bathOnly") {
        notes.push("폐기물 양과 처리비는 현장을 보고 함께 정합니다.");
      }
      notes.push("사다리차와 관리사무소 신고·입주민 동의서는 고객님이 준비해 주세요.");
    }

    const supply = lines.reduce((s, l) => s + l.amount, 0);
    const vat = Math.round(supply * VAT_RATE);
    const total = supply + vat;
    if (kind === "store" && closing) subsidy = estimateSubsidy(storePy, supply, closingWhen);
    const pay = Math.max(0, total - subsidy);
    return { lines, notes, supply, vat, total, subsidy, pay, ready };
  }, [kind, storeType, storePy, homeType, homePy, baths, waterproof, elevator, closing, closingWhen]);

  const summaryText = useMemo(() => {
    if (!result.ready) return "";
    const head = kind === "store" ? `[다다철거 상가 철거 견적 문의]` : `[다다철거 집 철거 견적 문의]`;
    const rows = result.lines.map((l) => `- ${l.label}${l.detail ? ` (${l.detail})` : ""}: ${won(l.amount)}`);
    const tail = [`공급가 ${won(result.supply)} + 부가세 ${won(result.vat)} = ${won(result.total)}`];
    if (result.subsidy > 0) tail.push(`폐업 지원금 예상 −${won(result.subsidy)} → 실부담 예상 ${won(result.pay)}`);
    return [head, ...rows, ...tail, "", "현장 사진 함께 보내드립니다. 지역: ", "희망 일정: "].join("\n");
  }, [kind, result]);

  // 아이폰 사파리는 비동기 처리 뒤 여는 새 창을 막는다. 그래서 카톡 버튼은 일반 링크로 두고,
  // 누르는 순간 복사만 함께 걸어 둔다(복사 결과를 기다리지 않는다).
  function copySummary() {
    try {
      void navigator.clipboard?.writeText(summaryText).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 6000);
      }).catch(() => {});
    } catch {
      /* 복사가 막힌 환경: 채팅만 열린다 */
    }
  }

  // 모바일에서 입력하는 동안 금액이 화면 아래에 있으면 작은 요약 막대를 띄운다.
  const receiptRef = useRef<HTMLElement>(null);
  const [receiptVisible, setReceiptVisible] = useState(true);
  useEffect(() => {
    const el = receiptRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setReceiptVisible(e.isIntersecting), { rootMargin: "0px 0px -80px 0px", threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, [kind]);

  const smsHref = `sms:${SITE.phone.replace(/-/g, "")}?&body=${encodeURIComponent(summaryText)}`;

  return (
    <div className="calc" id="calculator">
      <div className="calc-step">
        <p className="calc-step-label"><span>01</span> 어디를 철거하세요?</p>
        <div className="calc-kind" role="radiogroup" aria-label="철거 장소">
          <button type="button" role="radio" aria-checked={kind === "store"} className={kind === "store" ? "is-on" : ""} onClick={() => setKind("store")}>
            <small>폐업 지원금 같이 계산</small>
            <strong>상가 철거</strong>
            <span>식당 · 카페 · 사무실 · 학원</span>
          </button>
          <button type="button" role="radio" aria-checked={kind === "home"} className={kind === "home" ? "is-on" : ""} onClick={() => setKind("home")}>
            <small>욕실 · 방수까지</small>
            <strong>집 철거</strong>
            <span>아파트 · 빌라 · 원룸 · 오피스텔</span>
          </button>
        </div>
      </div>

      {kind === "store" && (
        <>
          <div className="calc-step">
            <p className="calc-step-label"><span>02</span> 어떤 가게였나요?</p>
            <div className="calc-options">
              {STORE_TYPES.map((t) => (
                <label key={t.value} className={storeType === t.value ? "is-on" : ""}>
                  <input type="radio" name="storeType" value={t.value} checked={storeType === t.value} onChange={() => setStoreType(t.value)} />
                  <strong>{t.label}</strong><small>{t.sub}</small>
                </label>
              ))}
            </div>
          </div>
          <div className="calc-step">
            <p className="calc-step-label"><span>03</span> 전용면적은요?</p>
            <p className="calc-hint">임대차계약서나 건축물대장에 적힌 전용면적입니다. 공급면적이 아니에요.</p>
            <div className="calc-area">
              <input inputMode="decimal" placeholder={areaUnit === "py" ? "예: 25" : "예: 82.6"} value={areaRaw} onChange={(e) => setAreaRaw(e.target.value)} aria-label="전용면적" />
              <div className="calc-unit" role="group" aria-label="면적 단위">
                <button type="button" aria-pressed={areaUnit === "py"} onClick={() => setAreaUnit("py")}>평</button>
                <button type="button" aria-pressed={areaUnit === "m2"} onClick={() => setAreaUnit("m2")}>㎡</button>
              </div>
            </div>
            {areaUnit === "m2" && storePy > 0 && <p className="calc-hint">약 {storePy}평으로 계산해요.</p>}
          </div>
          <div className="calc-step">
            <p className="calc-step-label"><span>04</span> 폐업하시나요?</p>
            <label className="calc-check">
              <input type="checkbox" checked={closing} onChange={(e) => setClosing(e.target.checked)} />
              <span>네, 폐업 지원금(점포철거비)도 같이 볼게요</span>
            </label>
            {closing && (
              <select className="calc-select" value={closingWhen} onChange={(e) => setClosingWhen(e.target.value as ClosingWhen)} aria-label="폐업 시기">
                {CLOSING_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            )}
          </div>
        </>
      )}

      {kind === "home" && (
        <>
          <div className="calc-step">
            <p className="calc-step-label"><span>02</span> 어떤 집인가요?</p>
            <div className="calc-options">
              {HOME_TYPES.map((t) => (
                <label key={t.value} className={homeType === t.value ? "is-on" : ""}>
                  <input type="radio" name="homeType" value={t.value} checked={homeType === t.value} onChange={() => { setHomeType(t.value); if (t.value === "bathOnly" && baths === 0) setBaths(1); }} />
                  <strong>{t.label}</strong><small>{t.sub}</small>
                </label>
              ))}
            </div>
          </div>
          {homeType === "apartment" && (
            <div className="calc-step">
              <p className="calc-step-label"><span>03</span> 몇 평인가요?</p>
              <p className="calc-hint">분양 평수(예: 24평형, 32평형)로 넣으시면 됩니다.</p>
              <div className="calc-area">
                <input inputMode="decimal" placeholder="예: 32" value={homePyRaw} onChange={(e) => setHomePyRaw(e.target.value)} aria-label="평수" />
                <span className="calc-unit-fixed">평</span>
              </div>
            </div>
          )}
          {(homeType === "apartment" || homeType === "bathOnly") && (
            <div className="calc-step">
              <p className="calc-step-label"><span>{homeType === "apartment" ? "04" : "03"}</span> 욕실도 철거하나요?</p>
              <div className="calc-stepper" role="group" aria-label="욕실 칸 수">
                <button type="button" onClick={() => setBaths(Math.max(homeType === "bathOnly" ? 1 : 0, baths - 1))} aria-label="욕실 줄이기">−</button>
                <output aria-live="polite">{baths === 0 ? "안 함" : `${baths}칸`}</output>
                <button type="button" onClick={() => setBaths(Math.min(4, baths + 1))} aria-label="욕실 늘리기">+</button>
              </div>
              {baths > 0 && (
                <label className="calc-check">
                  <input type="checkbox" checked={waterproof} onChange={(e) => setWaterproof(e.target.checked)} />
                  <span>철거하고 방수(1차 액방 + 2차 도막)까지</span>
                </label>
              )}
            </div>
          )}
          <div className="calc-step">
            <p className="calc-step-label"><span>·</span> 엘리베이터가 있나요?</p>
            <label className="calc-check">
              <input type="checkbox" checked={elevator} onChange={(e) => setElevator(e.target.checked)} />
              <span>네, 엘리베이터·복도 보양이 필요해요</span>
            </label>
          </div>
        </>
      )}

      {kind && (
        <section ref={receiptRef} className="calc-receipt" aria-live="polite" aria-labelledby="calc-result-title">
          <header>
            <span className="eyebrow">ESTIMATE</span>
            <h3 id="calc-result-title">예상 금액</h3>
            <p>다다철거 단가표 기준 · 부가세 별도 단가</p>
          </header>
          {!result.ready ? (
            <p className="calc-empty">{kind === "store" ? "전용면적을 넣으면 바로 계산돼요." : homeType === "apartment" ? "평수를 넣으면 바로 계산돼요." : "욕실 칸 수를 골라 주세요."}</p>
          ) : (
            <>
              <ul className="calc-lines">
                {result.lines.map((l) => (
                  <li key={l.label}><span>{l.label}{l.detail && <small>{l.detail}</small>}</span><b>{won(l.amount)}</b></li>
                ))}
                <li className="sub"><span>공급가</span><b>{won(result.supply)}</b></li>
                <li className="sub"><span>부가세 10%</span><b>{won(result.vat)}</b></li>
                <li className="total"><span>합계</span><b>{won(result.total)}</b></li>
                {kind === "store" && closing && (
                  subsidyCap(closingWhen) > 0 ? (
                    <>
                      <li className="minus"><span>폐업 지원금 예상<small>평당 20만원 · 한도 {manwon(subsidyCap(closingWhen))} · 부가세 제외</small></span><b>−{won(result.subsidy)}</b></li>
                      <li className="pay"><span>실제 부담 예상</span><b>{won(result.pay)}</b></li>
                    </>
                  ) : (
                    <li className="minus"><span>폐업 지원금<small>2022년 이전 폐업은 현재 지원 기준에 들지 않아요</small></span><b>0원</b></li>
                  )
                )}
              </ul>
              {kind === "store" && closing && result.subsidy > 0 && result.pay === result.vat && (
                <p className="calc-callout">철거비가 지원 한도 안이라, 계산상으로는 <b>부가세 {won(result.vat)}만</b> 부담하시면 됩니다.</p>
              )}
              <ul className="calc-notes">
                {result.notes.map((n) => <li key={n}>{n}</li>)}
                {kind === "store" && closing && <li>지원 여부와 금액은 소상공인시장진흥공단 심사로 정해집니다. 예산이 소진되면 그해 접수가 끝나요. <Link href="#check">대상인지 먼저 확인하기</Link></li>}
                <li>최종 금액은 현장 사진이나 방문 확인 뒤 견적서로 확정합니다.</li>
              </ul>
              <div className="calc-actions">
                <a className="primary-button" href={SITE.kakaoUrl} target="_blank" rel="noopener noreferrer" onClick={copySummary}>이 내용으로 카톡 상담 <span aria-hidden="true">↗</span></a>
                <a className="calc-secondary" href={smsHref}>문자로 보내기</a>
                <a className="calc-secondary" href={`tel:${SITE.phone}`}>전화 {SITE.phone}</a>
              </div>
              <p className="calc-copied" role="status">{copied ? "견적 내용을 복사했어요. 카톡 채팅창을 길게 눌러 붙여넣기 해 주세요." : "카톡 버튼을 누르면 견적 내용이 복사되고 다다철거 채팅창이 열려요."}</p>
            </>
          )}
        </section>
      )}

      {kind && result.ready && !receiptVisible && (
        <button type="button" className="calc-minibar" onClick={() => receiptRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>
          <span>
            <small>합계 (부가세 포함)</small>
            <b>{manwon(result.total)}</b>
          </span>
          {result.subsidy > 0 && (
            <span>
              <small>지원금 빼면</small>
              <b>{manwon(result.pay)}</b>
            </span>
          )}
          <em>자세히 ↓</em>
        </button>
      )}
    </div>
  );
}
