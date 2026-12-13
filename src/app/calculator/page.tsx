import type { Metadata } from "next";
import V9Calc from "@/components/v9/V9Calc";
import SubsidyCheck from "@/components/SubsidyCheck";
import { P, PRICE_SHEET_DATE, type PriceKey } from "@/lib/pricing";
import { priceText } from "@/components/v9/priceText";
import "../dada.css";
import "../dada-tools.css";

export const metadata: Metadata = {
  title: "철거비 계산기 · 폐업 지원금 같이 보기",
  description: "다다철거가 실제로 보내는 견적서와 같은 식으로 상가·아파트 철거비를 바로 계산합니다. 첫 거래 10% 할인, 폐업 점포철거 지원금(평당 20만원, 최대 600만원)까지 같이 보여드려요.",
  alternates: { canonical: "/calculator" },
};

const PRICE_GROUPS: { title: string; keys: PriceKey[] }[] = [
  { title: "기본 · 폐기물", keys: ["entry", "guard", "waste1", "waste25", "waste5"] },
  { title: "가게", keys: ["storeFull", "food", "office", "partition", "tex", "deco", "duct", "sign"] },
  { title: "집 전체", keys: ["aptFull", "orFull", "otFull"] },
  { title: "욕실 · 방수", keys: ["bath", "ubr", "wp1", "wp2", "ptrap"] },
  { title: "주방 · 수납 · 문", keys: ["sink", "fridgeCab", "island", "closet", "shoe", "midDoor", "door"] },
  { title: "바닥 · 확장", keys: ["maru", "baseboard", "paper", "entTile", "expLiving", "expRoom"] },
];

export default async function CalculatorPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const sp = await searchParams;
  const type = sp.type === "store" || sp.type === "home" || sp.type === "part" ? sp.type : undefined;
  return (
    <div className="v9 v9-page">
      <section className="page-h" data-en="ESTIMATE"><div className="wrap narrow" data-en="ESTIMATE">
        <h1>철거비 계산</h1>
        <p className="lede">다다철거가 실제로 보내는 견적서와 같은 식으로 계산해요. 연락처는 묻지 않아요.</p>
      </div></section>
      <section style={{ paddingTop: 16 }}><div className="wrap calc-wrap">
        <V9Calc initial={type} />
      </div></section>

      <section id="prices" style={{ paddingTop: 8 }}><div className="wrap narrow">
        <p className="eyebrow">전체 단가표</p>
        <h2 className="h2">계산에 쓰는 단가표 그대로</h2>
        <p className="lede">{PRICE_SHEET_DATE} 기준 · 부가세 별도 · 견적서·계약서와 같은 단가예요.</p>
        <div className="card ptable-wrap">
          {PRICE_GROUPS.map((g) => (
            <table key={g.title} className="ptable" style={{ margin: "8px 0 12px" }}>
              <thead><tr><th>{g.title}</th><th>단가</th></tr></thead>
              <tbody>{g.keys.map((k) => <tr key={k}><td>{P[k].name}{P[k].note && <small>{P[k].note}</small>}</td><td>{priceText(k)}</td></tr>)}</tbody>
            </table>
          ))}
        </div>
        <p className="hint">항목 합계에서 첫 거래 특가 10%를 빼고 만원 미만은 정리해요. 견적이 60만원 이상이면 기본 진입비는 받지 않아요. 서울·경기 외 지역은 출장비 20만원, 석면 자재가 나오면 따로 협의해요.</p>
      </div></section>

      <section id="check" style={{ paddingTop: 8 }}><div className="wrap narrow">
        <p className="eyebrow">폐업 지원금</p>
        <h2 className="h2">지원금 대상인지 1분 확인</h2>
        <p className="lede">점포철거비는 신청한 사람만 받아요. 평당 20만원, 2025년 7월 11일 이후 폐업이면 최대 600만원까지. 부가세는 지원에서 빠져요. 2026년 신규 접수는 10월 21일에 마감됐어요.</p>
        <div className="dada-home" style={{ marginTop: 18, borderRadius: 16, overflow: "hidden" }}><SubsidyCheck /></div>
        <a className="link" href="/demolition-support">지원 제도 자세히 보기 →</a>
      </div></section>
    </div>
  );
}
