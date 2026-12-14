"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import PushToggle from "../PushToggle";
import { MORE_GROUPS, type MoreGroup } from "../adminLinks";

export default function AdminMore({ groups = MORE_GROUPS, root = true, name = "사장님" }: { groups?: MoreGroup[]; root?: boolean; name?: string }) {
  const router = useRouter();
  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }
  return (
    <div className="mx-auto max-w-2xl px-4 py-6 pb-28 text-slate-900">
      <h1 className="text-2xl font-bold">더보기</h1>
      <p className="mt-1 text-sm text-slate-500">{name}{root ? "" : " · 직원 계정"}으로 로그인했어요.</p>
      {groups.map((g) => (
        <section key={g.title} className="mt-6">
          <h2 className="text-sm font-bold text-slate-500">{g.title}</h2>
          {g.note ? <p className="mt-0.5 text-[13px] leading-snug text-slate-400">{g.note}</p> : null}
          <ul className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
            {g.links.map((l) => {
              const inner = (
                <>
                  <span className="min-w-0 flex-1">
                    <b className="block">{l.label}</b>
                    <span className="block truncate text-xs text-slate-500">{l.desc}</span>
                  </span>
                  <span className="shrink-0 text-slate-400" aria-hidden="true">{l.external ? "↗" : "›"}</span>
                </>
              );
              return (
                <li key={l.label}>
                  {l.external ? (
                    <a href={l.href} target="_blank" rel="noopener noreferrer" className="flex min-h-14 items-center gap-3 px-4 py-3">{inner}<span className="sr-only">(새 창)</span></a>
                  ) : (
                    <Link href={l.href} className="flex min-h-14 items-center gap-3 px-4 py-3">{inner}</Link>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <section className="mt-6">
        <h2 className="text-sm font-bold text-slate-500">이 휴대폰</h2>
        <PushToggle />
        {!root && <p className="mt-2 text-xs leading-5 text-slate-500">내가 볼 수 있는 일만 알려요(맡은 상담, 승인 요청 결과 등).</p>}
      </section>
      <button type="button" onClick={() => void logout()} className="mt-8 min-h-12 w-full rounded-xl border border-slate-300 bg-white font-semibold text-slate-700">로그아웃</button>
    </div>
  );
}
