-- 직원·권한 3단계 시험: 직원 계정 하나로 계약서 앱 로그인(로컬 시험 DB 전용)
\set ON_ERROR_STOP on
create temp table t_ids(name text primary key, v text);
create function pg_temp.k() returns text language sql as $$ select repeat('k', 40) $$;
create function pg_temp.id(n text) returns text language sql as $$ select v from t_ids where name = n $$;
create function pg_temp.pw() returns text language sql as $$ select 'test-pass-1234' $$;

-- 계약서 앱 사장님·예전 직원 계정, 홈페이지 직원 계정 준비
insert into public.owner(id, login, pass_hash, settings) values (1, 'dada', extensions.crypt('owner-pass-1', extensions.gen_salt('bf', 4)),
  '{"name":"다다철거","payroll":{"x":1},"staff":[{"name":"이팀장","acct":"123"}]}');
insert into public.team_users(id, login, name, role, pass_hash) values ('uOld1', 'old1', '예전팀장', 'leader', extensions.crypt('old-pass-1', extensions.gen_salt('bf', 4)));
do $$ declare r jsonb; n text; begin
  assert (public.oa_unit_save(pg_temp.k(), null, 'team', '{"id":"dada-f1","name":"현장 1팀","company":"dada","branch":"dada-main"}') ->> 'ok') = 'true', 'team';
  foreach n in array array['kim:김실장:r-manager:', 'lee:이팀장:r-leader:dada-f1', 'park:박상담:r-inbound:', 'han:한업체:r-partner-mgr:'] loop
    r := public.oa_person_save(pg_temp.k(), null, jsonb_build_object('name', split_part(n, ':', 2), 'login', split_part(n, ':', 1), 'company', 'dada',
      'branch', 'dada-main', 'team', nullif(split_part(n, ':', 4), ''), 'role', split_part(n, ':', 3)));
    assert r ->> 'ok' = 'true', 'add ' || n || r::text;
    insert into t_ids values (split_part(n, ':', 1), r ->> 'id');
    assert (public.oa_setup_set(pg_temp.k(), r ->> 'setup', pg_temp.pw()) ->> 'ok') = 'true', 'pw ' || n;
  end loop;
  raise notice 'PASS 0 준비';
end $$;

-- 1. 역할 매핑
do $$ begin
  assert public._org_app_role(pg_temp.id('kim')) = 'manager', 'manager';
  assert public._org_app_role(pg_temp.id('lee')) = 'leader', 'leader';
  assert public._org_app_role(pg_temp.id('han')) = 'leader', 'partner mgr sees as leader';
  assert public._org_app_role(pg_temp.id('park')) is null, 'inbound no access';
  assert public._org_app_role('p-root') is null, 'root is not a login';
  raise notice 'PASS 1 계약서 앱 역할은 직원 권한에서';
end $$;

-- 2. 계약서 앱 로그인: 직원 계정·예전 계정·사장님 모두
do $$ declare r jsonb; begin
  r := public.op_signin2('KIM', pg_temp.pw(), 'phone');
  assert r ->> 'ok' = 'true' and r #>> '{me,role}' = 'manager' and r #>> '{me,name}' = '김실장', 'kim signin ' || r::text;
  assert not (r -> 'data' ? 'payroll'), 'manager no payroll';
  insert into t_ids values ('kim_s', r ->> 'session');
  r := public.op_login(pg_temp.id('kim_s'));
  assert r ->> 'ok' = 'true' and r #>> '{me,uid}' = pg_temp.id('kim'), 'session works ' || r::text;
  r := public.op_signin2('lee', pg_temp.pw(), 'phone');
  assert r #>> '{me,role}' = 'leader', 'lee leader';
  assert r #> '{data,staff,0}' ? 'name' and not (r #> '{data,staff,0}' ? 'acct'), 'leader staff no acct';
  insert into t_ids values ('lee_s', r ->> 'session');
  assert (public.op_signin2('park', pg_temp.pw(), 'phone') ->> 'error') = 'FORBIDDEN', 'park forbidden';
  assert (public.op_signin2('kim', 'wrong-pass-00', 'phone') ->> 'error') = 'BAD_PASS', 'kim wrong';
  assert (public.op_signin2('nobody', 'x', 'phone') ->> 'error') = 'BAD_PASS', 'nobody';
  assert (public.op_signin2('old1', 'old-pass-1', 'phone') #>> '{me,role}') = 'leader', 'old team user still works';
  assert (public.op_signin2('dada', 'owner-pass-1', 'pc') #>> '{me,role}') = 'owner', 'owner still works';
  assert (public.op_signin2('', 'owner-pass-1', 'pc') #>> '{me,role}') = 'owner', 'owner by password only still works';
  assert exists(select 1 from public.org_log where action = 'login.ok' and detail ->> 'via' = 'contract' and actor = pg_temp.id('kim')), 'logged via contract';
  raise notice 'PASS 2 계약서 앱 로그인(직원·예전 계정·사장님)';
end $$;

-- 3. 틀린 횟수는 홈페이지와 함께 센다
do $$ declare i int; begin
  update public.org_people set fail_count = 0, locked_until = null where id = pg_temp.id('lee');
  for i in 1..2 loop perform public.oa_login(pg_temp.k(), 'lee', 'wrong-pass-00', ''); end loop;
  for i in 1..2 loop perform public.op_signin2('lee', 'wrong-pass-00', 'x'); end loop;
  assert (public.op_signin2('lee', 'wrong-pass-00', 'x') ->> 'error') = 'LOCKED', 'fifth across apps locks';
  assert (public.oa_login(pg_temp.k(), 'lee', pg_temp.pw(), '') ->> 'error') = 'LOCKED', 'homepage locked too';
  assert (public.op_signin2('lee', pg_temp.pw(), 'x') ->> 'error') = 'LOCKED', 'contract locked too';
  update public.org_people set locked_until = null where id = pg_temp.id('lee');
  raise notice 'PASS 3 잠금 한곳에서';
end $$;

-- 4. 막기·역할 바꿈·비밀번호 바꿈이 계약서 앱에 바로
do $$ declare r jsonb; v int; begin
  -- 역할을 상담으로 바꾸면 다음 요청에서 끊김
  assert (public.oa_person_save(pg_temp.k(), null, jsonb_build_object('id', pg_temp.id('kim'), 'name', '김실장', 'login', 'kim', 'company', 'dada', 'branch', 'dada-main', 'role', 'r-inbound')) ->> 'ok') = 'true', 'demote';
  assert (public.op_login(pg_temp.id('kim_s')) ->> 'error') = 'BAD_SESSION', 'demoted cut';
  assert not exists(select 1 from public.owner_sessions where uid = pg_temp.id('kim')), 'session row gone';
  assert (public.oa_person_save(pg_temp.k(), null, jsonb_build_object('id', pg_temp.id('kim'), 'name', '김실장', 'login', 'kim', 'company', 'dada', 'branch', 'dada-main', 'role', 'r-manager')) ->> 'ok') = 'true', 'promote back';
  r := public.op_signin2('kim', pg_temp.pw(), 'phone'); update t_ids set v = r ->> 'session' where name = 'kim_s';
  -- 막으면 끊김
  assert (public.oa_person_status(pg_temp.k(), null, pg_temp.id('lee'), 'paused') ->> 'ok') = 'true', 'pause';
  assert not exists(select 1 from public.owner_sessions where uid = pg_temp.id('lee')), 'pause ends contract sessions';
  assert (public.op_login(pg_temp.id('lee_s')) ->> 'error') = 'BAD_SESSION', 'paused cut';
  assert (public.op_signin2('lee', pg_temp.pw(), 'x') ->> 'error') = 'BAD_PASS', 'paused cannot sign in';
  -- 비밀번호 바꾸면 계약서 앱 로그인도 끊김
  v := (select session_ver from public.org_people where id = pg_temp.id('kim'));
  assert (public.oa_password_change(pg_temp.k(), pg_temp.id('kim'), v, pg_temp.pw(), 'next-pass-777') ->> 'ok') = 'true', 'pw change';
  assert (public.op_login(pg_temp.id('kim_s')) ->> 'error') = 'BAD_SESSION', 'pw change cuts contract';
  assert (public.op_signin2('kim', 'next-pass-777', 'x') ->> 'ok') = 'true', 'new pw in contract app';
  raise notice 'PASS 4 막기·역할·비밀번호가 바로 적용';
end $$;

-- 5. 약관 동의, 아이디 겹침
do $$ declare r jsonb; s text; begin
  r := public.op_signin2('han', pg_temp.pw(), 'x'); s := r ->> 'session';
  assert r #>> '{me,consent}' = '', 'no consent yet';
  assert (public.op_consent_accept(s, '{"ver":"v1","terms":true,"priv":true}') ->> 'error') = 'CONSENT_REQUIRED', 'pledge needed';
  assert (public.op_consent_accept(s, '{"ver":"v1","terms":true,"priv":true,"pledge":true}') ->> 'ok') = 'true', 'consent';
  assert (select app_consents ->> 'ver' from public.org_people where id = pg_temp.id('han')) = 'v1', 'stored on person';
  assert (public.op_signin2('han', pg_temp.pw(), 'x') #>> '{me,consent}') = 'v1', 'consent returned';
  assert (public.op_consent_accept((public.op_signin2('old1', 'old-pass-1', 'x') ->> 'session'), '{"ver":"v1","terms":true,"priv":true,"pledge":true}') ->> 'ok') = 'true', 'old user consent';
  assert (select consents ->> 'ver' from public.team_users where id = 'uOld1') = 'v1', 'old user stored';
  assert (public.oa_person_save(pg_temp.k(), null, '{"name":"x","login":"old1","company":"dada","role":"r-inbound"}') ->> 'error') = 'LOGIN_TAKEN', 'old login taken';
  assert (public.oa_person_save(pg_temp.k(), null, '{"name":"x","login":"dada","company":"dada","role":"r-inbound"}') ->> 'error') = 'LOGIN_TAKEN', 'owner login taken';
  begin
    insert into public.team_users(id, login, name, role, pass_hash) values ('uX', 'han', 'x', 'leader', 'x');
    assert false, 'team user with staff login';
  exception when unique_violation then null; end;
  raise notice 'PASS 5 동의·아이디 겹침 막기';
end $$;

-- 6. 바깥(anon)에서 새 도우미를 못 부른다
set role anon;
do $$ begin
  begin perform public._org_app_role('x'); assert false, 'anon app role'; exception when insufficient_privilege then null; end;
  begin perform public._org_login_try('kim', 'x', 'x', null); assert false, 'anon login try'; exception when insufficient_privilege then null; end;
  begin perform public._who('S.x'); assert false, 'anon who'; exception when insufficient_privilege then null; end;
  assert (public.op_signin2('kim', 'next-pass-777', 'anon') ->> 'ok') = 'true', 'anon can sign in through op_signin2';
  raise notice 'PASS 6 바깥 접근 막힘';
end $$;
reset role;

-- 7. 팀장 연결: 인원표 이름을 직원 계정에 묶는다
do $$ declare r jsonb; begin
  update public.org_people set status = 'active', locked_until = null, fail_count = 0 where id = pg_temp.id('lee');
  update public.owner set settings = settings || '{"staff":[{"name":"이팀장"},{"name":"박기사","role":"leader"},{"name":"김실장"}]}' where id = 1;
  r := public.oa_app_roster(pg_temp.k(), null);
  assert jsonb_array_length(r->'roster') = 3, 'roster ' || r::text;
  assert (public.oa_app_roster(pg_temp.k(), pg_temp.id('park')) ->> 'error') = 'NO_PERM', 'inbound cannot see roster';
  r := public.oa_app_link_auto(pg_temp.k(), null);
  assert (r->>'linked')::int = 2, 'auto links lee and kim ' || r::text;
  assert (select app_staff_name from public.org_people where id = pg_temp.id('lee')) = '이팀장', 'lee linked';
  r := public.oa_app_link(pg_temp.k(), null, pg_temp.id('lee'), '박기사');
  assert r->>'ok' = 'true', 'relink ' || r::text;
  r := public.op_signin2('lee', pg_temp.pw(), 'phone');
  assert r #>> '{me,name}' = '박기사', 'contract app name follows link ' || r::text;
  assert public._who(r->>'session') ->> 'name' = '박기사', '_who name';
  assert (public.oa_me(pg_temp.k(), pg_temp.id('lee'), (select session_ver from public.org_people where id = pg_temp.id('lee'))) #>> '{person,appName}') = '박기사', 'oa_me carries appName for 내 현장';
  assert not exists(select 1 from jsonb_array_elements(public.oa_app_roster(pg_temp.k(), null)->'unlinked') x where x->>'id' = pg_temp.id('lee')), 'linked person not in unlinked';
  assert (public.oa_app_link(pg_temp.k(), null, pg_temp.id('han'), '없는이름') ->> 'error') = 'NOT_IN_ROSTER', 'not in roster';
  assert (public.oa_app_link(pg_temp.k(), null, pg_temp.id('han'), '김실장') ->> 'error') = 'NAME_TAKEN', 'taken';
  assert (public.oa_app_link(pg_temp.k(), pg_temp.id('park'), pg_temp.id('han'), '이팀장') ->> 'error') = 'NO_PERM', 'inbound cannot link';
  r := public.oa_app_link(pg_temp.k(), null, pg_temp.id('lee'), '');
  assert r->>'ok' = 'true' and (select app_staff_name from public.org_people where id = pg_temp.id('lee')) is null, 'unlink';
  assert exists(select 1 from jsonb_array_elements(public.oa_app_roster(pg_temp.k(), null)->'unlinked') x where x->>'id' = pg_temp.id('lee')), 'unlinked lists site staff ' || (public.oa_app_roster(pg_temp.k(), null)->'unlinked')::text;
  assert not exists(select 1 from jsonb_array_elements(public.oa_app_roster(pg_temp.k(), null)->'unlinked') x where x->>'id' = pg_temp.id('park')), 'inbound (no site.view) not listed';
  raise notice 'PASS 7 팀장 연결(이름 대신 계정)';
end $$;

-- 8. 사장님 비밀번호 하나(홈페이지도 계약서 앱 비밀번호로)
do $$ declare r jsonb; begin
  assert (public.oa_owner_login(pg_temp.k(), 'owner-pass-1', '1.2.3.4') ->> 'ok') = 'true', 'owner login';
  assert (public.oa_owner_login(pg_temp.k(), 'nope-nope-1', '') ->> 'error') = 'BAD_PASS', 'owner bad';
  assert (public.oa_owner_login('wrong', 'owner-pass-1', '') ->> 'error') = 'FORBIDDEN', 'key';
  assert (public.oa_owner_password(pg_temp.k(), 'owner-pass-1', 'short') ->> 'error') = 'WEAK_PASS', 'weak';
  assert (public.oa_owner_password(pg_temp.k(), 'wrong-pass-9', 'new-owner-pass-2') ->> 'error') = 'BAD_OLD_PASS', 'old';
  r := public.op_signin2('dada', 'owner-pass-1', 'x'); assert r ->> 'ok' = 'true', 'contract owner signin';
  assert (public.oa_owner_password(pg_temp.k(), 'owner-pass-1', 'new-owner-pass-2') ->> 'ok') = 'true', 'change';
  assert (public.op_login(r ->> 'session') ->> 'error') = 'BAD_SESSION', 'contract owner sessions end';
  assert (public.op_signin2('dada', 'new-owner-pass-2', 'x') ->> 'ok') = 'true', 'contract uses new';
  assert (public.oa_owner_login(pg_temp.k(), 'new-owner-pass-2', '') ->> 'ok') = 'true', 'homepage uses new';
  update public.owner set pass_hash = extensions.crypt('owner-pass-1', extensions.gen_salt('bf', 4)) where id = 1;
  raise notice 'PASS 8 사장님 비밀번호 하나';
end $$;
