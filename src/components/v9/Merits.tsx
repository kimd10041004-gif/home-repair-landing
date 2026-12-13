import type { ReactNode } from "react";
import { calcQuote, FIRST_DEAL_RATE, type QuoteInput } from "@/lib/pricing";

/* 다다를 고르면 받는 이점(실제로 있는 것만). 개인 고객(홈)과 업체(/partners)가 같은 틀을 쓴다. */
export type Merit = { k: string; b: string; s: string };

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

/** 32평 아파트 전체 철거(엘리베이터 있음) — 홈페이지 계산기와 같은 계산. */
export function aptExample() {
  const q: QuoteInput = {
    kind: "home", storeType: "store", storePy: 0, storeAdds: {}, closing: false, closingWhen: "planned",
    homeType: "apartment", homePy: 32, homeAdds: {}, elevator: true,
  };
  return calcQuote(q);
}

export default function Merits({ eyebrow, title, lede, items, exampleTitle, exampleNote }: {
  eyebrow: string; title: ReactNode; lede: string; items: Merit[]; exampleTitle: string; exampleNote: string;
}) {
  const r = aptExample();
  const rate10 = Math.round(r.gross * FIRST_DEAL_RATE);
  const cut = r.discount - rate10;
  return (
    <section className="merits"><div className="wrap">
      <p className="eyebrow">{eyebrow}</p>
      <h2 className="h2">{title}</h2>
      <p className="lede">{lede}</p>
      <div className="mgrid">
        <ul className="mlist">
          {items.map((m) => (
            <li key={m.b} className="card"><i>{m.k}</i><b>{m.b}</b><span>{m.s}</span></li>
          ))}
        </ul>
        <div className="mex card" aria-label={exampleTitle}>
          <p className="mex-t">{exampleTitle}</p>
          <dl>
            <div><dt>항목 합계</dt><dd>{won(r.gross)}</dd></div>
            <div><dt>기본 진입비</dt><dd>0원 <small>60만원 이상이라 면제</small></dd></div>
            <div className="minus"><dt>10% 할인</dt><dd>−{won(rate10)}</dd></div>
            {cut > 0 && <div className="minus"><dt>만원 미만 정리</dt><dd>−{won(cut)}</dd></div>}
            <div className="sub"><dt>공사금액 <small>부가세 별도</small></dt><dd>{won(r.supply)}</dd></div>
            <div><dt>부가세 10%</dt><dd>{won(r.vat)}</dd></div>
            <div className="tot"><dt>합계</dt><dd>{won(r.total)}</dd></div>
          </dl>
          <p className="mex-n">{exampleNote}</p>
        </div>
      </div>
    </div></section>
  );
}
