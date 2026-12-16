"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SITE } from "@/lib/constants";

type R = { status: "paid" | "unverified" | "failed" | "pending"; amount?: number; orderName?: string };

export default function PayDone({ paymentId, code, message }: { paymentId: string; code: string; message: string }) {
  const [r, setR] = useState<R | null>(null);
  useEffect(() => {
    if (code || !paymentId) return;
    fetch(`/api/pay/verify?paymentId=${encodeURIComponent(paymentId)}`).then((x) => x.json()).then(setR).catch(() => setR({ status: "unverified" }));
  }, [paymentId, code]);

  if (code || !paymentId) {
    return (<><h1>결제가 끝나지 않았어요</h1><p className="lede">{message || "결제를 취소했거나 결제창이 닫혔어요."}</p><p style={{ marginTop: 20 }}><Link className="btn brand" href="/pay">다시 결제하기</Link></p></>);
  }
  if (!r) return <><h1>결제 확인 중…</h1><p className="lede">잠시만 기다려 주세요.</p></>;
  if (r.status === "paid") {
    return (<><h1>결제가 끝났어요</h1><p className="lede">{r.orderName} · {(r.amount || 0).toLocaleString("ko-KR")}원. 다다철거가 계약서와 맞춰 확인해요.</p><p className="lede">결제 번호 {paymentId}</p></>);
  }
  return (<><h1>결제를 받았어요</h1><p className="lede">다다철거가 결제 내역을 확인한 뒤 연락드려요. 문의 {SITE.phone}</p><p className="lede">결제 번호 {paymentId}</p></>);
}
