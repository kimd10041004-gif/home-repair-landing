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

// ── 서류·사진(계약서 앱 docsBox와 같은 칸·같은 줄이기·512KB 조각) ─────────────────
const FILE_KINDS = ["철거 전 내부", "철거 전 외부", "철거 후 내부", "철거 후 외부", "현장사진", "폐기물 서류", "세금계산서·영수증", "고객 서류", "기타"];
const STAMP_KINDS = ["철거 전 내부", "철거 전 외부", "철거 후 내부", "철거 후 외부"];
const CHUNK = 512 * 1024;
type FileMeta = { id: string; kind: string; name: string; mime: string; size: number; n: number; created?: string };
const kb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);
/** 계약서 앱 shrink: 사진은 긴 변 2000px JPEG로 줄이고, 철거 전·후 사진에는 올린 날을 찍는다 */
async function shrink(file: File, stamp: string): Promise<File> {
  if (!/^image\//.test(file.type) || file.type === "image/gif") return file;
  try {
    const bmp = await createImageBitmap(file);
    const r = Math.min(1, 2000 / Math.max(bmp.width, bmp.height)), cv = document.createElement("canvas");
    cv.width = Math.round(bmp.width * r); cv.height = Math.round(bmp.height * r);
    const g = cv.getContext("2d"); if (!g) return file;
    g.drawImage(bmp, 0, 0, cv.width, cv.height); bmp.close?.();
    if (stamp) {
      const fs = Math.max(22, Math.round(cv.width / 32));
      g.font = `700 ${fs}px sans-serif`; const tw = g.measureText(stamp).width;
      g.fillStyle = "rgba(0,0,0,.62)"; g.fillRect(cv.width - tw - fs * 1.2, cv.height - fs * 1.9, tw + fs * 0.9, fs * 1.5);
      g.fillStyle = "#ffd43b"; g.textBaseline = "middle"; g.fillText(stamp, cv.width - tw - fs * 0.75, cv.height - fs * 1.15);
    }
    const b = await new Promise<Blob | null>((res) => cv.toBlob(res, "image/jpeg", 0.82));
    return b && (stamp || b.size < file.size) ? new File([b], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch { return file; }
}
const b64of = (buf: ArrayBuffer) => { let s = ""; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

export function FilesCard({ cid }: { cid: string }) {
  const [list, setList] = useState<FileMeta[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [kind, setKind] = useState(FILE_KINDS[4]);
  const [busy, setBusy] = useState<string | null>(null);
  const [view, setView] = useState<{ f: FileMeta; url: string | null } | null>(null);
  useEffect(() => {
    fetch(`/api/admin/docs/c/${cid}/files`, { cache: "no-store" }).then(async (r) => ({ ok: r.ok, d: await r.json().catch(() => ({})) }))
      .then(({ ok, d }) => { if (ok) setList(d.data ?? []); else setErr(d.error ?? "불러오지 못했어요."); }).catch(() => setErr("불러오지 못했어요."));
  }, [cid, tick]);
  useEffect(() => () => { if (view?.url) URL.revokeObjectURL(view.url); }, [view]);
  if (err && !list) return null;
  async function upload(files: File[]) {
    let ok = 0;
    try {
      for (let i = 0; i < files.length; i++) {
        setBusy(`올리는 중 ${i + 1}/${files.length}…`);
        const now = new Date();
        const stamp = STAMP_KINDS.includes(kind) ? `올린 날 ${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, "0")}.${String(now.getDate()).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}` : "";
        const f = await shrink(files[i], stamp);
        const mime = f.type === "application/pdf" ? "application/pdf" : /^image\/(jpeg|png|webp)$/.test(f.type) ? f.type : "";
        if (!mime) { toast(`${files[i].name}: 사진(JPG·PNG)이나 PDF만 올릴 수 있어요`, "danger"); continue; }
        if (f.size > 10 * 1024 * 1024) { toast(`${files[i].name}: 10MB가 넘어서 올릴 수 없어요`, "danger"); continue; }
        const buf = await f.arrayBuffer(), n = Math.max(1, Math.ceil(buf.byteLength / CHUNK));
        const b = await post(`/api/admin/docs/c/${cid}/files`, { op: "begin", arg: { kind, name: String(f.name || kind).slice(0, 80), mime, size: buf.byteLength, n } });
        if (b.error) { toast(b.error, "danger"); continue; }
        let bad = false;
        for (let k = 0; k < n && !bad; k++) { const c = await post(`/api/admin/docs/c/${cid}/files`, { op: "chunk", arg: { id: b.id, idx: k, b64: b64of(buf.slice(k * CHUNK, (k + 1) * CHUNK)) } }); if (c.error) { toast(c.error, "danger"); bad = true; } }
        if (bad) continue;
        const fin = await post(`/api/admin/docs/c/${cid}/files`, { op: "finish", arg: { id: b.id } });
        if (fin.error) { toast(fin.error, "danger"); continue; }
        ok++;
      }
      if (ok) toast(`${kind} ${ok}개를 저장했어요`);
    } finally { setBusy(null); setTick((n) => n + 1); }
  }
  function pick() {
    const inp = document.createElement("input");
    inp.type = "file"; inp.accept = "image/*,application/pdf"; inp.multiple = true;
    inp.onchange = () => { const F = [...(inp.files ?? [])]; if (F.length) void upload(F); };
    inp.click();
  }
  async function open(f: FileMeta) {
    setView({ f, url: null });
    const parts: Uint8Array[] = [];
    for (let k = 0; k < (f.n || 1); k++) {
      const g = await post(`/api/admin/docs/c/${cid}/files`, { op: "get", arg: { id: f.id, idx: k } });
      if (g.error) { toast(g.error, "danger"); setView(null); return; }
      const bin = atob(g.data); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); parts.push(u);
    }
    setView({ f, url: URL.createObjectURL(new Blob(parts as BlobPart[], { type: f.mime })) });
  }
  async function del(f: FileMeta) {
    if (!(await ask({ title: `${f.kind} 파일을 지울까요?`, text: `${f.name} · 지우면 되돌릴 수 없어요.`, ok: "지우기", danger: true }))) return;
    const d = await post(`/api/admin/docs/c/${cid}/files`, { op: "delete", arg: { id: f.id } });
    if (d.error) { toast(d.error, "danger"); return; }
    setView(null); toast("지웠어요", "neutral"); setTick((n) => n + 1);
  }
  const groups = FILE_KINDS.map((k) => [k, (list ?? []).filter((f) => f.kind === k)] as const).filter(([, l]) => l.length);
  return (
    <>
      <Group title={<>서류 · 사진 <span className="font-medium text-[#8b95a1]">{list?.length ?? 0}개</span></>} footer="현장 사진, 폐기물 처리 서류, 세금계산서, 손님 사업자등록증 등을 이 계약서에 묶어 보관해요. 손님에게는 보이지 않아요.">
        {groups.map(([k, l]) => l.map((f) => (
          <Row key={f.id} title={f.name} sub={`${k} · ${kb(f.size)}${f.created ? ` · ${f.created.slice(0, 10)}` : ""}`} onClick={() => void open(f)} />
        )))}
        {list && !list.length && <li className="px-4 py-3 text-[14px] text-[#8b95a1]">아직 올린 것이 없어요.</li>}
        <li className="grid gap-2 px-4 py-3">
          <select aria-label="올릴 칸" value={kind} onChange={(e) => setKind(e.target.value)} className="h-12 rounded-xl border border-[#e5e8eb] bg-white px-3 text-base">
            {FILE_KINDS.map((k) => <option key={k}>{k}</option>)}
          </select>
          <button type="button" disabled={!!busy} onClick={pick} className={`${btn} w-full`}>{busy ?? "사진·PDF 올리기"}</button>
          {STAMP_KINDS.includes(kind) && <p className="text-[12px] text-[#8b95a1]">철거 전·후 사진에는 올린 날짜가 찍혀요(계약서 앱과 같음).</p>}
        </li>
      </Group>
      <Sheet open={!!view} title={view?.f.kind ?? ""} onClose={() => setView(null)}>
        {view && <>
          {!view.url ? <p className="text-[14px] text-[#6b7684]">불러오는 중…</p>
            : view.f.mime === "application/pdf" ? <a href={view.url} target="_blank" rel="noopener noreferrer" className={`${btn} w-full`}>PDF 열기</a>
            // eslint-disable-next-line @next/next/no-img-element
            : <img alt={view.f.kind} src={view.url} className="w-full rounded-xl" />}
          <p className="text-[13px] text-[#6b7684]">{view.f.name} · {kb(view.f.size)}</p>
          {view.url && <a href={view.url} download={view.f.name} className={`${ghostOnWhite} w-full`}>저장</a>}
          <button type="button" onClick={() => void del(view.f)} className="h-11 w-full rounded-xl text-[15px] font-semibold text-[#d22030]">지우기</button>
        </>}
      </Sheet>
    </>
  );
}
