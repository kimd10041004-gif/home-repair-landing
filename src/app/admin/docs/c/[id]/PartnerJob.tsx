"use client";

// 계약서 '업체 일감': 이 계약이 어느 업체에서 받은 일인지. 이어 두면 서명 끝난 계약서가 그 업체 월 정산(정산서)에 들어간다.
// 계약서 내용은 바꾸지 않는다(이은 기록은 따로, db/docs_v4.sql). 견적서에서 업체를 고르고 만든 계약서는 처음부터 이어져 있다.
import { useCallback, useEffect, useState } from "react";
import { monthLabel } from "@/lib/ptnShared";
import { won } from "@/lib/docsShared";
import { useBase, withAs } from "../../form";
import { ask, Chip, Group, Row, Sheet, smallGhost, toast } from "../../../ds";

type Opt = { id: string; name: string; kind: string; kindLabel: string };
type LinkRes = {
  hidden?: boolean;
  link: { partnerId: string; name: string; kind: string; kindLabel: string; mode?: string; rate?: number; vat?: string; at?: string; by?: string; stopped?: boolean } | null;
  suggest: { id: string; name: string; quoteNo?: string } | null;
  month: string | null; signed: boolean; base: number; vat?: string;
  stmt: { status: string; deemed?: boolean } | null; sameMonthEvents: number; canEdit: boolean; options: Opt[];
};

const MODE_TEXT: Record<string, string> = { fee: "수수료", discount: "할인", referral: "소개 수수료", unit: "건별 단가" };
const STMT_TEXT: Record<string, string> = { sent: "정산서 보냄", confirmed: "정산서 확인됨", objected: "정산서 이의 있음" };

export default function PartnerJob({ cid }: { cid: string }) {
  const base = useBase();
  const [r, setR] = useState<LinkRes | null>(null);
  const [pick, setPick] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    fetch(`/api/admin/docs/c/${cid}/partner`, { cache: "no-store" }).then((x) => (x.ok ? x.json() : null)).then((d) => setR(d && !d.error ? d : null)).catch(() => setR(null));
  }, [cid]);
  useEffect(load, [load]);
  if (!r || r.hidden) return null;

  const m = r.month ? `${r.month.slice(0, 4)}년 ${monthLabel(r.month)}` : "공사 시작 달";
  const save = async (partnerId: string, name?: string) => {
    if (r.stmt && r.link?.partnerId !== partnerId) {
      const ok = await ask({ title: "이미 만든 정산서가 있어요", text: `${m} 정산서는 이미 만들어 보냈어요. 바꾸면 정산서를 다시 만들어야 맞아요. 그래도 바꿀까요?`, ok: "바꾸기" });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const x = await fetch(`/api/admin/docs/c/${cid}/partner`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ partnerId }) });
      const j = await x.json().catch(() => ({}));
      if (!x.ok) { toast(j.error ?? "저장하지 못했어요. 잠시 뒤 다시 눌러 주세요.", "danger"); return; }
      toast(partnerId ? `${name ?? "업체"} 일감으로 이었어요.` : "업체 일감을 풀었어요. 다다가 직접 받은 일로 봐요.", "success");
      setPick(false); load();
    } finally { setBusy(false); }
  };

  const l = r.link;
  const rate = l?.rate != null && l.mode !== "unit" ? `${MODE_TEXT[l.mode ?? "fee"] ?? "정산"} ${l.rate}%` : l?.mode ? MODE_TEXT[l.mode] : undefined;
  const where = r.signed ? `${m} 정산에 들어가요` : `서명이 끝나면 ${m} 정산에 들어가요`;
  return (
    <>
      <Group title="업체 일감" footer={l ? `일감 금액 ${won(r.base)}(${r.vat === "incl" ? "부가세 포함" : "공급가액"}, 손님이 서명한 추가 공사 포함)으로 업체 정산 조건에 맞춰 계산해요. 계약서 내용은 바뀌지 않아요.` : undefined}>
        {l ? (
          <>
            <Row title={l.name} chip={{ text: l.kindLabel, tone: "info" }} href={withAs(`${base}/partners/${l.partnerId}`)}
              sub={[rate, where].filter(Boolean).join(" · ")} meta={l.by ? `${l.by}${l.by.endsWith("님") ? "" : "님"}이 이음` : undefined} />
            {r.stmt && <Row title={`${m} 정산서`} right={<Chip tone={r.stmt.status === "objected" ? "danger" : r.stmt.status === "confirmed" || r.stmt.deemed ? "success" : "warn"}>{r.stmt.deemed ? "확인된 것으로 봄" : STMT_TEXT[r.stmt.status] ?? r.stmt.status}</Chip>}
              sub="이은 뒤에 만든 정산서에만 이 계약이 들어가요." />}
            {r.sameMonthEvents > 0 && (
              <li className="px-4 py-3 text-[14px] leading-snug text-[#7a4500]">
                같은 달 계약서 앱 일정에도 이 업체 일감이 {r.sameMonthEvents}건 적혀 있어요. 같은 현장이면 정산에 두 번 들어가니, 일정 쪽 업체 표시를 지워 주세요.
              </li>
            )}
            {l.stopped && <li className="px-4 py-3 text-[14px] text-[#7a4500]">거래를 멈춘 업체예요.</li>}
          </>
        ) : (
          <>
            {r.suggest && <Row title={`견적서에서 고른 업체: ${r.suggest.name}`} sub={r.canEdit ? "이으면 이 업체 월 정산에 들어가요." : "사장님·실장이 이으면 이 업체 월 정산에 들어가요."}
              right={r.canEdit ? <button type="button" className={smallGhost} disabled={busy} onClick={() => save(r.suggest!.id, r.suggest!.name)}>잇기</button> : undefined} />}
            {!r.suggest && <li className="px-4 py-3 text-[14px] text-[#6b7684]">다다가 직접 받은 일이에요. 업체에서 받은 일이면 이어 두세요.</li>}
          </>
        )}
        {r.canEdit && <Row title={<span className="text-[#23392f]">{l ? "다른 업체로 바꾸기·풀기" : "업체 일감으로 잇기"}</span>} onClick={() => setPick(true)} />}
        {!r.canEdit && !l && !r.suggest && <li className="px-4 pb-3 text-[13px] text-[#8b95a1]">업체 일감은 사장님·실장이 정해요.</li>}
      </Group>

      <Sheet open={pick} title="어느 업체에서 받은 일인가요?" onClose={() => setPick(false)}>
        <div className="grid gap-4">
          <p className="text-[14px] leading-snug text-[#4e5968]">고른 업체의 {m} 정산에 이 계약이 들어가요. 일감 주는 업체·고객사·소개처만 보여요.</p>
          <Group>
            {r.options.length === 0 && <li className="px-4 py-4 text-[14px] text-[#8b95a1]">이을 수 있는 업체가 없어요. 업체 화면에서 먼저 등록해 주세요.</li>}
            {r.options.map((o) => (
              <Row key={o.id} title={o.name} chip={{ text: o.kindLabel, tone: "neutral" }} selected={l?.partnerId === o.id}
                onClick={busy || l?.partnerId === o.id ? undefined : () => save(o.id, o.name)} />
            ))}
          </Group>
          {l && <button type="button" className={smallGhost} disabled={busy} onClick={() => save("")}>업체 일감 풀기(다다가 직접 받은 일)</button>}
        </div>
      </Sheet>
    </>
  );
}
