"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // 비밀번호 정하기 화면에서 넘어오면 아이디를 채워 둔다
  const [username, setUsername] = useState(() => (searchParams.get("id") ?? "").slice(0, 40));
  const [show, setShow] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "로그인에 실패했습니다.");
        return;
      }
      const want = searchParams.get("next") ?? "/admin";
      // 다른 사이트로 넘어가지 않게 관리자 주소만
      const next = /^\/admin(\/|$|\?)/.test(want) && !want.startsWith("//") ? want : "/admin";
      router.push(next);
      router.refresh();
    } catch {
      setError("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해주세요.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[80vh] max-w-sm flex-col justify-center px-5 text-[#191f28]">
      <span aria-hidden className="grid h-12 w-12 place-items-center rounded-2xl bg-[#23392f] text-[15px] font-black text-white">다다</span>
      <h1 className="mt-5 text-[26px] font-bold leading-tight tracking-[-0.02em]">다다 관리에<br />로그인해 주세요</h1>
      <p className="mt-2 text-[14px] leading-snug text-[#6b7684]">직원은 받은 아이디로 로그인해요. 같은 아이디로 계약서 앱에도 들어가요. 비밀번호를 잊었으면 관리자에게 새 링크를 받아 주세요.</p>
      <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-3">
        <div>
          <label htmlFor="username" className="text-[13px] font-medium text-[#4e5968]">
            아이디
          </label>
          <input
            id="username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="mt-1.5 block h-[52px] w-full rounded-xl border border-[#e5e8eb] bg-white px-4 text-base outline-none focus:border-[#23392f]"
            required
          />
        </div>
        <div>
          <label htmlFor="password" className="text-[13px] font-medium text-[#4e5968]">
            비밀번호
          </label>
          <div className="relative mt-1.5">
          <input
            id="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="block h-[52px] w-full rounded-xl border border-[#e5e8eb] bg-white py-0 pl-4 pr-16 text-base outline-none focus:border-[#23392f]"
            required
          />
          <button type="button" onClick={() => setShow((x) => !x)} aria-pressed={show} aria-controls="password"
            className="absolute inset-y-0 right-1 my-auto h-11 rounded-lg px-3 text-[13px] font-semibold text-[#4e5968] active:bg-[#f2f4f6]">{show ? "숨기기" : "보기"}</button>
          </div>
        </div>
        {error && <p className="rounded-xl bg-[#ffeeee] px-4 py-3 text-[14px] text-[#b0182a]" role="alert">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="mt-3 h-[52px] rounded-xl bg-[#23392f] px-5 text-[16px] font-semibold text-white active:opacity-80 disabled:opacity-50"
        >
          {loading ? "로그인 중..." : "로그인"}
        </button>
      </form>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
