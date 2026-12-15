import type { Metadata } from "next";
import { Suspense } from "react";
import SetupPassword from "./SetupPassword";

// 직원이 처음(또는 잊어버렸을 때) 비밀번호를 정하는 화면. 로그인 없이 열린다(링크 하나로 한 번).
export const metadata: Metadata = { title: "비밀번호 정하기", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

export default function SetupPage() {
  return (
    <Suspense fallback={null}>
      <SetupPassword />
    </Suspense>
  );
}
