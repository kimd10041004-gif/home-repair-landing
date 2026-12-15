"use client";

import { useState } from "react";
import Link from "next/link";
import { PAY_MAX, PAY_MIN, PORTONE, type PayKind } from "@/lib/payItems";

type Method = "card" | "kakaopay";

declare global {
  interface Window {
    PortOne?: { requestPayment: (req: Record<string, unknown>) => Promise<{ code?: string; message?: string; paymentId?: string } | undefined> };
  }
}

function loadSdk(): Promise<void> {
  if (window.PortOne) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdn.portone.io/v2/browser-sdk.js";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("결제창을 불러오지 못했어요."));
    document.head.appendChild(s);
  });
}

const digits = (v: string) => v.replace(/\D/g, "");

export default function PayCheckout({ kind, itemName }: { kind: PayKind; itemName: string }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [contractNo, setContractNo] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<Method>("card");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const amt = Number(digits(amount) || 0);
  const channelKey = method === "card" ? PORTONE.cardChannel : PORTONE.kakaoChannel;
  const ready = Boolean(channelKey);

  async function pay(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (!name.trim()) return setErr("주문자 이름을 넣어 주세요.");
    if (digits(phone).length < 10) return setErr("휴대폰 번호를 확인해 주세요.");
    if (amt < PAY_MIN || amt > PAY_MAX) return setErr(`결제 금액은 ${PAY_MIN.toLocaleString("ko-KR")}원부터 ${PAY_MAX.toLocaleString("ko-KR")}원까지 넣을 수 있어요.`);
    if (!agree) return setErr("결제 내용과 취소·환불 안내에 동의해 주세요.");
    if (!ready) return setErr("이 결제수단은 아직 연결 중이에요. 카카오톡이나 전화로 문의해 주세요.");
    setBusy(true);
    try {
      await loadSdk();
      const paymentId = `dada-${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      const orderName = contractNo.trim() ? `${itemName} (${contractNo.trim().slice(0, 30)})` : itemName;
      const req: Record<string, unknown> = {
        storeId: PORTONE.storeId,
        channelKey,
        paymentId,
        orderName,
        totalAmount: amt,
        currency: "CURRENCY_KRW",
        payMethod: method === "card" ? "CARD" : "EASY_PAY",
        customer: { fullName: name.trim(), phoneNumber: digits(phone), ...(email.trim() ? { email: email.trim() } : {}) },
        redirectUrl: `${window.location.origin}/pay/done`,
      };
      const res = await window.PortOne!.requestPayment(req);
      if (res?.code) {
        setErr(res.message || "결제가 취소됐어요.");
        setBusy(false);
        return;
      }
      window.location.href = `/pay/done?paymentId=${encodeURIComponent(res?.paymentId || paymentId)}`;
    } catch (x) {
      setErr(x instanceof Error ? x.message : "결제창을 열지 못했어요.");
      setBusy(false);
    }
  }

  return (
    <form className="pay-form card" onSubmit={pay} noValidate>
      <fieldset>
        <legend>주문자 정보</legend>
        <label>이름<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="계약서의 도급인 이름" /></label>
        <label>휴대폰<input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="010-0000-0000" /></label>
        <label>이메일 <small>선택 · 영수증 받을 곳</small><input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" /></label>
        <label>계약서 번호 <small>선택</small><input value={contractNo} onChange={(e) => setContractNo(e.target.value)} placeholder="예: DD-261204-ABCD" /></label>
      </fieldset>

      <fieldset>
        <legend>결제 금액</legend>
        <label>{itemName} 금액 (원)<input value={amount ? Number(digits(amount)).toLocaleString("ko-KR") : ""} onChange={(e) => setAmount(digits(e.target.value))} inputMode="numeric" placeholder="계약서에 적힌 금액" /></label>
        <p className="pay-sum">결제할 금액 <b>{amt.toLocaleString("ko-KR")}원</b></p>
      </fieldset>

      <fieldset>
        <legend>결제수단</legend>
        <div className="pay-methods" role="radiogroup">
          <label className={method === "card" ? "on" : ""}><input type="radio" name="m" checked={method === "card"} onChange={() => setMethod("card")} />신용·체크카드</label>
          <label className={method === "kakaopay" ? "on" : ""}><input type="radio" name="m" checked={method === "kakaopay"} onChange={() => setMethod("kakaopay")} />카카오페이</label>
        </div>
        {!ready && <p className="pay-warn">이 결제수단은 아직 연결 중이에요.</p>}
      </fieldset>

      <label className="pay-agree"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />결제 내용을 확인했고, <Link href="/pay" target="_blank">서비스 제공 기간과 취소·환불 안내</Link>에 동의해요.</label>
      {err && <p className="pay-err" role="alert">{err}</p>}
      <button className="btn brand" type="submit" disabled={busy}>{busy ? "결제창 여는 중…" : `${amt.toLocaleString("ko-KR")}원 결제하기`}</button>
    </form>
  );
}
