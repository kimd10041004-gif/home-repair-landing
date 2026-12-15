// 쉬는 날(주말·공휴일) 계산. 정산 지급일과 일정 달력이 같이 써요.
// 공휴일 표: 2026~2027년(대체공휴일·설·추석·부처님오신날·선거일 포함). 2028년부터는 고정 공휴일만 보므로 표를 더 넣어야 해요.
const KR_HOLIDAYS = new Set([
  // 2026
  "2026-01-01", "2026-02-16", "2026-02-17", "2026-02-18", "2026-03-01", "2026-03-02", "2026-05-05", "2026-05-24", "2026-05-25",
  "2026-06-03", "2026-06-06", "2026-08-15", "2026-08-17", "2026-09-24", "2026-09-25", "2026-09-26", "2026-09-28",
  "2026-10-03", "2026-10-05", "2026-10-09", "2026-12-25",
  // 2027
  "2027-01-01", "2027-02-06", "2027-02-07", "2027-02-08", "2027-02-09", "2027-03-01", "2027-05-05", "2027-05-13", "2027-06-06",
  "2027-08-15", "2027-08-16", "2027-09-14", "2027-09-15", "2027-09-16", "2027-10-03", "2027-10-04", "2027-10-09", "2027-10-11",
  "2027-12-25", "2027-12-27",
]);
const FIXED_HOLIDAYS = ["01-01", "03-01", "05-05", "06-06", "08-15", "10-03", "10-09", "12-25"];
/** 쉬는 날(주말·공휴일)인지 */
export function isOffDay(ymd: string): boolean {
  const dow = new Date(`${ymd}T12:00:00Z`).getUTCDay();
  if (dow === 0 || dow === 6) return true;
  const y = Number(ymd.slice(0, 4));
  return y <= 2027 ? KR_HOLIDAYS.has(ymd) : FIXED_HOLIDAYS.includes(ymd.slice(5));
}
/** 그날이 쉬는 날이면 다음 영업일 */
export function nextBizDay(ymd: string): string {
  let d = ymd;
  for (let i = 0; i < 14 && isOffDay(d); i++) {
    const t = new Date(`${d}T12:00:00Z`);
    t.setUTCDate(t.getUTCDate() + 1);
    d = t.toISOString().slice(0, 10);
  }
  return d;
}
/** '12월 21일(월)' */
export function dayText(ymd: string): string {
  const dow = "일월화수목금토"[new Date(`${ymd}T12:00:00Z`).getUTCDay()];
  return `${Number(ymd.slice(5, 7))}월 ${Number(ymd.slice(8, 10))}일(${dow})`;
}
