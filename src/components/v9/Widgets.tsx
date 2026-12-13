"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { P, type PriceKey, calcQuote, won, FIRST_DEAL_RATE, type QuoteInput } from "@/lib/pricing";
import { fieldVideos } from "@/lib/field-videos";
import Mark, { Check } from "./Mark";

/* 철거 전후 비교 슬라이더 */
export function Compare({ before, after, altBefore, altAfter, caption, framed = false }: { before: string; after: string; altBefore: string; altAfter: string; caption: React.ReactNode; framed?: boolean }) {
  const [x, setX] = useState<number | null>(null);
  return (
    <div className={`cmp${x === null ? " hint" : ""}${framed ? " framed" : ""}`} style={x === null ? undefined : ({ "--x": `${x}%` } as React.CSSProperties)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={before} alt={altBefore} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="af" src={after} alt={altAfter} />
      <span className="line" />
      <span className="knob" aria-hidden="true"><svg width="22" height="22" viewBox="0 0 24 24"><path d="M9 7l-5 5 5 5M15 7l5 5-5 5" fill="none" stroke="#1f3329" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
      <span className="tag l">철거 전</span><span className="tag r">철거 후</span>
      <span className="cap">{caption}</span>
      <input type="range" min={0} max={100} defaultValue={50} aria-label="철거 전후 비교, 밀어서 보기" onInput={(e) => setX(Number((e.target as HTMLInputElement).value))} />
    </div>
  );
}

import { priceText } from "./priceText";

/* 단가 한눈에 */
const BOARD: Record<string, [PriceKey, string][]> = {
  store: [["storeFull", "폐기물 포함"], ["food", "덕트·후드 포함"], ["office", "칸막이·천장·바닥재"], ["sign", "1층, 스카이차 불필요"]],
  home: [["aptFull", "폐기물 별도"], ["orFull", "폐기물 포함"], ["otFull", "폐기물 포함"], ["waste1", "아파트는 17평당 1대꼴"]],
  part: [["bath", "폐기물 포함"], ["wp1", "1.5평 기준"], ["maru", ""], ["expLiving", "1500×4000 미만"]],
};
export function PriceBoard() {
  const [t, setT] = useState<"store" | "home" | "part">("store");
  return (
    <>
      <div className="tabs" role="tablist" aria-label="단가 종류">
        {([["store", "가게"], ["home", "집 전체"], ["part", "부분"]] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={t === k} onClick={() => setT(k)}>{l}</button>)}
      </div>
      <div className="card board" role="tabpanel">
        {BOARD[t].map(([k, tag]) => {
          const x = tag || P[k].note || "";
          const inc = x.includes("포함");
          return <div className="row" key={k}><b>{P[k].name}</b><strong>{priceText(k)}</strong><span className="meta">{x && <span className={`tagx${inc ? " inc" : ""}`}>{inc && <Check />}{x}</span>}</span></div>;
        })}
      </div>
    </>
  );
}

/* 실제 현장 사진 넘기기 */
export function Rail({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const n = Array.isArray(children) ? children.length : 1;
  const step = (d: number) => {
    const el = ref.current;
    const first = el?.firstElementChild as HTMLElement | null;
    if (el && first) el.scrollBy({ left: d * (first.getBoundingClientRect().width + 12), behavior: "smooth" });
  };
  return (
    <>
      <div className="rail" ref={ref} tabIndex={0} aria-label="실제 현장 사진, 옆으로 넘겨 보기"
        onScroll={(e) => { const el = e.currentTarget; const first = el.firstElementChild as HTMLElement | null; if (first) setI(Math.round(el.scrollLeft / (first.getBoundingClientRect().width + 12))); }}
        onKeyDown={(e) => { if (e.key === "ArrowRight") step(1); if (e.key === "ArrowLeft") step(-1); }}>
        {children}
      </div>
      <div className="rail-nav">
        <button type="button" aria-label="이전 사진" onClick={() => step(-1)}>‹</button>
        <button type="button" aria-label="다음 사진" onClick={() => step(1)}>›</button>
        <span className="dots" aria-hidden="true">{Array.from({ length: n }, (_, j) => <i key={j} className={j === Math.min(i, n - 1) ? "on" : ""} />)}</span>
      </div>
    </>
  );
}

/* 견적서 읽는 법: 계산기와 같은 식으로 만든 아파트 25평 예시 */
const WHY: Record<string, string> = {
  aptFull: "평당 단가 × 평수예요. 바닥재·도배·주방·수납·문처럼 집 안 마감을 걷어내는 비용이에요. 폐기물은 여기 들어 있지 않아요.",
  waste1: "철거하면서 나온 폐기물을 차에 실어 처리하는 비용이에요. 평수에 맞춰 대수를 먼저 잡고(17평당 1톤 1대꼴), 실제 양을 보고 확정해요.",
  entry: "팀이 출동해서 준비하는 비용 14만원이에요. 견적이 60만원 이상이면 받지 않아서 이 집은 0원이에요.",
};
export function PaperExample() {
  const input: QuoteInput = { kind: "home", storeType: "store", storePy: 0, storeAdds: {}, closing: false, closingWhen: "planned", homeType: "apartment", homePy: 25, homeAdds: {}, elevator: false };
  const r = calcQuote(input);
  const rate10 = Math.round(r.gross * FIRST_DEAL_RATE);
  const cut = r.discount - rate10;
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="paper">
      <div className="ph"><b><Mark />다다철거 견적서</b><small>예시 · 아파트 25평</small></div>
      {r.lines.map((l, i) => (
        <button type="button" className="qline" key={l.key} aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
          <i>{i + 1}</i><b>{l.label}</b><strong>{won(l.amount)}</strong><small>{l.detail}</small>
          {open === i && WHY[l.key] && <span className="ex">{WHY[l.key]}</span>}
        </button>
      ))}
      <div className="qsum" style={{ color: "#5b645a", fontWeight: 600 }}><span>항목 합계</span><span style={{ fontSize: 15 }}>{won(r.gross)}</span></div>
      <div className="qsum" style={{ color: "#2f6b4f", fontWeight: 600, paddingTop: 4 }}><span>첫 거래 특가 10% 할인</span><span style={{ fontSize: 15 }}>−{won(rate10)}</span></div>
      {cut > 0 && <div className="qsum" style={{ color: "#2f6b4f", fontWeight: 600, paddingTop: 4 }}><span>만원 미만 정리</span><span style={{ fontSize: 15 }}>−{won(cut)}</span></div>}
      <div className="qsum"><span>합계 (부가세 별도)</span><span>{won(r.supply)}</span></div>
      <div className="qsum" style={{ color: "#5b645a", fontWeight: 600, paddingTop: 4 }}><span>부가세 포함</span><span style={{ fontSize: 15 }}>{won(r.total)}</span></div>
      <p style={{ fontSize: 12, color: "#5b645a", marginTop: 10 }}>홈페이지 계산기와 같은 식으로 만든 예시예요. 실제 견적은 현장에 따라 달라져요.</p>
    </div>
  );
}

/* 현장 일지 예시 휴대폰 */
export function PhoneLog() {
  const [t, setT] = useState<"prog" | "photo" | "doc">("prog");
  return (
    <div className="phone"><div className="screen">
      <div className="phhead"><Mark />다다철거 현장 일지<small>예시</small></div>
      <div className="stabs" role="tablist" aria-label="현장 일지 보기">
        {([["prog", "진행"], ["photo", "사진"], ["doc", "서류"]] as const).map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={t === k} onClick={() => setT(k)}>{l}</button>)}
      </div>
      {t === "prog" && <>
        <div className="st"><b>철거 진행 중</b><span>2일차 · 완료 예정 D-1</span></div><div className="prog"><i /></div>
        <div className="chips"><span className="d">보양</span><span className="d">거실 마루</span><span className="n">주방</span><span>폐기물 반출</span><span>정리</span></div>
        <ul className="tl"><li><time>08:40</time>팀 도착 · 보양 시작</li><li><time>09:30</time>거실 마루 철거 시작</li><li><time>12:10</time>주방 철거 시작</li><li><time>15:20</time>거실 철거 완료 · 사진 2장</li></ul>
      </>}
      {t === "photo" && <>
        <div className="st"><b>위치별 사진</b><span>거실</span></div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div className="mini"><img src="/demolition-support/img/living-before.jpg" alt="거실 철거 전" /><img src="/demolition-support/img/living-after.jpg" alt="거실 철거 후" /></div>
        <div className="chips"><span className="d">거실</span><span>현관</span><span>욕실</span></div>
      </>}
      {t === "doc" && <>
        <div className="st"><b>서류</b><span>마무리 후</span></div>
        <div className="cert"><h4>공사 완료 확인서</h4><dl><dt>공사</dt><dd>아파트 내부 전체 철거</dd><dt>범위</dt><dd>계약서 기준 전체</dd><dt>폐기물</dt><dd>반출·처리 완료</dd><dt>사진</dt><dd>위치별 전·후</dd></dl></div>
        <div className="chips"><span>서명한 계약서</span><span>견적서</span></div>
      </>}
      <p style={{ fontSize: 11, color: "#5b645a", margin: 0 }}>예시 화면</p>
    </div></div>
  );
}

/* 철거 전 준비물 체크 (이 기기에만 저장) */
const PREP = [
  ["관리사무소에 공사 신고", "아파트·오피스텔은 공사 기간과 내용을 미리 알려야 해요."],
  ["입주민 동의서", "단지마다 기준이 달라요. 관리사무소에 먼저 물어보세요."],
  ["엘리베이터 사용 일정", "반출하는 날 엘리베이터를 쓸 수 있는지 확인해 주세요."],
  ["몇 층인지 알려 주기", "엘리베이터가 없으면 층수를 보고 사다리차를 저희가 불러요."],
  ["남길 것 표시", "지킬 마감·설비·가구를 사진으로 알려 주시면 철거 범위에서 빼요."],
  ["귀중품과 짐 정리", "철거 범위 안의 짐은 미리 옮겨 주세요."],
];
const prepListeners = new Set<() => void>();
const readPrep = () => { try { return localStorage.getItem("dada-prep") || "{}"; } catch { return "{}"; } };
const subscribePrep = (cb: () => void) => { prepListeners.add(cb); return () => { prepListeners.delete(cb); }; };
export function Prep() {
  const raw = useSyncExternalStore(subscribePrep, readPrep, () => "{}");
  let on: Record<number, boolean> = {};
  try { on = JSON.parse(raw); } catch { /* 깨진 값 */ }
  const setOn = (next: Record<number, boolean>) => { try { localStorage.setItem("dada-prep", JSON.stringify(next)); } catch { /* 저장 안 됨 */ } prepListeners.forEach((f) => f()); };
  const n = PREP.filter((_, i) => on[i]).length;
  return (
    <>
      <ul className="prep">
        {PREP.map(([b, s], i) => (
          <li key={b}><label className="card"><input type="checkbox" checked={!!on[i]} onChange={(e) => setOn({ ...on, [i]: e.target.checked })} /><b>{b}</b><span>{s}</span></label></li>
        ))}
      </ul>
      <p className="prep-count" aria-live="polite">{n === PREP.length ? "다 챙기셨어요. 이제 사진만 보내 주시면 돼요." : `${n} / ${PREP.length} 챙김`}</p>
    </>
  );
}

/* 현장 영상 (다다철거 YouTube 채널에서 실제 현장만 골라 둔 목록)
   - 영상은 모두 세로(쇼츠)라 세로 칸으로 보여 준다.
   - 미리보기 그림은 next/image(/_next/image, 같은 출처)로 받아 CSP img-src 'self'에 막히지 않게 한다.
     YouTube 쇼츠 hqdefault는 4:3 그림 가운데에 세로 화면이 있어, 세로 칸에 꽉 채우면 실제 화면만 남는다.
   - 누르면 그 자리에서 개인정보 보호 강화 모드(youtube-nocookie)로 재생하고, 안 되면 YouTube 앱/사이트로 연다. */
export function Videos() {
  const [play, setPlay] = useState<string | null>(null);
  return (
    <div className="vgrid" role="list">
      {fieldVideos.map((v, i) => (
        <article className="vcard" key={v.id} role="listitem">
          <div className="vbox">
            {play === v.id
              ? <iframe src={`https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&playsinline=1&rel=0&hl=ko`} title={`다다철거 — ${v.title}`} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
              : <button type="button" className="vposter" onClick={() => setPlay(v.id)} aria-label={`${v.title} 영상 재생`}>
                  <Image src={`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`} alt="" fill sizes="(min-width: 900px) 260px, 62vw" style={{ objectFit: "cover" }} />
                  <span className="vshade" aria-hidden="true" />
                  <span className="vplay" aria-hidden="true">▶</span>
                  <span className="vtag" aria-hidden="true">현장 {String(i + 1).padStart(2, "0")}</span>
                </button>}
          </div>
          <div className="vtxt">
            <p className="cnum"><b>{String(i + 1).padStart(2, "0")}</b>{v.category}</p>
            <h3>{v.title}</h3>
            <p className="vdesc">{v.description}</p>
            <a className="link" href={`https://www.youtube.com/shorts/${v.id}`} target="_blank" rel="noopener noreferrer">YouTube에서 보기 ↗</a>
          </div>
        </article>
      ))}
    </div>
  );
}
