-- ─────────────────────────────────────────────────────────────────────────
-- 계약·견적 4단계: 업체에서 받은 일을 계약서와 이어 정산까지 (관리자 화면 계약서 '업체 일감', 업체 월 정산)
--
-- 지금까지는 업체가 맡긴 일이 정산에 들어가려면 계약서 앱 일정에 '다른 업체에서 수수료 내고 받은 일'을
-- 따로 적어야 했다(events.data.job). 이제 계약서 하나를 업체 하나와 이으면, 서명 끝난 계약서가
-- 그 업체 월 정산(정산서·업체 화면 월별 일감)에 함께 들어간다.
--
-- - 일정에 적은 업체 일감(events.data.job)은 그대로 정산에 들어간다(기능·데이터 그대로).
-- - 계약서 내용(contracts.data)은 바꾸지 않는다. 잇기는 새 표 ptn_doc_jobs 한 곳에만 적는다
--   (서명 확인코드·계약서 앱 화면에 영향 없음).
-- - 계약서 줄 금액: 공급가액(수량×단가 합 − 할인) + 손님이 서명·합의한 추가 공사. 계약서가 '부가세 포함 단가'면 포함 금액 그대로 '포함'으로 둔다.
--   정산 기준 금액은 지금처럼 업체 정산 조건(부가세 별도·포함)에 맞춰 _ptn_base로 맞춘다.
-- - 잇기·바꾸기: 업체를 고칠 수 있는 사람(ptn.edit, 다다철거 회사 전체).
--   견적서에서 업체를 고르고 그 견적서로 계약서를 만들면, 계약서를 만든 사람이 그 업체로 자동으로 잇는다.
-- 되돌리기: docs_v4_rollback.sql (ptn_merge_v1의 정산 함수로 돌아가고 표를 지운다)
-- ─────────────────────────────────────────────────────────────────────────

create table if not exists public.ptn_doc_jobs (
  contract_id text primary key references public.contracts(id) on delete cascade,
  partner_id text not null references public.ptn_partners(id) on delete cascade,
  quote_id text,
  linked_by text,
  linked_at timestamptz not null default now()
);
create index if not exists ptn_doc_jobs_partner on public.ptn_doc_jobs(partner_id);
alter table public.ptn_doc_jobs enable row level security;
revoke all on public.ptn_doc_jobs from public, anon, authenticated;

-- 계약 공급가액: 수량×단가 합 − 할인 (계약서 앱 calc의 부가세 붙이기 전 값)
create or replace function public._doc_cbase(d jsonb) returns numeric
language plpgsql immutable set search_path = public as $$
declare base numeric := 0; it jsonb;
begin
  for it in select * from jsonb_array_elements(case when jsonb_typeof(d->'items') = 'array' then d->'items' else '[]'::jsonb end) loop
    base := base + public._doc_jsnum(it->>'qty') * public._doc_jsnum(it->>'price');
  end loop;
  return round(base - public._doc_jsnum(d->>'discount'));
end $$;

-- 계약서에 받은 돈 합계(계약서 앱 payments)
create or replace function public._doc_cgot(d jsonb) returns numeric
language sql immutable set search_path = public as $$
  select coalesce(sum(public._doc_jsnum(x->>'amount')), 0)
  from jsonb_array_elements(case when jsonb_typeof(d->'payments') = 'array' then d->'payments' else '[]'::jsonb end) x $$;

-- 계약서 일감 금액: 공급가액 + 손님이 서명했거나 합의한 추가 공사(변경 계약). 부가세 포함 계약이면 추가 공사도 포함 금액으로 더한다
create or replace function public._doc_cjob_amount(c public.contracts) returns numeric
language sql stable security definer set search_path = public as $$
  select public._doc_cbase(c.data) + coalesce((select sum(public._doc_jsnum(x.snapshot->>(case when c.data->>'vat' = 'incl' then 'total' else 'supply' end)))
    from public.change_orders x where x.contract_id = c.id and x.status in ('signed', 'agreed')), 0) $$;

-- 업체 하나의 모든 일감: 일정에 적은 업체 일감 + 이 업체와 이은 서명 끝난 계약서
create or replace function public._ptn_jobs(p public.ptn_partners)
returns table(eid text, cid text, src text, start text, title text, amount numeric, vat text, rate text, paid boolean, paid_at text, fee_paid boolean)
language sql stable security definer set search_path = public as $$
  select e.id, null::text, 'event'::text, e.data->>'start', left(e.data->>'title', 80), coalesce((e.data->'job'->>'amount')::numeric, 0),
    e.data->'job'->>'vat', e.data->'job'->>'rate', coalesce((e.data->'job'->>'paid')::boolean, false), e.data->'job'->>'paidAt',
    coalesce((e.data->'job'->>'feePaid')::boolean, false)
  from public.events e
  where e.data ? 'job' and public._ptn_norm(e.data->'job'->>'co') = any(array(select public._ptn_norm(x) from unnest(array[p.name] || p.aliases) x))
  union all
  select null::text, c.id, 'contract'::text, coalesce(nullif(c.data->'work'->>'start', ''), c.data->>'date'),
    left(coalesce(nullif(c.data->'work'->>'name', ''), nullif(c.data->>'title', ''), nullif(c.data->'site'->>'addr', ''), c.data->>'no', ''), 80),
    public._doc_cjob_amount(c), case when c.data->>'vat' = 'incl' then 'incl' else 'excl' end, null::text,
    public._doc_ctotal(c.data) > 0 and public._doc_cgot(c.data) >= public._doc_ctotal(c.data), null::text, false
  from public.ptn_doc_jobs j join public.contracts c on c.id = j.contract_id
  where j.partner_id = p.id and c.status = 'signed' $$;

-- 업체 명부(ptn_merge_v1과 같은 모양). 일감 건수·금액·월별 모아 보기에 계약서 일감을 더하고, 달마다 계약서 몇 건인지(contracts)를 더한다
create or replace function public._ptn_list_do() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'data', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'kind', p.kind, 'kindLabel', public._ptn_kind_label(p.kind), 'name', p.name, 'aliases', p.aliases,
       'bizno', p.bizno, 'rep', p.rep, 'phone', p.phone, 'email', p.email, 'settle', p.settle, 'status', p.status, 'joined_at', p.joined_at, 'test', p.is_test, 'memo', p.memo,
       'created_at', p.created_at,
       'join', (select jsonb_build_object('token', j.token, 'status', j.status, 'signed_at', j.signed_at, 'expires_at', j.expires_at, 'views', j.views,
                 'idv', j.idv is not null, 'biz', j.bizchk->>'status') from public.ptn_joins j where j.partner_id = p.id and j.status <> 'void' order by j.created_at desc limit 1),
       'jobs', (select count(*) from public._ptn_jobs(p) x),
       'jobs_amount', (select coalesce(sum(x.amount), 0) from public._ptn_jobs(p) x),
       'doc_jobs', (select count(*) from public.ptn_doc_jobs d where d.partner_id = p.id),
       'portal', p.kind in ('jobgiver','client'),
       'users', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'login', u.login, 'name', u.name, 'active', u.active, 'last_login', u.last_login,
          'locked', u.locked_until is not null and u.locked_until > now()) order by u.created_at) from public.partner_users u where u.org_id = p.id), '[]'::jsonb),
       'open_jobs', (select count(*) from public.partner_jobs pj where pj.org_id = p.id and pj.status not in ('done','canceled')),
       'stmts', (select jsonb_build_object('count', count(*), 'waiting', count(*) filter (where s.status = 'sent' and s.due_at >= now()),
          'objected', count(*) filter (where s.status = 'objected'), 'last_month', max(s.month)) from public.ptn_statements s where s.partner_id = p.id and s.status <> 'void'),
       /* 최근 6개월 일감(일정 + 계약서, 월별 건수·금액·받은 금액) — 월 정산 모아 보기용 */
       'months', coalesce((select jsonb_agg(jsonb_build_object('month', m, 'count', n, 'contracts', nc, 'amount', amt, 'paid', pd, 'base', bs,
            'calc', round(bs * coalesce((p.settle->>'rate')::numeric, 0) / 100), 'rateDiff', rd) order by m desc) from (
          select left(x.start, 7) m, count(*) n, count(*) filter (where x.src = 'contract') nc, sum(x.amount) amt,
            sum(public._ptn_base(x.amount, x.vat, p.settle->>'vat')) bs,
            bool_or(coalesce(nullif(x.rate, '')::numeric, (p.settle->>'rate')::numeric) is distinct from (p.settle->>'rate')::numeric and p.settle->>'mode' <> 'unit') rd,
            sum(case when x.paid then x.amount else 0 end) pd
          from public._ptn_jobs(p) x where coalesce(x.start, '') ~ '^\d{4}-\d{2}'
            and left(x.start, 7) >= to_char((now() at time zone 'Asia/Seoul') - interval '6 months', 'YYYY-MM')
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

-- 월 정산서 만들기(ptn_merge_v1과 같은 순서·같은 모양). 줄을 일정 + 계약서 일감에서 모으고, 줄마다 어디서 왔는지(src, 계약서면 cid)를 적는다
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
    lines := (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('eid', x.eid, 'cid', x.cid, 'src', x.src)) || jsonb_build_object('eid', x.eid,
      'date', x.start, 'title', x.title, 'amount', x.amount, 'vat', x.vat, 'rate', x.rate,
      'paid', x.paid, 'paidAt', x.paid_at, 'feePaid', x.fee_paid,
      'base', public._ptn_base(x.amount, x.vat, p.settle->>'vat')) order by x.start, x.src, coalesce(x.eid, x.cid)), '[]'::jsonb)
      from public._ptn_jobs(p) x where left(x.start, 7) = p_month);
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

-- 계약서와 이을 수 있는 업체 종류: 일감 주는 업체·직접 신청 고객사·소개처 (외주 협력업체는 다다가 맡기는 쪽이라 뺀다)
create or replace function public._ptn_doc_kind_ok(k text) returns boolean
language sql immutable as $$ select k in ('jobgiver', 'client', 'referrer') $$;

-- 계약서 하나의 업체 일감 보기: 이은 업체, 견적서에서 고른 업체(제안), 고를 수 있는 업체, 그 달 정산 상태
create or replace function public.oa_doc_ptn_link(p_key text, p_actor text, p_cid text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); w jsonb := public._doc_who(a);
  c public.contracts; l public.ptn_doc_jobs; p public.ptn_partners; sug jsonb; m text; canedit boolean; st jsonb; evn int := 0;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into c from public.contracts where id = p_cid;
  if not found or not public._mine(w, c.data) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if not (coalesce(w->>'role', '') in ('owner', 'manager') or public._org_can(a, 'ptn.view', 'dada', null, null, null)) then
    return jsonb_build_object('ok', true, 'hidden', true); end if;
  canedit := public._org_can(a, 'ptn.edit', 'dada', null, null, null);
  m := left(coalesce(nullif(c.data->'work'->>'start', ''), c.data->>'date', ''), 7);
  select * into l from public.ptn_doc_jobs where contract_id = p_cid;
  if found then
    select * into p from public.ptn_partners where id = l.partner_id;
    st := (select jsonb_build_object('status', s.status, 'deemed', s.status = 'sent' and s.due_at < now()) from public.ptn_statements s
            where s.partner_id = p.id and s.month = m and s.status <> 'void' order by s.created_at desc limit 1);
    -- 같은 달 일정에도 이 업체 일감이 적혀 있으면 두 번 들어갈 수 있으니 알려 준다
    select count(*) into evn from public.events e where e.data ? 'job' and left(e.data->>'start', 7) = m
      and public._ptn_norm(e.data->'job'->>'co') = any(array(select public._ptn_norm(x) from unnest(array[p.name] || p.aliases) x));
  end if;
  -- 견적서에서 고른 업체(이 계약서를 만든 견적서 번호로 찾음)
  sug := (select jsonb_build_object('id', pp.id, 'name', pp.name, 'quoteNo', q.data->>'no')
            from public.quotes q join public.ptn_partners pp on pp.id = q.data->'quote'->'partner'->>'id'
           where coalesce(c.data->>'quoteNo', '') <> '' and q.data->>'no' = c.data->>'quoteNo' and public._ptn_doc_kind_ok(pp.kind)
           order by q.updated_at desc limit 1);
  return jsonb_build_object('ok', true,
    'link', case when l.contract_id is null then null else jsonb_build_object('partnerId', p.id, 'name', p.name, 'kind', p.kind, 'kindLabel', public._ptn_kind_label(p.kind),
      'mode', p.settle->>'mode', 'rate', p.settle->'rate', 'vat', p.settle->>'vat', 'at', l.linked_at, 'by', (select name from public.org_people where id = l.linked_by),
      'stopped', p.status = 'stopped', 'test', p.is_test) end,
    'suggest', sug, 'month', nullif(m, ''), 'signed', c.status = 'signed',
    'base', public._doc_cjob_amount(c), 'vat', c.data->>'vat',
    'stmt', st, 'sameMonthEvents', evn, 'canEdit', canedit,
    'options', case when canedit then coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'kind', x.kind, 'kindLabel', public._ptn_kind_label(x.kind)) order by x.kind, x.name)
       from public.ptn_partners x where public._ptn_doc_kind_ok(x.kind) and x.status <> 'stopped' and not x.is_test), '[]'::jsonb) else '[]'::jsonb end);
end $$;

-- 계약서를 업체와 잇기·바꾸기·풀기(업체 고칠 권한). p_partner가 비면 푼다
create or replace function public.oa_doc_ptn_link_save(p_key text, p_actor text, p_cid text, p_partner text) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); w jsonb := public._doc_who(a);
  c public.contracts; p public.ptn_partners; old text;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not public._org_can(a, 'ptn.edit', 'dada', null, null, null) then return jsonb_build_object('error', 'NO_PERM'); end if;
  select * into c from public.contracts where id = p_cid;
  if not found or not public._mine(w, c.data) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select partner_id into old from public.ptn_doc_jobs where contract_id = p_cid;
  if coalesce(p_partner, '') = '' then
    delete from public.ptn_doc_jobs where contract_id = p_cid;
  else
    select * into p from public.ptn_partners where id = p_partner;
    if not found or not public._ptn_doc_kind_ok(p.kind) or p.is_test then return jsonb_build_object('error', 'BAD_PARTNER'); end if;
    if p.status = 'stopped' and old is distinct from p.id then return jsonb_build_object('error', 'STOPPED'); end if;
    insert into public.ptn_doc_jobs(contract_id, partner_id, linked_by, linked_at) values (p_cid, p.id, a, now())
      on conflict (contract_id) do update set partner_id = excluded.partner_id, linked_by = excluded.linked_by, linked_at = now();
  end if;
  perform public._org_log(a, 'dada', 'ptn.doclink', 'contract', p_cid, jsonb_strip_nulls(jsonb_build_object('no', c.data->'no', 'partner', nullif(p_partner, ''), 'before', old)));
  if old is not null then perform public._ptn_log(old, 'doc.unlink', jsonb_build_object('contract', p_cid, 'no', c.data->>'no', 'by', a)); end if;
  if coalesce(p_partner, '') <> '' then perform public._ptn_log(p.id, 'doc.link', jsonb_build_object('contract', p_cid, 'no', c.data->>'no', 'by', a)); end if;
  return jsonb_build_object('ok', true);
end $$;

-- 견적서로 새 계약서를 만든 직후: 견적서에서 고른 업체로 잇는다(계약서를 만든 사람 권한, 아직 이은 업체가 없을 때만)
create or replace function public.oa_doc_ptn_link_auto(p_key text, p_actor text, p_cid text, p_qid text) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); w jsonb := public._doc_who(a);
  c public.contracts; q public.quotes; p public.ptn_partners;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if coalesce(w->>'role', '') not in ('owner', 'manager') then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into c from public.contracts where id = p_cid;
  if not found or not public._mine(w, c.data) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if exists(select 1 from public.ptn_doc_jobs where contract_id = p_cid) then return jsonb_build_object('ok', true, 'linked', false); end if;
  select * into q from public.quotes where id = p_qid;
  -- 그 견적서로 만든 계약서인지(번호가 같아야) 보고, 견적서에서 고른 업체만
  if not found or coalesce(c.data->>'quoteNo', '') = '' or q.data->>'no' is distinct from c.data->>'quoteNo' then return jsonb_build_object('ok', true, 'linked', false); end if;
  select * into p from public.ptn_partners where id = q.data->'quote'->'partner'->>'id';
  if not found or not public._ptn_doc_kind_ok(p.kind) or p.is_test or p.status = 'stopped' then return jsonb_build_object('ok', true, 'linked', false); end if;
  insert into public.ptn_doc_jobs(contract_id, partner_id, quote_id, linked_by, linked_at) values (p_cid, p.id, q.id, a, now());
  perform public._org_log(a, 'dada', 'ptn.doclink', 'contract', p_cid, jsonb_build_object('no', c.data->'no', 'partner', p.id, 'from', 'quote'));
  perform public._ptn_log(p.id, 'doc.link', jsonb_build_object('contract', p_cid, 'no', c.data->>'no', 'by', a, 'from', 'quote'));
  return jsonb_build_object('ok', true, 'linked', true, 'partner', jsonb_build_object('id', p.id, 'name', p.name));
end $$;

-- 업체 상세에서: 이 업체와 이은 계약서(최근 50건) — 번호·공사명·달·상태·공급가액
create or replace function public.oa_ptn_doc_jobs(p_key text, p_actor text, p_partner text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root));
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not public._org_can(a, 'ptn.view', 'dada', null, null, null) then return jsonb_build_object('error', 'NO_PERM'); end if;
  return jsonb_build_object('ok', true, 'items', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'no', c.data->>'no',
      'title', left(coalesce(nullif(c.data->'work'->>'name', ''), nullif(c.data->>'title', ''), c.data->'site'->>'addr', ''), 60),
      'month', left(coalesce(nullif(c.data->'work'->>'start', ''), c.data->>'date', ''), 7), 'status', c.status, 'base', public._doc_cjob_amount(c),
      'fromQuote', j.quote_id is not null) order by j.linked_at desc)
    from (select * from public.ptn_doc_jobs where partner_id = p_partner order by linked_at desc limit 50) j join public.contracts c on c.id = j.contract_id), '[]'::jsonb));
end $$;

-- '오늘' 화면 업체 할 일(업체 고칠 권한): 놓치기 쉬운 두 가지
--  1) link: 서명 끝난 계약서인데, 만든 견적서에서 업체를 골랐고 아직 업체와 안 이은 것 → 이으면 그 달 정산에 들어감
--  2) dup : 업체와 이은 서명 계약서가 있는 달에, 같은 업체 일감이 계약서 앱 일정에도 적혀 있는 것 → 두 번 셀 수 있음
create or replace function public.oa_ptn_doc_todo(p_key text, p_actor text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root));
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not public._org_can(a, 'ptn.edit', 'dada', null, null, null) then return jsonb_build_object('ok', true, 'items', '[]'::jsonb); end if;
  return jsonb_build_object('ok', true, 'items', coalesce((select jsonb_agg(x) from (
    (select jsonb_build_object('kind', 'link', 'cid', c.id, 'no', c.data->>'no',
        'title', left(coalesce(nullif(c.data->'work'->>'name', ''), nullif(c.data->>'title', ''), c.data->'site'->>'addr', ''), 60),
        'partnerId', pp.id, 'name', pp.name, 'month', left(coalesce(nullif(c.data->'work'->>'start', ''), c.data->>'date', ''), 7)) as x
       from public.contracts c
       join lateral (select q.data from public.quotes q where coalesce(c.data->>'quoteNo', '') <> '' and q.data->>'no' = c.data->>'quoteNo' order by q.updated_at desc limit 1) q on true
       join public.ptn_partners pp on pp.id = q.data->'quote'->'partner'->>'id'
      where c.status = 'signed' and public._ptn_doc_kind_ok(pp.kind) and pp.status <> 'stopped' and not pp.is_test
        and not exists (select 1 from public.ptn_doc_jobs j where j.contract_id = c.id)
      order by c.updated_at desc limit 10)
    union all
    (select jsonb_build_object('kind', 'dup', 'partnerId', p.id, 'name', p.name, 'month', m.month, 'contracts', m.n,
        'cid', m.cid, 'events', (select count(*) from public.events e where e.data ? 'job' and left(e.data->>'start', 7) = m.month
          and public._ptn_norm(e.data->'job'->>'co') = any(array(select public._ptn_norm(y) from unnest(array[p.name] || p.aliases) y))))
       from (select j.partner_id, left(coalesce(nullif(c.data->'work'->>'start', ''), c.data->>'date', ''), 7) as month, count(*) as n, min(c.id) as cid
               from public.ptn_doc_jobs j join public.contracts c on c.id = j.contract_id where c.status = 'signed' group by 1, 2) m
       join public.ptn_partners p on p.id = m.partner_id
      where p.status <> 'stopped' and not p.is_test and m.month <> ''
        and not exists (select 1 from public.ptn_statements s where s.partner_id = p.id and s.month = m.month and s.status <> 'void')
        and exists (select 1 from public.events e where e.data ? 'job' and left(e.data->>'start', 7) = m.month
          and public._ptn_norm(e.data->'job'->>'co') = any(array(select public._ptn_norm(y) from unnest(array[p.name] || p.aliases) y)))
      order by m.month desc limit 10)
  ) t), '[]'::jsonb));
end $$;

-- 업체 월 정산 '이 달 일감': 정산에 들어가는 줄을 어디서 왔는지(계약서·일정)와 함께. 계약서와 일정이 같은 날이거나 금액이 같으면 '같은 일일 수 있음'
create or replace function public.oa_ptn_month_lines(p_key text, p_actor text, p_partner text, p_month text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); p public.ptn_partners;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not public._org_can(a, 'ptn.view', 'dada', null, null, null) then return jsonb_build_object('error', 'NO_PERM'); end if;
  if coalesce(p_month, '') !~ '^\d{4}-\d{2}$' then return jsonb_build_object('error', 'BAD_MONTH'); end if;
  select * into p from public.ptn_partners where id = p_partner;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true, 'items', coalesce((
    with j as (select * from public._ptn_jobs(p) where left(start, 7) = p_month)
    select jsonb_agg(jsonb_build_object('src', j.src, 'cid', j.cid, 'date', left(j.start, 10), 'title', j.title, 'amount', j.amount, 'vat', j.vat,
        'paid', j.paid, 'maybeSame', exists(select 1 from j k where k.src <> j.src and (left(k.start, 10) = left(j.start, 10) or k.amount = j.amount))) order by j.start, j.src)
      from j), '[]'::jsonb));
end $$;

revoke execute on function public._doc_cbase(jsonb), public._doc_cgot(jsonb), public._doc_cjob_amount(public.contracts), public._ptn_jobs(public.ptn_partners), public._ptn_doc_kind_ok(text),
  public._ptn_list_do(), public._ptn_stmt_do(text, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.oa_doc_ptn_link(text, text, text), public.oa_doc_ptn_link_save(text, text, text, text),
  public.oa_doc_ptn_link_auto(text, text, text, text), public.oa_ptn_doc_jobs(text, text, text), public.oa_ptn_doc_todo(text, text), public.oa_ptn_month_lines(text, text, text, text) from public;
grant execute on function public.oa_doc_ptn_link(text, text, text), public.oa_doc_ptn_link_save(text, text, text, text),
  public.oa_doc_ptn_link_auto(text, text, text, text), public.oa_ptn_doc_jobs(text, text, text), public.oa_ptn_doc_todo(text, text), public.oa_ptn_month_lines(text, text, text, text) to anon, authenticated;
