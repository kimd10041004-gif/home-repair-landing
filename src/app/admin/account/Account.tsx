"use client";

// 내 계정: 누구로 로그인했는지, 소속·역할, 할 수 있는 일, 비밀번호 바꾸기(직원)
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Perms } from "@/lib/orgShared";
import { Group, PageHead, Row, Sheet } from "../partners/ui";
import { btnBlock, input, label } from "../partners/parts";
import { call, errText, PermMatrix } from "../staff/shared";
import { Skeleton, ask, ghostOnWhite } from "../ds";
import PushToggle from "../PushToggle";
import { clearAllRecent } from "../recent";

type Me = { root: true; name: string } | { root: false; person: { name: string; login: string; members: { company: string; branch: string | null; team: string | null; role: string }[] }; roles: Record<string, { name: string; perms: Perms }>; companies: { id: string; name: string }[] };

export default function Account({ base = "/admin" }: { base?: string }) {
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pw, setPw] = useState(false);
  const [perms, setPerms] = useState(false);
  useEffect(() => {
    call<Me>("/api/admin/me", "GET").then(setMe).catch((e) => setErr(errText(e)));
  }, []);
  async function logout() {
    if (!(await ask({ title: "로그아웃할까요?", text: "다시 들어올 때 아이디·비밀번호를 넣어야 해요.", ok: "로그아웃" }))) return;
    await fetch("/api/admin/logout", { method: "POST" });
    clearAllRecent();
    router.push("/admin/login");
    router.refresh();
  }
  const merged: Perms = {};
  if (me && !me.root) for (const r of Object.values(me.roles)) for (const [k, v] of Object.entries(r.perms)) {
    const o = ["own", "team", "branch", "company", "all"];
    if (!merged[k] || o.indexOf(v) > o.indexOf(merged[k])) merged[k] = v;
  }
  return (
    <div className="mx-auto grid max-w-2xl gap-6 px-4 pb-32 pt-5 text-[#191f28]">
      <PageHead section="account" badge title="내 계정" back={{ href: `${base}/more`, label: "전체" }} />
      {err && <p className="rounded-2xl bg-[#ffeeee] p-4 text-[15px] text-[#b0182a]" role="alert">{err}</p>}
      {!me && !err && <Skeleton />}
      {me?.root && (
        <>
          <Group footer="사장님 계정은 모든 회사·모든 권한이에요.">
            <Row title="사장님" sub="대표 계정" tone="done" />
          </Group>
          <Group footer="여기서 바꾸는 건 계약서 앱 사장님 비밀번호예요. 바꾸면 계약서 앱에서는 새 비밀번호로 다시 로그인해요. 관리 화면은 처음 정한 관리 화면 비밀번호로도 계속 들어와요.">
            <Row title="비밀번호 바꾸기" sub="계약서 앱 사장님 비밀번호" onClick={() => setPw(true)} />
          </Group>
        </>
      )}
      {me && !me.root && (
        <>
          <Group title="나">
            <Row title={me.person.name} sub={`아이디 ${me.person.login}`} />
            {me.person.members.map((m, i) => (
              <Row key={i} title={me.roles[m.role]?.name ?? "역할"} sub={me.companies.find((c) => c.id === m.company)?.name ?? m.company} />
            ))}
            <Row title="내가 할 수 있는 일" sub="기능별 범위 보기" onClick={() => setPerms(true)} />
          </Group>
          <Group footer="비밀번호를 바꾸면 이 휴대폰 말고 다른 기기의 로그인은 끊겨요.">
            <Row title="비밀번호 바꾸기" onClick={() => setPw(true)} />
          </Group>
        </>
      )}
      {me && (
        <section className="grid gap-2">
          <h2 className="px-1 text-[15px] font-bold">이 휴대폰 알림</h2>
          <PushToggle />
          {!me.root && <p className="px-1 text-[13px] leading-snug text-[#8b95a1]">내가 볼 수 있는 일만 알려요(맡은 상담, 승인 요청 결과 등).</p>}
        </section>
      )}
      <button type="button" onClick={() => void logout()} className={`${ghostOnWhite} w-full text-[#4e5968]`}>로그아웃</button>
      <Sheet open={perms} title="내가 할 수 있는 일" onClose={() => setPerms(false)}>
        <PermMatrix perms={merged} readOnly />
      </Sheet>
      <Sheet open={pw} title="비밀번호 바꾸기" onClose={() => setPw(false)}>
        <PasswordForm onDone={() => setPw(false)} />
      </Sheet>
    </div>
  );
}

function PasswordForm({ onDone }: { onDone: () => void }) {
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  async function submit() {
    if (next !== again) return setErr("새 비밀번호 두 칸이 달라요.");
    setBusy(true);
    setErr(null);
    try {
      await call("/api/admin/me", "PUT", { current: cur, next });
      setOk(true);
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  }
  if (ok) return <div className="grid gap-4"><p className="text-[15px]">비밀번호를 바꿨어요.</p><button type="button" className={btnBlock} onClick={onDone}>닫기</button></div>;
  return (
    <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <label className={label}>지금 비밀번호<input className={input} type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} /></label>
      <label className={label}>새 비밀번호 <span className="text-[#8b95a1]">(10자 이상)</span><input className={input} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></label>
      <label className={label}>새 비밀번호 한 번 더<input className={input} type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} /></label>
      {err && <p className="rounded-xl bg-[#ffeeee] p-3 text-[14px] text-[#b0182a]" role="alert">{err}</p>}
      <button type="submit" className={btnBlock} disabled={busy || !cur || next.length < 10}>{busy ? "바꾸는 중" : "바꾸기"}</button>
    </form>
  );
}
