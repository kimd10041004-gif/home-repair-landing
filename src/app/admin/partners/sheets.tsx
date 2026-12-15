"use client";

// 업체 화면의 시트 내용 (첫 화면과 업체 상세가 같이 씀)

import { useEffect, useState } from "react";
import { josa } from "@/lib/josa";
import { KIND_LABEL, calcLabel, dayText, monthCalc, monthLabel, payDate, seoulMonth, stmtMessage, stmtUrl, type PtnPartner } from "@/lib/ptnShared";
import { PaidPanel, StatementMaker, copy, date, ghost } from "./parts";
import { Group, Row, wonText, type Tone } from "./ui";

/** 한 업체의 한 달 정산 상태 한 줄 요약 */
export function monthState(p: PtnPartner, month: string): { text: string; tone: Tone } {
  const s = (p.stmt_months ?? {})[month];
  const receive = p.settle?.mode === "discount";
  if (s?.paid) return { text: receive ? "입금 확인 끝" : "지급 끝", tone: "done" };
  if (s?.status === "objected") return { text: "업체 이의 제기", tone: "urgent" };
  if (s?.status === "confirmed" || s?.deemed) return { text: s.status === "confirmed" ? `업체 확인 · ${receive ? "입금" : "지급"} 기록 전` : `확인으로 봄 · ${receive ? "입금" : "지급"} 기록 전`, tone: "wait" };
  if (s) return { text: `업체 답 기다림 · ${date(s.due_at)}까지`, tone: "wait" };
  if (month >= seoulMonth()) return { text: "이번 달 진행 중", tone: "none" };
  if (p.join?.status !== "signed") return { text: "가입 서명을 받아야 정산서를 만들 수 있어요", tone: "none" };
  return { text: "정산서 만들 차례", tone: "urgent" };
}

/** 한 업체의 한 달 정산: 금액, 상태, 정산서 만들기·보기·문구 다시 복사, 지급 기록 */
type MonthLine = { src: "contract" | "event"; cid: string | null; date: string; title: string; amount: number; vat: string | null; paid: boolean; maybeSame: boolean };

/** 그 달 정산에 들어가는 줄: 어디서 왔는지(계약서·계약서 앱 일정)와 함께. 같은 일이 두 곳에 있을 수 있는 줄은 표시 */
function MonthLines({ p, month, base }: { p: PtnPartner; month: string; base: string }) {
  const [lines, setLines] = useState<MonthLine[] | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    fetch(`/api/admin/partners/${p.id}/month?m=${month}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
      .then((x) => live && setLines(Array.isArray(x?.items) ? x.items : null)).catch(() => undefined);
    return () => { live = false; };
  }, [p.id, month]);
  if (!lines || !lines.length) return null;
  const same = lines.filter((l) => l.maybeSame).length;
  const shown = open || lines.length <= 5 ? lines : lines.slice(0, 5);
  return (
    <Group title={`이 달 일감 ${lines.length}`}
      footer={same ? "계약서와 일정에 같은 날·같은 금액인 일감이 있어요. 같은 현장이면 한쪽만 남겨야 두 번 세지 않아요. 일정 쪽은 계약서 앱 일정에서 업체 표시를 지우고, 계약서 쪽은 계약서 화면 '업체 일감'에서 풀어요." : "계약서는 서명 끝난 것 중 이 업체와 이은 것, 일정은 계약서 앱 일정에 이 업체 이름을 적은 일감이에요."}>
      {shown.map((l, i) => (
        <Row key={`${l.src}-${l.cid ?? i}-${l.date}`} tone={l.maybeSame ? "wait" : undefined} href={l.src === "contract" && l.cid ? `${base}/docs/c/${l.cid}` : undefined}
          title={l.title || (l.src === "contract" ? "계약서" : "일정 일감")}
          sub={[l.date ? date(`${l.date}T00:00:00+09:00`) : "", l.src === "contract" ? "계약서" : "계약서 앱 일정", l.vat === "incl" ? "부가세 포함 금액" : "", l.paid ? "손님 대금 받음" : "", l.maybeSame ? "같은 일일 수 있음" : ""].filter(Boolean).join(" · ")}
          right={wonText(l.amount)} />
      ))}
      {!open && lines.length > 5 && <Row title={<span className="text-[#23392f]">{lines.length - 5}건 더 보기</span>} onClick={() => setOpen(true)} />}
    </Group>
  );
}

export function MonthSheetBody({ p, month, onDone, base = "/admin" }: { p: PtnPartner; month: string; onDone: () => void; base?: string }) {
  const m = (p.months ?? []).find((x) => x.month === month);
  const s = (p.stmt_months ?? {})[month];
  const lbl = calcLabel(p.settle);
  const calc = s?.calc ?? monthCalc(m, p.settle);
  const st = monthState(p, month);
  const [remake, setRemake] = useState(false);
  const [msg, setMsg] = useState("");
  const over = month < seoulMonth();
  const signed = p.join?.status === "signed";
  return (
    <div className="grid gap-5">
      <Group>
        <Row title="상태" right={<span className="text-[15px] font-medium">{st.text}</span>} tone={st.tone} />
        <Row title="일감" right={m ? `${m.count}건` : p.test ? "시험 업체" : "없음"} rightSub={m?.contracts ? `계약서 ${m.contracts} · 일정 ${m.count - m.contracts}` : undefined} />
        <Row title="일감 금액" right={wonText(s?.amount ?? m?.amount)} />
        {m?.base != null && m.base !== m.amount && <Row title={`정산 기준 (부가세 ${p.settle?.vat === "incl" ? "포함" : "별도"})`} right={wonText(m.base)} />}
        {p.settle?.mode !== "unit" && <Row title={lbl.label} right={<b>{wonText(calc)}</b>} />}
        {p.settle?.mode === "discount" && <Row title="받을 돈" right={wonText((Number(s?.amount ?? m?.amount) || 0) - (Number(calc) || 0))} />}
        {!s?.paid && (m || s) && <Row title={p.settle?.mode === "discount" ? "입금일" : "지급일"} right={dayText(payDate(month, p.settle?.mode))} rightSub="쉬는 날이면 옮긴 날짜" />}
      </Group>
      {m?.rateDiff && <p className="-mt-3 px-1 text-[13px] text-[#a35c00]">일정에 적힌 요율이 정산 조건({p.settle?.rate}%)과 다른 일감이 있어요. 정산서는 서명한 조건으로 계산해요.</p>}
      <MonthLines p={p} month={month} base={base} />

      {s && (
        <div className="grid gap-2">
          <div className="grid grid-cols-2 gap-2">
            <a className={ghost} href={stmtUrl(s.token)} target="_blank" rel="noopener noreferrer">정산서 보기</a>
            <button type="button" className={ghost} onClick={() => copy(stmtMessage(p.name, month, stmtUrl(s.token), p.settle?.objectDays ?? 7, new Date(), s.due_at), setMsg)}>보낼 문구 복사</button>
          </div>
          {msg && <p className="px-1 text-[13px] text-[#4e5968]">{msg}</p>}
          <PaidPanel p={p} month={month} s={s} onDone={onDone} />
        </div>
      )}

      {signed && over && (!s || remake) && <StatementMaker key={month} p={p} month={month} onDone={() => { setRemake(false); onDone(); }} />}
      {signed && over && s && !remake && s.status !== "confirmed" && (
        <button type="button" className="text-[13px] font-medium text-[#6b7684] underline" onClick={() => setRemake(true)}>정산서 다시 만들기</button>
      )}
      {!signed && <p className="px-1 text-[13px] text-[#6b7684]">{KIND_LABEL[p.kind]} {josa(p.name, "은")} 가입 서명을 받은 뒤에 정산서를 만들 수 있어요.</p>}
      {signed && !over && <p className="px-1 text-[13px] text-[#6b7684]">{monthLabel(month)}은 아직 끝나지 않았어요. 달이 끝난 뒤 정산서를 만들 수 있어요.</p>}
    </div>
  );
}
