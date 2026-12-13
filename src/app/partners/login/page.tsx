import type { Metadata } from "next";
import PartnerLogin from "@/components/partner/PartnerLogin";

export const metadata: Metadata = {
  title: "업체 로그인",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <div className="v9 v9-page papp">
      <PartnerLogin />
    </div>
  );
}
