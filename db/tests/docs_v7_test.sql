-- docs_v7 시험: 견적 번호 고치기·견적서 지우기(보관함에 남김)·공급자 정보 읽고 고치기 (bash db/tests/docs_run.sh)
\set ON_ERROR_STOP on
do $$
declare k text := repeat('k', 40); j jsonb; qid text; qid2 text; lee text; before jsonb; n int;
begin
  -- 견적 번호: 직접 적으면 그 번호, 비우면 새 번호, 이상한 글자는 무시
  j := public.oa_doc_quote_save(k, null, null, '{"no":"DD-261215-77","customer":"갑","site":"주소","items":[{"name":"철거","qty":"1","price":"500000"}],"vat":"excl"}'::jsonb);
  qid := j->>'id'; assert j->>'no' = 'DD-261215-77', 'no typed ' || j::text;
  assert (select data->>'no' from public.quotes where id = qid) = 'DD-261215-77' and (select data->'quote'->>'no' from public.quotes where id = qid) = 'DD-261215-77', 'no stored';
  j := public.oa_doc_quote_save(k, null, null, '{"no":"","customer":"을","site":"주소","items":[{"name":"철거","qty":"1","price":"500000"}]}'::jsonb);
  qid2 := j->>'id'; assert j->>'no' ~ '^DD-[0-9]{6}-[0-9]{2}$', 'no auto ' || j::text;
  j := public.oa_doc_quote_save(k, null, qid2, '{"no":"<script>"}'::jsonb);
  assert (select data->>'no' from public.quotes where id = qid2) ~ '^DD-[0-9]{6}-[0-9]{2}$', 'bad no ignored';
  j := public.oa_doc_quote_save(k, null, qid2, '{"no":"DD-261215-78"}'::jsonb);
  assert (select data->>'no' from public.quotes where id = qid2) = 'DD-261215-78', 'no edit';
  raise notice 'PASS 견적 번호 고치기';
  -- 목록 한 줄에 '계약서 만듦'
  update public.quotes set data = jsonb_set(data, '{quote,contractAt}', '1765000000000') where id = qid2;
  assert (select x->>'contractAt' from jsonb_array_elements(public.oa_doc_list(k, null)->'quotes') x where x->>'id' = qid2) = '1765000000000', 'list contractAt';
  assert (select x->'contractAt' from jsonb_array_elements(public.oa_doc_list(k, null)->'quotes') x where x->>'id' = qid) is null, 'list no contractAt';
  raise notice 'PASS 목록에 계약서 만듦 표시';
  -- 지우기: 보관함에 통째로 남고, 기록이 남음
  before := (select data from public.quotes where id = qid);
  j := public.oa_doc_quote_delete(k, null, qid); assert j->>'ok' = 'true', 'delete ' || j::text;
  assert not exists(select 1 from public.quotes where id = qid), 'gone';
  assert (select data->'data' from public.doc_trash where kind = 'q' and id = qid) = before, 'trash keeps all';
  assert exists(select 1 from public.org_log where action = 'quote.delete' and target_id = qid), 'log';
  j := public.oa_doc_quote_delete(k, null, qid); assert j->>'error' = 'NOT_FOUND', 'again ' || j::text;
  j := public.oa_doc_quote_delete(k, null, 'x'); assert j->>'error' = 'BAD_INPUT', 'bad id';
  j := public.oa_doc_quote_delete('wrongkeywrongkeywrongkeywrongkeywrongkey', null, qid2); assert j->>'error' = 'FORBIDDEN', 'key';
  raise notice 'PASS 견적서 지우기(보관함에 남김)';
  -- 견적 권한 없는 팀장: 지우기·공급자 정보 못 함
  select id into lee from public.org_people where login = 'lee';
  if lee is not null and not public._doc_qedit(lee) and not public._doc_qown(lee) then
    assert public.oa_doc_quote_delete(k, lee, qid2)->>'error' = 'FORBIDDEN', 'lee delete';
    assert public.oa_doc_biz(k, lee)->>'error' = 'FORBIDDEN', 'lee biz';
    assert public.oa_doc_biz_save(k, lee, '{"name":"x"}')->>'error' = 'FORBIDDEN', 'lee biz save';
    raise notice 'PASS 권한 없는 사람은 못 지우고 공급자 정보도 못 봄';
  end if;
  -- 공급자 정보: 대표가 읽고 고침, 준 칸만 바뀜, 직인은 사진만
  j := public.oa_doc_biz(k, null); assert j->>'canEdit' = 'true' and j ? 'biz', 'biz read ' || j::text;
  before := (select settings from public.owner where id = 1);
  j := public.oa_doc_biz_save(k, null, '{"name":"다다철거","kakao":"dada","stamp":"data:image/jpeg;base64,AAAA","sig":"x","bank":"y"}'::jsonb);
  assert j->>'ok' = 'true', 'biz save ' || j::text;
  assert (select settings->>'kakao' from public.owner where id = 1) = 'dada' and (select settings->>'stamp' from public.owner where id = 1) = 'data:image/jpeg;base64,AAAA', 'saved';
  assert (select settings->'sig' from public.owner where id = 1) is not distinct from before->'sig' and (select settings->'bank' from public.owner where id = 1) is not distinct from before->'bank', 'other keys untouched';
  assert public.oa_doc_biz_save(k, null, '{"stamp":"javascript:alert(1)"}')->>'error' = 'BAD_STAMP', 'bad stamp';
  assert public.oa_doc_biz_save(k, null, jsonb_build_object('name', repeat('가', 121)))->>'error' = 'BAD_INPUT', 'long';
  j := public.oa_doc_biz_save(k, null, '{"stamp":""}'); assert j->>'ok' = 'true', 'stamp clear ' || j::text;
  assert (select settings->>'stamp' from public.owner where id = 1) = '', 'stamp cleared';
  raise notice 'PASS 공급자 정보 읽고 고치기';
end $$;
-- 자동 저장: 저장이 돌려준 updated로 다음 저장을 하면 막히지 않고, 그사이 다른 곳이 고치면 CHANGED
do $$
declare k text := repeat('k', 40); j jsonb; qid text; v bigint;
begin
  j := public.oa_doc_quote_save(k, null, null, '{"customer":"자동","site":"주소","items":[{"name":"철거","qty":"1","price":"100000"}]}'::jsonb);
  qid := j->>'id'; v := (j->>'updated')::bigint;
  assert v = (select public._ms(updated_at) from public.quotes where id = qid), 'updated matches row';
  j := public.oa_doc_quote_save(k, null, qid, '{"customer":"자동2"}'::jsonb, v);
  assert j->>'ok' = 'true', 'autosave chain ' || j::text;
  v := (j->>'updated')::bigint;
  update public.quotes set updated_at = updated_at + interval '1 second' where id = qid;  -- 그사이 견적서 도구가 저장
  j := public.oa_doc_quote_save(k, null, qid, '{"customer":"자동3"}'::jsonb, v);
  assert j->>'error' = 'CHANGED', 'changed ' || j::text;
  assert (select data->>'customer' from public.quotes where id = qid) = '자동2', 'not overwritten';
  raise notice 'PASS 자동 저장 이어 저장·덮어쓰기 막기';
end $$;
