// 관리자 메뉴 한 곳: 홈페이지 관리자(이 사이트)와 계약서 앱(admin.bandeutjipsuri.co.kr)을 현장 흐름 순서로 묶는다.

export const CONTRACT_APP = {
  home: "https://admin.bandeutjipsuri.co.kr/",
  quote: "https://admin.bandeutjipsuri.co.kr/quote/",
  prices: "https://admin.bandeutjipsuri.co.kr/prices/",
} as const;

/** 아래 탭(휴대폰)과 위 메뉴(PC)에 함께 쓰는 주 메뉴. 매일 여는 화면만(나머지는 '전체').
 *  실제로 보이는 탭은 맡은 일마다 다르다(orgShared.allowedTabs): 사장님·실장 오늘·상담·현장·일정, 상담 오늘·상담·일정, 영업 오늘·영업·상담, 팀장 오늘·현장·일정. 끝에 늘 '전체'. */
export const MAIN_TABS = [
  { href: "/admin", label: "오늘", icon: "today" },
  { href: "/admin/sales", label: "영업", icon: "sales" },
  { href: "/admin/leads", label: "상담", icon: "leads" },
  { href: "/admin/sites", label: "현장", icon: "sites" },
  { href: "/admin/schedule", label: "일정", icon: "schedule" },
  { href: "/admin/more", label: "전체", icon: "grid" },
] as const;

/** perm: orgShared.routePerm 모양의 권한(없으면 주소로 판단). root = 사장님만.
 *  short: 전체 화면 타일 이름, section: 타일 색·아이콘, icon: 다른 아이콘, count: 타일 위 빨간 숫자(오늘 화면 자료에서) */
export type MoreLink = { href: string; label: string; short?: string; desc: string; external?: boolean; perm?: string; section?: string; icon?: string; count?: "leads" | "sales" | "approvals" | "ptn" };
export type MoreGroup = { title: string; note?: string; links: MoreLink[] };

/** 전체 화면: 일 묶음(일 받기 → 견적·계약 → 현장 → 돈 → 사람·관리). 모든 기능이 여기 한 번씩 있다 */
export const MORE_GROUPS: MoreGroup[] = [
  {
    title: "일 받기",
    links: [
      { href: "/admin/leads", label: "상담", desc: "홈페이지·전화 문의 접수함, 직접 넣기", section: "leads", count: "leads" },
      { href: "/admin/sales", label: "영업 연락", desc: "먼저 연락할 업체·고객사, 통화 기록, 다음 연락일", section: "sales", count: "sales" },
    ],
  },
  {
    title: "견적·계약",
    note: "견적서는 상담 화면에서 쓰면 손님 정보가 채워지고 그 상담에 이어져요. 서명 요청과 추가 공사는 계약서 화면에서 바로 하고, 공사 완료 확인 서명은 계약서 앱에서 해요(관리 화면과 같은 아이디·비밀번호).",
    links: [
      { href: "/admin/docs", label: "계약·견적 한눈에", short: "계약·견적", desc: "계약서·견적서 목록, 서명 진행, 본인인증 기록, 변경 계약·완료 확인", perm: "contract.view|contract.edit|quote.view|quote.edit|site.view", section: "contract", icon: "doc" },
      { href: "/admin/docs/q/new", label: "새 견적서", short: "견적서", desc: "견적서 쓰기, 지난 견적 항목 불러오기, 대표 승인", perm: "quote.edit", section: "contract", icon: "doc" },
      { href: "/admin/docs/c/new", label: "새 계약서", desc: "계약서 쓰기(견적서에서 바로 채우기도 돼요)", perm: "contract.edit", section: "contract", icon: "pen" },
      { href: CONTRACT_APP.quote, label: "견적서 도구", desc: "손님께 보내는 견적서 모양·PDF", external: true, perm: "app.manager", section: "contract", icon: "doc" },
      { href: CONTRACT_APP.home, label: "계약서 앱", desc: "서명 요청 보내기, 변경계약, 완료 확인서", external: true, perm: "app", section: "contract", icon: "pen" },
      { href: CONTRACT_APP.prices, label: "단가표", desc: "철거·설비 단가", external: true, perm: "app.manager", section: "contract", icon: "price" },
    ],
  },
  {
    title: "현장",
    links: [
      { href: "/admin/sites", label: "현장", desc: "현장 일지: 소식·사진, 공정 체크, 고객님 링크", section: "sites" },
      { href: "/admin/schedule", label: "일정", desc: "오늘부터 2주, 팀장 미정·예정일 지난 현장", section: "schedule" },
    ],
  },
  {
    title: "정산·승인",
    note: "인건비·세금은 계약서 앱에서 열리고 사장님만 봐요.",
    links: [
      { href: "/admin/approvals", label: "승인함", desc: "업체 지급·정산 조건·상담 지우기 요청과 승인", section: "approvals", count: "approvals" },
      { href: "/admin/partners?tab=month", label: "업체 정산", desc: "업체별 월 정산서, 지급 기록", section: "partners", icon: "won" },
      { href: CONTRACT_APP.home, label: "인건비·세금", desc: "팀장·일용직 일당, 업체 일감 수수료, 손익", external: true, perm: "root", section: "contract", icon: "won" },
    ],
  },
  {
    title: "사람·관리",
    links: [
      { href: "/admin/staff", label: "직원·권한", desc: "직원 추가·막기, 역할, 회사·지점·팀, 기록", section: "staff" },
      { href: "/admin/partners", label: "업체", desc: "업체·소개처·고객사·외주 4종 분류, 가입 링크, 업체 계정, 업체가 맡긴 현장", section: "partners", count: "ptn" },
      { href: "/admin/site", label: "홈페이지", desc: "사진·가격·문구·자주 묻는 질문", section: "site" },
    ],
  },
];

/** 전체 화면 맨 아래 줄 */
export const ACCOUNT_LINK: MoreLink = { href: "/admin/account", label: "내 계정", desc: "누구로 로그인했는지, 비밀번호 바꾸기, 알림", section: "account" };

/** 지금 주소가 어느 주 메뉴에 속하는지 */
export function activeTab(path: string): string {
  if (path === "/admin") return "/admin";
  if (path.startsWith("/admin/leads")) return "/admin/leads";
  if (path.startsWith("/admin/sales")) return "/admin/sales";
  if (path.startsWith("/admin/sites")) return "/admin/sites";
  if (path.startsWith("/admin/schedule")) return "/admin/schedule";
  return "/admin/more"; // 계약·견적(/admin/docs)도 '전체'에서 연다 // 업체·승인함·직원·홈페이지 등은 모두 '전체'
}

/** 찾기(위 막대)에 넣을 메뉴: 열 수 있는 주 메뉴 + 더보기 메뉴. 같은 주소는 한 번만 */
export function menuEntries(tabs: string[], groups: MoreGroup[]): { label: string; desc?: string; href: string; external?: boolean; icon?: string; section?: string }[] {
  const out: { label: string; desc?: string; href: string; external?: boolean; icon?: string; section?: string }[] = [];
  const seen = new Set<string>();
  // 찾기 메뉴 순서는 '전체'와 같게: 오늘 · 상담 · 영업 · 현장 · 일정
  const order = ["/admin", "/admin/leads", "/admin/sales", "/admin/sites", "/admin/schedule"];
  for (const t of [...MAIN_TABS].sort((a, b) => order.indexOf(a.href) - order.indexOf(b.href))) if (tabs.includes(t.href) && t.href !== "/admin/more") { out.push({ label: t.label, href: t.href, desc: TAB_DESC[t.href] }); seen.add(t.href); }
  for (const g of groups) for (const l of g.links) {
    const k = `${l.href}|${l.label}`;
    if (!l.external && seen.has(l.href)) continue;
    if (seen.has(k)) continue;
    seen.add(k); seen.add(l.href);
    out.push({ label: l.label, desc: l.desc, href: l.href, external: l.external, icon: l.icon, section: l.section });
  }
  out.push({ label: ACCOUNT_LINK.label, desc: ACCOUNT_LINK.desc, href: ACCOUNT_LINK.href });
  out.push({ label: "전체", desc: "모든 메뉴·알림·로그아웃", href: "/admin/more" });
  return out;
}
const TAB_DESC: Record<string, string> = {
  "/admin": "오늘 할 일·현장 흐름·승인",
  "/admin/leads": "문의·상담 접수함, 직접 넣기",
  "/admin/sales": "먼저 연락할 곳, 통화 기록",
  "/admin/sites": "현장 일지, 공정 체크, 소식 올리기",
  "/admin/schedule": "2주 일정, 팀장 미정·예정일 지남",
};
