import { NextRequest, NextResponse } from "next/server";
import { orgRpc } from "@/lib/orgApi";
import { actorArg } from "@/lib/actor";
import { needActor, orgJson } from "@/lib/orgServer";

// 기록 보기. 누가 무엇을 볼 수 있는지는 DB가 거른다(기록 권한이 없으면 자기 기록만).
export async function GET(req: NextRequest) {
  const a = await needActor(req);
  if (a instanceof NextResponse) return a;
  const q = req.nextUrl.searchParams;
  const pick = (k: string, re: RegExp) => (re.test(q.get(k) ?? "") ? q.get(k) : null);
  const filter = {
    person: pick("person", /^p[A-Za-z0-9_-]{2,20}$/),
    type: pick("type", /^[a-z]{2,20}$/),
    id: pick("id", /^[A-Za-z0-9_-]{1,80}$/),
    before: pick("before", /^[0-9]{1,15}$/),
    limit: pick("limit", /^[0-9]{1,3}$/),
  };
  return orgJson(await orgRpc("oa_log_list", { p_actor: actorArg(a), p_filter: filter }));
}
