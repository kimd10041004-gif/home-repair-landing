import type { Metadata } from "next";
import PayDone from "@/components/PayDone";

export const metadata: Metadata = { title: "결제 결과", robots: { index: false } };

export default async function DonePage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || "";
  return (
    <div className="v9 v9-page pay">
      <section className="page-h" data-en="RESULT"><div className="wrap narrow" data-en="RESULT">
        <PayDone paymentId={one(sp.paymentId)} code={one(sp.code)} message={one(sp.message)} />
      </div></section>
    </div>
  );
}
