import { Suspense } from "react";
import PartnersAdmin from "./PartnersAdmin";

export const metadata = { title: "업체 관리" };

export default function Page() {
  return (
    <Suspense>
      <PartnersAdmin />
    </Suspense>
  );
}
