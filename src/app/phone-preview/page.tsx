import type { Metadata } from "next";

// 예시 화면을 휴대폰 폭(360·390px)으로 나란히 보는 점검용 화면. 예시(가짜 데이터) 주소만 연다.
export const metadata: Metadata = { title: "휴대폰 폭 미리보기", robots: { index: false, follow: false } };

const OK = /^\/(admin-demo|partners\/demo)(\/|\?|$)/;

export default async function PhonePreview({ searchParams }: { searchParams: Promise<{ p?: string; w?: string; h?: string }> }) {
  const sp = await searchParams;
  const p = sp.p && OK.test(sp.p) && !sp.p.startsWith("//") ? sp.p : "/admin-demo";
  const widths = (sp.w ?? "360,390").split(",").map(Number).filter((n) => n >= 300 && n <= 500).slice(0, 2);
  const h = Math.min(4000, Math.max(600, Number(sp.h) || 800));
  return (
    <main style={{ display: "flex", gap: 16, padding: 12, background: "#e5e8eb", minHeight: "100vh", alignItems: "flex-start", overflowX: "auto" }}>
      {widths.map((w) => (
        <div key={w} style={{ flex: "none" }}>
          <p style={{ margin: "0 0 6px", font: "600 13px system-ui", color: "#4e5968" }}>{w}px</p>
          <iframe title={`${w}px`} src={p} style={{ width: w, height: h, border: 0, borderRadius: 12, background: "#fff" }} />
        </div>
      ))}
    </main>
  );
}
