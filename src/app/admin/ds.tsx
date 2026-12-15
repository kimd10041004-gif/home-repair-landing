"use client";

// 다다 관리 디자인 규칙(모든 관리 화면이 이것만 쓴다). 2026-12 정리.
//
// 참고한 것: 토스(한 화면에 결론 하나·큰 숫자·회색 바탕 위 흰 카드), 당근 비즈·현장 앱(목록 한 줄에 상태칩 하나·전화 버튼 바로),
// 아이폰 설정(묶은 흰 카드 목록·아래에서 올라오는 시트).
//
// 1. 첫 2초: 화면 위에 '지금 상태 한 줄'(큰 글자) → 그 아래 할 일. 설명 문장은 회색 한 줄까지만.
// 2. 큰 버튼은 화면마다 하나(진녹). 나머지는 회색 버튼, 드문 일·지우기는 '⋯ 더 하기' 시트로.
// 3. 목록: 흰 카드 안 줄 목록, 한 줄 56px 이상, 왼쪽 굵은 제목 + 회색 한 줄, 오른쪽에 상태칩 또는 숫자 하나.
// 4. 색: 바탕 회색 #f2f4f6, 카드 흰색, 강조 진녹 #23392f 하나. 빨강·주황·초록·파랑은 상태칩과 점에만.
// 5. 글자: 큰 제목 26, 카드 제목 17, 본문 15, 보조 13, 칩 12. 굵기는 제목 700, 본문 500.
// 6. 간격: 화면 옆 16, 묶음 사이 24, 카드 안 16, 모서리 카드 16·버튼 12·칩 8. 그림자 없음(시트만).
// 7. 입력은 화면에 펼치지 않고 시트에서. 시트는 위에 제목·닫기, 아래 큰 버튼 하나.

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { particle } from "@/lib/josa";

// ── 색·글자 ────────────────────────────────────────────────────────────────
export const C = {
  bg: "#f2f4f6", line: "#e5e8eb", text: "#191f28", text2: "#4e5968", text3: "#8b95a1", accent: "#23392f", accentSoft: "#eaf1ec",
} as const;

export type Tone = "urgent" | "wait" | "done" | "none";
export type ChipTone = "neutral" | "accent" | "info" | "warn" | "danger" | "success";
const DOT: Record<Tone, string> = { urgent: "bg-[#f04452]", wait: "bg-[#ffb31a]", done: "bg-[#12a150]", none: "bg-[#c9ced4]" };
const CHIP: Record<ChipTone, string> = {
  neutral: "bg-[#f2f4f6] text-[#4e5968]",
  accent: "bg-[#eaf1ec] text-[#23392f]",
  info: "bg-[#e8f3ff] text-[#1b64da]",
  warn: "bg-[#fff4e0] text-[#a35c00]",
  danger: "bg-[#ffeeee] text-[#d22030]",
  success: "bg-[#e5f6ec] text-[#0e7a3e]",
};
export const toneOfChip: Record<Tone, ChipTone> = { urgent: "danger", wait: "warn", done: "success", none: "neutral" };

// ── 버튼·입력(클래스) ───────────────────────────────────────────────────────
const press = "transition-[transform,background-color,opacity] duration-100 active:scale-[0.97] disabled:active:scale-100";
export const btn = `inline-flex h-12 items-center justify-center gap-1.5 rounded-xl bg-[#23392f] px-5 text-[15px] font-semibold text-white active:bg-[#1a2b23] disabled:opacity-40 ${press}`;
export const btnBlock = `${btn} w-full h-[52px] text-[16px]`;
export const ghost = `inline-flex h-12 items-center justify-center gap-1.5 rounded-xl bg-[#f2f4f6] px-4 text-[15px] font-semibold text-[#191f28] active:bg-[#e5e8eb] disabled:opacity-40 ${press}`;
export const ghostOnWhite = `inline-flex h-12 items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-[15px] font-semibold text-[#191f28] ring-1 ring-[#e5e8eb] active:bg-[#f2f4f6] disabled:opacity-40 ${press}`;
export const smallBtn = `inline-flex h-10 items-center justify-center gap-1 rounded-[10px] bg-[#23392f] px-3.5 text-[14px] font-semibold text-white active:bg-[#1a2b23] disabled:opacity-40 ${press}`;
export const smallGhost = `inline-flex h-10 items-center justify-center gap-1 rounded-[10px] bg-white px-3 text-[14px] font-semibold text-[#191f28] ring-1 ring-[#e5e8eb] active:bg-[#f2f4f6] disabled:opacity-40 ${press}`;
/** 목록 줄 오른쪽 전화 버튼: 초록 옅은 바탕(화면의 큰 진녹 버튼과 겹치지 않게) */
export const callBtn = `inline-flex h-10 items-center justify-center gap-1 rounded-[10px] bg-[#e5f6ec] px-3 text-[14px] font-semibold text-[#0e7a3e] active:bg-[#cfeedd] ${press}`;
export const dangerText = "inline-flex h-12 items-center justify-center rounded-xl px-4 text-[15px] font-semibold text-[#d22030] active:bg-[#ffeeee]";
export const input = "mt-1.5 block h-12 w-full rounded-xl border border-[#e5e8eb] bg-white px-3.5 text-base text-[#191f28] outline-none transition-[border-color,box-shadow] placeholder:text-[#b0b8c1] focus:border-[#23392f] focus:shadow-[0_0_0_3px_rgba(35,57,47,0.12)] [&[aria-invalid=true]:not(:focus)]:border-[#f04452] [&[aria-invalid=true]:not(:focus)]:bg-[#fffafa] disabled:bg-[#f9fafb] disabled:text-[#8b95a1]";
export const textarea = "mt-1.5 block w-full rounded-xl border border-[#e5e8eb] bg-white p-3.5 text-base leading-relaxed text-[#191f28] outline-none transition-[border-color,box-shadow] placeholder:text-[#b0b8c1] focus:border-[#23392f] focus:shadow-[0_0_0_3px_rgba(35,57,47,0.12)]";
export const label = "block text-[13px] font-medium text-[#4e5968]";

// ── 아이콘(선 24px) ────────────────────────────────────────────────────────
export type IconName = "pen" | "price" | "logout" | "inbox" | "ext" | "grid" | "won" | "today" | "leads" | "sales" | "sites" | "schedule" | "partners" | "approvals" | "staff" | "globe" | "menu" | "close" | "phone" | "sms" | "copy" | "plus" | "search" | "refresh" | "more" | "chev" | "check" | "clock" | "user" | "pin" | "alert" | "back" | "doc" | "lock" | "bell";
export function Icon({ name, size = 20, className = "" }: { name: IconName; size?: number; className?: string }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={className}>
      {name === "today" && <><circle cx="12" cy="12" r="4" {...p} /><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" {...p} /></>}
      {name === "leads" && <><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 3.5V17A2.5 2.5 0 0 1 4 14.5z" {...p} /><path d="M8.5 9h7M8.5 12.5h4.5" {...p} /></>}
      {name === "sales" && <><path d="M5 4.5h3l1.5 4-2 1.3a11 11 0 0 0 5.7 5.7l1.3-2 4 1.5v3a2 2 0 0 1-2 2A15.5 15.5 0 0 1 3 6.5a2 2 0 0 1 2-2z" {...p} /><path d="M15 4a5 5 0 0 1 5 5M15 7.5a1.5 1.5 0 0 1 1.5 1.5" {...p} /></>}
      {name === "sites" && <><path d="M4 20V9.5L12 4l8 5.5V20" {...p} /><path d="M9.5 20v-6h5v6" {...p} /></>}
      {name === "schedule" && <><rect x="3.5" y="5" width="17" height="15" rx="2.5" {...p} /><path d="M3.5 9.5h17M8 3v4M16 3v4M7.5 13h2M11 13h2M14.5 13h2M7.5 16.5h2M11 16.5h2" {...p} /></>}
      {name === "partners" && <><path d="M4 20V7.5L10 4v16M10 20h10V10l-6-2.5" {...p} /><path d="M6.8 9h.01M6.8 12.5h.01M6.8 16h.01M13.5 12.5h3M13.5 16h3" {...p} /></>}
      {name === "approvals" && <><path d="M12 3.5 19 6v5.5c0 4.2-3 7.4-7 9-4-1.6-7-4.8-7-9V6z" {...p} /><path d="m8.8 12 2.2 2.2 4.4-4.4" {...p} /></>}
      {name === "staff" && <><circle cx="9" cy="8.5" r="3.2" {...p} /><path d="M3 19.5a6 6 0 0 1 12 0" {...p} /><path d="M15.5 5.6a3.2 3.2 0 0 1 0 6M17.5 14.2a6 6 0 0 1 3.5 5.3" {...p} /></>}
      {name === "globe" && <><circle cx="12" cy="12" r="8.5" {...p} /><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.3 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.3-3.5-8.5s1-5.9 3.5-8.5z" {...p} /></>}
      {name === "inbox" && <><path d="M4 13.5 6.5 5h11l2.5 8.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" {...p} /><path d="M4 13.5h4.5l1.5 2.5h4l1.5-2.5H20" {...p} /></>}
      {name === "ext" && <path d="M14 4h6v6M20 4l-9 9M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" {...p} />}
      {name === "grid" && <><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" {...p} /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" {...p} /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" {...p} /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" {...p} /></>}
      {name === "won" && <><circle cx="12" cy="12" r="8.5" {...p} /><path d="M7.5 8.5l2 7 2.5-6 2.5 6 2-7M7 11.5h10" {...p} /></>}
      {name === "pen" && <><path d="M4 20h4L19 9l-4-4L4 16z" {...p} /><path d="m13.5 6.5 4 4" {...p} /></>}
      {name === "price" && <><path d="M4 12.5V5a1 1 0 0 1 1-1h7.5l7.5 7.5-8.5 8.5z" {...p} /><circle cx="8.5" cy="8.5" r="1.4" {...p} /></>}
      {name === "logout" && <path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14M10 16l-4-4 4-4M6 12h10" {...p} />}
      {name === "menu" && <path d="M4 7h16M4 12h16M4 17h16" {...p} />}
      {name === "close" && <path d="M6 6l12 12M18 6 6 18" {...p} />}
      {name === "phone" && <path d="M5 4.5h3l1.5 4-2 1.3a11 11 0 0 0 5.7 5.7l1.3-2 4 1.5v3a2 2 0 0 1-2 2A15.5 15.5 0 0 1 3 6.5a2 2 0 0 1 2-2z" {...p} />}
      {name === "sms" && <><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 3.5V17A2.5 2.5 0 0 1 4 14.5z" {...p} /></>}
      {name === "copy" && <><rect x="8" y="8" width="12" height="12" rx="2.5" {...p} /><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8" {...p} /></>}
      {name === "plus" && <path d="M12 5v14M5 12h14" {...p} />}
      {name === "search" && <><circle cx="11" cy="11" r="6.5" {...p} /><path d="m16 16 4 4" {...p} /></>}
      {name === "refresh" && <><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" {...p} /><path d="M19.5 4.5v4h-4" {...p} /></>}
      {name === "more" && <><circle cx="6" cy="12" r="1.3" {...p} /><circle cx="12" cy="12" r="1.3" {...p} /><circle cx="18" cy="12" r="1.3" {...p} /></>}
      {name === "chev" && <path d="m9.5 6 6 6-6 6" {...p} />}
      {name === "back" && <path d="m14.5 6-6 6 6 6" {...p} />}
      {name === "check" && <path d="m5 12.5 4.5 4.5L19 7.5" {...p} />}
      {name === "clock" && <><circle cx="12" cy="12" r="8" {...p} /><path d="M12 7.5V12l3 2" {...p} /></>}
      {name === "user" && <><circle cx="12" cy="8.5" r="3.5" {...p} /><path d="M5 19.5a7 7 0 0 1 14 0" {...p} /></>}
      {name === "pin" && <><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" {...p} /><circle cx="12" cy="10" r="2.3" {...p} /></>}
      {name === "alert" && <><path d="M12 4 2.8 19.5h18.4z" {...p} /><path d="M12 10v4M12 17h.01" {...p} /></>}
      {name === "doc" && <><path d="M7 3.5h7l4 4V20a.5.5 0 0 1-.5.5h-10A.5.5 0 0 1 7 20z" {...p} /><path d="M14 3.5V8h4M9.5 12.5h5M9.5 16h5" {...p} /></>}
      {name === "lock" && <><rect x="5" y="10.5" width="14" height="10" rx="2" {...p} /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" {...p} /></>}
      {name === "bell" && <><path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" {...p} /><path d="M10 20.5a2 2 0 0 0 4 0" {...p} /></>}
    </svg>
  );
}

// ── 메뉴(구역)마다 고유 색·아이콘. 어느 화면에 있는지 한눈에 알게 한다 ─────────
export type SectionKey = "contract" | "today" | "leads" | "sales" | "sites" | "schedule" | "partners" | "approvals" | "staff" | "site" | "account" | "more";
export const SECTIONS: Record<SectionKey, { label: string; icon: IconName; color: string; tint: string }> = {
  today: { label: "오늘", icon: "today", color: "#3182f6", tint: "#e8f3ff" },
  leads: { label: "상담", icon: "leads", color: "#f76707", tint: "#fff0e5" },
  sales: { label: "영업", icon: "sales", color: "#d6336c", tint: "#ffeef3" },
  sites: { label: "현장", icon: "sites", color: "#0c8f62", tint: "#e3f6ee" },
  schedule: { label: "일정", icon: "schedule", color: "#7048e8", tint: "#f0ebff" },
  partners: { label: "업체", icon: "partners", color: "#4263eb", tint: "#edf1ff" },
  approvals: { label: "승인함", icon: "approvals", color: "#e67700", tint: "#fff3e0" },
  staff: { label: "직원·권한", icon: "staff", color: "#5c677d", tint: "#eef0f4" },
  site: { label: "홈페이지", icon: "globe", color: "#1098ad", tint: "#e3f8fb" },
  account: { label: "내 계정", icon: "user", color: "#5c677d", tint: "#eef0f4" },
  more: { label: "전체", icon: "grid", color: "#4e5968", tint: "#eef0f4" },
  contract: { label: "계약·견적", icon: "doc", color: "#8b6343", tint: "#f6efe6" },
};
export function sectionOf(path: string): SectionKey {
  const p = path.replace(/^\/admin-demo/, "/admin");
  if (p === "/admin" || p === "/admin/") return "today";
  for (const k of ["leads", "sales", "sites", "schedule", "partners", "approvals", "staff", "site", "account"] as const) {
    if (p === `/admin/${k}` || p.startsWith(`/admin/${k}/`)) return k;
  }
  return "more";
}
/** 구역 아이콘 타일(색 바탕 위 아이콘) */
export function SectionBadge({ section, size = 40 }: { section: SectionKey; size?: number }) {
  const sc = SECTIONS[section];
  return (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-xl" style={{ width: size, height: size, background: sc.tint, color: sc.color }}>
      <Icon name={sc.icon} size={Math.round(size * 0.55)} />
    </span>
  );
}

// ── 화면 틀 ────────────────────────────────────────────────────────────────
/** 화면 하나를 감싼다(옆 여백 16, 묶음 사이 24, 아래 탭 높이만큼 비움) */
export function Page({ children, narrow, wide }: { children: React.ReactNode; narrow?: boolean; /** PC(큰 화면)에서 넓게: 두 줄 배치용 */ wide?: boolean }) {
  return <div className={`mx-auto grid ${narrow ? "max-w-lg" : wide ? "max-w-2xl wide:max-w-5xl" : "max-w-2xl"} gap-6 px-4 pb-32 pt-5 text-[#191f28]`}>{children}</div>;
}

/** PC에서 두 칸으로 넓게 쓰는 목록 화면(위 막대 폭도 이것에 맞춘다) */
export const WIDE_SECTIONS = ["today", "leads", "sales", "sites", "schedule", "partners"] as const;

/** 목록 화면 PC 배치: 왼쪽(찾기·거르기·요약, 스크롤해도 붙어 있음) / 오른쪽(목록). 휴대폰은 위아래 한 줄. */
export function ListLayout({ side, children }: { side: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid gap-6 wide:grid-cols-[300px_minmax(0,1fr)] wide:items-start wide:gap-8">
      <aside className="grid min-w-0 gap-3 wide:sticky wide:top-[72px]">{side}</aside>
      <div className="grid min-w-0 gap-6">{children}</div>
    </div>
  );
}

/** 상세 화면 PC 배치: 왼쪽(할 일·소식·내용) / 오른쪽(정보·기록, 붙어 있음).
 *  휴대폰은 한 줄이고, 순서는 각 칸의 Slot n(1부터)대로 지금과 같게 둔다. */
export function DetailLayout({ main, side }: { main: React.ReactNode; side: React.ReactNode }) {
  return (
    <div className="contents wide:grid wide:grid-cols-[minmax(0,1fr)_360px] wide:items-start wide:gap-8">
      <div className="contents wide:grid wide:min-w-0 wide:gap-6">{main}</div>
      <div className="contents wide:sticky wide:top-[72px] wide:grid wide:min-w-0 wide:gap-6">{side}</div>
    </div>
  );
}
const SLOT_ORDER = ["order-1", "order-2", "order-3", "order-4", "order-5", "order-6", "order-7", "order-8", "order-9", "order-10", "order-11", "order-12"];
/** DetailLayout 안의 한 덩어리. n = 휴대폰에서의 순서 */
export function Slot({ n, children }: { n: number; children: React.ReactNode }) {
  return <div className={`${SLOT_ORDER[Math.min(Math.max(n, 1), 12) - 1]} grid min-w-0 gap-6 empty:hidden wide:order-none`}>{children}</div>;
}

/** 화면 머리: (뒤로) · 구역 표시 · 큰 제목 · 회색 한 줄 · 오른쪽 작은 버튼.
 *  버튼 강조색은 진녹 하나. 어느 메뉴인지는 구역 색·아이콘으로: 목록 화면은 큰 제목 옆 아이콘 타일, 상세 화면은 '‹ 구역' 색 칩. */
export function PageHead({ title, sub, back, right, eyebrow, section, badge }: { title: React.ReactNode; sub?: React.ReactNode; back?: { href: string; label: string; /** PC 위 메뉴에 바로 있는 화면이면 PC에서는 숨김 */ pcHide?: boolean }; right?: React.ReactNode; eyebrow?: React.ReactNode; section?: SectionKey; badge?: boolean }) {
  const sc = section ? SECTIONS[section] : null;
  // 목록 화면(뒤로 없음)과 badge 준 화면은 큰 제목 옆에 구역 아이콘 타일, 상세 화면은 위 '‹ 구역' 색 칩
  const showBadge = badge ?? !back;
  return (
    <header className="grid gap-1">
      {back && (
        <Link href={back.href} className={sc && !showBadge
          // 상세 화면: '‹ 상담'을 그 구역 색 칩으로(어느 메뉴 안에 있는지)
          ? "inline-flex min-h-9 items-center gap-1 justify-self-start rounded-full py-1 pl-2 pr-3 text-[14px] font-bold active:opacity-80"
          : `-ml-2 inline-flex min-h-11 items-center gap-0.5 justify-self-start rounded-lg px-1.5 text-[15px] font-semibold text-[#4e5968] active:bg-white ${back.pcHide ? "wide:hidden" : ""}`}
          style={sc && !showBadge ? { background: sc.tint, color: sc.color } : undefined} >
          <Icon name="back" size={sc && !showBadge ? 16 : 20} />{back.label}
        </Link>
      )}
      {eyebrow && <div className="text-[13px] font-semibold text-[#8b95a1]">{eyebrow}</div>}
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {sc && showBadge && <SectionBadge section={section!} size={44} />}
          <h1 className="min-w-0 break-keep text-[26px] font-bold leading-[34px] tracking-[-0.02em]">{title}</h1>
        </div>
        {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
      </div>
      {sub && <p className="text-[15px] leading-snug text-[#6b7684]">{sub}</p>}
    </header>
  );
}

/** 여러 줄을 묶은 흰 카드. title은 카드 위 작은 머리말, aside는 오른쪽 작은 링크 */
export function Group({ title, aside, footer, children, id }: { title?: React.ReactNode; aside?: React.ReactNode; footer?: React.ReactNode; children: React.ReactNode; id?: string; /** 예전 호환(쓰지 않음) */ icon?: SectionKey }) {
  return (
    <section id={id} className="grid scroll-mt-28 gap-2">
      {(title || aside) && (
        <div className="flex items-baseline justify-between px-1">
          {title && <h2 className="flex items-center gap-1.5 text-[15px] font-bold text-[#191f28]">{title}</h2>}
          {aside && <div className="text-[14px] font-medium text-[#6b7684]">{aside}</div>}
        </div>
      )}
      <ul className="divide-y divide-[#f2f4f6] overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(17,24,39,0.05)]">{children}</ul>
      {footer && <p className="px-1 text-[13px] leading-snug text-[#8b95a1]">{footer}</p>}
    </section>
  );
}

/** 상태칩: 짧은 말 하나 */
export function Chip({ tone = "neutral", children }: { tone?: ChipTone; children: React.ReactNode }) {
  return <span className={`inline-flex h-6 shrink-0 items-center rounded-md px-2 text-[12px] font-semibold ${CHIP[tone]}`}>{children}</span>;
}

/** 목록 한 줄. href나 onClick이 있으면 누를 수 있고 오른쪽에 › 가 붙는다 */
export function Row({ title, sub, right, rightSub, tone, href, onClick, strong, lead, chip, meta, action, selected }: {
  title: React.ReactNode; sub?: React.ReactNode; right?: React.ReactNode; rightSub?: React.ReactNode; tone?: Tone; href?: string; onClick?: () => void; strong?: boolean;
  /** 왼쪽 아이콘·동그라미 */ lead?: React.ReactNode;
  /** 제목 앞 상태칩 */ chip?: { text: string; tone: ChipTone };
  /** 회색 둘째 줄 아래 더 작은 셋째 줄 */ meta?: React.ReactNode;
  /** 오른쪽 작은 버튼(전화 등). 누르면 줄 이동은 안 한다 */ action?: React.ReactNode;
  /** 고르는 목록에서 지금 고른 줄: › 대신 ✓ (고르지 않은 줄은 false) */ selected?: boolean;
}) {
  const body = (
    <>
      {lead ?? (tone && <span aria-hidden className={`mt-[8px] h-2 w-2 shrink-0 self-start rounded-full ${DOT[tone]}`} />)}
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          {chip && <Chip tone={chip.tone}>{chip.text}</Chip>}
          <span className={`truncate text-[16px] ${strong ? "font-bold" : "font-semibold"} text-[#191f28]`}>{title}</span>
        </span>
        {sub && <span className="mt-0.5 block text-[14px] leading-snug text-[#6b7684]">{sub}</span>}
        {meta && <span className="mt-0.5 block text-[13px] leading-snug text-[#8b95a1]">{meta}</span>}
      </span>
      {(right || rightSub) && (
        <span className="shrink-0 text-right">
          {right && <span className="block text-[15px] font-semibold tabular-nums text-[#191f28]">{right}</span>}
          {rightSub && <span className="block text-[13px] text-[#8b95a1]">{rightSub}</span>}
        </span>
      )}
      {selected !== undefined
        ? (selected ? <Icon name="check" size={20} className="shrink-0 text-[#23392f]" /> : <span aria-hidden className="w-5 shrink-0" />)
        : (href || onClick) && !action && <Icon name="chev" size={18} className="shrink-0 text-[#c9ced4]" />}
    </>
  );
  const cls = `flex min-h-[60px] w-full items-center gap-3 px-4 py-3.5 text-left ${selected ? "bg-[#f7faf8]" : ""}`;
  return (
    <li className={action ? "flex items-center" : undefined}>
      {href ? <Link href={href} className={`${cls} transition-colors active:bg-[#f2f4f6] ${action ? "min-w-0 flex-1 pr-2" : ""}`}>{body}</Link>
        : onClick ? <button type="button" onClick={onClick} className={`${cls} transition-colors active:bg-[#f2f4f6] ${action ? "min-w-0 flex-1 pr-2" : ""}`}>{body}</button>
        : <div className={`${cls} ${action ? "min-w-0 flex-1 pr-2" : ""}`}>{body}</div>}
      {action && <div className="shrink-0 pr-4">{action}</div>}
    </li>
  );
}

/** 위쪽 탭 (2~4개) */
export function Segmented<T extends string>({ items, value, onChange, label }: { items: { key: T; label: string; count?: number; quiet?: boolean }[]; value: T; onChange: (k: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="grid rounded-xl bg-[#e5e8eb] p-1" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((t) => (
        <button key={t.key} type="button" role="tab" aria-selected={value === t.key} onClick={() => onChange(t.key)}
          className={`h-9 rounded-lg text-[14px] font-semibold ${value === t.key ? "bg-white text-[#191f28] shadow-[0_1px_2px_rgba(0,0,0,0.08)]" : "text-[#6b7684]"}`}>
          {t.label}{t.count ? <span className={`ml-1 tabular-nums ${t.quiet ? "text-[#8b95a1]" : "text-[#f04452]"}`}>{t.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** 걸러 보기 칩(5개 이상이면 옆으로 넘김). 고른 칩은 진녹 */
export function FilterChips<T extends string>({ items, value, onChange, label }: { items: { key: T; label: string; count?: number; hot?: boolean }[]; value: T; onChange: (k: T) => void; label: string }) {
  // 고른 칩이 화면 밖(오른쪽)에 있으면 보이게 옮긴다(페이지는 움직이지 않게 가로만)
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    const on = el?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!el || !on || el.scrollWidth <= el.clientWidth) return;
    const left = on.offsetLeft - el.offsetLeft;
    if (left < el.scrollLeft || left + on.offsetWidth > el.scrollLeft + el.clientWidth - 28) el.scrollLeft = Math.max(0, left - 16);
  }, [value]);
  return (
    <div ref={box} role="tablist" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] [mask-image:linear-gradient(to_right,#000_calc(100%-28px),transparent)] wide:mx-0 wide:flex-wrap wide:overflow-visible wide:px-0 wide:[mask-image:none]">
      {items.map((t) => {
        const on = value === t.key;
        return (
          <button key={t.key} type="button" role="tab" aria-selected={on} onClick={() => onChange(t.key)}
            className={`inline-flex h-10 shrink-0 items-center gap-1 rounded-full px-4 text-[14px] font-semibold ${on ? "bg-[#23392f] text-white" : "bg-white text-[#4e5968] ring-1 ring-[#e5e8eb]"}`}>
            {t.label}
            {t.count ? <span className={`tabular-nums ${on ? "text-white/80" : t.hot ? "text-[#f04452]" : "text-[#8b95a1]"}`}>{t.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/** 목록 화면 오른쪽 위 '+ 새 ○○' 버튼. 새로 만들기는 모든 목록에서 이 자리·이 모양 하나 */
export function AddButton({ label: text, onClick, href }: { label: string; onClick?: () => void; href?: string }) {
  const cls = `${smallBtn} pl-2.5 pr-3.5`;
  const inner = <><Icon name="plus" size={18} />{text}</>;
  return href ? <Link href={href} className={cls}>{inner}</Link> : <button type="button" onClick={onClick} className={cls}>{inner}</button>;
}

/** 작은 고르기(담당 같은 둘째 거르기). 단계 칩보다 한 단계 가볍게 */
export function MiniChips<T extends string>({ items, value, onChange, label: lb }: { items: { key: T; label: string }[]; value: T; onChange: (k: T) => void; label: string }) {
  return (
    <div role="group" aria-label={lb} className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-[13px] font-semibold text-[#8b95a1]">{lb}</span>
      {items.map((t) => (
        <button key={t.key} type="button" aria-pressed={value === t.key} onClick={() => onChange(t.key)}
          className={`h-8 rounded-full px-3 text-[13px] font-semibold ${value === t.key ? "bg-[#eaf1ec] text-[#23392f] ring-1 ring-[#23392f]" : "bg-white text-[#4e5968] ring-1 ring-[#e5e8eb]"}`}>{t.label}</button>
      ))}
    </div>
  );
}

/** 전화번호 한 줄 + 전화(큰 버튼)·문자. 상담·영업·직원·업체 상세에서 똑같이 쓴다 */
export function ContactBar({ phone, name, onCopy, smsBody }: { phone: string; name?: string; onCopy?: () => void; smsBody?: string }) {
  const digits = phone.replace(/[^0-9]/g, "");
  return (
    <div className="grid gap-3 rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(17,24,39,0.05)]">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          {name && <p className="truncate text-[13px] font-semibold text-[#8b95a1]">{name}</p>}
          <p className="text-[19px] font-bold tabular-nums tracking-[-0.01em] text-[#191f28]">{fmtPhone(phone)}</p>
        </div>
        {onCopy && <button type="button" onClick={onCopy} className={`${smallGhost} shrink-0`}><Icon name="copy" size={16} />복사</button>}
      </div>
      <div className="grid grid-cols-[2fr_1fr] gap-2">
        <a href={`tel:${digits}`} className={btn}><Icon name="phone" size={18} />전화</a>
        <a href={`sms:${digits}${smsBody ? `?body=${encodeURIComponent(smsBody)}` : ""}`} className={ghost}><Icon name="sms" size={18} />문자</a>
      </div>
    </div>
  );
}

/** 찾기 칸 */
export function SearchBox({ value, onChange, placeholder, label: lb }: { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <label className="relative block">
      <span className="sr-only">{lb}</span>
      <Icon name="search" size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8b95a1]" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        className="block h-11 w-full rounded-xl bg-white pl-10 pr-3 text-[15px] text-[#191f28] outline-none ring-1 ring-[#e5e8eb] placeholder:text-[#b0b8c1] focus:ring-[#23392f]" />
    </label>
  );
}

/** 할 일 하나를 크게: 머리말·설명 한 줄과 버튼 */
export function NextCard({ title, text, tone = "none", action }: { title?: string; text: React.ReactNode; tone?: Tone; action?: React.ReactNode }) {
  return (
    <div className="grid gap-3 rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(17,24,39,0.05)]">
      <div>
        <p className={`flex items-center gap-1.5 text-[13px] font-bold ${tone === "urgent" ? "text-[#d22030]" : tone === "wait" ? "text-[#a35c00]" : tone === "done" ? "text-[#0e7a3e]" : "text-[#8b95a1]"}`}>
          <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${DOT[tone]}`} />{title ?? "다음 할 일"}
        </p>
        <p className="mt-1 text-[16px] font-semibold leading-snug text-[#191f28]">{text}</p>
      </div>
      {action && <div className="grid gap-2 md:flex md:flex-wrap md:[&>*]:w-auto md:[&>*]:min-w-[200px]">{action}</div>}
    </div>
  );
}

/** 큰 숫자 칸들(2~3칸) */
export function Stats({ items }: { items: { label: string; value: React.ReactNode; href?: string; tone?: Tone; sub?: string }[] }) {
  return (
    <ul className="grid gap-2" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((s) => {
        const inner = (
          <>
            <span className="text-[13px] font-semibold text-[#6b7684]">{s.label}</span>
            <span className={`mt-1 text-[26px] font-bold leading-none tabular-nums ${s.tone === "urgent" ? "text-[#d22030]" : "text-[#191f28]"}`}>{s.value}</span>
            {s.sub && <span className="mt-1 text-[12px] text-[#8b95a1]">{s.sub}</span>}
          </>
        );
        return (
          <li key={s.label}>
            {s.href ? <Link href={s.href} className="flex h-full flex-col rounded-2xl bg-white p-3.5 shadow-[0_1px_3px_rgba(17,24,39,0.05)] transition-transform active:scale-[0.98]">{inner}</Link>
              : <div className="flex h-full flex-col rounded-2xl bg-white p-3.5 shadow-[0_1px_3px_rgba(17,24,39,0.05)]">{inner}</div>}
          </li>
        );
      })}
    </ul>
  );
}

/** 전화·문자·복사 같은 바로 하기 줄(아이콘 + 글자) */
export function QuickActions({ items }: { items: { label: string; icon: IconName; href?: string; onClick?: () => void; primary?: boolean; disabled?: boolean }[] }) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
      {items.map((a) => {
        const cls = `flex h-[60px] flex-col items-center justify-center gap-1 rounded-2xl text-[13px] font-semibold transition-transform ${a.primary ? "bg-[#e5f6ec] text-[#0e7a3e]" : "bg-white text-[#191f28] shadow-[0_1px_3px_rgba(17,24,39,0.05)]"} ${a.disabled ? "opacity-40" : "active:scale-[0.97]"}`;
        const inner = <><Icon name={a.icon} size={20} />{a.label}</>;
        return a.href && !a.disabled ? <a key={a.label} href={a.href} className={cls}>{inner}</a>
          : <button key={a.label} type="button" disabled={a.disabled} onClick={a.onClick} className={cls}>{inner}</button>;
      })}
    </div>
  );
}

/** 빈 화면. kind: done(할 일 끝, 초록 체크) · search(찾는 게 없음) · empty(아직 없음). 안 주면 제목으로 고른다 */
export function Empty({ title, text, action, kind }: { title: string; text?: string; action?: React.ReactNode; kind?: "done" | "search" | "empty" }) {
  const k = kind ?? (/찾는|찾을 수/.test(title) ? "search" : /할 일|처리할|승인할|연락할 곳/.test(title) ? "done" : "empty");
  const look = { done: { icon: "check" as IconName, bg: "#e5f6ec", fg: "#0e7a3e" }, search: { icon: "search" as IconName, bg: "#f2f4f6", fg: "#6b7684" }, empty: { icon: "inbox" as IconName, bg: "#f2f4f6", fg: "#6b7684" } }[k];
  return (
    <div className="grid justify-items-center gap-1 rounded-2xl bg-white px-6 py-10 text-center">
      <span aria-hidden className="grid h-12 w-12 place-items-center rounded-full" style={{ background: look.bg, color: look.fg }}><Icon name={look.icon} size={24} /></span>
      <p className="mt-2.5 text-[16px] font-bold text-[#191f28]">{title}</p>
      {text && <p className="max-w-[280px] text-[14px] leading-relaxed text-[#8b95a1]">{text}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

/** 알림 한 줄(오류·안내). 배경색으로만 구분 */
export function Notice({ tone = "neutral", children }: { tone?: "neutral" | "danger" | "warn" | "success"; children: React.ReactNode }) {
  const c = { neutral: "bg-white text-[#4e5968]", danger: "bg-[#ffeeee] text-[#b0182a]", warn: "bg-[#fff4e0] text-[#7a4500]", success: "bg-[#e5f6ec] text-[#0b6332]" }[tone];
  return <p className={`rounded-xl px-4 py-3 text-[14px] leading-snug ${c}`} role={tone === "danger" ? "alert" : "status"}>{children}</p>;
}

/** 불러오기 실패: 이유 한 줄 + 다시 시도(+ 돌아갈 곳). 이유가 연결 문제가 아니면(권한·없는 문서) '연결 확인' 말은 빼요 */
export function ErrorState({ text = "불러오지 못했어요", hint, onRetry, back }: { text?: string; hint?: string; onRetry?: () => void; back?: { href: string; label: string } }) {
  const net = /연결|인터넷|불러오지 못/.test(text);
  const line = hint ?? (net ? (/연결|인터넷/.test(text) ? "잠깐 뒤 다시 해 보세요." : "인터넷 연결을 확인하고 다시 해 보세요.") : "계속 이러면 관리자에게 알려 주세요.");
  return (
    <div className="grid justify-items-center gap-1 rounded-2xl bg-white px-6 py-10 text-center" role="alert">
      <span aria-hidden className="grid h-12 w-12 place-items-center rounded-full bg-[#ffeeee] text-[#d22030]"><Icon name="alert" size={24} /></span>
      <p className="mt-2.5 max-w-[300px] text-[16px] font-bold leading-snug text-[#191f28]">{text}</p>
      <p className="max-w-[300px] text-[14px] text-[#8b95a1]">{line}</p>
      {(onRetry || back) && (
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {onRetry && <button type="button" onClick={onRetry} className={smallGhost}><Icon name="refresh" size={16} />다시 시도</button>}
          {back && <Link href={back.href} className={smallGhost}>{back.label}{particle(back.label, "로")} 돌아가기</Link>}
        </div>
      )}
    </div>
  );
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <ul className="grid gap-px overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(17,24,39,0.05)]" aria-label="불러오는 중" aria-busy="true">
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i} className="grid gap-2 px-4 py-4"><span className="h-4 w-2/3 animate-pulse rounded bg-[#f2f4f6]" /><span className="h-3 w-1/2 animate-pulse rounded bg-[#f2f4f6]" /></li>
      ))}
    </ul>
  );
}

/** 아래에서 올라오는 시트. 입력과 자세한 내용은 모두 여기서 */
export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    window.addEventListener("keydown", onKey);
    panel.current?.focus();
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-labelledby={id}>
      <button type="button" aria-label="닫기" className="ds-fade absolute inset-0 bg-black/45" onClick={onClose} />
      <div ref={panel} tabIndex={-1} className="ds-sheet relative flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-[24px] bg-[#f2f4f6] shadow-[0_-8px_30px_rgba(0,0,0,0.12)] outline-none md:rounded-[24px]">
        <div aria-hidden className="mx-auto mt-2 h-1 w-10 rounded-full bg-[#d1d6db] md:hidden" />
        <div className="flex items-center justify-between gap-2 px-5 pb-2 pt-3">
          <h2 id={id} className="text-[19px] font-bold text-[#191f28]">{title}</h2>
          <button type="button" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full bg-[#e5e8eb] text-[#4e5968] transition-transform active:scale-95" aria-label="닫기"><Icon name="close" size={20} /></button>
        </div>
        <div className="grid gap-4 overflow-y-auto px-5 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-2">{children}</div>
      </div>
    </div>
  );
}

/** '⋯' 버튼 하나로 드문 일들을 모은다(시트로 열림) */
export function MoreMenu({ title = "더보기", items }: { title?: string; items: ({ label: string; sub?: string; onClick?: () => void; href?: string; danger?: boolean } | false | null | undefined)[] }) {
  const [open, setOpen] = useState(false);
  const shown = items.filter(Boolean) as { label: string; sub?: string; onClick?: () => void; href?: string; danger?: boolean }[];
  if (!shown.length) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={title} className="grid h-11 w-11 place-items-center rounded-full bg-white text-[#4e5968] ring-1 ring-[#e5e8eb] active:bg-[#f2f4f6]">
        <Icon name="more" size={20} />
      </button>
      <Sheet open={open} title={title} onClose={() => setOpen(false)}>
        <ul className="divide-y divide-[#f2f4f6] overflow-hidden rounded-2xl bg-white">
          {shown.map((x) => (
            <Row key={x.label} title={x.danger ? <span className="text-[#d22030]">{x.label}</span> : x.label} sub={x.sub} href={x.href}
              onClick={x.onClick ? () => { setOpen(false); x.onClick!(); } : undefined} />
          ))}
        </ul>
      </Sheet>
    </>
  );
}

/** 이름에 이미 '팀장'이 있으면 또 붙이지 않는다 */
export const crewText = (n: string) => (/팀장$/.test(n) ? n : `${n} 팀장`);

export const wonText = (n: number | null | undefined) => `${Math.round(Number(n) || 0).toLocaleString("ko-KR")}원`;

// ── 확인창·알림 토스트(브라우저 기본 confirm/alert 대신) ─────────────────────────
type AskOpts = { title: string; text?: React.ReactNode; ok?: string; cancel?: string; danger?: boolean };
type AskReq = AskOpts & { resolve: (v: boolean) => void };
type ToastReq = { id: number; text: string; tone: "success" | "danger" | "neutral" };
const bus = { ask: null as null | ((r: AskReq) => void), toast: null as null | ((t: ToastReq) => void) };
let toastSeq = 0;
/** 되돌리기 어려운 일 전에 묻는다. 화면에 DialogHost가 없으면 브라우저 기본창으로 */
export function ask(o: AskOpts): Promise<boolean> {
  return new Promise((resolve) => {
    if (bus.ask) bus.ask({ ...o, resolve });
    else resolve(typeof window !== "undefined" && window.confirm(`${o.title}${typeof o.text === "string" ? `\n${o.text}` : ""}`));
  });
}
/** 아래에 잠깐 뜨는 알림(저장했어요 등) */
export function toast(text: string, tone: ToastReq["tone"] = "success") {
  bus.toast?.({ id: ++toastSeq, text, tone });
}
/** 관리 화면 맨 바깥에 한 번 둔다 */
export function DialogHost() {
  const [req, setReq] = useState<AskReq | null>(null);
  const [toasts, setToasts] = useState<ToastReq[]>([]);
  const okRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    bus.ask = (r) => setReq(r);
    bus.toast = (t) => { setToasts((x) => [...x.slice(-1), t]); window.setTimeout(() => setToasts((x) => x.filter((y) => y.id !== t.id)), 2600); };
    return () => { bus.ask = null; bus.toast = null; };
  }, []);
  useEffect(() => {
    if (!req) return;
    // 지우기처럼 되돌릴 수 없는 일은 '취소'에 먼저 초점(엔터 한 번에 지워지지 않게)
    (req.danger ? cancelRef : okRef).current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") done(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  function done(v: boolean) { req?.resolve(v); setReq(null); }
  const titleId = useId();
  return (
    <>
      {req && (
        <div className="fixed inset-0 z-[60] grid place-items-center px-6" role="alertdialog" aria-modal="true" aria-labelledby={titleId}>
          <button type="button" aria-label="닫기" className="ds-fade absolute inset-0 bg-black/45" onClick={() => done(false)} />
          <div className="ds-pop relative w-full max-w-[340px] rounded-[22px] bg-white p-5 shadow-[0_12px_40px_rgba(0,0,0,0.18)]">
            <h2 id={titleId} className="text-[19px] font-bold leading-snug text-[#191f28]">{req.title}</h2>
            {req.text && <div className="mt-2 text-[15px] leading-relaxed text-[#4e5968]">{req.text}</div>}
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button ref={cancelRef} type="button" onClick={() => done(false)} className={ghost}>{req.cancel ?? "취소"}</button>
              <button ref={okRef} type="button" onClick={() => done(true)} className={req.danger ? `${btn} bg-[#f04452] active:bg-[#d22030]` : btn}>{req.ok ?? "확인"}</button>
            </div>
          </div>
        </div>
      )}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+64px)] z-[70] grid justify-items-center gap-2 px-4">
        {toasts.map((t) => (
          <p key={t.id} className="ds-toast flex max-w-[440px] items-center gap-2 rounded-2xl bg-[#191f28]/95 px-4 py-3 text-[15px] font-semibold text-white shadow-[0_8px_24px_rgba(0,0,0,0.2)]">
            <span aria-hidden className={`grid h-5 w-5 place-items-center rounded-full ${t.tone === "danger" ? "bg-[#f04452]" : t.tone === "success" ? "bg-[#12a150]" : "bg-[#6b7684]"}`}><Icon name={t.tone === "danger" ? "close" : "check"} size={13} /></span>
            {t.text}
          </p>
        ))}
      </div>
    </>
  );
}

// ── 입력 모양 맞추기 ─────────────────────────────────────────────────────────
/** 01012345678 → 010-1234-5678 (치는 대로) */
export function fmtPhone(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 11);
  if (d.startsWith("02")) return d.length <= 2 ? d : d.length <= 5 ? `${d.slice(0, 2)}-${d.slice(2)}` : d.length <= 9 ? `${d.slice(0, 2)}-${d.slice(2, 5)}-${d.slice(5)}` : `${d.slice(0, 2)}-${d.slice(2, 6)}-${d.slice(6)}`;
  if (d.length <= 3) return d;
  if (d.length <= 7) return `${d.slice(0, 3)}-${d.slice(3)}`;
  if (d.length <= 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
}
/** 전화번호가 다 들어갔는지(비어 있으면 통과) */
export const phoneOk = (v: string) => { const d = v.replace(/\D/g, ""); return d.length === 0 || (d.length >= 9 && d.length <= 11 && d.startsWith("0")); };
/** 1650000 → 1,650,000 (입력칸 보이는 값) */
export const fmtWonInput = (digits: string) => (digits ? Number(digits).toLocaleString("ko-KR") : "");

/** 화면 안내 한 줄: 잘 됐으면 토스트로 잠깐, 안 됐으면 빨간 줄로 남긴다, 복사 못 한 글 같은 건 회색 줄로 */
export function useNotice(initial?: string | null) {
  const [notice, setNotice] = useState<{ text: string; tone: "danger" | "neutral" } | null>(null);
  useEffect(() => { if (initial) toast(initial); }, [initial]);
  return {
    notice,
    ok: (text: string) => { setNotice(null); toast(text); },
    err: (text: string) => setNotice({ text, tone: "danger" }),
    info: (text: string) => setNotice({ text, tone: "neutral" }),
    clear: () => setNotice(null),
  };
}
export function NoticeLine({ n }: { n: { text: string; tone: "danger" | "neutral" } | null }) {
  if (!n) return null;
  return <Notice tone={n.tone}><span className="whitespace-pre-wrap break-all">{n.text}</span></Notice>;
}

/** 2026-12-23 → 12/23 (올해가 아니면 2027/1/8) */
export function shortDate(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  if (!m) return ymd;
  const thisYear = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric" }).format(new Date());
  const md = `${Number(m[2])}/${Number(m[3])}`;
  return m[1] === thisYear ? md : `${m[1]}/${md}`;
}

/** 시각: 12/14 17:54 (관리 화면 어디서나 같은 모양) */
export function whenText(iso: string | null | undefined): string {
  if (!iso) return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${Number(p.month)}/${Number(p.day)} ${p.hour}:${p.minute}`;
}
/** 날짜만: 12/14 */
export function dayText(iso: string | null | undefined): string {
  if (!iso) return "";
  return shortDate(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date(iso)));
}
