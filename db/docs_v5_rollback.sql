-- docs_v5.sql 되돌리기: 목록 한 줄(_doc_csum)을 docs_v1 모양으로 되돌린다(자료는 그대로)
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
    'done', (d ? 'done') ))
  from (select public._c_for(w, c.data) d) z
$$;

