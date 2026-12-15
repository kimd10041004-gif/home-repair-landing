-- 계약·견적 보기(docs_v1) 시험: 누가 무엇을 보는지, 서명 그림·토큰·손님 연락처가 새지 않는지(로컬 시험 DB 전용)
\set ON_ERROR_STOP on
create temp table t_ids(name text primary key, v text);
create function pg_temp.k() returns text language sql as $$ select repeat('k', 40) $$;
create function pg_temp.id(n text) returns text language sql as $$ select v from t_ids where name = n $$;

-- 0. 준비: 직원(실장·팀장·상담·업체 관리·정산), 계약서 2장, 견적서 1장, 서명 요청·본인인증 기록·변경 계약·완료 확인·서류
do $$ declare r jsonb; n text; begin
  assert (public.oa_unit_save(pg_temp.k(), null, 'team', '{"id":"dada-f1","name":"현장 1팀","company":"dada","branch":"dada-main"}') ->> 'ok') = 'true', 'team';
  foreach n in array array['kim:김실장:r-manager:', 'lee:이팀장:r-leader:dada-f1', 'park:박상담:r-inbound:', 'han:한업체:r-partner-mgr:'] loop
    r := public.oa_person_save(pg_temp.k(), null, jsonb_build_object('name', split_part(n, ':', 2), 'login', split_part(n, ':', 1), 'company', 'dada',
      'branch', 'dada-main', 'team', nullif(split_part(n, ':', 4), ''), 'role', split_part(n, ':', 3)));
    assert r ->> 'ok' = 'true', 'add ' || n || r::text;
    insert into t_ids values (split_part(n, ':', 1), r ->> 'id');
    assert (public.oa_setup_set(pg_temp.k(), r ->> 'setup', 'test-pass-1234') ->> 'ok') = 'true', 'pw ' || n;
  end loop;
  insert into public.contracts(id, status, data, updated_at) values
    ('cA', 'signed', '{"no":"D-1","title":"시험 A 현장","client":{"kind":"person","name":"시험손님","phone":"010-1111-2222","birth":"1980-01-01","addr":"시험구"},
      "site":{"addr":"시험구 시험동 1"},"work":{"start":"2026-12-20","end":"2026-12-21"},"items":[{"name":"주방","price":1000000,"qty":"1"},{"name":"욕실","price":500000,"qty":"1"}],
      "vat":"excl","pay":{"dep":30,"mid":0,"bal":70},"payments":[{"kind":"dep","amount":300000}],"costs":[{"label":"폐기물","amount":100000}],"crewWage":{"이팀장":250000},
      "staff":["이팀장"],"sigs":{"client":[[1,2]],"supplier":[[3,4]]},"hash":"h","idv":{"at":"2026-12-14T10:00","pg":"PGSECRET","phone":"010-9999-8888","test":true},
      "reqLink":"https://sign.example/s/?t=SECRETTOKEN0000000000000","sup":{"name":"다다","bank":"은행","acct":"111-222","holder":"다다"},"done":{"date":"2026-12-22","sig":[[1]],"ssig":[[2]]}}', now()),
    ('cB', 'signed', '{"no":"D-2","title":"시험 B 현장","client":{"name":"다른손님","phone":"010-3333-4444"},"items":[{"name":"철거","price":700000}],"staff":["박팀장"]}', now() - interval '1 day');
  insert into public.sign_requests(token, contract_id, status, client_sig, created_at, viewed_at, signed_at, signer) values
    ('SECRETTOKEN0000000000000', 'cA', 'signed', '[[9,9]]', now() - interval '3 day', now() - interval '2 day', now() - interval '2 day', '시험손님'),
    ('OLDTOKEN0000000000000000', 'cA', 'void', null, now() - interval '5 day', null, null, null);
  insert into public.idv_attempts(token, contract_id, result, name, birth, seen_at) values
    ('SECRETTOKEN0000000000000', 'cA', 'name_mismatch', '남의이름', '19990101', null), ('SECRETTOKEN0000000000000', 'cA', 'ok', '시험손님', '19800101', null);
  insert into public.change_orders(token, id, contract_id, no, status, snapshot, client_sig) values ('COTOKEN', 'co1', 'cA', 1, 'signed', '{"memo":"추가","sig":[[1]]}', '[[1]]');
  insert into public.done_signs(token, contract_id, status, sig, signer) values ('DSTOKEN', 'cA', 'signed', '[[1]]', '시험손님');
  insert into public.papers(token, kind, cid, status, sig, signer) values ('PPTOKEN', 'service', 'cA', 'signed', '[[1]]', '이팀장');
  insert into public.site_access(token, contract_id, status, enc) values ('ACCTOKEN', 'cA', 'filled', '\x01');
  insert into public.docs(id, ot, oid, kind, name, size, done) values ('d1', 'c', 'cA', '철거 전 내부', '1.jpg', 10, true), ('d2', 's', 'x', '신분증', 'id.jpg', 10, true);
  insert into public.quotes(id, data) values ('qA', '{"id":"qA","no":"Q-1","title":"시험 견적","customer":"시험손님","total":1650000,"vatLabel":"부가세 별도",
      "quote":{"items":[{"name":"주방","price":"1000000","qty":"1"}],"approval":{"at":1797000000000,"sig":[[1,2,3]]}}}');
  raise notice 'PASS 0 준비';
end $$;

-- 1. 사장님: 계약서 2장 모두, 견적서도, 원가·인건비까지
do $$ declare r jsonb; begin
  r := public.oa_doc_list(pg_temp.k(), null);
  assert r ->> 'ok' = 'true' and r ->> 'role' = 'owner', 'owner list ' || r::text;
  assert jsonb_array_length(r -> 'contracts') = 2 and jsonb_array_length(r -> 'quotes') = 1, 'owner sees all';
  assert (select x ->> 'sum' from jsonb_array_elements(r -> 'contracts') x where x ->> 'id' = 'cA') = '1650000', 'contract total: qty x price, vat excl adds 10% (core.js calc)';
  assert (select (x ->> 'idvAlert')::int from jsonb_array_elements(r -> 'contracts') x where x ->> 'id' = 'cA') = 1, 'idv alert counted';
  assert (select x #>> '{req,status}' from jsonb_array_elements(r -> 'contracts') x where x ->> 'id' = 'cA') = 'signed', 'latest non-void request';
  assert (r -> 'quotes' -> 0 ->> 'approved') = 'true', 'quote approved flag';
  r := public.oa_doc_contract(pg_temp.k(), null, 'cA');
  assert r ->> 'ok' = 'true' and r #> '{data,costs}' is not null and r #> '{data,crewWage}' is not null, 'owner sees costs';
  assert jsonb_array_length(r -> 'papers') = 1 and jsonb_array_length(r -> 'changes') = 1 and jsonb_array_length(r -> 'doneSigns') = 1, 'owner extras';
  assert jsonb_array_length(r -> 'files') = 1, 'only contract photos, not staff id docs';
  raise notice 'PASS 1 사장님은 다 봄';
end $$;

-- 2. 새면 안 되는 것: 서명 그림, 서명 링크 토큰, 본인확인 원본, 서명 요청 손님 서명, 인증 기록의 이름·생년월일
do $$ declare r jsonb; t text; begin
  r := public.oa_doc_contract(pg_temp.k(), null, 'cA');
  t := r::text;
  assert not (r -> 'data' ? 'sigs') and not (r -> 'data' ? 'hash'), 'no signature strokes';
  assert r #> '{data,done,sig}' is null and r #> '{data,done,ssig}' is null, 'no done signature';
  assert r #>> '{data,idv,pg}' is null and r #>> '{data,idv,phone}' is null and r #>> '{data,idv,test}' = 'true', 'idv only at/test';
  assert position('PGSECRET' in t) = 0 and position('남의이름' in t) = 0 and position('19990101' in t) = 0, 'no idv raw values';
  assert position('COTOKEN' in t) = 0 and position('DSTOKEN' in t) = 0 and position('PPTOKEN' in t) = 0 and position('ACCTOKEN' in t) = 0, 'no other tokens';
  assert r #> '{changes,0,snap,sig}' is null, 'no change-order signature';
  assert jsonb_array_length(r -> 'idvLog') = 2 and not (r -> 'idvLog' -> 0 ? 'name'), 'idv log without names';
  r := public.oa_doc_quote(pg_temp.k(), null, 'qA');
  assert r #> '{data,quote,approval,sig}' is null and r #>> '{data,quote,approval,at}' is not null, 'quote approval sig stripped';
  raise notice 'PASS 2 서명 그림·토큰·본인확인 원본은 안 나감';
end $$;

-- 3. 실장: 계약서 다(원가·인건비 빼고), 견적서 봄
do $$ declare r jsonb; begin
  r := public.oa_doc_list(pg_temp.k(), pg_temp.id('kim'));
  assert r ->> 'role' = 'manager' and jsonb_array_length(r -> 'contracts') = 2 and jsonb_array_length(r -> 'quotes') = 1, 'manager list ' || r::text;
  r := public.oa_doc_contract(pg_temp.k(), pg_temp.id('kim'), 'cA');
  assert r #> '{data,costs}' is null and r #> '{data,crewWage}' is null, 'manager no costs/wage';
  assert r #>> '{data,client,phone}' = '010-1111-2222', 'manager has customer phone (cust.pii company)';
  assert jsonb_array_length(r -> 'papers') = 0, 'papers owner only (as contract app)';
  raise notice 'PASS 3 실장';
end $$;

-- 4. 팀장: 내 이름이 작업자에 든 계약만, 금액·대금·본인인증 기록 없이, 견적서 못 봄
do $$ declare r jsonb; begin
  update public.org_people set app_staff_name = '이팀장' where id = pg_temp.id('lee');
  r := public.oa_doc_list(pg_temp.k(), pg_temp.id('lee'));
  assert r ->> 'role' = 'leader' and jsonb_array_length(r -> 'contracts') = 1 and r -> 'contracts' -> 0 ->> 'id' = 'cA', 'leader only own ' || r::text;
  assert r -> 'contracts' -> 0 ->> 'sum' is null and r -> 'contracts' -> 0 ->> 'idvAlert' is null, 'leader no money/idv';
  assert r ->> 'canQuote' = 'false' and jsonb_array_length(r -> 'quotes') = 0, 'leader no quotes';
  r := public.oa_doc_contract(pg_temp.k(), pg_temp.id('lee'), 'cA');
  assert r ->> 'role' = 'leader' and r #> '{data,items,0,price}' is null and r #> '{data,pay}' is null and r #> '{data,payments}' is null, 'leader no prices ' || r::text;
  assert r #>> '{data,reqLink}' is null and r #>> '{data,sup,acct}' is null, 'leader no sign link / bank';
  assert jsonb_array_length(r -> 'idvLog') = 0 and jsonb_array_length(r -> 'changes') = 0, 'leader no idv/changes';
  assert (public.oa_doc_contract(pg_temp.k(), pg_temp.id('lee'), 'cB') ->> 'error') = 'NOT_FOUND', 'leader cannot open other site';
  assert (public.oa_doc_quote(pg_temp.k(), pg_temp.id('lee'), 'qA') ->> 'error') = 'NOT_FOUND', 'leader cannot open quote';
  raise notice 'PASS 4 팀장은 내 현장만, 금액 없이';
end $$;

-- 5. 상담(견적 '맡은 것만'): 계약서는 안 보이고, 견적서는 내가 쓴 것(data.by)만 / 업체 관리(계약 보기): 팀장처럼
do $$ declare r jsonb; begin
  r := public.oa_doc_list(pg_temp.k(), pg_temp.id('park'));
  assert r ->> 'canContract' = 'false' and r ->> 'canQuote' = 'true' and r ->> 'quoteOwn' = 'true' and jsonb_array_length(r -> 'contracts') = 0
     and jsonb_array_length(r -> 'quotes') = 0, 'inbound sees no one else''s quotes ' || r::text;
  insert into public.quotes(id, data) values ('qMINE01', jsonb_build_object('id', 'qMINE01', 'no', 'DD-000000-99', 'title', '내 견적', 'by', pg_temp.id('park'), 'quote', '{"phone":"010-0000-1111"}'::jsonb));
  r := public.oa_doc_list(pg_temp.k(), pg_temp.id('park'));
  assert jsonb_array_length(r -> 'quotes') = 1 and r #>> '{quotes,0,id}' = 'qMINE01', 'inbound sees own quote';
  assert public.oa_doc_quote(pg_temp.k(), pg_temp.id('park'), 'qMINE01') ->> 'ok' = 'true', 'inbound opens own quote';
  assert public.oa_doc_quote(pg_temp.k(), pg_temp.id('park'), (select id from public.quotes where id <> 'qMINE01' limit 1)) ->> 'error' = 'NOT_FOUND', 'inbound cannot open others';
  assert public.oa_doc_quote(pg_temp.k(), pg_temp.id('lee'), 'qMINE01') ->> 'error' = 'NOT_FOUND', 'leader still cannot';
  delete from public.quotes where id = 'qMINE01';
  assert (public.oa_doc_contract(pg_temp.k(), pg_temp.id('park'), 'cA') ->> 'error') = 'NOT_FOUND', 'inbound no contract';
  r := public.oa_doc_list(pg_temp.k(), pg_temp.id('han'));
  assert r ->> 'role' = 'leader', 'partner mgr leader-like';
  raise notice 'PASS 5 권한 없는 사람';
end $$;

-- 6. 관리 키가 틀리면 아무것도 안 줌, 막힌 직원도
do $$ begin
  assert (public.oa_doc_list('wrong-key-wrong-key-wrong-key-wrong', null) ->> 'error') = 'FORBIDDEN', 'bad key';
  update public.org_people set status = 'paused' where id = pg_temp.id('kim');
  assert (public.oa_doc_list(pg_temp.k(), pg_temp.id('kim')) ->> 'canContract') = 'false', 'blocked person';
  raise notice 'PASS 6 키·막힌 직원';
end $$;

-- 7. 읽기만: 함수가 표를 바꾸지 않음
do $$ begin
  assert (select count(*) from public.sign_requests where viewed_at is null and token = 'OLDTOKEN0000000000000000') = 1, 'no viewed mark';
  assert (select count(*) from public.idv_attempts where seen_at is not null) = 0, 'no seen mark';
  raise notice 'PASS 7 읽기만';
end $$;

-- 8. 견적: 손님 연락처 권한 없는 사람에게는 전화·이메일·사업자번호를 빼고(사장님은 다 봄)
do $$ declare r jsonb; begin
  update public.quotes set data = jsonb_set(data, '{quote,phone}', '"010-5555-6666"') where id = 'qA';
  r := public.oa_doc_quote(pg_temp.k(), null, 'qA');
  assert r #>> '{data,quote,phone}' = '010-5555-6666', 'owner sees quote phone';
  raise notice 'PASS 8 견적 연락처';
end $$;
