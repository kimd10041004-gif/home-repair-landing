-- 업체(고객사) 계정 1단계 (2026-12-13)
-- 새 테이블·새 함수만 추가한다. 기존 테이블·함수는 바꾸지 않는다.
-- 업체 로그인은 직원(team_users)·사장님 세션(owner_sessions)과 완전히 분리한다.

create table public.partner_orgs (
  id text primary key,
  name text not null check (char_length(name) between 1 and 40),
  biz_no text check (biz_no is null or biz_no ~ '^[0-9]{3}-?[0-9]{2}-?[0-9]{5}$'),
  kind text check (kind is null or char_length(kind) <= 30),
  contact_name text check (contact_name is null or char_length(contact_name) <= 20),
  contact_phone text check (contact_phone is null or contact_phone ~ '^[0-9-]{9,14}$'),
  status text not null default 'active' check (status in ('active','paused')),
  discount_pct int not null default 10 check (discount_pct between 0 and 30),
  is_test boolean not null default false,
  note text check (note is null or char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.partner_users (
  id text primary key,
  org_id text not null references public.partner_orgs(id) on delete cascade,
  login text not null unique check (login ~ '^[a-z0-9][a-z0-9_.-]{2,19}$'),
  name text not null check (char_length(name) between 1 and 20),
  pass_hash text not null,
  active boolean not null default true,
  fail_count int not null default 0,
  locked_until timestamptz,
  last_login timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index partner_users_org_idx on public.partner_users(org_id);

create table public.partner_sessions (
  token_hash text primary key,
  uid text not null references public.partner_users(id) on delete cascade,
  device text,
  created_at timestamptz not null default now(),
  last_used timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);
create index partner_sessions_uid_idx on public.partner_sessions(uid);
create index partner_sessions_exp_idx on public.partner_sessions(expires_at);

create table public.partner_jobs (
  id text primary key,
  org_id text not null references public.partner_orgs(id) on delete cascade,
  created_by text references public.partner_users(id) on delete set null,
  status text not null default 'requested' check (status in ('requested','quoted','contracted','working','done','canceled')),
  data jsonb not null default '{}'::jsonb,
  contract_id text,
  fieldlog_id text check (fieldlog_id is null or fieldlog_id ~ '^[A-Za-z0-9_-]{6,64}$'),
  owner_note text check (owner_note is null or char_length(owner_note) <= 500),
  quote_total bigint check (quote_total is null or quote_total between 0 and 10000000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index partner_jobs_org_idx on public.partner_jobs(org_id, updated_at desc);
create index partner_jobs_created_by_idx on public.partner_jobs(created_by);
create index partner_jobs_updated_idx on public.partner_jobs(updated_at desc);

-- 홈페이지 서버만 아는 관리 키(해시만 저장). 사장님 관리 화면 → 홈페이지 서버 → 이 함수들.
create table public.partner_admin_keys (
  key_hash text primary key,
  label text,
  created_at timestamptz not null default now()
);

alter table public.partner_orgs enable row level security;
alter table public.partner_users enable row level security;
alter table public.partner_sessions enable row level security;
alter table public.partner_jobs enable row level security;
alter table public.partner_admin_keys enable row level security;
revoke all on public.partner_orgs, public.partner_users, public.partner_sessions, public.partner_jobs, public.partner_admin_keys from anon, authenticated;

-- ── 내부 도우미 ──────────────────────────────────────────────────────────
create function public._pa_ok(p_key text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select coalesce(char_length(p_key) >= 32, false)
     and exists(select 1 from public.partner_admin_keys where key_hash = encode(extensions.digest(p_key, 'sha256'), 'hex'));
$$;

create function public._pid(p_prefix text) returns text
language sql volatile set search_path = public, extensions as $$
  select p_prefix || translate(encode(extensions.gen_random_bytes(9), 'base64'), '+/=', '-_');
$$;

create function public._pwho(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare h text; s public.partner_sessions; u public.partner_users; o public.partner_orgs;
begin
  if p_token is null or p_token not like 'P.%' then return jsonb_build_object('err', 'BAD_SESSION'); end if;
  h := encode(extensions.digest(p_token, 'sha256'), 'hex');
  select * into s from public.partner_sessions where token_hash = h;
  if not found or s.expires_at < now() then return jsonb_build_object('err', 'BAD_SESSION'); end if;
  select * into u from public.partner_users where id = s.uid;
  select * into o from public.partner_orgs where id = u.org_id;
  if not u.active or o.status <> 'active' then
    delete from public.partner_sessions where token_hash = h;
    return jsonb_build_object('err', 'BAD_SESSION');
  end if;
  if s.last_used < now() - interval '10 minutes' then
    update public.partner_sessions set last_used = now(), expires_at = now() + interval '30 days' where token_hash = h;
  end if;
  return jsonb_build_object('uid', u.id, 'name', u.name, 'login', u.login,
    'org_id', o.id, 'org_name', o.name, 'discount_pct', o.discount_pct, 'is_test', o.is_test);
end $$;

-- ── 업체가 쓰는 함수 ─────────────────────────────────────────────────────
create function public.partner_signin(p_login text, p_pass text, p_device text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare lg text := lower(btrim(coalesce(p_login, ''))); u public.partner_users; o public.partner_orgs; tok text;
begin
  select * into u from public.partner_users where login = lg for update;
  if not found or not u.active then perform pg_sleep(0.4); return jsonb_build_object('error', 'BAD_PASS'); end if;
  select * into o from public.partner_orgs where id = u.org_id;
  if o.status <> 'active' then return jsonb_build_object('error', 'PAUSED'); end if;
  if u.locked_until is not null and u.locked_until > now() then return jsonb_build_object('error', 'LOCKED'); end if;
  if extensions.crypt(coalesce(p_pass, ''), u.pass_hash) <> u.pass_hash then
    if u.fail_count + 1 >= 10 then update public.partner_users set fail_count = 0, locked_until = now() + interval '15 minutes' where id = u.id;
    else update public.partner_users set fail_count = fail_count + 1 where id = u.id; end if;
    return jsonb_build_object('error', 'BAD_PASS');
  end if;
  update public.partner_users set fail_count = 0, locked_until = null, last_login = now() where id = u.id;
  delete from public.partner_sessions where expires_at < now();
  tok := 'P.' || translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
  insert into public.partner_sessions(token_hash, uid, device) values (encode(extensions.digest(tok, 'sha256'), 'hex'), u.id, left(coalesce(p_device, ''), 80));
  return jsonb_build_object('ok', true, 'session', tok, 'me', public._pwho(tok));
end $$;

create function public.partner_signout(p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_token like 'P.%' then delete from public.partner_sessions where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex'); end if;
  return jsonb_build_object('ok', true);
end $$;

create function public.partner_home(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w jsonb := public._pwho(p_token);
begin
  if w ? 'err' then return jsonb_build_object('error', w->>'err'); end if;
  return jsonb_build_object('ok', true, 'me', w,
    'jobs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', j.id, 'status', j.status, 'data', j.data, 'quote_total', j.quote_total, 'owner_note', j.owner_note,
        'fieldlog_id', j.fieldlog_id, 'created_at', j.created_at, 'updated_at', j.updated_at,
        'contract', case when c.id is null then null else jsonb_strip_nulls(jsonb_build_object(
          'no', c.data->>'no', 'status', c.status, 'signedAt', c.data->>'signedAt', 'sched', c.data->'sched')) end
      ) order by j.updated_at desc)
      from public.partner_jobs j left join public.contracts c on c.id = j.contract_id
      where j.org_id = w->>'org_id'), '[]'::jsonb));
end $$;

create function public.partner_job_save(p_token text, p_job jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare w jsonb := public._pwho(p_token); v_id text := nullif(p_job->>'id', ''); cur public.partner_jobs; d jsonb; e jsonb := p_job->'est';
  v_title text := btrim(coalesce(p_job->>'title', '')); v_addr text := btrim(coalesce(p_job->>'addr', ''));
begin
  if w ? 'err' then return jsonb_build_object('error', w->>'err'); end if;
  if char_length(v_title) not between 1 and 60 or char_length(v_addr) not between 2 and 80 then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  d := jsonb_strip_nulls(jsonb_build_object(
    'title', v_title, 'addr', v_addr,
    'kind', case when p_job->>'kind' in ('store','home') then p_job->>'kind' end,
    'type', case when p_job->>'type' in ('store','food','office','partial','apartment','oneroom','officetel') then p_job->>'type' end,
    'py', case when (p_job->>'py') ~ '^[0-9]{1,4}(\.[0-9])?$' then (p_job->>'py')::numeric end,
    'elevator', case when jsonb_typeof(p_job->'elevator') = 'boolean' then p_job->'elevator' end,
    'wish', case when (p_job->>'wish') ~ '^\d{4}-\d{2}-\d{2}$' then p_job->>'wish' end,
    'client', nullif(left(btrim(coalesce(p_job->>'client', '')), 30), ''),
    'memo', nullif(left(btrim(coalesce(p_job->>'memo', '')), 1000), ''),
    'est', case when jsonb_typeof(e) = 'object' then jsonb_strip_nulls(jsonb_build_object(
      'gross', case when (e->>'gross') ~ '^\d{1,10}$' then (e->>'gross')::bigint end,
      'discount', case when (e->>'discount') ~ '^\d{1,10}$' then (e->>'discount')::bigint end,
      'supply', case when (e->>'supply') ~ '^\d{1,10}$' then (e->>'supply')::bigint end,
      'vat', case when (e->>'vat') ~ '^\d{1,10}$' then (e->>'vat')::bigint end,
      'total', case when (e->>'total') ~ '^\d{1,10}$' then (e->>'total')::bigint end)) end,
    'by', w->>'name'));
  if v_id is null then
    if (select count(*) from public.partner_jobs where org_id = w->>'org_id' and created_at > now() - interval '1 day') >= 30 then
      return jsonb_build_object('error', 'TOO_MANY'); end if;
    v_id := public._pid('j');
    insert into public.partner_jobs(id, org_id, created_by, data) values (v_id, w->>'org_id', w->>'uid', d);
  else
    select * into cur from public.partner_jobs where id = v_id for update;
    if not found or cur.org_id <> w->>'org_id' then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    if cur.status <> 'requested' then return jsonb_build_object('error', 'LOCKED_STATUS'); end if;
    update public.partner_jobs set data = d, updated_at = now() where id = v_id;
  end if;
  return jsonb_build_object('ok', true, 'data', v_id);
end $$;

create function public.partner_job_cancel(p_token text, p_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w jsonb := public._pwho(p_token); cur public.partner_jobs;
begin
  if w ? 'err' then return jsonb_build_object('error', w->>'err'); end if;
  select * into cur from public.partner_jobs where id = p_id for update;
  if not found or cur.org_id <> w->>'org_id' then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if cur.status not in ('requested','quoted') then return jsonb_build_object('error', 'LOCKED_STATUS'); end if;
  update public.partner_jobs set status = 'canceled', updated_at = now() where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

create function public.partner_pass_change(p_token text, p_old text, p_new text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare w jsonb := public._pwho(p_token); u public.partner_users;
begin
  if w ? 'err' then return jsonb_build_object('error', w->>'err'); end if;
  select * into u from public.partner_users where id = w->>'uid' for update;
  if extensions.crypt(coalesce(p_old, ''), u.pass_hash) <> u.pass_hash then return jsonb_build_object('error', 'BAD_PASS'); end if;
  if char_length(coalesce(p_new, '')) < 8 then return jsonb_build_object('error', 'WEAK_PASS'); end if;
  update public.partner_users set pass_hash = extensions.crypt(p_new, extensions.gen_salt('bf', 10)), updated_at = now() where id = u.id;
  delete from public.partner_sessions where uid = u.id and token_hash <> encode(extensions.digest(p_token, 'sha256'), 'hex');
  return jsonb_build_object('ok', true);
end $$;

-- ── 사장님 관리 화면(홈페이지 서버)용 함수 ──────────────────────────────
create function public.pa_org_list(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return jsonb_build_object('ok', true, 'data', coalesce((
    select jsonb_agg(to_jsonb(o) || jsonb_build_object(
      'users', coalesce((select jsonb_agg(jsonb_build_object('id', u.id, 'login', u.login, 'name', u.name, 'active', u.active, 'last_login', u.last_login,
        'locked', u.locked_until is not null and u.locked_until > now()) order by u.created_at) from public.partner_users u where u.org_id = o.id), '[]'::jsonb),
      'open_jobs', (select count(*) from public.partner_jobs j where j.org_id = o.id and j.status not in ('done','canceled')))
      order by o.created_at desc)
    from public.partner_orgs o), '[]'::jsonb));
end $$;

create function public.pa_org_save(p_key text, p_org jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_id text := nullif(p_org->>'id', ''); v_name text := btrim(coalesce(p_org->>'name', ''));
  v_biz text := nullif(btrim(coalesce(p_org->>'biz_no', '')), ''); v_phone text := nullif(btrim(coalesce(p_org->>'contact_phone', '')), '');
  v_status text := coalesce(nullif(p_org->>'status', ''), 'active'); v_pct int;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if char_length(v_name) not between 1 and 40 or v_status not in ('active','paused')
     or (v_biz is not null and v_biz !~ '^[0-9]{3}-?[0-9]{2}-?[0-9]{5}$')
     or (v_phone is not null and v_phone !~ '^[0-9-]{9,14}$')
     or coalesce(p_org->>'discount_pct', '10') !~ '^[0-9]{1,2}$' then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  v_pct := coalesce(nullif(p_org->>'discount_pct', ''), '10')::int;
  if v_pct > 30 then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  if v_id is null then
    if (select count(*) from public.partner_orgs) >= 500 then return jsonb_build_object('error', 'TOO_MANY'); end if;
    v_id := public._pid('o');
    insert into public.partner_orgs(id, name, biz_no, kind, contact_name, contact_phone, status, discount_pct, is_test, note)
    values (v_id, v_name, v_biz, nullif(left(btrim(coalesce(p_org->>'kind', '')), 30), ''), nullif(left(btrim(coalesce(p_org->>'contact_name', '')), 20), ''),
      v_phone, v_status, v_pct, coalesce((p_org->>'is_test')::boolean, false), nullif(left(btrim(coalesce(p_org->>'note', '')), 500), ''));
  else
    update public.partner_orgs set name = v_name, biz_no = v_biz, kind = nullif(left(btrim(coalesce(p_org->>'kind', '')), 30), ''),
      contact_name = nullif(left(btrim(coalesce(p_org->>'contact_name', '')), 20), ''), contact_phone = v_phone, status = v_status,
      discount_pct = v_pct, note = nullif(left(btrim(coalesce(p_org->>'note', '')), 500), ''), updated_at = now()
    where id = v_id;
    if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    if v_status <> 'active' then delete from public.partner_sessions s using public.partner_users u where s.uid = u.id and u.org_id = v_id; end if;
  end if;
  return jsonb_build_object('ok', true, 'data', v_id);
end $$;

create function public.pa_user_save(p_key text, p_u jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_id text := nullif(p_u->>'id', ''); v_org text := p_u->>'org_id'; v_login text := lower(btrim(coalesce(p_u->>'login', '')));
  v_name text := btrim(coalesce(p_u->>'name', '')); v_pass text := coalesce(p_u->>'pass', ''); v_active boolean := coalesce((p_u->>'active')::boolean, true);
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if v_login !~ '^[a-z0-9][a-z0-9_.-]{2,19}$' then return jsonb_build_object('error', 'BAD_LOGIN'); end if;
  if char_length(v_name) not between 1 and 20 then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  if v_pass <> '' and char_length(v_pass) < 8 then return jsonb_build_object('error', 'WEAK_PASS'); end if;
  if exists(select 1 from public.partner_users where login = v_login and id is distinct from v_id) then return jsonb_build_object('error', 'LOGIN_TAKEN'); end if;
  if v_id is null then
    if not exists(select 1 from public.partner_orgs where id = v_org) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    if v_pass = '' then return jsonb_build_object('error', 'WEAK_PASS'); end if;
    if (select count(*) from public.partner_users where org_id = v_org) >= 20 then return jsonb_build_object('error', 'TOO_MANY'); end if;
    v_id := public._pid('p');
    insert into public.partner_users(id, org_id, login, name, pass_hash, active)
    values (v_id, v_org, v_login, v_name, extensions.crypt(v_pass, extensions.gen_salt('bf', 10)), v_active);
  else
    update public.partner_users set login = v_login, name = v_name, active = v_active, updated_at = now(), fail_count = 0, locked_until = null,
      pass_hash = case when v_pass <> '' then extensions.crypt(v_pass, extensions.gen_salt('bf', 10)) else pass_hash end
    where id = v_id;
    if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    if v_pass <> '' or not v_active then delete from public.partner_sessions where uid = v_id; end if;
  end if;
  return jsonb_build_object('ok', true, 'data', v_id);
end $$;

create function public.pa_job_list(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return jsonb_build_object('ok', true, 'data', coalesce((
    select jsonb_agg(to_jsonb(j) || jsonb_build_object('org_name', o.name, 'org_is_test', o.is_test,
      'contract', case when c.id is null then null else jsonb_build_object('no', c.data->>'no', 'status', c.status) end) order by j.updated_at desc)
    from (select * from public.partner_jobs order by updated_at desc limit 300) j
    join public.partner_orgs o on o.id = j.org_id left join public.contracts c on c.id = j.contract_id), '[]'::jsonb));
end $$;

create function public.pa_job_update(p_key text, p_id text, p_patch jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cur public.partner_jobs; v_status text; v_cid text; v_fl text; v_total bigint;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into cur from public.partner_jobs where id = p_id for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  v_status := coalesce(nullif(p_patch->>'status', ''), cur.status);
  if v_status not in ('requested','quoted','contracted','working','done','canceled') then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  v_cid := case when p_patch ? 'contract_id' then nullif(btrim(coalesce(p_patch->>'contract_id', '')), '') else cur.contract_id end;
  if v_cid is not null and not exists(select 1 from public.contracts where id = v_cid) then return jsonb_build_object('error', 'NO_CONTRACT'); end if;
  v_fl := case when p_patch ? 'fieldlog_id' then nullif(btrim(coalesce(p_patch->>'fieldlog_id', '')), '') else cur.fieldlog_id end;
  if v_fl is not null and v_fl !~ '^[A-Za-z0-9_-]{6,64}$' then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  if p_patch ? 'quote_total' and coalesce(p_patch->>'quote_total', '') !~ '^\d{0,10}$' then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  v_total := case when p_patch ? 'quote_total' then nullif(p_patch->>'quote_total', '')::bigint else cur.quote_total end;
  update public.partner_jobs set status = v_status, contract_id = v_cid, fieldlog_id = v_fl, quote_total = v_total,
    owner_note = case when p_patch ? 'owner_note' then nullif(left(btrim(coalesce(p_patch->>'owner_note', '')), 500), '') else owner_note end,
    updated_at = now()
  where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- ── 실행 권한: 내부 도우미는 막고, 홈페이지 서버가 부르는 함수만 anon에 연다 ──
revoke execute on function public._pa_ok(text), public._pid(text), public._pwho(text),
  public.partner_signin(text, text, text), public.partner_signout(text), public.partner_home(text),
  public.partner_job_save(text, jsonb), public.partner_job_cancel(text, text), public.partner_pass_change(text, text, text),
  public.pa_org_list(text), public.pa_org_save(text, jsonb), public.pa_user_save(text, jsonb),
  public.pa_job_list(text), public.pa_job_update(text, text, jsonb)
  from public, anon, authenticated;
grant execute on function
  public.partner_signin(text, text, text), public.partner_signout(text), public.partner_home(text),
  public.partner_job_save(text, jsonb), public.partner_job_cancel(text, text), public.partner_pass_change(text, text, text),
  public.pa_org_list(text), public.pa_org_save(text, jsonb), public.pa_user_save(text, jsonb),
  public.pa_job_list(text), public.pa_job_update(text, text, jsonb)
  to anon;

insert into public.partner_admin_keys(key_hash, label)
values ('a55203f9d363b497b40db1bc195d0734bae7394c98ebef5785009c562a335028', 'homepage-server 2026-12-13');
