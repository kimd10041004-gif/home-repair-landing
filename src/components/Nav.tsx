"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { SITE } from "@/lib/constants";

// 데스크톱과 모바일이 같은 메뉴 순서를 쓴다.
// 비용 확인 → 둘러보기 → 회사 소개 순서. 상담 버튼은 따로 둔다.
const links = [
  { href: "/calculator", label: "철거비 계산" },
  { href: "/demolition-support", label: "폐업 지원금" },
  { href: "/#services", label: "철거 서비스" },
  { href: "/#videos", label: "현장 영상" },
  { href: "/site/sample", label: "현장 일지" },
  { href: "/about", label: "회사 소개" },
];

export default function Nav() {
 const [open,setOpen]=useState(false);
 useEffect(() => {
  const desktop = window.matchMedia("(min-width: 1181px)");
  const closeOnDesktop = () => { if (desktop.matches) setOpen(false); };
  const closeOnEscape = (event: KeyboardEvent) => {
   if (event.key === "Escape" && document.querySelector(".dada-menu-button")?.getAttribute("aria-expanded") === "true") {
    setOpen(false);
    document.querySelector<HTMLButtonElement>(".dada-menu-button")?.focus();
   }
  };
  desktop.addEventListener("change", closeOnDesktop);
  window.addEventListener("keydown", closeOnEscape);
  return () => {
   desktop.removeEventListener("change", closeOnDesktop);
   window.removeEventListener("keydown", closeOnEscape);
  };
 }, []);
 // 폐업 지원금 안내는 정적 페이지라 next/link 대신 a를 쓴다.
 const item = (href: string, label: string, onClick?: () => void) => href === "/demolition-support"
  ? <a key={href} href={href} onClick={onClick}>{label}</a>
  : <Link key={href} href={href} onClick={onClick}>{label}</Link>;
 return <header className="dada-header">
  <div className="dada-header-row">
   <Link href="/" className="dada-brand" onClick={()=>setOpen(false)}><span className="dada-mark" aria-hidden="true">ㄷㄷ</span><span>{SITE.name}<small>{SITE.tagline}</small></span></Link>
   <nav className="dada-desktop" aria-label="주요 메뉴">{links.map(l=>item(l.href,l.label))}<a href={SITE.kakaoUrl} target="_blank" rel="noopener noreferrer">사진 상담 ↗</a></nav>
   <button className="dada-menu-button" type="button" aria-label={open?"메뉴 닫기":"메뉴 열기"} aria-expanded={open} aria-controls="dada-mobile-menu" onClick={()=>setOpen(!open)}>{open?"닫기":"메뉴"}</button>
  </div>
  {open && <nav id="dada-mobile-menu" className="dada-mobile-menu" aria-label="모바일 메뉴">
   {links.map(l=>item(l.href,l.label,()=>setOpen(false)))}
   <Link href="/estimate" onClick={()=>setOpen(false)}>상담 준비 안내</Link>
   <div className="dada-menu-contact">
    <a href={SITE.kakaoUrl} target="_blank" rel="noopener noreferrer" className="dada-menu-kakao">카카오톡 사진 상담 ↗</a>
    <a href={`tel:${SITE.phone}`} className="dada-menu-phone"><span>전화 상담</span><strong>{SITE.phone}</strong></a>
   </div>
  </nav>}
 </header>;
}
