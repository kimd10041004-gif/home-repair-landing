import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor, readBody } from "@/lib/orgServer";
import { contractBodyKit } from "@/lib/contractBody";

type Ctx = { params: Promise<{ kind: string; id: string }> };

const ERR: Record<string, [string, number]> = {
  FORBIDDEN: ["추가 공사는 사장님·실장만 만들 수 있어요.", 403],
  NO_CONTRACT: ["계약서를 찾을 수 없어요.", 404],
  NOT_FOUND: ["추가 공사를 찾을 수 없어요.", 404],
  NOT_SIGNED: ["서명 요청을 보냈거나 서명이 끝난 계약에만 추가 공사를 붙일 수 있어요.", 409],
  ALREADY_SIGNED: ["손님이 이미 서명한 추가 공사는 고치거나 지울 수 없어요.", 409],
  BAD_TOTAL: ["금액 계산이 맞지 않아요. 다시 눌러 주세요.", 409],
  BAD_INPUT: ["추가하는 일과 금액을 확인해 주세요.", 400],
};
const fail = (code: string) => { const [m, s] = ERR[code] ?? ["저장하지 못했어요. 잠시 뒤 다시 해 주세요.", 503]; return NextResponse.json({ error: m, code }, { status: s }); };
const n = (v: unknown) => { const x = Number(String(v ?? "").replace(/[^0-9.\-]/g, "")); return Number.isFinite(x) ? x : 0; };
const ymdSeoul = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const okDate = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");

// 추가 공사(변경 계약) 만들기·고치기·취소. 확인서 내용은 계약서 앱 coDialog와 같은 모양으로 만든다(손님 서명 화면 /x/가 그대로 읽음).
export async function POST(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { kind, id } = await params;
  if (kind !== "c" || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) return fail("NO_CONTRACT");
  const b = await readBody(req);
  if (!b) return fail("BAD_INPUT");

  const coIdIn = typeof b.coId === "string" && /^[A-Za-z0-9_-]{4,40}$/.test(b.coId) ? b.coId : "";
  if (b.action === "void") {
    if (!coIdIn) return fail("BAD_INPUT");
    const r = await orgRpc("oa_doc_co_void", { p_actor: actorArg(a), p_cid: id, p_id: coIdIn });
    return r.error ? fail(r.error) : NextResponse.json({ ok: true });
  }
  if (b.action === "link") {
    if (!coIdIn) return fail("BAD_INPUT");
    const r = await orgRpc("oa_doc_co_link", { p_actor: actorArg(a), p_cid: id, p_id: coIdIn });
    if (r.error) return r.error === "NOT_FOUND" ? NextResponse.json({ error: "기다리는 서명 링크가 없어요(기간이 지났으면 '고치기'로 다시 만들어 주세요).", code: "NOT_FOUND" }, { status: 404 }) : fail(r.error);
    return NextResponse.json({ ok: true, link: `https://sign.bandeutjipsuri.co.kr/x/?t=${encodeURIComponent(String(r.token))}` });
  }

  const mode = b.mode === "agreed" ? "agreed" : b.mode === "link" ? "link" : "";
  if (!mode) return fail("BAD_INPUT");
  const vm = b.vm === "incl" || b.vm === "none" ? b.vm : "excl";
  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 30)
    .map((it: Record<string, unknown>) => ({ t: String(it?.t ?? "").trim().slice(0, 200), amt: Math.round(n(it?.amt)) }))
    .filter((it: { t: string; amt: number }) => it.t || it.amt);
  if (!items.length || items.some((it: { t: string; amt: number }) => !it.t || !it.amt)) return fail("BAD_INPUT");
  const pw = b.pw === "now" || b.pw === "date" ? b.pw : "bal";
  const due0 = okDate(b.due), end = okDate(b.end);
  if (pw === "date" && !due0) return NextResponse.json({ error: "추가 금액 받는 날을 골라 주세요.", code: "BAD_INPUT" }, { status: 400 });
  const coId = coIdIn || `x${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

  // 계약서 내용(사장님·실장만)으로 확인서 머리글을 계약서 앱과 똑같이
  const cb = await orgRpc("oa_doc_contract_body", { p_actor: actorArg(a), p_id: id });
  if (cb.error) return fail(cb.error === "NOT_FOUND" ? "NO_CONTRACT" : cb.error);
  const c = cb.data as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const kit = contractBodyKit(cb.settings as Record<string, unknown>);
  if (end && c.work?.start && end < c.work.start) return NextResponse.json({ error: "공사 끝나는 날이 시작일보다 빨라요.", code: "BAD_INPUT" }, { status: 400 });
  // 계약서 앱 coCalc
  let supply = items.reduce((s: number, it: { amt: number }) => s + it.amt, 0), vat: number, total: number;
  if (vm === "excl") { vat = Math.round(supply * 0.1); total = supply + vat; } else if (vm === "incl") { total = supply; vat = total - Math.round(supply / 1.1); supply = total - vat; } else { vat = 0; total = supply; }
  void supply; void vat;
  const t0 = ymdSeoul();
  const cl = kit.clientOf(c), sp = kit.supOf(c);
  const pwTxt = pw === "bal" ? "잔금과 함께" : pw === "now" ? "추가 작업을 마친 뒤 바로" : "";
  const due = pw === "date" ? due0 : pw === "now" ? (end || c.work?.end || t0) : "";
  const snap = { v: 1, date: t0, cno: c.no || "", title: kit.titleOf(c), addr: c.site?.addr || "", cdate: c.date || "", client: { name: cl.name || "", bizname: cl.bizname || "", kind: cl.kind || "person" },
    sup: { name: kit.supName(sp), rep: sp.rep || "", bizno: sp.bizno || "", phone: sp.phone || "", addr: sp.addr || "" }, orig: kit.calc(c).total, ovat: c.vat, end0: c.work?.end || "", end,
    items, vm, total, pw, pwTxt, due, note: String(b.note ?? "").trim().slice(0, 200) };
  const r = await orgRpc("oa_doc_co_save", { p_actor: actorArg(a), p_cid: id, p_id: coId, p_snap: snap, p_mode: mode });
  if (r.error) return fail(r.error);
  return NextResponse.json({ ok: true, no: r.no, total: r.total, token: r.token, link: `https://sign.bandeutjipsuri.co.kr/x/?t=${encodeURIComponent(String(r.token))}`,
    text: `[다다철거] 추가공사 확인서\n${cl.name || cl.bizname || "고객"}님, ${snap.title} 현장에 추가로 진행할 작업과 금액입니다.\n· ${items.map((it: { t: string }) => it.t).join(", ")}\n· 추가 금액 ${total.toLocaleString("ko-KR")}원${vm === "excl" ? "(부가세 포함)" : ""}\n아래 링크에서 확인하시고 서명해 주세요.` });
}
