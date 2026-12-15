import { after, NextRequest, NextResponse } from "next/server";
import { PARTNER_COOKIE, partnerRpc } from "@/lib/partnerApi";
import { calcQuote, type QuoteInput } from "@/lib/pricing";
import { normalizePhone } from "@/lib/leads";
import { leadFromJob, notifyNewJob } from "@/lib/partnerPortal";
import type { PartnerJob, PartnerMe } from "@/lib/partnerShared";

const STORE_TYPES = ["store", "food", "office"] as const;
const HOME_TYPES = ["apartment", "oneroom", "officetel"] as const;

/** 업체 현장 요청. 금액은 서버가 공개 단가표(calcQuote, 10% 할인 포함)로 다시 계산해 저장한다. */
export async function POST(req: NextRequest) {
  const tok = req.cookies.get(PARTNER_COOKIE)?.value;
  if (!tok) return NextResponse.json({ error: "BAD_SESSION" }, { status: 401 });
  let b: Record<string, unknown>;
  try {
    b = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "BAD_INPUT" }, { status: 400 });
  }
  const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
  const kind = b.kind === "home" ? "home" : b.kind === "store" ? "store" : undefined;
  const type = str(b.type, 20);
  const py = typeof b.py === "number" && Number.isFinite(b.py) && b.py > 0 && b.py < 10000 ? Math.round(b.py * 10) / 10 : undefined;
  const elevator = typeof b.elevator === "boolean" ? b.elevator : undefined;

  let est: Record<string, number> | undefined;
  const okType = kind === "store" ? (STORE_TYPES as readonly string[]).includes(type) : kind === "home" ? (HOME_TYPES as readonly string[]).includes(type) : false;
  if (kind && okType && (py || type === "oneroom" || type === "officetel")) {
    const q: QuoteInput = {
      kind,
      storeType: (kind === "store" ? type : "store") as QuoteInput["storeType"],
      storePy: kind === "store" ? (py ?? 0) : 0,
      storeAdds: {},
      closing: false,
      closingWhen: "planned",
      homeType: (kind === "home" ? type : "apartment") as QuoteInput["homeType"],
      homePy: kind === "home" ? (py ?? 0) : 0,
      homeAdds: {},
      elevator: elevator ?? false,
    };
    const r = calcQuote(q);
    if (r.ready) est = { gross: r.gross, discount: r.discount, supply: r.supply, vat: r.vat, total: r.total };
  }

  // 연락받을 번호(선택): 다다 담당자가 전화할 업체 쪽 번호. 상담에만 적고 업체 현장 자료(DB)에는 넣지 않는다
  const rawPhone = str(b.phone, 20);
  const phone = rawPhone ? normalizePhone(rawPhone) : "";
  if (phone === null) return NextResponse.json({ error: "BAD_PHONE" }, { status: 400 });
  const job = {
    id: str(b.id, 40) || undefined,
    title: str(b.title, 60),
    addr: str(b.addr, 80),
    kind,
    type: okType ? type : type === "partial" ? "partial" : undefined,
    py: py !== undefined ? String(py) : undefined,
    elevator,
    wish: /^\d{4}-\d{2}-\d{2}$/.test(str(b.wish, 10)) ? str(b.wish, 10) : undefined,
    client: str(b.client, 30) || undefined,
    memo: str(b.memo, 1000) || undefined,
    est: est ? Object.fromEntries(Object.entries(est).map(([k, v]) => [k, String(v)])) : undefined,
  };
  const r = await partnerRpc("partner_job_save", { p_token: tok, p_job: job });
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.error === "BAD_SESSION" ? 401 : 400 });
  // 새 요청은 관리 화면 '상담'으로 바로 들어가게(담당자를 정하면 업체 화면에 이름이 보인다). 시험 업체는 넣지 않는다.
  // 상담을 못 넣어도 요청은 저장됐으니 업체에는 성공으로 답하고, 관리 화면 업체 '현장'에서 '상담으로 받기'로 넣을 수 있다.
  let lead = false;
  if (!job.id) {
    try {
      const h = await partnerRpc("partner_home", { p_token: tok });
      const me = h.me as PartnerMe | undefined;
      const saved = (Array.isArray(h.jobs) ? (h.jobs as PartnerJob[]) : []).find((x) => x.id === r.data);
      if (me && saved && !me.is_test) {
        const l = await leadFromJob(saved, { id: me.org_id, name: me.org_name }, phone ? { name: me.name, phone } : undefined);
        lead = true;
        after(() => notifyNewJob(l, me.org_name));
      }
    } catch (e) {
      console.error("[api/partner/jobs] lead failed", e);
    }
  }
  return NextResponse.json({ ok: true, id: r.data, lead }, { status: 201 });
}
