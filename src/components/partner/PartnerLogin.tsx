"use client";

import { useState } from "react";
import Link from "next/link";
import { errorText } from "@/lib/partnerShared";

export default function PartnerLogin() {
  const [login, setLogin] = useState("");
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/partner/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login, pass }),
      });
      const b = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(errorText(b.error));
      window.location.href = "/partners/app";
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : errorText(undefined));
      setBusy(false);
    }
  }

  return (
    <div className="wrap papp-in plogin">
      <form className="pnew card" onSubmit={submit}>
        <div className="pnew-head"><b>업체 로그인</b></div>
        <label>아이디<input autoComplete="username" autoCapitalize="none" value={login} maxLength={20} onChange={(e) => setLogin(e.target.value)} required /></label>
        <label>비밀번호<input type="password" autoComplete="current-password" value={pass} maxLength={200} onChange={(e) => setPass(e.target.value)} required /></label>
        {err && <p className="perr" role="alert">{err}</p>}
        <button type="submit" className="btn dark" disabled={busy}>{busy ? "확인 중…" : "로그인"}</button>
        <p className="papp-help">업체 계정은 다다철거가 확인 뒤 열어 드려요. 아직 없으면 <Link href="/partners#apply">업체 계정 신청</Link>을 남겨 주세요.</p>
      </form>
    </div>
  );
}
