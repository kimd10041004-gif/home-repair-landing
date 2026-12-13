"use client";

import { useCallback, useEffect, useState } from "react";
import PartnerDashboard from "./PartnerDashboard";
import { errorText, type PartnerHome } from "@/lib/partnerShared";

/** 업체 계정 화면: 로그인 쿠키로 자기 업체 현장만 불러온다. */
export default function PartnerApp() {
  const [home, setHome] = useState<PartnerHome | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/partner/home", { cache: "no-store" });
    if (res.status === 401) {
      window.location.replace("/partners/login");
      return;
    }
    const b = (await res.json().catch(() => ({}))) as PartnerHome & { error?: string };
    if (!res.ok) return setErr(errorText(b.error));
    setErr("");
    setHome({ me: b.me, jobs: b.jobs ?? [] });
  }, []);

  useEffect(() => {
    // 화면이 열릴 때 한 번 불러온다.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (err) return <div className="wrap papp-in"><p className="perr" role="alert">{err}</p><button type="button" className="btn line" onClick={() => void load()}>다시 불러오기</button></div>;
  if (!home) return <div className="wrap papp-in"><p className="pj-empty">불러오는 중…</p></div>;
  return <PartnerDashboard home={home} onReload={() => void load()} />;
}
