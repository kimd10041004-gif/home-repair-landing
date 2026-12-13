import V9Home from "@/components/v9/V9Home";
import { SITE } from "@/lib/constants";

export default function HomePage() {
  const websiteJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE.url}/#website`,
    url: `${SITE.url}/`,
    name: SITE.name,
    alternateName: `${SITE.name} · ${SITE.tagline}`,
    inLanguage: "ko-KR",
    publisher: { "@id": `${SITE.url}/#business` },
  };

  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd).replace(/</g, "\\u003c") }} />
    <V9Home />
  </>;
}
