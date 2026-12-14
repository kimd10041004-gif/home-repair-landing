"use client";

// 직원·권한 화면 공용 부품: 불러오기, 권한표, 직원 입력, 비밀번호 정하기 링크 안내
import { dayText, fmtPhone, phoneOk } from "../ds";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AREAS, SCOPE_LABEL, scopeRank, type Action, type OrgData, type Person, type Perms, type Role, type Scope } from "@/lib/orgShared";
import { btnBlock, copy, ghost, input, label } from "../partners/parts";

export async function call<T = Record<string, unknown>>(url: string, method: string, body?: unknown): Promise<T> {
  const r = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((d as { error?: string }).error ?? "처리하지 못했어요.");
  return d as T;
}
export const errText = (e: unknown) => (e instanceof Error && e.message ? e.message : "처리하지 못했어요.");

/** 직원·권한 데이터 불러오기 */
export function useOrg(api = "/api/admin/staff") {
  const [data, setData] = useState<OrgData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setData(await call<OrgData>(api, "GET"));
      setError(null);
    } catch (e) {
      setError(errText(e));
    }
  }, [api]);
  useEffect(() => {
    let live = true;
    call<OrgData>(api, "GET")
      .then((d) => live && (setData(d), setError(null)))
      .catch((e) => live && setError(errText(e)));
    return () => {
      live = false;
    };
  }, [api]);
  return { data, error, load };
}

/** 이름 찾기 도우미 */
export function useNames(d: OrgData | null) {
  return useMemo(() => {
    const m = new Map<string, string>();
    for (const c of d?.companies ?? []) m.set(`c:${c.id}`, c.name);
    for (const b of d?.branches ?? []) m.set(`b:${b.id}`, b.name);
    for (const t of d?.teams ?? []) m.set(`t:${t.id}`, t.name);
    for (const r of d?.roles ?? []) m.set(`r:${r.id}`, r.name);
    for (const p of d?.people ?? []) m.set(`p:${p.id}`, p.name);
    const n = (k: "c" | "b" | "t" | "r" | "p", id: string | null | undefined) => (id ? (m.get(`${k}:${id}`) ?? "") : "");
    /** "실장 · 본점 · 현장 1팀" */
    const where = (p: Person) =>
      p.root ? "사장님 · 모든 권한" : p.members.map((x) => [n("r", x.role), (d?.companies.length ?? 0) > 2 ? n("c", x.company) : "", n("b", x.branch), n("t", x.team)].filter(Boolean).join(" · ")).join(" / ") || "소속 없음";
    return { n, where };
  }, [d]);
}

/** 사람 상태 → 점 색·설명 */
export function personTone(p: Person): { tone: "urgent" | "wait" | "done" | "none"; text: string } {
  if (p.root) return { tone: "done", text: "사장님" };
  if (p.status === "left") return { tone: "none", text: "그만둠" };
  if (p.status === "paused") return { tone: "none", text: "잠시 막음" };
  if (p.locked) return { tone: "urgent", text: "비밀번호 5번 틀려 잠김(15분)" };
  if (p.status === "invited") return { tone: "wait", text: p.setupOpen ? "비밀번호 정하기 기다림" : "링크가 지났어요. 새 링크를 보내 주세요." };
  return { tone: "done", text: p.lastLogin ? `마지막 로그인 ${dayText(p.lastLogin)}` : "아직 로그인 안 함" };
}

/** 권한표: 기능마다 보기·하기·승인 범위를 고른다. readOnly면 글로만 보여 준다. */
export function PermMatrix({ perms, onChange, readOnly, allowAll }: { perms: Perms; onChange?: (p: Perms) => void; readOnly?: boolean; allowAll?: boolean }) {
  const scopes: Scope[] = allowAll ? ["own", "team", "branch", "company", "all"] : ["own", "team", "branch", "company"];
  const set = (key: string, v: string) => {
    const next = { ...perms };
    if (!v) delete next[key];
    else next[key] = v as Scope;
    onChange?.(next);
  };
  const actLabel = (a: string) => (a === "pii" ? "보기" : ({ view: "보기", edit: "하기", approve: "승인" } as Record<Action, string>)[a as Action]);
  return (
    <div className="grid gap-3">
    {PERM_GROUPS.map((g) => (
    <div key={g.title} className="grid gap-1.5">
    <h3 className="px-1 text-[13px] font-semibold text-[#6b7684]">{g.title}</h3>
    <ul className="divide-y divide-[#f2f4f6] overflow-hidden rounded-2xl bg-white">
      {AREAS.filter((a) => (g.areas as readonly string[]).includes(a.id)).map((area) => {
        const on = area.actions.some((x) => perms[`${area.id}.${x}`]);
        return (
          <li key={area.id} className="px-4 py-3">
            <div className="flex items-baseline justify-between gap-2">
              <b className={`text-[15px] ${on ? "text-[#191f28]" : "text-[#8b95a1]"}`}>{area.label}</b>
              <span className="truncate text-[12px] text-[#8b95a1]">{area.desc}</span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {area.actions.map((x) => {
                const key = `${area.id}.${x}`;
                const v = perms[key] ?? "";
                return readOnly ? (
                  <span key={key} className={`rounded-lg px-2 py-1.5 text-center text-[13px] ${v ? "bg-[#e8ede4] text-[#23392f]" : "bg-[#f9fafb] text-[#c9ced4]"}`}>
                    {actLabel(x)} {v ? SCOPE_LABEL[v] : "없음"}
                  </span>
                ) : (
                  <label key={key} className="grid gap-0.5 text-[12px] text-[#6b7684]">
                    {actLabel(x)}
                    <select value={v} onChange={(e) => set(key, e.target.value)} className={`h-10 rounded-lg border px-1.5 text-[14px] ${v ? "border-[#23392f] bg-[#f3f6f1] text-[#191f28]" : "border-[#e5e8eb] bg-white text-[#8b95a1]"}`}>
                      <option value="">없음</option>
                      {scopes.map((s) => <option key={s} value={s}>{SCOPE_LABEL[s]}</option>)}
                    </select>
                  </label>
                );
              })}
            </div>
          </li>
        );
      })}
    </ul>
    </div>
    ))}
    </div>
  );
}

/** 권한표 묶음: 손님 일 / 업체·돈 / 사람·설정 */
const PERM_GROUPS = [
  { title: "손님 일", areas: ["inq", "sales", "quote", "contract", "site", "sched", "cust"] },
  { title: "업체·돈", areas: ["ptn", "settle", "pay", "money"] },
  { title: "사람·설정", areas: ["staff", "org", "web", "audit"] },
] as const;

/** 역할이 할 수 있는 일을 한 줄로 */
export function roleSummary(r: Role): string {
  const on = AREAS.filter((a) => a.actions.some((x) => r.perms[`${a.id}.${x}`])).map((a) => {
    const best = Math.max(...a.actions.map((x) => scopeRank(r.perms[`${a.id}.${x}`])));
    return best <= 1 ? `${a.label}(맡은 것)` : best === 2 ? `${a.label}(팀)` : a.label;
  });
  return on.length ? on.join(" · ") : "할 수 있는 일 없음";
}

/** 직원 추가·고치기 입력 */
export type PersonDraft = { id?: string; name: string; login: string; phone: string; company: string; branch: string; team: string; role: string };

export function PersonForm({ d, draft, onSaved, submitLabel }: { d: OrgData; draft: PersonDraft; onSaved: (r: { setupUrl?: string | null; id: string; name: string; login: string }) => void; submitLabel: string }) {
  const [f, setF] = useState<PersonDraft>(draft);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof PersonDraft>(k: K, v: PersonDraft[K]) => setF((x) => ({ ...x, [k]: v }));
  const companies = d.companies.filter((c) => c.status === "active" && c.kind !== "hq");
  const branches = d.branches.filter((b) => b.company_id === f.company && b.status === "active");
  const teams = d.teams.filter((t) => t.company_id === f.company && t.status === "active" && (!t.branch_id || t.branch_id === f.branch));
  const roles = d.roles.filter((r) => r.status === "active" && r.side === "inside" && (r.company_id === null || r.company_id === f.company) && (d.root || !r.locked));
  async function submit() {
    setBusy(true);
    setErr(null);
    try {
      const r = await call<{ id: string; setupUrl?: string | null }>("/api/admin/staff", "POST", f);
      onSaved({ ...r, name: f.name.trim(), login: f.login });
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  }
  // 역할 범위가 '우리 팀'·'우리 지점'인데 팀·지점이 비어 있으면 볼 게 없다 → 저장 전에 알려 준다
  const picked = roles.find((r) => r.id === f.role);
  const scopes = Object.values(picked?.perms ?? {});
  const scopeGap = !picked ? null
    : scopes.includes("team") && !f.team ? `${picked.name} 역할은 '우리 팀' 것만 봐요. 팀을 고르지 않으면 이 사람 화면에 현장·상담이 거의 안 보여요.`
    : scopes.includes("branch") && !f.branch ? `${picked.name} 역할은 '우리 지점' 것만 봐요. 지점을 고르지 않으면 이 사람 화면에 보이는 게 거의 없어요.`
    : null;
  return (
    <div className="grid gap-4">
      <label className={label}>이름<input className={input} value={f.name} onChange={(e) => set("name", e.target.value)} placeholder="예: 김지은" autoComplete="off" /></label>
      <label className={label}>로그인 아이디 <span className="text-[#8b95a1]">(영어 소문자·숫자 3자 이상)</span>
        <input className={input} value={f.login} onChange={(e) => set("login", e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ""))} placeholder="예: jieun" autoCapitalize="none" autoComplete="off" inputMode="email" />
      </label>
      <label className={label}>전화번호 <span className="text-[#8b95a1]">(선택)</span><input className={input} type="tel" value={f.phone} aria-invalid={!phoneOk(f.phone)} onChange={(e) => set("phone", fmtPhone(e.target.value))} inputMode="tel" autoComplete="off" placeholder="010-0000-0000" /></label>
      {companies.length > 1 && (
        <label className={label}>회사
          <select className={input} value={f.company} onChange={(e) => setF((x) => ({ ...x, company: e.target.value, branch: "", team: "", role: "" }))}>
            {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label className={label}>지점
          <select className={input} value={f.branch} onChange={(e) => setF((x) => ({ ...x, branch: e.target.value, team: "" }))}>
            <option value="">지점 없음</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
        <label className={label}>팀
          <select className={input} value={f.team} onChange={(e) => set("team", e.target.value)} disabled={!teams.length}>
            <option value="">{teams.length ? "팀 없음" : "만든 팀 없음"}</option>
            {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
      </div>
      <fieldset className="grid gap-2">
        <legend className={label}>역할</legend>
        {roles.map((r) => (
          <label key={r.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${f.role === r.id ? "border-[#23392f] bg-[#f3f6f1]" : "border-[#e5e8eb] bg-white"}`}>
            <input type="radio" name="role" className="mt-1 h-4 w-4 accent-[#23392f]" checked={f.role === r.id} onChange={() => set("role", r.id)} />
            <span className="min-w-0">
              <b className="block text-[15px]">{r.name}</b>
              <span className="block text-[13px] leading-snug text-[#6b7684]">{r.about || roleSummary(r)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {scopeGap && <p className="rounded-xl bg-[#fff8e6] p-3 text-[14px] leading-relaxed text-[#8a5a00]" role="status">{scopeGap}</p>}
      {err && <p className="rounded-xl bg-[#ffeeee] p-3 text-[14px] text-[#d22030]" role="alert">{err}</p>}
      <button type="button" className={btnBlock} disabled={busy || !f.name.trim() || f.login.length < 3 || !f.role} onClick={() => void submit()}>{busy ? "저장하는 중" : submitLabel}</button>
    </div>
  );
}

/** 새 직원에게 보낼 비밀번호 정하기 링크 안내 */
export function SetupLinkView({ name, login, url, onDone }: { name: string; login: string; url: string; onDone: () => void }) {
  const [msg, setMsg] = useState<string | null>(null);
  const text = `[다다 관리] ${name}님, 직원 계정을 만들었어요.\n아래 링크에서 72시간 안에 비밀번호를 정해 주세요. 링크는 한 번만 쓸 수 있어요.\n아이디: ${login}\n${url}`;
  return (
    <div className="grid gap-4">
      <p className="text-[15px] leading-relaxed text-[#333d4b]">
        <b>{name}</b>님에게 이 안내를 카톡이나 문자로 보내 주세요. 비밀번호는 본인이 정하고, 사장님도 볼 수 없어요.
      </p>
      <pre className="whitespace-pre-wrap break-all rounded-xl bg-[#f9fafb] p-3 font-sans text-[14px] leading-relaxed text-[#333d4b]">{text}</pre>
      {msg && <p className="text-[14px] text-[#0e7a3e]" role="status">{msg}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={ghost} onClick={() => copy(text, setMsg)}>안내 복사</button>
        <button type="button" className={btnBlock} onClick={onDone}>다 했어요</button>
      </div>
      <p className="text-[13px] text-[#6b7684]">링크는 이 화면에서만 보여요. 잃어버리면 직원 화면에서 새 링크를 만들면 돼요(예전 링크는 바로 못 써요).</p>
    </div>
  );
}
