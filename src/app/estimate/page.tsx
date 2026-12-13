import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/constants";
import EstimateChat from "@/components/EstimateChat";

export const metadata: Metadata = {
  title: "상담하기",
  description: "다다철거 상담은 전화나 카카오톡 채널로 사진을 보내 주세요. 철거비 계산 뒤 바로 상담을 신청할 수도 있어요.",
  alternates: { canonical: "/estimate" },
};

const FAQ = [
  ["어느 지역까지 오나요?", "서울·경기 전 지역에 가요. 그 밖의 지역은 출장비 20만원이 더해져요."],
  ["사진만 보고 견적을 받을 수 있나요?", "네, 사진으로 예상 금액을 먼저 알려드려요. 면적, 구조·설비 상태, 반출 조건, 폐기물 양에 따라 현장 확인 뒤 확정할 수 있어요."],
  ["폐기물 처리도 포함인가요?", "가게 원상복구, 욕실 전체, 원룸·오피스텔은 포함이에요. 아파트 전체는 폐기물을 차 단위로 따로 계산해요."],
  ["중간에 범위가 바뀌면요?", "손대기 전에 바뀐 내용과 금액을 먼저 말씀드리고, 동의하신 금액만 받아요."],
  ["석면이 나오면요?", "석면 자재는 해체·처리 방법과 비용이 달라서 따로 협의해요."],
  ["계약은 어떻게 하나요?", "범위·금액·일정·폐기물·보양 조건을 적은 계약서를 카톡 링크로 보내 드려요. 휴대폰으로 본인 확인 뒤 서명하시면 돼요."],
];

export default function EstimatePage() {
  return (
    <div className="v9 v9-page">
      <section className="page-h" data-en="CONTACT"><div className="wrap narrow" data-en="CONTACT">
        <h1>상담하기</h1>
        <p className="lede">사진 몇 장과 지역, 희망 일정이면 충분해요.</p>
        <div style={{ display: "grid", gap: 10, marginTop: 20 }}>
          <a className="bigtel" href={`tel:${SITE.phone}`}><small>전화 상담 · 누르면 바로 걸려요</small><b>{SITE.phone}</b></a>
          <a className="btn kakao" href={SITE.kakaoUrl} target="_blank" rel="noopener noreferrer">카카오톡으로 사진 보내기</a>
          <Link className="btn line" href="/calculator">철거비 계산하고 바로 상담 신청</Link>
        </div>
        <h2 className="h3" style={{ marginTop: 36 }}>이런 사진이 있으면 빨라요</h2>
        <ul className="shots"><li className="card"><svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8"/><circle cx="12" cy="12.5" r="3.5" fill="none" stroke="currentColor" strokeWidth="1.8"/></svg><b>공간 전체</b>입구에서 안쪽으로 한 장</li><li className="card"><svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l6-6M14 4h6v6M20 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg><b>철거할 부분</b>가까이 한 장씩</li><li className="card"><svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M3 12h18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeDasharray="2 2"/></svg><b>남길 곳과 경계</b>부분 철거일 때</li><li className="card"><svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="3" width="12" height="18" rx="1" fill="none" stroke="currentColor" strokeWidth="1.8"/><path d="M10 10l2-2 2 2M10 14l2 2 2-2" fill="none" stroke="currentColor" strokeWidth="1.8"/></svg><b>출입구·복도·엘리베이터</b>반출 동선 확인용</li></ul>
        <h2 className="h3" style={{ marginTop: 36 }}>자주 묻는 질문</h2>
        <div className="faq" style={{ marginTop: 8 }}>{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
        <details className="legacy-v9" style={{ marginTop: 36 }}>
          <summary>기존 반듯집수리 사진 접수</summary>
          <p className="hint">생활 집수리·주거 케어·스마트홈 신청서예요. 철거 견적 접수는 위의 전화·카카오톡·철거비 계산을 이용해 주세요.</p>
          <div className="dada-legacy-chat"><EstimateChat /></div>
        </details>
      </div></section>
    </div>
  );
}
