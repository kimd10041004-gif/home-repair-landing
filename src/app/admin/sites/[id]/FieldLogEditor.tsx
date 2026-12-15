"use client";

import { SideButton } from "../../SidePane";
import { useCallback, useEffect, useState } from "react";
import type { FieldLog } from "@/lib/fieldLog";
import { crewHas } from "@/lib/orgShared";
import EntryComposer, { KINDS, type NewEntry } from "@/components/fieldlog/EntryComposer";
import { SITE_STAGE, siteRange } from "../SitesList";
import { Chip, callBtn, crewText, DetailLayout, Group, Slot, Icon, MoreMenu, NextCard, Notice, Page, PageHead, Row, Sheet, btn, btnBlock, ghost, ghostOnWhite, input as dsInput, label as dsLabel, textarea, type ChipTone, ask, useNotice, NoticeLine, whenText } from "../../ds";

const ST_TEXT = SITE_STAGE;
const ST_CHIP: Record<string, ChipTone> = { scheduled: "warn", working: "accent", done: "neutral" };

const fmt = (iso: string) => whenText(iso);
function todayKst(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
}

async function shareOrCopy(title: string, text: string, setMsg: { ok: (m: string) => void; info: (m: string) => void }) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return;
    } catch {
      /* 공유창을 닫은 경우 복사로 넘어간다 */
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    setMsg.ok("링크와 안내 문구를 복사했어요. 카톡에 붙여 넣으세요.");
  } catch {
    setMsg.info(`복사가 안 돼요. 아래 글을 길게 눌러 복사해 주세요.\n${text}`);
  }
}

/** 네이버 지도에서 주소 찾기 */
const mapUrl = (addr: string) => `https://map.naver.com/p/search/${encodeURIComponent(addr)}`;

export default function FieldLogEditor({ initial, initialMsg, canEdit = true, canTeam = true, crew = null, lead = null }: { initial: FieldLog; initialMsg?: string; canEdit?: boolean; canTeam?: boolean; /** 팀장: 계약서 앱 일정의 내 이름 */ crew?: string | null; /** 이 현장으로 이어진 상담(볼 수 있을 때만). phone은 연락처를 볼 수 있을 때만 */ lead?: { id: string; phone: string; area: string } | null }) {
  const [log, setLog] = useState<FieldLog>(initial);
  const [teams, setTeams] = useState<{ id: string; name: string }[]>([]);
  // 맡은 팀 고르기: 팀이 있고, 팀을 정할 수 있는 사람에게만 보인다
  useEffect(() => {
    if (!canTeam) return;
    fetch("/api/admin/staff/people", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setTeams(Array.isArray(d?.teams) ? d.teams : []))
      .catch(() => setTeams([]));
  }, [canTeam]);
  // 담당 팀장 고르기: 계약서 앱 인원표 이름(볼 수 있는 사람만). 못 불러오면 직접 적기만
  const [crewNames, setCrewNames] = useState<string[]>([]);
  useEffect(() => {
    if (!canTeam) return;
    fetch("/api/admin/staff/app", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const rows = (Array.isArray(d?.roster) ? d.roster : []) as { name?: string; role?: string }[];
        setCrewNames(rows.filter((x) => x.name).sort((a, b) => Number(b.role === "leader") - Number(a.role === "leader")).map((x) => x.name as string).slice(0, 12));
      })
      .catch(() => setCrewNames([]));
  }, [canTeam]);
  const [form, setForm] = useState({ team: initial.team ?? "", title: initial.title, customer: initial.customer, scope: initial.scope, startDate: initial.startDate, endDate: initial.endDate, status: initial.status, completedAt: initial.completedAt, plan: initial.plan ?? [], crewName: initial.crewName ?? "", addr: initial.addr ?? "", checklist: (initial.checklist ?? []).map((c) => ({ id: c.id, label: c.label })) });
  const [lastPosted, setLastPosted] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const note = useNotice(initialMsg);

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/admin/sites/${initial.id}`, { cache: "no-store" });
    if (res.ok) setLog(await res.json());
  }, [initial.id]);

  // 팀장이 올린 소식이 바로 보이도록, 화면으로 돌아올 때마다 다시 불러온다.
  useEffect(() => {
    const onFocus = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onFocus);
    window.addEventListener("focus", onFocus);
    return () => { document.removeEventListener("visibilitychange", onFocus); window.removeEventListener("focus", onFocus); };
  }, [refresh]);

  async function call(url: string, init: RequestInit, ok: string): Promise<boolean> {
    setBusy(true);
    note.clear();
    try {
      const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init.headers ?? {}) } });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "처리하지 못했습니다.");
      if (data && data.id) setLog(data);
      note.ok(ok);
      return true;
    } catch (e) {
      note.err(e instanceof Error ? e.message : "처리하지 못했어요. 인터넷 연결을 확인해 주세요.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function upload(file: File) {
    const fd = new FormData();
    fd.append("file", file);
    try {
      // 현장별 폴더(field-photos/<id>)에 저장해, 현장을 지우면 사진도 함께 지워지게 한다.
      const res = await fetch(`/api/crew/${log.id}/photos`, { method: "POST", body: fd, headers: { "x-crew-key": log.crewKey } });
      const data = await res.json();
      return res.ok ? { url: data.url as string } : { error: (data.error as string) ?? "업로드 실패" };
    } catch {
      return { error: "사진을 올리는 중 연결이 끊겼습니다." };
    }
  }

  const post = async (entry: NewEntry) => {
    const ok = await call(`/api/admin/sites/${log.id}/entries`, { method: "POST", body: JSON.stringify(entry) }, "소식을 올렸습니다. 고객님 링크에 바로 보입니다.");
    if (ok) setLastPosted(entry.text || (entry.photos.length ? `현장 사진 ${entry.photos.length}장` : "새 소식"));
    return ok;
  };
  const toggle = (itemId: string, done: boolean) => call(`/api/admin/sites/${log.id}/check`, { method: "POST", body: JSON.stringify({ itemId, done }) }, done ? "체크했습니다. 고객님 화면에도 반영됩니다." : "체크를 풀었습니다.");
  const removeEntry = async (id: string) => { if (await ask({ title: "이 소식을 지울까요?", text: "고객님 화면에서도 바로 빠져요.", ok: "지우기", danger: true })) void call(`/api/admin/sites/${log.id}/entries/${id}`, { method: "DELETE" }, "지웠습니다."); };
  // 상태는 사장님이 직접 바꿨을 때만 보낸다. (그 사이 팀장 체크로 '진행 중'이 된 걸 옛 화면 값으로 되돌리지 않게)
  const [statusTouched, setStatusTouched] = useState(false);
  const saveInfo = async (extra: Record<string, unknown> = {}, note = "현장 정보를 저장했습니다.") => {
    const { status, ...rest } = form;
    const ok = await call(`/api/admin/sites/${log.id}`, { method: "PUT", body: JSON.stringify({ ...rest, ...(statusTouched ? { status } : {}), ...extra }) }, note);
    if (ok) setStatusTouched(false);
    return ok;
  };

  async function complete() {
    const completedAt = form.completedAt || todayKst();
    setForm({ ...form, status: "done", completedAt });
    await saveInfo({ status: "done", completedAt }, log.contractNo ? "공사 완료로 바꿨습니다. 고객님 화면에 완료 확인서가 나옵니다. 계약서 완료 확인 서명과 잔금은 계약서에서 챙겨요." : "공사 완료로 바꿨습니다. 고객님 화면에 완료 확인서가 나옵니다.");
  }

  async function regenerateCrew() {
    if (!(await ask({ title: "팀장용 링크를 새로 만들까요?", text: "지금 링크는 더 이상 열리지 않아요. 팀장에게 새 링크를 다시 보내야 해요.", ok: "새로 만들기" }))) return;
    await saveInfo({ regenerateCrewKey: true }, "팀장용 링크를 새로 만들었습니다.");
  }

  function shareCustomer() {
    const link = `${window.location.origin}/site/${log.id}`;
    const who = form.customer ? `${form.customer}, ` : "";
    void shareOrCopy("다다철거 현장 일지", `[다다철거] ${who}${form.title} 현장 일지입니다. 공사 소식과 사진을 이 링크에서 보실 수 있어요.\n${link}`, note);
  }
  // 소식을 올린 직후: 고객님께 '새 소식' 카톡 보내기
  function notifyCustomer() {
    const link = `${window.location.origin}/site/${log.id}`;
    const who = form.customer ? `${form.customer}, ` : "";
    const brief = (lastPosted ?? "").replace(/\s+/g, " ").slice(0, 60);
    void shareOrCopy("다다철거 현장 소식", `[다다철거] ${who}${form.title} 현장 소식이 올라왔어요.${brief ? `\n“${brief}”` : ""}\n사진과 진행 상황은 여기서 보실 수 있습니다.\n${link}`, note);
    setLastPosted(null);
  }
  function shareCrew() {
    const link = `${window.location.origin}/site/${log.id}/crew?k=${log.crewKey}`;
    void shareOrCopy("현장 소식 올리기", `[다다철거 팀장용] ${form.title} 현장 소식 올리는 링크입니다. 도착·시작·마무리 때 사진과 함께 올려 주세요. (고객님께 보내지 마세요)\n${link}`, note);
  }

  async function removeSite() {
    if (!(await ask({ title: "이 현장 일지를 통째로 지울까요?", text: "고객님 링크와 팀장 링크도 열리지 않아요. 되돌릴 수 없어요.", ok: "지우기", danger: true }))) return;
    const res = await fetch(`/api/admin/sites/${log.id}`, { method: "DELETE" });
    if (res.ok) window.location.href = "/admin/sites";
    else note.err("지우지 못했어요. 다시 해 주세요.");
  }

  const input = dsInput;
  const ck = log.checklist ?? [];
  const doneN = ck.filter((c) => c.done).length;
  const pct = ck.length ? Math.round((doneN / ck.length) * 100) : 0;
  const todayPlan = (log.plan ?? []).filter((p) => p.date === todayKst());
  const md = (d: string) => (d ? d.slice(5).replace("-", "/") : "");
  const [infoOpen, setInfoOpen] = useState(false);
  const field = `${dsLabel} grid`;

  // 팀장(팀을 정할 수 없는 사람)은 소식 올리기가 먼저, 자기에게 보내는 '팀장에게 링크'·담당 팀장 고치기는 없음
  const leaderView = !canTeam;
  // '오늘'의 '소식' 버튼(#post)으로 오면 소식 올리기 칸으로
  useEffect(() => { if (window.location.hash === "#post") document.getElementById("post")?.scrollIntoView({ block: "start" }); }, []);
  const late = log.status !== "done" && Boolean(log.endDate) && log.endDate < todayKst();
  const composer = log.status !== "done" ? (
    <div id="post" className="min-w-0 scroll-mt-28"><EntryComposer upload={upload} post={post} /></div>
  ) : (
    <Notice>공사 완료된 현장이에요. 소식을 더 올리려면 현장 정보에서 상태를 &lsquo;공사 중&rsquo;으로 바꿔요.</Notice>
  );
  return (
    <Page wide>
      <PageHead section="sites"
        back={{ href: "/admin/sites", label: "현장" }}
        eyebrow={<span className="flex items-center gap-1.5"><Chip tone={ST_CHIP[log.status]}>{ST_TEXT[log.status]}</Chip>{log.contractNo && leaderView ? <Chip>계약 {log.contractNo}</Chip> : null}{log.contractNo && !leaderView ? <a href={`/admin/docs?q=${encodeURIComponent(log.contractNo)}`} className="inline-flex" title="계약서 보기"><Chip>계약 {log.contractNo} ›</Chip></a> : null}{log.contractNo && !leaderView ? <SideButton href={`/admin/docs?q=${encodeURIComponent(log.contractNo)}`} label="옆에 계약서" /> : null}</span>}
        title={log.title}
        sub={[log.customer, siteRange(log.startDate, log.endDate), log.entries.length ? `현장 소식 ${log.entries.length}개` : ""].filter(Boolean).join(" · ")}
        right={<MoreMenu items={[
          { label: "고객님 화면 미리 보기", sub: "새 창으로 열려요", onClick: () => window.open(`/site/${log.id}`, "_blank", "noopener") },
          canEdit && { label: "현장 정보 고치기", sub: "이름·날짜·팀장·공사 계획·체크 항목", onClick: () => setInfoOpen(true) },
          !leaderView && { label: "팀장용 링크 새로 만들기", sub: "이전 링크는 못 쓰게 돼요", onClick: () => void regenerateCrew() },
          { label: "이 현장 지우기", sub: "고객님·팀장 링크도 닫혀요", onClick: () => void removeSite(), danger: true },
        ]} />}
      />

      <DetailLayout
        main={<>
          <Slot n={1}>
      {late && canEdit && (
        <NextCard tone="urgent" title="먼저 하세요" text={`완료 예정일(${md(log.endDate)})이 지났어요. 공사가 끝났으면 완료 처리해 주세요.`}
          action={<button type="button" onClick={() => void complete()} disabled={busy} className={btn}>완료 처리하기</button>} />
      )}

          </Slot>
          <Slot n={3}>
      <NoticeLine n={note.notice} />
      {lastPosted && (
        <div className="flex items-center gap-3 rounded-2xl bg-[#eaf1ec] p-4">
          <p className="flex-1 text-[15px] font-semibold text-[#23392f]">고객님께 새 소식을 알려 드릴까요?</p>
          <button type="button" onClick={notifyCustomer} className="h-10 shrink-0 rounded-lg bg-[#23392f] px-3.5 text-[14px] font-semibold text-white">카톡으로 알리기</button>
          <button type="button" onClick={() => setLastPosted(null)} className="h-10 shrink-0 px-1 text-[14px] text-[#6b7684]" aria-label="알리지 않기">닫기</button>
        </div>
      )}

          </Slot>
          <Slot n={4}>
      {leaderView && composer}

          </Slot>
          <Slot n={6}>
      {!leaderView && composer}

          </Slot>
          <Slot n={7}>
      <section className="grid gap-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[15px] font-bold">올라간 소식 <span className="font-medium text-[#8b95a1]">{log.entries.length}</span></h2>
          <button type="button" onClick={() => void refresh()} aria-label="소식 새로고침" className="grid h-11 w-11 place-items-center rounded-full bg-white text-[#4e5968] ring-1 ring-[#e5e8eb]"><Icon name="refresh" size={17} /></button>
        </div>
        {log.entries.length === 0 ? <p className="rounded-2xl bg-white p-4 text-[14px] text-[#8b95a1]">아직 올라온 소식이 없어요.</p> : (
          <ul className="divide-y divide-[#f2f4f6] overflow-hidden rounded-2xl bg-white">
            {[...log.entries].reverse().map((e) => (
              <li key={e.id} className="flex gap-3 px-4 py-3.5">
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] text-[#8b95a1]">{fmt(e.at)} · {KINDS.find((k) => k.value === e.kind)?.label}{e.by === "crew" ? " · 팀장" : ""}</p>
                  {e.text && <p className="mt-1 whitespace-pre-line text-[15px]">{e.text}</p>}
                  {e.photos.length > 0 && (
                    <div className="mt-2 flex gap-1.5 overflow-x-auto">
                      {e.photos.map((p) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={p.url} src={p.url} alt="" className="h-16 w-16 shrink-0 rounded-lg object-cover" />
                      ))}
                    </div>
                  )}
                </div>
                <button type="button" disabled={busy} onClick={() => removeEntry(e.id)} className="min-h-11 shrink-0 self-start rounded-lg px-3 text-[13px] text-[#8b95a1] active:bg-[#f2f4f6]">지우기</button>
              </li>
            ))}
          </ul>
        )}
      </section>

          </Slot>
        </>}
        side={<>
          <Slot n={2}>
      {/* 한눈에: 진행률 + 링크 보내기 */}
      <div className="grid gap-4 rounded-2xl bg-white p-5">
        <div>
          <div className="flex items-baseline justify-between">
            <p className="text-[15px] font-semibold text-[#4e5968]">공정 {doneN}/{ck.length}</p>
            <p className="text-[24px] font-bold tabular-nums">{pct}%</p>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#f2f4f6]"><div className="h-2 rounded-full bg-[#23392f]" style={{ width: `${pct}%` }} /></div>
          <p className="mt-2 text-[14px] text-[#6b7684]">{log.crewName ? crewText(log.crewName) : canEdit && !leaderView
            ? <button type="button" onClick={() => setInfoOpen(true)} className="-my-1 inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#fdecee] px-2.5 font-semibold text-[#d22030]">팀장 미정 · 정하기<Icon name="chev" size={14} /></button>
            : <b className="font-semibold text-[#d22030]">팀장 미정</b>}{log.status !== "done" && log.endDate ? ` · 완료 예정 ${md(log.endDate)}` : ""}</p>
          {todayPlan.length > 0 && log.status !== "done" && <p className="mt-3 rounded-xl bg-[#f3f6f1] px-3.5 py-2.5 text-[15px] text-[#23392f]"><b className="mr-2 font-bold">오늘 할 일</b>{" "}{todayPlan.map((p) => p.text).join(" · ")}</p>}
        </div>
        <div className={`grid gap-2 ${leaderView ? "" : "min-[380px]:grid-cols-2"}`}>
          <button type="button" onClick={shareCustomer} className={ghost}><Icon name="user" size={18} />고객님께 링크</button>
          {!leaderView && <button type="button" onClick={shareCrew} className={ghost}><Icon name="sites" size={18} />팀장에게 링크</button>}
        </div>
        {lead?.phone && (
          <button type="button" onClick={() => { window.location.href = `sms:${lead.phone.replace(/[^0-9+]/g, "")}?body=${encodeURIComponent(`[다다철거] ${form.customer ? `${form.customer}, ` : ""}${form.title} 현장 일지입니다. 공사 소식과 사진을 이 링크에서 보실 수 있어요.\n${window.location.origin}/site/${log.id}`)}`; }}
            className="-mt-1 text-center text-[14px] font-semibold text-[#0e7a3e] active:underline">고객님 번호로 바로 문자 보내기</button>
        )}
        {!leaderView && <p className="-mt-2 text-[12px] leading-5 text-[#8b95a1]">팀장용 링크로는 이 현장에 소식·사진만 올릴 수 있고, 금액·다른 현장·관리자 화면은 못 봐요.</p>}
      </div>

          </Slot>
          <Slot n={5}>
      <Group title="공정 체크리스트" aside={<span className="text-[13px] font-medium text-[#8b95a1]">누르면 고객님 화면에도 바로 반영</span>}>
        {ck.map((c) => (
          <li key={c.id}>
            <button type="button" disabled={busy} aria-pressed={c.done} onClick={() => void toggle(c.id, !c.done)} className="flex min-h-[56px] w-full items-center gap-3 px-4 py-3 text-left active:bg-[#f9fafb]">
              <span aria-hidden className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${c.done ? "bg-[#23392f] text-white" : "ring-2 ring-inset ring-[#d1d6db]"}`}>{c.done ? <Icon name="check" size={15} /> : null}</span>
              <span className={`flex-1 text-[16px] ${c.done ? "text-[#8b95a1] line-through decoration-[#c9ced4]" : "font-medium"}`}>{c.label}</span>
              {c.done && c.doneAt && <span className="text-[12px] text-[#8b95a1]">{fmt(c.doneAt)}{c.by === "crew" ? " · 팀장" : ""}</span>}
            </button>
          </li>
        ))}
        {ck.length === 0 && <Row title={<span className="font-medium text-[#8b95a1]">체크 항목이 없어요</span>} sub="현장 정보 고치기에서 넣을 수 있어요" />}
      </Group>

          </Slot>
          <Slot n={8}>
      <Group title="현장 정보" footer={canEdit ? "줄을 누르면 고칠 수 있어요." : undefined}>
        <Row title="주소" sub={log.addr || undefined} right={log.addr ? undefined : <span className="text-[15px] font-medium text-[#8b95a1]">안 적음</span>} onClick={canEdit ? () => setInfoOpen(true) : undefined}
          action={log.addr ? <a href={mapUrl(log.addr)} target="_blank" rel="noreferrer" className={callBtn}>지도</a> : undefined} />
        <Row title="고객님 호칭" right={<span className="text-[15px] font-medium text-[#4e5968]">{log.customer || "없음"}</span>} onClick={canEdit ? () => setInfoOpen(true) : undefined} />
        <Row title="담당 팀장" right={log.crewName ? <span className="text-[15px] font-medium text-[#4e5968]">{crew && crewHas(log.crewName, crew) ? `나 (${log.crewName})` : log.crewName}</span> : <Chip tone="danger">팀장 미정</Chip>} onClick={canEdit && !leaderView ? () => setInfoOpen(true) : undefined} />
        <Row title="날짜" right={<span className="text-[15px] font-medium text-[#4e5968]">{siteRange(log.startDate, log.endDate)}</span>} onClick={canEdit ? () => setInfoOpen(true) : undefined} />
        <Row title="공사 계획" right={<span className="text-[15px] font-medium text-[#4e5968]">{(log.plan ?? []).length ? `${(log.plan ?? []).length}일 적음` : "안 적음"}</span>} onClick={canEdit ? () => setInfoOpen(true) : undefined} />
        {log.scope ? <Row title="작업 범위" sub={log.scope} /> : null}
        {lead && <Row title="처음 상담" sub={lead.area || undefined} href={`/admin/leads/${lead.id}`}
          action={lead.phone ? <a href={`tel:${lead.phone.replace(/[^0-9+]/g, "")}`} className={callBtn} aria-label="고객님께 전화">전화</a> : undefined} />}
      </Group>
      {log.status === "done" && log.contractNo && !leaderView && (
        <div className="grid gap-2 rounded-2xl bg-white p-4">
          <p className="text-[14px] leading-relaxed text-[#4e5968]">공사를 끝냈어요. 계약서 {log.contractNo}에서 손님 완료 확인 서명과 잔금을 이어서 챙겨요.</p>
          <a href={`/admin/docs?q=${encodeURIComponent(log.contractNo)}`} className={`${ghostOnWhite} w-full`}>계약서에서 완료 확인·잔금 보기</a>
        </div>
      )}
      {log.status !== "done" && canEdit && !late && <button type="button" onClick={() => void complete()} disabled={busy} className={`${ghostOnWhite} w-full`}>공사 완료 처리 (완료 확인서 열기)</button>}

          </Slot>
        </>} />

      <Sheet open={infoOpen} title="현장 정보 고치기" onClose={() => setInfoOpen(false)}>
        <label className={field} htmlFor="f-title">현장 이름 (고객님께 보여요)
          <input id="f-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={input} />
        </label>
        <label className={field} htmlFor="f-addr">현장 주소 (직원·팀장만 봐요)
          <input id="f-addr" value={form.addr} onChange={(e) => setForm({ ...form, addr: e.target.value })} placeholder="예: 화성시 동탄대로 00, 101동 1203호" className={input} autoComplete="off" />
        </label>
        <label className={field} htmlFor="f-customer">고객님 호칭 (선택)
          <input id="f-customer" value={form.customer} onChange={(e) => setForm({ ...form, customer: e.target.value })} placeholder="예: 김OO 고객님" className={input} />
        </label>
        {canTeam && teams.length > 0 && (
          <label className={field} htmlFor="f-team">맡은 팀 (그 팀 팀장 계정에 이 현장이 보여요)
            <select id="f-team" value={form.team} onChange={(e) => setForm({ ...form, team: e.target.value })} className={input}>
              <option value="">팀 없음</option>
              {teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
        )}
        {!leaderView && (
          <label className={field} htmlFor="f-crew">담당 팀장 (선택)
            <input id="f-crew" value={form.crewName} onChange={(e) => setForm({ ...form, crewName: e.target.value })} placeholder="예: 박기사" className={input} />
          </label>
        )}
        {!leaderView && crewNames.length > 0 && (
          <div className="-mt-2 flex flex-wrap gap-1.5" aria-label="계약서 앱 팀장 이름에서 고르기">
            {crewNames.map((n) => (
              <button key={n} type="button" onClick={() => setForm({ ...form, crewName: n })}
                className={`inline-flex h-9 items-center rounded-full px-3 text-[14px] font-semibold ${form.crewName === n ? "bg-[#23392f] text-white" : "bg-white text-[#4e5968] ring-1 ring-[#e5e8eb]"}`}>{n}</button>
            ))}
          </div>
        )}
        <label className={field} htmlFor="f-scope">작업 범위 (완료 확인서에 들어가요)
          <textarea id="f-scope" value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })} rows={3} placeholder="예: 거실·주방·욕실 2칸 철거, 공용부 보양, 폐기물 반출" className={textarea} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={field} htmlFor="f-start">시작일<input id="f-start" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className={input} /></label>
          <label className={field} htmlFor="f-end">완료 예정일<input id="f-end" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className={input} /></label>
        </div>
        <div className="grid gap-2">
          <p className={dsLabel}>공사 계획 (고객님 화면에 날짜별로 보여요)</p>
          <ul className="flex flex-col gap-2">
            {form.plan.map((p, i) => (
              <li key={i} className="flex gap-2">
                <input type="date" value={p.date} aria-label={`${i + 1}번째 계획 날짜`} onChange={(e) => setForm({ ...form, plan: form.plan.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)) })} className="h-12 w-36 shrink-0 rounded-xl border border-[#e5e8eb] bg-white px-2 text-[14px]" />
                <input value={p.text} aria-label={`${i + 1}번째 계획 내용`} placeholder="예: 보양, 거실·주방 철거" onChange={(e) => setForm({ ...form, plan: form.plan.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} className="h-12 min-w-0 flex-1 rounded-xl border border-[#e5e8eb] bg-white px-3 text-base" />
                <button type="button" aria-label={`${i + 1}번째 계획 빼기`} onClick={() => setForm({ ...form, plan: form.plan.filter((_, j) => j !== i) })} className="h-12 w-12 shrink-0 rounded-xl bg-white text-[#8b95a1] ring-1 ring-[#e5e8eb]">×</button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => {
            const last = form.plan[form.plan.length - 1]?.date || form.startDate || todayKst();
            const next = form.plan.length ? new Date(new Date(`${last}T12:00:00+09:00`).getTime() + 86_400_000).toISOString().slice(0, 10) : last;
            setForm({ ...form, plan: [...form.plan, { date: next, text: "" }] });
          }} className="h-11 w-full rounded-xl border border-dashed border-[#c9ced4] bg-white text-[14px] font-semibold text-[#4e5968]">+ 하루 계획 추가</button>
        </div>
        <details className="rounded-2xl bg-white p-4">
          <summary className="cursor-pointer text-[15px] font-semibold">체크리스트 항목 고치기 ({form.checklist.length})</summary>
          <ul className="mt-3 space-y-2">
            {form.checklist.map((c, i) => (
              <li key={c.id} className="flex gap-2">
                <input value={c.label} aria-label={`${i + 1}번째 체크 항목`} onChange={(e) => setForm({ ...form, checklist: form.checklist.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} className="h-11 min-w-0 flex-1 rounded-xl border border-[#e5e8eb] px-3 text-base" />
                <button type="button" aria-label={`${i + 1}번째 체크 항목 빼기`} onClick={() => setForm({ ...form, checklist: form.checklist.filter((_, j) => j !== i) })} className="h-11 w-11 shrink-0 rounded-xl text-[#8b95a1] ring-1 ring-[#e5e8eb]">×</button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setForm({ ...form, checklist: [...form.checklist, { id: `n${Date.now().toString(36)}`, label: "" }] })} className="mt-2 h-11 rounded-xl border border-dashed border-[#c9ced4] px-3 text-[14px] font-semibold text-[#4e5968]">+ 항목 추가</button>
          <p className="mt-2 text-[12px] text-[#8b95a1]">항목 이름·추가·삭제는 아래 저장을 눌러야 반영돼요. 체크 여부는 체크리스트에서 바로 바뀌어요.</p>
        </details>
        <label className={field} htmlFor="f-status">상태
          <select id="f-status" value={statusTouched ? form.status : log.status} onChange={(e) => { setStatusTouched(true); setForm({ ...form, status: e.target.value as FieldLog["status"] }); }} className={input}>
            <option value="scheduled">착수 전</option>
            <option value="working">공사 중</option>
            <option value="done">완료</option>
          </select>
        </label>
        {(statusTouched ? form.status : log.status) === "done" && (<label className={field} htmlFor="f-done">완료일<input id="f-done" type="date" value={form.completedAt} onChange={(e) => setForm({ ...form, completedAt: e.target.value })} className={input} /></label>)}
        <NoticeLine n={note.notice} />
        <button type="button" onClick={() => void saveInfo().then((ok) => { if (ok) setInfoOpen(false); })} disabled={busy || !canEdit} className={btnBlock}>현장 정보 저장</button>
      </Sheet>
    </Page>
  );
}
