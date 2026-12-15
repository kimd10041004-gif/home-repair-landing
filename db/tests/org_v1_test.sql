-- 직원·권한 1단계 시험(로컬 시험 DB 전용). 실패하면 assert가 멈춘다.
\set ON_ERROR_STOP on
insert into public.partner_admin_keys(key_hash, label)
select encode(extensions.digest(repeat('k', 40), 'sha256'), 'hex'), 'test' on conflict do nothing;

create temp table t_ids(name text primary key, v text);
create function pg_temp.k() returns text language sql as $$ select repeat('k', 40) $$;
create function pg_temp.id(n text) returns text language sql as $$ select v from t_ids where name = n $$;
create function pg_temp.hash() returns text language sql as $$ select 'test-pass-1234' $$;

-- 1. 처음 값
do $$ begin
  assert (select count(*) from public.org_companies) = 2, 'companies';
  assert (select count(*) from public.org_roles) = 7, 'roles';
  assert (select count(*) from public.org_perm_keys) = 34, 'perm keys';
  assert (select count(*) from public.org_people where is_root) = 1, 'root';
  assert (public.oa_org('wrong', null) ->> 'error') = 'FORBIDDEN', 'bad key';
  assert (public.oa_org(pg_temp.k(), null) ->> 'ok')::boolean, 'root org';
  raise notice 'PASS 1 처음 값·열쇠';
end $$;

-- 2. 직원 추가 → 비밀번호 정하기 → 로그인 찾기
do $$ declare r jsonb; tok text; begin
  r := public.oa_person_save(pg_temp.k(), null, '{"name":"김실장","login":"kim","phone":"010-1234-5678","company":"dada","branch":"dada-main","role":"r-manager"}');
  assert r ->> 'ok' = 'true', 'add kim ' || r::text;
  insert into t_ids values ('kim', r ->> 'id'), ('kim_tok', r ->> 'setup');
  assert (r #>> '{person,status}') = 'invited', 'invited';
  assert (public.oa_login(pg_temp.k(), 'kim', pg_temp.hash(), '') ->> 'error') = 'BAD_PASS', 'no pass yet';
  assert (public.oa_person_save(pg_temp.k(), null, '{"name":"중복","login":"kim","company":"dada","role":"r-inbound"}') ->> 'error') = 'LOGIN_TAKEN', 'dup login';
  assert (public.oa_person_save(pg_temp.k(), null, '{"name":"x","login":"A!","company":"dada","role":"r-inbound"}') ->> 'error') = 'BAD_LOGIN', 'bad login';
  assert (public.oa_person_save(pg_temp.k(), null, '{"name":"x","login":"xxx","company":"nope","role":"r-inbound"}') ->> 'error') = 'BAD_UNIT', 'bad unit';
  assert (public.oa_person_save(pg_temp.k(), null, '{"name":"x","login":"xxx","company":"dada","role":"r-nope"}') ->> 'error') = 'BAD_ROLE', 'bad role';
  tok := pg_temp.id('kim_tok');
  assert (public.oa_setup_check(pg_temp.k(), tok) ->> 'name') = '김실장', 'setup check';
  assert (public.oa_setup_check(pg_temp.k(), tok || 'x') ->> 'error') = 'BAD_LINK', 'bad link';
  assert (public.oa_setup_set(pg_temp.k(), tok, 'short') ->> 'error') = 'WEAK_PASS', 'weak pass';
  assert (public.oa_setup_set(pg_temp.k(), tok, repeat('가', 30)) ->> 'error') = 'WEAK_PASS', 'over 72 bytes';
  assert (public.oa_setup_set(pg_temp.k(), tok, pg_temp.hash()) ->> 'ok') = 'true', 'setup set';
  assert (public.oa_setup_set(pg_temp.k(), tok, pg_temp.hash()) ->> 'error') = 'BAD_LINK', 'link used once';
  assert (select pass_hash like '$2%' from public.org_people where id = pg_temp.id('kim')), 'bcrypt stored';
  assert (public.oa_login(pg_temp.k(), 'kim', 'wrong-pass-00', '') ->> 'error') = 'BAD_PASS', 'wrong pass';
  assert (public.oa_login('wrong', 'kim', pg_temp.hash(), '') ->> 'error') = 'FORBIDDEN', 'login needs key';
  r := public.oa_login(pg_temp.k(), 'KIM ', pg_temp.hash(), '1.2.3.4');
  assert r ->> 'ok' = 'true' and r ->> 'id' = pg_temp.id('kim') and not (r ? 'hash'), 'login ' || r::text;
  assert (select fail_count from public.org_people where id = pg_temp.id('kim')) = 0, 'reset fails';
  insert into t_ids values ('kim_ver', r ->> 'ver');
  r := public.oa_me(pg_temp.k(), pg_temp.id('kim'), pg_temp.id('kim_ver')::int);
  assert r ->> 'ok' = 'true' and r #>> '{roles,r-manager,name}' = '실장', 'me ' || r::text;
  assert (public.oa_me(pg_temp.k(), pg_temp.id('kim'), 999) ->> 'error') = 'SESSION_OLD', 'old ver';
  assert (public.oa_me(pg_temp.k(), 'p-root', 1) ->> 'error') = 'SESSION_OLD', 'root cannot use person session';
  raise notice 'PASS 2 직원 추가·비밀번호 정하기·로그인';
end $$;

-- 3. 팀·팀장·상담 추가, 범위 확인
do $$ declare r jsonb; begin
  assert (public.oa_unit_save(pg_temp.k(), null, 'team', '{"id":"dada-field1","name":"현장 1팀","company":"dada","branch":"dada-main"}') ->> 'ok') = 'true', 'team';
  assert (public.oa_unit_save(pg_temp.k(), null, 'team', '{"id":"dada-field2","name":"현장 2팀","company":"dada","branch":"dada-main"}') ->> 'ok') = 'true', 'team2';
  r := public.oa_person_save(pg_temp.k(), null, '{"name":"이팀장","login":"lee","company":"dada","branch":"dada-main","team":"dada-field1","role":"r-leader"}');
  insert into t_ids values ('lee', r ->> 'id');
  r := public.oa_person_save(pg_temp.k(), null, '{"name":"박상담","login":"park","company":"dada","branch":"dada-main","role":"r-inbound"}');
  insert into t_ids values ('park', r ->> 'id'), ('park_tok', r ->> 'setup');
  perform public.oa_setup_set(pg_temp.k(), r ->> 'setup', pg_temp.hash());
  perform public.oa_setup_set(pg_temp.k(), (select setup_hash from public.org_people where id = pg_temp.id('lee')), pg_temp.hash()); -- 지문으로는 안 됨
  assert (select status from public.org_people where id = pg_temp.id('lee')) = 'invited', 'hash is not a token';
  -- 아직 비밀번호 안 정한 사람은 권한 확인에서도 빠진다
  assert not public._org_can(pg_temp.id('lee'), 'site.view', 'dada', 'dada-main', 'dada-field1', null), 'invited has no access';
  update public.org_people set status = 'active', pass_hash = pg_temp.hash() where id = pg_temp.id('lee');
  -- 상담: 맡은 것만
  assert public._org_can(pg_temp.id('park'), 'inq.view', 'dada', 'dada-main', null, pg_temp.id('park')), 'park own';
  assert not public._org_can(pg_temp.id('park'), 'inq.view', 'dada', 'dada-main', null, pg_temp.id('lee')), 'park not others';
  assert not public._org_can(pg_temp.id('park'), 'inq.view', 'dada', 'dada-main', null, null), 'park not unassigned';
  assert not public._org_can(pg_temp.id('park'), 'pay.view', 'dada', 'dada-main', null, pg_temp.id('park')), 'park no pay';
  -- 팀장: 우리 팀만
  assert public._org_can(pg_temp.id('lee'), 'site.view', 'dada', 'dada-main', 'dada-field1', null), 'lee team';
  assert not public._org_can(pg_temp.id('lee'), 'site.view', 'dada', 'dada-main', 'dada-field2', null), 'lee other team';
  -- 실장: 회사 전체, 다른 회사는 아님
  assert public._org_can(pg_temp.id('kim'), 'inq.view', 'dada', 'dada-main', null, null), 'kim company';
  assert not public._org_can(pg_temp.id('kim'), 'inq.view', 'other', null, null, null), 'kim other company';
  assert not public._org_can(pg_temp.id('kim'), 'pay.approve', 'dada', null, null, null), 'kim no approve';
  assert public._org_can('p-root', 'pay.approve', 'anything', null, null, null), 'root all';
  assert (public.oa_can(pg_temp.k(), pg_temp.id('park'), 'inq.view', 'dada', null, null, pg_temp.id('park')) ->> 'can') = 'true', 'oa_can';
  raise notice 'PASS 3 팀·범위(내 것·팀·회사)';
end $$;

-- 4. 실장은 직원을 볼 수만 있고 추가·역할 변경은 못 한다
do $$ declare r jsonb; begin
  r := public.oa_org(pg_temp.k(), pg_temp.id('kim'));
  assert r ->> 'ok' = 'true', 'kim sees staff';
  assert jsonb_array_length(r -> 'people') >= 3, 'kim sees people';
  assert (public.oa_org(pg_temp.k(), pg_temp.id('park')) ->> 'error') = 'NO_PERM', 'park cannot';
  assert (public.oa_person_save(pg_temp.k(), pg_temp.id('kim'), '{"name":"새사람","login":"newbie","company":"dada","branch":"dada-main","role":"r-inbound"}') ->> 'error') = 'NO_PERM', 'kim cannot add';
  assert (public.oa_role_save(pg_temp.k(), pg_temp.id('kim'), '{"name":"x","company":"dada","perms":{}}') ->> 'error') = 'NO_PERM', 'kim cannot role';
  assert (public.oa_person_status(pg_temp.k(), pg_temp.id('kim'), pg_temp.id('park'), 'paused') ->> 'error') = 'NO_PERM', 'kim cannot pause';
  raise notice 'PASS 4 실장: 보기만';
end $$;

-- 5. 권한 키우기 막기
do $$ declare r jsonb; rid text; begin
  r := public.oa_role_save(pg_temp.k(), null, '{"name":"실장+직원","company":"dada","perms":{"staff.view":"company","staff.edit":"company","inq.view":"company","inq.edit":"company","cust.pii":"company","quote.view":"company","quote.edit":"company","sched.view":"company"}}');
  assert r ->> 'ok' = 'true', 'company role ' || r::text;
  rid := r ->> 'id'; insert into t_ids values ('mgr_plus', rid);
  r := public.oa_person_save(pg_temp.k(), null, jsonb_build_object('id', pg_temp.id('kim'), 'name', '김실장', 'login', 'kim', 'phone', '01012345678', 'company', 'dada', 'branch', 'dada-main', 'role', rid));
  assert r ->> 'ok' = 'true', 'kim role change';
  assert (select session_ver from public.org_people where id = pg_temp.id('kim')) > pg_temp.id('kim_ver')::int, 'role change logs out';
  update public.org_people set status = 'active' where id = pg_temp.id('kim');
  -- 상담 역할은 줄 수 있다(가진 권한 안)
  r := public.oa_person_save(pg_temp.k(), pg_temp.id('kim'), '{"name":"최상담","login":"choi2","company":"dada","branch":"dada-main","role":"r-inbound"}');
  assert r ->> 'ok' = 'true', 'kim adds inbound ' || r::text;
  insert into t_ids values ('choi2', r ->> 'id');
  -- 사장 역할·자기에게 없는 권한은 못 준다
  assert (public.oa_person_save(pg_temp.k(), pg_temp.id('kim'), '{"name":"x","login":"x01","company":"dada","branch":"dada-main","role":"r-owner"}') ->> 'error') = 'NO_PERM', 'no owner role';
  assert (public.oa_person_save(pg_temp.k(), pg_temp.id('kim'), '{"name":"x","login":"x02","company":"dada","branch":"dada-main","role":"r-settle"}') ->> 'error') = 'ROLE_TOO_HIGH', 'no higher role';
  -- 자기보다 센 사람(사장님, 실장+직원 아닌 정산 등)은 못 바꾼다, 자기 자신도
  assert (public.oa_person_status(pg_temp.k(), pg_temp.id('kim'), 'p-root', 'paused') ->> 'error') = 'NO_PERM', 'not root';
  assert (public.oa_person_status(pg_temp.k(), pg_temp.id('kim'), pg_temp.id('lee'), 'paused') ->> 'error') = 'NO_PERM', 'not leader (site perms)';
  assert (public.oa_person_save(pg_temp.k(), pg_temp.id('kim'), jsonb_build_object('id', pg_temp.id('kim'), 'name', '김', 'login', 'kim', 'company', 'dada', 'branch', 'dada-main', 'role', 'r-inbound')) ->> 'error') = 'NOT_SELF', 'not self';
  -- 범위도 못 키운다: 회사 범위 역할을 만들 수 없음(staff.approve 없음)
  assert (public.oa_role_save(pg_temp.k(), pg_temp.id('kim'), '{"name":"x","company":"dada","perms":{"inq.view":"company"}}') ->> 'error') = 'NO_PERM', 'no role edit';
  -- 플랫폼 전체(all)는 사장님 말고는 못 준다
  assert not public._org_covers_role(pg_temp.id('kim'), '{"inq.view":"all"}', 'dada', null, null), 'all is root only';
  raise notice 'PASS 5 권한 키우기 막기';
end $$;

-- 6. 막기·그만둠·세션 끊기·잠금
do $$ declare r jsonb; v int; i int; begin
  v := (select session_ver from public.org_people where id = pg_temp.id('park'));
  r := public.oa_person_status(pg_temp.k(), pg_temp.id('kim'), pg_temp.id('park'), 'paused');
  assert r ->> 'ok' = 'true', 'kim pauses park ' || r::text;
  assert (public.oa_me(pg_temp.k(), pg_temp.id('park'), v) ->> 'error') = 'SESSION_OLD', 'paused logged out';
  assert (public.oa_login(pg_temp.k(), 'park', pg_temp.hash(), '') ->> 'error') = 'BAD_PASS', 'paused no login';
  assert not public._org_can(pg_temp.id('park'), 'inq.view', 'dada', null, null, pg_temp.id('park')), 'paused no perm';
  assert (public.oa_person_status(pg_temp.k(), null, pg_temp.id('park'), 'active') ->> 'ok') = 'true', 'reopen';
  assert (public.oa_person_status(pg_temp.k(), null, pg_temp.id('choi2'), 'active') ->> 'error') = 'NO_PASS', 'invited cannot be active';
  r := public.oa_person_status(pg_temp.k(), null, pg_temp.id('choi2'), 'left');
  assert r ->> 'ok' = 'true' and jsonb_array_length(r #> '{person,members}') = 0, 'left ends members';
  assert (public.oa_setup_check(pg_temp.k(), 'S' || repeat('x', 40)) ->> 'error') = 'BAD_LINK', 'link';
  assert (public.oa_person_status(pg_temp.k(), null, pg_temp.id('choi2'), 'active') ->> 'error') = 'LEFT', 'left is final';
  -- 5번 틀리면 잠금
  for i in 1..4 loop assert (public.oa_login(pg_temp.k(), 'park', 'wrong-pass-00', '1.2.3.4') ->> 'error') = 'BAD_PASS', 'wrong ' || i; end loop;
  assert (public.oa_login(pg_temp.k(), 'park', 'wrong-pass-00', '1.2.3.4') ->> 'error') = 'LOCKED', 'fifth locks';
  assert (public.oa_login(pg_temp.k(), 'park', pg_temp.hash(), '1.2.3.4') ->> 'error') = 'LOCKED', 'locked even with right pass';
  update public.org_people set locked_until = now() - interval '1 second' where id = pg_temp.id('park');
  assert (public.oa_login(pg_temp.k(), 'park', pg_temp.hash(), '1.2.3.4') ->> 'ok') = 'true', 'unlock after time';
  assert (select fail_count from public.org_people where id = pg_temp.id('park')) = 0, 'reset fails';
  -- 비밀번호 다시 정하기 링크: 로그인 끊김
  v := (select session_ver from public.org_people where id = pg_temp.id('park'));
  r := public.oa_person_setup_link(pg_temp.k(), null, pg_temp.id('park'));
  assert r ->> 'ok' = 'true' and (select session_ver from public.org_people where id = pg_temp.id('park')) = v + 1, 'reset link logs out';
  assert (public.oa_password_change(pg_temp.k(), pg_temp.id('park'), v, pg_temp.hash(), 'new-pass-5678') ->> 'error') = 'SESSION_OLD', 'change needs current session';
  assert (public.oa_password_change(pg_temp.k(), pg_temp.id('park'), v + 1, 'wrong-pass-00', 'new-pass-5678') ->> 'error') = 'BAD_OLD_PASS', 'old pass checked';
  assert (public.oa_password_change(pg_temp.k(), pg_temp.id('park'), v + 1, pg_temp.hash(), 'short') ->> 'error') = 'WEAK_PASS', 'weak new';
  assert (public.oa_password_change(pg_temp.k(), pg_temp.id('park'), v + 1, pg_temp.hash(), 'new-pass-5678') ->> 'ok') = 'true', 'change';
  assert (public.oa_login(pg_temp.k(), 'park', 'new-pass-5678', '') ->> 'ok') = 'true', 'new pass works';
  assert (public.oa_password_change(pg_temp.k(), pg_temp.id('park'), v + 2, 'new-pass-5678', pg_temp.hash()) ->> 'ok') = 'true', 'change back';
  raise notice 'PASS 6 막기·그만둠·잠금·비밀번호 다시 정하기';
end $$;

-- 7. 역할 고치기 규칙
do $$ declare r jsonb; begin
  assert (public.oa_role_save(pg_temp.k(), null, '{"id":"r-owner","name":"사장","perms":{}}') ->> 'error') = 'LOCKED_ROLE', 'owner locked';
  assert (public.oa_role_save(pg_temp.k(), null, '{"name":"x","perms":{"nope.view":"company"}}') ->> 'error') = 'BAD_PERMS', 'bad key';
  assert (public.oa_role_save(pg_temp.k(), null, '{"name":"x","perms":{"inq.view":"everyone"}}') ->> 'error') = 'BAD_PERMS', 'bad scope';
  assert (public.oa_role_save(pg_temp.k(), null, '{"name":"x","perms":{"inq.view":1}}') ->> 'error') = 'BAD_PERMS', 'bad type';
  assert (public.oa_role_save(pg_temp.k(), null, jsonb_build_object('id', 'r-leader', 'name', '팀장', 'status', 'off', 'perms', '{}'::jsonb)) ->> 'error') = 'ROLE_IN_USE', 'in use';
  r := public.oa_role_save(pg_temp.k(), null, '{"id":"r-leader","name":"팀장","about":"우리 팀 현장","perms":{"site.view":"team","site.edit":"team","sched.view":"team","cust.pii":"team","inq.view":"team"}}');
  assert r ->> 'ok' = 'true', 'edit leader';
  assert public._org_can(pg_temp.id('lee'), 'inq.view', 'dada', 'dada-main', 'dada-field1', null), 'new perm applies';
  assert (select session_ver from public.org_people where id = pg_temp.id('lee')) > 1, 'holders logged out';
  raise notice 'PASS 7 역할 고치기 규칙';
end $$;

-- 8. 가맹점: 다른 회사는 안 보인다
do $$ declare r jsonb; begin
  assert (public.oa_unit_save(pg_temp.k(), pg_temp.id('kim'), 'company', '{"id":"gm-gangnam","name":"다다철거 강남점","type":"franchise"}') ->> 'error') = 'NO_PERM', 'only root adds company';
  assert (public.oa_unit_save(pg_temp.k(), null, 'company', '{"id":"gm-gangnam","name":"다다철거 강남점","type":"franchise"}') ->> 'ok') = 'true', 'franchise';
  assert (public.oa_unit_save(pg_temp.k(), null, 'branch', '{"id":"gm-main","name":"강남 본점","company":"gm-gangnam"}') ->> 'ok') = 'true', 'franchise branch';
  r := public.oa_person_save(pg_temp.k(), null, '{"name":"정가맹","login":"jung","company":"gm-gangnam","branch":"gm-main","role":"r-owner"}');
  assert r ->> 'ok' = 'true', 'franchise owner';
  insert into t_ids values ('jung', r ->> 'id');
  perform public.oa_setup_set(pg_temp.k(), r ->> 'setup', pg_temp.hash());
  assert public._org_can(pg_temp.id('jung'), 'inq.view', 'gm-gangnam', null, null, null), 'own company';
  assert not public._org_can(pg_temp.id('jung'), 'inq.view', 'dada', null, null, null), 'not dada';
  r := public.oa_org(pg_temp.k(), pg_temp.id('jung'));
  assert r ->> 'ok' = 'true', 'jung org';
  assert not exists(select 1 from jsonb_array_elements(r -> 'people') p where p ->> 'id' = pg_temp.id('kim')), 'jung cannot see kim';
  assert not exists(select 1 from jsonb_array_elements(r -> 'companies') c where c ->> 'id' = 'dada'), 'jung cannot see dada';
  assert not exists(select 1 from jsonb_array_elements(r -> 'roles') x where x ->> 'id' = pg_temp.id('mgr_plus')), 'jung cannot see dada roles';
  assert (public.oa_person_save(pg_temp.k(), pg_temp.id('jung'), '{"name":"x","login":"x03","company":"dada","branch":"dada-main","role":"r-inbound"}') ->> 'error') = 'NO_PERM', 'jung not into dada';
  assert (public.oa_person_save(pg_temp.k(), pg_temp.id('jung'), '{"name":"강남상담","login":"gn1","company":"gm-gangnam","branch":"gm-main","role":"r-inbound"}') ->> 'ok') = 'true', 'jung adds own staff';
  assert (public.oa_role_save(pg_temp.k(), pg_temp.id('jung'), '{"name":"강남 실장","company":"gm-gangnam","perms":{"inq.view":"company"}}') ->> 'ok') = 'true', 'jung company role';
  assert (public.oa_role_save(pg_temp.k(), pg_temp.id('jung'), '{"name":"x","perms":{"inq.view":"company"}}') ->> 'error') = 'NO_PERM', 'template is root only';
  assert (public.oa_unit_save(pg_temp.k(), pg_temp.id('jung'), 'branch', '{"id":"gm-2","name":"강남 2호","company":"gm-gangnam"}') ->> 'ok') = 'true', 'jung branch';
  assert (public.oa_unit_save(pg_temp.k(), pg_temp.id('jung'), 'branch', '{"id":"dada-2","name":"x","company":"dada"}') ->> 'error') = 'NO_PERM', 'jung not dada branch';
  assert (public.oa_unit_save(pg_temp.k(), pg_temp.id('jung'), 'branch', '{"id":"dada-main","name":"뺏기","company":"gm-gangnam"}') ->> 'error') = 'BAD_ID', 'cannot steal id';
  -- 회사를 끄면 그 회사 사람은 권한이 없다
  update public.org_companies set status = 'off' where id = 'gm-gangnam';
  assert not public._org_can(pg_temp.id('jung'), 'inq.view', 'gm-gangnam', null, null, null), 'off company';
  assert (public.oa_login(pg_temp.k(), 'jung', pg_temp.hash(), '') ->> 'error') = 'BAD_PASS', 'off company no login';
  update public.org_companies set status = 'active' where id = 'gm-gangnam';
  raise notice 'PASS 8 가맹점 분리';
end $$;

-- 9. 기록
do $$ declare r jsonb; n int; begin
  r := public.oa_log_list(pg_temp.k(), null, '{}');
  assert jsonb_array_length(r -> 'items') > 10, 'root sees log';
  r := public.oa_log_list(pg_temp.k(), pg_temp.id('park'), '{}');
  assert not exists(select 1 from jsonb_array_elements(r -> 'items') x where x ->> 'actor' is distinct from pg_temp.id('park')), 'park sees only own';
  r := public.oa_log_list(pg_temp.k(), pg_temp.id('jung'), '{}');
  assert not exists(select 1 from jsonb_array_elements(r -> 'items') x where x ->> 'company' = 'dada'), 'jung no dada log';
  assert exists(select 1 from jsonb_array_elements(r -> 'items') x where x ->> 'company' = 'gm-gangnam'), 'jung own log';
  assert (public.oa_log_add(pg_temp.k(), pg_temp.id('park'), 'dada', 'lead.view', 'lead', 'L1', '{"phone":true}') ->> 'ok') = 'true', 'log add';
  assert (public.oa_log_add(pg_temp.k(), null, 'dada', 'DROP TABLE', 'lead', 'L1', '{}') ->> 'error') = 'BAD_ACTION', 'bad action';
  r := public.oa_log_list(pg_temp.k(), null, '{"type":"lead","id":"L1"}');
  assert jsonb_array_length(r -> 'items') = 1, 'filter';
  -- 사람 기록에 비밀번호 해시·링크 원문이 없다
  select count(*) into n from public.org_log where detail::text like '%$2%' or detail::text like '%pass%' or detail::text like '%"setup"%';
  assert n = 0, 'no secrets in log';
  raise notice 'PASS 9 기록';
end $$;

-- 10. 바깥(anon)에서 표를 직접 못 읽고, 내부 도우미를 못 부른다
set role anon;
do $$ begin
  begin perform 1 from public.org_people; assert false, 'anon read people'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.org_log; assert false, 'anon read log'; exception when insufficient_privilege then null; end;
  begin perform public._org_can('p-root', 'x', 'x', null, null, null); assert false, 'anon helper'; exception when insufficient_privilege then null; end;
  begin delete from public.org_log; assert false, 'anon delete log'; exception when insufficient_privilege then null; end;
  assert (public.oa_me(repeat('k', 40), null, null) ->> 'ok') = 'true', 'anon can call oa_ with key';
  raise notice 'PASS 10 바깥 접근 막힘';
end $$;
reset role;

-- 11. 화면용 정보에 비밀이 없다
do $$ declare r jsonb; begin
  r := public.oa_org(pg_temp.k(), null);
  assert r::text not like '%$2a$%' and r::text not like '%$2b$%' and r::text not like '%pass_hash%', 'no hash';
  assert r::text not like '%setup_hash%', 'no setup hash';
  raise notice 'PASS 11 화면 정보에 비밀 없음';
end $$;
