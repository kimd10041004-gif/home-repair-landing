"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { SITE } from "@/lib/constants";
import {
  CLOSING_OPTIONS,
  P,
  calcQuote,
  m2ToPyeong,
  manwon,
  quoteSummary,
  subsidyCap,
  won,
  type ClosingWhen,
  type HomeType,
  type Kind,
  type PriceKey,
  type QuoteInput,
  type StoreType,
} from "@/lib/pricing";
import LeadForm from "./LeadForm";

const STORE_TYPES: { value: StoreType; label: string; sub: string }[] = [
  { value: "store", label: "매장 · 카페 · 학원", sub: `평당 ${manwon(P.storeFull.price)} · 폐기물 포함` },
  { value: "food", label: "음식점", sub: `평당 ${manwon(P.food.price)} · 주방·덕트 포함` },
  { value: "office", label: "사무실", sub: `평당 ${manwon(P.office.price)}` },
  { value: "partial", label: "일부만 철거", sub: "칸막이·천장·바닥·간판" },
];
const HOME_TYPES: { value: HomeType; label: string; sub: string }[] = [
  { value: "apartment", label: "아파트 · 빌라 전체", sub: `평당 ${manwon(P.aptFull.price)} · 폐기물 별도` },
  { value: "partial", label: "원하는 곳만", sub: "욕실·주방·바닥·확장 골라서" },
  { value: "oneroom", label: "원룸 전체", sub: `1식 ${manwon(P.orFull.price)} · 폐기물 포함` },
  { value: "officetel", label: "오피스텔 전체", sub: `1식 ${manwon(P.otFull.price)} · 폐기물 포함` },
];

type Field = { key: PriceKey; label: string; hint?: string; unit: string; step: number; max: number; input?: boolean };
const PARTIAL_HOME: { group: string; fields: Field[] }[] = [
  { group: "욕실", fields: [{ key: "bath", label: "욕실 전체 철거", hint: "폐기물 포함", unit: "칸", step: 1, max: 4 }] },
  { group: "주방 · 수납", fields: [
    { key: "sink", label: "싱크대", hint: "상·하부장 길이", unit: "m", step: 0.5, max: 20, input: true },
    { key: "fridgeCab", label: "냉장고장", unit: "set", step: 1, max: 3 },
    { key: "island", label: "아일랜드 식탁", unit: "set", step: 1, max: 2 },
    { key: "closet", label: "붙박이장 · 장롱", hint: "폭 30cm가 1자", unit: "자", step: 1, max: 60, input: true },
    { key: "shoe", label: "현관 신발장", hint: "폭 30cm가 1자", unit: "자", step: 1, max: 30, input: true },
  ] },
  { group: "바닥 · 문", fields: [
    { key: "maru", label: "강마루 · 바닥재", unit: "평", step: 1, max: 80, input: true },
    { key: "paper", label: "도배 · 장판", unit: "평", step: 1, max: 80, input: true },
    { key: "entTile", label: "현관 타일", unit: "평", step: 0.5, max: 5 },
    { key: "midDoor", label: "중문", unit: "set", step: 1, max: 3 },
    { key: "door", label: "방문 (문틀 포함)", unit: "set", step: 1, max: 10 },
  ] },
  { group: "확장", fields: [
    { key: "expLiving", label: "거실 확장", hint: "1500×4000 미만", unit: "식", step: 1, max: 1 },
    { key: "expRoom", label: "방 · 주방 확장", hint: "1500×2500 미만", unit: "식", step: 1, max: 3 },
  ] },
];
const STORE_PARTIAL: Field[] = [
  { key: "partition", label: "칸막이 (경량)", unit: "평", step: 1, max: 200, input: true },
  { key: "tex", label: "천장 (텍스·M바)", unit: "평", step: 1, max: 200, input: true },
  { key: "deco", label: "바닥재 (데코타일)", unit: "평", step: 1, max: 200, input: true },
  { key: "sign", label: "간판 (1층)", unit: "개", step: 1, max: 5 },
  { key: "duct", label: "덕트 · 후드", unit: "식", step: 1, max: 2 },
];

function num(raw: string, max: number): number {
  const n = Number(raw.replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, max);
}

function Stepper({ f, value, onChange }: { f: Field; value: number; onChange: (v: number) => void }) {
  // 입력칸은 손님이 친 글자를 그대로 둔다(소수점 입력 중에 지워지지 않게).
  const [raw, setRaw] = useState(value ? String(value) : "");
  return (
    <div className="calc-row">
      <span className="calc-row-label">{f.label}{f.hint && <small>{f.hint}</small>}</span>
      <span className="calc-row-price">{manwon(P[f.key].price)}/{f.unit}</span>
      {f.input ? (
        <span className="calc-row-input">
          <input inputMode="decimal" value={raw} placeholder="0" aria-label={`${f.label} ${f.unit}`} onChange={(e) => { setRaw(e.target.value); onChange(num(e.target.value, f.max)); }} />
          <em>{f.unit}</em>
        </span>
      ) : (
        <span className="calc-mini-stepper" role="group" aria-label={f.label}>
          <button type="button" onClick={() => onChange(Math.max(0, Math.round((value - f.step) * 10) / 10))} aria-label={`${f.label} 줄이기`}>−</button>
          <output>{value ? `${value}${f.unit}` : "없음"}</output>
          <button type="button" onClick={() => onChange(Math.min(f.max, Math.round((value + f.step) * 10) / 10))} aria-label={`${f.label} 늘리기`}>+</button>
        </span>
      )}
    </div>
  );
}

export default function QuoteCalculator({ initialKind }: { initialKind?: Kind }) {
  const [kind, setKind] = useState<Kind | null>(initialKind ?? null);
  // 상가
  const [storeType, setStoreType] = useState<StoreType>("store");
  const [areaRaw, setAreaRaw] = useState("");
  const [areaUnit, setAreaUnit] = useState<"py" | "m2">("py");
  const [storeAdds, setStoreAdds] = useState<Partial<Record<PriceKey, number>>>({});
  const [closing, setClosing] = useState(true);
  const [closingWhen, setClosingWhen] = useState<ClosingWhen>("planned");
  // 집
  const [homeType, setHomeType] = useState<HomeType>("apartment");
  const [homePyRaw, setHomePyRaw] = useState("");
  const [adds, setAdds] = useState<Partial<Record<PriceKey, number>>>({});
  const [waterproof, setWaterproof] = useState(false);
  const [wallDrain, setWallDrain] = useState(false);
  const [elevator, setElevator] = useState(true);

  const [copied, setCopied] = useState(false);
  const [leadOpen, setLeadOpen] = useState(false);

  const storePy = useMemo(() => {
    const v = num(areaRaw, 2000);
    return areaUnit === "m2" ? Math.round(m2ToPyeong(v) * 10) / 10 : v;
  }, [areaRaw, areaUnit]);

  const input: QuoteInput | null = useMemo(() => {
    if (!kind) return null;
    const baths = adds.bath ?? 0;
    const homeAdds = { ...adds, wp1: waterproof ? baths : 0, wp2: waterproof ? baths : 0, ptrap: wallDrain ? baths : 0 };
    return { kind, storeType, storePy, storeAdds, closing, closingWhen, homeType, homePy: num(homePyRaw, 200), homeAdds, elevator };
  }, [kind, storeType, storePy, storeAdds, closing, closingWhen, homeType, homePyRaw, adds, waterproof, wallDrain, elevator]);

  const result = useMemo(() => (input ? calcQuote(input) : null), [input]);
  const summaryText = input && result?.ready ? quoteSummary(input, result) : "";

  function setAdd(k: PriceKey, v: number) { setAdds((a) => ({ ...a, [k]: v })); }
  function setStoreAdd(k: PriceKey, v: number) { setStoreAdds((a) => ({ ...a, [k]: v })); }

  // 아이폰 사파리는 비동기 처리 뒤 여는 새 창을 막는다. 카톡 버튼은 일반 링크로 두고, 누르는 순간 복사만 함께 건다.
  function copySummary() {
    try {
      void navigator.clipboard?.writeText(`${summaryText}\n\n현장 사진 함께 보내드립니다.\n지역: \n희망 일정: `).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 6000);
      }).catch(() => {});
    } catch {
      /* 복사가 막힌 환경: 채팅만 열린다 */
    }
  }

  // 모바일에서 입력하는 동안 금액이 화면 밖에 있으면 작은 요약 막대를 띄운다.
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
  const baths = adds.bath ?? 0;
  let step = 1;
  const n = () => String(++step).padStart(2, "0");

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
            <small>욕실 · 주방 · 확장까지</small>
            <strong>집 철거</strong>
            <span>아파트 · 빌라 · 원룸 · 오피스텔</span>
          </button>
        </div>
      </div>

      {kind === "store" && (
        <>
          <div className="calc-step">
            <p className="calc-step-label"><span>{n()}</span> 어떤 가게였나요?</p>
            <div className="calc-options">
              {STORE_TYPES.map((t) => (
                <label key={t.value} className={storeType === t.value ? "is-on" : ""}>
                  <input type="radio" name="storeType" value={t.value} checked={storeType === t.value} onChange={() => setStoreType(t.value)} />
                  <strong>{t.label}</strong><small>{t.sub}</small>
                </label>
              ))}
            </div>
          </div>
          {storeType === "partial" ? (
            <div className="calc-step">
              <p className="calc-step-label"><span>{n()}</span> 무엇을 철거하세요?</p>
              <div className="calc-rows">{STORE_PARTIAL.map((f) => <Stepper key={f.key} f={f} value={storeAdds[f.key] ?? 0} onChange={(v) => setStoreAdd(f.key, v)} />)}</div>
            </div>
          ) : (
            <>
              <div className="calc-step">
                <p className="calc-step-label"><span>{n()}</span> 전용면적은요?</p>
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
                <p className="calc-step-label"><span>{n()}</span> 따로 떼어낼 게 있나요?</p>
                <div className="calc-rows">
                  <Stepper f={{ key: "sign", label: "간판 (1층)", hint: "스카이차 필요 없는 높이", unit: "개", step: 1, max: 5 }} value={storeAdds.sign ?? 0} onChange={(v) => setStoreAdd("sign", v)} />
                  {storeType !== "food" && <Stepper f={{ key: "duct", label: "덕트 · 후드", hint: "주방 설비가 있으면", unit: "식", step: 1, max: 2 }} value={storeAdds.duct ?? 0} onChange={(v) => setStoreAdd("duct", v)} />}
                </div>
              </div>
              <div className="calc-step">
                <p className="calc-step-label"><span>{n()}</span> 폐업하시나요?</p>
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
        </>
      )}

      {kind === "home" && (
        <>
          <div className="calc-step">
            <p className="calc-step-label"><span>{n()}</span> 어떤 철거인가요?</p>
            <div className="calc-options">
              {HOME_TYPES.map((t) => (
                <label key={t.value} className={homeType === t.value ? "is-on" : ""}>
                  <input type="radio" name="homeType" value={t.value} checked={homeType === t.value} onChange={() => setHomeType(t.value)} />
                  <strong>{t.label}</strong><small>{t.sub}</small>
                </label>
              ))}
            </div>
          </div>
          {homeType === "apartment" && (
            <>
              <div className="calc-step">
                <p className="calc-step-label"><span>{n()}</span> 몇 평인가요?</p>
                <p className="calc-hint">분양 평수(예: 24평형, 32평형)로 넣으시면 됩니다.</p>
                <div className="calc-area">
                  <input inputMode="decimal" placeholder="예: 32" value={homePyRaw} onChange={(e) => setHomePyRaw(e.target.value)} aria-label="평수" />
                  <span className="calc-unit-fixed">평</span>
                </div>
              </div>
              <div className="calc-step">
                <p className="calc-step-label"><span>{n()}</span> 같이 할 것</p>
                <div className="calc-rows">
                  <Stepper f={PARTIAL_HOME[0].fields[0]} value={baths} onChange={(v) => setAdd("bath", v)} />
                  <Stepper f={PARTIAL_HOME[3].fields[0]} value={adds.expLiving ?? 0} onChange={(v) => setAdd("expLiving", v)} />
                  <Stepper f={PARTIAL_HOME[3].fields[1]} value={adds.expRoom ?? 0} onChange={(v) => setAdd("expRoom", v)} />
                </div>
              </div>
            </>
          )}
          {homeType === "partial" && (
            <div className="calc-step">
              <p className="calc-step-label"><span>{n()}</span> 무엇을 철거하세요?</p>
              <p className="calc-hint">필요한 것만 넣으세요. 모르는 길이·평수는 비워 두고 사진으로 보내주셔도 됩니다.</p>
              {PARTIAL_HOME.map((g) => (
                <div key={g.group} className="calc-group">
                  <p className="calc-group-title">{g.group}</p>
                  <div className="calc-rows">{g.fields.map((f) => <Stepper key={f.key} f={f} value={adds[f.key] ?? 0} onChange={(v) => setAdd(f.key, v)} />)}</div>
                </div>
              ))}
            </div>
          )}
          {(homeType === "apartment" || homeType === "partial") && baths > 0 && (
            <div className="calc-step">
              <p className="calc-step-label"><span>·</span> 욕실 철거 뒤에 할 것</p>
              <label className="calc-check">
                <input type="checkbox" checked={waterproof} onChange={(e) => setWaterproof(e.target.checked)} />
                <span>방수까지 (1차 액체 + 2차 고뫄스, 칸당 {manwon(P.wp1.price + P.wp2.price)})</span>
              </label>
              <label className="calc-check">
                <input type="checkbox" checked={wallDrain} onChange={(e) => setWallDrain(e.target.checked)} />
                <span>벽배수(P트랩)로 바꾸기 (칸당 {manwon(P.ptrap.price)})</span>
              </label>
            </div>
          )}
          {homeType !== "oneroom" && (
            <div className="calc-step">
              <p className="calc-step-label"><span>·</span> 엘리베이터가 있나요?</p>
              <label className="calc-check">
                <input type="checkbox" checked={elevator} onChange={(e) => setElevator(e.target.checked)} />
                <span>네, 엘리베이터·복도 보양이 필요해요</span>
              </label>
            </div>
          )}
        </>
      )}

      {kind && result && (
        <section ref={receiptRef} className="calc-receipt" aria-live="polite" aria-labelledby="calc-result-title">
          <header>
            <span className="eyebrow">ESTIMATE</span>
            <h3 id="calc-result-title">예상 금액</h3>
            <p>다다철거 단가표 · 견적서와 같은 방식</p>
          </header>
          {!result.ready ? (
            <p className="calc-empty">{kind === "store" ? (storeType === "partial" ? "철거할 것을 하나 이상 넣어 주세요." : "전용면적을 넣으면 바로 계산돼요.") : homeType === "apartment" ? "평수를 넣으면 바로 계산돼요." : "철거할 것을 하나 이상 넣어 주세요."}</p>
          ) : (
            <>
              <ul className="calc-lines">
                {result.lines.map((l, i) => (
                  <li key={`${l.key}-${i}`}><span>{l.label}{l.detail && <small>{l.detail}</small>}</span><b>{won(l.amount)}</b></li>
                ))}
                <li className="sub"><span>공급가</span><b>{won(result.supply)}</b></li>
                <li className="sub"><span>부가세 10%</span><b>{won(result.vat)}</b></li>
                <li className="total"><span>합계</span><b>{won(result.total)}</b></li>
                {kind === "store" && closing && storeType !== "partial" && (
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
              <ul className="calc-notes">
                {result.notes.map((t) => <li key={t}>{t}</li>)}
                {kind === "store" && closing && storeType !== "partial" && <li>지원 여부와 금액은 소상공인시장진흥공단 심사로 정해집니다. 예산이 소진되면 그해 접수가 끝나요. <Link href="#check">대상인지 먼저 확인하기</Link></li>}
                <li>최종 금액은 현장 사진이나 방문 확인 뒤 견적서로 확정합니다.</li>
              </ul>
              <div className="calc-actions">
                <button type="button" className="primary-button" onClick={() => setLeadOpen((v) => !v)} aria-expanded={leadOpen}>사진 올리고 상담 신청 <span aria-hidden="true">{leadOpen ? "↑" : "↓"}</span></button>
                {leadOpen && input && <LeadForm input={input} result={result} summary={summaryText} />}
                <a className="calc-secondary" href={SITE.kakaoUrl} target="_blank" rel="noopener noreferrer" onClick={copySummary}>이 내용으로 카톡 상담 ↗</a>
                <div className="calc-secondary-row">
                  <a className="calc-secondary" href={smsHref}>문자로 보내기</a>
                  <a className="calc-secondary" href={`tel:${SITE.phone}`}>전화 {SITE.phone}</a>
                </div>
              </div>
              <p className="calc-copied" role="status">{copied ? "견적 내용을 복사했어요. 카톡 채팅창을 길게 눌러 붙여넣기 해 주세요." : "카톡 버튼을 누르면 견적 내용이 복사되고 다다철거 채팅창이 열려요."}</p>
            </>
          )}
        </section>
      )}

      {kind && result?.ready && !receiptVisible && (
        <button type="button" className="calc-minibar" onClick={() => receiptRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}>
          <span><small>합계 (부가세 포함)</small><b>{manwon(result.total)}</b></span>
          {result.subsidy > 0 && <span><small>지원금 빼면</small><b>{manwon(result.pay)}</b></span>}
          <em>자세히 ↓</em>
        </button>
      )}
    </div>
  );
}
