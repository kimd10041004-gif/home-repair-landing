-- ─────────────────────────────────────────────────────────────────────────
-- 계약·견적 보기 (관리자 화면 '계약' 칸) — 읽기 전용 함수 3개
--
-- 계약서 앱(dada-contract)의 표(contracts·quotes·sign_requests 등)를 새 관리자 화면에서 읽는다.
-- - 쓰기·지우기·서명 요청은 하지 않는다(계약서 앱 그대로).
-- - 누가 무엇을 보는지는 계약서 앱 규칙과 같다: _c_for(사장님 전체 / 실장 원가·인건비 빼고 / 팀장 금액 빼고 내 현장만)
--   + 직원 권한: 계약서 앱에 들어갈 수 있는 사람(현장 보기·계약 보기)이 계약, 견적 보기(quote.view)를 '회사 전체'로 가져야 견적(견적서에는 아직 맡은 사람이 없음).
--   + 손님 연락처 권한(cust.pii)이 없으면 손님 전화·생년월일·사업자번호를 뺀다.
-- - 서명 그림(sigs·sig), 본인확인 원본(idv의 전화·거래번호), 서명 링크 토큰은 돌려주지 않는다.
-- 되돌리기: docs_v1_rollback.sql
-- ─────────────────────────────────────────────────────────────────────────

-- 이 사람이 계약서를 볼 때의 계약서 앱 역할(owner/manager/leader) 또는 null(못 봄)
create or replace function public._doc_who(p_person text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare p public.org_people; r text;
begin
  select * into p from public.org_people where id = p_person and status = 'active';
  if not found then return null; end if;
  if p.is_root then return jsonb_build_object('role', 'owner', 'pii', true); end if;
  -- 계약서 앱과 같은 사람이 같은 범위로 본다: 실장(계약 고치기+손님 연락처 회사 전체) / 팀장(현장·계약 보기 → 내 이름이 작업자에 든 계약만, 금액 없이)
  r := public._org_app_role(p_person);
  if r is null and (public._org_has_any(p_person, 'contract.view', 'dada') or public._org_has_any(p_person, 'contract.edit', 'dada')) then r := 'leader'; end if;
  if r is null then return null; end if;
  return jsonb_build_object('role', r, 'name', coalesce(p.app_staff_name, p.name), 'pii', public._org_has_any(p_person, 'cust.pii', 'dada'));
end $$;

-- 계약서 한 장 요약(목록 줄)
-- 계약서 앱 num(): 숫자·점·빼기만 남겨 숫자로(안 되면 0)
create or replace function public._doc_jsnum(p text) returns numeric
language plpgsql immutable set search_path = public as $$
declare s text := regexp_replace(coalesce(p, ''), '[^0-9.\-]', '', 'g');
begin
  if s ~ '^-?([0-9]+\.?[0-9]*|\.[0-9]+)$' then return s::numeric; end if;
  return 0;
end $$;

-- 계약 합계(계약서 앱 core.js calc와 같은 식): 수량×단가 합 − 할인, 부가세 별도면 10% 더함(반올림)
create or replace function public._doc_ctotal(d jsonb) returns bigint
language plpgsql immutable set search_path = public as $$
declare base numeric := 0; it jsonb;
begin
  for it in select * from jsonb_array_elements(case when jsonb_typeof(d->'items') = 'array' then d->'items' else '[]'::jsonb end) loop
    base := base + public._doc_jsnum(it->>'qty') * public._doc_jsnum(it->>'price');
  end loop;
  base := base - public._doc_jsnum(d->>'discount');
  return round(case when d->>'vat' = 'excl' then base + round(base * 0.1) else base end)::bigint;
end $$;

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

-- 목록: 볼 수 있는 계약서·견적서 요약
create or replace function public.oa_doc_list(p_key text, p_actor text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  w jsonb := public._doc_who(a);
  root boolean := exists(select 1 from public.org_people where id = a and is_root);
  -- 견적서는 아직 맡은 사람이 없어서 '회사 전체' 범위로 견적을 볼 수 있는 사람만(계약서 앱도 실장 이상만 봄)
  canq boolean := root or public._org_rank_at(a, 'quote.view', 'dada', null, null) >= 4 or public._org_rank_at(a, 'quote.edit', 'dada', null, null) >= 4;
  -- '맡은 것만' 견적 권한(상담 직원): 내가 쓴 견적서(data.by)만
  qown boolean := public._org_has_any(a, 'quote.view', 'dada') or public._org_has_any(a, 'quote.edit', 'dada');
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return jsonb_build_object('ok', true, 'role', w->>'role', 'canContract', w is not null, 'canQuote', canq or qown, 'quoteOwn', not canq and qown,
    'contracts', case when w is null then '[]'::jsonb else coalesce((select jsonb_agg(public._doc_csum(w, c) order by c.updated_at desc)
        from public.contracts c where public._mine(w, c.data)), '[]'::jsonb) end,
    'quotes', case when not (canq or qown) then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', q.id, 'no', q.data->'no', 'title', q.data->'title', 'customer', q.data->'customer', 'site', q.data->'site', 'siteType', q.data->'siteType',
        'total', q.data->'total', 'vatLabel', q.data->'vatLabel', 'date', q.data->'date', 'updated', coalesce(q.data->'updatedAt', to_jsonb(public._ms(q.updated_at))),
        'approved', (q.data->'quote' ? 'approval'), 'sample', q.data->'quote'->'sample')) order by q.updated_at desc)
        from (select * from public.quotes where canq or coalesce(data->>'by', '') = a order by updated_at desc limit 300) q), '[]'::jsonb) end);
end $$;

-- 계약서 한 장 자세히(+ 서명 요청·본인인증 기록·변경 계약·완료 확인·서류·현장 진입 정보·진행 공유·첨부 사진)
create or replace function public.oa_doc_contract(p_key text, p_actor text, p_id text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  w jsonb := public._doc_who(a);
  c public.contracts; d jsonb; lead boolean; owner boolean;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if w is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into c from public.contracts where id = p_id;
  if not found or not public._mine(w, c.data) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  lead := w->>'role' = 'leader'; owner := w->>'role' = 'owner';
  d := public._c_for(w, c.data) - 'sigs' - 'hash' - 'idv';
  -- 본인인증은 했는지·시험 인증인지만
  if jsonb_typeof(c.data->'idv') = 'object' and not lead then d := d || jsonb_build_object('idv', jsonb_strip_nulls(jsonb_build_object('at', c.data->'idv'->'at', 'test', c.data->'idv'->'test'))); end if;
  -- 완료 확인의 서명 그림은 빼고 나머지만
  if jsonb_typeof(d->'done') = 'object' then d := jsonb_set(d, '{done}', (d->'done') - 'sig' - 'ssig'); end if;
  -- 손님 연락처 권한이 없으면 전화·생년월일·사업자번호 빼기
  if not coalesce((w->>'pii')::boolean, false) then
    d := jsonb_set(d, '{client}', coalesce(d->'client', '{}'::jsonb) - 'phone' - 'birth' - 'bizno');
    if jsonb_typeof(d->'fill') = 'object' then d := jsonb_set(d, '{fill}', (d->'fill') - 'phone' - 'birth'); end if;
  end if;
  return jsonb_build_object('ok', true, 'role', w->>'role', 'status', c.status, 'updated', public._ms(c.updated_at), 'data', d,
    'requests', coalesce((select jsonb_agg(jsonb_build_object('status', s.status, 'viewed', public._ms(s.viewed_at), 'signed', public._ms(s.signed_at),
        'created', public._ms(s.created_at), 'expires', public._ms(s.expires_at), 'signer', case when lead then null else s.signer end) order by s.created_at desc)
      from public.sign_requests s where s.contract_id = c.id), '[]'::jsonb),
    'idvLog', case when lead then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('at', public._ms(x.at), 'result', x.result, 'src', x.src, 'test', x.test,
        'party', x.party, 'seen', x.seen_at is not null, 'cur', coalesce(s.status, '') <> 'void') order by x.at desc, x.id desc)
      from (select * from public.idv_attempts where contract_id = c.id order by at desc, id desc limit 100) x left join public.sign_requests s on s.token = x.token), '[]'::jsonb) end,
    'changes', case when lead then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'no', x.no, 'status', x.status, 'signer', x.signer, 'by', x.by,
        'signed', public._ms(x.signed_at), 'viewed', public._ms(x.viewed_at), 'created', public._ms(x.created_at), 'expires', public._ms(x.expires_at),
        'snap', coalesce(x.snapshot, '{}'::jsonb) - 'sig' - 'sigs' - 'client_sig') order by x.no)
      from public.change_orders x where x.contract_id = c.id and x.status <> 'void'), '[]'::jsonb) end,
    'doneSigns', coalesce((select jsonb_agg(jsonb_build_object('status', x.status, 'signer', x.signer, 'signed', public._ms(x.signed_at), 'viewed', public._ms(x.viewed_at),
        'created', public._ms(x.created_at), 'expires', public._ms(x.expires_at)) order by x.created_at desc)
      from public.done_signs x where x.contract_id = c.id and x.status <> 'void'), '[]'::jsonb),
    'papers', case when not owner then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('kind', x.kind, 'status', x.status, 'signer', x.signer,
        'signed', public._ms(x.signed_at), 'viewed', public._ms(x.viewed_at), 'created', public._ms(x.created_at), 'applied', x.applied) order by x.created_at desc)
      from public.papers x where x.cid = c.id and x.status <> 'void'), '[]'::jsonb) end,
    'access', (select jsonb_build_object('status', x.status, 'created', public._ms(x.created_at), 'filled', public._ms(x.filled_at), 'purge', public._ms(x.purge_at),
        'deleted', public._ms(x.deleted_at), 'reason', x.del_reason)
      from public.site_access x where x.contract_id = c.id order by x.created_at desc limit 1),
    'progress', jsonb_build_object(
      'link', (select jsonb_build_object('views', l.views, 'lastView', public._ms(l.last_view), 'created', public._ms(l.created_at))
               from public.progress_links l where l.contract_id = c.id and l.revoked_at is null order by l.created_at desc limit 1),
      'posts', (select count(*) from public.progress_posts p where p.contract_id = c.id and p.deleted_at is null)),
    'files', coalesce((select jsonb_agg(jsonb_build_object('kind', x.kind, 'name', x.name, 'size', x.size, 'created', public._ms(x.created)) order by x.created)
      from public.docs x where x.ot = 'c' and x.oid = c.id and x.done is not false), '[]'::jsonb));
end $$;

-- 견적서 한 장 자세히(대표 승인 서명 그림은 빼고 승인 시각만)
create or replace function public.oa_doc_quote(p_key text, p_actor text, p_id text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  root boolean := exists(select 1 from public.org_people where id = a and is_root);
  q public.quotes; d jsonb;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into q from public.quotes where id = p_id;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  -- 회사 전체 견적 권한, 또는 '맡은 것만' 권한이면 내가 쓴 견적서(data.by)만
  if not (root or public._org_rank_at(a, 'quote.view', 'dada', null, null) >= 4 or public._org_rank_at(a, 'quote.edit', 'dada', null, null) >= 4
          or ((public._org_has_any(a, 'quote.view', 'dada') or public._org_has_any(a, 'quote.edit', 'dada')) and coalesce(q.data->>'by', '') = a)) then
    return jsonb_build_object('error', 'NOT_FOUND'); end if;
  d := q.data;
  -- 손님 연락처 권한이 없으면 전화·이메일·사업자번호 빼기
  if not root and not public._org_has_any(a, 'cust.pii', 'dada') and jsonb_typeof(d->'quote') = 'object' then
    d := jsonb_set(d, '{quote}', (d->'quote') - 'phone' - 'custEmail' - 'custRegno');
  end if;
  if jsonb_typeof(d->'quote'->'approval') = 'object' then
    d := jsonb_set(d, '{quote,approval}', jsonb_build_object('at', d->'quote'->'approval'->'at'));
  end if;
  return jsonb_build_object('ok', true, 'updated', public._ms(q.updated_at), 'data', d);
end $$;

revoke execute on function public._doc_who(text), public._doc_jsnum(text), public._doc_ctotal(jsonb), public._doc_csum(jsonb, public.contracts) from public, anon, authenticated;
revoke execute on function public.oa_doc_list(text, text), public.oa_doc_contract(text, text, text), public.oa_doc_quote(text, text, text) from public;
grant execute on function public.oa_doc_list(text, text), public.oa_doc_contract(text, text, text), public.oa_doc_quote(text, text, text) to anon, authenticated;
