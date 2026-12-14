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
  { href: "/admin/sales", label: "영업", icon: "sales" },
  { href: "/admin/sites", label: "현장", icon: "sites" },
  { href: "/admin/schedule", label: "일정", icon: "schedule" },
  { href: "/admin/more", label: "더보기", icon: "more" },
] as const;

/** perm: orgShared.routePerm 모양의 권한(없으면 주소로 판단). root = 사장님만 */
export type MoreLink = { href: string; label: string; desc: string; external?: boolean; perm?: string };
export type MoreGroup = { title: string; note?: string; links: MoreLink[] };

/** 더보기 화면: 흐름 순서(견적·계약 → 업체 → 정산 → 홈페이지)로 나눈다. */
export const MORE_GROUPS: MoreGroup[] = [
  {
    title: "견적·계약",
    note: "계약서 앱에서 열려요. 직원은 관리 화면과 같은 아이디·비밀번호예요.",
    links: [
      { href: CONTRACT_APP.quote, label: "견적서 만들기", desc: "단가표로 견적서를 만들고 대표 승인", external: true, perm: "app.manager" },
      { href: CONTRACT_APP.home, label: "계약서·서명", desc: "계약서 보내기, 변경계약, 완료 확인서", external: true, perm: "app" },
      { href: CONTRACT_APP.prices, label: "단가표", desc: "철거·설비 단가", external: true, perm: "app.manager" },
    ],
  },
  {
    title: "영업",
    links: [{ href: "/admin/sales", label: "영업 연락", desc: "먼저 연락할 업체·고객사, 통화 기록, 다음 연락일" }],
  },
  {
    title: "요청·승인",
    links: [{ href: "/admin/approvals", label: "승인함", desc: "업체 지급·상담 지우기를 요청하고 승인해요" }],
  },
  {
    title: "업체",
    links: [
      { href: "/admin/partners", label: "업체 명부·계정·정산서", desc: "업체 4종 분류, 가입 링크, 월 정산서, 업체 계정, 업체가 맡긴 현장" },
    ],
  },
  {
    title: "인건비·정산",
    note: "계약서 앱에서 열려요. 인건비·세금은 사장님만 봐요.",
    links: [{ href: CONTRACT_APP.home, label: "일정·인건비·세금", desc: "팀장·일용직 일당, 업체 일감 수수료, 손익", external: true, perm: "root" }],
  },
  {
    title: "홈페이지",
    links: [{ href: "/admin/site", label: "홈페이지 내용", desc: "사진·가격·문구·자주 묻는 질문" }],
  },
  {
    title: "직원·권한",
    links: [
      { href: "/admin/staff", label: "직원·역할·조직", desc: "직원 추가·막기, 역할(권한 묶음), 회사·지점·팀, 기록" },
      { href: "/admin/account", label: "내 계정", desc: "누구로 로그인했는지, 비밀번호 바꾸기" },
    ],
  },
];

/** 지금 주소가 어느 주 메뉴에 속하는지 */
export function activeTab(path: string): string {
  if (path === "/admin") return "/admin";
  if (path.startsWith("/admin/leads")) return "/admin/leads";
  if (path.startsWith("/admin/sales")) return "/admin/sales";
  if (path.startsWith("/admin/sites")) return "/admin/sites";
  if (path.startsWith("/admin/schedule")) return "/admin/schedule";
  return "/admin/more"; // 업체·홈페이지 내용·더보기
}

/** 찾기(위 막대)에 넣을 메뉴: 열 수 있는 주 메뉴 + 더보기 메뉴. 같은 주소는 한 번만 */
export function menuEntries(tabs: string[], groups: MoreGroup[]): { label: string; desc?: string; href: string; external?: boolean }[] {
  const out: { label: string; desc?: string; href: string; external?: boolean }[] = [];
  const seen = new Set<string>();
  for (const t of MAIN_TABS) if (tabs.includes(t.href) && t.href !== "/admin/more") { out.push({ label: t.label, href: t.href, desc: TAB_DESC[t.href] }); seen.add(t.href); }
  for (const g of groups) for (const l of g.links) {
    const k = `${l.href}|${l.label}`;
    if (!l.external && seen.has(l.href)) continue;
    if (seen.has(k)) continue;
    seen.add(k); seen.add(l.href);
    out.push({ label: l.label, desc: l.desc, href: l.href, external: l.external });
  }
  out.push({ label: "더보기", desc: "모든 메뉴·알림·로그아웃", href: "/admin/more" });
  return out;
}
const TAB_DESC: Record<string, string> = {
  "/admin": "오늘 할 일·현장 흐름·승인",
  "/admin/leads": "문의·상담 접수함, 직접 넣기",
  "/admin/sales": "먼저 연락할 곳, 통화 기록",
  "/admin/sites": "현장 일지, 공정 체크, 소식 올리기",
  "/admin/schedule": "2주 일정, 팀장 미정·예정일 지남",
};
