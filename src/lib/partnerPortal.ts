// ─────────────────────────────────────────────────────────────────────────
// 업체 화면 진행 보기(서버 전용)
//
// 업체가 업체 화면으로 맡긴 일(partner_jobs)은 관리 화면 '상담'으로 들어간다(lead.partnerJob).
// 업체 화면은 그 상담에서 담당자 이름·진행 단계·다음 일정·견적·계약 상태만 골라 보여 준다.
// - 업체는 자기 업체 현장만 본다: partner_home(업체 로그인)이 준 현장 + 상담의 업체가 같은 곳일 때만 잇는다.
// - 손님 이름·전화·상담 메모·기록은 보내지 않는다. 직원은 이름·휴대폰만(DB pa_portal_info, 사장님 결정 12/15).
// ─────────────────────────────────────────────────────────────────────────
import { listLeads, newLeadId, saveSubmission, updateLeadState } from "./leads";
import type { Lead, LeadSubmission } from "./leadShared";
import { getFieldMeta, type FieldMeta } from "./fieldLog";
import { partnerAdminRpc } from "./partnerApi";
import { TYPE_TEXT, type JobData, type PartnerContractState, type PartnerJob, type PartnerProgress, type PartnerStage } from "./partnerShared";
import { visitText } from "./leadShared";
import { notifyWho } from "./notify";
import { notifyOwner, notifyPeople } from "./push";
import { DEFAULT_BRANCH, DEFAULT_COMPANY } from "./orgShared";

type PortalInfo = { person?: { name: string; root?: boolean; phone?: string }; contract?: { no?: string; status?: string; signedAt?: number; start?: string; end?: string; done?: boolean } };

const seoulDay = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul" }).format(d);
const md = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}` : "");

/** 업체 현장 → 이어진 상담. 상담의 업체가 이 업체일 때만(나중에 '업체 일 아님'으로 고친 상담은 끊김) */
export async function leadsForJobs(orgId: string, jobIds: string[], all?: Lead[]): Promise<Map<string, Lead>> {
  const want = new Set(jobIds);
  const out = new Map<string, Lead>();
  if (!want.size) return out;
  for (const l of all ?? (await listLeads())) {
    if (l.partnerJob && want.has(l.partnerJob) && l.partner?.id === orgId && !out.has(l.partnerJob)) out.set(l.partnerJob, l);
  }
  return out;
}

function contractState(c: NonNullable<PortalInfo["contract"]>): PartnerContractState {
  if (c.done || c.status === "done") return "done";
  if (c.status === "signed") return "signed";
  if (c.status === "request" || c.status === "sent") return "wait";
  return "draft";
}

/** 상담 하나 → 업체에 보일 진행 */
export function buildProgress(l: Lead, info: PortalInfo | undefined, site: FieldMeta | null, today = seoulDay()): PartnerProgress {
  const c = info?.contract ? { no: info.contract.no, state: contractState(info.contract), start: info.contract.start, end: info.contract.end } : undefined;
  const siteDone = site?.status === "done";
  const siteGoing = site && (site.status === "working" || (site.startDate && site.startDate <= today));
  let stage: PartnerStage;
  if (l.status === "lost") stage = "canceled";
  else if (siteDone || c?.state === "done") stage = "done";
  else if (siteGoing || (c?.state === "signed" && c.start && c.start <= today)) stage = "working";
  else if (c?.state === "signed") stage = "signed";
  else if (c || l.status === "won") stage = "contract";
  else if (l.status === "quoted") stage = "quoted";
  else if (l.status === "visit" || (l.visitAt && l.status === "contacted")) stage = "visit";
  else if (l.status === "contacted") stage = "consult";
  else if (l.assignee) stage = "assigned";
  else stage = "received";

  const p: PartnerProgress = { stage };
  if (info?.person && l.assignee) p.person = info.person;
  // 다음 일정: 공사 끝 예정 → 공사 시작 → 방문 약속 중 지금 단계에 맞는 것(지난 날짜는 빼기)
  const start = site?.startDate || c?.start;
  const end = site?.endDate || c?.end;
  if (stage === "working" && end && end >= today) p.next = { what: "공사 끝 예정", when: md(end) };
  else if ((stage === "signed" || stage === "contract") && start && start >= today) p.next = { what: "공사 시작", when: md(start) };
  else if ((stage === "visit" || stage === "consult" || stage === "assigned") && l.visitAt && l.visitAt.slice(0, 10) >= today) p.next = { what: "방문 상담", when: visitText(l.visitAt) };
  // 견적: 견적 보냄부터(작성 중인 견적서는 안 보임)
  const qTotal = l.docs?.quote?.total ?? l.quoteAmount;
  if (stage !== "received" && stage !== "assigned" && stage !== "consult" && stage !== "visit" && stage !== "canceled" && (l.docs?.quote || qTotal)) {
    p.quote = { ...(l.docs?.quote?.no ? { no: l.docs.quote.no } : {}), ...(qTotal ? { total: qTotal } : {}) };
  }
  if (c && stage !== "canceled") p.contract = c;
  if (l.siteId && site && stage !== "canceled") p.siteId = l.siteId;
  const notes = partnerNotes(l);
  if (notes.length) p.notes = notes.slice(-5).reverse();
  return p;
}

/** 업체 화면 현장 목록에 진행을 붙인다. 실패하면 진행 없이(예전 화면 그대로) 돌려준다 */
export async function withProgress(orgId: string, jobs: PartnerJob[]): Promise<PartnerJob[]> {
  try {
    const links = await leadsForJobs(orgId, jobs.map((j) => j.id));
    if (!links.size) return jobs;
    const refs = [...links.entries()].map(([job, l]) => ({ job, person: l.assignee ?? "", contract: l.docs?.contract?.id ?? "" }));
    const [info, sites] = await Promise.all([
      partnerAdminRpc("pa_portal_info", { p_org: orgId, p_refs: refs }),
      Promise.all([...links.values()].map((l) => (l.siteId ? getFieldMeta(l.siteId) : Promise.resolve(null)))),
    ]);
    const items = (info.ok && info.items && typeof info.items === "object" ? info.items : {}) as Record<string, PortalInfo>;
    const siteOf = new Map([...links.keys()].map((k, i) => [k, sites[i]]));
    const today = seoulDay();
    return jobs.map((j) => {
      const l = links.get(j.id);
      return l ? { ...j, progress: buildProgress(l, items[j.id], siteOf.get(j.id) ?? null, today) } : j;
    });
  } catch (e) {
    console.error("[partnerPortal] progress failed", e);
    return jobs;
  }
}

const NOTE_PREFIX = "업체 메모 · ";
/** 상담 기록에서 업체가 남긴 메모만(업체 화면에서 남긴 것, 오래된 것부터) */
export function partnerNotes(l: Lead): { at: string; text: string; by?: string }[] {
  return (l.log ?? [])
    .filter((x) => x.by === "partner" && x.kind === "partner" && x.text?.startsWith(NOTE_PREFIX))
    .map((x) => ({ at: x.at, text: (x.text ?? "").slice(NOTE_PREFIX.length), ...(x.byName ? { by: x.byName.replace(/\s*\(.*\)$/, "") } : {}) }));
}

/** 업체가 업체 화면에서 메모를 남긴다: 상담 기록에 남기고 담당자(없으면 상담 볼 수 있는 사람)에게 알림 */
export async function addPartnerNote(l: Lead, text: string, who: { name: string; org: string }): Promise<void> {
  await updateLeadState(l.id, { partnerNote: text, _by: "partner", _byName: `${who.name.slice(0, 20)} (${who.org.slice(0, 30)})` });
  const msg = { title: `${who.org} 업체 메모`, body: text.slice(0, 80), url: `/admin/leads/${l.id}`, tag: `lead-${l.id}-note` };
  if (l.assignee === "p-root") await notifyOwner(msg);
  else if (l.assignee) await notifyPeople([l.assignee], msg);
  else await notifyWho("inq.view", { company: DEFAULT_COMPANY, branch: DEFAULT_BRANCH, team: null, owner: null }, msg);
}

/** 업체 요청 → 상담 메모(첫 줄은 상담 목록에 보이는 요약) */
function jobMemo(d: JobData, orgName: string): string {
  const kind = [d.type ? TYPE_TEXT[d.type] ?? d.type : "", d.py ? `${d.py}평` : "", d.elevator === true ? "엘리베이터 있음" : d.elevator === false ? "엘리베이터 없음" : ""].filter(Boolean).join(" · ");
  return [
    `[업체 요청] ${orgName} · ${d.title}`,
    kind,
    d.est?.total ? `업체 화면 예상 ${d.est.total.toLocaleString("ko-KR")}원(부가세 포함, 공개 단가표·할인 반영)` : "",
    d.memo ?? "",
  ].filter(Boolean).join("\n").slice(0, 1000);
}

/** 업체 요청 현장을 상담으로 넣는다(손님 동의 신청이 아니므로 consentAt은 비움). 넣은 상담 id */
export async function leadFromJob(job: { id: string; data: JobData }, org: { id: string; name: string }, contact?: { name: string; phone: string }): Promise<LeadSubmission> {
  const d = job.data;
  const lead: LeadSubmission = {
    id: newLeadId(),
    createdAt: new Date().toISOString(),
    name: (d.client ?? "").slice(0, 30),
    phone: "",
    area: (d.addr ?? "").slice(0, 60),
    wantDate: d.wish && /^\d{4}-\d{2}-\d{2}$/.test(d.wish) ? d.wish : "",
    memo: jobMemo(d, org.name),
    photos: [],
    quote: null,
    consentAt: "",
    source: "partner",
    partner: { id: org.id, name: org.name.slice(0, 60) },
    partnerJob: job.id,
    ...(contact ? { partnerContact: { name: contact.name.slice(0, 20), phone: contact.phone } } : {}),
  };
  await saveSubmission(lead);
  return lead;
}

/** 새 업체 요청을 맡을 수 있는 사람에게 알림(홈페이지 신청과 같은 사람들) */
export async function notifyNewJob(lead: LeadSubmission, orgName: string): Promise<void> {
  await notifyWho("inq.view", { company: DEFAULT_COMPANY, branch: DEFAULT_BRANCH, team: null, owner: null }, {
    title: "업체 현장 요청",
    body: [orgName, lead.area].filter(Boolean).join(" · "),
    url: `/admin/leads/${lead.id}`,
    tag: `lead-${lead.id}`,
  });
}

/** 업체가 요청을 취소하면 이어진 상담도 '보류·취소'로(기록에 업체가 취소했다고 남김) */
export async function cancelLinkedLead(l: Lead, orgName: string): Promise<void> {
  if (l.status === "lost" || l.status === "won") return;
  await updateLeadState(l.id, { status: "lost", _by: "partner", _byName: `${orgName.slice(0, 30)} (업체 화면에서 취소)` });
}

