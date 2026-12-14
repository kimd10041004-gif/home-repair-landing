"use client";

// 직원 한 명: 지금 상태, 역할·소속, 할 수 있는 일, 비밀번호 링크, 막기·그만둠, 맡은 상담 넘기기, 이 사람 기록
import { useState } from "react";
import { APP_ROLE_TEXT, contractAppRole, PERSON_STATUS_LABEL, type Perms } from "@/lib/orgShared";
import { Empty, Group, NextCard, PageHead, Row, Sheet } from "../../partners/ui";
import { btnBlock, ghost, input, label } from "../../partners/parts";
import { call, errText, PermMatrix, PersonForm, personTone, SetupLinkView, useNames, useOrg } from "../shared";
import { LogList } from "../StaffAdmin";

type SheetKind = "edit" | "link" | "pause" | "leave" | "handover" | "perms" | null;

export default function StaffPerson({ id, base = "/admin", api = "/api/admin/staff" }: { id: string; base?: string; api?: string }) {
  const { data: d, error, load } = useOrg(api);
  const { n, where } = useNames(d);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [to, setTo] = useState("");

  if (error) return <Wrap base={base}><p className="rounded-2xl bg-red-50 p-4 text-[15px] text-red-700">{error}</p></Wrap>;
  if (!d) return <Wrap base={base}><p className="text-[15px] text-slate-500">불러오는 중…</p></Wrap>;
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
      setMsg(body.action === "handover" ? `상담 ${r.moved ?? 0}건을 넘겼어요.${r.skipped ? ` ${r.skipped}건은 넘길 권한이 없어 그대로예요.` : ""}` : ok);
      await load();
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
      <PageHead section="staff" title={p.name} back={{ href: `${base}/staff`, label: "직원·권한" }} sub={<>{where(p)}<br />{p.root ? "모든 권한" : `${PERSON_STATUS_LABEL[p.status]} · ${t.text}`}</>} right={p.phone && !p.root ? <a href={`tel:${p.phone}`} className={ghost}>전화</a> : undefined} />
      {msg && <p className="rounded-xl bg-emerald-50 p-3 text-[14px] text-emerald-800" role="status">{msg}</p>}
      {err && !sheet && <p className="rounded-xl bg-red-50 p-3 text-[14px] text-red-700" role="alert">{err}</p>}
      {next && <NextCard title="다음 할 일" text={next.text} tone={next.tone} action={<button type="button" className={btnBlock} disabled={busy} onClick={next.go}>{next.label}</button>} />}

      {!p.root && (
        <Group title="계정">
          <Row title="로그인 아이디" right={<span className="font-mono text-[14px]">{p.login}</span>} />
          <Row title="소속·역할" sub={p.members.map((x) => [n("c", x.company), n("b", x.branch), n("t", x.team), n("r", x.role)].filter(Boolean).join(" · ")).join(" / ") || "없음"} onClick={!isMe && p.status !== "left" ? () => setSheet("edit") : undefined} />
          <Row title="할 수 있는 일" sub="기능별 범위 보기" onClick={() => setSheet("perms")} />
          <Row title="계약서 앱" sub={app.short === "못 들어감" ? app.sub : `같은 아이디·비밀번호로 들어가요. ${app.sub}`} right={app.short} />
          {p.status !== "left" && !isMe && <Row title={p.hasPass ? "비밀번호 다시 정하기 링크" : "비밀번호 정하기 링크"} sub={p.hasPass ? "잊어버렸을 때. 만들면 지금 로그인은 끊겨요" : "처음 로그인 전에 비밀번호를 정해요"} onClick={() => { setLink(null); setSheet("link"); }} />}
        </Group>
      )}

      {!p.root && !isMe && p.status !== "left" && (
        <Group title="일 넘기기·막기" footer="막거나 그만둠 처리하면 그 사람의 로그인이 바로 끊겨요. 한 일 기록은 그대로 남아요.">
          <Row title="맡은 상담 넘기기" sub="휴가·퇴사 때 다른 사람에게 한 번에" onClick={() => { setTo(""); setSheet("handover"); }} />
          {p.status === "active" && <Row title="잠시 막기" sub="휴가·조사 중. 언제든 다시 열 수 있어요" onClick={() => setSheet("pause")} />}
          {p.status === "paused" && <Row title="다시 열기" onClick={() => void act({ action: "status", status: "active" }, "다시 열었어요.")} />}
          <Row title={<span className="text-red-600">그만둠 처리</span>} sub="다시 열 수 없어요. 다시 일하면 새로 추가해요" onClick={() => setSheet("leave")} />
        </Group>
      )}

      <div className="grid gap-1.5">
        <h2 className="px-1 text-[13px] font-semibold text-slate-500">{isMe ? "내 기록" : "이 사람 기록"}</h2>
        <LogList d={d} api={api} person={p.id} />
      </div>

      <Sheet open={sheet === "edit"} title="소속·역할 바꾸기" onClose={() => setSheet(null)}>
        {sheet === "edit" && <PersonForm d={d} submitLabel="저장" draft={{ id: p.id, name: p.name, login: p.login ?? "", phone: p.phone, company: m?.company ?? "", branch: m?.branch ?? "", team: m?.team ?? "", role: m?.role ?? "" }} onSaved={async () => { await load(); setSheet(null); setMsg("저장했어요. 역할이 바뀌었으면 그 사람은 다시 로그인해야 해요."); }} />}
      </Sheet>
      <Sheet open={sheet === "perms"} title={`${p.name}님이 할 수 있는 일`} onClose={() => setSheet(null)}>
        <PermMatrix perms={merged} readOnly />
      </Sheet>
      <Sheet open={sheet === "link"} title="비밀번호 정하기 링크" onClose={() => setSheet(null)}>
        {link ? <SetupLinkView name={p.name} login={p.login ?? ""} url={link} onDone={() => setSheet(null)} /> : (
          <div className="grid gap-4">
            <p className="text-[15px] leading-relaxed text-slate-700">새 링크를 만들면 예전 링크는 못 쓰고, {p.hasPass ? "지금 로그인한 기기도 모두 로그아웃돼요." : "72시간 안에 비밀번호를 정해야 해요."}</p>
            {err && <p className="rounded-xl bg-red-50 p-3 text-[14px] text-red-700" role="alert">{err}</p>}
            <button type="button" className={btnBlock} disabled={busy} onClick={() => void act({ action: "link" }, "")}>{busy ? "만드는 중" : "새 링크 만들기"}</button>
          </div>
        )}
      </Sheet>
      <Sheet open={sheet === "pause"} title="잠시 막기" onClose={() => setSheet(null)}>
        <div className="grid gap-4">
          <p className="text-[15px] leading-relaxed text-slate-700">{p.name}님은 바로 로그아웃되고, 다시 열 때까지 로그인할 수 없어요. 맡은 상담은 그대로 있으니, 급한 것은 먼저 넘겨 주세요.</p>
          {err && <p className="rounded-xl bg-red-50 p-3 text-[14px] text-red-700" role="alert">{err}</p>}
          <button type="button" className={btnBlock} disabled={busy} onClick={() => void act({ action: "status", status: "paused" }, "잠시 막았어요.")}>막기</button>
        </div>
      </Sheet>
      <Sheet open={sheet === "leave"} title="그만둠 처리" onClose={() => setSheet(null)}>
        <div className="grid gap-4">
          <p className="text-[15px] leading-relaxed text-slate-700">{p.name}님 계정을 닫아요. 다시 열 수 없고, 소속도 끝나요. 한 일 기록은 남아요. 맡은 상담이 있으면 먼저 넘겨 주세요.</p>
          {err && <p className="rounded-xl bg-red-50 p-3 text-[14px] text-red-700" role="alert">{err}</p>}
          <button type="button" className={`${btnBlock} bg-red-600`} disabled={busy} onClick={() => void act({ action: "status", status: "left" }, "그만둠 처리했어요.")}>그만둠 처리</button>
        </div>
      </Sheet>
      <Sheet open={sheet === "handover"} title="맡은 상담 넘기기" onClose={() => setSheet(null)}>
        <div className="grid gap-4">
          <p className="text-[15px] leading-relaxed text-slate-700">{p.name}님이 맡은 상담을 모두 다른 사람에게 넘겨요. 넘긴 것은 기록에 남아요.</p>
          <label className={label}>넘겨받을 사람
            <select className={input} value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="">골라 주세요</option>
              {others.map((x) => <option key={x.id} value={x.id}>{x.name}{x.root ? "" : ` · ${where(x)}`}</option>)}
            </select>
          </label>
          {err && <p className="rounded-xl bg-red-50 p-3 text-[14px] text-red-700" role="alert">{err}</p>}
          <button type="button" className={btnBlock} disabled={busy || !to} onClick={() => void act({ action: "handover", to }, "")}>{busy ? "넘기는 중" : "넘기기"}</button>
        </div>
      </Sheet>
    </Wrap>
  );
}

function Wrap({ children, base }: { children: React.ReactNode; base: string }) {
  void base;
  return <div className="mx-auto grid max-w-2xl gap-5 px-4 py-6 pb-32 text-slate-900">{children}</div>;
}
