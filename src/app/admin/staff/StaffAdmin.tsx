"use client";

// 직원·권한: 직원 / 역할 / 회사·팀 / 기록 네 칸.
// 처음부터 여러 회사(직영·지점·가맹)를 담을 수 있게 짰고, 지금은 다다철거 본점 하나만 켜져 있다.
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { APP_ROLE_TEXT, COMPANY_KIND_LABEL, contractAppRole, LOG_LABEL, type Company, type LogItem, type OrgData, type Perms, type Role } from "@/lib/orgShared";
import { Empty, Group, PageHead, Row, Segmented, Sheet } from "../partners/ui";
import { btn, btnBlock, ghost, input, label } from "../partners/parts";
import { call, errText, PermMatrix, PersonForm, personTone, roleSummary, SetupLinkView, useNames, useOrg, type PersonDraft } from "./shared";
import { AddButton, Page, Skeleton, toast } from "../ds";

type Tab = "people" | "roles" | "org" | "log";
const TABS: { key: Tab; label: string }[] = [
  { key: "people", label: "직원" },
  { key: "roles", label: "역할" },
  { key: "org", label: "회사·팀" },
  { key: "log", label: "기록" },
];

export default function StaffAdmin({ base = "/admin", api = "/api/admin/staff" }: { base?: string; api?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => (TABS.some((t) => t.key === params.get("tab")) ? (params.get("tab") as Tab) : "people"));
  const { data: d, error, load } = useOrg(api);
  // 위 '+ 새 직원' 버튼 → 직원 칸에서 추가 시트를 연다
  const [addSignal, setAddSignal] = useState(0);
  const go = (t: Tab) => {
    setTab(t);
    router.replace(`${base}/staff?tab=${t}`, { scroll: false });
  };
  const counts = useMemo(() => ({ people: d?.people.filter((p) => p.status !== "left" && !p.root).length ?? 0, roles: d?.roles.filter((r) => r.status === "active").length ?? 0 }), [d]);

  return (
    <Page>
      <PageHead section="staff" badge title="직원·권한" back={{ href: `${base}/more`, label: "전체" }} sub="누가 무엇을 볼 수 있고 할 수 있는지 정해요."
        right={tab === "people" && d ? <AddButton label="새 직원" onClick={() => setAddSignal((n) => n + 1)} /> : undefined} />
      <div className="sticky top-[57px] z-30 -mx-4 bg-[#f2f4f6] px-4 py-2">
        <Segmented label="직원·권한 칸" value={tab} onChange={go} items={TABS.map((t) => ({ ...t, quiet: true, count: t.key === "people" ? counts.people : t.key === "roles" ? counts.roles : undefined }))} />
      </div>
      {error && <p className="rounded-2xl bg-[#ffeeee] p-4 text-[15px] text-[#d22030]" role="alert">{error}</p>}
      {!d && !error && <Skeleton />}
      {d && tab === "people" && <PeopleTab d={d} base={base} api={api} reload={load} addSignal={addSignal} />}
      {d && tab === "roles" && <RolesTab d={d} reload={load} />}
      {d && tab === "org" && <OrgTab d={d} reload={load} />}
      {d && tab === "log" && <LogTab d={d} api={api} />}
    </Page>
  );
}

// ── 직원 ─────────────────────────────────────────────────────────────────
function PeopleTab({ d, base, api, reload, addSignal }: { d: OrgData; base: string; api: string; reload: () => Promise<void>; addSignal: number }) {
  const { where } = useNames(d);
  const [adding, setAdding] = useState(false);
  const [made, setMade] = useState<{ name: string; login: string; url: string } | null>(null);
  const [showLeft, setShowLeft] = useState(false);
  const companies = d.companies.filter((c) => c.kind !== "hq");
  const firstCompany = companies.find((c) => c.status === "active");
  const draft: PersonDraft = { name: "", login: "", phone: "", company: firstCompany?.id ?? "", branch: d.branches.find((b) => b.company_id === firstCompany?.id && b.status === "active")?.id ?? "", team: "", role: "" };
  const root = d.people.find((p) => p.root);
  const staff = d.people.filter((p) => !p.root && p.status !== "left");
  const left = d.people.filter((p) => p.status === "left");
  const byCompany = (c: Company) => staff.filter((p) => p.members.some((m) => m.company === c.id));
  const noMember = staff.filter((p) => !p.members.length);
  const [lastDraft, setLastDraft] = useState<PersonDraft>(draft);
  // 위 버튼을 누를 때마다(신호 숫자가 바뀌면) 추가 시트를 연다
  const [seenSignal, setSeenSignal] = useState(addSignal);
  if (addSignal !== seenSignal) {
    setSeenSignal(addSignal);
    setLastDraft(draft);
    setAdding(true);
  }
  // 계약서 앱 인원표 연결 현황(팀장 이름 ↔ 직원 계정)
  type RosterAns = { roster: { name: string; role?: string; linked: { id: string; name: string } | null }[]; unlinked?: { id: string; name: string }[] };
  const [roster, setRoster] = useState<RosterAns | null>(null);
  const [rmsg, setRmsg] = useState<string | null>(null);
  const [picking, setPicking] = useState<{ id: string; name: string } | null>(null);
  const loadRoster = () => call<RosterAns>(`${api}/app`, "GET").then(setRoster).catch(() => setRoster(null));
  useEffect(() => { void loadRoster(); }, [api]); // eslint-disable-line react-hooks/exhaustive-deps
  async function autoLink() {
    setRmsg(null);
    try {
      const r = await call<{ linked: number }>(`${api}/app`, "POST", { action: "auto" });
      setRmsg(r.linked ? `${r.linked}명을 이름이 같은 팀장 이름에 연결했어요.` : "이름이 똑같이 하나만 맞는 사람이 없어요. 사람을 눌러 직접 골라 주세요.");
      await loadRoster();
    } catch (e) { setRmsg(errText(e)); }
  }
  async function linkTo(person: { id: string; name: string }, name: string) {
    try {
      await call(`${api}/${person.id}`, "POST", { action: "app_link", name });
      setPicking(null);
      toast(`${person.name}님을 '${name}'(으)로 연결했어요.`);
      await loadRoster();
    } catch (e) { setRmsg(errText(e)); setPicking(null); }
  }
  const freeNames = roster?.roster.filter((r) => !r.linked) ?? [];
  const unlinked = roster?.unlinked ?? [];
  const sameName = (p: { name: string }) => freeNames.find((r) => r.name === p.name.trim());
  const linkedPeople = roster?.roster.filter((r) => r.linked) ?? [];
  // '오늘'의 연결 할 일에서 #app-link로 오면, 목록이 그려진 뒤 그 자리로
  useEffect(() => {
    if (roster && typeof window !== "undefined" && window.location.hash === "#app-link") document.getElementById("app-link")?.scrollIntoView({ block: "start" });
  }, [roster]);
  return (
    <>
      {root && (
        <Group title="대표">
          <Row title={root.name} sub="모든 회사·모든 권한. 홈페이지 사장님 계정으로 로그인" tone="done" />
        </Group>
      )}
      {companies.map((c) => {
        const list = byCompany(c);
        if (!list.length && companies.length > 1) return null;
        return (
          <Group key={c.id} title={companies.length > 1 ? `${c.name} · ${COMPANY_KIND_LABEL[c.kind]}` : "직원"} footer={list.length ? undefined : undefined}>
            {list.length ? list.map((p) => {
              const t = personTone(p);
              return <Row key={p.id} href={`${base}/staff/${p.id}`} title={p.name} sub={`${where(p)} · ${t.text}`} tone={t.tone} />;
            }) : <li><Empty title="아직 직원이 없어요" text="직원을 추가하면 그 사람 역할에 맞는 메뉴만 보여요. 사장님 혼자일 때는 비워 두면 돼요." /></li>}
          </Group>
        );
      })}
      {roster && roster.roster.length > 0 && (
        <Group id="app-link" title="팀장 이름 연결" aside={<span className="text-[13px]">현장 직원 {linkedPeople.length}/{linkedPeople.length + unlinked.length}명 연결됨</span>}
          footer={rmsg ?? "계약서 앱 일정에 적는 팀장 이름을 직원 계정에 묶으면, 그 사람 휴대폰 '오늘'과 '현장'에 내 현장이 먼저 떠요."}>
          {unlinked.length > 0 && freeNames.length > 0
            ? unlinked.map((p) => {
              const same = sameName(p);
              return <Row key={p.id} tone="wait" title={p.name} sub={same ? `계약서 앱에 같은 이름 '${same.name}'이 있어요` : "아직 연결 안 됨 · 눌러서 계약서 앱 이름 고르기"}
                right={<span className="text-[14px] font-semibold text-[#23392f]">{same ? "바로 연결" : "고르기"}</span>}
                onClick={() => (same ? void linkTo(p, same.name) : setPicking(p))} />;
            })
            : <Row title={unlinked.length ? "연결할 계약서 앱 이름이 남지 않았어요" : "현장 직원은 모두 연결됐어요"} sub={unlinked.length ? "계약서 앱 설정의 인원에 이름을 더하면 여기서 고를 수 있어요" : undefined} tone="done" />}
          {roster.roster.filter((r) => r.linked).map((r) => <Row key={r.name} title={r.linked!.name} sub={`계약서 앱 이름 '${r.name}'`} href={`${base}/staff/${r.linked!.id}`} />)}
          {unlinked.some((p) => sameName(p)) && unlinked.filter((p) => sameName(p)).length > 1 && <Row title="이름이 같은 사람 한 번에 연결" sub="이름이 똑같이 하나만 맞을 때만 묶어요" onClick={() => void autoLink()} />}
        </Group>
      )}
      <Sheet open={!!picking} title={picking ? `${picking.name}님의 계약서 앱 이름` : ""} onClose={() => setPicking(null)}>
        <p className="-mt-2 text-[14px] text-[#6b7684]">계약서 앱 일정에 이 사람이 적히는 이름을 골라 주세요. 그 이름이 들어간 현장이 이 사람 &apos;내 현장&apos;이 돼요.</p>
        <Group>
          {freeNames.map((r) => <Row key={r.name} title={r.name} sub={r.role === "leader" ? "팀장" : undefined} onClick={() => picking && void linkTo(picking, r.name)} />)}
        </Group>
      </Sheet>
      {noMember.length > 0 && (
        <Group title="소속 없음">
          {noMember.map((p) => <Row key={p.id} href={`${base}/staff/${p.id}`} title={p.name} sub="소속이 없어 아무것도 못 봐요" tone="wait" />)}
        </Group>
      )}
      {left.length > 0 && (
        <Group title="그만둔 사람" aside={<button type="button" className="text-[13px] font-medium text-[#23392f]" onClick={() => setShowLeft((x) => !x)}>{showLeft ? "접기" : `${left.length}명 보기`}</button>}>
          {showLeft ? left.map((p) => <Row key={p.id} href={`${base}/staff/${p.id}`} title={p.name} sub="그만둠 · 기록은 남아 있어요" tone="none" />) : <Row title={`${left.length}명`} sub="로그인할 수 없고, 한 일 기록은 남아 있어요" />}
        </Group>
      )}
      <Sheet open={adding} title={made ? "비밀번호 정하기 링크" : "직원 추가"} onClose={() => { setAdding(false); setMade(null); }}>
        {made ? (
          <SetupLinkView name={made.name} login={made.login} url={made.url} onDone={() => { setAdding(false); setMade(null); }} />
        ) : (
          <PersonForm d={d} draft={lastDraft} submitLabel="추가하고 링크 만들기" onSaved={async (r) => {
            await reload();
            if (r.setupUrl) setMade({ name: r.name, login: r.login, url: r.setupUrl });
            else setAdding(false);
          }} />
        )}
      </Sheet>
    </>
  );
}

// ── 역할 ─────────────────────────────────────────────────────────────────
function RolesTab({ d, reload }: { d: OrgData; reload: () => Promise<void> }) {
  const [open, setOpen] = useState<Role | "new" | null>(null);
  const used = (r: Role) => d.people.filter((p) => p.status !== "left" && p.members.some((m) => m.role === r.id)).length;
  const templates = d.roles.filter((r) => r.company_id === null);
  const companyRoles = d.roles.filter((r) => r.company_id !== null);
  const { n } = useNames(d);
  return (
    <>
      <p className="px-1 text-[14px] leading-relaxed text-[#4e5968]">역할은 &lsquo;할 수 있는 일 묶음&rsquo;이에요. 직원에게 역할을 주면 그 범위만 보여요. 기본 역할을 그대로 쓰거나, 복사해서 우리 회사에 맞게 고쳐 쓰면 돼요.</p>
      <Group title="기본 역할" footer={d.root ? "기본 역할은 모든 회사(직영·지점·가맹)가 같이 써요. 고치면 그 역할을 가진 모든 직원에게 바로 적용돼요." : "기본 역할은 본사만 고칠 수 있어요. 복사해서 우리 회사 역할로 만들 수 있어요."}>
        {templates.map((r) => <Row key={r.id} onClick={() => setOpen(r)} title={<>{r.name}{r.locked ? <span className="ml-1.5 text-[12px] font-normal text-[#8b95a1]">고칠 수 없음</span> : null}{r.status === "off" ? <span className="ml-1.5 text-[12px] font-normal text-[#8b95a1]">꺼짐</span> : null}</>} sub={r.about || roleSummary(r)} right={used(r) ? `${used(r)}명` : undefined} />)}
      </Group>
      <Group title="우리 회사 역할" aside={<button type="button" className="text-[14px] font-semibold text-[#23392f]" onClick={() => setOpen("new")}>새로 만들기</button>}>
        {companyRoles.length ? companyRoles.map((r) => <Row key={r.id} onClick={() => setOpen(r)} title={r.name} sub={`${n("c", r.company_id)} · ${r.about || roleSummary(r)}`} right={used(r) ? `${used(r)}명` : undefined} />) : <li><Empty title="아직 없어요" text="기본 역할을 열고 '복사해서 새로 만들기'를 누르면 시작하기 쉬워요." /></li>}
      </Group>
      <Sheet open={open !== null} title={open === "new" ? "새 역할" : open ? open.name : ""} onClose={() => setOpen(null)}>
        {open && <RoleEditor key={open === "new" ? "new" : open.id} d={d} role={open === "new" ? null : open} usedBy={open === "new" ? 0 : used(open)} onCopy={(r) => setOpen({ ...r, id: "", name: `${r.name} (복사)`, company_id: null, locked: false })} onSaved={async () => { await reload(); setOpen(null); }} />}
      </Sheet>
    </>
  );
}

function RoleEditor({ d, role, usedBy, onCopy, onSaved }: { d: OrgData; role: Role | null; usedBy: number; onCopy: (r: Role) => void; onSaved: () => Promise<void> }) {
  const isNew = !role || !role.id;
  const companies = d.companies.filter((c) => c.status === "active" && c.kind !== "hq");
  const [name, setName] = useState(role?.name ?? "");
  const [about, setAbout] = useState(role?.about ?? "");
  const [perms, setPerms] = useState<Perms>(role?.perms ?? {});
  // 새 역할은 회사 하나에 속한다(기본 역할은 사장님이 '모든 회사'로 만들 수도 있다)
  const [company, setCompany] = useState<string>(isNew ? (companies[0]?.id ?? "") : (role?.company_id ?? ""));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const editable = !role?.locked && (isNew || role?.company_id !== null || d.root);
  async function save(status: "active" | "off" = "active") {
    setBusy(true);
    setErr(null);
    try {
      await call("/api/admin/staff/roles", "POST", { id: isNew ? "" : role!.id, company: isNew ? company : (role!.company_id ?? ""), name, about, perms, status });
      await onSaved();
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-4">
      {editable ? (
        <>
          <label className={label}>역할 이름<input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 상담 팀장" /></label>
          <label className={label}>한 줄 설명<input className={input} value={about} onChange={(e) => setAbout(e.target.value)} placeholder="예: 상담팀 전체 문의를 보고 나눠 줘요" /></label>
          {isNew && (
            <label className={label}>어느 회사 역할인지
              <select className={input} value={company} onChange={(e) => setCompany(e.target.value)}>
                {d.root && <option value="">모든 회사가 쓰는 기본 역할</option>}
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          )}
        </>
      ) : (
        <p className="text-[15px] leading-relaxed text-[#4e5968]">{role?.about}</p>
      )}
      <div className="grid gap-1.5">
        <p className="px-1 text-[13px] text-[#6b7684]">범위: <b>맡은 것만</b>(자기에게 맡겨진 일) · <b>우리 팀</b> · <b>우리 지점</b> · <b>회사 전체</b>. 승인은 돈이 나가거나 되돌리기 어려운 일이에요.</p>
        <PermMatrix perms={perms} onChange={editable ? setPerms : undefined} readOnly={!editable} allowAll={d.root} />
        <p className="rounded-xl bg-white px-4 py-3 text-[14px] text-[#4e5968]">
          <b className="text-[#191f28]">계약서 앱: {APP_ROLE_TEXT[contractAppRole(perms) ?? "none"].title}</b><br />
          {APP_ROLE_TEXT[contractAppRole(perms) ?? "none"].sub}. 다다철거 소속일 때만이에요.
        </p>
      </div>
      {!editable && <p className="rounded-xl bg-[#f9fafb] p-3 text-[14px] text-[#4e5968]">{role?.locked ? "사장 역할은 그 회사의 모든 일을 할 수 있고, 바꿀 수 없어요." : "이 기본 역할은 본사만 고칠 수 있어요."}</p>}
      {usedBy > 0 && editable && !isNew && <p className="text-[13px] text-[#a35c00]">이 역할을 쓰는 직원 {usedBy}명에게 바로 적용되고, 그 직원들은 다시 로그인해야 해요.</p>}
      {err && <p className="rounded-xl bg-[#ffeeee] p-3 text-[14px] text-[#d22030]" role="alert">{err}</p>}
      {editable && <button type="button" className={btnBlock} disabled={busy || !name.trim()} onClick={() => void save()}>{busy ? "저장하는 중" : isNew ? "역할 만들기" : "저장"}</button>}
      {role && role.id && !role.locked && <button type="button" className={ghost} onClick={() => onCopy(role)}>복사해서 새로 만들기</button>}
      {role && role.id && editable && !isNew && (role.status === "active"
        ? <button type="button" className="h-11 text-[14px] text-[#6b7684] underline" disabled={busy || usedBy > 0} onClick={() => void save("off")}>{usedBy > 0 ? "쓰는 직원이 있어 끌 수 없어요" : "이 역할 끄기"}</button>
        : <button type="button" className="h-11 text-[14px] text-[#23392f] underline" disabled={busy} onClick={() => void save("active")}>다시 켜기</button>)}
    </div>
  );
}

// ── 조직(회사·지점·팀) ───────────────────────────────────────────────────
type UnitSheet = { kind: "company" | "branch" | "team"; id?: string; name: string; status: string; company?: string; branch?: string; type?: string; region?: string };
const newId = (p: string) => `${p}-${Date.now().toString(36)}${Math.floor(Math.random() * 36 ** 2).toString(36)}`;

function OrgTab({ d, reload }: { d: OrgData; reload: () => Promise<void> }) {
  const [open, setOpen] = useState<UnitSheet | null>(null);
  const companies = d.companies.filter((c) => c.kind !== "hq");
  const count = (k: "company" | "branch" | "team", id: string) => d.people.filter((p) => p.status !== "left" && p.members.some((m) => (k === "company" ? m.company : k === "branch" ? m.branch : m.team) === id)).length;
  return (
    <>
      <p className="px-1 text-[14px] leading-relaxed text-[#4e5968]">회사 → 지점 → 팀 순서로 나눠요. 지금은 다다철거 본점 하나예요. 지점·가맹점·팀이 생기면 여기서 추가하고, 직원을 그 자리에 넣으면 볼 수 있는 범위가 저절로 나뉘어요.</p>
      {companies.map((c) => {
        const branches = d.branches.filter((b) => b.company_id === c.id);
        const teams = d.teams.filter((t) => t.company_id === c.id);
        return (
          <Group key={c.id} title={`${c.name} · ${COMPANY_KIND_LABEL[c.kind]}${c.status !== "active" ? " · 꺼짐" : ""}`} aside={d.root ? <button type="button" className="text-[13px] font-medium text-[#23392f]" onClick={() => setOpen({ kind: "company", id: c.id, name: c.name, status: c.status, type: c.kind })}>고치기</button> : undefined}>
            {branches.map((b) => (
              <Row key={b.id} onClick={() => setOpen({ kind: "branch", id: b.id, name: b.name, status: b.status, company: c.id, region: b.region })} title={`지점 · ${b.name}`} sub={[b.region, `${count("branch", b.id)}명`, b.status !== "active" ? "꺼짐" : ""].filter(Boolean).join(" · ")} tone={b.status === "active" ? "done" : "none"} />
            ))}
            {teams.map((t) => (
              <Row key={t.id} onClick={() => setOpen({ kind: "team", id: t.id, name: t.name, status: t.status, company: c.id, branch: t.branch_id ?? "" })} title={`팀 · ${t.name}`} sub={[d.branches.find((b) => b.id === t.branch_id)?.name, `${count("team", t.id)}명`, t.status !== "active" ? "꺼짐" : ""].filter(Boolean).join(" · ")} tone={t.status === "active" ? "done" : "none"} />
            ))}
            <li className="grid grid-cols-2 gap-2 p-3">
              <button type="button" className={ghost} onClick={() => setOpen({ kind: "branch", name: "", status: "active", company: c.id, region: "" })}>지점 추가</button>
              <button type="button" className={ghost} onClick={() => setOpen({ kind: "team", name: "", status: "active", company: c.id, branch: branches[0]?.id ?? "" })}>팀 추가</button>
            </li>
          </Group>
        );
      })}
      {d.root && (
        <Group title="회사 늘리기" footer="가맹점·합류한 사장님 회사는 손님·돈·직원이 완전히 따로 보여요. 그 회사 사장님에게는 '사장' 역할을 주면 돼요. 가맹비를 받기 전에는 가맹사업법상 정보공개서 등록이 필요한지 먼저 확인해야 해요.">
          <Row onClick={() => setOpen({ kind: "company", name: "", status: "active", type: "franchise" })} title="회사 추가" sub="직영 · 가맹점 · 합류 사장님" />
        </Group>
      )}
      <Sheet open={open !== null} title={open ? `${open.id ? "" : "새 "}${open.kind === "company" ? "회사" : open.kind === "branch" ? "지점" : "팀"}` : ""} onClose={() => setOpen(null)}>
        {open && <UnitEditor key={`${open.kind}:${open.id ?? "new"}`} d={d} u={open} used={open.id ? count(open.kind, open.id) : 0} onSaved={async () => { await reload(); setOpen(null); }} />}
      </Sheet>
    </>
  );
}

function UnitEditor({ d, u, used, onSaved }: { d: OrgData; u: UnitSheet; used: number; onSaved: () => Promise<void> }) {
  const [f, setF] = useState<UnitSheet>(u);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function save(status = f.status) {
    setBusy(true);
    setErr(null);
    try {
      const id = f.id ?? newId(f.kind === "company" ? "co" : f.kind === "branch" ? "br" : "tm");
      await call("/api/admin/staff/units", "POST", { kind: f.kind, data: { ...f, id, status } });
      await onSaved();
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  }
  const branches = d.branches.filter((b) => b.company_id === f.company && b.status === "active");
  return (
    <div className="grid gap-4">
      <label className={label}>이름<input className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder={f.kind === "company" ? "예: 다다철거 강남점" : f.kind === "branch" ? "예: 경기 남부 지점" : "예: 현장 1팀"} /></label>
      {f.kind === "company" && !u.id && (
        <label className={label}>종류
          <select className={input} value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
            <option value="franchise">가맹점</option>
            <option value="owner">합류한 다른 사장님 회사</option>
            <option value="direct">직영(다른 법인)</option>
          </select>
        </label>
      )}
      {f.kind === "branch" && <label className={label}>지역 <span className="text-[#8b95a1]">(선택)</span><input className={input} value={f.region ?? ""} onChange={(e) => setF({ ...f, region: e.target.value })} placeholder="예: 수원·화성·오산" /></label>}
      {f.kind === "team" && branches.length > 0 && (
        <label className={label}>지점
          <select className={input} value={f.branch ?? ""} onChange={(e) => setF({ ...f, branch: e.target.value })}>
            <option value="">지점 없이 회사 전체 팀</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </label>
      )}
      {err && <p className="rounded-xl bg-[#ffeeee] p-3 text-[14px] text-[#d22030]" role="alert">{err}</p>}
      <button type="button" className={btnBlock} disabled={busy || !f.name.trim()} onClick={() => void save()}>{busy ? "저장하는 중" : u.id ? "저장" : "추가"}</button>
      {u.id && (f.status === "active"
        ? <button type="button" className="h-11 text-[14px] text-[#6b7684] underline" disabled={busy || used > 0} onClick={() => void save("off")}>{used > 0 ? `속한 직원 ${used}명이 있어 끌 수 없어요` : "끄기"}</button>
        : <button type="button" className="h-11 text-[14px] text-[#23392f] underline" disabled={busy} onClick={() => void save("active")}>다시 켜기</button>)}
    </div>
  );
}

// ── 기록 ─────────────────────────────────────────────────────────────────
export function LogList({ d, api, person }: { d: OrgData | null; api: string; person?: string }) {
  const [items, setItems] = useState<LogItem[] | null>(null);
  const [more, setMore] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const names = useNames(d);
  const q = (before?: number) => `${api}/log?limit=50${person ? `&person=${person}` : ""}${before ? `&before=${before}` : ""}`;
  useEffect(() => {
    call<{ items: LogItem[] }>(q(), "GET").then((r) => { setItems(r.items); setMore(r.items.length === 50); }).catch((e) => setErr(errText(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, person]);
  async function next() {
    const last = items?.[items.length - 1];
    if (!last) return;
    const r = await call<{ items: LogItem[] }>(q(last.id), "GET");
    setItems([...(items ?? []), ...r.items]);
    setMore(r.items.length === 50);
  }
  const target = (x: LogItem) => {
    if (x.type === "person") return names.n("p", x.target) || "직원";
    if (x.type === "role") return names.n("r", x.target) || String(x.detail?.name ?? "역할");
    if (x.type === "lead") return "상담";
    if (["company", "branch", "team"].includes(x.type)) return String(x.detail?.name ?? "");
    return x.type;
  };
  if (err) return <p className="rounded-2xl bg-[#ffeeee] p-4 text-[15px] text-[#d22030]">{err}</p>;
  if (!items) return <Skeleton />;
  return (
    <Group footer="기록은 고치거나 지울 수 없어요. 손님 연락처가 보이는 상담을 연 것도 남아요.">
      {items.length ? items.map((x) => (
        <Row key={x.id} title={`${LOG_LABEL[x.action] ?? x.action}${target(x) ? ` · ${target(x)}` : ""}`} sub={`${x.actorName ?? "시스템"} · ${new Date(x.at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}`} tone={x.action.endsWith("fail") || x.action.endsWith("locked") ? "urgent" : undefined} />
      )) : <li><Empty title="아직 기록이 없어요" /></li>}
      {more && <li className="p-3"><button type="button" className={`${btn} w-full bg-[#f2f4f6] text-[#333d4b]`} onClick={() => void next()}>더 보기</button></li>}
    </Group>
  );
}

function LogTab({ d, api }: { d: OrgData; api: string }) {
  return <LogList d={d} api={api} />;
}
