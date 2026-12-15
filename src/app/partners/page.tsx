import type { Metadata } from "next";
import Link from "next/link";
import { SITE } from "@/lib/constants";
import { P } from "@/lib/pricing";
import { PartnerBoard, PartnerApply } from "@/components/v9/Partners";
import Merits from "@/components/v9/Merits";

// 업체(고객사) 전용 안내 (2026-12-13). 업체 계정(/partners/login·app)은 계약서 DB의 partner_* 함수로 동작한다.
// 화면 설명은 실제로 있는 기능만 적는다.
export const metadata: Metadata = {
  title: "업체 전용 · 철거를 다다 시스템으로",
  description: "인테리어·리모델링·상가 인테리어 업체 전용. 철거 의뢰부터 견적 확인, 전자 계약, 현장 일지, 완료 서류까지 다다 시스템에서 처리해요.",
  alternates: { canonical: "/partners" },
};

const manwon = (n: number) => `${Math.round(n / 10000).toLocaleString("ko-KR")}만원`;

const WHO = [
  ["인테리어·리모델링 업체", "공사 앞 철거 공정을 통째로 맡겨요. 다음 공정 날짜에 맞춰 비워 드려요."],
  ["상가 인테리어·원상복구 의뢰처", "매장 오픈 전 철거, 퇴점 원상복구를 현장마다 따로 부르지 않고 한 계정에서 맡겨요."],
  ["임대·관리 업체", "공실 원상복구를 맡기고, 집주인·임차인에게 현장 일지 링크를 그대로 전해요."],
  ["폐업정리·이사·청소 업체", "철거 현장을 소개해 주시면 소개 수수료를 정해진 날짜에 드려요."],
] as const;

const FEATURES = [
  ["현장 등록", "주소·평수·희망일을 넣으면 다다 공개 단가표에 업체 10% 할인을 넣은 예상 금액이 바로 나와요."],
  ["견적 확인", "다다가 확인한 견적 금액과 메모를 업체 계정에서 바로 봐요. 추가 항목도 견적에 같이 넣어 드려요."],
  ["전자 계약", "견적 그대로 계약서를 문자로 보내 드리고, 업체 대표가 휴대폰 간편인증 뒤 서명해요. 종이·팩스 없어요."],
  ["현장 일지", "팀 도착, 위치별 전후 사진, 폐기물 반출까지 올라와요. 업체 계정에서 바로 열고, 업체 고객에게 링크를 그대로 전할 수 있어요."],
  ["완료 서류", "공사가 끝나면 완료 확인서와 위치별 전후 사진을 받아요."],
  ["담당자·진행", "현장마다 다다 담당자 이름·휴대폰, 진행 단계(접수→견적→계약→공사→완료), 방문·공사 날짜가 업체 계정에 떠요. 메모를 남기면 담당자에게 알림이 가요."],
] as const;

const STEPS = [
  ["가입 신청", "상호·사업자등록번호·담당자 연락처를 남겨요."],
  ["확인 연락", "다다가 사업자 상태를 확인하고 담당자 휴대폰으로 연락드려요. 업체 계정도 이때 열어 드려요."],
  ["첫 현장 등록", "주소와 평수를 넣으면 예상 금액이 나와요. 애매한 곳은 다다가 현장을 보고 맞춰요."],
  ["견적·서명", "견적을 확인하고 계약서에 서명하면 일정이 잡혀요."],
  ["진행·마무리", "현장 일지로 진행을 보고, 끝나면 완료 확인서를 받아요."],
] as const;

export default function PartnersPage() {
  return (
    <div className="v9 v9-page partners">

      <section className="page-h" data-en="PARTNERS"><div className="wrap" data-en="PARTNERS">
        <p className="eyebrow">업체 전용 · 다다 시스템</p>
        <h1>철거는 다다에 맡기고,<br /><em>현장은 링크 하나로</em> 보세요</h1>
        <p className="lede">인테리어·리모델링·상가 인테리어 업체를 위한 다다철거 업체 계정이에요. 철거 의뢰부터 견적 확인, 전자 계약, 현장 일지, 완료 서류까지 다다 시스템 한 곳에서 처리해요.</p>
        <div className="p-cta">
          <a className="btn brand" href="#apply">업체 계정 신청</a>
          <a className="btn line" href={SITE.kakaoUrl} target="_blank" rel="noopener noreferrer">카톡으로 먼저 문의 ↗</a>
        </div>
        <p className="p-login"><Link href="/partners/login">업체 로그인</Link> · <Link href="/partners/demo">업체 계정 화면 미리 보기</Link></p>
      </div></section>

      <Merits
        eyebrow="업체가 받는 것"
        title={<>업체 계정으로 맡기면<br />현장마다 이렇게 달라요</>}
        lede="업체 계정과 견적서에 그대로 들어가는 조건이에요."
        items={[
          { k: "10%", b: "모든 현장 할인", s: "첫 현장만이 아니라 매번" },
          { k: "0원", b: "진입비", s: `60만원 이상이면 면제 (원래 ${manwon(P.entry.price)})` },
          { k: "바로", b: "예상 금액", s: "주소·평수만 넣으면 계산돼요" },
          { k: "직접", b: "보양·폐기물·사다리차", s: "업체는 현장만 알려 주세요" },
          { k: "링크", b: "현장 일지 공유", s: "업체 고객에게 그대로 전달" },
          { k: "5%", b: "소개 수수료", s: "공사금액(부가세 포함) 기준" },
        ]}
        exampleTitle="예시 · 아파트 32평 전체 철거 (업체)"
        exampleNote="업체는 이 10%가 현장마다 · 추가 항목은 따로 더해져요"
      />

      <section><div className="wrap">
        <p className="eyebrow">이런 업체가 함께해요</p>
        <h2 className="h2">현장은 업체가,<br />철거는 다다가</h2>
        <ol className="p-who">{WHO.map(([b, s], i) => <li className="card" key={b}><i>{String(i + 1).padStart(2, "0")}</i><b>{b}</b><span>{s}</span></li>)}</ol>
      </div></section>

      <section className="band"><div className="wrap p-split">
        <div>
          <p className="eyebrow">업체 계정 화면</p>
          <h2 className="h2">현장마다 전화 돌리지 말고<br />한 화면에서 보세요</h2>
          <p className="lede">현장마다 누가 맡았는지, 견적·서명이 어디까지 왔는지, 공사가 언제 시작하고 끝나는지 업체 계정 첫 화면에 다 나와요.</p>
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
