-- 계약·견적 2단계(docs_v2) 시험: 견적서 쓰기·합계·대표 승인, 계약서 쓰기·서명 끝난 계약서 보호(로컬 시험 DB 전용)
\set ON_ERROR_STOP on
create temp table t2(name text primary key, v text);
create function pg_temp.k() returns text language sql as $$ select repeat('k', 40) $$;
create function pg_temp.id(n text) returns text language sql as $$ select v from t2 where name = n $$;

-- 0. 준비: 직원 3명(실장·팀장·상담), 사장님 설정(공급자·기본 조건·서명 없음)
do $$ declare r jsonb; n text; begin
  if not exists(select 1 from public.org_teams where id = 'dada-f9') then
    assert (public.oa_unit_save(pg_temp.k(), null, 'team', '{"id":"dada-f9","name":"현장 9팀","company":"dada","branch":"dada-main"}') ->> 'ok') = 'true', 'team';
  end if;
  foreach n in array array['kim2:김실장2:r-manager:', 'lee2:이팀장2:r-leader:dada-f9', 'park2:박상담2:r-inbound:'] loop
    r := public.oa_person_save(pg_temp.k(), null, jsonb_build_object('name', split_part(n, ':', 2), 'login', split_part(n, ':', 1), 'company', 'dada',
      'branch', 'dada-main', 'team', nullif(split_part(n, ':', 4), ''), 'role', split_part(n, ':', 3)));
    assert r ->> 'ok' = 'true', 'add ' || n || r::text;
    insert into t2 values (split_part(n, ':', 1), r ->> 'id');
    assert (public.oa_setup_set(pg_temp.k(), r ->> 'setup', 'test-pass-1234') ->> 'ok') = 'true', 'pw ' || n;
  end loop;
  insert into public.owner(id, pass_hash, settings) values (1, 'x', '{}') on conflict (id) do nothing;
  update public.owner set settings = '{"name":"다다철거","rep":"대표","bizno":"000-00-00000","bank":"은행","acct":"111","holder":"다다","dep":40,"late":7,"delay":0.3,
    "tFrom":"09:00","tTo":"17:00","presets":[{"name":"주방 철거","desc":"상하부장","price":500000,"unit":"식","waste":"incl"}],
    "staff":[{"name":"권팀장","phone":"010-0000-0000","acct":"비밀계좌","wage":200000}]}' where id = 1;
  raise notice 'PASS 0 준비';
end $$;

-- 1. 견적서 새로 만들기: 번호·합계(단가×수량 − 할인, 만 원 아래 버림)·부가세 표시·기록
do $$ declare r jsonb; d jsonb; begin
  r := public.oa_doc_quote_save(pg_temp.k(), null, '', '{"title":"시험 견적","customer":"시험손님","phone":"010-1234-5678","site":"시험구 1","siteType":"apt","vat":"excl",
    "discount":"200000","roundDown":true,"items":[{"name":"보양","price":"5000","qty":"10","unit":"EA"},{"name":"철거","price":"1800","qty":"16","unit":"평"},
    {"name":"싱크대","price":"2154300","qty":"1","unit":"식"}],"stages":[{"name":"계약금","pct":"30","when":"계약 시"},{"name":"잔금","pct":"70","when":"작업 완료 후"}],
    "approval":{"at":1},"no":"가짜번호"}');
  assert r ->> 'ok' = 'true', 'create ' || r::text;
  insert into t2 values ('q1', r ->> 'id');
  select data into d from public.quotes where id = r ->> 'id';
  -- 50,000 + 28,800 + 2,154,300 = 2,233,100 − 200,000 = 2,033,100 → 2,030,000
  assert (d ->> 'total')::bigint = 2030000, 'total ' || (d ->> 'total');
  assert d ->> 'no' ~ '^DD-[0-9]{6}-01$' and d #>> '{quote,no}' = d ->> 'no', 'number ' || (d ->> 'no');
  assert d ->> 'vatLabel' = '부가세 별도' and d ->> 'device' = 'admin' and d ->> 'customer' = '시험손님', 'outer fields';
  assert d #> '{quote,approval}' is null, 'approval cannot be set by save';
  assert exists(select 1 from public.org_log where action = 'quote.add' and target_id = r ->> 'id'), 'logged';
  -- quote.js compute와 같게: 할인은 숫자만 읽음('10%'는 10원), 합계보다 큰 할인은 합계까지, 줄마다 반올림, 부가세 방식
  assert public._doc_quote_total('{"items":[{"price":"70000","qty":"23.6"}],"discount":"10%","roundDown":false}') = 1651990, 'discount digits only';
  assert public._doc_quote_total('{"items":[{"price":"1000","qty":"2"}],"discount":"999999"}') = 0, 'discount capped at sum';
  assert public._doc_quote_total('{"items":[{"price":"1000","qty":"0.3335"},{"price":"1000","qty":"0.3335"}]}') = 668, 'round each row';
  assert public._doc_quote_total('{"items":[{"price":"100000","qty":"1"}],"vat":"add"}') = 110000, 'vat add';
  assert public._doc_quote_total('{"items":[{"price":"100000","qty":"1"}],"vat":"incl"}') = 100000 and public._doc_quote_total('{"items":[{"price":"100000","qty":"1"}],"vat":"none"}') = 100000, 'vat incl none';
  assert public._doc_quote_calc('{"vat":"add"}') ->> 'label' = '부가세 포함' and public._doc_quote_calc('{}') ->> 'label' = '부가세 별도' and public._doc_quote_calc('{"vat":"none"}') ->> 'label' = '부가세 미적용', 'labels';
  assert public._doc_quote_total('{"items":[{"name":"","price":"","qty":""}]}') = 0, 'empty row';
  assert public._doc_quote_total('{"items":[{"price":"1,000","qty":"x"}],"discount":"abc"}') = 0, 'bad numbers read as 0';
  -- 10% 할인 뒤 만 원 아래 버림(가짜 숫자)
  assert public._doc_quote_total('{"items":[{"price":"1000000","qty":"3.5"}],"discount":"350000","roundDown":true}') = 3150000, 'discount then round';
  assert public._doc_quote_total('{"items":[{"price":"1234567","qty":"1"}],"roundDown":true}') = 1230000, 'round down';
  raise notice 'PASS 1 견적서 만들기·합계';
end $$;

-- 2. 대표 승인: 서명 없으면 NO_SIG, 사장님만, 내용 그대로면 승인 남고 바뀌면 지워짐, 입력에 없는 칸은 남음
do $$ declare r jsonb; d jsonb; q text := pg_temp.id('q1'); begin
  assert public.oa_doc_quote_approve(pg_temp.k(), null, q, true) ->> 'error' = 'NO_SIG', 'no sig';
  update public.owner set settings = settings || '{"sig":[[1,2,3]]}' where id = 1;
  assert public.oa_doc_quote_approve(pg_temp.k(), pg_temp.id('kim2'), q, true) ->> 'error' = 'FORBIDDEN', 'manager cannot approve';
  assert public.oa_doc_quote_approve(pg_temp.k(), null, q, true) ->> 'ok' = 'true', 'approve';
  -- 계약서 앱이 쓴 다른 칸(tpl 등) 넣어 두기
  update public.quotes set data = jsonb_set(data, '{quote,tpl}', '"full"') || '{"extraOuter":"keep"}' where id = q;
  update public.quotes set data = jsonb_set(data, '{quote,approval}', (data #> '{quote,approval}')) where id = q;
  -- 같은 내용 저장 → 승인 남음 (tpl은 입력에 없어도 남음)
  select data -> 'quote' into d from public.quotes where id = q;
  r := public.oa_doc_quote_save(pg_temp.k(), null, q, (d - 'approval' - 'tpl'));
  assert r ->> 'ok' = 'true' and r ->> 'approvalCleared' = 'false', 'same content ' || r::text;
  select data into d from public.quotes where id = q;
  assert d #> '{quote,approval,at}' is not null and d #>> '{quote,tpl}' = 'full' and d ->> 'extraOuter' = 'keep', 'approval and unknown keys kept';
  -- 금액 바꾸면 승인 지워짐
  r := public.oa_doc_quote_save(pg_temp.k(), null, q, '{"discount":"0"}');
  assert r ->> 'approvalCleared' = 'true' and (r ->> 'total')::bigint = 2230000, 'changed ' || r::text;
  select data into d from public.quotes where id = q;
  assert d #> '{quote,approval}' is null and d #>> '{quote,customer}' = '시험손님' and jsonb_array_length(d #> '{quote,items}') = 3, 'approval cleared, rest kept';
  raise notice 'PASS 2 대표 승인';
end $$;

-- 3. 견적 권한: 상담(견적 고치기 '맡은 것만')은 새로 쓰고 내가 쓴 것만 고침, 실장은 다 씀, 이상한 입력은 막음, 연락처 권한 없으면 연락처 안 바뀜
do $$ declare r jsonb; q text := pg_temp.id('q1'); mine text; begin
  assert public.oa_doc_quote_save(pg_temp.k(), pg_temp.id('park2'), q, '{"title":"x"}') ->> 'error' = 'NOT_FOUND', 'inbound cannot touch others';
  r := public.oa_doc_quote_save(pg_temp.k(), pg_temp.id('park2'), '', '{"title":"상담 견적","customer":"손님","phone":"010-2222-3333","items":[{"name":"철거","price":"100000","qty":"2"}]}');
  assert r ->> 'ok' = 'true', 'inbound writes new ' || r::text;
  mine := r ->> 'id';
  assert (select data ->> 'by' from public.quotes where id = mine) = pg_temp.id('park2'), 'writer kept';
  assert public.oa_doc_quote_save(pg_temp.k(), pg_temp.id('park2'), mine, '{"remarks":"고침"}') ->> 'ok' = 'true', 'inbound edits own';
  assert public.oa_doc_quote_save(pg_temp.k(), null, mine, '{"remarks":"사장님"}') ->> 'ok' = 'true', 'owner edits it too';
  assert (select data ->> 'by' from public.quotes where id = mine) = pg_temp.id('park2'), 'writer not replaced by later edit';
  r := public.oa_doc_meta(pg_temp.k(), pg_temp.id('park2'));
  assert r ->> 'canEditQuote' = 'true' and r ->> 'quoteOwn' = 'true' and r ->> 'canEditContract' = 'false', 'inbound meta ' || r::text;
  delete from public.quotes where id = mine;
  assert public.oa_doc_quote_save(pg_temp.k(), pg_temp.id('lee2'), '', '{"title":"x"}') ->> 'error' = 'FORBIDDEN', 'leader cannot';
  r := public.oa_doc_quote_save(pg_temp.k(), pg_temp.id('kim2'), q, '{"remarks":"실장 메모"}');
  assert r ->> 'ok' = 'true', 'manager can';
  assert (select data #>> '{quote,remarks}' from public.quotes where id = q) = '실장 메모', 'saved';
  assert public.oa_doc_quote_save(pg_temp.k(), null, q, '{"items":"x"}') ->> 'error' = 'BAD_INPUT', 'items must be array';
  assert public.oa_doc_quote_save(pg_temp.k(), null, 'bad id!', '{}') ->> 'error' = 'BAD_INPUT', 'bad id';
  assert public.oa_doc_quote_save(pg_temp.k(), null, 'qNOPE', '{}') ->> 'error' = 'NOT_FOUND', 'missing';
  assert public.oa_doc_quote_save('wrong', null, q, '{}') ->> 'error' = 'FORBIDDEN', 'key';
  raise notice 'PASS 3 견적 권한';
end $$;

-- 4. 계약서 새로 만들기: 기본값·공급자·번호·최근 계약서 조건, 서명 관련 칸은 못 넣음, 실장은 원가·인건비 못 넣음, 팀장·상담은 못 씀
do $$ declare r jsonb; d jsonb; begin
  insert into public.contracts(id, status, data, updated_at) values ('cTERMS', 'signed', '{"title":"조건 본보기","cancel":{"days":9,"after":8},"tol":4}', now() + interval '1 hour');
  r := public.oa_doc_contract_save(pg_temp.k(), null, '', '{"title":"시험 계약","client":{"kind":"person","name":"계약손님","phone":"010-2222-3333"},
    "items":[{"name":"주방 철거","desc":"상하부장","qty":"1","unit":"식","price":500000}],"staff":["권팀장"],"costs":[{"label":"폐기물","amount":1}],
    "sigs":{"client":[[1]]},"hash":"FAKE","status":"signed","signedAt":1,"sup":{"name":"가짜"},"quoteId":"qX"}');
  assert r ->> 'ok' = 'true' and r ->> 'voided' = '0', 'create ' || r::text;
  insert into t2 values ('c1', r ->> 'id');
  select data into d from public.contracts where id = r ->> 'id';
  assert (select status from public.contracts where id = r ->> 'id') = 'draft' and d ->> 'status' = 'draft', 'draft';
  assert d ->> 'no' ~ '^DD-[0-9]{6}-[A-Z0-9]{4}$' and (d ->> 'tv')::int = 3, 'no/tv';
  -- 계약서 앱 newContract()와 같은 기본값: 공급자는 서명 요청 때 정함(sup null), 조건은 고정 기본값, 지급·지연은 사장님 설정
  assert d -> 'sup' = 'null'::jsonb, 'supplier decided at sign request (newContract sup:null)';
  assert d #> '{sigs,client}' = 'null'::jsonb and coalesce(d ->> 'hash', '') = '' and d ->> 'signedAt' is null, 'no fake signature';
  assert (d #>> '{pay,dep}')::numeric = 40 and (d #>> '{pay,bal}')::numeric = 60 and (d ->> 'late')::numeric = 7 and (d ->> 'delay')::numeric = 0.3, 'default pay/late/delay from settings';
  assert d -> 'cancel' = '{"days":3,"before":5,"after":10,"refund":7}'::jsonb and (d ->> 'tol')::int = 5 and (d ->> 'confirmDays')::int = 3
     and (d ->> 'defectM')::int = 1 and (d ->> 'noticeDays')::int = 7, 'newContract fixed terms';
  assert d #>> '{work,tFrom}' = '09:00' and d #>> '{check,elev}' = 'false' and d ->> 'waste' = 'sep' and d ->> 'kind' = 'demo' and d #>> '{site,type}' = '아파트'
     and d -> 'special' = '["","",""]'::jsonb and d #>> '{plumb,who}' = 'other' and d #>> '{consents,c18}' = 'false', 'newContract defaults';
  assert d ->> 'id' ~ '^[0-9a-z]{13,}$', 'id like rid()';
  assert d #>> '{costs,0,label}' = '폐기물' and not (d ? 'quoteId'), 'owner sets costs; quoteId not stored';
  assert exists(select 1 from public.org_log where action = 'contract.add' and target_id = r ->> 'id'), 'logged';
  -- 실장: 원가 못 바꿈(원래 값 남음)
  r := public.oa_doc_contract_save(pg_temp.k(), pg_temp.id('kim2'), pg_temp.id('c1'), '{"title":"실장이 고침","costs":[]}');
  assert r ->> 'ok' = 'true', 'manager edit ' || r::text;
  select data into d from public.contracts where id = pg_temp.id('c1');
  assert d ->> 'title' = '실장이 고침' and jsonb_array_length(d -> 'costs') = 1, 'manager cannot clear costs';
  assert d #>> '{client,name}' = '계약손님' and d #>> '{client,phone}' = '010-2222-3333', 'client kept when not sent';
  assert public.oa_doc_contract_save(pg_temp.k(), pg_temp.id('lee2'), '', '{}') ->> 'error' = 'FORBIDDEN', 'leader cannot';
  assert public.oa_doc_contract_save(pg_temp.k(), pg_temp.id('park2'), '', '{}') ->> 'error' = 'FORBIDDEN', 'inbound cannot';
  assert public.oa_doc_contract_save(pg_temp.k(), null, '', '{"items":{}}') ->> 'error' = 'BAD_INPUT', 'bad items';
  raise notice 'PASS 4 계약서 만들기';
end $$;

-- 5. 계약서 고치기: 손님 칸은 합쳐짐, 보낸 서명 링크는 취소, 서명 끝난 계약서는 SIGNED(그대로 둠)
do $$ declare r jsonb; d jsonb; c text := pg_temp.id('c1'); begin
  insert into public.sign_requests(token, contract_id, status, snapshot, hash) values ('PENDTOKEN000000000000000', c, 'pending', '{}', 'AAAA-BBBB-CCCC');
  r := public.oa_doc_contract_save(pg_temp.k(), null, c, '{"client":{"addr":"새 주소"}}');
  assert r ->> 'voided' = '1', 'pending link voided ' || r::text;
  assert (select status from public.sign_requests where token = 'PENDTOKEN000000000000000') = 'void', 'void';
  select data into d from public.contracts where id = c;
  assert d #>> '{client,addr}' = '새 주소' and d #>> '{client,name}' = '계약손님', 'client merged';
  insert into public.contracts(id, status, data) values ('cSIGNED1', 'signed', '{"title":"서명끝","sigs":{"client":[[1]]},"items":[{"name":"a","price":1}]}');
  assert public.oa_doc_contract_save(pg_temp.k(), null, 'cSIGNED1', '{"title":"바꾸기"}') ->> 'error' = 'SIGNED', 'signed protected';
  assert (select data ->> 'title' from public.contracts where id = 'cSIGNED1') = '서명끝', 'signed untouched';
  assert public.oa_doc_contract_save(pg_temp.k(), null, 'cNOPE1', '{}') ->> 'error' = 'NOT_FOUND', 'missing';
  raise notice 'PASS 5 계약서 고치기·서명 끝난 계약서 보호';
end $$;

-- 6. 쓰기 화면 정보: 작업자 이름만(계좌·일당 안 나감), 지난 견적 항목, 권한 표시
do $$ declare r jsonb; t text; begin
  r := public.oa_doc_meta(pg_temp.k(), null);
  t := r::text;
  assert r ->> 'canEditQuote' = 'true' and r ->> 'canEditContract' = 'true' and r ->> 'canApprove' = 'true' and r ->> 'hasSig' = 'true', 'owner meta ' || t;
  assert r -> 'crew' = '["권팀장"]'::jsonb and position('비밀계좌' in t) = 0 and position('200000' in t) = 0, 'crew names only';
  assert jsonb_array_length(r -> 'presets') = 1 and jsonb_array_length(r -> 'quoteItems') >= 3, 'presets and quote items';
  assert position('[[1,2,3]]' in t) = 0, 'no signature strokes';
  r := public.oa_doc_meta(pg_temp.k(), pg_temp.id('lee2'));
  assert r ->> 'canEditQuote' = 'false' and r ->> 'canEditContract' = 'false' and jsonb_array_length(r -> 'crew') = 0 and jsonb_array_length(r -> 'quoteItems') = 0, 'leader meta ' || r::text;
  r := public.oa_doc_meta(pg_temp.k(), pg_temp.id('kim2'));
  assert r ->> 'canEditQuote' = 'true' and r ->> 'canEditContract' = 'true' and r ->> 'canApprove' = 'false' and r ->> 'hasSig' = 'false', 'manager meta';
  raise notice 'PASS 6 쓰기 화면 정보';
end $$;

-- 7. 서명 요청(계약서 앱 sendRequest·op_create_request와 같은 모양): 빠진 것 안내, 그사이 바뀌면 다시, 요청 칸만 채워 저장·링크 만들기
do $$ declare r jsonb; p jsonb; d jsonb; c text; sr record; begin
  update public.owner set settings = settings || '{"addr":"시험시 시험구","sig":[[9,9]]}' where id = 1;
  r := public.oa_doc_contract_save(pg_temp.k(), null, '', '{"client":{"name":"요청손님","phone":"010-0000-1234"},"site":{"addr":"시험구 3"},"items":[{"name":"철거","qty":"2","price":100000}],"costs":[{"label":"원가","amount":1}],"payments":[{"kind":"dep","amount":1}]}');
  c := r ->> 'id';
  p := public.oa_doc_contract_reqprep(pg_temp.k(), null, c);
  assert p ->> 'ok' = 'true' and p -> 'missing' = '["공사 기간"]'::jsonb, 'missing period ' || p::text;
  assert not (p -> 'data' ? 'sigs') and p #>> '{data,status}' = 'request' and p #>> '{data,sup,addr}' = '시험시 시험구' and p #>> '{data,consents,c3}' = 'false', 'prepared fields';
  assert public.oa_doc_contract_request(pg_temp.k(), null, c, (p ->> 'ver')::bigint, p -> 'data', 'AAAA-BBBB-CCCC') ->> 'error' = 'MISSING', 'missing blocks';
  perform public.oa_doc_contract_save(pg_temp.k(), null, c, '{"work":{"start":"2026-12-20","end":"2026-12-21"}}');
  p := public.oa_doc_contract_reqprep(pg_temp.k(), null, c);
  assert p -> 'missing' = '[]'::jsonb, 'nothing missing ' || p::text;
  assert public.oa_doc_contract_reqprep(pg_temp.k(), pg_temp.id('lee2'), c) ->> 'error' = 'FORBIDDEN', 'leader cannot';
  assert public.oa_doc_contract_request(pg_temp.k(), null, c, (p ->> 'ver')::bigint - 1, p -> 'data', 'AAAA-BBBB-CCCC') ->> 'error' = 'CHANGED', 'stale version';
  assert public.oa_doc_contract_request(pg_temp.k(), null, c, (p ->> 'ver')::bigint, jsonb_set(p -> 'data', '{items,0,price}', '1'), 'AAAA-BBBB-CCCC') ->> 'error' = 'CHANGED', 'tampered content';
  assert public.oa_doc_contract_request(pg_temp.k(), null, c, (p ->> 'ver')::bigint, p -> 'data', 'bad') ->> 'error' = 'BAD_INPUT', 'bad hash';
  insert into public.sign_requests(token, contract_id, status, snapshot, hash) values ('OLDPENDING00000000000000', c, 'pending', '{}', 'AAAA-AAAA-AAAA');
  r := public.oa_doc_contract_request(pg_temp.k(), pg_temp.id('kim2'), c, (p ->> 'ver')::bigint, p -> 'data', '1234-ABCD-5678');
  assert r ->> 'ok' = 'true' and r ->> 'link' ~ '^https://sign\.bandeutjipsuri\.co\.kr/s/\?t=[A-Za-z0-9_-]{24}$', 'request ' || r::text;
  select * into sr from public.sign_requests where contract_id = c and status = 'pending';
  assert sr.hash = '1234-ABCD-5678' and sr.snapshot ->> 'hash' = '1234-ABCD-5678' and not (sr.snapshot ? 'costs') and not (sr.snapshot ? 'payments') and not (sr.snapshot ? 'reqLink'), 'snapshot like op_create_request';
  assert sr.snapshot #> '{sigs,supplier}' = '[[9,9]]'::jsonb and sr.snapshot #> '{sigs,client}' = 'null'::jsonb and sr.expires_at > now() + interval '13 days', 'owner signature, 14 days';
  assert (select status from public.sign_requests where token = 'OLDPENDING00000000000000') = 'void', 'old link voided';
  select data into d from public.contracts where id = c;
  assert (select status from public.contracts where id = c) = 'request' and d ->> 'status' = 'request' and d ->> 'reqLink' = r ->> 'link' and d ->> 'hash' = '1234-ABCD-5678', 'contract saved as request';
  assert (d - 'sigs' - 'hash' - 'updated' - 'reqLink') = ((p -> 'data') - 'reqLink' - 'hash' - 'updated'), 'saved content = hashed content';
  assert public.oa_doc_contract_reqprep(pg_temp.k(), null, c) ->> 'error' = 'NOT_DRAFT', 'already requested';
  -- 고치면(계약서 앱 '요청 취소하고 고치기'처럼) 작성 중으로, 링크 취소
  r := public.oa_doc_contract_save(pg_temp.k(), null, c, '{"keep":"에어컨"}');
  assert r ->> 'voided' = '1' and (select status from public.contracts where id = c) = 'draft', 'edit cancels request';
  -- 견적서에서 만든 계약서는 그 견적서에 '계약서 만듦'
  r := public.oa_doc_contract_save(pg_temp.k(), null, '', jsonb_build_object('quoteId', pg_temp.id('q1'), 'quoteNo', 'Q-1'));
  assert (select data #>> '{quote,contractAt}' from public.quotes where id = pg_temp.id('q1')) is not null, 'quote marked contractAt';
  assert (select data ->> 'quoteNo' from public.contracts where id = r ->> 'id') = 'Q-1', 'quoteNo kept like fromQuote';
  raise notice 'PASS 7 서명 요청';
end $$;

-- 8. 계약서 본문 자료·추가 공사(계약서 앱 op_co_save·op_co_void와 같은 규칙)·견적서 그림 자료·새 견적서 계좌
do $$ declare r jsonb; c text; q text; tok text; begin
  r := public.oa_doc_contract_save(pg_temp.k(), null, '', '{"client":{"name":"추가손님","phone":"010-0000-5555"},"site":{"addr":"시험구 8"},"items":[{"name":"철거","qty":"1","price":1000000}],"work":{"start":"2026-12-20","end":"2026-12-21"}}');
  c := r ->> 'id';
  -- 본문: 사장님·실장만, 서명 그림 대신 표시만, 원가 칸 없음
  update public.contracts set data = data || '{"sigs":{"client":null,"supplier":[[1,2]]},"costs":[{"amount":5}]}' where id = c;
  r := public.oa_doc_contract_body(pg_temp.k(), null, c);
  assert r ->> 'ok' = 'true' and r #> '{data,sigs,supplier}' = '["signed"]'::jsonb and r #> '{data,sigs,client}' = 'null'::jsonb and not (r -> 'data' ? 'costs') and r #>> '{settings,name}' = '다다철거', 'body ' || r::text;
  assert position('[[1,2]]' in r::text) = 0, 'no strokes in body';
  assert public.oa_doc_contract_body(pg_temp.k(), pg_temp.id('lee2'), c) ->> 'error' = 'FORBIDDEN', 'leader no body';
  assert public.oa_doc_contract_body(pg_temp.k(), pg_temp.id('kim2'), c) ->> 'ok' = 'true', 'manager body';
  -- 추가 공사: 작성 중 계약에는 안 됨
  r := public.oa_doc_co_save(pg_temp.k(), null, c, 'xTEST0001', '{"items":[{"t":"베란다 타일","amt":100000}],"vm":"excl","total":110000}', 'link');
  assert r ->> 'error' = 'NOT_SIGNED', 'draft no co ' || r::text;
  update public.contracts set status = 'signed', data = data || '{"status":"signed"}' where id = c;
  assert public.oa_doc_co_save(pg_temp.k(), null, c, 'xTEST0001', '{"items":[{"t":"베란다 타일","amt":100000}],"vm":"excl","total":100000}', 'link') ->> 'error' = 'BAD_TOTAL', 'bad total';
  assert public.oa_doc_co_save(pg_temp.k(), pg_temp.id('lee2'), c, 'xTEST0001', '{"items":[{"t":"a","amt":1}],"vm":"none","total":1}', 'link') ->> 'error' = 'FORBIDDEN', 'leader no co';
  r := public.oa_doc_co_save(pg_temp.k(), pg_temp.id('kim2'), c, 'xTEST0001', '{"items":[{"t":"베란다 타일","amt":100000}],"vm":"excl","total":110000}', 'link');
  assert r ->> 'ok' = 'true' and (r ->> 'no')::int = 1 and (r ->> 'total')::int = 110000, 'co saved ' || r::text;
  tok := r ->> 'token';
  assert (select status from public.change_orders where token = tok) = 'pending' and (select snapshot ->> 'vat' from public.change_orders where token = tok) = '10000'
     and (select by from public.change_orders where token = tok) = '김실장2', 'co row';
  -- 고치면 같은 번호로 새로, 이전 것은 취소
  r := public.oa_doc_co_save(pg_temp.k(), null, c, 'xTEST0001', '{"items":[{"t":"베란다 타일","amt":110000}],"vm":"incl","total":110000}', 'agreed');
  assert (r ->> 'no')::int = 1 and (select status from public.change_orders where token = tok) = 'void' and (select status from public.change_orders where token = r ->> 'token') = 'agreed', 'co edit';
  assert (select snapshot ->> 'supply' from public.change_orders where token = r ->> 'token') = '100000', 'incl split';
  -- 계약서 화면 목록에 나옴(번호·상태·토큰)
  assert (public.oa_doc_contract(pg_temp.k(), null, c) -> 'changes' -> 0 ->> 'status') = 'agreed', 'listed';
  assert not ((public.oa_doc_contract(pg_temp.k(), null, c) -> 'changes' -> 0) ? 'token'), 'no token listed';
  assert public.oa_doc_co_link(pg_temp.k(), null, c, 'xTEST0001') ->> 'error' = 'NOT_FOUND', 'agreed has no link';
  r := public.oa_doc_co_save(pg_temp.k(), null, c, 'xTEST0002', '{"items":[{"t":"문틀","amt":50000}],"vm":"none","total":50000}', 'link');
  assert (r ->> 'no')::int = 2 and public.oa_doc_co_link(pg_temp.k(), null, c, 'xTEST0002') ->> 'token' = r ->> 'token', 'resend link';
  r := public.oa_doc_co_void(pg_temp.k(), null, c, 'xTEST0001');
  assert r ->> 'ok' = 'true' and (select count(*) from public.change_orders where contract_id = c and id = 'xTEST0001' and status <> 'void') = 0, 'co void ' || r::text;
  update public.change_orders set status = 'signed' where contract_id = c and id = 'xTEST0002';
  assert public.oa_doc_co_void(pg_temp.k(), null, c, 'xTEST0002') ->> 'error' = 'ALREADY_SIGNED', 'signed co kept';
  -- 새 견적서 계좌: 비우면 사장님 설정(은행 계좌 (예금주))
  r := public.oa_doc_quote_save(pg_temp.k(), null, '', '{"customer":"계좌손님","items":[{"name":"a","price":"1000","qty":"1"}]}');
  q := r ->> 'id';
  assert (select data #>> '{quote,account}' from public.quotes where id = q) = '은행 111 (다다)', 'account default ' || (select data #>> '{quote,account}' from public.quotes where id = q);
  -- 견적서 그림 자료: 승인 서명 포함, 공급자 정보
  update public.quotes set data = jsonb_set(data, '{quote,approval}', '{"at":1,"sig":["1,2,3,4"]}') where id = q;
  r := public.oa_doc_quote_paper(pg_temp.k(), null, q);
  assert r #> '{quote,approval,sig}' = '["1,2,3,4"]'::jsonb and r #>> '{biz,rep}' = '대표' and r #>> '{quote,customer}' = '계좌손님', 'paper ' || r::text;
  assert public.oa_doc_quote_paper(pg_temp.k(), pg_temp.id('lee2'), q) ->> 'error' = 'NOT_FOUND', 'leader no quote paper';
  raise notice 'PASS 8 본문·추가 공사·견적서 그림';
end $$;
