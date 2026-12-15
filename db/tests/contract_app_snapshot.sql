-- 계약서 앱(dada-contract) 로그인 부분의 운영 DB 모습(2026-12-14에 운영 DB에서 읽은 함수 정의 그대로). 로컬 시험 전용.
-- org_v3_apps.sql이 이 함수들을 바꾸고, org_v3_rollback.sql이 이 모습으로 되돌리는지 시험한다.
-- local_stubs.sql의 흉내 대신 진짜 모습으로 바꾼다
drop function if exists public._auth_pass(text), public._role(text, text[]);
drop table if exists public.owner;
create table public.owner (id integer primary key default 1, pass_hash text not null, settings jsonb not null default '{}'::jsonb,
  fail_count integer not null default 0, locked_until timestamptz, updated_at timestamptz not null default now(), login text, consents jsonb);
create table public.owner_sessions (token_hash text primary key, device text not null default '', created_at timestamptz not null default now(),
  last_used timestamptz not null default now(), expires_at timestamptz not null default (now() + '30 days'::interval), uid text);
create table public.team_users (id text primary key, login text not null unique, name text not null default '',
  role text not null check (role = any (array['manager'::text, 'leader'::text])), pass_hash text not null, active boolean not null default true,
  fail_count integer not null default 0, locked_until timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), consents jsonb);
revoke all on public.owner, public.owner_sessions, public.team_users from anon, authenticated;

CREATE OR REPLACE FUNCTION public._auth_pass(p_pass text)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
declare o public.owner;
begin
  select * into o from public.owner where id = 1 for update;
  if not found then return 'NO_OWNER'; end if;
  if o.locked_until is not null and o.locked_until > now() then return 'LOCKED'; end if;
  if p_pass is null or extensions.crypt(p_pass, o.pass_hash) <> o.pass_hash then
    if o.fail_count + 1 >= 10 then update public.owner set fail_count = 0, locked_until = now() + interval '15 minutes' where id = 1;
    else update public.owner set fail_count = fail_count + 1 where id = 1; end if;
    return 'BAD_PASS';
  end if;
  if o.fail_count <> 0 or o.locked_until is not null then update public.owner set fail_count = 0, locked_until = null where id = 1; end if;
  return 'OK';
end $function$;

CREATE OR REPLACE FUNCTION public._new_session(p_device text)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
declare tok text := 'S.' || translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
begin
  delete from public.owner_sessions where expires_at < now();
  insert into public.owner_sessions(token_hash, device) values (encode(extensions.digest(tok, 'sha256'), 'hex'), left(coalesce(p_device, ''), 80));
  return tok;
end $function$;

CREATE OR REPLACE FUNCTION public._who(p_pass text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
declare h text; s public.owner_sessions; u public.team_users; a text;
begin
  if p_pass like 'S.%' then
    if not exists(select 1 from public.owner where id = 1) then return jsonb_build_object('err', 'NO_OWNER'); end if;
    h := encode(extensions.digest(p_pass, 'sha256'), 'hex');
    select * into s from public.owner_sessions where token_hash = h;
    if not found or s.expires_at < now() then return jsonb_build_object('err', 'BAD_SESSION'); end if;
    if s.uid is not null then
      select * into u from public.team_users where id = s.uid;
      if not found or not u.active then delete from public.owner_sessions where token_hash = h; return jsonb_build_object('err', 'BAD_SESSION'); end if;
    end if;
    if s.last_used < now() - interval '10 minutes' then
      update public.owner_sessions set last_used = now(), expires_at = now() + interval '30 days' where token_hash = h; end if;
    if s.uid is null then return jsonb_build_object('role', 'owner'); end if;
    return jsonb_build_object('role', u.role, 'uid', u.id, 'name', u.name, 'login', u.login);
  end if;
  a := public._auth_pass(p_pass);
  if a <> 'OK' then return jsonb_build_object('err', a); end if;
  return jsonb_build_object('role', 'owner');
end $function$;

CREATE OR REPLACE FUNCTION public._auth(p_pass text)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
declare w jsonb := public._who(p_pass);
begin
  if w ? 'err' then return w->>'err'; end if;
  if w->>'role' <> 'owner' then return 'FORBIDDEN'; end if;
  return 'OK';
end $function$;

CREATE OR REPLACE FUNCTION public._role(p_pass text, p_roles text[])
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare w jsonb := public._who(p_pass);
begin
  if w ? 'err' then return w; end if;
  if w->>'role' <> 'owner' and not (w->>'role' = any(p_roles)) then return jsonb_build_object('err', 'FORBIDDEN'); end if;
  return w;
end $function$;

CREATE OR REPLACE FUNCTION public._mine(w jsonb, d jsonb)
 RETURNS boolean LANGUAGE sql IMMUTABLE
AS $function$
  select coalesce(w->>'role', '') <> 'leader' or coalesce(jsonb_typeof(d->'staff') = 'array' and (d->'staff') ? (w->>'name'), false) $function$;

CREATE OR REPLACE FUNCTION public._settings_for(w jsonb)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare s jsonb := coalesce((select settings from public.owner where id = 1), '{}'::jsonb);
  st jsonb := case when jsonb_typeof(s->'staff') = 'array' then s->'staff' else '[]'::jsonb end;
begin
  if w->>'role' = 'owner' then return s; end if;
  if w->>'role' = 'manager' then
    return (s - 'payroll' - 'gov' - 'ccost' - 'crev' - 'taxdone') || jsonb_build_object('staff', (select coalesce(jsonb_agg(x - 'acct' - 'bank' - 'wage' - 'memo' - 'birth' - 'addr' - 'holder'), '[]'::jsonb) from jsonb_array_elements(st) x));
  end if;
  return jsonb_strip_nulls(jsonb_build_object('name', s->'name', 'brand', s->'brand', 'rep', s->'rep', 'phone', s->'phone', 'addr', s->'addr', 'bizno', s->'bizno', 'lic', s->'lic',
    'tFrom', s->'tFrom', 'tTo', s->'tTo', 'kakao', s->'kakao',
    'staff', (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('name', x->'name', 'color', x->'color', 'phone', x->'phone', 'role', x->'role'))), '[]'::jsonb) from jsonb_array_elements(st) x)));
end $function$;

CREATE OR REPLACE FUNCTION public.op_signin(p_pass text, p_device text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare a text := public._auth_pass(p_pass);
begin
  if a <> 'OK' then return jsonb_build_object('error', a); end if;
  return jsonb_build_object('ok', true, 'session', public._new_session(p_device), 'data', (select settings from public.owner where id = 1));
end $function$;

CREATE OR REPLACE FUNCTION public.op_signin2(p_login text, p_pass text, p_device text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
declare u public.team_users; tok text; w jsonb; r jsonb; lg text := lower(btrim(coalesce(p_login, ''))); o public.owner;
begin
  select * into o from public.owner where id = 1;
  if lg = '' or (o.login is not null and lg = o.login) then
    r := public.op_signin(p_pass, p_device);
    if r ? 'error' then return r; end if;
    return r || jsonb_build_object('me', jsonb_build_object('role', 'owner', 'login', o.login, 'consent', coalesce(o.consents->>'ver', '')));
  end if;
  select * into u from public.team_users where login = lg for update;
  if not found or not u.active then perform pg_sleep(0.4); return jsonb_build_object('error', 'BAD_PASS'); end if;
  if u.locked_until is not null and u.locked_until > now() then return jsonb_build_object('error', 'LOCKED'); end if;
  if extensions.crypt(coalesce(p_pass, ''), u.pass_hash) <> u.pass_hash then
    if u.fail_count + 1 >= 10 then update public.team_users set fail_count = 0, locked_until = now() + interval '15 minutes' where id = u.id;
    else update public.team_users set fail_count = fail_count + 1 where id = u.id; end if;
    return jsonb_build_object('error', 'BAD_PASS'); end if;
  update public.team_users set fail_count = 0, locked_until = null where id = u.id;
  tok := public._new_session(p_device);
  update public.owner_sessions set uid = u.id where token_hash = encode(extensions.digest(tok, 'sha256'), 'hex');
  w := jsonb_build_object('role', u.role, 'uid', u.id, 'name', u.name, 'login', u.login);
  return jsonb_build_object('ok', true, 'session', tok, 'data', public._settings_for(w), 'me', w || jsonb_build_object('consent', coalesce(u.consents->>'ver', '')));
end $function$;

CREATE OR REPLACE FUNCTION public.op_login(p_pass text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare w jsonb := public._role(p_pass, array['manager','leader']);
begin
  if w ? 'err' then return jsonb_build_object('error', w->>'err'); end if;
  return jsonb_build_object('ok', true, 'data', public._settings_for(w), 'me', w);
end $function$;

CREATE OR REPLACE FUNCTION public.op_consent_accept(p_pass text, p_consents jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare w jsonb := public._who(p_pass); c jsonb;
begin
  if w ? 'err' then return jsonb_build_object('error', w->>'err'); end if;
  if jsonb_typeof(p_consents) <> 'object' or pg_column_size(p_consents) > 3000 or coalesce(p_consents->>'ver', '') = '' then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  if not (coalesce((p_consents->>'terms')::boolean, false) and coalesce((p_consents->>'priv')::boolean, false) and (w->>'role' = 'owner' or coalesce((p_consents->>'pledge')::boolean, false))) then return jsonb_build_object('error', 'CONSENT_REQUIRED'); end if;
  c := p_consents || jsonb_build_object('server_at', (extract(epoch from now()) * 1000)::bigint, 'by', coalesce(w->>'name', '사장님'));
  if w->>'role' = 'owner' then update public.owner set consents = c where id = 1;
  else update public.team_users set consents = c where id = w->>'uid'; end if;
  return jsonb_build_object('ok', true);
end $function$;

CREATE OR REPLACE FUNCTION public.op_team_save(p_pass text, p_u jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
declare a text := public._auth(p_pass); v_id text := nullif(p_u->>'id', ''); v_login text := lower(btrim(coalesce(p_u->>'login', ''))); v_pass text := coalesce(p_u->>'pass', '');
  v_name text := btrim(coalesce(p_u->>'name', '')); v_role text := p_u->>'role'; v_active boolean := coalesce((p_u->>'active')::boolean, true); cur public.team_users;
begin
  if a <> 'OK' then return jsonb_build_object('error', a); end if;
  if v_login !~ '^[a-z0-9][a-z0-9_.-]{2,19}$' then return jsonb_build_object('error', 'BAD_LOGIN'); end if;
  if char_length(v_name) not between 1 and 20 or v_role not in ('manager','leader') then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  if v_pass <> '' and char_length(v_pass) < 6 then return jsonb_build_object('error', 'WEAK_PASS'); end if;
  if exists(select 1 from public.team_users where login = v_login and id is distinct from v_id) then return jsonb_build_object('error', 'LOGIN_TAKEN'); end if;
  if v_id is null then
    if v_pass = '' then return jsonb_build_object('error', 'WEAK_PASS'); end if;
    if (select count(*) from public.team_users) >= 50 then return jsonb_build_object('error', 'TOO_MANY'); end if;
    v_id := 'u' || translate(encode(extensions.gen_random_bytes(9), 'base64'), '+/=', '-_');
    insert into public.team_users(id, login, name, role, pass_hash, active) values (v_id, v_login, v_name, v_role, extensions.crypt(v_pass, extensions.gen_salt('bf', 10)), v_active);
  else
    select * into cur from public.team_users where id = v_id for update;
    if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    update public.team_users set login = v_login, name = v_name, role = v_role, active = v_active, updated_at = now(), fail_count = 0, locked_until = null,
      pass_hash = case when v_pass <> '' then extensions.crypt(v_pass, extensions.gen_salt('bf', 10)) else pass_hash end where id = v_id;
    if v_pass <> '' or not v_active or cur.role <> v_role or cur.name <> v_name then delete from public.owner_sessions where uid = v_id; end if;
  end if;
  return jsonb_build_object('ok', true, 'data', v_id);
end $function$;

revoke execute on function public._auth_pass(text), public._new_session(text), public._who(text), public._auth(text), public._role(text, text[]),
  public._settings_for(jsonb) from public, anon, authenticated;
grant execute on function public.op_signin(text, text), public.op_signin2(text, text, text), public.op_login(text),
  public.op_consent_accept(text, jsonb), public.op_team_save(text, jsonb) to anon;
