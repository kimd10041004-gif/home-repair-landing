"use client";

// 서류(계약서 본문·완료확인서·견적서)를 종이처럼 보여 주고 인쇄(PDF 저장)까지.
// 블록 모양은 계약서 앱 core.js docHTML과 같다: title·meta·h·p·ol·table·checks·signs·break.
import { useEffect, useState } from "react";
import { Icon } from "../ds";
import type { BodyBlock } from "@/lib/contractBody";

type Row = (string | number)[];

function Block({ b }: { b: BodyBlock }) {
  if (b.t === "title") return <h1 className="mt-1 border-b-[3px] border-double border-[#111] pb-2 text-center text-[1.6em] font-bold">{b.text}</h1>;
  if (b.t === "meta") return <p className="mt-1 text-right text-[0.85em] text-[#555]">{b.text}</p>;
  if (b.t === "h") return <h4 className="mt-4 font-bold">{b.text}</h4>;
  if (b.t === "p") return <p className={`mt-1 whitespace-pre-line ${b.small ? "text-[0.85em] text-[#555]" : ""}`}>{b.text}</p>;
  if (b.t === "ol") return <ol className="mt-1 list-decimal pl-6">{(b.items as string[]).map((x, i) => <li key={i}>{x}</li>)}</ol>;
  if (b.t === "break") return <hr className="my-6 border-dashed border-[#c9cdd2] print:break-after-page print:border-0" />;
  if (b.t === "checks") return <ul className="mt-1 grid gap-1">{(b.items as { key: string; text: string; on: boolean }[]).map((x) => <li key={x.key}>{x.on ? "☑" : "☐"} {x.text}</li>)}</ul>;
  if (b.t === "table") {
    const right = b.right ?? [], nw = (b.nw as number[] | undefined) ?? [];
    return (
      <div className="mt-2 overflow-x-auto">
        <table className={`w-full border-collapse text-[0.92em] ${b.wide ? "min-w-[640px]" : ""}`}>
          {b.head && <thead><tr>{b.head.map((h, i) => <th key={i} className="border border-[#6b7178] bg-[#eef0f2] px-2 py-1.5 text-left font-bold">{h}</th>)}</tr></thead>}
          <tbody>{(b.rows as Row[]).map((r, ri) => <tr key={ri}>{r.map((x, i) => (
            <td key={i} className={`border border-[#6b7178] px-2 py-1.5 align-top ${right.includes(i) ? "text-right tabular-nums" : ""} ${nw.includes(i) ? "whitespace-nowrap" : ""} ${b.bold0 && i === 0 ? "w-[32%] font-bold" : ""}`}>{String(x)}</td>
          ))}</tr>)}</tbody>
        </table>
      </div>
    );
  }
  if (b.t === "signs") {
    const hd = (b.head as string[] | undefined) ?? ["구분", "도급인", "수급인"];
    const sigs = (b.sigs as { client?: unknown; supplier?: unknown } | undefined) ?? {};
    const mark = (v: unknown) => (Array.isArray(v) && v.length ? "서명함 (서명 그림은 계약서 앱 PDF에 있어요)" : "(서명)");
    return (
      <div className="mt-3 overflow-x-auto">
        <table className="w-full border-collapse text-[0.92em]">
          <thead><tr>{hd.map((h, i) => <th key={i} className="border border-[#6b7178] bg-[#eef0f2] px-2 py-1.5 text-left font-bold">{h}</th>)}</tr></thead>
          <tbody>
            {(b.rows as Row[]).map((r, ri) => <tr key={ri}><td className="w-1/4 border border-[#6b7178] px-2 py-1.5 font-bold">{r[0]}</td><td className="border border-[#6b7178] px-2 py-1.5">{r[1]}</td><td className="border border-[#6b7178] px-2 py-1.5">{r[2]}</td></tr>)}
            <tr><td className="border border-[#6b7178] px-2 py-4 font-bold">서명</td><td className="border border-[#6b7178] px-2 py-4 text-[#777]">{mark(sigs.client)}</td><td className="border border-[#6b7178] px-2 py-4 text-[#777]">{mark(sigs.supplier)}</td></tr>
          </tbody>
        </table>
      </div>
    );
  }
  return null;
}

/** 종이 한 장처럼 보이는 서류. 글씨 크기 조절·인쇄(PDF 저장) 단추 포함 */
export function DocPaper({ blocks, note }: { blocks: BodyBlock[]; note?: React.ReactNode }) {
  // 눌러서 여는 화면이라 처음부터 저장해 둔 글씨 크기로
  const [fs, setFs] = useState(() => { try { const v = Number(localStorage.getItem("dada.docfs")); return v >= 12 && v <= 22 ? v : 15; } catch { return 15; } });
  const size = (d: number) => setFs((x) => { const v = Math.min(22, Math.max(12, x + d)); localStorage.setItem("dada.docfs", String(v)); return v; });
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex gap-1.5">
          <button type="button" onClick={() => size(-1)} className="h-10 rounded-[10px] bg-white px-3 text-[14px] font-semibold ring-1 ring-[#e5e8eb]" aria-label="글씨 작게">가−</button>
          <button type="button" onClick={() => size(1)} className="h-10 rounded-[10px] bg-white px-3 text-[14px] font-semibold ring-1 ring-[#e5e8eb]" aria-label="글씨 크게">가+</button>
        </div>
        <button type="button" onClick={() => window.print()} className="inline-flex h-10 items-center gap-1 rounded-[10px] bg-[#23392f] px-3.5 text-[14px] font-semibold text-white"><Icon name="doc" size={16} />인쇄·PDF 저장</button>
      </div>
      {note && <div className="print:hidden">{note}</div>}
      <article className="dada-paper rounded-xl bg-white p-5 leading-relaxed text-[#111] shadow-[0_1px_3px_rgba(17,24,39,0.08)] sm:p-8 print:rounded-none print:p-0 print:shadow-none" style={{ fontSize: fs }}>
        {blocks.map((b, i) => <Block key={i} b={b} />)}
      </article>
    </div>
  );
}

/** 화면 전체를 덮는 서류 보기(인쇄하면 서류만 나옴) */
export function DocOverlay({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("dada-printing-doc");
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; document.body.classList.remove("dada-printing-doc"); window.removeEventListener("keydown", onKey); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="dada-doc-overlay fixed inset-0 z-[60] overflow-y-auto bg-[#f2f4f6] print:static print:overflow-visible print:bg-white" role="dialog" aria-modal="true" aria-label={title}>
      <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-[#e5e8eb] bg-white/95 px-4 py-2 backdrop-blur print:hidden">
        <h2 className="truncate text-[16px] font-bold text-[#191f28]">{title}</h2>
        <button type="button" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full bg-[#e5e8eb] text-[#4e5968]" aria-label="닫기"><Icon name="close" size={20} /></button>
      </div>
      <div className="mx-auto max-w-[860px] p-4 print:max-w-none print:p-0">{children}</div>
    </div>
  );
}
