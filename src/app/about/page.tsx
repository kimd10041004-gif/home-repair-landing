import type { Metadata } from "next";
import Link from "next/link";
import { SITE, getVisibleBusinessFields } from "@/lib/constants";
import "../dada.css";

export const metadata: Metadata = {
 title: "회사 소개",
 description: "다다철거 · 다다 종합시공의 철거 서비스, 작업 지역, 상담 방법과 등록 사업자 정보를 확인하세요.",
 alternates: { canonical: "/about" },
};

const works = [
 ["상가 · 사무실", "폐업·이전을 앞둔 식당, 카페, 사무실, 학원의 내부 철거와 원상복구."],
 ["주택 · 부분 철거", "아파트·빌라·오피스텔의 전체 철거, 욕실·주방·바닥·천장 부분 철거."],
 ["원상복구", "임대차 계약 조건과 인계 기준에 맞춘 복구 범위 협의와 작업."],
];
const steps = [
 ["사진 상담", "카카오톡으로 현장 사진, 지역, 희망 일정을 받아 범위를 먼저 봅니다."],
 ["견적과 계약", "범위·금액·일정·폐기물·보양 조건을 적은 계약서를 휴대폰으로 보내드립니다."],
 ["작업과 현장 일지", "작업 중에는 고객 전용 현장 일지 링크로 진행 상황과 사진을 공유합니다."],
];

export default function AboutPage() {
 const businessFields = getVisibleBusinessFields();
 return <div className="dada-home about-page">
  <section className="contact-hero section-pad">
   <div>
    <div className="eyebrow"><span className="orange-dot" /> ABOUT DADA</div>
    <h1>다다철거 ·<br /><span>다다 종합시공</span></h1>
    <p>철거할 부분과 남겨야 할 부분, 보양과 반출 조건을 먼저 정리하고 다음 공정이 시작될 수 있는 상태로 넘겨드립니다.</p>
    <div className="contact-hero-actions">
     <a className="primary-button" href={SITE.kakaoUrl} target="_blank" rel="noopener noreferrer">사진으로 상담하기 <span aria-hidden="true">↗</span></a>
     <a className="contact-phone" href={`tel:${SITE.phone}`}><span>전화 상담</span><strong>{SITE.phone}</strong></a>
    </div>
    <p className="contact-area">{SITE.serviceArea} · 서울·경기 외 지역 출장비 20만원</p>
   </div>
   <div className="photo-guide">
    <div className="eyebrow">하는 일</div>
    <ol>{works.map(([t, d], i) => <li key={t}><span>{String(i + 1).padStart(2, "0")}</span><div><strong>{t}</strong><p>{d}</p></div></li>)}</ol>
   </div>
  </section>

  <section className="about-steps section-pad" aria-labelledby="about-steps-title">
   <div className="eyebrow">HOW WE WORK</div>
   <h2 id="about-steps-title">상담부터 마무리까지,<br /><em>이렇게 진행합니다.</em></h2>
   <ol className="about-step-list">{steps.map(([t, d], i) => <li key={t}><span>{String(i + 1).padStart(2, "0")}</span><strong>{t}</strong><p>{d}</p></li>)}</ol>
   <div className="about-links">
    <Link href="/calculator">철거비 미리 계산하기 <span aria-hidden="true">→</span></Link>
    <Link href="/site/sample">현장 일지 예시 보기 <span aria-hidden="true">↗</span></Link>
    <Link href="/estimate">상담 준비 안내 <span aria-hidden="true">↗</span></Link>
   </div>
  </section>

  <section className="about-biz section-pad" aria-labelledby="about-biz-title">
   <div className="eyebrow">BUSINESS INFO</div>
   <h2 id="about-biz-title">사업자 정보</h2>
   <dl>{businessFields.map(field => <div key={field.label}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl>
  </section>
 </div>;
}
