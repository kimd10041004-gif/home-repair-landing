import type { Metadata } from "next";
import QuoteCalculator from "@/components/QuoteCalculator";
import SubsidyCheck from "@/components/SubsidyCheck";
import { P, PRICE_SHEET_DATE, manwon, type PriceKey } from "@/lib/pricing";
import "../dada.css";
import "../dada-tools.css";

export const metadata: Metadata = {
  title: "철거비 계산기 · 폐업 지원금 같이 보기",
  description: "다다철거 단가표 그대로 상가·아파트 철거비를 바로 계산합니다. 폐업 점포철거 지원금(평당 20만원, 최대 600만원)을 빼면 실제 얼마인지도 같이 보여드려요.",
  alternates: { canonical: "/calculator" },
};

const PRICE_GROUPS: { title: string; keys: PriceKey[] }[] = [
  { title: "집 · 일괄", keys: ["aptFull", "orFull", "otFull"] },
  { title: "욕실 · 방수", keys: ["bath", "ubr", "wp1", "wp2", "ptrap"] },
  { title: "주방 · 수납 · 문", keys: ["sink", "fridgeCab", "island", "closet", "shoe", "midDoor", "door"] },
  { title: "바닥 · 확장", keys: ["maru", "paper", "entTile", "expLiving", "expRoom"] },
  { title: "상가", keys: ["storeFull", "food", "office", "partition", "tex", "deco", "duct", "sign"] },
  { title: "기본 · 폐기물", keys: ["entry", "guard", "waste1", "waste25", "waste5"] },
];

export default async function CalculatorPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const sp = await searchParams;
  const type = sp.type === "store" || sp.type === "home" ? sp.type : undefined;

  return (
    <div className="dada-home tools-page">
      <section className="tools-hero section-pad">
        <div className="eyebrow"><span className="orange-dot" /> DEMOLITION COST</div>
        <h1>철거비,<br /><em>먼저 계산해 보세요.</em></h1>
        <p>다다철거가 실제로 받는 단가표 그대로 계산합니다.<br />연락처는 묻지 않아요.</p>
      </section>

      <section className="tools-body section-pad" aria-label="철거비 계산기">
        <QuoteCalculator initialKind={type} />
      </section>

      <section id="check" className="tools-check section-pad" aria-labelledby="check-title">
        <div className="tools-check-intro">
          <div className="eyebrow">CLOSING SUPPORT</div>
          <h2 id="check-title">폐업 지원금,<br /><em>대상인지 1분 확인.</em></h2>
          <p>점포철거비는 신청한 사람만 받습니다. 가만히 있으면 자동으로 나오지 않아요.</p>
          <p>평당 20만원, 2025년 7월 11일 이후 폐업이면 최대 600만원까지. 부가세는 지원에서 빠집니다.</p>
          <a className="text-link" href="/demolition-support">지원 제도 자세히 보기 <span aria-hidden="true">↗</span></a>
        </div>
        <SubsidyCheck />
      </section>

      <section className="tools-prices section-pad" aria-labelledby="prices-title">
        <div className="eyebrow">PRICE SHEET</div>
        <h2 id="prices-title">계산에 쓰는<br /><em>단가표 그대로.</em></h2>
        {PRICE_GROUPS.map((g) => (
          <table key={g.title} className="price-table">
            <caption>{g.title}</caption>
            <tbody>
              {g.keys.map((k) => <tr key={k}><th scope="row">{P[k].name}</th><td>{manwon(P[k].price)} / {P[k].unit}</td><td>{P[k].note ?? ""}</td></tr>)}
            </tbody>
          </table>
        ))}
        <p className="price-foot">{PRICE_SHEET_DATE} 기준 · 모든 금액 부가세 별도 · 서울·경기 외 지역 출장비 20만원 · 석면 자재가 나오면 별도 협의</p>
      </section>
    </div>
  );
}
