-- 계약·견적 3단계(docs_v3) 시험: 업체별 견적 기준 저장·검사·권한·견적서 쓰는 사람에게 주는 목록(로컬 시험 DB 전용)
\set ON_ERROR_STOP on
create temp table t3(name text primary key, v text);
create function pg_temp.k() returns text language sql as $$ select repeat('k', 40) $$;
create function pg_temp.id(n text) returns text language sql as $$ select v from t3 where name = n $$;

-- 0. 준비: 시험 업체 3곳(보통·멈춤·시험용), 직원(실장·상담·영업·팀장)
do $$ declare r jsonb; n text; begin
  insert into public.ptn_partners(id, kind, name, status, is_test) values
    ('pQR0001', 'jobgiver', '시험 일감업체', 'active', false),
    ('pQR0002', 'client', '멈춘 고객사', 'stopped', false),
    ('pQR0003', 'client', '시험용 고객사', 'active', true) on conflict do nothing;
  foreach n in array array['kim3:김실장3:r-manager', 'park3:박상담3:r-inbound', 'jung3:정영업3:r-outbound', 'lee3:이팀장3:r-leader'] loop
    r := public.oa_person_save(pg_temp.k(), null, jsonb_build_object('name', split_part(n, ':', 2), 'login', split_part(n, ':', 1), 'company', 'dada',
      'branch', 'dada-main', 'role', split_part(n, ':', 3)));
    assert r ->> 'ok' = 'true', 'add ' || n || r::text;
    insert into t3 values (split_part(n, ':', 1), r ->> 'id');
    assert (public.oa_setup_set(pg_temp.k(), r ->> 'setup', 'test-pass-1234') ->> 'ok') = 'true', 'pw ' || n;
  end loop;
  raise notice 'PASS 0 준비';
end $$;

-- 1. 모양 검사: 맞는 값은 정리, 틀린 값은 통째로 거절
do $$ begin
  assert public._ptn_qrule_clean('{"prices":{"aptFull":65000,"entry":0},"discountPct":7.5,"entry":"waive","vat":"add","roundDown":true,"stages":"50,50","validDays":"30","note":"  협력 단가  "}')
    = '{"prices":{"aptFull":65000,"entry":0},"discountPct":7.5,"entry":"waive","vat":"add","roundDown":true,"stages":"50,50","validDays":"30","note":"협력 단가"}'::jsonb, 'clean ok';
  assert public._ptn_qrule_clean('{"entry":"keep","discountPct":0,"note":""}') = '{}'::jsonb, 'defaults drop';
  assert public._ptn_qrule_clean('{"discountPct":60}') is null, 'pct > 50';
  assert public._ptn_qrule_clean('{"discountPct":1.25}') is null, 'pct two decimals';
  assert public._ptn_qrule_clean('{"prices":{"a":1}}') is null, 'short key';
  assert public._ptn_qrule_clean('{"prices":{"aptFull":-1}}') is null, 'negative';
  assert public._ptn_qrule_clean('{"prices":{"aptFull":1.5}}') is null, 'fraction';
  assert public._ptn_qrule_clean('{"prices":{"aptFull":"70000"}}') is null, 'string price';
  assert public._ptn_qrule_clean('{"stages":"20,80"}') is null, 'unknown stage';
  assert public._ptn_qrule_clean('{"vat":"half"}') is null, 'vat';
  assert public._ptn_qrule_clean('{"evil":1}') is null, 'unknown key';
  assert public._ptn_qrule_clean(jsonb_build_object('note', repeat('가', 201))) is null, 'note too long';
  raise notice 'PASS 1 모양 검사';
end $$;

-- 2. 권한: 사장님·실장은 저장, 상담·영업·팀장은 못 함. 영업은 업체 보기도 없음
do $$ declare r jsonb; begin
  r := public.oa_ptn_qrule_save(pg_temp.k(), null, 'pQR0001', '{"prices":{"aptFull":65000},"discountPct":5,"entry":"waive"}');
  assert r ->> 'ok' = 'true' and r #>> '{rule,prices,aptFull}' = '65000', 'owner save ' || r::text;
  r := public.oa_ptn_qrule_save(pg_temp.k(), pg_temp.id('kim3'), 'pQR0001', '{"prices":{"aptFull":66000},"discountPct":5,"entry":"waive","note":"실장 고침"}');
  assert r ->> 'ok' = 'true', 'manager save ' || r::text;
  assert (select rule ->> 'note' from public.ptn_quote_rules where partner_id = 'pQR0001') = '실장 고침', 'saved';
  assert (select updated_by from public.ptn_quote_rules where partner_id = 'pQR0001') = pg_temp.id('kim3'), 'by';
  foreach r in array array[
    public.oa_ptn_qrule_save(pg_temp.k(), pg_temp.id('park3'), 'pQR0001', '{"discountPct":30}'),
    public.oa_ptn_qrule_save(pg_temp.k(), pg_temp.id('jung3'), 'pQR0001', '{"discountPct":30}'),
    public.oa_ptn_qrule_save(pg_temp.k(), pg_temp.id('lee3'), 'pQR0001', '{"discountPct":30}')] loop
    assert r ->> 'error' = 'NO_PERM', 'staff blocked ' || r::text;
  end loop;
  assert (public.oa_ptn_qrule_get(pg_temp.k(), pg_temp.id('jung3'), 'pQR0001') ->> 'error') = 'NO_PERM', 'outbound cannot view partner rules';
  assert (public.oa_ptn_qrule_get(pg_temp.k(), pg_temp.id('kim3'), 'pQR0001') #>> '{rule,prices,aptFull}') = '66000', 'manager view';
  assert (public.oa_ptn_qrule_get(pg_temp.k(), pg_temp.id('kim3'), 'pQR0001') ->> 'updatedBy') = '김실장3', 'updatedBy name';
  assert (public.oa_ptn_qrule_save(pg_temp.k(), null, 'pQR0001', '{"discountPct":99}') ->> 'error') = 'BAD_INPUT', 'bad input';
  assert (public.oa_ptn_qrule_save(pg_temp.k(), null, 'pNOPE01', '{"discountPct":5}') ->> 'error') = 'NOT_FOUND', 'unknown partner';
  assert (public.oa_ptn_qrule_save(repeat('x', 40), null, 'pQR0001', '{}') ->> 'error') = 'FORBIDDEN', 'bad key';
  assert exists(select 1 from public.org_log where action = 'ptn.qrule' and target_id = 'pQR0001' and actor = pg_temp.id('kim3')), 'logged';
  raise notice 'PASS 2 권한';
end $$;

-- 3. 견적서 쓰는 사람에게 주는 목록: 기준 있는 업체만, 멈춘·시험 업체 빼고. 견적 권한 없으면 빈 목록
do $$ declare r jsonb; begin
  perform public.oa_ptn_qrule_save(pg_temp.k(), null, 'pQR0002', '{"discountPct":10}');
  perform public.oa_ptn_qrule_save(pg_temp.k(), null, 'pQR0003', '{"discountPct":10}');
  r := public.oa_doc_ptn_rules(pg_temp.k(), pg_temp.id('park3'));
  -- 기준 있는 업체가 먼저, 멈춘 업체·시험 업체는 빠짐. 기준 없는 일감 주는 업체도 rule {}로 들어옴
  assert r #>> '{items,0,id}' = 'pQR0001' and r #>> '{items,0,rule,prices,aptFull}' = '66000', 'inbound list ' || r::text;
  assert not exists(select 1 from jsonb_array_elements(r -> 'items') x where x->>'id' in ('pQR0002', 'pQR0003')), 'no stopped/test';
  assert not exists(select 1 from jsonb_array_elements(r -> 'items') x where x->>'kind' = 'subcon' and x->'rule' = '{}'::jsonb), 'no subcon without rule';
  assert not (r #> '{items,0}') ? 'phone' and not (r #> '{items,0}') ? 'settle', 'no contact or settle terms';
  assert jsonb_array_length(public.oa_doc_ptn_rules(pg_temp.k(), pg_temp.id('jung3')) -> 'items') = 0, 'outbound none';
  assert jsonb_array_length(public.oa_doc_ptn_rules(pg_temp.k(), pg_temp.id('lee3')) -> 'items') = 0, 'leader none';
  raise notice 'PASS 3 견적서용 목록';
end $$;

-- 4. 빈 기준으로 저장하면 지워지고, 업체가 지워지면 기준도 같이
do $$ begin
  assert (public.oa_ptn_qrule_save(pg_temp.k(), null, 'pQR0002', '{}') ->> 'ok') = 'true', 'clear';
  assert not exists(select 1 from public.ptn_quote_rules where partner_id = 'pQR0002'), 'cleared row';
  delete from public.ptn_partners where id = 'pQR0003';
  assert not exists(select 1 from public.ptn_quote_rules where partner_id = 'pQR0003'), 'cascade';
  raise notice 'PASS 4 지우기';
end $$;

