import { NextRequest, NextResponse } from "next/server";
import { getLead, updateLeadState } from "@/lib/leads";
import { actorOf } from "@/lib/actor";
import { canEditLead } from "@/lib/leadAccess";
import { createFieldLog, getFieldLog, sanitizeMeta, saveMeta } from "@/lib/fieldLog";

type Ctx = { params: Promise<{ id: string }> };

// 계약된 상담을 현장 일지로 만든다. 이미 만든 현장이 있으면 그 현장을 돌려준다.
export async function POST(req: NextRequest, { params }: Ctx) {
  const { id } = await params;
  const lead = await getLead(id);
  const a = await actorOf(req);
  // 상담을 고칠 수 있는 사람만(주소 권한: 현장 만들기는 미들웨어가 확인)
  if (!lead || !a || !canEditLead(a, lead)) return NextResponse.json({ error: "신청을 찾을 수 없습니다." }, { status: 404 });
  if (lead.siteId && (await getFieldLog(lead.siteId))) return NextResponse.json({ siteId: lead.siteId });
  try {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(new Date());
    const start = lead.wantDate || today;
    const title = `${lead.area} ${lead.quote?.type ?? "철거"}`.trim().slice(0, 80);
    const created = await createFieldLog(title, start, start);
    const { entries: _e, ...meta } = created;
    void _e;
    // 견적 줄 "- 품목 (25평 × 20만원 · 메모): 금액" → 확인서용 작업 범위 "품목 (25평)". 진입비처럼 작업이 아닌 줄은 뺀다.
    const scope = lead.quote
      ? lead.quote.summary
          .split("\n")
          .filter((l) => l.startsWith("- ") && !l.startsWith("- 기본 진입비"))
          .map((l) => {
            const m = l.slice(2).replace(/: [\d,]+원$/, "").match(/^([^(]+?)(?: \((.*)\))?$/);
            if (!m) return l.slice(2);
            const qty = m[2]?.includes(" × ") ? m[2].split(" × ")[0] : "";
            return qty ? `${m[1].trim()} (${qty})` : m[1].trim();
          })
          .join("\n")
      : "";
    await saveMeta(sanitizeMeta({ customer: lead.name ? `${lead.name} 고객님` : "", scope, addr: lead.area }, meta));
    await updateLeadState(id, { status: "won", siteId: created.id, _by: a.id, _byName: a.root ? "사장님" : a.name });
    return NextResponse.json({ siteId: created.id }, { status: 201 });
  } catch (error) {
    console.error("[api/admin/leads/:id/convert] failed", error);
    return NextResponse.json({ error: "현장 일지를 만들지 못했습니다." }, { status: 500 });
  }
}
