import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor } from "@/lib/orgServer";
import { doneHash } from "@/lib/contractHash";

type Ctx = { params: Promise<{ kind: string; id: string }> };

const ERR: Record<string, [string, number]> = {
  FORBIDDEN: ["완료확인서 서명 링크는 사장님·실장·담당 팀장만 보낼 수 있어요.", 403],
  NOT_FOUND: ["계약서를 찾을 수 없어요.", 404],
  NOT_SIGNED: ["서명된 계약만 보낼 수 있어요.", 409],
  NO_DONE: ["완료확인서를 먼저 작성해 주세요.", 409],
  DONE_SIGNED: ["이미 손님 서명을 받았어요.", 409],
  CHANGED: ["그사이 계약서가 바뀌었어요. 다시 눌러 주세요.", 409],
};

const pick = (o: unknown, k: string) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined);

/** 손님께 보낼 글(계약서 앱 dSend와 같은 말) */
function doneText(d: Record<string, unknown>, lim: boolean): string {
  const sup = (d.sup ?? {}) as Record<string, string>;
  const cl = (d.client ?? {}) as Record<string, string>;
  const f = (d.fill ?? {}) as Record<string, string>;
  const name = (cl.kind === "biz" ? cl.bizname || f.bizname : cl.name || f.name) || "고객";
  const fix = Array.isArray(pick(d.done, "fix")) ? (pick(d.done, "fix") as Record<string, unknown>[]).filter((x) => String(x?.t || "").trim()).length : 0;
  const addr = String(pick(d.site, "addr") ?? "");
  return `[${sup.brand || sup.name || "다다철거"}] ${name}님, ${addr} 공사를 마쳤습니다.\n완료확인서(확인 항목${fix ? `·보수할 곳 ${fix}건` : ""}${lim ? "" : "·잔금"})를 확인하시고 맞으면 서명해 주세요.`;
}

// 완료확인서 서명 링크(계약서 앱 dSend → op_dsign_create와 같음). 확인코드는 계약서 앱 doneHash와 같은 식으로 여기서 계산하고,
// 그사이 내용이 바뀌지 않았는지 DB가 저장 시각으로 확인한다(docs_v8).
export async function POST(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { kind, id } = await params;
  if (kind !== "c" || !/^[A-Za-z0-9_-]{1,40}$/.test(id)) return NextResponse.json({ error: ERR.NOT_FOUND[0] }, { status: 404 });
  for (let tries = 0; tries < 2; tries++) {
    const c = await orgRpc("oa_doc_contract", { p_actor: actorArg(a), p_id: id });
    if (c.error) { const [m, s] = ERR[String(c.error)] ?? ["계약서 앱 자료를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.", 503]; return NextResponse.json({ error: m }, { status: s }); }
    const d = (c.data ?? {}) as Record<string, unknown>;
    if (!d.done || typeof d.done !== "object") return NextResponse.json({ error: ERR.NO_DONE[0], code: "NO_DONE" }, { status: 409 });
    const hash = doneHash(d);
    const r = await orgRpc("oa_doc_contract_dsign", { p_actor: actorArg(a), p_id: id, p_ver: c.updated, p_hash: hash });
    if (r.error === "CHANGED" && tries === 0) continue;
    if (r.error) { const [m, s] = ERR[String(r.error)] ?? ["링크를 만들지 못했어요. 잠시 뒤 다시 해 주세요.", 503]; return NextResponse.json({ error: m, code: r.error }, { status: s }); }
    return NextResponse.json({ ok: true, link: r.link, hash, text: doneText(d, c.role === "leader"), phone: pick(d.client, "phone") ?? "" });
  }
  return NextResponse.json({ error: ERR.CHANGED[0], code: "CHANGED" }, { status: 409 });
}
