"use client";

// 조직도 + 팀원 관리: 대표 → 회사(직영·가맹점·합류 사장님) → 지점 → 팀 → 사람.
// 예전 '회사·팀' 칸의 일(회사·지점·팀 추가·고치기·끄기)을 그대로 담고, 사람을 그 자리에 함께 보여 준다.
// 팀원 넣기·옮기기·팀장 정하기는 직원 고치기(oa_person_save)와 같은 길로 저장한다(권한 확인도 같음).
import { useMemo, useState } from "react";
import { particle } from "@/lib/josa";
import { COMPANY_KIND_LABEL, type Company, type OrgData, type Person, type Role } from "@/lib/orgShared";
import { ask, Chip, Group, Icon, Notice, Row, Sheet, smallGhost, toast } from "../ds";
import { call, errText, personTone } from "./shared";
import { UnitEditor, type UnitSheet } from "./UnitEditor";

type Spot = { company: string; branch: string | null; team: string | null };
const KINDS: { kind: Company["kind"]; title: string; empty: string; add?: string }[] = [
  { kind: "direct", title: "직영", empty: "" },
  { kind: "franchise", title: "가맹점", empty: "가맹점이 생기면 여기에 붙어요. 가맹점은 손님·돈·직원이 본사와 따로 보여요.", add: "가맹점 추가" },
  { kind: "owner", title: "합류한 사장님 회사", empty: "다른 사장님이 합류하면 그 회사가 여기에 붙어요. 그 사장님에게 '사장' 역할을 주면 돼요.", add: "합류 회사 추가" },
  { kind: "partner", title: "업체 회사", empty: "" },
];
const isLeader = (r?: Role) => Boolean(r && (r.id === "r-leader" || /팀장/.test(r.name)));
const same = (m: { company: string; branch: string | null; team: string | null }, s: Spot) => m.company === s.company && (m.branch ?? null) === s.branch && (m.team ?? null) === s.team;

export default function OrgChart({ d, base, reload }: { d: OrgData; base: string; reload: () => Promise<void> }) {
  const [unit, setUnit] = useState<UnitSheet | null>(null);
  const [manage, setManage] = useState<Spot | null>(null);
  const roles = useMemo(() => new Map(d.roles.map((r) => [r.id, r])), [d.roles]);
  const live = d.people.filter((p) => !p.root && p.status !== "left");
  const root = d.people.find((p) => p.root);
  const at = (s: Spot) => live.filter((p) => p.members.some((m) => same(m, s)));
  const inUnit = (k: "company" | "branch" | "team", id: string) => live.filter((p) => p.members.some((m) => (k === "company" ? m.company : k === "branch" ? m.branch : m.team) === id)).length;
  const me = d.people.find((p) => p.id === d.me);
  const canEdit = d.root || Boolean(me?.members.some((m) => { const r = roles.get(m.role); return r && (r.perms["staff.edit"] || r.perms["org.edit"]); }));
  const companies = d.companies.filter((c) => c.kind !== "hq");
  const noMember = live.filter((p) => !p.members.length);
  const unitName = (s: Spot) => (s.team ? d.teams.find((t) => t.id === s.team)?.name : s.branch ? d.branches.find((b) => b.id === s.branch)?.name : d.companies.find((c) => c.id === s.company)?.name) ?? "";

  function PersonChip({ p, s }: { p: Person; s: Spot }) {
    const m = p.members.find((x) => same(x, s));
    const r = m ? roles.get(m.role) : undefined;
    const t = personTone(p);
    const lead = isLeader(r);
    return (
      <a href={`${base}/staff/${p.id}`} className={`flex min-h-11 items-center gap-2 rounded-xl px-3 py-2 ring-1 active:bg-[#f2f4f6] ${lead ? "bg-[#e8f0eb] ring-[#cfe0d5]" : "bg-white ring-[#e5e8eb]"}`}>
        <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${t.tone === "done" ? "bg-[#12a150]" : t.tone === "wait" ? "bg-[#ffb31a]" : t.tone === "urgent" ? "bg-[#f04452]" : "bg-[#b0b8c1]"}`} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-[#191f28]">{p.name}{lead ? <span className="ml-1.5 text-[12px] font-bold text-[#23392f]">팀장</span> : null}</span>
          <span className="block truncate text-[12px] text-[#6b7684]">{[r && !lead ? r.name : "", p.status !== "active" ? t.text : ""].filter(Boolean).join(" · ") || (lead ? "" : " ")}</span>
        </span>
      </a>
    );
  }

  function People({ s, emptyText }: { s: Spot; emptyText?: string }) {
    const list = at(s).sort((a, b) => Number(isLeader(roles.get(b.members.find((m) => same(m, s))?.role ?? ""))) - Number(isLeader(roles.get(a.members.find((m) => same(m, s))?.role ?? ""))));
    if (!list.length) return emptyText ? <p className="px-1 text-[13px] text-[#8b95a1]">{emptyText}</p> : null;
    return <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">{list.map((p) => <PersonChip key={p.id} p={p} s={s} />)}</div>;
  }

  function UnitHead({ kind, name, sub, onEdit, onManage, off }: { kind: string; name: string; sub?: string; onEdit?: () => void; onManage?: () => void; off?: boolean }) {
    return (
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[12px] font-semibold text-[#8b95a1]">{kind}{off ? " · 꺼짐" : ""}</p>
          <p className="truncate text-[16px] font-bold text-[#191f28]">{name}</p>
          {sub ? <p className="text-[12px] text-[#6b7684]">{sub}</p> : null}
        </div>
        <div className="flex shrink-0 gap-1.5">
          {onManage && <button type="button" className={smallGhost} onClick={onManage}>팀원 관리</button>}
          {onEdit && <button type="button" aria-label={`${name} 고치기`} className="h-10 rounded-[10px] px-2.5 text-[14px] font-semibold text-[#6b7684] active:bg-[#f2f4f6]" onClick={onEdit}>고치기</button>}
        </div>
      </div>
    );
  }

  const stat = { people: live.length, companies: companies.filter((c) => c.status === "active").length, branches: d.branches.filter((b) => b.status === "active").length, teams: d.teams.filter((t) => t.status === "active").length };

  return (
    <>
      <div className="grid grid-cols-4 gap-2 rounded-2xl bg-white p-3 text-center shadow-[0_1px_3px_rgba(17,24,39,0.05)]">
        {[["직원", stat.people], ["회사", stat.companies], ["지점", stat.branches], ["팀", stat.teams]].map(([k, v]) => (
          <div key={k}><p className="text-[20px] font-bold tabular-nums text-[#191f28]">{v}</p><p className="text-[12px] text-[#6b7684]">{k}</p></div>
        ))}
      </div>

      {/* 대표 */}
      <div className="grid gap-0">
        <div className="flex items-center gap-3 rounded-2xl bg-[#23392f] p-4 text-white">
          <span className="grid h-10 w-10 place-items-center rounded-full bg-white/15 text-[15px] font-bold">대표</span>
          <span className="min-w-0"><span className="block text-[16px] font-bold">{root?.name ?? "사장님"}</span><span className="block text-[12px] text-white/75">모든 회사·모든 권한</span></span>
        </div>

        <div className="ml-5 grid gap-5 border-l-2 border-[#d1d6db] pl-4 pt-4">
          {KINDS.map((k) => {
            const list = companies.filter((c) => c.kind === k.kind);
            if (!list.length && (!d.root || !k.add)) return null;
            return (
              <section key={k.kind} className="grid gap-3">
                <h3 className="flex items-center gap-2 text-[13px] font-bold text-[#4e5968]">{k.title}{list.length ? <span className="font-medium text-[#8b95a1]">{list.length}곳</span> : null}</h3>
                {!list.length && (
                  <div className="grid gap-2 rounded-2xl border-2 border-dashed border-[#d1d6db] p-4">
                    <p className="text-[13px] leading-relaxed text-[#6b7684]">{k.empty}</p>
                    {k.add && d.root && <button type="button" className={`${smallGhost} justify-self-start`} onClick={() => setUnit({ kind: "company", name: "", status: "active", type: k.kind })}><Icon name="plus" size={16} />{k.add}</button>}
                  </div>
                )}
                {list.map((c) => {
                  const branches = d.branches.filter((b) => b.company_id === c.id && (b.status === "active" || inUnit("branch", b.id)));
                  const offBranches = d.branches.filter((b) => b.company_id === c.id && b.status !== "active" && !inUnit("branch", b.id));
                  const teamsOf = (b: string | null) => d.teams.filter((t) => t.company_id === c.id && (t.branch_id ?? null) === b && (t.status === "active" || inUnit("team", t.id)));
                  return (
                    <div key={c.id} className="grid gap-3 rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(17,24,39,0.05)]">
                      <UnitHead kind={COMPANY_KIND_LABEL[c.kind]} name={c.name} off={c.status !== "active"} sub={`${inUnit("company", c.id)}명 · 지점 ${branches.length} · 팀 ${d.teams.filter((t) => t.company_id === c.id && t.status === "active").length}`}
                        onEdit={d.root ? () => setUnit({ kind: "company", id: c.id, name: c.name, status: c.status, type: c.kind }) : undefined}
                        onManage={canEdit ? () => setManage({ company: c.id, branch: null, team: null }) : undefined} />
                      <People s={{ company: c.id, branch: null, team: null }} />
                      {teamsOf(null).map((t) => (
                        <div key={t.id} className="ml-2 grid gap-2 border-l-2 border-[#e5e8eb] pl-3">
                          <UnitHead kind="팀" name={t.name} off={t.status !== "active"} sub={`${inUnit("team", t.id)}명`}
                            onEdit={canEdit ? () => setUnit({ kind: "team", id: t.id, name: t.name, status: t.status, company: c.id, branch: "" }) : undefined}
                            onManage={canEdit ? () => setManage({ company: c.id, branch: null, team: t.id }) : undefined} />
                          <People s={{ company: c.id, branch: null, team: t.id }} emptyText="아직 팀원이 없어요." />
                        </div>
                      ))}
                      {branches.map((b) => (
                        <div key={b.id} className="ml-2 grid gap-3 border-l-2 border-[#e5e8eb] pl-3">
                          <UnitHead kind="지점" name={b.name} off={b.status !== "active"} sub={[b.region, `${inUnit("branch", b.id)}명`].filter(Boolean).join(" · ")}
                            onEdit={canEdit ? () => setUnit({ kind: "branch", id: b.id, name: b.name, status: b.status, company: c.id, region: b.region }) : undefined}
                            onManage={canEdit ? () => setManage({ company: c.id, branch: b.id, team: null }) : undefined} />
                          <People s={{ company: c.id, branch: b.id, team: null }} />
                          {teamsOf(b.id).map((t) => (
                            <div key={t.id} className="ml-2 grid gap-2 rounded-xl bg-[#f9fafb] p-3">
                              <UnitHead kind="팀" name={t.name} off={t.status !== "active"} sub={`${inUnit("team", t.id)}명`}
                                onEdit={canEdit ? () => setUnit({ kind: "team", id: t.id, name: t.name, status: t.status, company: c.id, branch: b.id }) : undefined}
                                onManage={canEdit ? () => setManage({ company: c.id, branch: b.id, team: t.id }) : undefined} />
                              <People s={{ company: c.id, branch: b.id, team: t.id }} emptyText="아직 팀원이 없어요. '팀원 관리'에서 넣어요." />
                            </div>
                          ))}
                          {canEdit && <button type="button" className={`${smallGhost} justify-self-start`} onClick={() => setUnit({ kind: "team", name: "", status: "active", company: c.id, branch: b.id })}><Icon name="plus" size={16} />{b.name}에 팀 추가</button>}
                        </div>
                      ))}
                      {canEdit && (
                        <div className="flex flex-wrap gap-1.5">
                          <button type="button" className={smallGhost} onClick={() => setUnit({ kind: "branch", name: "", status: "active", company: c.id, region: "" })}><Icon name="plus" size={16} />지점 추가</button>
                          {!branches.length && <button type="button" className={smallGhost} onClick={() => setUnit({ kind: "team", name: "", status: "active", company: c.id, branch: "" })}><Icon name="plus" size={16} />팀 추가</button>}
                        </div>
                      )}
                      {offBranches.length > 0 && <p className="text-[12px] text-[#8b95a1]">꺼 둔 지점: {offBranches.map((b) => b.name).join(", ")}</p>}
                    </div>
                  );
                })}
              </section>
            );
          })}
        </div>
      </div>

      {noMember.length > 0 && (
        <Group title="소속 없음" footer="소속이 없으면 아무것도 못 봐요. 이름을 눌러 소속을 정해요.">
          {noMember.map((p) => <Row key={p.id} href={`${base}/staff/${p.id}`} title={p.name} sub="소속 없음" tone="wait" />)}
        </Group>
      )}
      {d.root && <p className="px-1 text-[12px] leading-relaxed text-[#8b95a1]">가맹비를 받기 전에는 가맹사업법상 정보공개서 등록이 필요한지 먼저 확인해야 해요.</p>}

      <Sheet open={unit !== null} title={unit ? `${unit.id ? "" : "새 "}${unit.kind === "company" ? (unit.type ? COMPANY_KIND_LABEL[unit.type as Company["kind"]] ?? "회사" : "회사") : unit.kind === "branch" ? "지점" : "팀"}` : ""} onClose={() => setUnit(null)}>
        {unit && <UnitEditor key={`${unit.kind}:${unit.id ?? "new"}`} d={d} u={unit} used={unit.id ? inUnit(unit.kind, unit.id) : 0} onSaved={async () => { await reload(); setUnit(null); }} />}
      </Sheet>
      <Sheet open={manage !== null} title={manage ? `${unitName(manage)} 팀원 관리` : ""} onClose={() => setManage(null)}>
        {manage && <Members key={`${manage.company}:${manage.branch}:${manage.team}`} d={d} s={manage} live={live} roles={roles} reload={reload} unitName={unitName} />}
      </Sheet>
    </>
  );
}

/** 한 자리(회사 전체·지점·팀)의 팀원 넣기·옮기기·역할 바꾸기·팀장 정하기 */
function Members({ d, s, live, roles, reload, unitName }: { d: OrgData; s: Spot; live: Person[]; roles: Map<string, Role>; reload: () => Promise<void>; unitName: (s: Spot) => string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const here = live.filter((p) => p.members.some((m) => same(m, s)));
  const others = live.filter((p) => !here.includes(p) && p.members.some((m) => m.company === s.company));
  const outside = live.filter((p) => !p.members.length);
  const usable = d.roles.filter((r) => r.status === "active" && (r.company_id === null || r.company_id === s.company) && (!r.locked || d.root));
  const leaderRole = usable.find((r) => r.id === "r-leader") ?? usable.find((r) => isLeader(r));
  const spots: Spot[] = [
    { company: s.company, branch: null, team: null },
    ...d.branches.filter((b) => b.company_id === s.company && b.status === "active").flatMap((b) => [{ company: s.company, branch: b.id, team: null } as Spot,
      ...d.teams.filter((t) => t.branch_id === b.id && t.status === "active").map((t) => ({ company: s.company, branch: b.id, team: t.id }))]),
    ...d.teams.filter((t) => t.company_id === s.company && !t.branch_id && t.status === "active").map((t) => ({ company: s.company, branch: null, team: t.id })),
  ];
  const spotText = (x: Spot) => [x.branch ? d.branches.find((b) => b.id === x.branch)?.name : "", x.team ? d.teams.find((t) => t.id === x.team)?.name : ""].filter(Boolean).join(" · ") || `${d.companies.find((c) => c.id === x.company)?.name ?? ""} 전체`;
  const memberOf = (p: Person) => p.members.find((m) => m.company === s.company) ?? p.members[0];

  async function save(p: Person, to: Spot, role: string, done: string) {
    setBusy(p.id); setErr(null);
    try {
      await call("/api/admin/staff", "POST", { id: p.id, name: p.name, login: p.login ?? "", phone: p.phone, company: to.company, branch: to.branch ?? "", team: to.team ?? "", role });
      toast(done);
      setOpen(null);
      await reload();
    } catch (e) { setErr(errText(e)); } finally { setBusy(null); }
  }
  async function moveHere(p: Person) {
    const m = memberOf(p);
    const where = unitName(s);
    if (!(await ask({ title: `${p.name}님을 ${where}${particle(where, "로")} 옮길까요?`, text: "볼 수 있는 범위가 이 자리 기준으로 바뀌어요. 그 사람은 다시 로그인해야 해요.", ok: "옮기기" }))) return;
    await save(p, s, m?.role ?? usable[0]?.id ?? "", `${p.name}님을 ${where}${particle(where, "로")} 옮겼어요.`);
  }
  async function moveTo(p: Person, to: Spot) {
    const m = memberOf(p);
    const where = spotText(to);
    if (!(await ask({ title: `${p.name}님을 ${where}${particle(where, "로")} 옮길까요?`, text: "볼 수 있는 범위가 바뀌어요. 그 사람은 다시 로그인해야 해요.", ok: "옮기기" }))) return;
    await save(p, to, m?.role ?? "", `${p.name}님을 ${where}${particle(where, "로")} 옮겼어요.`);
  }
  async function setRole(p: Person, role: Role) {
    if (!(await ask({ title: `${p.name}님 역할을 '${role.name}'${particle(role.name, "로")} 바꿀까요?`, text: `${role.about || "역할에 맞는 메뉴만 보여요."} 그 사람은 다시 로그인해야 해요.`, ok: "바꾸기" }))) return;
    await save(p, s, role.id, `${p.name}님 역할을 '${role.name}'${particle(role.name, "로")} 바꿨어요.`);
  }

  return (
    <div className="grid gap-4">
      <p className="-mt-2 text-[13px] leading-relaxed text-[#6b7684]">사람을 옮기거나 역할을 바꾸면 그 사람이 볼 수 있는 범위가 바로 바뀌고, 다시 로그인해야 해요. 기록에 남아요.</p>
      {err && <Notice tone="danger">{err}</Notice>}
      <Group title={`여기 있는 사람 ${here.length}명`}>
        {here.length ? here.map((p) => {
          const m = memberOf(p);
          const r = m ? roles.get(m.role) : undefined;
          const isOpen = open === p.id;
          return (
            <li key={p.id} className="grid gap-2 px-4 py-3">
              <button type="button" className="flex items-center justify-between gap-3 text-left" onClick={() => setOpen(isOpen ? null : p.id)} aria-expanded={isOpen}>
                <span className="min-w-0"><span className="block text-[15px] font-semibold text-[#191f28]">{p.name}{isLeader(r) ? <span className="ml-1.5"><Chip tone="success">팀장</Chip></span> : null}</span><span className="block text-[13px] text-[#6b7684]">{r?.name ?? "역할 없음"}</span></span>
                <span className="text-[13px] font-semibold text-[#23392f]">{isOpen ? "접기" : "바꾸기"}</span>
              </button>
              {isOpen && (
                <div className="grid gap-3 rounded-xl bg-[#f9fafb] p-3">
                  {s.team && leaderRole && !isLeader(r) && <button type="button" className={smallGhost} disabled={busy === p.id} onClick={() => void setRole(p, leaderRole)}>이 팀 팀장으로 정하기</button>}
                  <label className="block text-[13px] font-medium text-[#4e5968]">역할
                    <select className="mt-1.5 block h-11 w-full rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px]" value={m?.role ?? ""} disabled={busy === p.id}
                      onChange={(e) => { const nr = usable.find((x) => x.id === e.target.value); if (nr) void setRole(p, nr); }}>
                      {usable.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                    </select>
                  </label>
                  <label className="block text-[13px] font-medium text-[#4e5968]">다른 자리로 옮기기
                    <select className="mt-1.5 block h-11 w-full rounded-xl border border-[#e5e8eb] bg-white px-3 text-[15px]" value="" disabled={busy === p.id}
                      onChange={(e) => { const to = spots[Number(e.target.value)]; if (to) void moveTo(p, to); }}>
                      <option value="">옮길 곳 고르기</option>
                      {spots.map((x, i) => same(x, s) ? null : <option key={i} value={i}>{spotText(x)}</option>)}
                    </select>
                  </label>
                </div>
              )}
            </li>
          );
        }) : <li className="px-4 py-4 text-[14px] text-[#8b95a1]">아직 아무도 없어요. 아래에서 넣어요.</li>}
      </Group>
      {(others.length > 0 || outside.length > 0) && (
        <Group title="여기로 넣기" footer="같은 회사 사람만 보여요. 새 사람은 '직원' 칸의 '새 직원'에서 먼저 만들어요.">
          {[...others, ...outside].map((p) => {
            const m = memberOf(p);
            return <Row key={p.id} title={p.name} sub={m ? `${roles.get(m.role)?.name ?? ""} · 지금 ${spotText({ company: m.company, branch: m.branch, team: m.team })}` : "소속 없음"}
              right={<span className="text-[14px] font-semibold text-[#23392f]">{busy === p.id ? "옮기는 중" : "여기로"}</span>} onClick={busy ? undefined : () => void moveHere(p)} />;
          })}
        </Group>
      )}
    </div>
  );
}
