import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor, orgJson, readBody, setupUrl } from "@/lib/orgServer";

// 직원·권한 화면 첫 로딩. 볼 수 있는 범위는 DB가 거른다.
export async function GET(req: NextRequest) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  return orgJson(await orgRpc("oa_org", { p_actor: actorArg(a) }));
}

// 직원 추가·고치기. 새 사람이면 비밀번호 정하기 링크를 한 번만 돌려준다.
export async function POST(req: NextRequest) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const b = await readBody(req);
  if (!b) return NextResponse.json({ error: "잘못된 요청입니다." }, { status: 400 });
  const login = String(b.login ?? "").trim().toLowerCase();
  // 사장님 계정 아이디와 같은 직원 아이디는 못 만든다(로그인이 사장님 쪽으로 간다)
  if (login && login === (process.env.ADMIN_USERNAME ?? "").trim().toLowerCase()) return NextResponse.json({ error: "사장님 계정과 같은 아이디는 쓸 수 없어요." }, { status: 400 });
  const data = { id: b.id ?? "", name: b.name ?? "", phone: b.phone ?? "", login, company: b.company ?? "", branch: b.branch ?? "", team: b.team ?? "", role: b.role ?? "" };
  const r = await orgRpc("oa_person_save", { p_actor: actorArg(a), p_data: data });
  if (r.error) return orgJson(r);
  const setup = typeof r.setup === "string" ? setupUrl(req, r.setup) : null;
  return NextResponse.json({ ok: true, id: r.id, person: r.person, setupUrl: setup }, { status: data.id ? 200 : 201 });
}
