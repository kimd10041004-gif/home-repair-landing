import type { NextConfig } from "next";

// 최종 개편안 8번: CSP 등 기본 보안 헤더를 사이트 전역에 적용한다.
// 이 프로젝트는 next/font(자체 호스팅), 로컬 정적 이미지, 사진 미리보기용 blob: URL,
// 관리자가 업로드한 Vercel Blob 공개 이미지와 동일 출처(/api/*) 호출을 허용한다.
// YouTube는 사용자 클릭 후 개인정보 보호 강화 모드 iframe으로만 불러온다.
// 카카오톡 채널 링크는 새 탭에서 여는 일반 <a href> 링크일 뿐 iframe/스크립트 삽입이
// 아니므로 별도 CSP 허용이 필요하지 않다.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data: https://*.public.blob.vercel-storage.com",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-src https://www.youtube-nocookie.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

// 관리 화면만: PC 두 화면 나란히(같은 사이트 안에서만 옆 칸에 띄움)와
// 손님께 보내는 견적서 그림 글꼴(견적서 도구와 같은 IBM Plex Sans KR·Noto Serif KR, Google Fonts)을 허용한다.
const ADMIN_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' blob: data: https://*.public.blob.vercel-storage.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "connect-src 'self'",
  "frame-src 'self' https://www.youtube-nocookie.com",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

// 결제 화면만(2026-12-15): 포트원 V2 결제창 스크립트와 PG사(KG이니시스·카카오페이) 결제창 iframe·페이지 이동을 허용한다.
// 결제창은 PG사 화면을 띄우거나 그쪽으로 이동하므로 frame-src·form-action을 https 전체로 연다(이 두 경로에만 적용).
const PG_SCRIPTS = "https://cdn.portone.io https://*.portone.io https://*.inicis.com https://*.kakaopay.com https://*.kakao.com";
const PAY_CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${PG_SCRIPTS}`,
  "style-src 'self' 'unsafe-inline' https:",
  "img-src 'self' blob: data: https:",
  "font-src 'self' data: https:",
  "connect-src 'self' https://*.portone.io",
  "frame-src https:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https:",
].join("; ");

const nextConfig: NextConfig = {
  images: {
    // 관리자가 업로드한 사진(Vercel Blob 공개 URL)을 next/image로 최적화해 표시하기 위함.
    remotePatterns: [
      { protocol: "https", hostname: "i.ytimg.com", pathname: "/vi/**" },
      {
        protocol: "https",
        hostname: "*.public.blob.vercel-storage.com",
      },
    ],
  },
  async rewrites() {
    return [{ source: "/demolition-support", destination: "/demolition-support/index.html" }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: CSP },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
      // 뒤에 오는 같은 이름 헤더가 앞의 것을 덮는다(관리 화면·예시 화면·휴대폰 폭 미리보기만)
      ...["/admin", "/admin/:path*", "/admin-demo", "/admin-demo/:path*", "/partners/demo", "/phone-preview"].map((source) => ({
        source,
        headers: [
          { key: "Content-Security-Policy", value: ADMIN_CSP },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      })),
      ...["/pay/checkout", "/pay/done"].map((source) => ({
        source,
        headers: [{ key: "Content-Security-Policy", value: PAY_CSP }],
      })),
    ];
  },
};

export default nextConfig;
