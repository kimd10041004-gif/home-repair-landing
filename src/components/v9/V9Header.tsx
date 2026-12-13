"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SITE } from "@/lib/constants";
import Mark from "./Mark";

// 데스크톱 메뉴와 휴대폰 전체 메뉴가 같은 순서를 쓴다.
const NAV = [
  { href: "/calculator", label: "철거비 계산" },
  { href: "/#cases", label: "시공 사례" },
  { href: "/#contract", label: "전자 계약" },
  { href: "/site/sample", label: "현장 일지" },
  { href: "/demolition-support", label: "폐업 지원금" },
  { href: "/about", label: "회사 소개" },
  { href: "/partners", label: "업체 전용" },
];

export default function V9Header() {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // 폐업 지원금 안내는 정적 페이지라 a를 쓴다.
  const go = (href: string, label: string, extra?: React.ReactNode) => {
    const cur = href === path ? { "aria-current": "page" as const } : {};
    const cls = extra ? "m" : undefined;
    return href.startsWith("/demolition-support")
      ? <a key={href} href={href} className={cls} {...cur} onClick={() => setOpen(false)}>{label}{extra}</a>
      : <Link key={href} href={href} className={cls} {...cur} onClick={() => setOpen(false)}>{label}{extra}</Link>;
  };
  return (
    <header className="v9 v9-head">
      <div className="wrap bar">
        <Link className="logo" href="/" aria-label={`${SITE.name} 홈`} onClick={() => setOpen(false)}><Mark /><span><b>{SITE.name}</b><small>DADA DEMOLITION</small></span></Link>
        <nav className="nav" aria-label="주 메뉴">{NAV.map((n) => go(n.href, n.label))}</nav>
        <div className="head-r">
          <a className="chip-cta" href={SITE.kakaoUrl} target="_blank" rel="noopener noreferrer">상담하기</a>
          <button className="menu-btn" type="button" aria-label={open ? "메뉴 닫기" : "전체 메뉴 열기"} aria-expanded={open} aria-controls="v9-sheet" onClick={() => setOpen(!open)}>
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">{open ? <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /> : <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />}</svg>
          </button>
        </div>
      </div>
      <div className="sheet" id="v9-sheet" hidden={!open}>
        <div className="wrap">
          <p className="grp">금액 알아보기</p>
          {go("/calculator", "철거비 계산", <small>1분</small>)}
          {go("/demolition-support", "폐업 지원금", <small>2026년 접수 마감</small>)}
          <p className="grp">다다철거 알아보기</p>
          {go("/#cases", "시공 사례", <small>실제 현장</small>)}
          {go("/#contract", "전자 계약", <small>휴대폰 서명</small>)}
          {go("/site/sample", "현장 일지", <small>예시 화면</small>)}
          {go("/about", "회사 소개", <small />)}
          {go("/partners", "업체 전용", <small>견적·계약·현장 관리</small>)}
          {go("/estimate", "상담하기", <small />)}
          <div className="sheet-cta">
            <a className="btn kakao" href={SITE.kakaoUrl} target="_blank" rel="noopener noreferrer">카카오톡으로 사진 보내기</a>
            <a className="btn line" href={`tel:${SITE.phone}`}>전화 {SITE.phone}</a>
          </div>
        </div>
      </div>
    </header>
  );
}
