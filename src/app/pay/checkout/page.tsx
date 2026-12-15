import type { Metadata } from "next";
import Link from "next/link";
import { PAY_ITEMS, isPayKind } from "@/lib/payItems";
import PayCheckout from "@/components/PayCheckout";

export const metadata: Metadata = {
  title: "결제하기",
  robots: { index: false },
};

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const sp = await searchParams;
  const kind = isPayKind(sp.kind) ? sp.kind : "dep";
  const item = PAY_ITEMS.find((x) => x.kind === kind)!;
  return (
    <div className="v9 v9-page pay">
      <section className="page-h" data-en="CHECKOUT"><div className="wrap narrow" data-en="CHECKOUT">
        <p className="eyebrow"><Link href="/pay">공사대금 결제</Link> · 결제하기</p>
        <h1>{item.name}</h1>
        <p className="lede">{item.desc}</p>
      </div></section>
      <section style={{ paddingTop: 8 }}><div className="wrap narrow">
        <PayCheckout kind={kind} itemName={item.name} />
      </div></section>
    </div>
  );
}
