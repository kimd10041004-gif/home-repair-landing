"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LEAD_SOURCE_LABEL, LEAD_STATUS_LABEL, leadSource, type Lead, type LeadStatus } from "@/lib/leadShared";
import { manwon } from "@/lib/pricing";
import { ago } from "../LeadsInbox";

const FLOW: LeadStatus[] = ["new", "contacted", "visit", "quoted", "won", "lost"];

/** 지금 상태에서 다음에 할 일 한 줄 */
const NEXT: Record<LeadStatus, string> = {
  new: "손님께 전화나 문자로 먼저 연락하고 '연락함'으로 바꿔 주세요.",
  contacted: "방문 날짜를 잡거나, 사진으로 충분하면 견적서를 만들어 보내세요.",
  visit: "방문 뒤 견적서를 만들어 보내고 '견적 보냄'으로 바꿔 주세요.",
  quoted: "손님 답을 기다리는 중이에요. 3일이 지나면 한 번 더 연락해 보세요.",
  won: "계약했어요. 현장 일지에서 날짜와 팀장을 정해 주세요.",
  lost: "보류·취소된 상담이에요. 다시 연락이 오면 상태를 바꾸면 돼요.",
};

type Who = { id: string; name: string };

export default function LeadDetail({ initial, canEdit = true, canAssign = true, canDelete = true }: { initial: Lead; canEdit?: boolean; canAssign?: boolean; canDelete?: boolean }) {
  const router = useRouter();
  const [lead, setLead] = useState(initial);
  const [people, setPeople] = useState<Who[] | null>(null);
  // 담당자 이름(배정할 수 있는 사람만 목록을 받는다. 못 받으면 '맡은 사람 있음'으로만 보임)
  useEffect(() => {
    if (!canAssign && !initial.assignee) return;
    fetch("/api/admin/staff/people", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { people?: Who[] } | null) => setPeople(d?.people ?? []))
      .catch(() => setPeople([]));
  }, [canAssign, initial.assignee]);
  const who = (id?: string) => (id ? (people?.find((p) => p.id === id)?.name ?? (id === "p-root" ? "사장님" : "직원")) : "");
  const [note, setNote] = useState(initial.note);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [link, setLink] = useState("");

  async function save(patch: Record<string, unknown>, ok: string) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch(`/api/admin/leads/${lead.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setLead(d);
      setMsg(ok);
      if (d.canEdit === false) router.refresh();
    } catch (e) {
      setMsg(e instanceof Error && e.message ? e.message : "저장하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function convert() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch(`/api/admin/leads/${lead.id}/convert`, { method: "POST" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      router.push(`/admin/sites/${d.siteId}`);
    } catch (e) {
      setMsg(e instanceof Error && e.message ? e.message : "현장 일지를 만들지 못했습니다.");
      setBusy(false);
    }
  }

  // 서명 끝난 계약서 링크로 이 상담을 계약서와 잇고 현장 일지를 만든다.
  async function connectContract() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch(`/api/admin/leads/${lead.id}/contract`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ link }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      router.push(`/admin/sites/${d.siteId}`);
    } catch (e) {
      setMsg(e instanceof Error && e.message ? e.message : "계약서를 연결하지 못했습니다.");
      setBusy(false);
    }
  }

  // 계약서 앱 견적서 도구에 옮겨 적을 내용(손님 정보 + 계산 내용)
  async function copyForContract() {
    const text = [`고객: ${lead.name || "(성함 없음)"} · ${lead.phone}`, `현장: ${lead.area}${lead.wantDate ? ` · 희망 ${lead.wantDate}` : ""}`, lead.quote?.summary ?? "", lead.memo ? `손님 메모: ${lead.memo}` : ""].filter(Boolean).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setMsg("견적서에 옮길 내용을 복사했습니다. 계약서 앱 견적서 도구에 붙여 넣으세요.");
    } catch {
      setMsg(text);
    }
  }

  async function remove() {
    if (!confirm("이 신청을 지울까요? 사진과 연락처도 모두 지워집니다.")) return;
    const r = await fetch(`/api/admin/leads/${lead.id}`, { method: "DELETE" });
    if (r.ok) router.push("/admin/leads");
    else setMsg("삭제하지 못했습니다.");
  }

  // 지울 권한이 없으면 승인 요청(중복·장난 문의 등). 승인되면 바로 지워진다.
  async function requestRemove() {
    const note = window.prompt("지우려는 이유를 한 줄 적어 주세요. (예: 중복 문의, 장난 문의)");
    if (note === null) return;
    try {
      const r = await fetch("/api/admin/approvals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "lead.delete", lead: lead.id, note }) });
      const d = await r.json().catch(() => ({}));
      setMsg(r.ok ? "지우기 요청을 보냈어요. 승인되면 지워지고 알림이 가요." : (d.error ?? "요청하지 못했어요."));
    } catch {
      setMsg("요청하지 못했어요.");
    }
  }

  async function copyPhone() {
    try {
      await navigator.clipboard.writeText(lead.phone);
      setMsg("전화번호를 복사했습니다.");
    } catch {
      setMsg(lead.phone);
    }
  }

  const digits = lead.phone.replace(/[^0-9]/g, "");
  const smsBody = encodeURIComponent(`안녕하세요, 다다철거입니다. ${leadSource(lead) === "web" ? "홈페이지로 남겨주신" : "문의 주신"} ${lead.area} 철거 상담 건으로 연락드렸습니다.`);

  return (
    <div className="mx-auto max-w-2xl px-4 py-6 pb-24 text-slate-900">
      <Link href="/admin/leads" className="text-sm text-slate-500">← 상담</Link>
      <div className="mt-3 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{lead.area}</h1>
          <p className="mt-1 text-sm text-slate-500">
            <span className="mr-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-600">{LEAD_SOURCE_LABEL[leadSource(lead)]}</span>
            {lead.name ? `${lead.name} · ` : ""}{ago(lead.createdAt)} 접수{lead.wantDate ? ` · 희망 ${lead.wantDate}` : ""}
          </p>
        </div>
        <span className="shrink-0 rounded bg-slate-100 px-2 py-1 text-xs font-semibold">{LEAD_STATUS_LABEL[lead.status]}</span>
      </div>

      {lead.piiHidden ? (
        <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">손님 연락처는 가려져 있어요. 연락처를 볼 권한이 있는 사람이 연락해 주세요.</p>
      ) : digits ? (
        <div className="mt-4 grid grid-cols-3 gap-2">
          <a href={`tel:${digits}`} className="flex min-h-12 items-center justify-center rounded-lg bg-[#23392f] font-semibold text-white">전화</a>
          <a href={`sms:${digits}?&body=${smsBody}`} className="flex min-h-12 items-center justify-center rounded-lg border border-[#23392f] font-semibold">문자</a>
          <button type="button" onClick={copyPhone} className="min-h-12 rounded-lg border border-slate-300 text-sm">{lead.phone}</button>
        </div>
      ) : (
        <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">전화번호 없이 넣은 문의예요. {LEAD_SOURCE_LABEL[leadSource(lead)]} 채팅으로 연락해 주세요.</p>
      )}

      <p className="mt-4 rounded-xl border border-slate-200 bg-white p-3 text-sm"><b className="mr-1 text-[#23392f]">다음 할 일</b>{NEXT[lead.status]}</p>

      <section className="mt-4 rounded-xl border border-slate-200 bg-white p-3 text-sm">
        <div className="flex items-center justify-between gap-3">
          <span><b className="mr-1 text-[#23392f]">담당</b>{lead.assignee ? who(lead.assignee) : "아직 안 맡김"}</span>
          {canAssign && people && people.length > 0 ? (
            <label className="flex items-center gap-2">
              <span className="sr-only">담당자 바꾸기</span>
              <select value={lead.assignee ?? ""} disabled={busy} onChange={(e) => save({ assignee: e.target.value }, e.target.value ? `${who(e.target.value)}님에게 맡겼습니다.` : "담당을 비웠습니다.")} className="min-h-11 rounded-lg border border-slate-300 bg-white px-2 text-base">
                <option value="">안 맡김</option>
                {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          ) : null}
        </div>
      </section>

      {msg && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm" role="status">{msg}</p>}

      {lead.photos.length > 0 && (
        <section className="mt-6">
          <h2 className="text-sm font-bold text-slate-500">현장 사진 {lead.photos.length}장</h2>
          <ul className="mt-2 grid grid-cols-3 gap-1">
            {lead.photos.map((u, i) => (
              <li key={u}>
                <a href={u} target="_blank" rel="noopener noreferrer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u} alt={`현장 사진 ${i + 1}`} className="aspect-square w-full rounded object-cover" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {lead.quote && (
        <section className="mt-6 rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-bold text-slate-500">손님이 계산한 내용</h2>
          <p className="mt-1 text-lg font-bold">{lead.quote.type} · 예상 {manwon(lead.quote.total)}{lead.quote.subsidy > 0 ? ` (지원금 빼면 ${manwon(lead.quote.pay)})` : ""}</p>
          <pre className="mt-2 whitespace-pre-wrap font-sans text-sm leading-6 text-slate-700">{lead.quote.summary}</pre>
        </section>
      )}
      {lead.memo && (
        <section className="mt-4 rounded-xl bg-slate-50 p-4">
          <h2 className="text-sm font-bold text-slate-500">{leadSource(lead) === "web" ? "손님 메모" : "받은 내용"}</h2>
          <p className="mt-1 whitespace-pre-line text-sm">{lead.memo}</p>
        </section>
      )}

      <section className="mt-6">
        <h2 className="text-sm font-bold text-slate-500">진행 상태</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {FLOW.map((s) => (
            <button key={s} type="button" disabled={busy || !canEdit} onClick={() => save({ status: s }, `'${LEAD_STATUS_LABEL[s]}'(으)로 바꿨습니다.`)} className={`min-h-11 rounded-lg border px-3 text-sm ${lead.status === s ? "border-[#23392f] bg-[#23392f] text-white" : "border-slate-300 bg-white"}`}>{LEAD_STATUS_LABEL[s]}</button>
          ))}
        </div>
        <label className="mt-4 block text-sm font-bold text-slate-500" htmlFor="lead-note">내부 메모 <span className="font-normal">(손님에게 안 보임)</span></label>
        <textarea id="lead-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="예: 12/10 오후 3시 방문 약속, 보증금 문제로 날짜 유동적" className="mt-1 w-full rounded-lg border border-slate-300 p-3 text-base" />
        <button type="button" disabled={busy || !canEdit || note === lead.note} onClick={() => save({ note }, "메모를 저장했습니다.")} className="mt-2 min-h-11 w-full rounded-lg border border-slate-300 font-semibold disabled:opacity-40">메모 저장</button>
      </section>

      <section className="mt-6 rounded-xl border border-[#e85c2c] bg-[#fff7f3] p-4">
        <h2 className="font-bold">전자 계약서</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-700">
          <li>계약서 앱 견적서 도구에서 견적서를 만들고 &lsquo;이 견적으로 계약서 만들기&rsquo;로 계약서를 보냅니다.</li>
          <li>손님이 본인 확인 뒤 서명하면, 손님께 보낸 서명 링크를 아래에 붙여 넣으세요.</li>
          <li>계약서 내용으로 현장 일지가 만들어지고 이 상담은 &lsquo;계약&rsquo;이 됩니다.</li>
        </ol>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <a href="https://admin.bandeutjipsuri.co.kr/quote/" target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-center rounded-lg bg-[#e85c2c] px-2 text-center text-sm font-semibold text-white">견적서 도구 열기 ↗</a>
          <button type="button" onClick={copyForContract} className="min-h-12 rounded-lg border border-[#e85c2c] bg-white px-2 text-sm font-semibold">옮길 내용 복사</button>
        </div>
        <label className="mt-4 block text-sm font-semibold" htmlFor="lead-contract-link">서명 끝난 계약서 링크</label>
        <input id="lead-contract-link" value={link} onChange={(e) => setLink(e.target.value)} inputMode="url" placeholder="https://sign.bandeutjipsuri.co.kr/s/?t=…" className="mt-1 min-h-12 w-full rounded-lg border border-slate-300 px-3 text-base" />
        <button type="button" disabled={busy || !link.trim()} onClick={connectContract} className="mt-2 min-h-12 w-full rounded-lg bg-[#23392f] font-semibold text-white disabled:opacity-40">계약서 연결 → 현장 일지</button>
      </section>

      <section className="mt-6 rounded-xl border border-[#23392f] p-4">
        {lead.siteId ? (
          <>
            <p className="font-semibold">이 상담으로 만든 현장 일지가 있습니다.</p>
            <Link href={`/admin/sites/${lead.siteId}`} className="mt-2 flex min-h-12 items-center justify-center rounded-lg bg-[#23392f] font-semibold text-white">현장 일지 열기</Link>
          </>
        ) : (
          <>
            <p className="font-semibold">계약서 링크 없이 계약하셨나요?</p>
            <p className="mt-1 text-sm text-slate-600">현장 일지를 만들면 상태가 &lsquo;계약&rsquo;으로 바뀌고, 지역·작업 범위·희망 날짜가 자동으로 채워집니다.</p>
            <button type="button" disabled={busy} onClick={convert} className="mt-3 min-h-12 w-full rounded-lg bg-[#23392f] font-semibold text-white disabled:opacity-50">계약 → 현장 일지 만들기</button>
          </>
        )}
      </section>

      {canDelete ? <button type="button" onClick={remove} className="mt-10 text-sm text-red-600 underline">이 신청 삭제 (개인정보 함께 삭제)</button>
        : canEdit ? <button type="button" onClick={requestRemove} className="mt-10 text-sm text-slate-500 underline">지우기 요청 (승인 뒤 삭제)</button> : null}
    </div>
  );
}
