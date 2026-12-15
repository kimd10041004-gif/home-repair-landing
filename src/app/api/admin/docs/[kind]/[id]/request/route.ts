import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor } from "@/lib/orgServer";
import { hashOf } from "@/lib/contractHash";

type Ctx = { params: Promise<{ kind: string; id: string }> };

const ERR: Record<string, [string, number]> = {
  FORBIDDEN: ["서명 요청은 사장님·실장만 보낼 수 있어요.", 403],
  NOT_FOUND: ["계약서를 찾을 수 없어요.", 404],
  SIGNED: ["이미 서명이 끝난 계약서예요.", 409],
  NOT_DRAFT: ["이미 서명 요청을 보낸 계약서예요. 다시 보내려면 계약서를 고친 뒤(링크가 취소돼요) 보내 주세요.", 409],
  KIND: ["설비 계약서는 계약서 앱에서 보내 주세요.", 409],
  CHANGED: ["그사이 계약서나 사장님 설정이 바뀌었어요. 다시 눌러 주세요.", 409],
};

/** 손님께 보낼 문자(계약서 앱 reqText와 같은 말) */
function reqText(d: Record<string, unknown>): string {
  const sup = (d.sup ?? {}) as Record<string, string>;
  const cl = (d.client ?? {}) as Record<string, string>;
  const f = (d.fill ?? {}) as Record<string, string>;
  const name = (cl.kind === "biz" ? cl.bizname || f.bizname : cl.name || f.name) || "";
  return `[${sup.brand || sup.name || "다다철거"}] ${name ? `${name}님, ` : ""}철거공사 계약서입니다. 링크에서 내용을 확인하시고 동의·서명해 주세요.`;
}

// 서명 요청 보내기: 계약서 앱 sendRequest와 같은 순서(요청 칸 채우기 → 확인코드 → 저장·링크).
// 확인코드는 계약서 앱 core.js hashOf와 같은 식으로 여기(서버)서 계산한다. 손님 서명 화면이 같은 식으로 다시 맞춰 본다.
export async function POST(req: NextRequest, { params }: Ctx) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const { kind, id } = await params;
  if (kind !== "c" || !/^[A-Za-z0-9_-]{1,40}$/.test(id)) return NextResponse.json({ error: "계약서를 찾을 수 없어요." }, { status: 404 });
  for (let tries = 0; tries < 2; tries++) {
    const p = await orgRpc("oa_doc_contract_reqprep", { p_actor: actorArg(a), p_id: id });
    if (p.error) { const [m, s] = ERR[p.error] ?? ["계약서 앱 자료를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.", 503]; return NextResponse.json({ error: m, code: p.error }, { status: s }); }
    const missing = (p.missing as string[]) ?? [];
    if (missing.length) return NextResponse.json({ error: `보내기 전에 채워 주세요: ${missing.join(", ")}`, code: "MISSING", missing }, { status: 409 });
    const data = p.data as Record<string, unknown>;
    const hash = hashOf(data);
    const r = await orgRpc("oa_doc_contract_request", { p_actor: actorArg(a), p_id: id, p_ver: p.ver, p_data: data, p_hash: hash });
    if (r.error === "CHANGED" && tries === 0) continue;
    if (r.error === "MISSING") return NextResponse.json({ error: `보내기 전에 채워 주세요: ${((r.missing as string[]) ?? []).join(", ")}`, code: "MISSING", missing: r.missing }, { status: 409 });
    if (r.error) { const [m, s] = ERR[r.error] ?? ["서명 요청을 만들지 못했어요. 잠시 뒤 다시 해 주세요.", 503]; return NextResponse.json({ error: m, code: r.error }, { status: s }); }
    return NextResponse.json({ ok: true, link: r.link, hash, text: reqText(data) });
  }
  return NextResponse.json({ error: ERR.CHANGED[0], code: "CHANGED" }, { status: 409 });
}
