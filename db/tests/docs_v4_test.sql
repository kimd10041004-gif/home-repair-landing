-- 계약·견적 4단계(docs_v4) 시험: 계약서 ↔ 업체 잇기, 정산·업체 명부에 계약서 일감이 들어가는지(로컬 시험 DB 전용)
\set ON_ERROR_STOP on
create temp table t4(name text primary key, v text);
create function pg_temp.k() returns text language sql as $$ select repeat('k', 40) $$;
create function pg_temp.id(n text) returns text language sql as $$ select v from t4 where name = n $$;
create function pg_temp.p(i text) returns public.ptn_partners language sql as $$ select * from public.ptn_partners where id = i $$;

-- 0. 준비: 업체(일감 주는 업체·외주·시험용·멈춘 곳), 직원, 계약서 2건(서명·작성 중), 견적서 1건, 일정 속 업체 일감 1건
do $$ declare r jsonb; n text; begin
  insert into public.ptn_partners(id, kind, name, aliases, status, is_test, settle) values
    ('pV40001', 'jobgiver', '넷째 일감업체', '{넷째업체}', 'active', false, '{"mode":"fee","rate":10,"vat":"excl","objectDays":7}'),
    ('pV40002', 'subcon', '넷째 외주팀', '{}', 'active', false, '{}'),
    ('pV40003', 'jobgiver', '넷째 시험업체', '{}', 'active', true, '{}'),
    ('pV40004', 'client', '넷째 멈춘곳', '{}', 'stopped', false, '{}') on conflict do nothing;
  insert into public.ptn_joins(token, partner_id, status, snapshot, snap_hash, signed_at, doc_hash, consents)
    values ('tokV40001aaaaaaaaaaaaaaaaaaaaaaaaaa', 'pV40001', 'signed', '{}', 'h', now(), 'dh', '{"terms_ver":"ptn-1.0"}') on conflict do nothing;
  foreach n in array array['kim4:김실장4:r-manager', 'park4:박상담4:r-inbound', 'jung4:정영업4:r-outbound'] loop
    r := public.oa_person_save(pg_temp.k(), null, jsonb_build_object('name', split_part(n, ':', 2), 'login', split_part(n, ':', 1), 'company', 'dada',
      'branch', 'dada-main', 'role', split_part(n, ':', 3)));
    assert r ->> 'ok' = 'true', 'add ' || n || r::text;
    insert into t4 values (split_part(n, ':', 1), r ->> 'id');
    assert (public.oa_setup_set(pg_temp.k(), r ->> 'setup', 'test-pass-1234') ->> 'ok') = 'true', 'pw ' || n;
  end loop;
  insert into public.contracts(id, status, data, updated_at) values
    ('cV4sign01', 'signed', '{"no":"DD-261105-AAAA","title":"넷째 현장","quoteNo":"Q-V4-01","vat":"excl","discount":0,"items":[{"qty":"10","price":"100000"}],"work":{"name":"넷째 현장 철거","start":"2026-11-05"},"site":{"addr":"예시구"}}', now()),
    ('cV4draft1', 'draft', '{"no":"DD-261106-BBBB","title":"작성 중","quoteNo":"","vat":"excl","items":[{"qty":"1","price":"300000"}],"work":{"start":"2026-11-06"}}', now()),
    ('cV4sign02', 'signed', '{"no":"DD-261107-CCCC","title":"다른 견적","quoteNo":"Q-V4-99","vat":"incl","items":[{"qty":"1","price":"550000"}],"work":{"start":"2026-11-07"}}', now())
    on conflict do nothing;
  insert into public.quotes(id, data, updated_at) values
    ('qV4q0001', '{"no":"Q-V4-01","quote":{"partner":{"id":"pV40001","name":"넷째 일감업체"}}}', now()),
    ('qV4q0002', '{"no":"Q-V4-02","quote":{"partner":{"id":"pV40002","name":"넷째 외주팀"}}}', now()) on conflict do nothing;
  insert into public.events(id, data) values ('eV4ev0001', '{"title":"일정 일감","start":"2026-11-10","end":"2026-11-10","job":{"co":"넷째업체","amount":500000,"vat":"excl","rate":10,"paid":false}}') on conflict do nothing;
  raise notice 'PASS 0 준비';
end $$;

-- 1. 견적서로 만든 계약서는 그 견적서에서 고른 업체로 자동으로 이어짐(한 번만, 번호가 맞을 때만, 외주는 안 됨)
do $$ declare r jsonb; begin
  assert public._doc_cbase((select data from public.contracts where id = 'cV4sign01')) = 1000000, 'cbase';
  r := public.oa_doc_ptn_link_auto(pg_temp.k(), null, 'cV4sign01', 'qV4q0001');
  assert r ->> 'linked' = 'true' and r #>> '{partner,id}' = 'pV40001', 'auto ' || r::text;
  assert public.oa_doc_ptn_link_auto(pg_temp.k(), null, 'cV4sign01', 'qV4q0001') ->> 'linked' = 'false', 'auto once';
  assert public.oa_doc_ptn_link_auto(pg_temp.k(), null, 'cV4sign02', 'qV4q0001') ->> 'linked' = 'false', 'quote no mismatch';
  assert public.oa_doc_ptn_link_auto(pg_temp.k(), pg_temp.id('park4'), 'cV4sign02', 'qV4q0001') ->> 'error' = 'FORBIDDEN', 'inbound cannot auto';
  assert (select quote_id from public.ptn_doc_jobs where contract_id = 'cV4sign01') = 'qV4q0001', 'quote kept';
  raise notice 'PASS 1 견적서 업체로 자동 잇기';
end $$;

-- 2. 계약서 '업체 일감' 보기: 실장은 고칠 수 있고, 같은 달 일정 일감이 있으면 알려 줌. 상담·영업에게는 안 보임
do $$ declare r jsonb; begin
  r := public.oa_doc_ptn_link(pg_temp.k(), pg_temp.id('kim4'), 'cV4sign01');
  assert r ->> 'ok' = 'true' and r #>> '{link,partnerId}' = 'pV40001' and r #>> '{link,rate}' = '10', 'get ' || r::text;
  assert r ->> 'month' = '2026-11' and (r ->> 'base')::numeric = 1000000 and r ->> 'sameMonthEvents' = '1' and r ->> 'canEdit' = 'true', 'get fields';
  assert r #>> '{suggest,id}' = 'pV40001', 'suggest from quote';
  assert not exists(select 1 from jsonb_array_elements(r -> 'options') x where x->>'id' in ('pV40002', 'pV40003', 'pV40004')), 'options exclude subcon/test/stopped';
  assert exists(select 1 from jsonb_array_elements(r -> 'options') x where x->>'id' = 'pV40001'), 'options include jobgiver';
  r := public.oa_doc_ptn_link(pg_temp.k(), pg_temp.id('park4'), 'cV4sign01');
  assert r ->> 'error' = 'NOT_FOUND' or r ->> 'hidden' = 'true', 'inbound no partner info ' || r::text;
  assert not (r ? 'link') or r -> 'link' = 'null'::jsonb, 'inbound no link';
  r := public.oa_doc_ptn_link(pg_temp.k(), pg_temp.id('jung4'), 'cV4sign01');
  assert r ->> 'error' = 'NOT_FOUND' or r ->> 'hidden' = 'true', 'outbound no partner info ' || r::text;
  raise notice 'PASS 2 업체 일감 보기·권한';
end $$;

-- 3. 업체 일감 = 일정 일감 + 서명 끝난 계약서. 작성 중 계약서는 이어도 안 들어감
do $$ declare r jsonb; n int; begin
  assert (public.oa_doc_ptn_link_save(pg_temp.k(), pg_temp.id('kim4'), 'cV4draft1', 'pV40001') ->> 'ok') = 'true', 'link draft';
  select count(*) into n from public._ptn_jobs(pg_temp.p('pV40001'));
  assert n = 2, 'jobs event+signed contract ' || n;
  assert (select string_agg(src, ',' order by src) from public._ptn_jobs(pg_temp.p('pV40001'))) = 'contract,event', 'srcs';
  r := (select x from jsonb_array_elements(public._ptn_list_do() -> 'data') x where x->>'id' = 'pV40001');
  assert (r ->> 'jobs')::int = 2 and (r ->> 'jobs_amount')::numeric = 1500000 and (r ->> 'doc_jobs')::int = 2, 'list ' || r::text;
  assert (r #>> '{months,0,month}') = '2026-11' and (r #>> '{months,0,count}')::int = 2 and (r #>> '{months,0,contracts}')::int = 1
     and (r #>> '{months,0,calc}')::numeric = 150000, 'months ' || (r -> 'months')::text;
  raise notice 'PASS 3 업체 일감 모으기';
end $$;

-- 4. 정산서: 계약서 줄이 들어가고 어디서 왔는지 남음. 받은 돈이 계약 합계를 채우면 '받음'
do $$ declare r jsonb; s jsonb; l jsonb; begin
  r := public.pa_ptn_stmt_make(pg_temp.k(), 'pV40001', '2026-11', null);
  assert r ->> 'ok' = 'true' and (r #>> '{totals,count}')::int = 2 and (r #>> '{totals,amount}')::numeric = 1500000 and (r #>> '{totals,calc}')::numeric = 150000, 'stmt ' || r::text;
  select snapshot into s from public.ptn_statements where token = r ->> 'token';
  select x into l from jsonb_array_elements(s -> 'lines') x where x->>'src' = 'contract';
  assert l ->> 'cid' = 'cV4sign01' and l ->> 'title' = '넷째 현장 철거' and (l ->> 'amount')::numeric = 1000000 and l ->> 'paid' = 'false', 'contract line ' || l::text;
  assert exists(select 1 from jsonb_array_elements(s -> 'lines') x where x->>'src' = 'event' and x->>'eid' = 'eV4ev0001'), 'event line kept';
  update public.contracts set data = data || '{"payments":[{"id":"p1","amount":"330000"},{"id":"p2","amount":770000}]}' where id = 'cV4sign01';
  assert (select paid from public._ptn_jobs(pg_temp.p('pV40001')) where src = 'contract'), 'paid when total got';
  raise notice 'PASS 4 정산서에 계약서 줄';
end $$;

-- 5. 잇기·바꾸기·풀기 권한과 막는 경우, 기록
do $$ declare r jsonb; begin
  assert public.oa_doc_ptn_link_save(pg_temp.k(), pg_temp.id('park4'), 'cV4sign02', 'pV40001') ->> 'error' = 'NO_PERM', 'inbound no perm';
  assert public.oa_doc_ptn_link_save(pg_temp.k(), pg_temp.id('jung4'), 'cV4sign02', 'pV40001') ->> 'error' = 'NO_PERM', 'outbound no perm';
  assert public.oa_doc_ptn_link_save(pg_temp.k(), null, 'cV4sign02', 'pV40002') ->> 'error' = 'BAD_PARTNER', 'subcon';
  assert public.oa_doc_ptn_link_save(pg_temp.k(), null, 'cV4sign02', 'pV40003') ->> 'error' = 'BAD_PARTNER', 'test partner';
  assert public.oa_doc_ptn_link_save(pg_temp.k(), null, 'cV4sign02', 'pV40004') ->> 'error' = 'STOPPED', 'stopped';
  assert public.oa_doc_ptn_link_save(pg_temp.k(), null, 'nope0000', 'pV40001') ->> 'error' = 'NOT_FOUND', 'no contract';
  -- 부가세 포함 계약은 공급가액 그대로 '포함'으로 → 정산 기준(별도)으로 맞춤
  assert (public.oa_doc_ptn_link_save(pg_temp.k(), null, 'cV4sign02', 'pV40001') ->> 'ok') = 'true', 'link incl';
  assert (select vat from public._ptn_jobs(pg_temp.p('pV40001')) where cid = 'cV4sign02') = 'incl', 'incl vat';
  assert (select public._ptn_base(amount, vat, 'excl') from public._ptn_jobs(pg_temp.p('pV40001')) where cid = 'cV4sign02') = 500000, 'incl base';
  r := public.oa_ptn_doc_jobs(pg_temp.k(), pg_temp.id('kim4'), 'pV40001');
  assert jsonb_array_length(r -> 'items') = 3, 'partner doc list ' || r::text;
  assert public.oa_ptn_doc_jobs(pg_temp.k(), pg_temp.id('jung4'), 'pV40001') ->> 'error' = 'NO_PERM', 'outbound list';
  assert (public.oa_doc_ptn_link_save(pg_temp.k(), null, 'cV4sign02', '') ->> 'ok') = 'true', 'unlink';
  assert not exists(select 1 from public.ptn_doc_jobs where contract_id = 'cV4sign02'), 'unlinked';
  assert exists(select 1 from public.org_log where action = 'ptn.doclink' and target_id = 'cV4sign02'), 'org log';
  assert exists(select 1 from public.ptn_log where ref = 'pV40001' and ev = 'doc.unlink'), 'ptn log';
  -- 손님이 서명한 추가 공사는 일감 금액에 더해짐(취소된 것은 빼고)
  insert into public.change_orders(token, id, contract_id, no, snapshot, status) values
    ('tokCOv4a', 'coV4a001', 'cV4sign01', 1, '{"supply":200000,"vat":20000,"total":220000}', 'signed'),
    ('tokCOv4b', 'coV4b001', 'cV4sign01', 2, '{"supply":900000,"vat":90000,"total":990000}', 'void');
  assert (select amount from public._ptn_jobs(pg_temp.p('pV40001')) where cid = 'cV4sign01') = 1200000, 'change order added';
  assert (public.oa_doc_ptn_link(pg_temp.k(), null, 'cV4sign01') ->> 'base')::numeric = 1200000, 'link base with change';
  -- 계약서가 지워지면 잇기도 같이
  delete from public.contracts where id = 'cV4draft1';
  assert not exists(select 1 from public.ptn_doc_jobs where contract_id = 'cV4draft1'), 'cascade';
  raise notice 'PASS 5 잇기 권한·기록';
end $$;

-- 6. '오늘' 업체 할 일: 견적서에서 업체를 골랐는데 계약서를 안 이은 것, 같은 달 일정에도 적혀 두 번 셀 수 있는 것(정산서 전까지만)
do $$ declare r jsonb; begin
  insert into public.contracts(id, status, data, updated_at) values
    ('cV4sign03', 'signed', '{"no":"DD-261201-DDDD","title":"안 이은 현장","quoteNo":"Q-V4-03","vat":"excl","items":[{"qty":"1","price":"400000"}],"work":{"start":"2026-12-03"}}', now()),
    ('cV4sign04', 'signed', '{"no":"DD-261202-EEEE","title":"이은 현장","quoteNo":"","vat":"excl","items":[{"qty":"1","price":"600000"}],"work":{"start":"2026-12-04"}}', now()),
    ('cV4sign05', 'signed', '{"no":"DD-261203-FFFF","title":"외주 견적","quoteNo":"Q-V4-02","vat":"excl","items":[{"qty":"1","price":"100000"}],"work":{"start":"2026-12-05"}}', now());
  insert into public.quotes(id, data, updated_at) values ('qV4q0003', '{"no":"Q-V4-03","quote":{"partner":{"id":"pV40001","name":"넷째 일감업체"}}}', now());
  insert into public.events(id, data) values ('eV4ev0002', '{"title":"12월 일정 일감","start":"2026-12-10","end":"2026-12-10","job":{"co":"넷째 일감업체","amount":300000,"vat":"excl","rate":10}}');
  assert (public.oa_doc_ptn_link_save(pg_temp.k(), null, 'cV4sign04', 'pV40001') ->> 'ok') = 'true', 'link dec';
  r := public.oa_ptn_doc_todo(pg_temp.k(), pg_temp.id('kim4'));
  assert exists(select 1 from jsonb_array_elements(r -> 'items') x where x->>'kind' = 'link' and x->>'cid' = 'cV4sign03' and x->>'partnerId' = 'pV40001' and x->>'month' = '2026-12'), 'todo link ' || r::text;
  assert not exists(select 1 from jsonb_array_elements(r -> 'items') x where x->>'cid' = 'cV4sign05'), 'subcon quote not suggested';
  assert exists(select 1 from jsonb_array_elements(r -> 'items') x where x->>'kind' = 'dup' and x->>'partnerId' = 'pV40001' and x->>'month' = '2026-12' and x->>'events' = '1' and x->>'contracts' = '1'), 'todo dup ' || r::text;
  -- 11월은 정산서가 있으면 이미 확인한 달이라 안 띄움
  assert not exists(select 1 from jsonb_array_elements(r -> 'items') x where x->>'kind' = 'dup' and x->>'month' = '2026-11'
    and exists(select 1 from public.ptn_statements s where s.partner_id = 'pV40001' and s.month = '2026-11' and s.status <> 'void')), 'nov has stmt';
  assert jsonb_array_length(public.oa_ptn_doc_todo(pg_temp.k(), pg_temp.id('park4')) -> 'items') = 0, 'inbound sees nothing';
  assert jsonb_array_length(public.oa_ptn_doc_todo(pg_temp.k(), pg_temp.id('jung4')) -> 'items') = 0, 'outbound sees nothing';
  assert public.oa_ptn_doc_todo('bad', null) ->> 'error' = 'FORBIDDEN', 'key';
  -- 이으면 할 일에서 빠짐
  assert (public.oa_doc_ptn_link_save(pg_temp.k(), null, 'cV4sign03', 'pV40001') ->> 'ok') = 'true', 'link 03';
  assert not exists(select 1 from jsonb_array_elements(public.oa_ptn_doc_todo(pg_temp.k(), null) -> 'items') x where x->>'kind' = 'link' and x->>'cid' = 'cV4sign03'), 'gone after link';
  raise notice 'PASS 6 오늘 업체 할 일';
end $$;

-- 7. 업체 월 정산 '이 달 일감': 계약서·일정 줄과 같은 일일 수 있는 줄 표시, 권한
do $$ declare r jsonb; begin
  r := public.oa_ptn_month_lines(pg_temp.k(), pg_temp.id('kim4'), 'pV40001', '2026-12');
  assert r ->> 'ok' = 'true', 'lines ' || r::text;
  assert exists(select 1 from jsonb_array_elements(r -> 'items') x where x->>'src' = 'contract' and x->>'cid' = 'cV4sign04' and (x->>'amount')::numeric = 600000), 'contract line';
  assert exists(select 1 from jsonb_array_elements(r -> 'items') x where x->>'src' = 'event' and (x->>'amount')::numeric = 300000), 'event line';
  assert not exists(select 1 from jsonb_array_elements(r -> 'items') x where x->>'maybeSame' = 'true'), 'different date/amount not flagged ' || r::text;
  insert into public.events(id, data) values ('eV4ev0003', '{"title":"같은 일","start":"2026-12-04","end":"2026-12-04","job":{"co":"넷째업체","amount":600000,"vat":"excl","rate":10}}');
  r := public.oa_ptn_month_lines(pg_temp.k(), pg_temp.id('kim4'), 'pV40001', '2026-12');
  assert (select count(*) from jsonb_array_elements(r -> 'items') x where x->>'maybeSame' = 'true') = 2, 'same date flagged ' || r::text;
  assert public.oa_ptn_month_lines(pg_temp.k(), pg_temp.id('jung4'), 'pV40001', '2026-12') ->> 'error' = 'NO_PERM', 'outbound';
  assert public.oa_ptn_month_lines(pg_temp.k(), null, 'pV40001', '12월') ->> 'error' = 'BAD_MONTH', 'month';
  assert public.oa_ptn_month_lines(pg_temp.k(), null, 'nope0000', '2026-12') ->> 'error' = 'NOT_FOUND', 'partner';
  raise notice 'PASS 7 이 달 일감';
end $$;
