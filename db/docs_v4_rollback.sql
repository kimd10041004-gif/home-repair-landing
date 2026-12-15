-- 계약·견적 4단계 되돌리기: 정산 함수 두 개를 ptn_merge_v1 모양으로 돌리고, 4단계 함수·표를 지운다.
-- 계약서와 업체를 이은 기록(ptn_doc_jobs)은 지워진다. 일정에 적은 업체 일감·정산서는 그대로.
create or replace function public._ptn_list_do() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'data', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'kind', p.kind, 'kindLabel', public._ptn_kind_label(p.kind), 'name', p.name, 'aliases', p.aliases,
       'bizno', p.bizno, 'rep', p.rep, 'phone', p.phone, 'email', p.email, 'settle', p.settle, 'status', p.status, 'joined_at', p.joined_at, 'test', p.is_test, 'memo', p.memo,
       'created_at', p.created_at,
       'join', (select jsonb_build_object('token', j.token, 'status', j.status, 'signed_at', j.signed_at, 'expires_at', j.expires_at, 'views', j.views,
                 'idv', j.idv is not null, 'biz', j.bizchk->>'status') from public.ptn_joins j where j.partner_id = p.id and j.status <> 'void' order by j.created_at desc limit 1),
       'jobs', (select count(*) from public.events e where e.data ? 'job' and public._ptn_norm(e.data->'job'->>'co') = any(array(select public._ptn_norm(x) from unnest(array[p.name] || p.aliases) x))),
       'jobs_amount', (select coalesce(sum(coalesce((e.data->'job'->>'amount')::numeric, 0)), 0) from public.events e where e.data ? 'job' and public._ptn_norm(e.data->'job'->>'co') = any(array(select public._ptn_norm(x) from unnest(array[p.name] || p.aliases) x))),
       'portal', p.kind in ('jobgiver','client'),
       'users', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'login', u.login, 'name', u.name, 'active', u.active, 'last_login', u.last_login,
          'locked', u.locked_until is not null and u.locked_until > now()) order by u.created_at) from public.partner_users u where u.org_id = p.id), '[]'::jsonb),
       'open_jobs', (select count(*) from public.partner_jobs pj where pj.org_id = p.id and pj.status not in ('done','canceled')),
       'stmts', (select jsonb_build_object('count', count(*), 'waiting', count(*) filter (where s.status = 'sent' and s.due_at >= now()),
          'objected', count(*) filter (where s.status = 'objected'), 'last_month', max(s.month)) from public.ptn_statements s where s.partner_id = p.id and s.status <> 'void'),
       /* 최근 6개월 일정 속 일감(월별 건수·금액·받은 금액) — 월 정산 모아 보기용 */
       'months', coalesce((select jsonb_agg(jsonb_build_object('month', m, 'count', n, 'amount', amt, 'paid', pd, 'base', bs,
            'calc', round(bs * coalesce((p.settle->>'rate')::numeric, 0) / 100), 'rateDiff', rd) order by m desc) from (
          select left(e.data->>'start', 7) m, count(*) n, sum(coalesce((e.data->'job'->>'amount')::numeric, 0)) amt,
            sum(public._ptn_base((e.data->'job'->>'amount')::numeric, e.data->'job'->>'vat', p.settle->>'vat')) bs,
            bool_or(coalesce(nullif(e.data->'job'->>'rate', '')::numeric, (p.settle->>'rate')::numeric) is distinct from (p.settle->>'rate')::numeric and p.settle->>'mode' <> 'unit') rd,
            sum(case when coalesce((e.data->'job'->>'paid')::boolean, false) then coalesce((e.data->'job'->>'amount')::numeric, 0) else 0 end) pd
          from public.events e where e.data ? 'job' and coalesce(e.data->>'start', '') ~ '^\d{4}-\d{2}'
            and left(e.data->>'start', 7) >= to_char((now() at time zone 'Asia/Seoul') - interval '6 months', 'YYYY-MM')
            and public._ptn_norm(e.data->'job'->>'co') = any(array(select public._ptn_norm(x) from unnest(array[p.name] || p.aliases) x))
          group by 1) mm), '[]'::jsonb),
       /* 달마다 가장 최근 정산서 상태 */
       'stmt_months', coalesce((select jsonb_object_agg(s.month, jsonb_build_object('status', s.status, 'due_at', s.due_at, 'deemed', s.status = 'sent' and s.due_at < now(),
          'token', s.token, 'calc', s.snapshot->'totals'->'calc', 'amount', s.snapshot->'totals'->'amount', 'answered_at', s.answered_at,
          'paid', public._ptn_stmt_paid(p.id, s.month)))
          from (select distinct on (month) * from public.ptn_statements where partner_id = p.id and status <> 'void' order by month, created_at desc) s), '{}'::jsonb))
       order by p.is_test, p.kind, p.name) from public.ptn_partners p), '[]'::jsonb),
    'found', coalesce((select jsonb_agg(jsonb_build_object('co', co, 'jobs', n, 'amount', amt) order by amt desc) from (
        select e.data->'job'->>'co' co, count(*) n, sum(coalesce((e.data->'job'->>'amount')::numeric, 0)) amt from public.events e
        where e.data ? 'job' and coalesce(e.data->'job'->>'co', '') <> ''
          and not exists (select 1 from public.ptn_partners p where public._ptn_norm(e.data->'job'->>'co') = any(array(select public._ptn_norm(x) from unnest(array[p.name] || p.aliases) x)))
        group by 1) f), '[]'::jsonb),
    'kinds', jsonb_build_object('jobgiver', public._ptn_default_settle('jobgiver'), 'client', public._ptn_default_settle('client'), 'subcon', public._ptn_default_settle('subcon'), 'referrer', public._ptn_default_settle('referrer')),
    'idv_live', public._ptn_idv_live()) $$;

create or replace function public._ptn_stmt_do(p_by text, p_id text, p_month text, p_lines jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p public.ptn_partners; j public.ptn_joins; lines jsonb; tot jsonb; s jsonb; t text; days int;
begin
  if p_month is null or p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then return jsonb_build_object('error', 'BAD_MONTH'); end if;
  select * into p from public.ptn_partners where id = p_id;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into j from public.ptn_joins where partner_id = p_id and status = 'signed' order by signed_at desc limit 1;
  if not found then return jsonb_build_object('error', 'NOT_JOINED'); end if;
  if p.is_test and jsonb_typeof(p_lines) = 'array' then
    lines := (select coalesce(jsonb_agg(jsonb_build_object('eid', null, 'date', x->>'date', 'title', left(x->>'title', 80), 'amount', (x->>'amount')::numeric,
      'paid', coalesce((x->>'paid')::boolean, false), 'paidAt', x->>'paidAt')), '[]'::jsonb) from jsonb_array_elements(p_lines) x);
  else
    lines := (select coalesce(jsonb_agg(jsonb_build_object('eid', e.id, 'date', e.data->>'start', 'title', left(e.data->>'title', 80),
      'amount', coalesce((e.data->'job'->>'amount')::numeric, 0), 'vat', e.data->'job'->>'vat', 'rate', e.data->'job'->>'rate',
      'paid', coalesce((e.data->'job'->>'paid')::boolean, false), 'paidAt', e.data->'job'->>'paidAt', 'feePaid', coalesce((e.data->'job'->>'feePaid')::boolean, false),
      'base', public._ptn_base((e.data->'job'->>'amount')::numeric, e.data->'job'->>'vat', p.settle->>'vat')) order by e.data->>'start'), '[]'::jsonb)
      from public.events e where e.data ? 'job' and left(e.data->>'start', 7) = p_month
        and public._ptn_norm(e.data->'job'->>'co') = any(array(select public._ptn_norm(x) from unnest(array[p.name] || p.aliases) x)));
  end if;
  if jsonb_array_length(lines) = 0 then return jsonb_build_object('error', 'NO_LINES'); end if;
  /* 줄마다 정산 기준 금액(부가세 기준 맞춤)과 정산 금액. 요율은 서명한 정산 조건을 따른다. */
  lines := (select jsonb_agg(x || jsonb_build_object('base', coalesce((x->>'base')::numeric, (x->>'amount')::numeric),
      'calc', round(coalesce((x->>'base')::numeric, (x->>'amount')::numeric) * coalesce((p.settle->>'rate')::numeric, 0) / 100))) from jsonb_array_elements(lines) x);
  tot := (select jsonb_build_object('count', count(*), 'amount', sum((x->>'amount')::numeric), 'base', sum((x->>'base')::numeric), 'vat', p.settle->>'vat',
      'rate', coalesce((p.settle->>'rate')::numeric, 0), 'mode', p.settle->>'mode',
      'calc', sum((x->>'calc')::numeric),
      'paidAmount', sum(case when (x->>'paid')::boolean then (x->>'amount')::numeric else 0 end))
    from jsonb_array_elements(lines) x);
  days := greatest(3, least(30, coalesce((p.settle->>'objectDays')::int, 7)));
  s := jsonb_build_object('partner', jsonb_build_object('id', p.id, 'name', p.name, 'kind', p.kind, 'kindLabel', public._ptn_kind_label(p.kind), 'bizno', p.bizno, 'rep', p.rep),
    'month', p_month, 'lines', lines, 'totals', tot, 'settle', p.settle, 'objectDays', days,
    'join', jsonb_build_object('doc_hash', j.doc_hash, 'signed_at', j.signed_at, 'terms_ver', j.consents->>'terms_ver'), 'test', p.is_test,
    'issuer', jsonb_build_object('name', '다다워크', 'brand', '다다철거'), 'at', (extract(epoch from now()) * 1000)::bigint);
  update public.ptn_statements set status = 'void' where partner_id = p_id and month = p_month and status = 'sent';
  t := public._ptn_tok();
  insert into public.ptn_statements(token, partner_id, month, snapshot, hash, due_at, is_test) values (t, p_id, p_month, s, public._ptn_hash(s), now() + make_interval(days => days), p.is_test);
  perform public._ptn_log(p_id, 'stmt.make', jsonb_build_object('token8', left(t, 8), 'month', p_month, 'hash', public._ptn_hash(s), 'totals', tot, 'by', p_by));
  return jsonb_build_object('ok', true, 'token', t, 'totals', tot, 'objectDays', days);
end $$;

drop function if exists public.oa_ptn_month_lines(text, text, text, text);
drop function if exists public.oa_ptn_doc_todo(text, text);
drop function if exists public.oa_ptn_doc_jobs(text, text, text);
drop function if exists public.oa_doc_ptn_link_auto(text, text, text, text);
drop function if exists public.oa_doc_ptn_link_save(text, text, text, text);
drop function if exists public.oa_doc_ptn_link(text, text, text);
drop function if exists public._ptn_doc_kind_ok(text);
drop function if exists public._ptn_jobs(public.ptn_partners);
drop function if exists public._doc_cjob_amount(public.contracts);
drop function if exists public._doc_cgot(jsonb);
drop function if exists public._doc_cbase(jsonb);
drop table if exists public.ptn_doc_jobs;
