-- 계약·견적 5단계(docs_v5) 시험: 목록 한 줄에 받은 돈 재료가 들어가는지, 팀장에게는 안 가는지(로컬 시험 DB 전용)
\set ON_ERROR_STOP on
create function pg_temp.k() returns text language sql as $$ select repeat('k', 40) $$;
create function pg_temp.row(i text, who text) returns jsonb language sql as $$
  select x from jsonb_array_elements(public.oa_doc_list(pg_temp.k(), who) -> 'contracts') x where x ->> 'id' = i $$;

do $$ declare r jsonb; lee text; n int; before jsonb; begin
  insert into public.contracts(id, status, data, updated_at) values
    ('cV5pay01', 'signed', '{"no":"DD-261201-PAY5","title":"받을 돈 현장","vat":"excl","date":"2026-12-01","items":[{"qty":"1","price":"1000000"}],"pay":{"dep":"30","mid":"0","bal":"70","balDays":"3"},"work":{"start":"2026-12-02","end":"2026-12-05"},"payments":[{"id":"p1","kind":"dep","amount":330000,"date":"2026-12-01"},{"id":"p2","kind":"bal","amount":"100000","date":"2026-12-09"}]}', now())
    on conflict do nothing;
  insert into public.change_orders(token, id, contract_id, no, snapshot, status) values
    ('tokCOv5a', 'coV5a001', 'cV5pay01', 1, '{"supply":200000,"vat":20000,"total":220000,"due":"2026-12-20"}', 'signed'),
    ('tokCOv5b', 'coV5b001', 'cV5pay01', 2, '{"supply":100000,"vat":10000,"total":110000,"due":"2026-12-10"}', 'agreed'),
    ('tokCOv5c', 'coV5c001', 'cV5pay01', 3, '{"supply":900000,"vat":90000,"total":990000,"due":"2026-12-01"}', 'void');
  before := (select data from public.contracts where id = 'cV5pay01');
  r := pg_temp.row('cV5pay01', null);
  assert (r ->> 'sum')::numeric = 1100000, 'sum ' || r::text;
  assert (r ->> 'got')::numeric = 430000, 'got (글자 금액도 더함) ' || r::text;
  assert (r ->> 'ext')::numeric = 330000, 'ext 서명·합의만, 취소 빼고 ' || r::text;
  assert r ->> 'extDue' = '2026-12-10', 'extDue 가장 이른 날 ' || r::text;
  assert r #>> '{pay,dep}' = '30' and r #>> '{pay,bal}' = '70' and r #>> '{pay,balDays}' = '3', 'pay ' || r::text;
  raise notice 'PASS 목록 한 줄에 받은 돈·추가 공사·기한';
  -- 받은 돈이 없으면 0, 추가 공사가 없으면 빠짐
  r := (select x from jsonb_array_elements(public.oa_doc_list(pg_temp.k(), null) -> 'contracts') x where x ->> 'status' = 'draft' limit 1);
  assert r is null or ((r ->> 'got')::numeric = 0 and r -> 'ext' is null), 'draft ' || coalesce(r::text, '');
  raise notice 'PASS 받은 돈 없는 계약서';
  -- 팀장에게는 금액 재료가 하나도 안 감
  select id into lee from public.org_people where login = 'lee';
  assert lee is not null, 'lee';
  select count(*) into n from jsonb_array_elements(public.oa_doc_list(pg_temp.k(), lee) -> 'contracts') x
    where x ? 'got' or x ? 'ext' or x ? 'pay' or x ? 'extDue' or x ? 'sum';
  assert n = 0, 'leader money ' || n;
  assert jsonb_array_length(public.oa_doc_list(pg_temp.k(), lee) -> 'contracts') > 0, 'leader sees own';
  raise notice 'PASS 팀장에게는 금액 재료 없음';
  assert (select data from public.contracts where id = 'cV5pay01') = before, 'data untouched';
  raise notice 'PASS 계약서 내용은 그대로';
end $$;
