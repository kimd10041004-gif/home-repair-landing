import type { Metadata } from "next";
import Link from "next/link";
import { SERVICE_PERIOD, SITE } from "@/lib/constants";
import { PAY_ITEMS } from "@/lib/payItems";

export const metadata: Metadata = {
  title: "공사대금 결제",
  description: "다다철거 전자 계약서에 적힌 계약금·중도금·잔금을 신용카드나 카카오페이로 결제해요.",
  alternates: { canonical: "/pay" },
};

export default function PayPage() {
  return (
    <div className="v9 v9-page pay">
      <section className="page-h" data-en="PAYMENT"><div className="wrap narrow" data-en="PAYMENT">
        <p className="eyebrow">공사대금 결제</p>
        <h1>계약서 금액을<br /><em>카드로 결제</em>하세요</h1>
        <p className="lede">다다철거 전자 계약서에 적힌 계약금·중도금·잔금을 신용카드나 카카오페이로 결제해요. 결제할 단계를 고르세요.</p>
      </div></section>

      <section style={{ paddingTop: 8 }}><div className="wrap narrow">
        <ul className="pay-items">
          {PAY_ITEMS.map((it) => (
            <li key={it.kind} className="card">
              <div>
                <p className="pay-when">{it.when}</p>
                <h2>{it.name}</h2>
                <p>{it.desc}</p>
                <p className="pay-price">판매가격 <b>계약서에 적힌 {it.name.replace("철거 공사 ", "")} 금액</b> <small>(부가세는 계약서 기준)</small></p>
              </div>
              <Link className="btn brand sm" href={`/pay/checkout?kind=${it.kind}`}>구매하기</Link>
            </li>
          ))}
        </ul>

        <div className="pay-notes card">
          <p><b>서비스 제공 기간</b> {SERVICE_PERIOD}</p>
          <p><b>취소·환불</b> 공사가 끝나기 전에는 계약을 해제할 수 있고, 돌려드리는 금액은 전자 계약서의 계약 해제 조항에 따라 정해요. 카드 결제는 같은 카드로 취소해 드려요.</p>
          <p><b>아직 계약 전이라면</b> 먼저 <Link href="/calculator">철거비 계산</Link>이나 <Link href="/estimate">상담</Link>으로 견적을 받아 보세요. 문의 {SITE.phone}</p>
        </div>
      </div></section>
    </div>
  );
}
