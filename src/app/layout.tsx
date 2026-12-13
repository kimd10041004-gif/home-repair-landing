import type { Metadata } from "next";
import { Geist, Geist_Mono, Noto_Serif_KR } from "next/font/google";
import "./globals.css";
import "./v9.css";
import LegacyServiceNotice from "@/components/LegacyServiceNotice";
import V9Header from "@/components/v9/V9Header";
import V9Footer from "@/components/v9/V9Footer";
import V9Bottom from "@/components/v9/V9Bottom";
import { SITE, getVisibleBusinessFields } from "@/lib/constants";

const editorialSerif = Noto_Serif_KR({
  variable: "--font-editorial-serif",
  weight: ["400", "500"],
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_DESCRIPTION =
  "서울·경기 상가·주택 내부 철거, 부분 철거, 원상복구 상담. 현장 사진과 지역·희망 일정을 보내주세요. 다다철거 010-5094-0961. 서울·경기 외 지역 출장비 20만원.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name} | 서울·경기 실내 철거 상담`, template: `%s | ${SITE.name}` },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  verification: { google: "FKry37Yl3lWRXaDtGbKRN5W0P1Fd_9j8ftAm9G-QwDg", other: { "naver-site-verification": "889f300e8db1c5b8bd3109b0bc9769f83be900d2" } },
  icons: {
    icon: [
      { url: "/dada/favicon.svg?v=dada-20261015", type: "image/svg+xml", sizes: "any" },
      { url: "/icon.png?v=dada-20261015", type: "image/png", sizes: "512x512" },
    ],
    shortcut: "/favicon.ico?v=dada-20261015",
    apple: { url: "/apple-icon.png?v=dada-20261015", type: "image/png", sizes: "180x180" },
  },
  openGraph: {
    type: "website",
    locale: "ko_KR",
    siteName: SITE.name,
    url: SITE.url,
    images: [{ url: "/dada/social.png", width: 1200, height: 630, alt: "다다철거 공간 설명용 그래픽" }],
    title: `${SITE.name} | 서울·경기 실내 철거 상담`,
    description: SITE_DESCRIPTION,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // 구조화 데이터(JSON-LD)에는 실제로 입력된 사업자정보만 포함하고,
  // 미입력 값(사업자등록번호, 주소 등)은 절대 채워 넣지 않는다.
  const businessFields = getVisibleBusinessFields();
  const businessInfoMap = Object.fromEntries(
    businessFields.map((f) => [f.label, f.value])
  );
  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@type": "HomeAndConstructionBusiness",
    "@id": `${SITE.url}/#business`,
    name: SITE.name,
    legalName: businessInfoMap["상호"] ?? SITE.name,
    url: SITE.url,
    description: SITE_DESCRIPTION,
    image: `${SITE.url}/dada/social.png`,
    logo: `${SITE.url}/icon.png`,
    sameAs: [SITE.blogUrl, SITE.instagramUrl, SITE.bloggerUrl, SITE.youtubeUrl],
    telephone: SITE.phone,
    areaServed: ["서울", "경기도"],
    ...(businessInfoMap["대표자"] ? { founder: { "@type": "Person", name: businessInfoMap["대표자"] } } : {}),
  };

  return (
    <html
      lang="ko"
      className={`${geistSans.variable} ${geistMono.variable} ${editorialSerif.variable} h-full antialiased`}
    >
      <head>
        {/* 시안 9 글꼴 */}
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/pretendard@1.3.9/dist/web/static/pretendard.min.css" />
      </head>
      <body className="flex min-h-full flex-col bg-white text-slate-900">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd).replace(/</g, "\\u003c") }}
        />
        {/* 본문 바로가기 링크: 평소에는 화면 밖에 숨어있다가 키보드 포커스를 받으면
            화면 좌상단에 나타난다(최종 개편안 8번). */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand-navy focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-white"
        >
          본문 바로가기
        </a>
        <V9Header />
        {/* 모바일 하단 고정바(안전영역 포함, 버튼 확대로 최대 약 112px)에 본문이 가려지지 않도록 여백 확보 */}
        <main id="main-content" className="flex-1 pb-28 md:pb-0">
          <LegacyServiceNotice />
          {children}
        </main>
        <V9Footer />
        <V9Bottom />
      </body>
    </html>
  );
}

