import type { Metadata } from "next";
import Link from "next/link";
import { SITE, getVisibleBusinessFields } from "@/lib/constants";

export const metadata: Metadata = {
  title: "회사 소개",
  description: "다다철거의 일하는 기준, 다섯 가지 약속, 작업 지역과 등록 사업자 정보를 확인하세요.",
  alternates: { canonical: "/about" },
};

const STANDARDS = [
  ["비울 곳과 남길 곳을 먼저 나눠요", "철거 대상과 지킬 마감·설비를 함께 확인해요."],
  ["작업 공간 밖까지 살펴요", "출입구·복도·승강기, 차량 접근과 공용부 보양 범위를 먼저 봐요."],
  ["마무리 범위를 계약 전에 정해요", "폐기물 반출·처리와 정리 상태, 다음 공정을 위한 인계 상태를 미리 정해요."],
];
const PROMISES = [
  ["견적서에 적은 만큼만 받습니다", "작업 중에 범위가 바뀌면 손대기 전에 금액부터 말씀드리고, 동의하신 금액만 받아요."],
  ["계약서는 휴대폰으로, 서명하고 시작합니다", "범위·금액·일정·폐기물·보양 조건을 계약서에 적어 카톡 링크로 보내 드려요. 본인 확인 뒤 서명하시면 일정이 잡혀요."],
  ["엘리베이터와 복도 보양은 직접 합니다", "이웃 민원이 생기지 않게 반출 동선부터 덮고 시작해요."],
  ["다른 업체 견적서, 보내주셔도 됩니다", "같은 범위인지 항목별로 짚어 드리고, 빠진 항목이 있는 싼 견적은 솔직하게 말씀드려요."],
  ["폐업 지원금 서류, 같이 챙깁니다", "공단 정산에 필요한 공사내역서와 철거 전·후 사진을 정리해 드려요."],
];

export default function AboutPage() {
  const biz = getVisibleBusinessFields();
  return (
    <div className="v9 v9-page">
      <section className="page-h" data-en="ABOUT"><div className="wrap narrow" data-en="ABOUT">
        <h1>비울 곳과 남길 곳,<br />그 경계까지 보는 철거</h1>
        <p className="lede">다다철거는 서울·경기에서 가게 원상복구와 집 철거를 합니다. 다음 공정이 바로 들어올 수 있게 비우고, 남길 마감과 설비는 지킵니다.</p>
        <h2 className="h3" style={{ marginTop: 32 }}>일하는 기준</h2>
        <ol className="check5">{STANDARDS.map(([b, s], i) => <li className="card" key={b}><i>{i + 1}</i><b>{b}</b><span>{s}</span></li>)}</ol>
        <h2 className="h3" style={{ marginTop: 32 }}>다섯 가지 약속</h2>
        <div className="faq promises" style={{ marginTop: 8 }}>{PROMISES.map(([t, d]) => <details key={t}><summary>{t}</summary><p>{d}</p></details>)}</div>
        <h2 className="h3" style={{ marginTop: 32 }}>사업자 정보</h2>
        <dl className="card biz" style={{ marginTop: 12 }}>
          <div><dt>브랜드</dt><dd>{SITE.name}</dd></div>
          {biz.map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}
          <div><dt>작업 지역</dt><dd>서울·경기 (그 외 출장비 20만원)</dd></div>
        </dl>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 20 }}>
          <Link className="btn dark sm" href="/calculator">철거비 계산</Link>
          <Link className="btn line sm" href="/site/sample">현장 일지 예시</Link>
          <a className="btn line sm" href={SITE.blogUrl} target="_blank" rel="noopener noreferrer">네이버 블로그 ↗</a>
          <a className="btn line sm" href={SITE.instagramUrl} target="_blank" rel="noopener noreferrer">인스타그램 ↗</a>
          <a className="btn line sm" href={SITE.youtubeUrl} target="_blank" rel="noopener noreferrer">YouTube ↗</a>
        </div>
      </div></section>
    </div>
  );
}
