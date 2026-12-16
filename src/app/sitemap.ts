import type { MetadataRoute } from "next";

const SITE_URL = "https://www.bandeutjipsuri.co.kr";

export default function sitemap(): MetadataRoute.Sitemap {
  // 예전 반듯집수리 페이지(services, tenant-care, smart-home, airbnb-setup, reviews, guide)는
  // 바닥글의 자료 링크로만 남기고 검색 노출에서는 뺀다. 각 페이지 metadata에도 noindex가 있다.
  const routes = [
    "",
    "/calculator",
    "/demolition-support",
    "/estimate",
    "/about",
    "/partners",
    "/pay",
    "/privacy",
  ];

  return routes.map((route) => ({
    url: `${SITE_URL}${route}`,
  }));
}
