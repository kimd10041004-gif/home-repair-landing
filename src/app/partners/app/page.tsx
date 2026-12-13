import type { Metadata } from "next";
import PartnerApp from "@/components/partner/PartnerApp";

export const metadata: Metadata = {
  title: "업체 계정",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <div className="v9 v9-page papp">
      <PartnerApp />
    </div>
  );
}
