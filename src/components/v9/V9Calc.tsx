"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SITE } from "@/lib/constants";
import { P, type PriceKey, type QuoteInput, type ClosingWhen, calcQuote, quoteSummary, manwon, won, PRICE_SHEET_DATE } from "@/lib/pricing";
import LeadForm from "@/components/LeadForm";
import Mark from "./Mark";
import { priceText } from "./priceText";

type Kind = "store" | "home" | "part";
type When = ClosingWhen | "no" | "notyet";
const TYPES: Record<Kind, [string, string, string][]> = {
  store: [["store", "매장 · 카페", `평당 ${manwon(P.storeFull.price)} · 폐기물 포함`], ["food", "음식점", `평당 ${manwon(P.food.price)} · 주방·덕트·후드 포함`], ["office", "사무실 · 학원", `평당 ${manwon(P.office.price)} · 칸막이·천장·바닥재`]],
  home: [["apartment", "아파트 · 빌라 전체", `평당 ${manwon(P.aptFull.price)} · 폐기물 따로`], ["oneroom", "원룸 전체", `8평 이하 · ${manwon(P.orFull.price)} · 폐기물 포함`], ["officetel", "오피스텔 전체", `10평 내외 · ${manwon(P.otFull.price)} · 폐기물 포함`]],
  part: [["homePart", "집 일부", "욕실·주방·수납·바닥·문·확장"], ["storePart", "가게 일부", "칸막이·천장·바닥·간판·덕트"]],
};
const KIND_LABEL: Record<Kind, string> = { store: "가게", home: "집 전체", part: "일부" };
const SIZES: Record<"store" | "home", [number, string, string][]> = {
  store: [[10, "10평 안팎", "작은 매장"], [20, "20평 안팎", "카페·작은 학원"], [30, "30평 안팎", "음식점·사무실"], [50, "50평 이상", "큰 매장"]],
  home: [[18, "18평 안팎", ""], [25, "25평 안팎", ""], [32, "32평 안팎", ""], [45, "45평 이상", ""]],
};
const ADDS: Record<string, PriceKey[]> = {
  store: ["sign", "duct"], food: ["sign"], office: ["sign", "duct"], apartment: ["bath", "wp1", "expLiving", "expRoom"],
  homePart: ["bath", "wp1", "sink", "closet", "shoe", "midDoor", "door", "maru", "paper", "entTile", "expLiving", "expRoom"], storePart: ["partition", "tex", "deco", "sign", "duct"],
};
const WHEN: [When, string, number, string][] = [
  ["notyet", "폐업해요 (지원금 아직 신청 안 함)", 0, "2026년 접수는 마감됐어요. 다음 공고는 상담 때 알려 드려요"],
  ["after", "2026년에 이미 신청했어요 · 2025년 7월 11일 이후 폐업", 6e6, "정산 예상 최대 600만원 · 전용 1평당 20만원"],
  ["before", "2026년에 이미 신청했어요 · 2023년 1월 ~ 2025년 7월 10일 폐업", 4e6, "정산 예상 최대 400만원 · 전용 1평당 20만원"],
  ["no", "폐업이 아니라 이전이에요", 0, "지원금 없이 계산해요"],
];

const Arrow = () => <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>;

export default function V9Calc({ initial }: { initial?: Kind }) {
  const [kind, setKindRaw] = useState<Kind>(initial ?? "store");
  const [type, setType] = useState(TYPES[initial ?? "store"][0][0]);
  const [py, setPy] = useState(initial === "home" ? 25 : 20);
  const [pyText, setPyText] = useState(String(initial === "home" ? 25 : 20));
  const [unit, setUnit] = useState<"py" | "m2">("py");
  const [q, setQ] = useState<Partial<Record<PriceKey, number>>>({});
  const [ev, setEv] = useState(false);
  const [noLift, setNoLift] = useState(false);
  const [when, setWhen] = useState<When>("notyet");
  const [step, setStep] = useState(initial ? 1 : 0);
  const [lead, setLead] = useState(false);
  const [toast, setToast] = useState("");

  const setKind = (k: Kind) => { setKindRaw(k); setNoLift(false); setType(TYPES[k][0][0]); setQ({}); const v = k === "store" ? 20 : 25; setPy(v); setPyText(String(v)); setUnit("py"); setLead(false); };
  const addKeys = kind === "home" ? (type === "apartment" ? ADDS.apartment : []) : ADDS[type] ?? [];
  const flow = useMemo(() => {
    const f = ["kind", "type"];
    if (kind === "store" || (kind === "home" && type === "apartment")) f.push("size");
    if (addKeys.length) f.push("adds");
    if (kind === "store") f.push("close");
    f.push("result");
    return f;
  }, [kind, type, addKeys.length]);
  const cur = flow[Math.min(step, flow.length - 1)];

  const input: QuoteInput = useMemo(() => {
    const storePartial = type === "storePart";
    const isStore = kind === "store" || storePartial;
    return {
      kind: isStore ? "store" : "home",
      storeType: storePartial ? "partial" : kind === "store" ? (type as "store" | "food" | "office") : "store",
      storePy: kind === "store" ? py : 0,
      storeAdds: isStore ? q : {},
      closing: kind === "store" && (when === "after" || when === "before" || when === "planned"),
      closingWhen: when === "no" || when === "notyet" ? "old" : when,
      homeType: type === "homePart" ? "partial" : kind === "home" ? (type as "apartment" | "oneroom" | "officetel") : "apartment",
      homePy: kind === "home" ? py : 0,
      homeAdds: isStore ? {} : q,
      elevator: ev,
    };
  }, [kind, type, py, q, when, ev]);
  const r = useMemo(() => calcQuote(input), [input]);
  const summary = r.ready ? quoteSummary(input, r) + (noLift ? "\n- 엘리베이터 없는 2층 이상 · 사다리차 필요 여부 확인 요청" : "") : "";

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 2400); return () => clearTimeout(t); }, [toast]);
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } document.getElementById("calc-top")?.scrollIntoView({ block: "start" }); }, [step]);

  const next = () => setStep((s) => Math.min(s + 1, flow.length - 1));
  const goto = (s: number) => setStep(s);
  const onPy = (v: string) => { setPyText(v); const n = parseFloat(v.replace(/[^0-9.]/g, "")); if (Number.isFinite(n) && n > 0) setPy(Math.min(unit === "py" ? n : n / 3.3058, 500)); };
  const chips: [string, number][] = [];
  if (step > 0) chips.push([KIND_LABEL[kind], 0]);
  if (step > 1) chips.push([(TYPES[kind].find((t) => t[0] === type) ?? ["", ""])[1].replace(/ · /g, "·"), 1]);
  const ix = (n: string) => flow.indexOf(n);
  if (ix("size") >= 0 && step > ix("size")) chips.push([`${+py.toFixed(1)}평`, ix("size")]);
  if (ix("adds") >= 0 && step > ix("adds")) { const n = Object.values(q).filter((v) => (v ?? 0) > 0).length; chips.push([n ? `추가 ${n}개` : "추가 없음", ix("adds")]); }
  if (ix("close") >= 0 && step > ix("close")) chips.push([((WHEN.find((w) => w[0] === when) ?? ["", ""])[1] as string).split(" · ")[0].replace(" (지원금 아직 신청 안 함)", ""), ix("close")]);
  const showTotal = cur !== "kind" && cur !== "type" && r.ready;
  const cap = (WHEN.find((w) => w[0] === when) ?? [0, 0, 0])[2] as number;
  const hasGuard = r.lines.some((l) => l.key === "guard");
  const guardText = hasGuard ? (kind === "home" || type === "homePart" ? "엘리베이터·복도 보양" : "출입구·공용부 보양") : type === "oneroom" ? "" : `공용부 보양은 빠져 있어요 (필요하면 ${manwon(P.guard.price)})`;
  const inc = [...(kind === "store" ? ["집기·칸막이·천장·바닥 철거", "폐기물 반출·처리"] : type === "apartment" ? ["집 안 마감 철거", `폐기물 1톤 ${Math.max(1, Math.ceil(py / 17))}대 (양 보고 확정)`] : ["고르신 항목 철거", "폐기물 처리"]), guardText].filter(Boolean);

  async function copy() {
    try { await navigator.clipboard.writeText(`${summary}\n(홈페이지 계산기 · 단가표 ${PRICE_SHEET_DATE} 기준)`); setToast("견적 내용을 복사했어요. 카톡 대화창에 붙여 넣으세요."); }
    catch { setToast("복사가 안 되면 화면을 캡처해서 보내 주세요."); }
  }

  return (
    <>
      <div className="wiz-top" id="calc-top">
        <button type="button" className="back" onClick={() => setStep(Math.max(0, step - 1))} style={{ visibility: step ? "visible" : "hidden" }}>‹ 이전</button>
        <div className="bar2"><i style={{ width: `${((step + 1) / flow.length) * 100}%` }} /></div>
        <span style={{ fontSize: 13, color: "var(--muted)" }}>{step + 1} / {flow.length}</span>
      </div>
      {chips.length > 0 && <div className="picked">{chips.map(([t, s]) => <button type="button" key={t + s} onClick={() => goto(s)} aria-label={`${t} 수정`}>{t}</button>)}</div>}

      {cur === "kind" && <div>
        <h1 className="q">어떤 철거가 필요하세요?</h1><p className="q-sub">고르면 바로 다음으로 넘어가요. 연락처는 묻지 않아요.</p>
        <div className="opts">
          {([["store", "가게를 비워요", "폐업·이전 원상복구"], ["home", "집을 비워요", "인테리어 전 전체 철거"], ["part", "일부만 뜯어요", "욕실·주방·바닥·칸막이 등"]] as const).map(([k, b, s]) =>
            <button key={k} type="button" className="opt" aria-pressed={kind === k} onClick={() => { setKind(k); setStep(1); }}><b>{b}</b><small>{s}</small><Arrow /></button>)}
        </div>
      </div>}

      {cur === "type" && <div>
        <h1 className="q">{kind === "store" ? "어떤 가게인가요?" : kind === "home" ? "어떤 집인가요?" : "어디를 뜯나요?"}</h1>
        <p className="q-sub">{kind === "part" ? "집인지 가게인지에 따라 고를 항목이 달라져요." : "공간에 따라 단가가 달라요."}</p>
        <div className="opts">{TYPES[kind].map(([k, b, s]) => <button key={k} type="button" className="opt" aria-pressed={type === k} onClick={() => { setType(k); setQ({}); setStep(2); }}><b>{b}</b><small>{s}</small><Arrow /></button>)}</div>
        {kind === "store" && <details className="help"><summary>우리 가게는 어디에 가까울까요?</summary><p>주방과 덕트·후드가 있으면 음식점, 칸막이·천장·바닥재 위주면 사무실, 그 밖의 매장은 첫 번째를 고르세요. 애매하면 사진으로 상담하시면 맞춰 드려요.</p></details>}
      </div>}

      {cur === "size" && <div>
        <h1 className="q">{kind === "store" ? "가게 크기가 어느 정도예요?" : "몇 평 정도예요?"}</h1>
        <p className="q-sub">대략이면 충분해요. 정확한 금액은 현장 확인 뒤 견적서로 드려요.</p>
        <div className="sizes">{SIZES[kind === "store" ? "store" : "home"].map(([v, b, s]) => <button key={v} type="button" className="size" aria-pressed={py === v} onClick={() => { setPy(v); setPyText(String(unit === "py" ? v : +(v * 3.3058).toFixed(1))); }}>{b}{s && <small>{s}</small>}</button>)}</div>
        <div className="exact">
          <label htmlFor="py">정확히 알면 넣어 주세요</label>
          <div className="exact-row">
            <input id="py" inputMode="decimal" value={pyText} onChange={(e) => onPy(e.target.value)} aria-describedby="conv" />
            <div className="unit" role="group" aria-label="단위">
              <button type="button" aria-pressed={unit === "py"} onClick={() => { setUnit("py"); setPyText(String(+py.toFixed(1))); }}>평</button>
              <button type="button" aria-pressed={unit === "m2"} onClick={() => { setUnit("m2"); setPyText(String(+(py * 3.3058).toFixed(1))); }}>㎡</button>
            </div>
          </div>
          <p className="conv" id="conv">{unit === "py" ? `약 ${(py * 3.3058).toFixed(1)}㎡` : `약 ${py.toFixed(1)}평`}</p>
        </div>
        <details className="help"><summary>{kind === "store" ? "전용 면적이 뭐예요?" : "평수를 잘 모르겠어요"}</summary><p>{kind === "store" ? "벽 안쪽, 가게에서 실제로 쓰는 면적이에요. 임대차 계약서나 건축물대장에 ㎡로 적혀 있는 경우가 많아요. ㎡를 누르고 그대로 넣으시면 평으로 바꿔 계산해요. 폐업 지원금도 이 면적으로 계산돼요." : "관리비 고지서나 부동산 계약서에 적힌 면적을 보셔도 돼요. ㎡로 적혀 있으면 ㎡를 누르고 그대로 넣으세요. 조금 달라도 괜찮아요. 현장 확인 뒤 견적서로 확정해요."}</p></details>
        <button type="button" className="btn dark next" onClick={next}>다음</button>
      </div>}

      {cur === "adds" && <div>
        <h1 className="q">{kind === "part" ? "무엇을 뜯을까요?" : "같이 철거할 게 있나요?"}</h1>
        <p className="q-sub">{kind === "part" ? "개수나 길이를 넣어 주세요. 하나 이상 고르면 다음으로 갈 수 있어요." : "없으면 그냥 다음을 누르세요."}</p>
        <div className="adds">{addKeys.map((k) => (
          <div className="add" key={k}>
            <span>{P[k].name}<small>{priceText(k)}</small>{P[k].note && <em>{P[k].note}</em>}</span>
            <span className="qty">
              <button type="button" aria-label={`${P[k].name} 줄이기`} onClick={() => setQ({ ...q, [k]: Math.max(0, (q[k] ?? 0) - 1) })}>−</button>
              <b className={q[k] ? "on" : ""}>{q[k] ?? 0}</b>
              <button type="button" aria-label={`${P[k].name} 늘리기`} onClick={() => setQ({ ...q, [k]: Math.min(99, (q[k] ?? 0) + 1) })}>+</button>
            </span>
          </div>))}
        </div>
        {type !== "oneroom" && type !== "officetel" && <label className="toggle"><input type="checkbox" checked={ev} onChange={(e) => setEv(e.target.checked)} /> {kind === "home" || type === "homePart" ? "엘리베이터·복도 보양이 필요해요" : "출입구·복도 등 공용부 보양이 필요해요"} <small style={{ color: "var(--muted)", fontWeight: 500, marginLeft: "auto" }}>{manwon(P.guard.price)}</small></label>}
        <button type="button" className="btn dark next" onClick={next} disabled={kind === "part" && !r.ready}>{kind === "part" && !r.ready ? "항목을 하나 골라 주세요" : "다음"}</button>
      </div>}

      {cur === "close" && <div>
        <h1 className="q">폐업하면서 철거하시나요?</h1>
        <p className="q-sub">2026년 점포철거비 지원 신규 접수는 10월 21일에 마감됐어요. 이미 신청하신 분만 정산 금액을 같이 계산해 드려요.</p>
        <div className="opts">{WHEN.map(([k, b, , d]) => <button key={k} type="button" className="opt" aria-pressed={when === k} onClick={() => { setWhen(k); setStep(ix("close") + 1); }}><b>{b}</b><small>{d}</small><Arrow /></button>)}</div>
        <a className="link" href="/demolition-support">지원 기준 자세히 →</a>
      </div>}

      {cur === "result" && r.ready && <div>
        <h1 className="q">예상 금액이에요</h1>
        <p className="q-sub">단가표 {PRICE_SHEET_DATE} 기준 · 사진·현장 확인 뒤 견적서로 확정해요.</p>
        <div className="res-big">
          <small>{r.subsidy ? "지원금 빼고 실제 부담 예상 (부가세 포함)" : "예상 합계 (부가세 별도)"}</small>
          <div className="n">{won(r.subsidy ? r.pay : r.supply)}</div>
          {r.subsidy
            ? <><div className="res-sub"><div><small>철거비 합계 (부가세 포함)</small><b>{won(r.total)}</b></div><div><small>폐업 지원금 예상</small><b>−{won(r.subsidy)}</b></div></div><p>지원금은 {+py.toFixed(1)}평 × 20만원{r.subsidy < Math.min(py * 2e5, cap) ? "이지만 부가세를 뺀 철거비까지만 나와서" : py * 2e5 > cap ? "이지만 한도가 있어서" : " 기준으로"} {won(r.subsidy)}이에요. 실제 지급액은 공단 심사로 정해져요.</p><p className="sub-note">철거비는 먼저 내시고, 공사 뒤 공사내역서·세금계산서·이체 증빙·전후 사진으로 정산하면 지원금이 나와요. 이미 신청하신 분 기준이에요.</p></>
            : <><p>첫 거래 특가 10% 할인 적용 · 부가세 포함하면 {won(r.total)}</p>{kind === "store" && when === "notyet" && <p className="sub-note">2026년 점포철거비 지원 신규 접수는 10월 21일에 마감돼서 지원금은 빼고 계산했어요. 다음 공고가 나오면 상담 때 알려 드려요.</p>}</>}
        </div>
        <div className="paper rq">
          <div className="ph"><b><Mark />다다철거 예상 견적서</b><small>{new Date().toLocaleDateString("ko-KR")}</small></div>
          {r.lines.map((l) => <div className="rl" key={l.key + l.label}><span>{l.label}</span><b>{won(l.amount)}</b><small>{l.detail}</small></div>)}
          <div className="qsum" style={{ color: "#5b645a", fontWeight: 600 }}><span>항목 합계</span><span style={{ fontSize: 15 }}>{won(r.gross)}</span></div>
          <div className="qsum sub" style={{ paddingTop: 4 }}><span>첫 거래 특가 10% 할인<small style={{ display: "block", fontSize: 11, fontWeight: 500 }}>만원 미만 정리 포함</small></span><span style={{ fontSize: 15 }}>−{won(r.discount)}</span></div>
          <div className="qsum"><span>합계 (부가세 별도)</span><span>{won(r.supply)}</span></div>
          <div className="qsum" style={{ color: "#5b645a", fontWeight: 600, paddingTop: 4 }}><span>부가세 10%</span><span style={{ fontSize: 15 }}>{won(r.vat)}</span></div>
          <div className="qsum" style={{ color: "#5b645a", fontWeight: 600, paddingTop: 4 }}><span>부가세 포함</span><span style={{ fontSize: 15 }}>{won(r.total)}</span></div>
          {r.subsidy > 0 && <><div className="qsum sub"><span>폐업 지원금 예상</span><span style={{ fontSize: 16 }}>−{won(r.subsidy)}</span></div><div className="qsum"><span>실제 부담 예상</span><span>{won(r.pay)}</span></div></>}
          <div className="stamp"><span>단가표 {PRICE_SHEET_DATE} 기준 예상 금액</span><span>확정 견적서는 현장 확인 뒤</span></div>
        </div>
        <label className="toggle" style={{ marginTop: 16 }}><input type="checkbox" checked={noLift} onChange={(e) => setNoLift(e.target.checked)} /> 엘리베이터 없는 2층 이상이에요</label>
        {noLift && <p className="hint">사다리차가 필요하면 다다철거가 불러요. 필요한지와 비용은 층수를 보고 견적서에서 알려 드려요.</p>}
        <div className="inout">
          <div className="card"><h3>이 금액에 들어간 것</h3><ul>{inc.map((x) => <li key={x}>{x}</li>)}</ul></div>
          <div className="card"><h3>따로 협의·준비</h3><ul>{r.notes.filter((n) => !n.includes("들어 있")).map((n) => <li key={n}>{n}</li>)}</ul></div>
        </div>
        <div className="card blk"><h3>다음은 이렇게 돼요</h3><ol className="nexts"><li>아래에서 상담 신청을 보내거나 카톡으로 사진을 보내 주세요.</li><li>필요하면 현장을 보고 범위를 확정해요.</li><li>항목별 견적서와 휴대폰 계약서 링크를 보내 드려요. 본인 확인 뒤 서명하면 일정이 잡혀요.</li></ol></div>
        <div className="res-act">
          {!lead && <button type="button" className="btn dark" onClick={() => setLead(true)}>이 견적으로 상담 신청</button>}
          {lead && <LeadForm input={input} result={r} summary={summary} />}
          <a className="btn kakao" href={SITE.kakaoUrl} target="_blank" rel="noopener noreferrer">카톡으로 사진 보내고 상담</a>
          <button type="button" className="btn line" onClick={copy}>견적 내용 복사해 두기</button>
          <button type="button" className="btn" onClick={() => { setKind(kind); setStep(0); }}>처음부터 다시</button>
        </div>
        <p className="hint">상담 신청은 다다철거 대표에게 바로 알림이 가요. 연락처는 상담에만 써요.</p>
      </div>}

      {showTotal && cur !== "result" && <div className="v9 bottom v9-calcbar" aria-live="polite"><div className="b-calc"><div><small>지금까지 예상 (부가세 별도)</small><b>{won(r.supply)}</b></div><button type="button" className="btn kakao" onClick={() => setStep(flow.length - 1)}>결과 보기</button></div></div>}
      <div className={`toast${toast ? " show" : ""}`} role="status" aria-live="polite">{toast}</div>
    </>
  );
}
