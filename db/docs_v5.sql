-- ─────────────────────────────────────────────────────────────────────────
-- 계약·견적 5단계: 계약서 목록·오늘 화면에 받은 돈·남은 돈(미수·연체·완납)
--
-- 계약서 앱 목록은 서명 끝난 계약서마다 '미수 ○원 · 잔금 ○일까지 / 연체 / 완납'을 보여 준다(core.js payState).
-- 관리 화면 목록에도 같은 표시를 하려고, 목록 한 줄(_doc_csum)에 그 재료만 더한다.
-- - 더하는 것: 받은 돈 합계(payments), 손님이 서명·합의한 추가 공사 합계와 가장 이른 기한, 계약금·중도금·잔금 비율, 설비 계약 구분(pmode)
-- - 팀장(leader)에게는 금액 재료를 주지 않는다(지금처럼).
-- - 읽기만 바뀐다. 계약서 내용(contracts.data)·서명·확인코드는 건드리지 않는다.
-- 되돌리기: docs_v5_rollback.sql (docs_v1의 _doc_csum으로 돌아간다)
-- 먼저 docs_v4(_doc_cgot)가 있어야 한다.
-- ─────────────────────────────────────────────────────────────────────────

create or replace function public._doc_csum(w jsonb, c public.contracts) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', c.id, 'no', d->'no', 'title', d->'title', 'status', c.status, 'date', d->'date', 'kind', d->'kind',
    'client', coalesce(nullif(d->'client'->>'bizname', ''), nullif(d->'fill'->>'bizname', ''), nullif(d->'client'->>'name', ''), nullif(d->'fill'->>'name', '')),
    'clientKind', d->'client'->'kind',
    'addr', coalesce(nullif(d->'site'->>'addr', ''), nullif(d->'client'->>'addr', '')),
    'start', d->'work'->'start', 'end', d->'work'->'end', 'workName', d->'work'->'name',
    'sum', case when w->>'role' = 'leader' then null else public._doc_ctotal(c.data) end,
    'vat', d->'vat', 'signedAt', d->'signedAt', 'created', d->'created', 'updated', public._ms(c.updated_at),
    'staff', d->'staff',
    'req', (select jsonb_build_object('status', s.status, 'viewed', public._ms(s.viewed_at), 'signed', public._ms(s.signed_at), 'created', public._ms(s.created_at), 'expires', public._ms(s.expires_at))
              from public.sign_requests s where s.contract_id = c.id and s.status <> 'void' order by s.created_at desc limit 1),
    'idvAlert', case when w->>'role' = 'leader' then null else (select nullif(count(*), 0) from public.idv_attempts a
              where a.contract_id = c.id and a.seen_at is null and a.result in ('name_mismatch', 'birth_mismatch', 'used')) end,
    'changes', (select nullif(count(*), 0) from public.change_orders x where x.contract_id = c.id and x.status <> 'void'),
    'doneSign', (select x.status from public.done_signs x where x.contract_id = c.id and x.status <> 'void' order by x.created_at desc limit 1),
    'done', (d ? 'done'),
    -- 5단계: 계약서 앱 목록의 '미수·연체·완납' 표시와 같은 재료(팀장 화면에는 금액을 안 보여 줌)
    'pmode', d->'pmode',
    'pay', case when w->>'role' = 'leader' then null else jsonb_strip_nulls(jsonb_build_object('dep', d->'pay'->'dep', 'mid', d->'pay'->'mid', 'bal', d->'pay'->'bal', 'balDays', d->'pay'->'balDays')) end,
    'got', case when w->>'role' = 'leader' then null else public._doc_cgot(d) end,
    'ext', case when w->>'role' = 'leader' then null else (select nullif(sum(public._doc_jsnum(x.snapshot->>'total')), 0) from public.change_orders x where x.contract_id = c.id and x.status in ('signed', 'agreed')) end,
    'extDue', case when w->>'role' = 'leader' then null else (select min(nullif(x.snapshot->>'due', '')) from public.change_orders x where x.contract_id = c.id and x.status in ('signed', 'agreed')) end ))
  from (select public._c_for(w, c.data) d) z
$$;

