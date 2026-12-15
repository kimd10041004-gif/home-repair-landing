"use client";

// 승인함: 내가 승인할 요청 + 내가 보낸 요청. 자기 요청은 자기가 승인하지 못한다.
import { useCallback, useEffect, useState } from "react";
import { APPROVAL_STATUS_LABEL, type Approval } from "@/lib/orgShared";
import { Empty, Group, PageHead, Row, Segmented, Sheet, type Tone } from "../partners/ui";
import { btnBlock, input, label } from "../partners/parts";
import { call, errText } from "../staff/shared";
import { Skeleton, ghostOnWhite, whenText } from "../ds";

type Tab = "todo" | "mine" | "done";
const won = (n: number | null) => (n == null ? "" : `${Math.round(n).toLocaleString("ko-KR")}원`);
const when = (s: string | null) => whenText(s);
const TONE: Record<Approval["status"], Tone> = { pending: "urgent", approved: "done", rejected: "urgent", cancelled: "none", done: "none" };

export default function ApprovalsInbox({ base = "/admin" }: { base?: string }) {
  const [items, setItems] = useState<Approval[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("todo");
  const [open, setOpen] = useState<Approval | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // 이 사람이 승인할 수 있는 종류가 하나라도 있는지(없으면 '승인할 것' 칸을 숨기고 내 요청만)
  const [approver, setApprover] = useState(true);
  const load = useCallback(async () => {
    try {
      setItems((await call<{ items: Approval[] }>("/api/admin/approvals", "GET")).items);
    } catch (e) {
      setErr(errText(e));
    }
  }, []);
  useEffect(() => {
    let live = true;
    call<{ items: Approval[]; canApprove?: Record<string, boolean> }>("/api/admin/approvals", "GET")
      .then((r) => {
        if (!live) return;
        setItems(r.items);
        const can = Object.values(r.canApprove ?? {}).some(Boolean) || r.items.some((x) => x.canDecide);
        setApprover(can);
        if (!can) { setTab("mine"); return; }
        if (!r.items.some((x) => x.canDecide)) setTab(r.items.some((x) => x.mine && x.status === "pending") ? "mine" : "todo");
      })
      .catch((e) => live && setErr(errText(e)));
    return () => {
      live = false;
    };
  }, []);

  async function decide(decision: "approve" | "reject" | "cancel") {
    if (!open) return;
    if (decision === "reject" && !note.trim()) return setMsg("거절 이유를 한 줄 적어 주세요. 요청한 사람에게 보여요.");
    setBusy(true);
    setMsg(null);
    try {
      await call(`/api/admin/approvals/${open.id}`, "POST", { decision, note });
      setOpen(null);
      setNote("");
      await load();
    } catch (e) {
      setMsg(errText(e));
    } finally {
      setBusy(false);
    }
  }

  const todo = (items ?? []).filter((x) => x.canDecide);
  const mine = (items ?? []).filter((x) => x.mine && (x.status === "pending" || x.status === "approved"));
  const done = (items ?? []).filter((x) => !x.canDecide && !(x.mine && (x.status === "pending" || x.status === "approved")));
  const list = tab === "todo" ? todo : tab === "mine" ? mine : done;
  const what = (x: Approval) => (x.kind === "pay" ? "지급" : x.kind === "ptn.terms" ? "정산 조건" : "상담 지우기");

  return (
    <div className="mx-auto grid max-w-2xl gap-6 px-4 pb-32 pt-5 text-[#191f28]">
      <PageHead section="approvals" badge title="승인함" back={{ href: `${base}/more`, label: "전체", pcHide: true }} sub={approver ? "돈이 나가거나 되돌릴 수 없는 일은 요청 → 승인 뒤에 해요. 누가 요청하고 승인했는지 남아요." : "내가 보낸 요청이 승인됐는지 여기서 봐요. 승인은 승인 권한이 있는 사람(사장님 등)이 해요."} />
      <Segmented label="승인함 칸" value={tab} onChange={setTab} items={[...(approver ? [{ key: "todo" as Tab, label: "승인할 것", count: todo.length }] : []), { key: "mine" as Tab, label: "내 요청", count: mine.length, quiet: true }, { key: "done" as Tab, label: "끝난 것" }]} />
      {err && <p className="rounded-2xl bg-[#ffeeee] p-4 text-[15px] text-[#d22030]">{err}</p>}
      {!items && !err && <Skeleton />}
      {items && (
        <Group>
          {list.length ? list.map((x) => (
            <Row key={x.id} onClick={() => { setOpen(x); setNote(""); setMsg(null); }} tone={x.status === "pending" && !x.canDecide ? "wait" : TONE[x.status]} title={x.title}
              sub={`${x.requester ?? "직원"} 요청 · ${when(x.requestedAt)}`}
              right={tab === "todo" ? undefined : APPROVAL_STATUS_LABEL[x.status]} />
          )) : <li><Empty title={tab === "todo" ? "승인할 요청이 없어요" : tab === "mine" ? "기다리는 요청이 없어요" : "아직 없어요"} /></li>}
        </Group>
      )}
      <Sheet open={open !== null} title={open ? `${what(open)} 요청` : ""} onClose={() => setOpen(null)}>
        {open && (
          <div className="grid gap-4">
            <Group>
              <Row title="내용" sub={open.title} />
              {open.amount != null && <Row title="금액" right={won(open.amount)} />}
              {/* 지급·정산 조건: 어느 업체 일인지 바로 열어서 확인(받는 곳·정산서 확인) */}
              {(open.kind === "pay" || open.kind === "ptn.terms") && open.target && <Row title="업체·정산 확인" sub={open.kind === "pay" && open.target.includes(":") ? `${open.target.split(":")[1].replace("-", "년 ")}월 정산서` : "업체 화면에서 정산 조건 보기"} href={`${base}/partners/${open.target.split(":")[0]}${open.kind === "pay" && open.target.includes(":") ? `?do=pay&m=${open.target.split(":")[1]}` : ""}`} />}
              <Row title="요청한 사람" right={open.requester ?? "직원"} rightSub={when(open.requestedAt)} />
              {open.note && <Row title="요청 메모" sub={open.note} />}
              {open.status !== "pending" && <Row title="상태" right={APPROVAL_STATUS_LABEL[open.status]} rightSub={open.decider ? `${open.decider} · ${when(open.decidedAt)}` : undefined} />}
              {open.decisionNote && <Row title="승인·거절 메모" sub={open.decisionNote} />}
            </Group>
            {open.canDecide && (
              <>
                <p className="text-[14px] leading-relaxed text-[#4e5968]">{open.kind === "pay" ? "승인하면 요청한 사람이 이 금액으로 돈을 보내고 지급 기록을 남길 수 있어요. 돈은 시스템이 보내지 않아요." : open.kind === "ptn.terms" ? "승인하면 이 업체의 정산 조건이 바로 바뀌어요. 이미 서명한 가입 문서는 그대로라, 바뀐 조건은 새 가입 링크로 업체 동의를 다시 받아야 해요." : "승인하면 이 상담과 손님 연락처·사진이 바로 지워져요. 되돌릴 수 없어요."}</p>
                <label className={label}>메모 <span className="text-[#8b95a1]">(거절할 때는 이유)</span><input className={input} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /></label>
                {msg && <p className="rounded-xl bg-[#ffeeee] p-3 text-[14px] text-[#d22030]" role="alert">{msg}</p>}
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" className={ghostOnWhite} disabled={busy} onClick={() => void decide("reject")}>거절</button>
                  <button type="button" className={btnBlock} disabled={busy} onClick={() => void decide("approve")}>승인</button>
                </div>
              </>
            )}
            {open.mine && open.status === "pending" && (
              <>
                {msg && <p className="rounded-xl bg-[#ffeeee] p-3 text-[14px] text-[#d22030]" role="alert">{msg}</p>}
                <button type="button" className={`${ghostOnWhite} w-full`} disabled={busy} onClick={() => void decide("cancel")}>요청 취소</button>
              </>
            )}
            {open.mine && open.status === "approved" && open.kind === "pay" && <p className="rounded-xl bg-[#e5f6ec] p-3 text-[14px] text-[#0e7a3e]">승인됐어요. 돈을 보낸 뒤 업체 화면의 월 정산에서 지급 완료를 기록해 주세요.</p>}
          </div>
        )}
      </Sheet>
    </div>
  );
}
