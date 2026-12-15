"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

const input = "mt-1.5 block h-12 w-full rounded-xl border border-[#e5e8eb] bg-white px-3.5 text-base text-[#191f28] outline-none focus:border-[#23392f]";

export default function SetupPassword() {
  const t = useSearchParams().get("t") ?? "";
  const [who, setWho] = useState<{ name: string; login: string } | null>(null);
  const [bad, setBad] = useState<string | null>(null);
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    // 주소창 기록에 링크가 남지 않게 지운다(화면은 그대로)
    if (t) window.history.replaceState(null, "", "/admin/setup");
    fetch(`/api/admin/setup?t=${encodeURIComponent(t)}`, { cache: "no-store" })
      .then(async (r) => ({ ok: r.ok, d: await r.json().catch(() => ({})) }))
      .then(({ ok, d }) => (ok ? setWho({ name: d.name, login: d.login }) : setBad(d.error ?? "링크를 확인해 주세요.")))
      .catch(() => setBad("서버에 닿지 않아요. 잠시 뒤 다시 열어 주세요."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit() {
    if (pw !== again) return setErr("두 칸이 달라요.");
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/admin/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t, password: pw }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? "정하지 못했어요.");
      setDone(d.login ?? who?.login ?? "");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "정하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[80vh] max-w-sm flex-col justify-center gap-6 px-4 py-10 text-[#191f28]">
      <div className="grid gap-1 text-center">
        <span className="mx-auto grid h-10 w-10 place-items-center rounded-lg bg-[#23392f] text-xs font-black text-white">다다</span>
        <h1 className="mt-2 text-2xl font-bold">다다 관리 비밀번호 정하기</h1>
      </div>
      {bad && <p className="rounded-xl bg-[#ffeeee] p-4 text-[15px] text-[#d22030]">{bad}</p>}
      {!bad && !who && !done && <p className="text-center text-[15px] text-[#6b7684]">확인하는 중…</p>}
      {done !== null ? (
        <div className="grid gap-4 text-center">
          <p className="text-[15px]">비밀번호를 정했어요. 아이디 <b className="font-mono">{done}</b>로 로그인해 주세요. 계약서 앱도 같은 아이디·비밀번호예요.</p>
          <Link href={`/admin/login${done ? `?id=${encodeURIComponent(done)}` : ""}`} className="flex h-12 items-center justify-center rounded-xl bg-[#23392f] font-semibold text-white">로그인하러 가기</Link>
        </div>
      ) : who ? (
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <p className="text-[15px] leading-relaxed text-[#333d4b]"><b>{who.name}</b>님, 아이디는 <b className="font-mono">{who.login}</b>예요. 다른 사람이 모르는 비밀번호를 정해 주세요. 관리자도 볼 수 없어요. 이 비밀번호 하나로 관리 화면과 계약서 앱에 들어가요.</p>
          <input type="text" autoComplete="username" value={who.login} readOnly hidden />
          <label className="text-[13px] font-medium text-[#6b7684]">새 비밀번호 (10자 이상)
            <input className={input} type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          </label>
          <label className="text-[13px] font-medium text-[#6b7684]">한 번 더
            <input className={input} type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
          </label>
          {pw.length > 0 && pw.length < 10 && <p className="-mt-2 text-[13px] text-[#8b95a1]">{10 - pw.length}자 더 적어 주세요</p>}
          {again.length > 0 && pw.length >= 10 && again !== pw && <p className="-mt-2 text-[13px] text-[#b0182a]">두 칸이 아직 달라요</p>}
          {err && <p className="rounded-xl bg-[#ffeeee] p-3 text-[14px] text-[#d22030]" role="alert">{err}</p>}
          <button type="submit" disabled={busy || pw.length < 10} className="h-12 rounded-xl bg-[#23392f] font-semibold text-white disabled:opacity-40">{busy ? "정하는 중" : "비밀번호 정하기"}</button>
        </form>
      ) : null}
    </div>
  );
}
