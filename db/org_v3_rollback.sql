-- 직원·권한 3단계 되돌리기: 계약서 앱 로그인을 원래대로(사장님 + 예전 직원 계정만) 돌린다.
-- 직원 계정으로 들어와 있던 계약서 앱 로그인은 끊긴다. 직원 계정·홈페이지 로그인은 그대로.
delete from public.owner_sessions where uid in (select id from public.org_people);
-- 직원 정보 모양을 2단계 그대로(appName 빼기)
create or replace function public._org_person_json(p_person text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'login', p.login, 'name', p.name, 'phone', p.phone, 'status', p.status, 'root', p.is_root,
    'hasPass', p.pass_hash is not null, 'setupOpen', p.setup_hash is not null and p.setup_exp > now(),
    'setupExp', p.setup_exp, 'locked', p.locked_until is not null and p.locked_until > now(),
    'lastLogin', p.last_login_at, 'createdAt', p.created_at,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'company', m.company_id, 'branch', m.branch_id, 'team', m.team_id,
               'role', m.role_id, 'since', m.started_at) order by m.started_at)
        from public.org_members m where m.person_id = p.id and m.status = 'active'), '[]'::jsonb))
  from public.org_people p where p.id = p_person;
$$;
drop trigger if exists org_people_app_sessions_end on public.org_people;
drop trigger if exists team_users_org_login_guard on public.team_users;
drop function if exists public._org_app_sessions_end(), public._org_team_login_guard(), public._org_app_role(text), public._org_has_any(text, text, text);
create or replace function public._org_login_taken(p_login text, p_except text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.org_people where login = p_login and id is distinct from p_except);
$$;
drop function if exists public.oa_owner_password(text, text, text), public.oa_owner_login(text, text, text), public.oa_app_link_auto(text, text), public.oa_app_link(text, text, text, text), public.oa_app_roster(text, text), public._org_app_roster();
drop index if exists public.org_people_app_staff_name_uq;
alter table public.org_people drop column if exists app_staff_name;
alter table public.org_people drop column if exists app_consents;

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
