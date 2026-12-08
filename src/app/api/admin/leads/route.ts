import { NextResponse } from "next/server";
import { listLeads } from "@/lib/leads";

export async function GET() {
  try {
    return NextResponse.json(await listLeads());
  } catch (error) {
    console.error("[api/admin/leads] list failed", error);
    return NextResponse.json({ error: "접수함을 불러오지 못했습니다." }, { status: 500 });
  }
}
