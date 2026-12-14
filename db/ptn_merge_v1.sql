-- 업체 관리 합치기 1단계 (안 A, 2026-12-13)
-- 업체 명부를 ptn_partners 하나로 모은다. 홈페이지 업체 로그인(partner_users·partner_jobs)이
-- partner_orgs 대신 ptn_partners를 가리키고, 홈페이지 관리 화면(pa_*)이 ptn_partners를 직접 다룬다.
-- 업체용 사이트(dada-partner)의 op_ptn_* 는 같은 내부 함수를 부르도록 바꿔 결과가 같다.
--
-- 안전장치
-- - partner_orgs·partner_users·partner_jobs가 비어 있을 때만 진행한다(옮길 데이터 없음). 비어 있지 않으면 멈춘다.
-- - ptn_partners·ptn_joins·ptn_statements·ptn_log의 기존 행은 바꾸지 않는다.
-- - partner_orgs 표는 지우지 않고 남긴다(되돌리기용). 되돌리기: ptn_merge_v1_rollback.sql

do $$ begin
  if exists (select 1 from public.partner_orgs) or exists (select 1 from public.partner_users) or exists (select 1 from public.partner_jobs) then
    raise exception 'partner_orgs/partner_users/partner_jobs에 데이터가 있어 합치기를 멈춥니다';
  end if;
end $$;

-- ── 1. 업체 계정·업체 요청 현장이 ptn_partners를 가리키게 ────────────────────────
alter table public.partner_users drop constraint if exists partner_users_org_id_fkey;
alter table public.partner_users add constraint partner_users_org_id_fkey foreign key (org_id) references public.ptn_partners(id);
alter table public.partner_jobs drop constraint if exists partner_jobs_org_id_fkey;
alter table public.partner_jobs add constraint partner_jobs_org_id_fkey foreign key (org_id) references public.ptn_partners(id);
comment on table public.partner_orgs is '사용 안 함: 2026-12-13 업체 명부를 ptn_partners로 합침 (되돌리기용으로 남김)';

-- ── 2. 도우미 ─────────────────────────────────────────────────────────────
-- 업체 화면(현장 요청)을 쓸 수 있는 종류: 일감 주는 업체, 직접 신청 고객사. 중지된 업체는 못 씀.
create or replace function public._ptn_portal(p public.ptn_partners) returns boolean
language sql immutable set search_path = public as $$
  select p.id is not null and p.kind in ('jobgiver','client') and p.status <> 'stopped' $$;

-- 업체 화면에 보여 줄 할인율: 정산 방식이 '할인'일 때만 요율, 아니면 0
create or replace function public._ptn_discount(p_settle jsonb) returns int
language sql immutable set search_path = public as $$
  select case when p_settle->>'mode' = 'discount' and coalesce(p_settle->>'rate', '') ~ '^\d{1,2}(\.\d+)?$'
    then least(30, greatest(0, round((p_settle->>'rate')::numeric)))::int else 0 end $$;

-- ── 3. 업체 로그인: ptn_partners 기준 ──────────────────────────────────────────
create or replace function public._pwho(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare h text; s public.partner_sessions; u public.partner_users; o public.ptn_partners;
begin
  if p_token is null or p_token not like 'P.%' then return jsonb_build_object('err', 'BAD_SESSION'); end if;
  h := encode(extensions.digest(p_token, 'sha256'), 'hex');
  select * into s from public.partner_sessions where token_hash = h;
  if not found or s.expires_at < now() then return jsonb_build_object('err', 'BAD_SESSION'); end if;
  select * into u from public.partner_users where id = s.uid;
  select * into o from public.ptn_partners where id = u.org_id;
  if not u.active or not public._ptn_portal(o) then
    delete from public.partner_sessions where token_hash = h;
    return jsonb_build_object('err', 'BAD_SESSION');
  end if;
  if s.last_used < now() - interval '10 minutes' then
    update public.partner_sessions set last_used = now(), expires_at = now() + interval '30 days' where token_hash = h;
  end if;
  return jsonb_build_object('uid', u.id, 'name', u.name, 'login', u.login,
    'org_id', o.id, 'org_name', o.name, 'discount_pct', public._ptn_discount(o.settle), 'is_test', o.is_test,
    'kind', o.kind, 'kind_label', public._ptn_kind_label(o.kind), 'joined', o.status = 'active');
end $$;

create or replace function public.partner_signin(p_login text, p_pass text, p_device text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare lg text := lower(btrim(coalesce(p_login, ''))); u public.partner_users; o public.ptn_partners; tok text;
begin
  select * into u from public.partner_users where login = lg for update;
  if not found or not u.active then perform pg_sleep(0.4); return jsonb_build_object('error', 'BAD_PASS'); end if;
  if u.locked_until is not null and u.locked_until > now() then return jsonb_build_object('error', 'LOCKED'); end if;
  if extensions.crypt(coalesce(p_pass, ''), u.pass_hash) <> u.pass_hash then
    if u.fail_count + 1 >= 10 then update public.partner_users set fail_count = 0, locked_until = now() + interval '15 minutes' where id = u.id;
    else update public.partner_users set fail_count = fail_count + 1 where id = u.id; end if;
    return jsonb_build_object('error', 'BAD_PASS');
  end if;
  select * into o from public.ptn_partners where id = u.org_id;
  if not public._ptn_portal(o) then return jsonb_build_object('error', 'PAUSED'); end if;
  update public.partner_users set fail_count = 0, locked_until = null, last_login = now() where id = u.id;
  delete from public.partner_sessions where expires_at < now();
  tok := 'P.' || translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
  insert into public.partner_sessions(token_hash, uid, device) values (encode(extensions.digest(tok, 'sha256'), 'hex'), u.id, left(coalesce(p_device, ''), 80));
  return jsonb_build_object('ok', true, 'session', tok, 'me', public._pwho(tok));
end $$;

-- ── 4. 명부 다루기: 내부 함수 하나를 두 입구(업체용 사이트 op_, 홈페이지 pa_)가 같이 쓴다 ──
/* 정산 기준 금액: 일정에 적힌 금액(부가세 포함/별도)을 정산 조건의 부가세 기준으로 맞춘다.
   일정 금액에 부가세 표시가 없으면 정산 조건과 같은 기준으로 본다. */
create or replace function public._ptn_base(p_amount numeric, p_line_vat text, p_settle_vat text) returns numeric
language sql immutable set search_path = public as $$
  select case
    when coalesce(p_line_vat, p_settle_vat, 'excl') = coalesce(p_settle_vat, 'excl') then coalesce(p_amount, 0)
    when p_line_vat = 'incl' then round(coalesce(p_amount, 0) / 1.1)   -- 부가세 포함 금액 → 공급가액
    else round(coalesce(p_amount, 0) * 1.1)                              -- 공급가액 → 부가세 포함
  end $$;

/* 정산서 지급·입금 확인 기록 (ptn_log 'stmt.paid'에서 그 달의 마지막 것) */
create or replace function public._ptn_stmt_paid(p_id text, p_month text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('on', l.detail->>'on', 'amount', (l.detail->>'amount')::numeric, 'memo', l.detail->>'memo', 'at', l.at)
  from public.ptn_log l where l.ref = p_id and l.ev = 'stmt.paid' and l.detail->>'month' = p_month order by l.id desc limit 1 $$;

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

create or replace function public._ptn_save_do(p_by text, p_p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id text; old public.ptn_partners; st jsonb; al text[]; v_kind text; v_status text;
begin
  if jsonb_typeof(p_p) <> 'object' or pg_column_size(p_p) > 20000 then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  v_id := nullif(p_p->>'id', '');
  if v_id is not null then select * into old from public.ptn_partners where id = v_id; if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if; end if;
  if v_id is null and (select count(*) from public.ptn_partners) >= 500 then return jsonb_build_object('error', 'TOO_MANY'); end if;
  if coalesce(p_p->>'kind', old.kind, '') not in ('jobgiver','client','subcon','referrer') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  if char_length(btrim(coalesce(p_p->>'name', old.name, ''))) not between 1 and 60 then return jsonb_build_object('error', 'BAD_NAME'); end if;
  if coalesce(p_p->>'phone', '') <> '' and p_p->>'phone' !~ '^[0-9-]{9,14}$' then return jsonb_build_object('error', 'BAD_PHONE'); end if;
  st := coalesce(p_p->'settle', old.settle, public._ptn_default_settle(coalesce(p_p->>'kind', old.kind)));
  if jsonb_typeof(st) <> 'object' then return jsonb_build_object('error', 'BAD_SETTLE'); end if;
  al := coalesce(array(select left(btrim(x), 60) from jsonb_array_elements_text(case when jsonb_typeof(p_p->'aliases') = 'array' then p_p->'aliases' end) x where btrim(x) <> ''), old.aliases, '{}');
  if p_p ? 'status' and p_p->>'status' not in ('invited','applied','review','active','stopped') then return jsonb_build_object('error', 'BAD_STATUS'); end if;
  if v_id is null then
    v_id := 'p' || substr(translate(public._ptn_tok(), '-_', 'xy'), 1, 11);
    insert into public.ptn_partners(id, kind, name, aliases, settle, status, is_test, memo, phone)
    values (v_id, p_p->>'kind', btrim(p_p->>'name'), al, st, coalesce(p_p->>'status', 'invited'), coalesce((p_p->>'test')::boolean, false), left(p_p->>'memo', 500), left(p_p->>'phone', 20));
    perform public._ptn_log(v_id, 'partner.create', jsonb_build_object('by', p_by, 'kind', p_p->>'kind', 'settle', st));
  else
    update public.ptn_partners set kind = coalesce(p_p->>'kind', kind), name = btrim(coalesce(p_p->>'name', name)), aliases = al, settle = st,
      status = coalesce(p_p->>'status', status), memo = coalesce(left(p_p->>'memo', 500), memo), phone = coalesce(left(p_p->>'phone', 20), phone), updated_at = now() where id = v_id
      returning kind, status into v_kind, v_status;
    perform public._ptn_log(v_id, 'partner.update', jsonb_build_object('by', p_by, 'before', to_jsonb(old) - 'created_at', 'patch', p_p));
    /* 중지했거나 업체 화면을 못 쓰는 종류로 바꾸면 그 업체 계정의 로그인을 바로 끊는다 */
    if v_status = 'stopped' or v_kind not in ('jobgiver','client') then
      delete from public.partner_sessions s using public.partner_users u where s.uid = u.id and u.org_id = v_id;
    end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public._ptn_invite_do(p_by text, p_id text, p_req jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare p public.ptn_partners; t text; s jsonb;
begin
  select * into p from public.ptn_partners where id = p_id;
  if not found or p.status = 'stopped' then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  /* 실제 업체는 사업자 조회·본인인증을 끌 수 없다. 시험 업체만 끌 수 있음 */
  if not p.is_test then p_req := '{}'::jsonb; end if;
  /* 본인인증이 아직 테스트 채널이면 실제 업체 가입 링크를 만들지 않는다 (증거 효력 약함) */
  if not p.is_test and not public._ptn_idv_live() then return jsonb_build_object('error', 'IDV_TEST_MODE'); end if;
  update public.ptn_joins set status = 'void' where partner_id = p_id and status = 'pending';
  t := public._ptn_tok();
  s := public._ptn_snapshot(p, coalesce(p_req, '{}'::jsonb));
  insert into public.ptn_joins(token, partner_id, snapshot, snap_hash, is_test) values (t, p_id, s, public._ptn_hash(s), p.is_test);
  perform public._ptn_log(p_id, 'join.invite', jsonb_build_object('token8', left(t, 8), 'snap_hash', public._ptn_hash(s), 'by', p_by));
  return jsonb_build_object('ok', true, 'token', t);
end $$;

create or replace function public._ptn_evidence_do(p_id text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from public.ptn_partners where id = p_id) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true,
    'partner', (select to_jsonb(p) from public.ptn_partners p where id = p_id),
    'joins', coalesce((select jsonb_agg(to_jsonb(j) - 'token' || jsonb_build_object('token8', left(j.token, 8), 'idv', j.idv - 'id') order by j.created_at desc) from public.ptn_joins j where j.partner_id = p_id), '[]'::jsonb),
    'statements', coalesce((select jsonb_agg(jsonb_build_object('token', s.token, 'month', s.month, 'status', s.status, 'hash', s.hash, 'due_at', s.due_at, 'answered_at', s.answered_at,
        'answer', s.answer - 'sig', 'totals', s.snapshot->'totals', 'deemed', s.status = 'sent' and s.due_at < now()) order by s.month desc) from public.ptn_statements s where s.partner_id = p_id and s.status <> 'void'), '[]'::jsonb),
    'log', coalesce((select jsonb_agg(jsonb_build_object('at', l.at, 'ev', l.ev, 'detail', l.detail - 'before') order by l.id) from public.ptn_log l where l.ref = p_id), '[]'::jsonb));
end $$;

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

-- ── 5. 업체용 사이트 입구(op_): 사장님 계약서 앱 세션 확인 뒤 내부 함수 ────────────────
create or replace function public.op_ptn_list(p_pass text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w jsonb := public._role(p_pass, array[]::text[]);
begin
  if w ? 'err' then return jsonb_build_object('error', w->>'err'); end if;
  if w->>'role' <> 'owner' then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return jsonb_build_object('ok', true) || public._ptn_list_do();
end $$;

create or replace function public.op_ptn_save(p_pass text, p_p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w jsonb := public._role(p_pass, array[]::text[]);
begin
  if w ? 'err' then return jsonb_build_object('error', w->>'err'); end if;
  if w->>'role' <> 'owner' then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return public._ptn_save_do(coalesce(w->>'login', 'owner'), p_p);
end $$;

create or replace function public.op_ptn_invite(p_pass text, p_id text, p_req jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w jsonb := public._role(p_pass, array[]::text[]);
begin
  if w ? 'err' then return jsonb_build_object('error', w->>'err'); end if;
  if w->>'role' <> 'owner' then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return public._ptn_invite_do(coalesce(w->>'login', 'owner'), p_id, p_req);
end $$;

create or replace function public.op_ptn_evidence(p_pass text, p_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w jsonb := public._role(p_pass, array[]::text[]);
begin
  if w ? 'err' then return jsonb_build_object('error', w->>'err'); end if;
  if w->>'role' <> 'owner' then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return public._ptn_evidence_do(p_id);
end $$;

create or replace function public.op_ptn_stmt_make(p_pass text, p_id text, p_month text, p_lines jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w jsonb := public._role(p_pass, array[]::text[]);
begin
  if w ? 'err' then return jsonb_build_object('error', w->>'err'); end if;
  if w->>'role' <> 'owner' then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return public._ptn_stmt_do(coalesce(w->>'login', 'owner'), p_id, p_month, p_lines);
end $$;

-- ── 6. 홈페이지 관리 입구(pa_): 홈페이지 서버 관리 키 확인 뒤 같은 내부 함수 ──────────
create or replace function public.pa_org_list(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return jsonb_build_object('ok', true) || public._ptn_list_do();
end $$;

create or replace function public.pa_org_save(p_key text, p_org jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  r := public._ptn_save_do('homepage', p_org);
  return case when r ? 'id' then r || jsonb_build_object('data', r->>'id') else r end;
end $$;

create or replace function public.pa_ptn_invite(p_key text, p_id text, p_req jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return public._ptn_invite_do('homepage', p_id, p_req);
end $$;

create or replace function public.pa_ptn_evidence(p_key text, p_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return public._ptn_evidence_do(p_id) || jsonb_build_object('users', coalesce((select jsonb_agg(jsonb_build_object('login', u.login, 'name', u.name, 'active', u.active,
      'created_at', u.created_at, 'last_login', u.last_login) order by u.created_at) from public.partner_users u where u.org_id = p_id), '[]'::jsonb));
end $$;

create or replace function public.pa_ptn_stmt_make(p_key text, p_id text, p_month text, p_lines jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return public._ptn_stmt_do('homepage', p_id, p_month, p_lines);
end $$;

create or replace function public.pa_user_save(p_key text, p_u jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_id text := nullif(p_u->>'id', ''); v_org text := p_u->>'org_id'; v_login text := lower(btrim(coalesce(p_u->>'login', '')));
  v_name text := btrim(coalesce(p_u->>'name', '')); v_pass text := coalesce(p_u->>'pass', ''); v_active boolean := coalesce((p_u->>'active')::boolean, true);
  o public.ptn_partners; cur public.partner_users;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if v_login !~ '^[a-z0-9][a-z0-9_.-]{2,19}$' then return jsonb_build_object('error', 'BAD_LOGIN'); end if;
  if char_length(v_name) not between 1 and 20 then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  if v_pass <> '' and char_length(v_pass) < 8 then return jsonb_build_object('error', 'WEAK_PASS'); end if;
  if exists(select 1 from public.partner_users where login = v_login and id is distinct from v_id) then return jsonb_build_object('error', 'LOGIN_TAKEN'); end if;
  if v_id is null then
    select * into o from public.ptn_partners where id = v_org;
    if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    if o.kind not in ('jobgiver','client') then return jsonb_build_object('error', 'NO_PORTAL'); end if;
    if v_pass = '' then return jsonb_build_object('error', 'WEAK_PASS'); end if;
    if (select count(*) from public.partner_users where org_id = v_org) >= 20 then return jsonb_build_object('error', 'TOO_MANY'); end if;
    v_id := public._pid('p');
    insert into public.partner_users(id, org_id, login, name, pass_hash, active)
    values (v_id, v_org, v_login, v_name, extensions.crypt(v_pass, extensions.gen_salt('bf', 10)), v_active);
    perform public._ptn_log(v_org, 'account.create', jsonb_build_object('by', 'homepage', 'login', v_login, 'name', v_name));
  else
    select * into cur from public.partner_users where id = v_id;
    if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    update public.partner_users set login = v_login, name = v_name, active = v_active, updated_at = now(), fail_count = 0, locked_until = null,
      pass_hash = case when v_pass <> '' then extensions.crypt(v_pass, extensions.gen_salt('bf', 10)) else pass_hash end
    where id = v_id;
    if v_pass <> '' or not v_active then delete from public.partner_sessions where uid = v_id; end if;
    perform public._ptn_log(cur.org_id, 'account.update', jsonb_build_object('by', 'homepage', 'login', v_login, 'active', v_active, 'pass_reset', v_pass <> ''));
  end if;
  return jsonb_build_object('ok', true, 'data', v_id);
end $$;

create or replace function public.pa_job_list(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return jsonb_build_object('ok', true, 'data', coalesce((
    select jsonb_agg(to_jsonb(j) || jsonb_build_object('org_name', o.name, 'org_is_test', o.is_test, 'org_kind', o.kind,
      'contract', case when c.id is null then null else jsonb_build_object('no', c.data->>'no', 'status', c.status) end) order by j.updated_at desc)
    from (select * from public.partner_jobs order by updated_at desc limit 300) j
    join public.ptn_partners o on o.id = j.org_id left join public.contracts c on c.id = j.contract_id), '[]'::jsonb));
end $$;

/* 현장 요청에 이을 계약서 고르기: 최근 계약서 60건 (번호·제목·손님·주소 앞부분·날짜·상태만) */
create or replace function public.pa_contract_pick(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return jsonb_build_object('ok', true, 'data', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'no', c.data->>'no', 'title', left(c.data->>'title', 60),
      'who', left(coalesce(nullif(c.data->'client'->>'bizname', ''), c.data->'client'->>'name'), 40), 'addr', left(c.data->'site'->>'addr', 40),
      'date', c.data->>'date', 'status', c.status) order by c.updated_at desc nulls last)
    from (select * from public.contracts order by updated_at desc nulls last limit 60) c), '[]'::jsonb));
end $$;

/* 정산서 지급(다다→업체) 또는 입금(고객사→다다) 확인을 기록한다. 지울 수 없는 기록으로 남는다. */
create or replace function public.pa_ptn_stmt_paid(p_key text, p_id text, p_month text, p_on text, p_amount numeric, p_memo text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_month is null or p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then return jsonb_build_object('error', 'BAD_MONTH'); end if;
  if p_on is null or p_on !~ '^\d{4}-\d{2}-\d{2}$' then return jsonb_build_object('error', 'BAD_DATE'); end if;
  if p_amount is null or p_amount < 0 or p_amount > 10000000000 then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if not exists (select 1 from public.ptn_statements where partner_id = p_id and month = p_month and status <> 'void') then return jsonb_build_object('error', 'NO_STMT'); end if;
  perform public._ptn_log(p_id, 'stmt.paid', jsonb_build_object('month', p_month, 'on', p_on, 'amount', p_amount, 'memo', left(coalesce(p_memo, ''), 200), 'by', 'homepage'));
  return jsonb_build_object('ok', true);
end $$;

-- ── 7. 실행 권한: 내부 함수는 막고, 입구 함수만 연다 ─────────────────────────────
revoke execute on function public._ptn_portal(public.ptn_partners), public._ptn_discount(jsonb), public._ptn_list_do(), public._ptn_save_do(text, jsonb),
  public._ptn_invite_do(text, text, jsonb), public._ptn_evidence_do(text), public._ptn_stmt_do(text, text, text, jsonb),
  public.pa_ptn_invite(text, text, jsonb), public.pa_ptn_evidence(text, text), public.pa_ptn_stmt_make(text, text, text, jsonb),
  public._ptn_stmt_paid(text, text), public.pa_contract_pick(text), public.pa_ptn_stmt_paid(text, text, text, text, numeric, text)
  from public, anon, authenticated;
grant execute on function public.pa_ptn_invite(text, text, jsonb), public.pa_ptn_evidence(text, text), public.pa_ptn_stmt_make(text, text, text, jsonb),
  public.pa_contract_pick(text), public.pa_ptn_stmt_paid(text, text, text, text, numeric, text) to anon;
