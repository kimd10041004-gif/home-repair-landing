"use client";

// 계약서 한 장의 현장 카드: 계약서 앱 '현장 진입 정보'와 '고객 진행 상황'과 같은 표·같은 손님 화면(/a/, /p/), docs_v9.
import { useEffect, useState } from "react";
import { dayShort, msText, ymdKst, type ContractData } from "@/lib/docsShared";
import { ask, Group, Icon, Row, Sheet, btn, ghostOnWhite, smallGhost, toast } from "../../../ds";
import { Field, Text } from "../../form";

const ACC_F: [string, string][] = [["gate", "공동현관"], ["door", "세대 도어락"], ["key", "열쇠·카드키"], ["lift", "엘리베이터·관리실"], ["park", "주차"], ["memo", "그 밖에"], ["contact", "현장 연락"]];
const ACC_WHY: Record<string, string> = { done: "작업 완료로 삭제", manual: "직접 삭제", customer: "손님이 삭제", expired: "보관 기한이 지나 자동 삭제", replaced: "새 링크로 바꾸며 삭제", contract_deleted: "계약 삭제로 삭제" };
type Acc = { status: string; by?: string; created?: number; filled?: number; purge?: number; deleted?: number; reason?: string; views?: { by: string; at: number }[]; link?: string | null } | null;
type Prog = { link: { url: string; views: number; lastView?: number; created?: number } | null; posts: { id: string; day: string; body: string; photos: number; by?: string; at?: number }[] };

const clientName = (c: ContractData) => (c.client?.kind === "biz" ? c.client?.bizname || c.fill?.bizname : c.client?.name || c.fill?.name) || "고객";
async function share(text: string, url: string) {
  if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (e) { if (e instanceof Error && e.name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(`${text}\n${url}`); toast("보낼 글과 링크를 복사했어요. 카톡에 붙여 넣어 보내 주세요."); } catch { toast(`${text}\n${url}`, "neutral"); }
}
async function post(url: string, body: Record<string, unknown>) {
  try {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    return r.ok ? d : { error: d.error ?? "처리하지 못했어요." };
  } catch { return { error: "인터넷 연결을 확인해 주세요." }; }
}

// ── 현장 진입 정보 ─────────────────────────────────────────
export function AccessCard({ cid, c, status, onChanged }: { cid: string; c: ContractData; status: string; onChanged: () => void }) {
  const [x, setX] = useState<Acc | undefined>(undefined);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<{ data: Record<string, string>; left: number } | null>(null);
  useEffect(() => {
    fetch(`/api/admin/docs/c/${cid}/acc`, { cache: "no-store" }).then((r) => r.json()).then((d) => setX(d.data ?? null)).catch(() => setX(null));
  }, [cid, tick]);
  // 진입 정보는 60초 뒤나 다른 앱으로 가면 닫힘(계약서 앱과 같음)
  useEffect(() => {
    if (!view) return;
    const t = setInterval(() => setView((v) => (v && v.left > 1 ? { ...v, left: v.left - 1 } : null)), 1000);
    const hid = () => { if (document.hidden) setView(null); };
    document.addEventListener("visibilitychange", hid);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", hid); };
  }, [view]);
  if (status !== "signed" && status !== "request") return null;
  const done = Boolean(c.done);
  const text = `[다다철거] 현장 진입 정보 입력\n${clientName(c)}님, 작업자가 현장에 들어가는 방법(공동현관·도어락 비밀번호, 열쇠 위치 등)을 아래 링크에 적어 주세요.\n· 비밀번호를 카톡·문자로 보내지 마시고 링크에만 적어 주세요.\n· 암호화해서 보관하고, 작업이 끝나면 바로 삭제합니다.`;
  async function make() {
    if (x?.status === "filled" && !(await ask({ title: "새 링크를 만들까요?", text: "손님이 이미 입력한 진입 정보가 있어요. 새 링크를 만들면 입력된 정보는 지워져요.", ok: "새 링크 만들기", danger: true }))) return;
    setBusy(true);
    const d = await post(`/api/admin/docs/c/${cid}/acc`, { op: "new" });
    setBusy(false);
    if (d.error) { toast(d.error, "danger"); return; }
    setTick((n) => n + 1);
    void share(text, d.link);
  }
  async function open() {
    const d = await post(`/api/admin/docs/c/${cid}/acc`, { op: "view" });
    if (d.error) { toast(d.error, "danger"); setTick((n) => n + 1); return; }
    setView({ data: d.data ?? {}, left: 60 });
    setTick((n) => n + 1);
  }
  async function del() {
    if (!(await ask({ title: "진입 정보를 지금 삭제할까요?", text: "되돌릴 수 없어요.", ok: "삭제", danger: true }))) return;
    const d = await post(`/api/admin/docs/c/${cid}/acc`, { op: "delete" });
    if (d.error) { toast(d.error, "danger"); return; }
    toast("삭제했어요", "neutral"); setTick((n) => n + 1); onChanged();
  }
  const st = x?.status ?? "";
  const views = x?.views ?? [];
  const lv = views[views.length - 1];
  return (
    <>
      <Group title="현장 진입 정보" footer={!x && !done ? "현관·공동현관 비밀번호 같은 진입 방법을 카톡으로 받지 말고, 손님이 링크에 직접 넣게 해요. 암호화해서 보관하고 완료확인서를 저장하면 바로 삭제돼요." : undefined}>
        {x === undefined ? <li className="px-4 py-3 text-[14px] text-[#8b95a1]">불러오는 중…</li>
          : done && st !== "filled" && st !== "pending" ? <Row title={x ? ACC_WHY[x.reason ?? ""] ?? "삭제됨" : "작업이 끝난 현장이에요."} sub={x ? msText(x.deleted || x.created) : undefined} />
          : done ? <Row title="완료확인서를 저장했어요" sub="진입 정보가 곧 삭제돼요." action={<button type="button" onClick={() => void del()} className={smallGhost}>지금 삭제</button>} />
          : !x ? <li className="px-4 py-3"><button type="button" disabled={busy} onClick={() => void make()} className={`${btn} w-full`}>손님에게 입력 링크 보내기</button></li>
          : st === "pending" ? <>
            <Row title="링크 보냄 · 아직 입력 전" chip={{ text: "입력 전", tone: "warn" }} sub={x.created ? msText(x.created) : undefined} />
            <li className="flex flex-wrap gap-2 px-4 py-3">
              {x.link && <button type="button" onClick={() => void share(text, x.link as string)} className={`${btn} flex-1`}>링크 다시 보내기</button>}
              <button type="button" disabled={busy} onClick={() => void make()} className={`${ghostOnWhite} flex-1`}>새 링크로 바꾸기</button>
            </li>
          </>
          : st === "filled" ? <>
            <Row title="🔒 손님이 입력했어요" chip={{ text: "입력됨", tone: "success" }} sub={`${x.filled ? msText(x.filled) : ""}${x.purge ? ` · 늦어도 ${msText(x.purge)} 자동 삭제` : ""} · 열람 ${views.length}번${lv ? ` (마지막 ${lv.by} ${msText(lv.at)})` : ""}`} />
            <li className="flex flex-wrap gap-2 px-4 py-3">
              <button type="button" onClick={() => void open()} className={`${btn} flex-1`}>진입 정보 보기</button>
              <button type="button" onClick={() => void del()} className={`${ghostOnWhite} flex-1`}>지금 삭제</button>
            </li>
          </>
          : <>
            <Row title={ACC_WHY[x.reason ?? ""] ?? "삭제됨"} sub={msText(x.deleted || x.created)} />
            <li className="px-4 py-3"><button type="button" disabled={busy} onClick={() => void make()} className={`${ghostOnWhite} w-full`}>새 입력 링크 보내기</button></li>
          </>}
      </Group>
      <Sheet open={!!view} title={`🔒 현장 진입 정보 (${view?.left ?? 0}초)`} onClose={() => setView(null)}>
        {view && <>
          <dl className="grid gap-2">
            {ACC_F.filter(([k]) => view.data[k]).map(([k, l]) => (
              <div key={k} className="rounded-xl bg-white p-3 ring-1 ring-[#e5e8eb]">
                <dt className="text-[13px] text-[#6b7684]">{l}</dt>
                <dd className={`whitespace-pre-line ${k === "gate" || k === "door" ? "text-[22px] font-extrabold tracking-wider" : "text-[15px]"}`}>{view.data[k]}</dd>
              </div>
            ))}
          </dl>
          <p className="text-[13px] text-[#6b7684]">본 기록이 남았어요. 캡처·카톡 전달·메모는 하지 말아 주세요. 60초 뒤나 다른 앱으로 가면 자동으로 닫혀요.</p>
        </>}
      </Sheet>
    </>
  );
}

// ── 고객 진행 상황 ─────────────────────────────────────────
export function ProgressCard({ cid, c, status }: { cid: string; c: ContractData; status: string }) {
  const [p, setP] = useState<Prog | null>(null);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [ed, setEd] = useState<null | { id?: string; day: string; body: string; photos: number }>(null);
  const [today] = useState(() => ymdKst(Date.now()));
  useEffect(() => {
    if (status !== "signed") return;
    fetch(`/api/admin/docs/c/${cid}/prog`, { cache: "no-store" }).then((r) => r.json()).then((d) => d.data && setP(d.data)).catch(() => undefined);
  }, [cid, tick, status]);
  if (status !== "signed") return null;
  const name = clientName(c);
  async function send(lastPost?: { day: string; body: string }) {
    setBusy(true);
    const d = await post(`/api/admin/docs/c/${cid}/prog`, { op: "link" });
    setBusy(false);
    if (d.error) { toast(d.error, "danger"); return; }
    const first = !p?.link;
    setTick((n) => n + 1);
    const last = lastPost ?? p?.posts[0];
    void share(first
      ? `[다다철거] ${name}님, 공사 진행 상황을 이 링크에서 보실 수 있습니다.\n작업 일정과 현장 사진을 날마다 올려 드립니다.`
      : `[다다철거] ${name}님, ${last ? `${Number(last.day.slice(5, 7))}월 ${Number(last.day.slice(8, 10))}일 ` : ""}공사 소식을 올렸습니다.${last?.body ? `\n"${last.body.slice(0, 60)}${last.body.length > 60 ? "…" : ""}"` : ""}\n사진과 자세한 내용은 아래 링크에서 보세요.`, d.url);
  }
  async function off() {
    if (!(await ask({ title: "진행 상황 링크를 끌까요?", text: "손님이 가진 링크는 더 이상 열리지 않고, 다시 보내면 새 링크가 나가요.", ok: "링크 끄기", danger: true }))) return;
    const d = await post(`/api/admin/docs/c/${cid}/prog`, { op: "revoke" });
    if (d.error) { toast(d.error, "danger"); return; }
    toast("링크를 껐어요", "neutral"); setTick((n) => n + 1);
  }
  async function save(alsoSend: boolean) {
    if (!ed) return;
    if (!ed.body.trim() && !ed.photos) { toast("손님께 보일 말을 적어 주세요", "danger"); return; }
    setBusy(true);
    const d = await post(`/api/admin/docs/c/${cid}/prog`, { op: "post", arg: { id: ed.id, day: ed.day, body: ed.body } });
    setBusy(false);
    if (d.error) { toast(d.error, "danger"); return; }
    const saved = { day: ed.day, body: ed.body.trim() };
    setEd(null); setTick((n) => n + 1);
    if (alsoSend) void send(saved); else toast("저장했어요");
  }
  async function down() {
    if (!ed?.id || !(await ask({ title: "이 소식을 손님 화면에서 내릴까요?", text: "현장 기록 사진은 그대로 남아요.", ok: "내리기", danger: true }))) return;
    const d = await post(`/api/admin/docs/c/${cid}/prog`, { op: "delete", arg: { id: ed.id } });
    if (d.error) { toast(d.error, "danger"); return; }
    setEd(null); setTick((n) => n + 1); toast("내렸어요", "neutral");
  }
  const posts = p?.posts ?? [];
  return (
    <>
      <Group title="고객 진행 상황" aside={<button type="button" onClick={() => setEd({ day: today, body: "", photos: 0 })} className={smallGhost}><Icon name="plus" size={16} />소식 올리기</button>}
        footer={p?.link ? undefined : "손님에게 진행 상황 링크를 보내면 단계·일정과 여기서 올린 소식·고른 사진만 보여요. 특이사항·내부 메모·금액은 보이지 않아요."}>
        {p?.link && <Row title="🔗 링크 보냄" sub={`손님이 ${p.link.views}번 봤어요${p.link.lastView ? ` (마지막 ${msText(p.link.lastView)})` : ""}`}
          action={<a href={`${p.link.url}&pv=1`} target="_blank" rel="noopener noreferrer" className={smallGhost}>손님 화면</a>} />}
        {posts.slice(0, 6).map((x) => (
          <Row key={x.id} title={`${dayShort(x.day)} ${x.body.slice(0, 40)}${x.body.length > 40 ? "…" : ""}`} sub={[x.by, x.photos ? `사진 ${x.photos}장` : ""].filter(Boolean).join(" · ") || undefined}
            onClick={() => setEd({ id: x.id, day: x.day, body: x.body, photos: x.photos })} />
        ))}
        {posts.length > 6 && <li className="px-4 py-2 text-[13px] text-[#8b95a1]">외 {posts.length - 6}건</li>}
        <li className="flex flex-wrap gap-2 px-4 py-3">
          <button type="button" disabled={busy} onClick={() => void send()} className={`${btn} flex-1`}>{p?.link ? "손님에게 알리기" : "진행 상황 링크 보내기"}</button>
          {p?.link && <button type="button" onClick={() => void off()} className={`${ghostOnWhite} flex-1`}>링크 끄기</button>}
        </li>
      </Group>
      <Sheet open={!!ed} title={ed?.id ? "손님 소식 고치기" : "손님 소식 올리기"} onClose={() => setEd(null)}>
        {ed && <>
          <p className="-mt-2 text-[14px] text-[#6b7684]">{name}님 진행 상황 화면에 그대로 보여요. 민원·파손 같은 내부 이야기는 쓰지 말아 주세요.</p>
          <Field k="날짜"><Text type="date" value={ed.day} onChange={(v) => setEd({ ...ed, day: v })} /></Field>
          <label className="grid gap-1.5"><span className="text-[14px] font-semibold">손님에게 보일 말</span>
            <textarea value={ed.body} maxLength={1000} rows={4} onChange={(e) => setEd({ ...ed, body: e.target.value })} placeholder="예: 오늘 거실·주방 천장 철거를 마쳤습니다. 내일은 욕실 타일을 철거합니다."
              className="w-full rounded-xl border border-[#e5e8eb] bg-white p-3 text-base" /></label>
          <p className="text-[13px] text-[#6b7684]">{ed.photos ? `고른 사진 ${ed.photos}장은 그대로 보여요. ` : ""}사진은 계약서 앱 현장 기록에서 골라 붙여요.</p>
          <button type="button" disabled={busy} onClick={() => void save(true)} className={`${btn} w-full`}>저장하고 손님에게 알리기</button>
          <button type="button" disabled={busy} onClick={() => void save(false)} className={`${ghostOnWhite} w-full`}>저장만</button>
          {ed.id && <button type="button" onClick={() => void down()} className="h-11 w-full rounded-xl text-[15px] font-semibold text-[#d22030]">손님 화면에서 내리기</button>}
        </>}
      </Sheet>
    </>
  );
}
