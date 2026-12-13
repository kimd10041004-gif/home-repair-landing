import Link from "next/link";
import { SITE } from "@/lib/constants";
import { P, PRICE_SHEET_DATE, manwon } from "@/lib/pricing";
import Mark, { Check, Chevron } from "./Mark";
import { Compare, PaperExample, PhoneLog, Prep, PriceBoard, Rail, Videos } from "./Widgets";
import Merits from "./Merits";

const IMG = "/demolition-support/img";

export default function V9Home() {
  return (
    <div className="v9 v9-page">
      <section className="dhero" aria-labelledby="brand-title">
        <div className="huge" role="img" aria-label="DADA 글자 안에 다다철거가 철거를 마친 실제 거실 사진">DADA</div>
        <div className="wrap drow">
          <div style={{ display: "grid", gap: 12 }}>
            <p className="k"><Mark />DADA DEMOLITION · 서울·경기 철거·원상복구</p>
            <h1 id="brand-title">잘 비워야,<br /><em>다음이 보입니다.</em></h1>
            <p className="sub">비울 공간과 남길 가치, 그 경계까지 생각하는 다다철거.</p>
            <p className="note">글자 속 사진은 다다철거가 철거를 마친 실제 거실이에요.</p>
          </div>
          <div className="cta">
            <Link className="btn o" href="/calculator">철거비 1분 계산</Link>
            <a className="btn w" href={SITE.kakaoUrl} target="_blank" rel="noopener noreferrer">사진으로 상담하기 ↗</a>
          </div>
        </div>
      </section>

      <section className="dstats" aria-label="다다철거 한눈에"><div className="wrap">
        <div><b>{PRICE_SHEET_DATE.replace(/ /g, "").replace(/\.$/, "")}</b><span>공개한 단가표 기준일</span></div>
        <div><b>첫 거래 10%</b><span>특가 할인 적용</span></div>
        <div><b>60만원 이상</b><span>기본 진입비 면제</span></div>
        <div><b>휴대폰 계약</b><span>본인 확인 뒤 서명</span></div>
      </div></section>

      <section className="hero"><div className="wrap hero-grid">
        <div>
          <p className="eyebrow">어디를 비우세요?</p>
          <h2 className="h1x">철거비,<br /><em>먼저 알고</em> 시작하세요.</h2>
          <p className="sub">서울·경기 가게 원상복구와 집 철거.<br />공개한 단가표 그대로, 계약서에 적은 금액만 받습니다.</p>
          <div className="picks">
            <Link className="pick" href="/calculator?type=store"><b>가게를 비워요</b><span>폐업·이전 원상복구</span><strong>평당 {manwon(P.storeFull.price)} · 폐기물 포함</strong><Chevron /></Link>
            <Link className="pick" href="/calculator?type=home"><b>집을 비워요</b><span>인테리어 전 전체 철거</span><strong>아파트 평당 {manwon(P.aptFull.price)}부터</strong><Chevron /></Link>
            <Link className="pick" href="/calculator?type=part"><b>일부만 뜯어요</b><span>욕실·주방·바닥·확장</span><strong>욕실 1칸 {manwon(P.bath.price)}, 폐기물 포함</strong><Chevron /></Link>
          </div>
          <ul className="facts">
            <li><Check />단가표 {PRICE_SHEET_DATE} 공개</li>
            <li><Check />연락처 없이 바로 계산</li>
            <li><Check />휴대폰 계약서에 서명 후 시작</li>
            <li><Check />공사 중 현장 일지 링크</li>
          </ul>
        </div>
        <Compare framed before={`${IMG}/living-before.jpg`} after={`${IMG}/living-after.jpg`} altBefore="다다철거가 작업하기 전 거실" altAfter="다다철거가 마루와 몰딩을 걷어낸 뒤 거실"
          caption={<>실제 다다철거 현장 · 거실 마루·걸레받이·몰딩 철거<br /><small style={{ fontWeight: 500, opacity: .85 }}>가운데를 밀어서 비교해 보세요</small></>} />
      </div></section>

      <Merits
        eyebrow="다다철거를 고르면"
        title={<>견적서에서 바로 보이는<br />다다의 조건</>}
        lede="견적서·계약서에 그대로 들어가는 조건이에요."
        items={[
          { k: "10%", b: "첫 거래 할인", s: "항목 합계에서 바로 빼요" },
          { k: "0원", b: "진입비", s: `60만원 이상이면 면제 (원래 ${manwon(P.entry.price)})` },
          { k: "공개", b: "단가표 그대로", s: "계약서에 적은 금액만 받아요" },
          { k: "직접", b: "폐기물·보양", s: "반출·처리, 복도 보양까지 다다가" },
          { k: "전자", b: "휴대폰 계약", s: "본인 확인 뒤 서명, 앱 설치 없이" },
          { k: "링크", b: "현장 일지", s: "전후 사진·완료 확인서를 한 링크로" },
        ]}
        exampleTitle="예시 · 아파트 32평 전체 철거"
        exampleNote="엘리베이터 있는 첫 거래 기준 · 추가 항목은 따로 더해져요"
      />

      <section id="prices" style={{ paddingTop: 24 }}><div className="wrap split">
        <div><p className="eyebrow">단가 한눈에</p><h2 className="h2">숨은 비용 없이<br />단가부터 보여드려요</h2><p className="lede">견적서와 계약서에 쓰는 단가표 그대로예요. 폐기물이 들어 있는지도 같이 적었어요.</p><Link className="link" href="/calculator#prices">전체 단가표 보기 →</Link></div>
        <div>
          <PriceBoard />
          <p className="hint">부가세 별도 · 첫 거래 특가 10% 할인 · 견적 60만원 이상이면 기본 진입비 14만원 없음 · 석면 자재는 따로 협의</p>
        </div>
      </div></section>

      <section id="cases" style={{ paddingTop: 0 }}><div className="wrap">
        <p className="eyebrow">실제 현장</p>
        <h2 className="h2">이렇게 비워 드려요</h2>
        <p className="lede">휴대폰으로 찍은 다다철거 현장 그대로예요.</p>
        <Rail>
          {/* eslint-disable @next/next/no-img-element */}
          <div><div className="pair"><img src={`${IMG}/entry-before.jpg`} alt="현관 철거 전" loading="lazy" decoding="async" /><img src={`${IMG}/entry-after.jpg`} alt="현관 철거 후" loading="lazy" decoding="async" /></div><p className="cp">현관 · 중문과 타일 철거<small>왼쪽 전 · 오른쪽 후</small></p></div>
          <div><img src={`${IMG}/step-protect.jpg`} alt="욕실 바닥 전체를 보양재로 덮은 모습" loading="lazy" decoding="async" /><p className="cp">욕실 · 보양부터<small>바닥·벽을 덮고 시작</small></p></div>
          <div><img src={`${IMG}/step-demo.jpg`} alt="욕실 타일과 위생도기를 걷어낸 모습" loading="lazy" decoding="async" /><p className="cp">욕실 · 철거<small>타일·위생도기 걷어내기</small></p></div>
          <div><img src={`${IMG}/step-waterproof.jpg`} alt="욕실에 1차 방수를 한 모습" loading="lazy" decoding="async" /><p className="cp">욕실 · 1차 방수<small>다음 공정 준비까지</small></p></div>
          <div><img src={`${IMG}/hero-bg.jpg`} alt="다다철거가 철거를 마친 현장" loading="lazy" decoding="async" /><p className="cp">철거를 마친 현장<small>다음 공정 준비 상태</small></p></div>
          {/* eslint-enable @next/next/no-img-element */}
        </Rail>
        <h3 className="h3" style={{ marginTop: 40 }}>현장 영상</h3>
        <p className="lede">다다철거 YouTube 채널에 올린 실제 현장 기록이에요.</p>
        <Videos />
      </div></section>

      <section id="home-quote" className="band"><div className="wrap split" style={{ display: "grid" }}>
        <div><p className="eyebrow">견적서 읽는 법</p><h2 className="h2">견적서 한 장,<br />줄마다 뜻을 알려드려요</h2><p className="lede">아파트 25평 전체 철거를 예로 들었어요. 줄을 누르면 그 금액이 왜 들어가는지 볼 수 있어요.</p></div>
        <div><PaperExample /></div>
      </div></section>

      <section><div className="wrap split">
        <div><p className="eyebrow">다른 업체 견적과 비교할 때</p><h2 className="h2">싼 견적엔<br />빠진 줄이 있어요</h2><p className="lede">금액만 보지 말고 이 다섯 가지가 들어 있는지 보세요. 다른 업체 견적서를 카톡으로 보내 주시면 같이 봐 드려요.</p><a className="btn line sm" href={SITE.kakaoUrl} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", marginTop: 18 }}>카톡으로 견적서 보내기 ↗</a></div>
        <ol className="check5">
          <li className="card"><i>1</i><b>폐기물 처리가 들어 있나요?</b><span>다다철거는 1톤 {manwon(P.waste1.price)}, 2.5톤 {manwon(P.waste25.price)}, 5톤 {manwon(P.waste5.price)}처럼 차 한 대 단위로 적어요.</span></li>
          <li className="card"><i>2</i><b>엘리베이터·복도 보양이 있나요?</b><span>공용부 보양이 빠지면 관리사무소나 이웃과 문제가 생길 수 있어요.</span></li>
          <li className="card"><i>3</i><b>기본 진입비가 따로 있나요?</b><span>다다철거는 견적이 60만원 미만일 때만 14만원을 한 줄로 적어요. 60만원 이상이면 받지 않아요.</span></li>
          <li className="card"><i>4</i><b>석면이 나오면 어떻게 하나요?</b><span>석면 자재는 해체·처리 방법과 비용이 달라서 따로 협의해요.</span></li>
          <li className="card"><i>5</i><b>사다리차는 누가 부르나요?</b><span>엘리베이터가 없으면 층수를 보고 다다철거가 불러요. 관리사무소 신고·입주민 동의서는 고객님이 준비해 주세요.</span></li>
        </ol>
      </div></section>

      <section id="contract" style={{ paddingTop: 0 }}><div className="wrap">
        <p className="eyebrow">다다철거 전자 계약</p>
        <h2 className="h2">종이 없이,<br />휴대폰으로 계약해요</h2>
        <p className="lede">견적서에 적은 범위·금액·일정·폐기물·보양 조건이 그대로 계약서가 돼요. 서명이 끝나야 작업 일정을 잡아요.</p>
        <ol className="flow">
          <li className="card"><b>항목별 견적서</b><span>계산기와 같은 단가표로 만든 견적서를 카톡으로 보내 드려요.</span></li>
          <li className="card"><b>계약서 링크</b><span>견적 그대로 만든 계약서 링크를 카톡으로 받아요. 앱 설치는 필요 없어요.</span></li>
          <li className="card"><b>본인 확인 뒤 서명</b><span>휴대폰 간편인증으로 본인 확인을 하고 손가락으로 서명해요.</span></li>
          <li className="card"><b>현장 일지 연결</b><span>서명한 계약서로 고객님 전용 현장 일지를 만들어 진행 상황을 보내 드려요.</span></li>
        </ol>
      </div></section>

      <section className="band" id="home-log"><div className="wrap">
        <div>
          <p className="eyebrow">계약하신 뒤에는</p>
          <h2 className="h2">현장에 안 오셔도<br />진행을 볼 수 있어요</h2>
          <p className="lede">고객님 전용 현장 일지 링크를 카톡으로 드려요. 팀 도착부터 위치별 전후 사진, 공사 완료 확인서까지 한 링크에서 보세요.</p>
          <Link className="btn white" href="/site/sample" style={{ marginTop: 22, display: "inline-flex" }}>예시 화면 크게 보기</Link>
        </div>
        <PhoneLog />
      </div></section>

      <section id="home-prep"><div className="wrap">
        <p className="eyebrow">철거 전에 준비하실 것</p>
        <h2 className="h2">이것만 챙기면<br />당일이 편해요</h2>
        <p className="lede">체크해 두면 이 기기에 저장돼요.</p>
        <Prep />
      </div></section>

      <section style={{ paddingTop: 0 }}><div className="wrap">
        <div className="home-partner">
          <div><p className="eyebrow">인테리어·리모델링 업체이신가요?</p><b>철거는 다다에 맡기고, 현장은 링크 하나로 보세요</b><p>업체는 모든 현장 10% 할인. 업체 계정에서 현장 등록, 견적 확인, 전자 계약, 현장 일지, 완료 서류까지 한 번에 처리해요.</p></div>
          <Link className="btn brand" href="/partners">업체 전용 안내 →</Link>
        </div>
      </div></section>

      <section className="end" style={{ paddingTop: 24 }}><div className="wrap">
        <h2 className="h2">사진 몇 장이면<br />상담을 시작할 수 있어요</h2>
        <p className="lede">현장 사진, 지역, 희망 일정만 보내 주세요.</p>
        <div className="btns"><a className="btn kakao" href={SITE.kakaoUrl} target="_blank" rel="noopener noreferrer">카카오톡으로 사진 보내기</a><Link className="btn line" href="/calculator">먼저 철거비 계산</Link></div>
      </div></section>
    </div>
  );
}
