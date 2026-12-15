import { Suspense } from "react";
import PartnerDetail from "./PartnerDetail";

export const metadata = { title: "업체 상세" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense>
      <PartnerDetail id={id} />
    </Suspense>
  );
}
