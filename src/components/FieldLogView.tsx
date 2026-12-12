import { SITE, BUSINESS } from "@/lib/constants";
import {
  ENTRY_KIND_LABEL,
  PHASE_LABEL,
  STATUS_LABEL,
  kstDate,
  kstDayKey,
  kstTime,
  prettyDate,
  shortDate,
  type FieldEntry,
  type FieldLog,
} from "@/lib/fieldLog";
import BeforeAfter, { type CompareItem } from "./BeforeAfter";
import PrintButton from "./PrintButton";
import NewSinceMarker from "./NewSinceMarker";
import PhotoZipButton, { type ZipPhoto } from "./PhotoZipButton";

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}

function progress(log: FieldLog, today: string): { pct: number; text: string } {
  if (log.status === "done") return { pct: 100, text: `${prettyDate(log.completedAt || log.endDate)} 완료` };
  // 공정 체크리스트가 하나라도 체크됐으면 날짜 대신 실제 공정으로 진행률을 보여 준다.
  const ck = log.checklist ?? [];
  const doneCk = ck.filter((c) => c.done).length;
  if (ck.length && doneCk > 0) {
    const left = log.endDate ? daysBetween(today, log.endDate) : NaN;
    const tail = Number.isNaN(left) ? "" : left > 0 ? ` · 완료 예정까지 D-${left}` : left === 0 ? " · 오늘 완료 예정" : "";
    return { pct: Math.min(95, Math.round((doneCk / ck.length) * 100)), text: `공정 ${doneCk}/${ck.length} 완료${tail}` };
  }
  if (!log.startDate || !log.endDate) return { pct: log.status === "working" ? 50 : 0, text: "" };
  const total = Math.max(1, daysBetween(log.startDate, log.endDate) + 1);
  if (log.status === "scheduled" || today < log.startDate) {
    const d = daysBetween(today, log.startDate);
    return { pct: 0, text: d > 0 ? `${prettyDate(log.startDate)} 시작 · D-${d}` : `${prettyDate(log.startDate)} 시작` };
  }
  const day = Math.min(total, daysBetween(log.startDate, today) + 1);
  const left = daysBetween(today, log.endDate);
  return { pct: Math.min(95, Math.round((day / (total + 0.5)) * 100)), text: `${day}일차 · ${left > 0 ? `완료 예정까지 D-${left}` : "오늘 완료 예정"}` };
}

function comparesOf(entries: FieldEntry[]): CompareItem[] {
  const bySpot = new Map<string, { before?: string; after?: string }>();
  for (const e of entries) {
    for (const p of e.photos) {
      const key = p.spot || "현장";
      const cur = bySpot.get(key) ?? {};
      if (p.phase === "before" && !cur.before) cur.before = p.url;
      if (p.phase === "after") cur.after = p.url;
      bySpot.set(key, cur);
    }
  }
  return [...bySpot.entries()]
    .filter(([, v]) => v.before && v.after)
    .map(([spot, v]) => ({ before: v.before!, after: v.after!, caption: spot, altBefore: `${spot} 철거 전`, altAfter: `${spot} 철거 후` }));
}

function zipPhotos(log: FieldLog, sample: boolean): ZipPhoto[] {
  const out: ZipPhoto[] = [];
  let i = 0;
  for (const e of log.entries) {
    for (const p of e.photos) {
      i++;
      const ext = (p.url.split("?")[0].match(/\.(jpe?g|png|webp|gif)$/i)?.[1] ?? "jpg").toLowerCase();
      const phase = PHASE_LABEL[p.phase].replace(/\s/g, "");
      const src = sample || p.url.startsWith("/") ? p.url : `/site/${log.id}/photo?u=${encodeURIComponent(p.url)}`;
      out.push({ src, name: `${String(i).padStart(2, "0")}_${(p.spot || "현장").replace(/[\\/:*?"<>|]/g, "")}_${phase}_${kstDayKey(e.at)}.${ext}` });
    }
  }
  return out;
}

function workNote(log: FieldLog): string {
  const lines = [
    `현장: ${log.title}`,
    log.customer ? `고객: ${log.customer}` : "",
    `공사 기간: ${prettyDate(log.startDate)} ~ ${prettyDate(log.completedAt || log.endDate)}`,
    log.scope ? `작업 범위:\n${log.scope}` : "",
    "",
    "현장 소식",
    ...log.entries.map((e) => `- ${kstDayKey(e.at)} ${kstTime(e.at)} ${ENTRY_KIND_LABEL[e.kind]}${e.text ? `: ${e.text}` : ""}${e.photos.length ? ` (사진 ${e.photos.length}장)` : ""}`),
    "",
    `시공: ${SITE.name}(${BUSINESS.상호}) · ${SITE.phone}`,
  ];
  return lines.filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");
}

export default function FieldLogView({ log, sample = false, today }: { log: FieldLog; sample?: boolean; today: string }) {
  const prog = progress(log, today);
  const compares = comparesOf(log.entries);
  const days = new Map<string, FieldEntry[]>();
  for (const e of log.entries) {
    const k = kstDayKey(e.at);
    days.set(k, [...(days.get(k) ?? []), e]);
  }
  const dayKeys = [...days.keys()].sort().reverse();
  const steps = ["공사 예정", "철거 진행", "마무리", "공사 완료"];
  const stepOn = log.status === "done" ? 4 : log.status === "working" ? (prog.pct > 70 ? 3 : 2) : 1;
  const checklist = log.checklist ?? [];

  return (
    <div className="dada-home field-log-page">
      {sample && <p className="fl-sample">예시 화면입니다 · 실제 고객 현장 기록이 아니에요 (사진은 다다철거 현장 사진)</p>}
      <header className="fl-head">
        <div className="eyebrow"><span className="orange-dot" /> DADA FIELD LOG</div>
        <h1>{log.title}</h1>
        <p>{log.customer ? `${log.customer} 전용 현장 일지` : "고객님 전용 현장 일지"} · 다다철거가 직접 올립니다</p>
      </header>

      <div className="fl-status" role="status">
        <strong>{STATUS_LABEL[log.status]}</strong>
        <span>{prog.text || (log.startDate ? `${prettyDate(log.startDate)} ~ ${prettyDate(log.endDate)}` : "")}</span>
        <div className="fl-bar"><i style={{ width: `${prog.pct}%` }} /></div>
        <div className="fl-steps">{steps.map((s, i) => <span key={s} className={i < stepOn ? "on" : ""}>{s}</span>)}</div>
      </div>

      {checklist.length > 0 && (
        <section className="fl-section">
          <h2>공정</h2>
          <ul className="fl-check">
            {checklist.map((c) => (
              <li key={c.id} className={c.done ? "is-done" : ""}>
                <i aria-hidden="true">{c.done ? "✓" : ""}</i>
                <span>{c.label}</span>
                <em>{c.done ? (c.doneAt ? `${kstDate(c.doneAt)} ${kstTime(c.doneAt)}` : "완료") : "진행 전"}</em>
              </li>
            ))}
          </ul>
        </section>
      )}

      {log.scope && (
        <section className="fl-section">
          <h2>작업 범위</h2>
          <p style={{ whiteSpace: "pre-line", fontSize: 15 }}>{log.scope}</p>
        </section>
      )}

      {(log.plan?.length ?? 0) > 0 && (
        <section className="fl-section">
          <h2>공사 계획</h2>
          <ol className="fl-plan">
            {log.plan!.map((p, i) => {
              const st = log.status === "done" || p.date < today ? "done" : p.date === today ? "today" : "next";
              return (
                <li key={`${p.date}-${i}`} className={`is-${st}`}>
                  <time dateTime={p.date}>{shortDate(p.date)}</time>
                  <span>{p.text}</span>
                  <em>{st === "done" ? "끝남" : st === "today" ? "오늘" : "예정"}</em>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {compares.length > 0 && (
        <section className="fl-section fl-compare">
          <h2>위치별 전후 사진</h2>
          <BeforeAfter items={compares} />
        </section>
      )}

      <section className="fl-section">
        <h2>현장 소식</h2>
        <NewSinceMarker siteId={sample ? "sample" : log.id} latest={log.entries[log.entries.length - 1]?.at ?? ""} />
        {dayKeys.length === 0 && <p className="fl-empty">아직 올라온 소식이 없어요. 공사가 시작되면 팀 도착부터 이곳에 올라옵니다.</p>}
        {dayKeys.map((k) => (
          <div key={k} className="fl-day">
            <h3>{kstDate(days.get(k)![0].at)}</h3>
            {days.get(k)!.map((e) => (
              <article key={e.id} className="fl-entry" data-at={e.at}>
                <time dateTime={e.at}>{kstTime(e.at)}</time>
                <div>
                  <b>{ENTRY_KIND_LABEL[e.kind]}</b>
                  {e.text && <p>{e.text}</p>}
                  {e.photos.length > 0 && (
                    <div className="fl-photos">
                      {e.photos.map((p) => (
                        <a key={p.url} href={p.url} target="_blank" rel="noopener noreferrer">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={p.url} alt={`${p.spot} ${PHASE_LABEL[p.phase]}`} loading="lazy" />
                          <small>{PHASE_LABEL[p.phase]}{p.spot ? ` · ${p.spot}` : ""}</small>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        ))}
      </section>

      {zipPhotos(log, sample).length > 0 && (
        <section className="fl-section">
          <PhotoZipButton photos={zipPhotos(log, sample)} fileName={`${log.title.replace(/[\\/:*?"<>|]/g, "")}_현장사진.zip`} note={workNote(log)} />
        </section>
      )}

      {log.status === "done" && (
        <section className="fl-cert" aria-labelledby="cert-title">
          <div className="eyebrow">CERTIFICATE</div>
          <h2 id="cert-title">공사 완료 확인서</h2>
          <dl>
            <dt>현장</dt><dd>{log.title}</dd>
            {log.customer && (<><dt>고객</dt><dd>{log.customer}</dd></>)}
            <dt>공사 기간</dt><dd>{prettyDate(log.startDate)} ~ {prettyDate(log.completedAt || log.endDate)}</dd>
            {log.scope && (<><dt>작업 내용</dt><dd style={{ whiteSpace: "pre-line" }}>{log.scope}</dd></>)}
            <dt>완료일</dt><dd>{prettyDate(log.completedAt || log.endDate)}</dd>
            <dt>기록</dt><dd>현장 소식 {log.entries.length}건 · 사진 {log.entries.reduce((n, e) => n + e.photos.length, 0)}장</dd>
          </dl>
          <div className="fl-sign"><span>위와 같이 공사를 마쳤음을 확인합니다.</span><strong>{SITE.name}({BUSINESS.상호})</strong></div>
          <p style={{ fontSize: 12, color: "var(--muted)", marginTop: 8 }}>문의 {SITE.phone}</p>
          <PrintButton />
        </section>
      )}

      <nav className="fl-bottom" aria-label="연락하기">
        <a href={`tel:${SITE.phone}`}>전화하기</a>
        <a href={SITE.kakaoUrl} target="_blank" rel="noopener noreferrer">카톡 문의</a>
      </nav>
    </div>
  );
}
