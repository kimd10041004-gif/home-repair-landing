import Link from "next/link";
import { SITE, SERVICE_PERIOD, getVisibleBusinessFields } from "@/lib/constants";
import Mark from "./Mark";

export default function V9Footer() {
  const biz = getVisibleBusinessFields();
  return (
    <footer className="v9 v9-foot">
      <section className="dsign" aria-label={SITE.name}>
        <div className="huge" role="img" aria-label="DADA 글자 안에 다다철거 실제 현장 사진">DADA</div>
        <div className="wrap"><span>DEMOLITION &amp; RESTORATION</span><b>공간의 다음을 준비합니다.</b></div>
      </section>
      <div className="wrap">
        <div style={{ margin: "28px 0 20px" }}><Link className="logo" href="/" aria-label={`${SITE.name} 홈`}><Mark /><span><b>{SITE.name}</b><small>DADA DEMOLITION</small></span></Link></div>
        <div className="fmap">
          <div><b>금액</b><Link href="/calculator">철거비 계산</Link><a href="/demolition-support">폐업 지원금</a><Link href="/calculator#prices">전체 단가표</Link></div>
          <div><b>진행</b><Link href="/#contract">전자 계약</Link><Link href="/site/sample">현장 일지</Link><Link href="/estimate">상담하기</Link><Link href="/pay">공사대금 결제</Link></div>
          <div><b>다다철거</b><Link href="/#cases">시공 사례</Link><Link href="/about">회사 소개</Link><Link href="/partners">업체 전용</Link><Link href="/privacy">개인정보처리방침</Link></div>
          <div><b>상담</b><a href={SITE.kakaoUrl} target="_blank" rel="noopener noreferrer">카카오톡 ↗</a><a href={`tel:${SITE.phone}`}>{SITE.phone}</a></div>
        </div>
        <p><b style={{ color: "var(--ink)" }}>{SITE.name}</b>{biz.map((f) => ` · ${f.label} ${f.value}`).join("")}</p>
        <p>서비스 지역: {SITE.serviceArea}</p>
        <p>서비스 제공 기간: {SERVICE_PERIOD}</p>
        <details>
          <summary>예전 반듯집수리 서비스 자료</summary>
          <p>기존 집수리의 가격·패키지·정책입니다. 철거 가격이나 철거 계약 조건으로 적용되지 않습니다.</p>
          <div><Link href="/services">기존 집수리 서비스</Link><Link href="/reviews">기존 집수리 작업 예시</Link><Link href="/tenant-care/terms">변경·취소·환불 안내</Link><Link href="/tenant-care/as">A/S 및 보증 안내</Link></div>
        </details>
        <p style={{ marginTop: 10 }}>© {new Date().getFullYear()} {SITE.name}. All rights reserved.</p>
      </div>
    </footer>
  );
}
