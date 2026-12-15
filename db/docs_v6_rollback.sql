-- docs_v6 되돌리기: 계약서 앱 저장(op_save, op_quote_save)을 원래대로, 관리 화면 저장을 docs_v2 모양으로.
drop function if exists public.oa_doc_contract_save(text, text, text, jsonb, bigint);
drop function if exists public.oa_doc_quote_save(text, text, text, jsonb, bigint);
CREATE OR REPLACE FUNCTION public.op_save(p_pass text, p_id text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare w jsonb := public._role(p_pass, array['manager']); cur public.contracts; st text := coalesce(p_data->>'status', 'draft');
begin
  if w ? 'err' then return jsonb_build_object('error', w->>'err'); end if;
  if jsonb_typeof(p_data) <> 'object' or pg_column_size(p_data) > 400000 or p_data->>'id' is distinct from p_id then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  if st not in ('draft','request','signed') then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  select * into cur from public.contracts where id = p_id for update;
  if w->>'role' = 'manager' then
    p_data := (p_data - 'costs' - 'crewWage') || jsonb_strip_nulls(jsonb_build_object('costs', cur.data->'costs', 'crewWage', cur.data->'crewWage'));
  end if;
  if found and cur.status = 'signed' and st <> 'signed' and coalesce(p_data->>'unsignedByOwner', '') <> 'true' then
    return jsonb_build_object('ok', true, 'data', public._c_for(w, cur.data), 'kept', 'signed');
  end if;
  if found and cur.status = 'signed' and st = 'signed' then
    p_data := p_data || jsonb_build_object('sigs', cur.data->'sigs', 'consents', cur.data->'consents', 'signer', cur.data->'signer', 'signedAt', cur.data->'signedAt', 'hash', cur.data->'hash', 'sup', cur.data->'sup');
  end if;
  p_data := p_data - 'unsignedByOwner';
  insert into public.contracts(id, data, status, updated_at) values (p_id, p_data, st, now())
    on conflict (id) do update set data = excluded.data, status = excluded.status, updated_at = now();
  if st <> 'request' then update public.sign_requests set status = 'void' where contract_id = p_id and status = 'pending'; end if;
  return jsonb_build_object('ok', true, 'data', public._c_for(w, p_data));
end $function$

;
CREATE OR REPLACE FUNCTION public.op_quote_save(p_pass text, p_id text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare w jsonb := public._role(p_pass, array['manager']);
  old jsonb; oq jsonb; nq jsonb;
begin
  if w ? 'err' then return jsonb_build_object('error', w->>'err'); end if;
  if p_id is null or p_id !~ '^[A-Za-z0-9_-]{4,40}$' or jsonb_typeof(p_data) <> 'object' or pg_column_size(p_data) > 200000 or p_data->>'id' is distinct from p_id then
    return jsonb_build_object('error', 'BAD_INPUT'); end if;
  if jsonb_typeof(p_data->'quote') = 'object' then
    p_data := jsonb_set(p_data, '{quote}', (p_data->'quote') - 'approval');
    select data into old from public.quotes where id = p_id;
    oq := old->'quote';
    if jsonb_typeof(oq) = 'object' and jsonb_typeof(oq->'approval') = 'object' then
      nq := p_data->'quote';
      if (oq - 'approval' - 'contractAt') = (nq - 'approval' - 'contractAt') then
        p_data := jsonb_set(p_data, '{quote,approval}', oq->'approval');
      end if;
    end if;
  end if;
  insert into public.quotes(id, data, updated_at) values (p_id, p_data, now()) on conflict (id) do update set data = excluded.data, updated_at = now();
  return jsonb_build_object('ok', true);
end $function$

;

create or replace function public.oa_doc_contract_save(p_key text, p_actor text, p_id text, p_data jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  w jsonb := public._doc_who(a);
  cid text := nullif(p_id, '');
  cur public.contracts; base jsonb; d jsonb; s jsonb; terms jsonb; today date := (now() at time zone 'Asia/Seoul')::date; nowms bigint := (extract(epoch from now()) * 1000)::bigint;
  nvoid int := 0; isnew boolean := false; pii boolean;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if coalesce(w->>'role', '') not in ('owner', 'manager') then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if jsonb_typeof(p_data) <> 'object' or pg_column_size(p_data) > 300000
     or (p_data ? 'items' and (jsonb_typeof(p_data->'items') <> 'array' or jsonb_array_length(p_data->'items') > 100))
     or (p_data ? 'special' and (jsonb_typeof(p_data->'special') <> 'array' or jsonb_array_length(p_data->'special') > 40))
     or (p_data ? 'staff' and jsonb_typeof(p_data->'staff') <> 'array')
     or (p_data ? 'client' and jsonb_typeof(p_data->'client') <> 'object')
     or (cid is not null and cid !~ '^[A-Za-z0-9_-]{4,40}$') then
    return jsonb_build_object('error', 'BAD_INPUT'); end if;
  pii := coalesce((w->>'pii')::boolean, false);
  -- 서명·본인인증·받은 돈·공급자 등은 여기서 바꾸지 않음
  p_data := p_data - 'id' - 'no' - 'status' - 'sigs' - 'hash' - 'signer' - 'signedAt' - 'consents' - 'idv' - 'done' - 'reqLink' - 'reqAt'
                   - 'sup' - 'payments' - 'sub' - 'created' - 'updated' - 'tv' - 'fill' - '_lim' - 'unsignedByOwner';
  if w->>'role' = 'manager' then p_data := p_data - 'costs' - 'crewWage'; end if;
  if not pii and p_data ? 'client' then p_data := jsonb_set(p_data, '{client}', (p_data->'client') - 'phone' - 'birth' - 'bizno'); end if;
  if cid is null then
    isnew := true;
    -- id: 계약서 앱 rid()처럼 시각(36진수) + 영문·숫자 5자
    cid := public._doc_b36((extract(epoch from now()) * 1000)::bigint) || public._doc_rand(5);
    s := coalesce((select settings from public.owner where id = 1), '{}'::jsonb);
    -- 새 계약서 기본값: 계약서 앱 newContract()와 같은 칸·같은 값(core.js). 사장님 설정이 없으면 DEF_S 값
    base := jsonb_build_object(
      'id', cid, 'no', 'DD-' || to_char(today, 'YYMMDD') || '-' || public._doc_rand(4, true),
      'title', '', 'created', nowms, 'updated', nowms, 'status', 'draft', 'date', to_char(today, 'YYYY-MM-DD'),
      'client', jsonb_build_object('kind', 'person', 'name', '', 'birth', '', 'bizname', '', 'bizno', '', 'phone', '', 'addr', ''),
      'site', jsonb_build_object('addr', '', 'type', '아파트', 'typeEtc', '', 'm2', '', 'py', '', 'year', ''),
      'work', jsonb_build_object('name', '', 'start', '', 'end', '', 'tFrom', coalesce(nullif(s->>'tFrom', ''), '09:00'), 'tTo', coalesce(nullif(s->>'tTo', ''), '17:00')),
      'items', '[]'::jsonb, 'keep', '', 'vat', 'excl', 'waste', 'sep', 'wasteNote', '', 'discount', 0,
      'pay', jsonb_build_object('dep', coalesce(s->'dep', '30'::jsonb), 'mid', 0, 'bal', 100 - public._doc_num(coalesce(s->>'dep', '30')), 'midWhen', '', 'balDays', 0),
      'late', coalesce(s->'late', '6'::jsonb), 'delay', coalesce(s->'delay', '0.5'::jsonb), 'cancel', jsonb_build_object('days', 3, 'before', 5, 'after', 10, 'refund', 7),
      'confirmDays', 3, 'defectM', 1, 'noticeDays', 7, 'special', '["","",""]'::jsonb, 'tv', 3, 'tol', 5, 'kind', 'demo', 'plumb', jsonb_build_object('who', 'other', 'co', ''),
      'check', jsonb_build_object('mgmt', false, 'elev', false, 'wall', false, 'year', false, 'photo', false, 'util', false, 'keep', false, 'waste', '', 'breaker', false, 'license', false),
      'consents', jsonb_build_object('all', false, 'c3', false, 'c11', false, 'c15', false, 'c18', false, 'priv', false),
      'sup', null, 'sigs', jsonb_build_object('client', null, 'supplier', null), 'signer', '', 'signedAt', null, 'hash', null, 'reqLink', '');
  else
    select * into cur from public.contracts where id = cid for update;
    if not found or not public._mine(w, cur.data) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    -- 서명 끝난 계약서는 계약서 앱(변경 계약)에서
    if cur.status = 'signed' then return jsonb_build_object('error', 'SIGNED'); end if;
    base := cur.data;
  end if;
  -- 견적서에서 만든 계약서면 그 견적서에 '계약서 만듦' 표시(quote.js처럼 quote.contractAt). quoteId 칸은 계약서에 남기지 않음
  if isnew and coalesce(p_data->>'quoteId', '') ~ '^[A-Za-z0-9_-]{4,40}$' then
    update public.quotes set data = jsonb_set(data, '{quote,contractAt}', to_jsonb(nowms)), updated_at = now()
      where id = p_data->>'quoteId' and jsonb_typeof(data->'quote') = 'object';
  end if;
  p_data := p_data - 'quoteId';
  -- 손님 칸은 합쳐서(입력에 없는 칸은 원래 값)
  d := base || (p_data - 'client');
  if p_data ? 'client' then d := jsonb_set(d, '{client}', coalesce(base->'client', '{}'::jsonb) || (p_data->'client')); end if;
  d := d || jsonb_build_object('id', cid, 'status', 'draft', 'updated', nowms);
  insert into public.contracts(id, data, status, updated_at) values (cid, d, 'draft', now())
    on conflict (id) do update set data = excluded.data, status = 'draft', updated_at = now();
  -- 내용이 바뀌었으니 보낸 서명 링크는 취소(op_save와 같음)
  if not isnew then
    update public.sign_requests set status = 'void' where contract_id = cid and status = 'pending';
    get diagnostics nvoid = row_count;
  end if;
  perform public._org_log(a, 'dada', case when isnew then 'contract.add' else 'contract.edit' end, 'contract', cid, jsonb_build_object('no', d->'no', 'voided', nvoid));
  return jsonb_build_object('ok', true, 'id', cid, 'no', d->'no', 'voided', nvoid);
end $$;
create or replace function public.oa_doc_quote_save(p_key text, p_actor text, p_id text, p_quote jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  root boolean := exists(select 1 from public.org_people where id = a and is_root);
  pii boolean; qe boolean := public._doc_qedit(a);
  qid text := nullif(p_id, '');
  old public.quotes; oq jsonb := '{}'::jsonb; nq jsonb; d jsonb; vno text; today date := (now() at time zone 'Asia/Seoul')::date; pre text; kept boolean := false; isnew boolean := false;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not (qe or public._doc_qown(a)) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if jsonb_typeof(p_quote) <> 'object' or pg_column_size(p_quote) > 150000
     or (p_quote ? 'items' and (jsonb_typeof(p_quote->'items') <> 'array' or jsonb_array_length(p_quote->'items') > 200))
     or (p_quote ? 'stages' and (jsonb_typeof(p_quote->'stages') <> 'array' or jsonb_array_length(p_quote->'stages') > 10))
     or (qid is not null and qid !~ '^[A-Za-z0-9_-]{4,40}$') then
    return jsonb_build_object('error', 'BAD_INPUT'); end if;
  pii := root or public._org_has_any(a, 'cust.pii', 'dada');
  -- 서버가 정하는 칸은 받지 않음
  p_quote := p_quote - 'approval' - 'id' - 'no' - 'contractAt';
  if not pii then p_quote := p_quote - 'phone' - 'custEmail' - 'custRegno'; end if;
  if qid is null then
    isnew := true;
    qid := 'q' || public._doc_rand(12);
  else
    select * into old from public.quotes where id = qid for update;
    if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    -- '맡은 것만'이면 내가 쓴 견적서만(남의 견적서는 있는지도 모르게)
    if not qe and coalesce(old.data->>'by', '') <> a then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    if jsonb_typeof(old.data->'quote') = 'object' then oq := old.data->'quote'; end if;
  end if;
  -- 견적 번호: 원래 번호 그대로, 새 견적서는 DD-날짜-순번(계약서 앱과 같은 모양)
  vno := coalesce(nullif(oq->>'no', ''), nullif(old.data->>'no', ''));
  if vno is null then
    -- quote.js nextNo: 같은 날 번호 중 가장 큰 것 + 1
    pre := 'DD-' || to_char(today, 'YYMMDD') || '-';
    vno := pre || lpad((1 + coalesce((select max(substring(data->>'no' from '^' || pre || '([0-9]+)')::int) from public.quotes where data->>'no' like pre || '%'), 0))::text, 2, '0');
  end if;
  nq := (oq - 'approval') || p_quote || jsonb_build_object('id', qid, 'no', vno);
  if coalesce(nq->>'date', '') = '' then nq := nq || jsonb_build_object('date', to_char(today, 'YYYY-MM-DD')); end if;
  -- 새 견적서 입금 계좌가 비면 사장님 설정 계좌(견적서 도구 acctOf와 같은 모양: 은행 계좌 (예금주))
  if isnew and btrim(coalesce(nq->>'account', '')) = '' then
    nq := nq || jsonb_build_object('account', btrim(concat_ws(' ',
      nullif(btrim(coalesce((select settings->>'bank' from public.owner where id = 1), '')), ''),
      nullif(btrim(coalesce((select settings->>'acct' from public.owner where id = 1), '')), ''),
      case when btrim(coalesce((select settings->>'holder' from public.owner where id = 1), '')) <> '' then '(' || (select settings->>'holder' from public.owner where id = 1) || ')' end)));
  end if;
  -- 대표 승인: 내용이 그대로면 남기고 바뀌면 지움(op_quote_save와 같음)
  if jsonb_typeof(oq->'approval') = 'object' and (oq - 'approval' - 'contractAt') = (nq - 'approval' - 'contractAt') then
    nq := nq || jsonb_build_object('approval', oq->'approval'); kept := true;
  end if;
  d := coalesce(old.data, '{}'::jsonb) || jsonb_build_object(
    'id', qid, 'no', vno, 'title', coalesce(nq->>'title', ''), 'customer', coalesce(nq->>'customer', ''), 'site', coalesce(nq->>'site', ''),
    'siteType', coalesce(nq->>'siteType', ''), 'date', nq->>'date', 'total', public._doc_quote_total(nq),
    'vatLabel', public._doc_quote_calc(nq)->>'label',
    'updatedAt', (extract(epoch from now()) * 1000)::bigint, 'device', 'admin', 'quote', nq)
    -- 쓴 사람(새 견적서만): '맡은 것만' 권한이 자기 견적서를 찾을 때
    || case when isnew then jsonb_build_object('by', a) else '{}'::jsonb end;
  insert into public.quotes(id, data, updated_at) values (qid, d, now())
    on conflict (id) do update set data = excluded.data, updated_at = now();
  perform public._org_log(a, 'dada', case when isnew then 'quote.add' else 'quote.edit' end, 'quote', qid,
    jsonb_build_object('no', vno, 'total', d->'total', 'approvalCleared', (jsonb_typeof(oq->'approval') = 'object' and not kept)));
  return jsonb_build_object('ok', true, 'id', qid, 'no', vno, 'total', d->'total', 'approvalCleared', (jsonb_typeof(oq->'approval') = 'object' and not kept));
end $$;
create or replace function public.oa_doc_contract_request(p_key text, p_actor text, p_id text, p_ver bigint, p_data jsonb, p_hash text) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); w jsonb := public._doc_who(a); cur public.contracts;
  s jsonb := coalesce((select settings from public.owner where id = 1), '{}'::jsonb); reqat bigint; exp jsonb; nd jsonb; snap jsonb; tok text; link text;
  nowms bigint := (extract(epoch from now()) * 1000)::bigint; nvoid int := 0;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if coalesce(w->>'role', '') not in ('owner', 'manager') then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if jsonb_typeof(p_data) <> 'object' or coalesce(p_hash, '') !~ '^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$' then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  select * into cur from public.contracts where id = p_id for update;
  if not found or not public._mine(w, cur.data) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if cur.status = 'signed' then return jsonb_build_object('error', 'SIGNED'); end if;
  if cur.status <> 'draft' or coalesce(cur.data->>'kind', 'demo') <> 'demo' then return jsonb_build_object('error', 'NOT_DRAFT'); end if;
  if public._ms(cur.updated_at) is distinct from p_ver then return jsonb_build_object('error', 'CHANGED'); end if;
  if jsonb_array_length(public._doc_req_missing(cur.data)) > 0 then return jsonb_build_object('error', 'MISSING', 'missing', public._doc_req_missing(cur.data)); end if;
  reqat := (p_data->>'reqAt')::bigint;
  if reqat is null or abs(nowms - reqat) > 600000 then return jsonb_build_object('error', 'CHANGED'); end if;
  -- 확인코드를 계산한 내용이 지금 계약서 + 요청 칸과 똑같아야 함(사장님 설정이 그사이 바뀌어도 다시)
  exp := public._doc_req_fill(cur.data, reqat) - 'sigs';
  if exp is distinct from (p_data - 'sigs') then return jsonb_build_object('error', 'CHANGED'); end if;
  nd := public._doc_req_fill(cur.data, reqat) || jsonb_build_object('hash', p_hash, 'updated', nowms,
    'sigs', jsonb_build_object('client', null, 'supplier', case when jsonb_typeof(cur.data#>'{sigs,supplier}') = 'array' then cur.data#>'{sigs,supplier}' else s->'sig' end));
  -- op_create_request와 같음: 손님에게 안 보낼 칸을 빼고 요청 기록, 이전 대기 링크 취소, 토큰 24자
  snap := nd - 'payments' - 'staff' - 'sched' - 'schedMemo' - 'crewDays' - 'crewWage' - 'costs' - 'sub' - 'done' - 'reqLink';
  update public.sign_requests set status = 'void' where contract_id = p_id and status = 'pending';
  get diagnostics nvoid = row_count;
  tok := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
  insert into public.sign_requests(token, contract_id, snapshot, hash) values (tok, p_id, snap, p_hash);
  link := 'https://sign.bandeutjipsuri.co.kr/s/?t=' || tok;
  update public.contracts set data = nd || jsonb_build_object('reqLink', link), status = 'request', updated_at = now() where id = p_id;
  perform public._org_log(a, 'dada', 'contract.request', 'contract', p_id, jsonb_build_object('no', nd->'no', 'hash', p_hash, 'voided', nvoid));
  return jsonb_build_object('ok', true, 'link', link, 'hash', p_hash);
end $$;
revoke execute on function public.oa_doc_contract_save(text, text, text, jsonb), public.oa_doc_quote_save(text, text, text, jsonb) from public;
grant execute on function public.oa_doc_contract_save(text, text, text, jsonb), public.oa_doc_quote_save(text, text, text, jsonb) to anon, authenticated;
drop function if exists public._doc_merge_in(text, text, jsonb, jsonb);
drop function if exists public._doc_base_keep(text, text, jsonb);
drop function if exists public._doc_merge3(jsonb, jsonb, jsonb);
drop table if exists public.doc_merge_base;
