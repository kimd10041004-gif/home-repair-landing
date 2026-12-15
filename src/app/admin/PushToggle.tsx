"use client";

import { useEffect, useState } from "react";

type State = "loading" | "unsupported" | "install" | "server-off" | "off" | "on" | "denied";

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

// 사장님 휴대폰 알림 켜기. 아이폰은 홈 화면에 추가한 '다다 관리' 앱에서만 켤 수 있다.
export default function PushToggle() {
  const [state, setState] = useState<State>("loading");
  const [key, setKey] = useState<string | null>(null);
  const [devices, setDevices] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setState(isIos() && !isStandalone() ? "install" : "unsupported");
        return;
      }
      const res = await fetch("/api/admin/push", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
      if (!res?.enabled) { setState("server-off"); return; }
      setKey(res.publicKey);
      setDevices(res.devices ?? 0);
      if (Notification.permission === "denied") { setState("denied"); return; }
      const reg = await navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin" });
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  async function enable() {
    if (!key) return;
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const reg = await navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin" });
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) }));
      const device = `${isIos() ? "아이폰" : /Android/.test(navigator.userAgent) ? "안드로이드" : "PC"} · ${new Date().toLocaleDateString("ko-KR")}`;
      const res = await fetch("/api/admin/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subscription: sub.toJSON(), device }) });
      if (!res.ok) throw new Error();
      setState("on");
      setDevices((d) => d + 1);
      setMsg("이 휴대폰으로 알림을 받습니다.");
    } catch {
      setMsg("알림을 켜지 못했습니다. 잠시 후 다시 눌러 주세요.");
    }
  }

  async function disable() {
    const reg = await navigator.serviceWorker.getRegistration("/admin");
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/admin/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {});
      await sub.unsubscribe().catch(() => {});
    }
    setState("off");
    setMsg("이 휴대폰 알림을 껐습니다.");
  }

  async function test() {
    const r = await fetch("/api/admin/push", { method: "PATCH" }).then((x) => x.json()).catch(() => null);
    setMsg(r ? `시험 알림을 ${r.sent}대에 보냈습니다.${r.failed ? ` (${r.failed}대 실패)` : ""}` : "보내지 못했습니다.");
  }

  if (state === "loading") return <div aria-hidden className="h-[68px] animate-pulse rounded-2xl bg-white" />;
  const box = "grid gap-1 rounded-2xl bg-white p-4 text-[14px] leading-6 text-[#4e5968]";
  if (state === "on")
    return (
      <div className={box}>
        <p className="flex items-center gap-2 text-[16px] font-bold text-[#191f28]"><span aria-hidden className="h-2 w-2 rounded-full bg-[#12a150]" />알림 켜짐</p><p>이 휴대폰으로 새 상담·팀장 소식 알림을 받고 있어요.</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button type="button" onClick={test} className="h-11 rounded-xl bg-[#f2f4f6] text-[14px] font-semibold text-[#191f28]">시험 알림 보내기</button>
          <button type="button" onClick={disable} className="h-11 rounded-xl bg-[#f2f4f6] text-[14px] font-semibold text-[#191f28]">알림 끄기</button>
        </div>
        {msg && <p className="mt-1 text-[13px] text-[#6b7684]">{msg}</p>}
      </div>
    );
  if (state === "off")
    return (
      <div className={box}>
        <p className="text-[16px] font-bold text-[#191f28]">새 상담이 오면 바로 알려드릴까요?</p>
        <p>팀장이 현장 소식을 올릴 때도 알려드립니다.{devices ? ` (지금 ${devices}대 등록됨)` : ""}</p>
        <button type="button" onClick={enable} className="mt-2 h-12 w-full rounded-xl bg-[#23392f] text-[15px] font-semibold text-white">이 휴대폰으로 알림 받기</button>
        {msg && <p className="mt-1 text-[13px] text-[#6b7684]">{msg}</p>}
      </div>
    );
  if (state === "install")
    return (
      <div className={box}>
        <p className="text-[16px] font-bold text-[#191f28]">아이폰에서 알림을 받으려면 홈 화면에 먼저 추가해 주세요.</p>
        <ol className="mt-1 list-decimal pl-5">
          <li>사파리 아래쪽 <b>공유 버튼(□↑)</b>을 누릅니다.</li>
          <li><b>홈 화면에 추가</b>를 누르고, 이름은 그대로 &lsquo;다다 관리&rsquo;로 둡니다.</li>
          <li>홈 화면의 <b>다다 관리</b> 아이콘으로 열고 로그인합니다.</li>
          <li>이 자리에 나오는 <b>알림 받기</b>를 누르고 &lsquo;허용&rsquo;을 누릅니다.</li>
        </ol>
      </div>
    );
  if (state === "denied")
    return (
      <div className={box}>
        <p className="text-[16px] font-bold text-[#191f28]">이 휴대폰에서 알림이 차단돼 있어요.</p>
        <p>아이폰: 설정 → 알림 → 다다 관리 → 알림 허용을 켜 주세요. 안드로이드: 크롬 → 사이트 설정 → 알림에서 허용해 주세요.</p>
      </div>
    );
  if (state === "server-off")
    return <p className="rounded-2xl bg-white p-4 text-[14px] text-[#8b95a1]">휴대폰 알림 준비 중입니다. (서버 알림 키가 아직 설정되지 않았습니다)</p>;
  return <p className="rounded-2xl bg-white p-4 text-[14px] text-[#8b95a1]">이 브라우저는 알림을 지원하지 않아요. 휴대폰의 사파리(아이폰)나 크롬(안드로이드)으로 열어 주세요.</p>;
}
