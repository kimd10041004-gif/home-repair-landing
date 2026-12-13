import { NextRequest, NextResponse } from "next/server";
import { PARTNER_COOKIE, partnerRpc } from "@/lib/partnerApi";
import { calcQuote, type QuoteInput } from "@/lib/pricing";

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
  return NextResponse.json({ ok: true, id: r.data }, { status: 201 });
}
