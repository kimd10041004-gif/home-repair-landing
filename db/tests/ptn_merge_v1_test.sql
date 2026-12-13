-- 합치기 뒤 확인 (로컬 시험 DB). 실패하면 assert가 멈춘다.
\set ON_ERROR_STOP 1
do $$
declare k text := repeat('k', 40); r jsonb; r2 jsonb; tok text; tok2 text; jid text; uid text; cid text; n int;
begin
  -- 1. 관리 키 없으면 막힘
  assert public.pa_org_list('wrong-key-xxxxxxxxxxxxxxxxxxxxxxxxxxxx')->>'error' = 'FORBIDDEN', 'pa_org_list 잘못된 키';
  assert public.pa_ptn_invite('x', 'p3company01', '{}')->>'error' = 'FORBIDDEN', 'pa_ptn_invite 잘못된 키';
  -- 2. 홈페이지 명부 = 업체용 사이트 명부
  r := public.pa_org_list(k); r2 := public.op_ptn_list('S.owner');
  assert r->>'ok' = 'true' and r2->>'ok' = 'true', 'list ok';
  assert r->'data' = r2->'data', '두 입구 명부가 같아야 함';
  assert jsonb_array_length(r->'data') = 5, '업체 5곳';
  assert (select (x->>'jobs')::int from jsonb_array_elements(r->'data') x where x->>'id' = 'p3company01') = 3, '3컴퍼니 일감 3건(다른 이름 포함)';
  assert (select (x->>'jobs_amount')::numeric from jsonb_array_elements(r->'data') x where x->>'id' = 'p3company01') = 1567000, '3컴퍼니 일감 금액 156.7만';
  assert jsonb_array_length(r->'found') = 1 and r->'found'->0->>'co' = '새벽인테리어', '미분류 업체 1곳';
  assert (r->>'idv_live')::boolean = false, '본인인증 시험 모드';
  raise notice 'PASS 1-2 명부 읽기';
  -- 3. 등록·수정 검증
  assert public.pa_org_save(k, '{"kind":"nope","name":"x"}')->>'error' = 'BAD_KIND', 'bad kind';
  assert public.pa_org_save(k, '{"kind":"client","name":""}')->>'error' = 'BAD_NAME', 'bad name';
  assert public.pa_org_save(k, '{"kind":"client","name":"a","phone":"abc"}')->>'error' = 'BAD_PHONE', 'bad phone';
  r := public.pa_org_save(k, '{"kind":"client","name":"한빛상가관리","phone":"010-1234-5678","test":true}');
  assert r->>'ok' = 'true' and r->>'data' = r->>'id', 'client 등록';
  cid := r->>'id';
  assert (select settle->>'mode' from public.ptn_partners where id = cid) = 'discount', '고객사 기본 정산 = 할인';
  assert exists(select 1 from public.ptn_log where ref = cid and ev = 'partner.create' and detail->>'by' = 'homepage'), '등록 기록(by homepage)';
  raise notice 'PASS 3 등록';
  -- 4. 업체 계정
  r := public.pa_user_save(k, jsonb_build_object('org_id', cid, 'login', 'hanbit', 'name', '김담당', 'pass', 'pass12345'));
  assert r->>'ok' = 'true', '고객사 계정 발급: ' || r::text; uid := r->>'data';
  assert public.pa_user_save(k, '{"org_id":"pfZ9daFrEJnt","login":"subcon1","name":"외주","pass":"pass12345"}')->>'error' = 'NO_PORTAL', '외주는 업체 화면 없음';
  assert public.pa_user_save(k, jsonb_build_object('org_id', cid, 'login', 'hanbit', 'name', 'x', 'pass', 'pass12345'))->>'error' = 'LOGIN_TAKEN', '아이디 중복';
  assert public.pa_user_save(k, jsonb_build_object('org_id', 'nope00', 'login', 'zzz', 'name', 'x', 'pass', 'pass12345'))->>'error' = 'NOT_FOUND', '없는 업체';
  assert public.pa_user_save(k, jsonb_build_object('org_id', cid, 'login', 'hb2', 'name', 'x', 'pass', 'short'))->>'error' = 'WEAK_PASS', '짧은 비번';
  assert exists(select 1 from public.ptn_log where ref = cid and ev = 'account.create'), '계정 발급 기록';
  raise notice 'PASS 4 계정';
  -- 5. 업체 로그인: 할인율은 정산 조건에서
  assert public.partner_signin('hanbit', 'wrong', 'x')->>'error' = 'BAD_PASS', '틀린 비번';
  r := public.partner_signin('hanbit', 'pass12345', 'test');
  assert r->>'ok' = 'true', 'signin: ' || r::text; tok := r->>'session';
  assert (r->'me'->>'discount_pct')::int = 10 and r->'me'->>'kind' = 'client' and (r->'me'->>'joined')::boolean = false and r->'me'->>'org_name' = '한빛상가관리', 'me 내용: ' || (r->'me')::text;
  r := public.pa_user_save(k, '{"org_id":"pHSo1urkLAOx","login":"jobg","name":"일감담당","pass":"pass12345"}'); assert r->>'ok' = 'true';
  r := public.partner_signin('jobg', 'pass12345', 'test'); tok2 := r->>'session';
  assert (r->'me'->>'discount_pct')::int = 0 and (r->'me'->>'joined')::boolean = true, '일감 주는 업체는 할인 0, 가입 완료';
  raise notice 'PASS 5 로그인';
  -- 6. 현장 요청 → 관리 목록
  r := public.partner_job_save(tok, '{"title":"2층 상가 원상복구","addr":"서울 마포구","type":"store","py":30}');
  assert r->>'ok' = 'true', 'job save: ' || r::text; jid := r->>'data';
  r := public.partner_home(tok); assert jsonb_array_length(r->'jobs') = 1, 'home에 현장 1건';
  r := public.pa_job_list(k);
  assert r->'data'->0->>'org_name' = '한빛상가관리' and r->'data'->0->>'org_kind' = 'client', 'pa_job_list 업체 이름·종류';
  assert (select (x->>'open_jobs')::int from jsonb_array_elements(public.pa_org_list(k)->'data') x where x->>'id' = cid) = 1, '명부에 진행 현장 1';
  assert public.pa_job_update(k, jid, '{"status":"quoted","quote_total":"1500000"}')->>'ok' = 'true', '견적 보냄';
  raise notice 'PASS 6 현장 요청';
  -- 7. 중지하면 로그인 끊김
  r := public.pa_org_save(k, jsonb_build_object('id', cid, 'status', 'stopped'));
  assert r->>'ok' = 'true', 'stop';
  assert public.partner_home(tok)->>'error' = 'BAD_SESSION', '중지 뒤 세션 끊김';
  assert public.partner_signin('hanbit', 'pass12345', 'x')->>'error' = 'PAUSED', '중지 뒤 로그인 막힘';
  r := public.pa_org_save(k, jsonb_build_object('id', cid, 'status', 'invited')); assert r->>'ok' = 'true';
  assert public.partner_signin('hanbit', 'pass12345', 'x')->>'ok' = 'true', '다시 열면 로그인';
  -- 종류를 외주로 바꾸면 업체 화면 닫힘
  r := public.pa_org_save(k, '{"id":"pHSo1urkLAOx","kind":"subcon"}'); assert r->>'ok' = 'true';
  assert public.partner_home(tok2)->>'error' = 'BAD_SESSION', '외주로 바꾸면 세션 끊김';
  r := public.pa_org_save(k, '{"id":"pHSo1urkLAOx","kind":"jobgiver"}'); assert r->>'ok' = 'true';
  raise notice 'PASS 7 중지';
  -- 8. 가입 링크
  assert public.pa_ptn_invite(k, 'p3company01', '{}')->>'error' = 'IDV_TEST_MODE', '실제 업체는 본인인증 실모드 전 링크 없음';
  r := public.pa_ptn_invite(k, cid, '{"biz":false,"idv":false}');
  assert r->>'ok' = 'true' and length(r->>'token') >= 20, 'invite: ' || r::text;
  assert (select snapshot->'req'->>'biz' from public.ptn_joins where token = r->>'token') = 'false', '시험 업체는 조회 끌 수 있음';
  r2 := public.pa_ptn_invite(k, cid, '{}');
  assert (select status from public.ptn_joins where token = r->>'token') = 'void', '새 링크 만들면 이전 링크 닫힘';
  update public.owner set settings = settings || '{"ptnIdvLive":true}' where id = 1;
  r := public.pa_ptn_invite(k, 'p3company01', '{"biz":false,"idv":false}');
  assert r->>'ok' = 'true' and (select snapshot->'req'->>'idv' from public.ptn_joins where token = r->>'token') = 'true', '실제 업체는 인증 못 끔';
  update public.ptn_joins set status = 'void' where token = r->>'token';
  update public.owner set settings = settings || '{"ptnIdvLive":false}' where id = 1;
  raise notice 'PASS 8 가입 링크';
  -- 9. 월 정산서
  assert public.pa_ptn_stmt_make(k, cid, '2026-12', null)->>'error' = 'NOT_JOINED', '가입 전 정산서 없음';
  assert public.pa_ptn_stmt_make(k, 'pHSo1urkLAOx', '2026-13', null)->>'error' = 'BAD_MONTH', '잘못된 달';
  r := public.pa_ptn_stmt_make(k, 'pHSo1urkLAOx', '2026-12', '[{"date":"2026-12-03","title":"A","amount":607000},{"date":"2026-12-10","title":"B","amount":790000,"paid":true}]');
  assert r->>'ok' = 'true' and (r->'totals'->>'calc')::numeric = 139700 and (r->'totals'->>'count')::int = 2, 'stmt: ' || r::text;
  r2 := public.op_ptn_stmt_make('S.owner', 'pHSo1urkLAOx', '2026-12', '[{"date":"2026-12-03","title":"A","amount":607000},{"date":"2026-12-10","title":"B","amount":790000,"paid":true}]');
  assert r2->'totals' = r->'totals', '두 입구 정산 계산 같음';
  assert (select status from public.ptn_statements where token = r->>'token') = 'void', '같은 달 다시 만들면 이전 것 무효';
  raise notice 'PASS 9 정산서';
  -- 10. 증거 기록
  r := public.pa_ptn_evidence(k, 'pHSo1urkLAOx');
  assert r->>'ok' = 'true' and jsonb_array_length(r->'users') = 1 and jsonb_array_length(r->'statements') = 1, 'evidence: ' || (r - 'log' - 'joins' - 'partner')::text;
  assert (select count(*) from jsonb_array_elements(r->'log') l where l->>'ev' = 'stmt.make') = 2, '정산서 기록 2번';
  assert public.pa_ptn_evidence(k, 'nope00')->>'error' = 'NOT_FOUND', '없는 업체';
  raise notice 'PASS 10 증거';
  -- 11. 업체용 사이트 입구는 그대로
  assert public.op_ptn_list('bad')->>'error' = 'BAD_SESSION', 'op 세션 확인 그대로';
  r := public.op_ptn_save('S.owner', '{"kind":"referrer","name":"동네부동산"}');
  assert r->>'ok' = 'true' and exists(select 1 from public.ptn_log where ref = r->>'id' and detail->>'by' = 'dada'), 'op 등록 기록 by dada';
  raise notice 'PASS 11 업체용 사이트';
end $$;
-- 12. 권한
select 'anon _ptn_list_do' t, has_function_privilege('anon', 'public._ptn_list_do()', 'execute') v
union all select 'anon _ptn_save_do', has_function_privilege('anon', 'public._ptn_save_do(text,jsonb)', 'execute')
union all select 'anon pa_ptn_invite', has_function_privilege('anon', 'public.pa_ptn_invite(text,text,jsonb)', 'execute')
union all select 'anon pa_org_list', has_function_privilege('anon', 'public.pa_org_list(text)', 'execute')
union all select 'anon op_ptn_list', has_function_privilege('anon', 'public.op_ptn_list(text)', 'execute');
