-- 직원·권한 2단계 시험(로컬 전용): 영업 연락 범위, 연락 거절, 승인(자기 요청 승인 금지), 알림 대상
\set ON_ERROR_STOP on
create temp table t_ids(name text primary key, v text);
create function pg_temp.k() returns text language sql as $$ select repeat('k', 40) $$;
create function pg_temp.id(n text) returns text language sql as $$ select v from t_ids where name = n $$;
create function pg_temp.hash() returns text language sql as $$ select 'pbkdf2$210000$c2FsdHNhbHQ$aGFzaGhhc2g' $$;
create function pg_temp.mk(n text, login text, role text) returns text language plpgsql as $$
declare r jsonb; begin
  r := public.oa_person_save(pg_temp.k(), null, jsonb_build_object('name', n, 'login', login, 'company', 'dada', 'branch', 'dada-main', 'role', role));
  perform public.oa_setup_set(pg_temp.k(), r ->> 'setup', pg_temp.hash());
  insert into t_ids values (login, r ->> 'id');
  return r ->> 'id';
end $$;
do $$ begin
  perform pg_temp.mk('영업1', 'sa1', 'r-outbound'); perform pg_temp.mk('영업2', 'sa2', 'r-outbound');
  perform pg_temp.mk('실장', 'mgr', 'r-manager'); perform pg_temp.mk('정산', 'stl', 'r-settle'); perform pg_temp.mk('상담', 'inb', 'r-inbound');
end $$;

-- 1. 영업 연락: 맡은 것만
do $$ declare r jsonb; s1 text; s2 text; begin
  r := public.oa_sales_save(pg_temp.k(), pg_temp.id('sa1'), '{"name":"예시 인테리어","kind":"interior","phone":"010-1111-2222","contact_name":"김대표","region":"마포"}');
  assert r ->> 'ok' = 'true' and r #>> '{item,owner}' = pg_temp.id('sa1'), 'own create ' || r::text;
  s1 := r ->> 'id'; insert into t_ids values ('s1', s1);
  assert (r #>> '{item,next_at}')::date = current_date, 'due today';
  r := public.oa_sales_save(pg_temp.k(), pg_temp.id('sa2'), '{"name":"예시 부동산","kind":"realty"}'); s2 := r ->> 'id'; insert into t_ids values ('s2', s2);
  r := public.oa_sales_save(pg_temp.k(), pg_temp.id('sa1'), jsonb_build_object('name', 'x', 'owner', pg_temp.id('sa2')));
  assert r #>> '{item,owner}' = pg_temp.id('sa1'), 'own-scope cannot create for others';
  assert jsonb_array_length(public.oa_sales_list(pg_temp.k(), pg_temp.id('sa1'), '{}') -> 'items') = 2, 'sa1 sees own 2';
  assert (public.oa_sales_get(pg_temp.k(), pg_temp.id('sa1'), s2) ->> 'error') = 'NOT_FOUND', 'sa1 not sa2';
  assert (public.oa_sales_save(pg_temp.k(), pg_temp.id('sa1'), jsonb_build_object('id', s2, 'name', 'x')) ->> 'error') = 'NOT_FOUND', 'sa1 cannot edit sa2';
  assert jsonb_array_length(public.oa_sales_list(pg_temp.k(), pg_temp.id('mgr'), '{}') -> 'items') = 3, 'manager sees all';
  assert jsonb_array_length(public.oa_sales_list(pg_temp.k(), pg_temp.id('inb'), '{}') -> 'items') = 0, 'inbound none';
  assert (public.oa_sales_save(pg_temp.k(), pg_temp.id('sa1'), jsonb_build_object('id', s1, 'name', '예시 인테리어', 'owner', pg_temp.id('sa2'))) ->> 'error') = 'NO_PERM', 'own cannot reassign';
  r := public.oa_sales_save(pg_temp.k(), pg_temp.id('mgr'), jsonb_build_object('id', s2, 'name', '예시 부동산', 'owner', pg_temp.id('sa1')));
  assert r #>> '{item,owner}' = pg_temp.id('sa1'), 'manager reassigns';
  assert (public.oa_sales_save(pg_temp.k(), pg_temp.id('mgr'), jsonb_build_object('id', s2, 'name', 'x', 'owner', 'pNobody00')) ->> 'error') = 'BAD_OWNER', 'bad owner';
  raise notice 'PASS 1 영업 연락 범위';
end $$;

-- 2. 연락 기록·상태·연락 거절
do $$ declare r jsonb; begin
  r := public.oa_sales_touch(pg_temp.k(), pg_temp.id('sa1'), pg_temp.id('s1'), jsonb_build_object('channel', 'call', 'result', 'no_answer', 'next_at', (current_date + 1)::text));
  assert r #>> '{item,status}' = 'new' and (r #>> '{item,next_at}')::date = current_date + 1, 'no answer';
  r := public.oa_sales_touch(pg_temp.k(), pg_temp.id('sa1'), pg_temp.id('s1'), jsonb_build_object('result', 'interested', 'memo', '견적 원함', 'next_at', (current_date + 7)::text));
  assert r #>> '{item,status}' = 'interested' and (r #>> '{item,touches}')::int = 2, 'interested';
  r := public.oa_sales_get(pg_temp.k(), pg_temp.id('sa1'), pg_temp.id('s1'));
  assert jsonb_array_length(r -> 'log') = 2 and r #>> '{log,0,memo}' = '견적 원함', 'log order';
  r := public.oa_sales_touch(pg_temp.k(), pg_temp.id('sa1'), pg_temp.id('s2'), '{"result":"refused","dnc":true}');
  assert r #>> '{item,status}' = 'refused' and (r #>> '{item,dnc}')::boolean and r #>> '{item,next_at}' is null, 'refused dnc';
  assert (public.oa_sales_touch(pg_temp.k(), pg_temp.id('sa1'), pg_temp.id('s2'), '{"result":"talked"}') ->> 'error') = 'DNC', 'no contact after dnc';
  assert (public.oa_sales_touch(pg_temp.k(), pg_temp.id('sa1'), pg_temp.id('s1'), '{"result":"hack"}') ->> 'error') = 'BAD_INPUT', 'bad result';
  -- 연락처 권한이 없는 사람(정산)은 영업 보기 권한도 없음. 실장은 연락처 보임.
  r := public.oa_sales_get(pg_temp.k(), pg_temp.id('mgr'), pg_temp.id('s1'));
  assert r #>> '{item,phone}' = '01011112222', 'manager sees phone';
  raise notice 'PASS 2 연락 기록·연락 거절';
end $$;

-- 3. 승인: 정산 직원이 지급 요청 → 사장님 승인, 자기 요청 승인 금지, 중복 요청 금지
do $$ declare r jsonb; aid bigint; begin
  r := public.oa_approval_request(pg_temp.k(), pg_temp.id('stl'), 'pay', 'dada', 'pX:2026-11', '예시 11월 지급', 150000, '{"partner":"pX","month":"2026-11"}', '', null, null);
  assert r ->> 'ok' = 'true', 'request ' || r::text; aid := (r ->> 'id')::bigint; insert into t_ids values ('a1', aid::text);
  assert (public.oa_approval_request(pg_temp.k(), pg_temp.id('stl'), 'pay', 'dada', 'pX:2026-11', 'x', 1, '{}', '', null, null) ->> 'error') = 'ALREADY', 'one open';
  assert (public.oa_approval_request(pg_temp.k(), pg_temp.id('inb'), 'pay', 'dada', 'pY:2026-11', 'x', 1, '{}', '', null, null) ->> 'error') = 'NO_PERM', 'inbound cannot request pay';
  assert (public.oa_approval_request(pg_temp.k(), pg_temp.id('stl'), 'nope', 'dada', 'x', 'x', 1, '{}', '', null, null) ->> 'error') = 'BAD_KIND', 'kind';
  -- 실장도 지급 승인 권한이 없음
  assert (public.oa_approval_decide(pg_temp.k(), pg_temp.id('mgr'), aid, 'approve', '') ->> 'error') = 'NO_PERM', 'manager cannot approve pay';
  assert not exists(select 1 from jsonb_array_elements(public.oa_approval_list(pg_temp.k(), pg_temp.id('mgr'), '{}') -> 'items') x), 'manager does not see pay';
  assert jsonb_array_length(public.oa_approval_list(pg_temp.k(), pg_temp.id('stl'), '{}') -> 'items') = 1, 'requester sees own';
  assert (public.oa_approval_list(pg_temp.k(), null, '{}') #>> '{items,0,canDecide}')::boolean, 'root can decide';
  assert (public.oa_approval_done(pg_temp.k(), pg_temp.id('stl'), aid) ->> 'error') = 'NOT_APPROVED', 'not done before approve';
  r := public.oa_approval_decide(pg_temp.k(), null, aid, 'approve', '확인');
  assert r ->> 'ok' = 'true' and r ->> 'kind' = 'pay', 'root approves';
  assert (public.oa_approval_decide(pg_temp.k(), null, aid, 'reject', '') ->> 'error') = 'NOT_PENDING', 'decided once';
  assert (public.oa_approval_done(pg_temp.k(), pg_temp.id('stl'), aid) ->> 'ok') = 'true', 'done';
  -- 지급 승인 권한을 가진 역할에게 맡겨도 자기 요청은 자기가 승인 못 함
  perform public.oa_role_save(pg_temp.k(), null, '{"id":"r-settle","name":"정산","perms":{"settle.view":"company","settle.edit":"company","pay.view":"company","pay.edit":"company","pay.approve":"company","ptn.view":"company","contract.view":"company","money.view":"company"}}');
  r := public.oa_approval_request(pg_temp.k(), pg_temp.id('stl'), 'pay', 'dada', 'pX:2026-12', '예시 12월', 200000, '{}', '', null, null);
  assert (public.oa_approval_decide(pg_temp.k(), pg_temp.id('stl'), (r ->> 'id')::bigint, 'approve', '') ->> 'error') = 'OWN_REQUEST', 'no self approve';
  assert (public.oa_approval_decide(pg_temp.k(), pg_temp.id('mgr'), (r ->> 'id')::bigint, 'cancel', '') ->> 'error') = 'NO_PERM', 'only requester cancels';
  assert (public.oa_approval_decide(pg_temp.k(), pg_temp.id('stl'), (r ->> 'id')::bigint, 'cancel', '') ->> 'ok') = 'true', 'cancel own';
  -- 상담 지우기 요청: 상담 직원(맡은 것만) → 실장(inq.approve 회사) 승인
  r := public.oa_approval_request(pg_temp.k(), pg_temp.id('inb'), 'lead.delete', 'dada', 'LeadXYZ', '상담 지우기', null, '{}', '중복', 'dada-main', pg_temp.id('inb'));
  assert r ->> 'ok' = 'true', 'lead delete request ' || r::text;
  assert (public.oa_approval_request(pg_temp.k(), pg_temp.id('inb'), 'lead.delete', 'dada', 'LeadOther', 'x', null, '{}', '', 'dada-main', pg_temp.id('sa1')) ->> 'error') = 'NO_PERM', 'not others lead';
  assert (public.oa_approval_decide(pg_temp.k(), pg_temp.id('mgr'), (r ->> 'id')::bigint, 'approve', '') ->> 'ok') = 'true', 'manager approves lead delete';
  raise notice 'PASS 3 요청하고 승인하기';
end $$;

-- 4. 알림 대상 목록, 기록
do $$ declare r jsonb; begin
  r := public.oa_people_perms(pg_temp.k());
  assert jsonb_array_length(r -> 'people') = 5, 'active staff';
  assert not (r::text like '%pbkdf2%'), 'no hash';
  assert exists(select 1 from public.org_log where action = 'approval.approve') and exists(select 1 from public.org_log where action = 'sales.dnc'), 'logged';
  raise notice 'PASS 4 알림 대상·기록';
end $$;

set role anon;
do $$ begin
  begin perform 1 from public.sales_targets; assert false, 'anon read'; exception when insufficient_privilege then null; end;
  begin perform 1 from public.org_approvals; assert false, 'anon read'; exception when insufficient_privilege then null; end;
  begin update public.org_approvals set status = 'approved'; assert false, 'anon write'; exception when insufficient_privilege then null; end;
  raise notice 'PASS 5 바깥 접근 막힘';
end $$;
reset role;
