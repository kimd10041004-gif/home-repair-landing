"use client";

// 직원 한 명: 지금 상태, 역할·소속, 할 수 있는 일, 비밀번호 링크, 막기·그만둠, 맡은 상담 넘기기, 이 사람 기록
import { particle } from "@/lib/josa";
import { useCallback, useEffect, useState } from "react";
import { APP_ROLE_TEXT, contractAppRole, PERSON_STATUS_LABEL, type Perms } from "@/lib/orgShared";
import { Empty, Group, NextCard, PageHead, Row, Sheet } from "../../partners/ui";
import { btnBlock, input, label } from "../../partners/parts";
import { call, errText, PermMatrix, PersonForm, personTone, SetupLinkView, useNames, useOrg } from "../shared";
import { LogList } from "../StaffAdmin";
import { toast, Skeleton, ContactBar, DetailLayout, MoreMenu, Page, Slot } from "../../ds";

type SheetKind = "edit" | "link" | "pause" | "leave" | "handover" | "perms" | "appname" | null;
type RosterRow = { name: string; role: string; linked: { id: string; name: string } | null };

export default function StaffPerson({ id, base = "/admin", api = "/api/admin/staff" }: { id: string; base?: string; api?: string }) {
  const { data: d, error, load } = useOrg(api);
  const { n, where } = useNames(d);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [to, setTo] = useState("");
  // 계약서 앱 인원표: 팀장 이름을 이 직원 계정에 묶는다(이름 대신 계정으로 '내 현장'을 고르게)
  const [roster, setRoster] = useState<RosterRow[] | null>(null);
  const loadRoster = useCallback(() => {
    call<{ roster: RosterRow[] }>(`${api}/app`, "GET").then((r) => setRoster(r.roster ?? [])).catch(() => setRoster(null));
  }, [api]);
  useEffect(() => { loadRoster(); }, [loadRoster]);

  if (error) return <Wrap base={base}><p className="rounded-2xl bg-[#ffeeee] p-4 text-[15px] text-[#d22030]">{error}</p></Wrap>;
  if (!d) return <Wrap base={base}><Skeleton /></Wrap>;
  const p = d.people.find((x) => x.id === id);
  if (!p) return <Wrap base={base}><Empty title="찾을 수 없는 직원이에요" text="볼 수 있는 범위 밖이거나 없는 사람이에요." /></Wrap>;
  const t = personTone(p);
  const isMe = p.id === d.me;
  const m = p.members[0];
  // 여러 소속이면 권한을 합쳐서 보여 준다(가장 넓은 범위)
  const merged: Perms = {};
  for (const x of p.members) {
    const r = d.roles.find((y) => y.id === x.role);
    for (const [k, v] of Object.entries(r?.perms ?? {})) {
      const order = ["own", "team", "branch", "company", "all"];
      if (!merged[k] || order.indexOf(v) > order.indexOf(merged[k])) merged[k] = v;
    }
  }
  // 계약서 앱 역할은 다다철거 소속 권한만으로 정해진다
  const dadaPerms: Perms = {};
  for (const x of p.members.filter((y) => y.company === "dada")) {
    const r = d.roles.find((y) => y.id === x.role);
    for (const [k, v] of Object.entries(r?.perms ?? {})) {
      const order = ["own", "team", "branch", "company", "all"];
      if (!dadaPerms[k] || order.indexOf(v) > order.indexOf(dadaPerms[k])) dadaPerms[k] = v;
    }
  }
  const app = APP_ROLE_TEXT[contractAppRole(dadaPerms) ?? "none"];
  const others = d.people.filter((x) => x.id !== p.id && x.status === "active");

  async function act(body: Record<string, unknown>, ok: string) {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const r = await call<{ setupUrl?: string; moved?: number; skipped?: number }>(`${api}/${p!.id}`, "POST", body);
      if (r.setupUrl) setLink(r.setupUrl);
      else setSheet(null);
      const done = body.action === "handover" ? `상담 ${r.moved ?? 0}건을 넘겼어요.${r.skipped ? ` ${r.skipped}건은 넘길 권한이 없어 그대로예요.` : ""}` : ok;
      if (r.skipped) setMsg(done); else toast(done);
      await load();
      if (body.action === "app_link") loadRoster();
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  }

  // 다음 할 일 한 가지
  const next = p.root ? null
    : p.status === "invited" ? { text: p.setupOpen ? "아직 비밀번호를 안 정했어요. 안내를 못 받았다면 새 링크를 보내 주세요." : "비밀번호 정하기 링크가 지났어요. 새 링크를 만들어 보내 주세요.", tone: "wait" as const, label: "새 링크 만들기", go: () => { setLink(null); setSheet("link"); } }
    : p.locked ? { text: "비밀번호를 5번 틀려서 15분 동안 잠겼어요. 잊어버렸다면 새 링크로 다시 정하게 해 주세요.", tone: "urgent" as const, label: "비밀번호 다시 정하기", go: () => { setLink(null); setSheet("link"); } }
    : p.status === "paused" ? { text: "잠시 막아 둔 계정이에요. 다시 열면 바로 로그인할 수 있어요.", tone: "none" as const, label: "다시 열기", go: () => void act({ action: "status", status: "active" }, "다시 열었어요.") }
    : null;

  return (
    <Wrap base={base}>
      <PageHead section="staff" title={p.name} back={{ href: `${base}/staff`, label: "직원·권한" }} sub={<>{where(p)}<br />{p.root ? "모든 권한" : `${PERSON_STATUS_LABEL[p.status]} · ${t.text}`}</>} right={!p.root && !isMe && p.status !== "left" ? <MoreMenu items={[
          { label: "맡은 상담 넘기기", sub: "휴가·퇴사 때 다른 사람에게 한 번에", onClick: () => { setTo(""); setSheet("handover"); } },
          p.status === "active" ? { label: "잠시 막기", sub: "휴가·조사 중. 로그인이 바로 끊기고 언제든 다시 열 수 있어요", onClick: () => setSheet("pause") } : null,
          p.status === "paused" ? { label: "다시 열기", onClick: () => void act({ action: "status", status: "active" }, "다시 열었어요.") } : null,
          { label: "그만둠 처리", sub: "로그인이 끊기고 다시 열 수 없어요. 한 일 기록은 남아요", danger: true, onClick: () => setSheet("leave") },
        ]} /> : undefined} />
      <DetailLayout
        main={<>
          <Slot n={1}>
      {p.phone && !p.root && <ContactBar phone={p.phone} />}
      {msg && <p className="rounded-xl bg-[#e5f6ec] p-3 text-[14px] text-[#0e7a3e]" role="status">{msg}</p>}
      {err && !sheet && <p className="rounded-xl bg-[#ffeeee] p-3 text-[14px] text-[#d22030]" role="alert">{err}</p>}
      {next && <NextCard title="다음 할 일" text={next.text} tone={next.tone} action={<button type="button" className={btnBlock} disabled={busy} onClick={next.go}>{next.label}</button>} />}

          </Slot>
          <Slot n={3}>
      <div className="grid gap-1.5">
        <h2 className="px-1 text-[13px] font-semibold text-[#6b7684]">{isMe ? "내 기록" : "이 사람 기록"}</h2>
        <LogList d={d} api={api} person={p.id} />
      </div>

          </Slot>
        </>}
        side={<>
          <Slot n={2}>
      {!p.root && (
        <Group title="계정">
          <Row title="로그인 아이디" right={<span className="text-[15px] font-semibold">{p.login}</span>} />
          <Row title="소속·역할" sub={p.members.map((x) => [n("c", x.company), n("b", x.branch), n("t", x.team), n("r", x.role)].filter(Boolean).join(" · ")).join(" / ") || "없음"} onClick={!isMe && p.status !== "left" ? () => setSheet("edit") : undefined} />
          <Row title="할 수 있는 일" sub="기능별 범위 보기" onClick={() => setSheet("perms")} />
          <Row title="계약서 앱" sub={app.short === "못 들어감" ? app.sub : `같은 아이디·비밀번호로 들어가요. ${app.sub}`} right={app.short} />
          {app.short !== "못 들어감" && roster && (() => {
            const mine = roster.find((r) => r.linked?.id === p.id);
            return <Row title="계약서 앱 팀장 이름" sub={mine ? "이 이름이 들어간 현장이 이 사람 것으로 보여요" : `연결 안 됨 · 지금은 직원 이름(${p.name})과 같은 현장만 보여요`}
              right={mine ? <span className="text-[15px] font-semibold text-[#191f28]">{mine.name}</span> : <span className="text-[14px] font-semibold text-[#a35c00]">연결 안 됨</span>}
              onClick={!isMe && p.status !== "left" ? () => setSheet("appname") : undefined} />;
          })()}
          {p.status !== "left" && !isMe && <Row title={p.hasPass ? "비밀번호 다시 정하기 링크" : "비밀번호 정하기 링크"} sub={p.hasPass ? "잊어버렸을 때. 만들면 지금 로그인은 끊겨요" : "처음 로그인 전에 비밀번호를 정해요"} onClick={() => { setLink(null); setSheet("link"); }} />}
        </Group>
      )}

          </Slot>
        </>} />

      <Sheet open={sheet === "edit"} title="소속·역할 바꾸기" onClose={() => setSheet(null)}>
        {sheet === "edit" && <PersonForm d={d} submitLabel="저장" draft={{ id: p.id, name: p.name, login: p.login ?? "", phone: p.phone, company: m?.company ?? "", branch: m?.branch ?? "", team: m?.team ?? "", role: m?.role ?? "" }} onSaved={async () => { await load(); setSheet(null); toast("저장했어요. 역할이 바뀌었으면 다시 로그인해야 해요."); }} />}
      </Sheet>
      <Sheet open={sheet === "appname"} title="계약서 앱 팀장 이름 고르기" onClose={() => setSheet(null)}>
        <p className="-mt-2 text-[14px] leading-snug text-[#6b7684]">계약서 앱 일정의 &lsquo;인원&rsquo;에 적는 이름이에요. 고르면 그 이름이 들어간 현장이 {p.name}님 계약서 앱에 보여요. 이름을 잘못 적어 현장이 안 보이는 일이 없어져요.</p>
        {roster && roster.length > 0 ? (
          <ul className="divide-y divide-[#f2f4f6] overflow-hidden rounded-2xl bg-white">
            {roster.map((r) => {
              const mine = r.linked?.id === p.id;
              const other = r.linked && !mine;
              return <Row key={r.name} title={r.name} sub={other ? `${r.linked!.name}님에게 연결됨` : mine ? "지금 연결된 이름" : r.role === "leader" ? "팀장" : undefined}
                onClick={other || busy ? undefined : () => void act({ action: "app_link", name: mine ? "" : r.name }, mine ? "연결을 풀었어요. 이제 직원 이름으로 현장을 찾아요." : `'${r.name}'${particle(r.name, "로")} 연결했어요.`)}
                right={mine ? <span className="text-[14px] font-semibold text-[#d22030]">풀기</span> : undefined} />;
            })}
          </ul>
        ) : <Empty title="계약서 앱 인원표가 비어 있어요" text="계약서 앱 설정 → 인원에서 팀장 이름을 먼저 넣어 주세요" />}
        {err && <p className="rounded-xl bg-[#ffeeee] px-4 py-3 text-[14px] text-[#b0182a]" role="alert">{err}</p>}
      </Sheet>
      <Sheet open={sheet === "perms"} title={`${p.name}님이 할 수 있는 일`} onClose={() => setSheet(null)}>
        <PermMatrix perms={merged} readOnly />
      </Sheet>
      <Sheet open={sheet === "link"} title="비밀번호 정하기 링크" onClose={() => setSheet(null)}>
        {link ? <SetupLinkView name={p.name} login={p.login ?? ""} url={link} onDone={() => setSheet(null)} /> : (
          <div className="grid gap-4">
            <p className="text-[15px] leading-relaxed text-[#333d4b]">새 링크를 만들면 예전 링크는 못 쓰고, {p.hasPass ? "지금 로그인한 기기도 모두 로그아웃돼요." : "72시간 안에 비밀번호를 정해야 해요."}</p>
            {err && <p className="rounded-xl bg-[#ffeeee] p-3 text-[14px] text-[#d22030]" role="alert">{err}</p>}
            <button type="button" className={btnBlock} disabled={busy} onClick={() => void act({ action: "link" }, "")}>{busy ? "만드는 중" : "새 링크 만들기"}</button>
          </div>
        )}
      </Sheet>
      <Sheet open={sheet === "pause"} title="잠시 막기" onClose={() => setSheet(null)}>
        <div className="grid gap-4">
          <p className="text-[15px] leading-relaxed text-[#333d4b]">{p.name}님은 바로 로그아웃되고, 다시 열 때까지 로그인할 수 없어요. 맡은 상담은 그대로 있으니, 급한 것은 먼저 넘겨 주세요.</p>
          {err && <p className="rounded-xl bg-[#ffeeee] p-3 text-[14px] text-[#d22030]" role="alert">{err}</p>}
          <button type="button" className={btnBlock} disabled={busy} onClick={() => void act({ action: "status", status: "paused" }, "잠시 막았어요.")}>막기</button>
        </div>
      </Sheet>
      <Sheet open={sheet === "leave"} title="그만둠 처리" onClose={() => setSheet(null)}>
        <div className="grid gap-4">
          <p className="text-[15px] leading-relaxed text-[#333d4b]">{p.name}님 계정을 닫아요. 다시 열 수 없고, 소속도 끝나요. 한 일 기록은 남아요. 맡은 상담이 있으면 먼저 넘겨 주세요.</p>
          {err && <p className="rounded-xl bg-[#ffeeee] p-3 text-[14px] text-[#d22030]" role="alert">{err}</p>}
          <button type="button" className={`${btnBlock} bg-[#f04452]`} disabled={busy} onClick={() => void act({ action: "status", status: "left" }, "그만둠 처리했어요.")}>그만둠 처리</button>
        </div>
      </Sheet>
      <Sheet open={sheet === "handover"} title="맡은 상담 넘기기" onClose={() => setSheet(null)}>
        <div className="grid gap-4">
          <p className="text-[15px] leading-relaxed text-[#333d4b]">{p.name}님이 맡은 상담을 모두 다른 사람에게 넘겨요. 넘긴 것은 기록에 남아요.</p>
          <label className={label}>넘겨받을 사람
            <select className={input} value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="">골라 주세요</option>
              {others.map((x) => <option key={x.id} value={x.id}>{x.name}{x.root ? "" : ` · ${where(x)}`}</option>)}
            </select>
          </label>
          {err && <p className="rounded-xl bg-[#ffeeee] p-3 text-[14px] text-[#d22030]" role="alert">{err}</p>}
          <button type="button" className={btnBlock} disabled={busy || !to} onClick={() => void act({ action: "handover", to }, "")}>{busy ? "넘기는 중" : "넘기기"}</button>
        </div>
      </Sheet>
    </Wrap>
  );
}

function Wrap({ children, base }: { children: React.ReactNode; base: string }) {
  void base;
  return <Page wide>{children}</Page>;
}
