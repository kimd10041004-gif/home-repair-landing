import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/constants";
import { P } from "@/lib/pricing";
import { PartnerBoard, PartnerApply } from "@/components/v9/Partners";

// 시안(2026-12-13): 업체(고객사)가 다다 시스템 위에서 철거를 맡기고 진행을 보는 흐름.
// 업체 계정·현장 등록·승인 기능은 아직 없는 기능이라 화면 곳곳에 '시안/예시'를 적는다.
// 운영 반영 전까지 검색 제외.
export const metadata: Metadata = {
  title: "업체 전용 · 철거를 다다 시스템으로",
  description: "인테리어·리모델링·상가 인테리어 업체 전용. 철거 의뢰부터 견적 승인, 전자 계약, 현장 일지, 완료 서류까지 다다 시스템에서 처리해요.",
  alternates: { canonical: "/partners" },
  robots: { index: false, follow: false },
};

const manwon = (n: number) => `${Math.round(n / 10000).toLocaleString("ko-KR")}만원`;

const WHO = [
  ["인테리어·리모델링 업체", "공사 앞 철거 공정을 통째로 맡겨요. 다음 공정 날짜에 맞춰 비워 드려요."],
  ["상가 인테리어·원상복구 의뢰처", "매장 오픈 전 철거, 퇴점 원상복구를 현장마다 따로 부르지 않고 한 계정에서 맡겨요."],
  ["임대·관리 업체", "공실 원상복구를 맡기고, 집주인·임차인에게 현장 일지 링크를 그대로 전해요."],
  ["폐업정리·이사·청소 업체", "철거 현장을 소개해 주시면 소개 수수료를 정해진 날짜에 드려요."],
] as const;

const FEATURES = [
  ["현장 등록", "주소·평수·사진·희망일만 넣으면 다다 공개 단가표에 업체 10% 할인을 넣은 항목별 견적서가 만들어져요."],
  ["견적 승인", "업체 담당자가 견적서를 보고 승인 버튼을 눌러요. 다다 대표가 승인한 견적서에만 서명이 들어가요."],
  ["전자 계약", "견적 그대로 계약서가 만들어지고, 업체 대표가 휴대폰 간편인증 뒤 서명해요. 종이·팩스 없어요."],
  ["현장 일지", "팀 도착, 위치별 전후 사진, 폐기물 반출까지 실시간으로 올라와요. 업체 고객에게 링크를 그대로 공유할 수 있어요."],
  ["완료 서류", "공사 완료 확인서, 위치별 전후 사진, 서명한 계약서를 현장마다 한 곳에서 내려받아요."],
  ["현장 목록·금액", "진행 중인 현장과 끝난 현장, 현장별 금액과 입금 상태를 한 화면에서 봐요."],
] as const;

const STEPS = [
  ["가입 신청", "상호·사업자등록번호·담당자 연락처를 남겨요."],
  ["확인 연락", "다다가 사업자 상태를 확인하고 담당자 휴대폰으로 연락드려요. 업체 계정도 이때 열어 드려요."],
  ["첫 현장 등록", "사진과 평수를 올리면 견적서가 나와요. 애매한 곳은 다다가 현장을 보고 맞춰요."],
  ["승인·서명", "견적 승인, 계약서 서명이 끝나면 일정이 잡혀요."],
  ["진행·마무리", "현장 일지로 진행을 보고, 끝나면 완료 서류를 받아요."],
] as const;

export default function PartnersPage() {
  return (
    <div className="v9 v9-page partners">
      <div className="mock-note" role="note">시안이에요 · 신청은 상담 접수함으로 들어가요</div>

      <section className="page-h" data-en="PARTNERS"><div className="wrap" data-en="PARTNERS">
        <p className="eyebrow">업체 전용 · 다다 시스템</p>
        <h1>철거는 다다에 맡기고,<br /><em>현장은 링크 하나로</em> 보세요</h1>
        <p className="lede">인테리어·리모델링·상가 인테리어 업체를 위한 다다철거 업체 계정이에요. 철거 의뢰부터 견적 승인, 전자 계약, 현장 일지, 완료 서류까지 다다 시스템 한 곳에서 처리해요.</p>
        <div className="p-cta">
          <a className="btn brand" href="#apply">업체 계정 신청</a>
          <a className="btn line" href={SITE.kakaoUrl} target="_blank" rel="noopener noreferrer">카톡으로 먼저 문의 ↗</a>
        </div>
        <p className="p-login"><Link href="/partners/login">업체 로그인</Link> · <Link href="/partners/demo">업체 계정 화면 미리 보기</Link></p>
        <ul className="p-facts">
          <li><b>모든 현장 10% 할인</b><span>첫 현장만이 아니라 맡기시는 현장마다</span></li>
          <li><b>{manwon(600000)} 이상 진입비 없음</b><span>원래 기본 진입비 {manwon(P.entry.price)}</span></li>
          <li><b>공개 단가표 기준</b><span>부가세 별도 · 홈페이지와 같은 단가</span></li>
          <li><b>보양·폐기물 직접</b><span>엘리베이터·복도 보양, 반출·처리까지</span></li>
        </ul>
      </div></section>

      <section><div className="wrap">
        <p className="eyebrow">이런 업체가 함께해요</p>
        <h2 className="h2">현장은 업체가,<br />철거는 다다가</h2>
        <ol className="p-who">{WHO.map(([b, s], i) => <li className="card" key={b}><i>{String(i + 1).padStart(2, "0")}</i><b>{b}</b><span>{s}</span></li>)}</ol>
      </div></section>

      <section className="band"><div className="wrap p-split">
        <div>
          <p className="eyebrow">업체 계정 화면</p>
          <h2 className="h2">현장마다 전화 돌리지 말고<br />한 화면에서 보세요</h2>
          <p className="lede">어느 현장이 견적 대기인지, 서명이 끝났는지, 오늘 철거가 어디까지 됐는지 업체 계정 첫 화면에 다 나와요.</p>
        </div>
        <PartnerBoard />
      </div></section>

      <section><div className="wrap">
        <p className="eyebrow">업체 계정으로 하는 일</p>
        <h2 className="h2">의뢰에서 완료 서류까지,<br />다다 시스템 안에서</h2>
        <ol className="p-feat">{FEATURES.map(([b, s], i) => <li className="card" key={b}><i>{String(i + 1).padStart(2, "0")}</i><b>{b}</b><span>{s}</span></li>)}</ol>
      </div></section>

      <section style={{ paddingTop: 0 }}><div className="wrap p-split top">
        <div>
          <p className="eyebrow">업체 조건</p>
          <h2 className="h2">업체는 현장마다<br />10% 빠져요</h2>
          <p className="lede">손님은 첫 거래만 10% 할인이지만, 업체 계정으로 맡기시는 현장은 매번 10%를 빼 드려요. 견적서에 할인 줄이 따로 적혀요.</p>
        </div>
        <dl className="card p-fee">
          <div><dt>업체 할인</dt><dd>모든 현장 항목 합계에서 10%, 만원 미만 정리</dd></div>
          <div><dt>기본 진입비</dt><dd>견적 {manwon(600000)} 이상이면 없음 (원래 {manwon(P.entry.price)})</dd></div>
          <div><dt>부가세</dt><dd>별도</dd></div>
          <div><dt>작업 지역</dt><dd>서울·경기 (그 외 출장비 20만원)</dd></div>
          <div><dt>사다리차</dt><dd>엘리베이터 없으면 층수 보고 다다가 불러요</dd></div>
        </dl>
      </div></section>

      <section style={{ paddingTop: 0 }}><div className="wrap p-split top">
        <div>
          <p className="eyebrow">현장 소개 파트너</p>
          <h2 className="h2">철거할 현장을 아시면<br />소개만 해 주세요</h2>
          <p className="lede">폐업정리·이사·청소·관리 일을 하시다 철거가 필요한 현장을 보시면 다다에 넘겨 주세요. 공사가 끝나면 정해진 날짜에 소개 수수료를 드려요.</p>
        </div>
        <dl className="card p-fee">
          <div><dt>소개 수수료</dt><dd>철거 공사금액(부가세 포함)의 5%</dd></div>
          <div><dt>착수일 1~10일</dt><dd>다음 달 25일 지급</dd></div>
          <div><dt>착수일 11일 이후</dt><dd>다다음 달 25일 지급</dd></div>
          <div><dt>25일이 쉬는 날</dt><dd>주말이면 전 평일, 공휴일이면 다음 영업일</dd></div>
        </dl>
      </div></section>

      <section><div className="wrap">
        <p className="eyebrow">시작하는 순서</p>
        <h2 className="h2">신청하고 첫 현장까지<br />다섯 단계</h2>
        <ol className="p-steps">{STEPS.map(([b, s], i) => <li key={b}><i>{String(i + 1).padStart(2, "0")}</i><div><b>{b}</b><span>{s}</span></div></li>)}</ol>
      </div></section>

      <section id="apply" className="band"><div className="wrap p-split top">
        <div>
          <p className="eyebrow">업체 계정 신청</p>
          <h2 className="h2">상호와 연락처만<br />남겨 주세요</h2>
          <p className="lede">사업자 상태를 확인한 뒤 담당자 휴대폰으로 연락드려요. 급한 현장은 카톡으로 사진부터 보내 주세요.</p>
          <a className="btn kakao" href={SITE.kakaoUrl} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", marginTop: 20 }}>카카오톡으로 사진 보내기</a>
        </div>
        <PartnerApply />
      </div></section>

      <section className="end" style={{ paddingTop: 24 }}><div className="wrap">
        <h2 className="h2">먼저 금액부터<br />보고 싶으세요?</h2>
        <p className="lede">홈페이지 계산기는 첫 거래 10% 할인을 넣어 계산해요. 업체는 같은 금액이 현장마다 적용돼요.</p>
        <div className="btns"><Link className="btn line" href="/calculator">철거비 계산</Link><Link className="btn line" href="/calculator#prices">전체 단가표</Link></div>
      </div></section>
    </div>
  );
}
