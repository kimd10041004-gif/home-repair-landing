-- 직원·권한 3단계: 직원 계정 하나로 계약서 앱(dada-contract)에도 들어가게 한다.
-- 순서: ptn_merge_v1 → org_v1 → org_v2 → 이 파일. 되돌리기: db/org_v3_rollback.sql
--
-- 하는 일
-- 1) 홈페이지 '직원'에서 만든 계정(아이디·비밀번호)으로 계약서 앱에도 로그인된다. 비밀번호 확인·틀린 횟수·잠금은 한곳(_org_login_try).
-- 2) 계약서 앱 안의 역할은 직원 권한에서 정한다(따로 설정하지 않는다).
--    실장(manager): 계약 작성(contract.edit)과 손님 연락처(cust.pii)를 회사 전체로 가진 사람
--    팀장(leader) : 현장(site.view/site.edit)이나 계약 보기(contract.view)를 하나라도 가진 사람. 계약서 앱이
--                   원래 팀장에게는 자기 이름이 현장 인원에 들어간 일만 보여 준다(_mine).
--    그 밖(상담·영업만 하는 사람)은 계약서 앱에 들어갈 수 없다.
-- 3) 막기·그만둠·비밀번호 바꿈·역할 바꿈은 계약서 앱 로그인에도 바로 적용된다.
-- 4) 계약서 앱의 예전 직원 계정(team_users)과 사장님 로그인은 그대로 된다. 같은 아이디는 두 곳에 못 만든다.
-- 업체 사이트(dada-partner)의 /ptn/ 관리 화면은 돈이 걸린 정산 조건이라 지금처럼 사장님만. 직원의 업체 일은 홈페이지 '업체' 탭에서 권한대로.

do $$ begin
  if to_regclass('public.org_people') is null or to_regclass('public.org_approvals') is null then
    raise exception 'org_v1, org_v2를 먼저 적용하세요.';
  end if;
  if to_regclass('public.owner_sessions') is null or to_regclass('public.team_users') is null or to_regclass('public.owner') is null then
    raise exception '계약서 앱 표(owner, owner_sessions, team_users)가 없어요.';
  end if;
  if exists(select 1 from public.org_people p join public.team_users u on u.login = p.login)
     or exists(select 1 from public.org_people p join public.owner o on o.login = p.login) then
    raise exception '같은 아이디가 직원 계정과 계약서 앱 계정에 둘 다 있어요. 한쪽 아이디를 바꾼 뒤 다시 하세요.';
  end if;
end $$;

alter table public.org_people add column if not exists app_consents jsonb;   -- 계약서 앱 약관·서약 동의(직원 계정용)

-- 다다철거(dada) 안에서 그 키를 어느 범위로든 가졌는지
create function public._org_has_any(p_person text, p_perm text, p_company text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from public.org_members mb
      join public.org_roles r on r.id = mb.role_id and r.status = 'active'
      join public.org_companies c on c.id = mb.company_id and c.status = 'active'
      join public.org_people p on p.id = mb.person_id and p.status = 'active'
     where mb.person_id = p_person and mb.status = 'active'
       and (mb.company_id = p_company or r.perms ->> p_perm = 'all') and r.perms ? p_perm);
$$;

-- 계약서 앱에서의 역할. null이면 못 들어간다.
create function public._org_app_role(p_person text) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if p_person is null or not exists(select 1 from public.org_people where id = p_person and status = 'active' and not is_root and pass_hash is not null) then
    return null;
  end if;
  if public._org_rank_at(p_person, 'contract.edit', 'dada', null, null) >= 4 and public._org_rank_at(p_person, 'cust.pii', 'dada', null, null) >= 4 then
    return 'manager';
  end if;
  if public._org_has_any(p_person, 'site.view', 'dada') or public._org_has_any(p_person, 'site.edit', 'dada')
     or public._org_has_any(p_person, 'contract.view', 'dada') then
    return 'leader';
  end if;
  return null;
end $$;

-- 아이디 중복: 직원 계정 + 계약서 앱 예전 직원 계정 + 사장님 아이디
create or replace function public._org_login_taken(p_login text, p_except text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.org_people where login = p_login and id is distinct from p_except)
      or exists(select 1 from public.team_users where login = p_login)
      or exists(select 1 from public.owner where login = p_login);
$$;

-- 계약서 앱에서 예전 방식으로 직원을 만들 때도 직원 계정 아이디와 겹치지 않게
create function public._org_team_login_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists(select 1 from public.org_people where login = new.login) then
    raise exception using errcode = 'unique_violation', message = 'LOGIN_TAKEN';
  end if;
  return new;
end $$;
create trigger team_users_org_login_guard before insert or update of login on public.team_users
  for each row execute function public._org_team_login_guard();

-- 막기·그만둠·비밀번호 바꿈(세션 번호 올라감)이면 계약서 앱 로그인도 끊는다
create function public._org_app_sessions_end() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status or new.session_ver is distinct from old.session_ver or new.login is distinct from old.login then
    delete from public.owner_sessions where uid = new.id;
  end if;
  return new;
end $$;
create trigger org_people_app_sessions_end after update on public.org_people
  for each row execute function public._org_app_sessions_end();

-- 계약서 앱 세션 확인: 예전 직원 계정(team_users)이 아니면 직원 계정으로 보고, 역할을 매번 다시 계산한다
CREATE OR REPLACE FUNCTION public._who(p_pass text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
declare h text; s public.owner_sessions; u public.team_users; a text; r text; p public.org_people;
begin
  if p_pass like 'S.%' then
    if not exists(select 1 from public.owner where id = 1) then return jsonb_build_object('err', 'NO_OWNER'); end if;
    h := encode(extensions.digest(p_pass, 'sha256'), 'hex');
    select * into s from public.owner_sessions where token_hash = h;
    if not found or s.expires_at < now() then return jsonb_build_object('err', 'BAD_SESSION'); end if;
    if s.uid is not null then
      select * into u from public.team_users where id = s.uid;
      if found then
        if not u.active then delete from public.owner_sessions where token_hash = h; return jsonb_build_object('err', 'BAD_SESSION'); end if;
      else
        r := public._org_app_role(s.uid);
        select * into p from public.org_people where id = s.uid;
        if r is null or not found then delete from public.owner_sessions where token_hash = h; return jsonb_build_object('err', 'BAD_SESSION'); end if;
      end if;
    end if;
    if s.last_used < now() - interval '10 minutes' then
      update public.owner_sessions set last_used = now(), expires_at = now() + interval '30 days' where token_hash = h; end if;
    if s.uid is null then return jsonb_build_object('role', 'owner'); end if;
    if u.id is not null then return jsonb_build_object('role', u.role, 'uid', u.id, 'name', u.name, 'login', u.login); end if;
    return jsonb_build_object('role', r, 'uid', p.id, 'name', p.name, 'login', p.login, 'staff', true);
  end if;
  a := public._auth_pass(p_pass);
  if a <> 'OK' then return jsonb_build_object('err', a); end if;
  return jsonb_build_object('role', 'owner');
end $function$;

-- 계약서 앱 로그인: 사장님 → 예전 직원 계정 → 직원 계정(홈페이지와 같은 아이디·비밀번호) 순서
CREATE OR REPLACE FUNCTION public.op_signin2(p_login text, p_pass text, p_device text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
declare u public.team_users; tok text; w jsonb; r jsonb; lg text := lower(btrim(coalesce(p_login, ''))); o public.owner; t jsonb; rl text; pc jsonb;
begin
  select * into o from public.owner where id = 1;
  if lg = '' or (o.login is not null and lg = o.login) then
    r := public.op_signin(p_pass, p_device);
    if r ? 'error' then return r; end if;
    return r || jsonb_build_object('me', jsonb_build_object('role', 'owner', 'login', o.login, 'consent', coalesce(o.consents->>'ver', '')));
  end if;
  select * into u from public.team_users where login = lg for update;
  if not found then
    if exists(select 1 from public.org_people where login = lg) then
      t := public._org_login_try(lg, p_pass, 'contract', null);
      if t ? 'error' then return jsonb_build_object('error', t->>'error'); end if;
      rl := public._org_app_role(t->>'id');
      if rl is null then return jsonb_build_object('error', 'FORBIDDEN'); end if;
      tok := public._new_session(p_device);
      update public.owner_sessions set uid = t->>'id' where token_hash = encode(extensions.digest(tok, 'sha256'), 'hex');
      select app_consents into pc from public.org_people where id = t->>'id';
      w := jsonb_build_object('role', rl, 'uid', t->>'id', 'name', t->>'name', 'login', t->>'login', 'staff', true);
      return jsonb_build_object('ok', true, 'session', tok, 'data', public._settings_for(w), 'me', w || jsonb_build_object('consent', coalesce(pc->>'ver', '')));
    end if;
    perform pg_sleep(0.4); return jsonb_build_object('error', 'BAD_PASS');
  end if;
  if not u.active then perform pg_sleep(0.4); return jsonb_build_object('error', 'BAD_PASS'); end if;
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

-- 약관·서약 동의: 직원 계정이면 직원 계정에 남긴다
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
  elsif coalesce((w->>'staff')::boolean, false) then update public.org_people set app_consents = c where id = w->>'uid';
  else update public.team_users set consents = c where id = w->>'uid'; end if;
  return jsonb_build_object('ok', true);
end $function$;

revoke execute on function public._org_has_any(text, text, text), public._org_app_role(text), public._org_team_login_guard(),
  public._org_app_sessions_end() from public, anon, authenticated;
revoke execute on function public._who(text) from public, anon, authenticated;
