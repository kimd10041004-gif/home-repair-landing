// 관리자 메뉴 한 곳: 홈페이지 관리자(이 사이트)와 계약서 앱(admin.bandeutjipsuri.co.kr)을 현장 흐름 순서로 묶는다.

export const CONTRACT_APP = {
  home: "https://admin.bandeutjipsuri.co.kr/",
  quote: "https://admin.bandeutjipsuri.co.kr/quote/",
  prices: "https://admin.bandeutjipsuri.co.kr/prices/",
} as const;

/** 아래 탭(휴대폰)과 위 메뉴(PC)에 함께 쓰는 주 메뉴. 흐름 순서: 오늘 → 상담 → 현장 → 일정 */
export const MAIN_TABS = [
  { href: "/admin", label: "오늘", icon: "today" },
  { href: "/admin/leads", label: "상담", icon: "leads" },
  { href: "/admin/sites", label: "현장", icon: "sites" },
  { href: "/admin/schedule", label: "일정", icon: "schedule" },
  { href: "/admin/more", label: "더보기", icon: "more" },
] as const;

export type MoreLink = { href: string; label: string; desc: string; external?: boolean };
export type MoreGroup = { title: string; note?: string; links: MoreLink[] };

/** 더보기 화면: 흐름 순서(견적·계약 → 업체 → 정산 → 홈페이지)로 나눈다. */
export const MORE_GROUPS: MoreGroup[] = [
  {
    title: "견적·계약",
    note: "계약서 앱이라 로그인이 따로예요.",
    links: [
      { href: CONTRACT_APP.quote, label: "견적서 만들기", desc: "단가표로 견적서를 만들고 대표 승인", external: true },
      { href: CONTRACT_APP.home, label: "계약서·서명", desc: "계약서 보내기, 변경계약, 완료 확인서", external: true },
      { href: CONTRACT_APP.prices, label: "단가표", desc: "철거·설비 단가", external: true },
    ],
  },
  {
    title: "업체",
    note: "두 곳으로 나뉘어 있어요. 합치는 안을 따로 드려요.",
    links: [
      { href: "/admin/partners", label: "업체 계정·일감", desc: "업체 로그인 계정, 업체가 넣은 현장" },
      { href: "https://dada-partner.vercel.app/ptn/", label: "업체 분류·가입·월 정산서", desc: "업체용 사이트: 사업자 확인, 약관 서명, 정산서 확인", external: true },
    ],
  },
  {
    title: "인건비·정산",
    note: "계약서 앱이라 로그인이 따로예요.",
    links: [{ href: CONTRACT_APP.home, label: "일정·인건비·세금", desc: "팀장·일용직 일당, 업체 일감 수수료, 손익", external: true }],
  },
  {
    title: "홈페이지",
    links: [{ href: "/admin/site", label: "홈페이지 내용", desc: "사진·가격·문구·자주 묻는 질문" }],
  },
];

/** 지금 주소가 어느 주 메뉴에 속하는지 */
export function activeTab(path: string): string {
  if (path === "/admin") return "/admin";
  if (path.startsWith("/admin/leads")) return "/admin/leads";
  if (path.startsWith("/admin/sites")) return "/admin/sites";
  if (path.startsWith("/admin/schedule")) return "/admin/schedule";
  return "/admin/more"; // 업체·홈페이지 내용·더보기
}
