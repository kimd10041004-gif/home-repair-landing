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
-- 5) 팀장 연결: 계약서 앱 인원표(사장님 설정의 staff)의 이름 하나를 직원 계정에 묶는다(app_staff_name).
--    계약서 앱은 이 이름으로 '내 현장'을 고른다. 묶지 않으면 직원 이름을 그대로 쓴다(예전과 같음).
--    이름이 정확히 하나만 같은 사람은 자동 연결(oa_app_link_auto), 나머지는 직원 화면에서 고른다(oa_app_link).
-- 6) 사장님 비밀번호 하나: 홈페이지 관리 화면의 사장님 로그인도 계약서 앱 사장님 비밀번호(owner)로 확인한다(oa_owner_login).
--    틀린 횟수·잠금도 계약서 앱과 같은 곳(_auth_pass). 비밀번호 바꾸기는 홈페이지 '내 계정'에서(oa_owner_password).
--    홈페이지 환경변수 비밀번호는 DB에 닿지 않을 때만 쓰는 비상용으로 남는다.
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
alter table public.org_people add column if not exists app_staff_name text     -- 계약서 앱 인원표에서 이 사람의 이름
  constraint org_people_app_staff_name_len check (app_staff_name is null or char_length(app_staff_name) between 1 and 40);
create unique index if not exists org_people_app_staff_name_uq on public.org_people(app_staff_name) where app_staff_name is not null and status <> 'left';

-- 직원 정보에 '계약서 앱 팀장 이름'(appName)을 더한다. 홈페이지 '내 현장'이 이 이름으로 현장을 고른다(없으면 직원 이름).
create or replace function public._org_person_json(p_person text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'login', p.login, 'name', p.name, 'phone', p.phone, 'status', p.status, 'root', p.is_root,
    'hasPass', p.pass_hash is not null, 'setupOpen', p.setup_hash is not null and p.setup_exp > now(),
    'setupExp', p.setup_exp, 'locked', p.locked_until is not null and p.locked_until > now(),
    'lastLogin', p.last_login_at, 'createdAt', p.created_at, 'appName', p.app_staff_name,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'company', m.company_id, 'branch', m.branch_id, 'team', m.team_id,
               'role', m.role_id, 'since', m.started_at) order by m.started_at)
        from public.org_members m where m.person_id = p.id and m.status = 'active'), '[]'::jsonb))
  from public.org_people p where p.id = p_person;
$$;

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
    return jsonb_build_object('role', r, 'uid', p.id, 'name', coalesce(p.app_staff_name, p.name), 'login', p.login, 'staff', true);
  end if;
  a := public._auth_pass(p_pass);
  if a <> 'OK' then return jsonb_build_object('err', a); end if;
  return jsonb_build_object('role', 'owner');
end $function$;

-- 계약서 앱 로그인: 사장님 → 예전 직원 계정 → 직원 계정(홈페이지와 같은 아이디·비밀번호) 순서
CREATE OR REPLACE FUNCTION public.op_signin2(p_login text, p_pass text, p_device text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'extensions'
AS $function$
declare u public.team_users; tok text; w jsonb; r jsonb; lg text := lower(btrim(coalesce(p_login, ''))); o public.owner; t jsonb; rl text; pc jsonb; an text;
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
      select app_consents, app_staff_name into pc, an from public.org_people where id = t->>'id';
      w := jsonb_build_object('role', rl, 'uid', t->>'id', 'name', coalesce(an, t->>'name'), 'login', t->>'login', 'staff', true);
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

-- 계약서 앱 인원표(이름·역할)와 어느 직원 계정에 묶였는지. 직원 화면(staff.view 이상)에서 본다.
create function public._org_app_roster() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'role', x.role,
           'linked', (select jsonb_build_object('id', p.id, 'name', p.name) from public.org_people p where p.app_staff_name = x.name and p.status <> 'left' limit 1))
         order by x.ord), '[]'::jsonb)
    from (select distinct on (btrim(e->>'name')) btrim(e->>'name') as name, coalesce(e->>'role', '') as role, o as ord
            from public.owner w, jsonb_array_elements(case when jsonb_typeof(w.settings->'staff') = 'array' then w.settings->'staff' else '[]'::jsonb end) with ordinality as t(e, o)
           where w.id = 1 and coalesce(btrim(e->>'name'), '') <> '' order by btrim(e->>'name'), o) x;
$$;

create function public.oa_app_roster(p_key text, p_actor text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root));
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not (public._org_has_any(a, 'staff.view', 'dada') or public._org_has_any(a, 'staff.edit', 'dada') or exists(select 1 from public.org_people where id = a and is_root)) then
    return jsonb_build_object('error', 'NO_PERM'); end if;
  -- unlinked: 현장을 보는(계약 작성은 안 하는) 직원 중 아직 팀장 이름이 안 묶인 사람. '오늘' 화면 할 일과 직원 화면 연결 목록에 쓴다.
  return jsonb_build_object('ok', true, 'roster', public._org_app_roster(),
    'unlinked', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) order by p.name)
                            from public.org_people p
                           where p.status = 'active' and not p.is_root and p.app_staff_name is null
                             and public._org_has_any(p.id, 'site.view', 'dada') and not public._org_has_any(p.id, 'contract.edit', 'dada')), '[]'::jsonb));
end $$;

-- 한 사람을 인원표 이름 하나에 묶기(p_name 빈 값이면 풀기). 그 사람을 고칠 수 있는 사람(staff.edit 범위)만.
create function public.oa_app_link(p_key text, p_actor text, p_person text, p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); p public.org_people; c text;
  nm text := nullif(btrim(coalesce(p_name, '')), '');
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into p from public.org_people where id = p_person for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p.is_root or p.status = 'left' then return jsonb_build_object('error', 'NO_PERM'); end if;
  if p.id <> a and not public._org_dominates(a, p.id) then return jsonb_build_object('error', 'NO_PERM'); end if;
  select m.company_id into c from public.org_members m where m.person_id = p.id and m.status = 'active'
     and public._org_rank_at(a, 'staff.edit', m.company_id, m.branch_id, m.team_id) >= 2 limit 1;
  if c is null and not exists(select 1 from public.org_people where id = a and is_root) then return jsonb_build_object('error', 'NO_PERM'); end if;
  if nm is not null then
    if not exists(select 1 from jsonb_array_elements(public._org_app_roster()) r where r->>'name' = nm) then return jsonb_build_object('error', 'NOT_IN_ROSTER'); end if;
    if exists(select 1 from public.org_people where app_staff_name = nm and id <> p.id and status <> 'left') then return jsonb_build_object('error', 'NAME_TAKEN'); end if;
  end if;
  if p.app_staff_name is not distinct from nm then return jsonb_build_object('ok', true, 'name', nm); end if;
  update public.org_people set app_staff_name = nm, updated_at = now() where id = p.id;
  perform public._org_log(a, coalesce(c, 'dada'), 'person.app_link', 'person', p.id, jsonb_build_object('from', p.app_staff_name, 'to', nm));
  return jsonb_build_object('ok', true, 'name', nm);
end $$;

-- 한 번에 자동 연결: 아직 안 묶인 직원 중, 인원표에 이름이 정확히 같은 사람이 하나뿐이고 그 이름이 비어 있으면 묶는다.
create function public.oa_app_link_auto(p_key text, p_actor text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); r record; n int := 0; done jsonb := '[]'::jsonb; ros jsonb := public._org_app_roster();
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not exists(select 1 from public.org_people where id = a and is_root) and not public._org_has_any(a, 'staff.edit', 'dada') then return jsonb_build_object('error', 'NO_PERM'); end if;
  for r in
    select p.id, p.name from public.org_people p
     where p.status = 'active' and not p.is_root and p.app_staff_name is null
       and (select count(*) from jsonb_array_elements(ros) x where x->>'name' = btrim(p.name)) = 1
       and not exists(select 1 from public.org_people q where q.app_staff_name = btrim(p.name) and q.status <> 'left')
       and (select count(*) from public.org_people q where btrim(q.name) = btrim(p.name) and q.status = 'active' and not q.is_root) = 1
  loop
    if (public.oa_app_link(p_key, a, r.id, r.name)) ? 'ok' then n := n + 1; done := done || jsonb_build_object('id', r.id, 'name', r.name); end if;
  end loop;
  return jsonb_build_object('ok', true, 'linked', n, 'people', done);
end $$;

-- 사장님 로그인 확인(홈페이지). 계약서 앱과 같은 비밀번호·같은 잠금.
create function public.oa_owner_login(p_key text, p_pass text, p_ip text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r text; root text := (select id from public.org_people where is_root);
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  r := public._auth_pass(p_pass);
  if r = 'OK' then
    if root is not null then perform public._org_log(root, null, 'login.ok', 'person', root, jsonb_build_object('ip', left(coalesce(p_ip, ''), 60), 'via', 'web-owner')); end if;
    return jsonb_build_object('ok', true, 'login', (select login from public.owner where id = 1));
  end if;
  if root is not null and r in ('BAD_PASS', 'LOCKED') then
    perform public._org_log(root, null, case when r = 'LOCKED' then 'login.locked' else 'login.fail' end, 'person', root, jsonb_build_object('ip', left(coalesce(p_ip, ''), 60), 'via', 'web-owner'));
  end if;
  return jsonb_build_object('error', r);
end $$;

-- 사장님 비밀번호 바꾸기(홈페이지 '내 계정'). 지금 비밀번호를 확인하고, 계약서 앱의 사장님 로그인은 다시 하게 한다.
create function public.oa_owner_password(p_key text, p_old text, p_new text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare r text; root text := (select id from public.org_people where is_root);
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not public._org_pass_ok(p_new) then return jsonb_build_object('error', 'WEAK_PASS'); end if;
  r := public._auth_pass(p_old);
  if r <> 'OK' then return jsonb_build_object('error', case when r = 'LOCKED' then 'LOCKED' when r = 'NO_OWNER' then 'NO_OWNER' else 'BAD_OLD_PASS' end); end if;
  update public.owner set pass_hash = extensions.crypt(p_new, extensions.gen_salt('bf', 10)), fail_count = 0, locked_until = null, updated_at = now() where id = 1;
  delete from public.owner_sessions where uid is null;
  if root is not null then perform public._org_log(root, null, 'person.password_changed', 'person', root, jsonb_build_object('via', 'owner')); end if;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.oa_owner_login(text, text, text), public.oa_owner_password(text, text, text) from public;
grant execute on function public.oa_owner_login(text, text, text), public.oa_owner_password(text, text, text) to anon;

revoke execute on function public.oa_app_roster(text, text), public.oa_app_link(text, text, text, text), public.oa_app_link_auto(text, text) from public;
grant execute on function public.oa_app_roster(text, text), public.oa_app_link(text, text, text, text), public.oa_app_link_auto(text, text) to anon;
revoke execute on function public._org_app_roster() from public, anon, authenticated;

revoke execute on function public._org_has_any(text, text, text), public._org_app_role(text), public._org_team_login_guard(),
  public._org_app_sessions_end() from public, anon, authenticated;
revoke execute on function public._who(text) from public, anon, authenticated;
