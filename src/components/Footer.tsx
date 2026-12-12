import Link from "next/link";
import { SITE, getVisibleBusinessFields } from "@/lib/constants";

export default function Footer() {
  const businessFields = getVisibleBusinessFields();

  return (
    <footer className="border-t border-black/10 bg-white">
      <div className="mx-auto max-w-5xl px-4 py-6 text-xs text-slate-500">
        <p className="dada-foot-brand">{SITE.name} · {SITE.tagline}</p>
        {/* 값이 입력된 사업자정보 항목만 표시하고, 미입력 항목은 빈 라벨도 노출하지 않는다. */}
        {businessFields.length > 0 && (
          <ul className="dada-foot-biz">{businessFields.map((f) => <li key={f.label}>{f.label} {f.value}</li>)}</ul>
        )}
        <p className="mt-1">서비스 지역: {SITE.serviceArea}</p>

        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1">
          <Link href="/about" className="hover:text-brand-navy">
            회사 소개
          </Link>
          <Link href="/privacy" className="hover:text-brand-navy">
            개인정보처리방침
          </Link>
        </div>

        <details className="mt-4">
          <summary className="cursor-pointer">예전 반듯집수리 서비스 자료</summary>
          <p className="mt-2 leading-7">기존 집수리의 가격·패키지·정책입니다. 철거 가격이나 철거 계약 조건으로 적용되지 않습니다.</p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
            <Link href="/services">기존 집수리 서비스</Link>
            <Link href="/reviews">기존 집수리 작업 예시</Link>
          <Link href="/tenant-care/terms" className="hover:text-brand-navy">
            변경·취소·환불 안내
          </Link>
          <Link href="/tenant-care/as" className="hover:text-brand-navy">
            A/S 및 보증 안내
          </Link>
          <Link href="/tenant-care#임차인확인" className="hover:text-brand-navy">
            세입자·주거 케어 필수 확인사항
          </Link>
          </div>
        </details>

        <p className="mt-2">
          © {new Date().getFullYear()} {SITE.name}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
