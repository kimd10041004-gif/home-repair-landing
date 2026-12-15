"use client";

// 회사·지점·팀 만들기·고치기·끄기 시트 내용(조직도와 같이 씀)
import { useState } from "react";
import type { OrgData } from "@/lib/orgShared";
import { btnBlock, input, label } from "../partners/parts";
import { call, errText } from "./shared";

export type UnitSheet = { kind: "company" | "branch" | "team"; id?: string; name: string; status: string; company?: string; branch?: string; type?: string; region?: string };
export const newId = (p: string) => `${p}-${Date.now().toString(36)}${Math.floor(Math.random() * 36 ** 2).toString(36)}`;

export function UnitEditor({ d, u, used, onSaved }: { d: OrgData; u: UnitSheet; used: number; onSaved: () => Promise<void> }) {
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

