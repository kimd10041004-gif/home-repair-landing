-- docs_v8 시험: 받은 돈·비용·인건비·완료확인서·완료확인서 서명 링크·계약서 지우기, 서명 끝난 계약서 합치기 (bash db/tests/docs_run.sh)
\set ON_ERROR_STOP on
-- 로컬 시험 바탕의 간이 표에도 운영과 같은 기본값(대기·14일)
alter table public.done_signs alter column status set default 'pending', alter column expires_at set default now() + interval '14 days', alter column created_at set default now();
do $$ begin
  insert into public.owner(id, pass_hash) values (1, extensions.crypt('ownerpw', extensions.gen_salt('bf', 4))) on conflict do nothing;
  update public.owner set pass_hash = extensions.crypt('ownerpw', extensions.gen_salt('bf', 4)) where id = 1;
  update public.owner set settings = coalesce(settings, '{}'::jsonb) || jsonb_build_object('sig', '[[1,2,3]]'::jsonb,
    'staff', '[{"name":"이팀장","wage":250000,"role":"팀장"},{"name":"남","wage":100000,"role":"일용직"}]'::jsonb) where id = 1;
  delete from public.contracts where id in ('zv8s', 'zv8d', 'zv8f');
  insert into public.contracts(id, status, data) values ('zv8s', 'signed', '{"id":"zv8s","no":"DD-261215-V8S","status":"signed","tv":3,"title":"서명본","date":"2026-12-01",
    "client":{"name":"갑"},"site":{"addr":"주소"},"work":{"start":"2026-12-02","end":"2026-12-03"},"items":[{"name":"철거","qty":"1","unit":"식","price":"1000000"}],
    "vat":"excl","pay":{"dep":30,"mid":0,"bal":70,"balDays":0},"staff":["이팀장"],"sigs":{"client":[[9]],"supplier":[[8]]},"hash":"AAAA-BBBB-CCCC"}');
  insert into public.contracts(id, status, data) values ('zv8d', 'draft', '{"id":"zv8d","no":"DD-261215-V8D","status":"draft","title":"작성중"}');
  insert into public.contracts(id, status, data) values ('zv8f', 'draft', '{"id":"zv8f","no":"DD-261215-V8F","status":"draft","title":"사진있음"}');
  insert into public.docs(id, ot, oid, kind, name, mime, size, n, done) values ('docv8test', 'c', 'zv8f', '현장', 'a.jpg', 'image/jpeg', 10, 1, true);
end $$;
do $$
declare k text := repeat('k', 40); j jsonb; d jsonb; pid text; lee text; han text; kim2 text; ver bigint; tok text; snap jsonb; app jsonb; n int;
begin
  select id into lee from public.org_people where login = 'lee';
  select id into han from public.org_people where login = 'han';
  select id into kim2 from public.org_people where login = 'kim2';
  -- 받은 돈
  j := public.oa_doc_contract_act(k, null, 'zv8s', 'pay.add', '{"amount":"300,000","kind":"dep","date":"2026-12-01","method":"계좌이체","payer":"갑","memo":"계약금"}');
  assert j->>'ok' = 'true' and (j->>'updated')::bigint > 0, 'pay.add ' || j::text;
  d := (select data from public.contracts where id = 'zv8s');
  assert jsonb_array_length(d->'payments') = 1 and (d->'payments'->0->>'amount')::numeric = 300000 and d->'payments'->0->>'id' ~ '^p[0-9a-z]+$' and d->'payments'->0->>'kind' = 'dep', 'pay stored ' || (d->'payments')::text;
  pid := d->'payments'->0->>'id';
  assert public.oa_doc_contract_act(k, null, 'zv8s', 'pay.add', '{"amount":"0","kind":"dep","date":"2026-12-01","method":"계좌이체"}')->>'error' = 'BAD_INPUT', 'pay 0';
  assert public.oa_doc_contract_act(k, null, 'zv8s', 'pay.add', '{"amount":"5","kind":"xx","date":"2026-12-01","method":"계좌이체"}')->>'error' = 'BAD_INPUT', 'pay kind';
  assert public.oa_doc_contract_act(k, null, 'zv8s', 'pay.add', '{"amount":"5","kind":"etc","date":"12/1","method":"계좌이체"}')->>'error' = 'BAD_INPUT', 'pay date';
  j := public.oa_doc_contract_act(k, kim2, 'zv8s', 'pay.add', '{"amount":"100000","kind":"bal","date":"2026-12-04","method":"현금"}');
  assert j->>'ok' = 'true', 'manager pay ' || j::text;
  assert public.oa_doc_contract_act(k, lee, 'zv8s', 'pay.add', '{"amount":"5","kind":"etc","date":"2026-12-01","method":"현금"}')->>'error' = 'FORBIDDEN', 'leader pay';
  assert public.oa_doc_contract_act(k, null, 'zv8s', 'pay.del', '{"id":"nope"}')->>'error' = 'NOT_FOUND', 'pay.del none';
  j := public.oa_doc_contract_act(k, null, 'zv8s', 'pay.del', jsonb_build_object('id', pid)); assert j->>'ok' = 'true', 'pay.del';
  d := (select data from public.contracts where id = 'zv8s');
  assert jsonb_array_length(d->'payments') = 1 and d->'payments'->0->>'kind' = 'bal', 'pay left';
  assert d->'sigs' = '{"client":[[9]],"supplier":[[8]]}'::jsonb and d->>'hash' = 'AAAA-BBBB-CCCC' and (select status from public.contracts where id = 'zv8s') = 'signed', 'signature untouched';
  raise notice 'PASS 받은 돈 기록·지우기(서명본 그대로)';
  -- 비용·인건비: 대표만
  j := public.oa_doc_contract_act(k, null, 'zv8s', 'cost.add', '{"label":"폐기물 처리","amount":"110000","proof":"세금계산서","memo":"2.5톤"}'); assert j->>'ok' = 'true', 'cost ' || j::text;
  assert public.oa_doc_contract_act(k, kim2, 'zv8s', 'cost.add', '{"label":"자재","amount":"1","proof":"없음"}')->>'error' = 'FORBIDDEN', 'manager cost';
  assert public.oa_doc_contract_act(k, null, 'zv8s', 'cost.add', '{"label":"아무거나","amount":"1","proof":"없음"}')->>'error' = 'BAD_INPUT', 'cost label';
  d := (select data from public.contracts where id = 'zv8s');
  assert d->'costs'->0->>'label' = '폐기물 처리' and (d->'costs'->0->>'amount')::numeric = 110000 and d->'costs'->0->>'proof' = '세금계산서', 'cost stored';
  update public.contracts set data = jsonb_set(data, '{costs}', (data->'costs') || '[{"id":"sub-abcdefgh","label":"하도급","amount":500000}]') where id = 'zv8s';
  assert public.oa_doc_contract_act(k, null, 'zv8s', 'cost.del', '{"id":"sub-abcdefgh"}')->>'error' = 'SUBCON', 'subcon cost kept';
  assert public.oa_doc_contract_act(k, null, 'zv8s', 'cost.del', jsonb_build_object('id', d->'costs'->0->>'id'))->>'ok' = 'true', 'cost del';
  assert jsonb_array_length((select data->'costs' from public.contracts where id = 'zv8s')) = 1, 'cost left';
  assert public.oa_doc_contract_act(k, null, 'zv8s', 'wage.set', '{"name":"이팀장","wage":"300000","days":"3"}')->>'ok' = 'true', 'wage';
  d := (select data from public.contracts where id = 'zv8s');
  assert (d->'crewWage'->>'이팀장')::numeric = 300000 and (d->'crewDays'->>'이팀장')::numeric = 3, 'wage stored';
  assert public.oa_doc_contract_act(k, null, 'zv8s', 'wage.set', '{"name":"이팀장","wage":null}')->>'ok' = 'true', 'wage clear';
  assert not ((select data->'crewWage' from public.contracts where id = 'zv8s') ? '이팀장'), 'wage cleared';
  assert public.oa_doc_contract_act(k, null, 'zv8s', 'wage.set', '{"name":"남","wage":"1"}')->>'error' = 'NOT_FOUND', 'wage not on site';
  j := public.oa_doc_contract_extra(k, null, 'zv8s');
  assert jsonb_array_length(j->'wages') = 1 and (j->'wages'->0->>'wage')::numeric = 250000 and (j->>'supSig')::boolean, 'extra wages ' || j::text;
  assert jsonb_array_length(public.oa_doc_contract_extra(k, kim2, 'zv8s')->'wages') = 0, 'manager no wages';
  raise notice 'PASS 비용·인건비(대표만, 하도급 비용은 계약서 앱에서)';
  -- 완료확인서
  assert public.oa_doc_contract_act(k, null, 'zv8d', 'done.save', '{"date":"2026-12-03","ck":{},"fix":[]}')->>'error' = 'NOT_SIGNED', 'done draft';
  j := public.oa_doc_contract_act(k, null, 'zv8s', 'done.save', '{"date":"2026-12-03","ck":{"scope":true,"out":true,"clean":false},"fix":[{"t":"욕실 잔재","amt":"50,000","due":"2026-12-05"},{"t":"  ","amt":"9"}],"memo":"내일 보수","who":"갑"}');
  assert j->>'ok' = 'true' and (j->>'reset')::boolean, 'done ' || j::text;
  d := (select data->'done' from public.contracts where id = 'zv8s');
  assert d->>'date' = '2026-12-03' and d->'ck' = '{"scope":true,"out":true,"clean":false}' and jsonb_array_length(d->'fix') = 1 and d->'fix'->0->>'amt' = '50000'
    and d->'fix'->0->>'doneAt' = '' and d->'ssig' = '[[1,2,3]]' and d->'sig' = 'null' and d->>'who' = '갑', 'done stored ' || d::text;
  -- 서명을 받은 뒤 같은 내용 저장 → 서명 그대로, 내용 바꾸면 지워지고 대기 링크 취소
  update public.contracts set data = jsonb_set(data, '{done,sig}', '[[7]]') where id = 'zv8s';
  j := public.oa_doc_contract_act(k, null, 'zv8s', 'done.save', jsonb_build_object('date', '2026-12-03', 'ck', d->'ck', 'fix', d->'fix', 'memo', '내일 보수', 'who', '갑'));
  assert not (j->>'reset')::boolean and (select data#>'{done,sig}' from public.contracts where id = 'zv8s') = '[[7]]', 'same keeps sig ' || j::text;
  j := public.oa_doc_contract_act(k, null, 'zv8s', 'done.fix', '{"i":0}'); assert j->>'ok' = 'true', 'fix';
  d := (select data->'done' from public.contracts where id = 'zv8s');
  assert d->'fix'->0->>'doneAt' ~ '^\d{4}-\d{2}-\d{2}$' and d->'sig' = '[[7]]', 'fix keeps sig';
  assert public.oa_doc_contract_act(k, null, 'zv8s', 'done.fix', '{"i":5}')->>'error' = 'NOT_FOUND', 'fix range';
  insert into public.done_signs(token, contract_id, snapshot, hash) values ('tokpendingv8aaaa', 'zv8s', '{}', 'AAAA-AAAA-AAAA');
  j := public.oa_doc_contract_act(k, null, 'zv8s', 'done.save', '{"date":"2026-12-04","ck":{"scope":true},"fix":[],"memo":"","who":"갑"}');
  assert (j->>'reset')::boolean and (select data#>'{done,sig}' from public.contracts where id = 'zv8s') = 'null'
    and (select status from public.done_signs where token = 'tokpendingv8aaaa') = 'void', 'change resets ' || j::text;
  -- 담당 팀장은 완료확인서 가능, 남의 현장은 안 보임
  assert public.oa_doc_contract_act(k, lee, 'zv8s', 'done.save', '{"date":"2026-12-04","ck":{"scope":true},"fix":[],"memo":"","who":"갑"}')->>'ok' = 'true', 'leader done';
  assert public.oa_doc_contract_act(k, han, 'zv8s', 'done.save', '{"date":"2026-12-04","ck":{},"fix":[]}')->>'error' = 'NOT_FOUND', 'other leader';
  raise notice 'PASS 완료확인서 저장·보수 완료(서명 지우기·대기 링크 취소 규칙 같음)';
  -- 완료확인서 서명 링크
  ver := (select public._ms(updated_at) from public.contracts where id = 'zv8s');
  assert public.oa_doc_contract_dsign(k, null, 'zv8s', ver - 1, 'ABCD-1234-ABCD')->>'error' = 'CHANGED', 'dsign ver';
  assert public.oa_doc_contract_dsign(k, null, 'zv8s', ver, 'bad')->>'error' = 'BAD_INPUT', 'dsign hash';
  assert public.oa_doc_contract_dsign(k, null, 'zv8d', ver, 'ABCD-1234-ABCD')->>'error' = 'NOT_SIGNED', 'dsign draft';
  j := public.oa_doc_contract_dsign(k, null, 'zv8s', ver, 'ABCD-1234-ABCD');
  assert j->>'link' ~ '^https://sign\.bandeutjipsuri\.co\.kr/d/\?t=[A-Za-z0-9_-]{24}$', 'dsign link ' || j::text;
  tok := substring(j->>'link' from 't=(.*)$');
  select snapshot into snap from public.done_signs where token = tok;
  assert not (snap ? 'payments') and not (snap ? 'costs') and not (snap ? 'crewWage') and not (snap ? 'staff') and snap#>'{done,sig}' = 'null' and snap#>>'{done,date}' = '2026-12-04', 'snap ' || snap::text;
  assert (select count(*) from public.done_signs where contract_id = 'zv8s' and status = 'pending') = 1, 'one pending';
  -- 손님이 링크로 서명 → 확인코드가 같으면 붙음
  update public.done_signs set status = 'signed', sig = '[[5]]', signer = '갑', signed_at = now() where token = tok;
  j := public.oa_doc_contract_extra(k, null, 'zv8s');
  assert jsonb_array_length(j->'pendingApply') = 1 and j->'pendingApply'->0->>'hash' = 'ABCD-1234-ABCD' and not (j->>'doneSig')::boolean, 'pending apply ' || j::text;
  assert public.oa_doc_contract_dsign_apply(k, null, 'zv8s', tok, 'FFFF-FFFF-FFFF')->>'error' = 'NO_MATCH', 'apply hash';
  j := public.oa_doc_contract_dsign_apply(k, null, 'zv8s', tok, 'ABCD-1234-ABCD'); assert (j->>'applied')::boolean, 'apply ' || j::text;
  d := (select data->'done' from public.contracts where id = 'zv8s');
  assert d->'sig' = '[[5]]' and d->>'via' = 'link' and d->>'signer' = '갑' and (d->>'at')::bigint > 0, 'applied ' || d::text;
  assert not (public.oa_doc_contract_dsign_apply(k, null, 'zv8s', tok, 'ABCD-1234-ABCD')->>'applied')::boolean, 'apply once';
  assert public.oa_doc_contract_dsign(k, null, 'zv8s', (select public._ms(updated_at) from public.contracts where id = 'zv8s'), 'ABCD-1234-ABCD')->>'error' = 'DONE_SIGNED', 'no link after sign';
  assert jsonb_array_length(public.oa_doc_contract_extra(k, null, 'zv8s')->'pendingApply') = 0, 'nothing pending';
  raise notice 'PASS 완료확인서 서명 링크·들어온 서명 붙이기';
  -- 계약서 앱이 옛 사본으로 저장해도(서명본) 관리 화면 기록이 남음
  app := (select data from public.contracts where id = 'zv8s');
  perform public.oa_doc_contract_act(k, null, 'zv8s', 'pay.add', '{"amount":"200000","kind":"bal","date":"2026-12-05","method":"계좌이체"}');
  j := public.op_save('ownerpw', 'zv8s', jsonb_set(app, '{staff}', '["이팀장","남"]') || '{"updated":1}'::jsonb);
  assert j->>'ok' = 'true', 'app save ' || j::text;
  d := (select data from public.contracts where id = 'zv8s');
  assert jsonb_array_length(d->'payments') = 2 and d->'staff' = '["이팀장","남"]' and d->'sigs' = '{"client":[[9]],"supplier":[[8]]}'::jsonb and (select status from public.contracts where id = 'zv8s') = 'signed', 'merge signed ' || d::text;
  -- 계약서 앱이 그 기록을 받아 저장하면 남겨 둔 내용은 정리
  j := public.op_save('ownerpw', 'zv8s', d || '{"updated":2}'::jsonb);
  assert not exists(select 1 from public.doc_merge_base where kind = 'c' and id = 'zv8s'), 'base cleared';
  -- 관리 화면이 안 건드린 서명본은 예전처럼 그대로 저장
  j := public.op_save('ownerpw', 'zv8s', d || '{"title":"앱제목","updated":3}'::jsonb);
  assert (select data->>'title' from public.contracts where id = 'zv8s') = '앱제목', 'plain save';
  -- 줄 단위: 계약서 앱이 한 줄을 지우고 관리 화면은 한 줄을 더해도 둘 다 반영
  app := (select data from public.contracts where id = 'zv8s');
  perform public.oa_doc_contract_act(k, null, 'zv8s', 'pay.add', '{"amount":"7000","kind":"etc","date":"2026-12-06","method":"현금"}');
  j := public.op_save('ownerpw', 'zv8s', jsonb_set(app, '{payments}', jsonb_build_array(app->'payments'->1)) || '{"updated":4}'::jsonb);
  d := (select data from public.contracts where id = 'zv8s');
  assert jsonb_array_length(d->'payments') = 2 and d->'payments'->0 = app->'payments'->1 and (d->'payments'->1->>'amount')::numeric = 7000, 'row merge ' || (d->'payments')::text;
  raise notice 'PASS 서명본도 계약서 앱 저장과 합치기(받은 돈은 줄 단위)';
  -- 지우기
  assert public.oa_doc_contract_delete(k, null, 'zv8s')->>'error' = 'SIGNED', 'del signed';
  assert public.oa_doc_contract_delete(k, null, 'zv8f')->>'error' = 'HAS_FILES', 'del files';
  assert public.oa_doc_contract_delete(k, lee, 'zv8d')->>'error' = 'FORBIDDEN', 'del leader';
  insert into public.sign_requests(token, contract_id, snapshot, hash, status) values ('tokv8pendingreqxx', 'zv8d', '{}', 'AAAA-AAAA-AAAA', 'pending');
  d := (select data from public.contracts where id = 'zv8d');
  j := public.oa_doc_contract_delete(k, null, 'zv8d'); assert j->>'ok' = 'true', 'del ' || j::text;
  assert not exists(select 1 from public.contracts where id = 'zv8d') and (select data->'data' from public.doc_trash where kind = 'c' and id = 'zv8d') = d
    and (select status from public.sign_requests where token = 'tokv8pendingreqxx') = 'void' and exists(select 1 from public.org_log where action = 'contract.delete' and target_id = 'zv8d'), 'deleted to trash';
  assert exists(select 1 from public.docs where oid = 'zv8f'), 'files kept';
  raise notice 'PASS 계약서 지우기(서명본·사진 있는 것은 안 지움, 보관함에 남김)';
  assert exists(select 1 from public.org_log where action = 'contract.pay.add' and target_id = 'zv8s') and exists(select 1 from public.org_log where action = 'contract.done.save'), 'logs';
  raise notice 'PASS 기록 남김';
end $$;
