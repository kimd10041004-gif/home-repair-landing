-- docs_v6 시험: 관리 화면·계약서 앱이 같은 문서를 함께 고칠 때 (bash db/tests/docs_run.sh)
\set ON_ERROR_STOP 1
-- 로컬 시험 바탕(dt)에서도 돌게: 사장님 비밀번호·서명·공급자 정보, 서명 끝난 계약서 하나
do $$ begin
  insert into public.owner(id, pass_hash) values (1, extensions.crypt('ownerpw', extensions.gen_salt('bf', 4))) on conflict do nothing;
  if exists(select 1 from information_schema.columns where table_name = 'owner' and column_name = 'pass_hash') then
    update public.owner set pass_hash = extensions.crypt('ownerpw', extensions.gen_salt('bf', 4)) where id = 1 and (pass_hash is null or pass_hash !~ '^\$2');
  end if;
  update public.owner set settings = jsonb_build_object('sig', '[[1,2,3]]'::jsonb, 'rep', '대표', 'bizno', '000-00-00000', 'addr', '주소') || settings where id = 1 and settings->'sig' is null;
  if not exists(select 1 from public.contracts where status = 'signed') then
    insert into public.contracts(id, status, data) values ('zzsigned01', 'signed', '{"id":"zzsigned01","status":"signed","title":"서명본"}');
  end if;
end $$;
do $$
declare k text := repeat('k', 40); pw text := 'ownerpw'; j jsonb; cid text; r0 jsonb; p jsonb; cur jsonb; ver bigint; n int; qid text; q0 jsonb; tok text; cid2 text; c2 jsonb; ok int := 0;
begin
  -- 준비: 관리 화면에서 새 계약서
  j := public.oa_doc_contract_save(k, null, null, '{"title":"처음","client":{"name":"갑"},"site":{"addr":"주소1"},"work":{"name":"철거","start":"2026-12-20","end":"2026-12-21"},"items":[{"name":"철거","qty":"1","unit":"식","price":"1000000"}]}'::jsonb); perform pg_sleep(0.002); update public.contracts set updated_at = clock_timestamp() where id = coalesce(cid2, cid);
  cid := j->>'id'; if cid is null then raise exception 'setup %', j; end if;
  select data into r0 from public.contracts where id = cid;           -- 계약서 앱이 받아 둔 사본
  -- T1 관리 화면이 제목을 고침(최신 ver), 계약서 앱은 옛 사본으로 주소를 고쳐 저장
  select public._ms(updated_at) into ver from public.contracts where id = cid;
  j := public.oa_doc_contract_save(k, null, cid, '{"title":"관리수정"}'::jsonb, ver); perform pg_sleep(0.002); update public.contracts set updated_at = clock_timestamp() where id = coalesce(cid2, cid); if j ? 'error' then raise exception 'T1 admin %', j; end if;
  p := jsonb_set(r0, '{site,addr}', '"앱주소"') || jsonb_build_object('updated', 1);
  j := public.op_save(pw, cid, p); perform pg_sleep(0.002); update public.contracts set updated_at = clock_timestamp() where id = coalesce(cid2, cid); if j ? 'error' then raise exception 'T1 app %', j; end if;
  select data into cur from public.contracts where id = cid;
  if cur->>'title' <> '관리수정' or cur->'site'->>'addr' <> '앱주소' then raise exception 'T1 merge title=% addr=%', cur->>'title', cur->'site'->>'addr'; end if;
  if not exists(select 1 from public.doc_merge_base where kind='c' and id=cid) then raise exception 'T1 base gone'; end if;
  ok := ok + 1;
  -- T2 옛 사본으로 또 저장(공사 이름까지 고침)
  p := jsonb_set(jsonb_set(r0, '{site,addr}', '"앱주소"'), '{work,name}', '"앱공사"') || jsonb_build_object('updated', 2);
  j := public.op_save(pw, cid, p); perform pg_sleep(0.002); update public.contracts set updated_at = clock_timestamp() where id = coalesce(cid2, cid);
  select data into cur from public.contracts where id = cid;
  if cur->>'title' <> '관리수정' or cur->'site'->>'addr' <> '앱주소' or cur->'work'->>'name' <> '앱공사' then raise exception 'T2 %', cur; end if;
  ok := ok + 1;
  -- T3 계약서 앱이 새로 받아 와서 저장 → 남겨 둔 내용 지워짐
  p := jsonb_set(cur, '{keep}', '"보존물"') || jsonb_build_object('updated', 3);
  j := public.op_save(pw, cid, p); perform pg_sleep(0.002); update public.contracts set updated_at = clock_timestamp() where id = coalesce(cid2, cid);
  select data into cur from public.contracts where id = cid;
  if cur->>'keep' <> '보존물' or cur->>'title' <> '관리수정' then raise exception 'T3 %', cur; end if;
  if exists(select 1 from public.doc_merge_base where kind='c' and id=cid) then raise exception 'T3 base still there'; end if;
  ok := ok + 1;
  -- T4 관리 화면이 옛 ver로 저장 → CHANGED, ver 없이는 저장
  j := public.oa_doc_contract_save(k, null, cid, '{"title":"옛판"}'::jsonb, ver); perform pg_sleep(0.002); update public.contracts set updated_at = clock_timestamp() where id = coalesce(cid2, cid);
  if j->>'error' is distinct from 'CHANGED' then raise exception 'T4 %', j; end if;
  select data into cur from public.contracts where id = cid; if cur->>'title' <> '관리수정' then raise exception 'T4 overwrote'; end if;
  j := public.oa_doc_contract_save(k, null, cid, '{"title":"버전없음"}'::jsonb); perform pg_sleep(0.002); update public.contracts set updated_at = clock_timestamp() where id = coalesce(cid2, cid); if j ? 'error' then raise exception 'T4b %', j; end if;
  ok := ok + 1;
  -- T5 같은 칸을 둘 다 고치면 나중(계약서 앱) 값
  select data into r0 from public.contracts where id = cid;
  select public._ms(updated_at) into ver from public.contracts where id = cid;
  j := public.oa_doc_contract_save(k, null, cid, '{"title":"관리A"}'::jsonb, ver); perform pg_sleep(0.002); update public.contracts set updated_at = clock_timestamp() where id = coalesce(cid2, cid);
  j := public.op_save(pw, cid, r0 || jsonb_build_object('title', '앱P', 'updated', 5)); perform pg_sleep(0.002); update public.contracts set updated_at = clock_timestamp() where id = coalesce(cid2, cid);
  select data into cur from public.contracts where id = cid; if cur->>'title' <> '앱P' then raise exception 'T5 %', cur->>'title'; end if;
  delete from public.doc_merge_base;
  ok := ok + 1;
  -- T6 관리 화면이 서명 요청 → 계약서 앱 옛 사본(내용 그대로) 저장 → 요청 유지, 링크 그대로
  select data into r0 from public.contracts where id = cid;
  j := public.oa_doc_contract_reqprep(k, null, cid); if j ? 'error' or jsonb_array_length(j->'missing') > 0 then raise exception 'T6 prep %', j; end if;
  j := public.oa_doc_contract_request(k, null, cid, (j->>'ver')::bigint, j->'data', 'AAAA-BBBB-CCCC'); perform pg_sleep(0.002); update public.contracts set updated_at = clock_timestamp() where id = coalesce(cid2, cid); if j ? 'error' then raise exception 'T6 req %', j; end if;
  j := public.op_save(pw, cid, r0 || jsonb_build_object('updated', 6)); perform pg_sleep(0.002); update public.contracts set updated_at = clock_timestamp() where id = coalesce(cid2, cid);
  select data into cur from public.contracts where id = cid;
  if (select status from public.contracts where id = cid) <> 'request' or cur->>'hash' <> 'AAAA-BBBB-CCCC' then raise exception 'T6 status %', cur->>'status'; end if;
  if not exists(select 1 from public.sign_requests where contract_id = cid and status = 'pending') then raise exception 'T6 link voided'; end if;
  ok := ok + 1;
  -- T7 옛 사본으로 내용을 고치면 계약서 앱 규칙대로 요청 취소·작성 중
  j := public.op_save(pw, cid, jsonb_set(r0, '{items,0,price}', '"1200000"') || jsonb_build_object('updated', 7)); perform pg_sleep(0.002); update public.contracts set updated_at = clock_timestamp() where id = coalesce(cid2, cid);
  select data into cur from public.contracts where id = cid;
  if (select status from public.contracts where id = cid) <> 'draft' or cur->'items'->0->>'price' <> '1200000' then raise exception 'T7 %', cur->>'status'; end if;
  if exists(select 1 from public.sign_requests where contract_id = cid and status = 'pending') then raise exception 'T7 link still pending'; end if;
  ok := ok + 1;
  -- T8 견적서: 관리 화면이 손님 이름, 견적서 도구 옛 사본이 항목을 고침 → 둘 다 남고 합계 다시 계산
  j := public.oa_doc_quote_save(k, null, null, '{"title":"견적","customer":"갑","site":"주소","items":[{"name":"철거","qty":"1","price":"500000"}],"vat":"excl"}'::jsonb); perform pg_sleep(0.002); update public.quotes set updated_at = clock_timestamp() where id = qid;
  qid := j->>'id'; select data into q0 from public.quotes where id = qid;
  select public._ms(updated_at) into ver from public.quotes where id = qid;
  j := public.oa_doc_quote_save(k, null, qid, (q0->'quote') || '{"customer":"을"}'::jsonb, ver); perform pg_sleep(0.002); update public.quotes set updated_at = clock_timestamp() where id = qid; if j ? 'error' then raise exception 'T8 admin %', j; end if;
  j := public.op_quote_save(pw, qid, jsonb_set(q0, '{quote,items}', '[{"name":"철거","qty":"2","price":"500000"}]') || '{"device":"phone","updatedAt":8}'::jsonb); perform pg_sleep(0.002); update public.quotes set updated_at = clock_timestamp() where id = qid;
  select data into cur from public.quotes where id = qid;
  if cur->'quote'->>'customer' <> '을' or cur->'quote'->'items'->0->>'qty' <> '2' or (cur->>'total')::numeric <> 1000000 or cur->>'customer' <> '을' then raise exception 'T8 %', cur; end if;
  ok := ok + 1;
  -- T9 견적서: 관리 화면 옛 ver → CHANGED
  j := public.oa_doc_quote_save(k, null, qid, (q0->'quote'), ver); perform pg_sleep(0.002); update public.quotes set updated_at = clock_timestamp() where id = qid; if j->>'error' is distinct from 'CHANGED' then raise exception 'T9 %', j; end if;
  ok := ok + 1;
  -- T10 대표 승인 뒤 견적서 도구가 내용 그대로 저장 → 승인 유지(원래 규칙)
  delete from public.doc_merge_base;
  j := public.oa_doc_quote_approve(k, null, qid, true); perform pg_sleep(0.002); update public.quotes set updated_at = clock_timestamp() where id = qid; if j ? 'error' then raise exception 'T10 appr %', j; end if;
  select data into cur from public.quotes where id = qid;
  j := public.op_quote_save(pw, qid, (cur #- '{quote,approval}') || '{"updatedAt":10}'::jsonb); perform pg_sleep(0.002); update public.quotes set updated_at = clock_timestamp() where id = qid;
  select data into cur from public.quotes where id = qid; if jsonb_typeof(cur->'quote'->'approval') <> 'object' then raise exception 'T10 approval lost'; end if;
  ok := ok + 1;
  -- T11 서명 끝난 계약서: 계약서 앱이 작성 중으로 저장해도 서명본 유지(원래 규칙)
  select id, data into cid2, c2 from public.contracts where status = 'signed' limit 1;
  j := public.op_save(pw, cid2, c2 || '{"status":"draft","title":"덮어쓰기"}'::jsonb); perform pg_sleep(0.002); update public.contracts set updated_at = clock_timestamp() where id = coalesce(cid2, cid);
  if j->>'kept' <> 'signed' or (select data->>'title' from public.contracts where id = cid2) is distinct from c2->>'title' then raise exception 'T11 %', j; end if;
  ok := ok + 1;
  raise notice 'PASS %', ok;
end $$;
