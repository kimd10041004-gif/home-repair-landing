-- docs_v8: 계약서 앱의 계약서 카드 기능(입금 관리, 인건비·수익, 완료확인서와 서명 링크, 계약서 삭제)을 새 관리 화면 계약서에 옮기기 위한 서버 부분.
--
-- 1) 계약서 앱 저장(op_save): 서명 끝난 계약서도 docs_v6의 세 갈래 합치기를 한다.
--    관리 화면이 서명 끝난 계약서에 받은 돈·완료확인서·원가를 기록한 뒤 계약서 앱이 그 전 내용으로 저장해도 지워지지 않게.
--    (관리 화면이 고친 적이 없으면 남겨 둔 내용이 없어 예전과 똑같이 저장된다)
-- 2) oa_doc_contract_act: 받은 돈 기록·지우기, 비용 추가·지우기, 이 현장 일당·일한 날, 완료확인서 저장·보수 완료 표시
-- 3) oa_doc_contract_extra: 인건비 기본 일당, 완료확인서 서명 여부, 아직 안 붙은 링크 서명
-- 4) oa_doc_contract_dsign: 완료확인서 서명 링크(14일)
-- 5) oa_doc_contract_dsign_apply: 링크로 들어온 완료확인서 서명을 계약서에 붙이기
-- 6) oa_doc_contract_delete: 서명 전·사진 없는 계약서 지우기(doc_trash에 남김)
-- 7) 세 갈래 합치기(_doc_merge3): id 있는 줄 목록은 줄 단위로 합치기

CREATE OR REPLACE FUNCTION public.op_save(p_pass text, p_id text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare w jsonb := public._role(p_pass, array['manager']); cur public.contracts; st text := coalesce(p_data->>'status', 'draft'); mg jsonb;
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
  -- docs_v6: 관리 화면이 그사이 고친 칸은 지키고 계약서 앱이 고친 칸만 반영(서명 전 계약서만)
  -- docs_v8: 서명 끝난 계약서도(관리 화면이 받은 돈·완료확인서·원가를 기록하므로) 같은 세 갈래 합치기
  if found and (cur.status <> 'signed' or st = 'signed') then
    mg := public._doc_merge_in('c', p_id, cur.data, p_data);
    if mg is distinct from p_data then
      p_data := mg;
      st := coalesce(p_data->>'status', 'draft');
      if st not in ('draft','request','signed') then st := 'draft'; end if;
      -- 관리 화면이 서명 요청을 보낸 뒤 계약서 앱이 내용을 고쳤으면, 계약서 앱 규칙대로 요청을 취소하고 작성 중으로(보낸 링크와 내용이 어긋나지 않게)
      if st = 'request' and (p_data - 'updated' - 'status' - 'reqLink' - 'reqAt' - 'hash' - 'sup' - 'consents' - 'signer' - 'unsignedByOwner')
           is distinct from (cur.data - 'updated' - 'status' - 'reqLink' - 'reqAt' - 'hash' - 'sup' - 'consents' - 'signer' - 'unsignedByOwner') then
        p_data := p_data || jsonb_build_object('status', 'draft'); st := 'draft';
      end if;
    end if;
  end if;
  p_data := p_data - 'unsignedByOwner';
  insert into public.contracts(id, data, status, updated_at) values (p_id, p_data, st, now())
    on conflict (id) do update set data = excluded.data, status = excluded.status, updated_at = now();
  if st <> 'request' then update public.sign_requests set status = 'void' where contract_id = p_id and status = 'pending'; end if;
  return jsonb_build_object('ok', true, 'data', public._c_for(w, p_data));
end $function$;

-- 2) 받은 돈·원가·인건비·완료확인서 기록(계약서 앱의 입금 관리, 인건비·수익, 완료확인서 카드와 같은 내용)
--    서명 끝난 계약서도 고칠 수 있는 칸만 하나씩(op) 바꾼다. 서명·계약 내용은 건드리지 않는다.
--    권한: 받은 돈·완료확인서는 대표·실장(완료확인서는 담당 팀장도, op_done_save와 같음), 원가·인건비는 대표만(계약서 앱과 같음).
create or replace function public._doc_ymd_ok(p text) returns boolean language sql immutable as $$
  select coalesce(p, '') ~ '^\d{4}-\d{2}-\d{2}$'
$$;

create or replace function public.oa_doc_contract_act(p_key text, p_actor text, p_id text, p_op text, p_arg jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  w jsonb := public._doc_who(a); r text := coalesce(w->>'role', '');
  cur public.contracts; d jsonb; x jsonb; arr jsonb; nd jsonb; od jsonb; amt numeric; i int; nm text;
  s jsonb := coalesce((select settings from public.owner where id = 1), '{}'::jsonb);
  nowms bigint := (extract(epoch from now()) * 1000)::bigint; today text := to_char((now() at time zone 'Asia/Seoul')::date, 'YYYY-MM-DD');
  reset boolean := false; nvoid int := 0;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if r = '' then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if coalesce(p_op, '') not in ('pay.add', 'pay.del', 'cost.add', 'cost.del', 'wage.set', 'done.save', 'done.fix') or jsonb_typeof(p_arg) <> 'object' or pg_column_size(p_arg) > 20000 then
    return jsonb_build_object('error', 'BAD_INPUT'); end if;
  if p_op like 'pay.%' and r not in ('owner', 'manager') then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if (p_op like 'cost.%' or p_op = 'wage.set') and r <> 'owner' then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into cur from public.contracts where id = p_id for update;
  if not found or not public._mine(w, cur.data) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  d := cur.data;

  if p_op = 'pay.add' then
    amt := public._doc_num(p_arg->>'amount');
    if amt <= 0 or amt > 100000000000 or coalesce(p_arg->>'kind', '') not in ('dep', 'mid', 'bal', 'etc', 'ext') or not public._doc_ymd_ok(p_arg->>'date')
       or coalesce(p_arg->>'method', '') not in ('계좌이체', '현금', '카드', '기타')
       or length(coalesce(p_arg->>'payer', '')) > 30 or length(coalesce(p_arg->>'memo', '')) > 60 then return jsonb_build_object('error', 'BAD_INPUT'); end if;
    arr := case when jsonb_typeof(d->'payments') = 'array' then d->'payments' else '[]'::jsonb end;
    if jsonb_array_length(arr) >= 300 then return jsonb_build_object('error', 'BAD_INPUT'); end if;
    -- 계약서 앱 payDialog와 같은 모양: id 'p'+시각(36진수)+3자, at, amount(숫자), kind, date, method, payer, memo
    x := jsonb_build_object('id', 'p' || public._doc_b36(nowms) || public._doc_rand(3), 'at', nowms, 'amount', amt, 'kind', p_arg->>'kind', 'date', p_arg->>'date',
      'method', p_arg->>'method', 'payer', btrim(coalesce(p_arg->>'payer', '')), 'memo', btrim(coalesce(p_arg->>'memo', '')));
    nd := d || jsonb_build_object('payments', arr || jsonb_build_array(x));
  elsif p_op = 'pay.del' then
    arr := case when jsonb_typeof(d->'payments') = 'array' then d->'payments' else '[]'::jsonb end;
    if not exists(select 1 from jsonb_array_elements(arr) e where e->>'id' = p_arg->>'id') then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    x := (select e from jsonb_array_elements(arr) e where e->>'id' = p_arg->>'id' limit 1);
    nd := d || jsonb_build_object('payments', coalesce((select jsonb_agg(e order by o) from jsonb_array_elements(arr) with ordinality t(e, o) where e->>'id' is distinct from p_arg->>'id'), '[]'::jsonb));
  elsif p_op = 'cost.add' then
    amt := public._doc_num(p_arg->>'amount');
    if amt <= 0 or amt > 100000000000 or coalesce(p_arg->>'label', '') not in ('폐기물 처리', '장비·차량', '자재', '식대', '기타')
       or coalesce(p_arg->>'proof', '') not in ('세금계산서', '카드', '현금영수증', '없음') or length(coalesce(p_arg->>'memo', '')) > 40 then return jsonb_build_object('error', 'BAD_INPUT'); end if;
    arr := case when jsonb_typeof(d->'costs') = 'array' then d->'costs' else '[]'::jsonb end;
    if jsonb_array_length(arr) >= 200 then return jsonb_build_object('error', 'BAD_INPUT'); end if;
    -- 계약서 앱 costDialog와 같은 모양
    x := jsonb_build_object('id', 'k' || public._doc_b36(nowms), 'label', p_arg->>'label', 'amount', amt, 'proof', p_arg->>'proof', 'memo', btrim(coalesce(p_arg->>'memo', '')));
    if exists(select 1 from jsonb_array_elements(arr) e where e->>'id' = x->>'id') then x := jsonb_set(x, '{id}', to_jsonb((x->>'id') || public._doc_rand(2))); end if;
    nd := d || jsonb_build_object('costs', arr || jsonb_build_array(x));
  elsif p_op = 'cost.del' then
    arr := case when jsonb_typeof(d->'costs') = 'array' then d->'costs' else '[]'::jsonb end;
    x := (select e from jsonb_array_elements(arr) e where e->>'id' = p_arg->>'id' limit 1);
    if x is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    -- 하도급계약서에서 자동으로 붙은 비용은 하도급 쪽에서(계약서 앱)
    if x->>'label' = '하도급' and coalesce(x->>'id', '') like 'sub-%' then return jsonb_build_object('error', 'SUBCON'); end if;
    nd := d || jsonb_build_object('costs', coalesce((select jsonb_agg(e order by o) from jsonb_array_elements(arr) with ordinality t(e, o) where e->>'id' is distinct from p_arg->>'id'), '[]'::jsonb));
  elsif p_op = 'wage.set' then
    nm := p_arg->>'name';
    if not (jsonb_typeof(d->'staff') = 'array' and (d->'staff') ? nm) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    nd := d;
    -- 이 현장만의 일당(crewWage)·일한 날(crewDays). null이면 지워서 기본값(사람 등록 일당·일정 날수)으로
    if p_arg ? 'wage' then
      if jsonb_typeof(p_arg->'wage') = 'null' then nd := jsonb_set(nd, '{crewWage}', coalesce(case when jsonb_typeof(nd->'crewWage') = 'object' then nd->'crewWage' end, '{}'::jsonb) - nm);
      else amt := public._doc_num(p_arg->>'wage'); if amt < 0 or amt > 10000000 then return jsonb_build_object('error', 'BAD_INPUT'); end if;
        nd := jsonb_set(nd, '{crewWage}', coalesce(case when jsonb_typeof(nd->'crewWage') = 'object' then nd->'crewWage' end, '{}'::jsonb) || jsonb_build_object(nm, amt)); end if;
    end if;
    if p_arg ? 'days' then
      if jsonb_typeof(p_arg->'days') = 'null' then nd := jsonb_set(nd, '{crewDays}', coalesce(case when jsonb_typeof(nd->'crewDays') = 'object' then nd->'crewDays' end, '{}'::jsonb) - nm);
      else amt := public._doc_num(p_arg->>'days'); if amt < 0 or amt > 366 then return jsonb_build_object('error', 'BAD_INPUT'); end if;
        nd := jsonb_set(nd, '{crewDays}', coalesce(case when jsonb_typeof(nd->'crewDays') = 'object' then nd->'crewDays' end, '{}'::jsonb) || jsonb_build_object(nm, amt)); end if;
    end if;
  elsif p_op = 'done.save' then
    if cur.status <> 'signed' then return jsonb_build_object('error', 'NOT_SIGNED'); end if;
    if not public._doc_ymd_ok(p_arg->>'date') or jsonb_typeof(coalesce(p_arg->'ck', '{}'::jsonb)) <> 'object' or jsonb_typeof(coalesce(p_arg->'fix', '[]'::jsonb)) <> 'array'
       or jsonb_array_length(coalesce(p_arg->'fix', '[]'::jsonb)) > 30 or length(coalesce(p_arg->>'memo', '')) > 600 or length(coalesce(p_arg->>'who', '')) > 40 then
      return jsonb_build_object('error', 'BAD_INPUT'); end if;
    -- 계약서 앱 doneDialog와 같은 모양: {date, ck{항목:참/거짓}, fix[{t, amt(글자), due, doneAt}], memo, who} + 서명 칸은 서버가 정함
    nd := jsonb_build_object('date', p_arg->>'date',
      'ck', coalesce((select jsonb_object_agg(k, v = 'true'::jsonb) from jsonb_each(coalesce(p_arg->'ck', '{}'::jsonb)) t(k, v) where k ~ '^[a-z]{2,10}$'), '{}'::jsonb),
      'fix', coalesce((select jsonb_agg(jsonb_build_object('t', left(btrim(f->>'t'), 120), 'amt', public._doc_num(f->>'amt')::bigint::text,
             'due', case when public._doc_ymd_ok(f->>'due') then f->>'due' else '' end, 'doneAt', case when public._doc_ymd_ok(f->>'doneAt') then f->>'doneAt' else '' end) order by o)
        from jsonb_array_elements(coalesce(p_arg->'fix', '[]'::jsonb)) with ordinality t(f, o) where jsonb_typeof(f) = 'object' and btrim(coalesce(f->>'t', '')) <> ''), '[]'::jsonb),
      'memo', btrim(coalesce(p_arg->>'memo', '')), 'who', btrim(coalesce(p_arg->>'who', '')));
    od := case when jsonb_typeof(d->'done') = 'object' then d->'done' end;
    -- 내용(서명 칸 빼고)이 바뀌면 받은 서명을 지우고 다시 받는다(계약서 앱과 같음). 같으면 서명은 그대로
    reset := od is null or ((od - 'sig' - 'ssig' - 'at' - 'signer' - 'via') || nd) is distinct from (od - 'sig' - 'ssig' - 'at' - 'signer' - 'via');
    if reset then
      nd := (coalesce(od, '{}'::jsonb) - 'signer' - 'via') || nd || jsonb_build_object('sig', null, 'ssig', s->'sig', 'at', null);
      update public.done_signs set status = 'void' where contract_id = p_id and status = 'pending';
      get diagnostics nvoid = row_count;
    else nd := od || nd; end if;
    nd := d || jsonb_build_object('done', nd);
  elsif p_op = 'done.fix' then
    if cur.status <> 'signed' or jsonb_typeof(d->'done') <> 'object' then return jsonb_build_object('error', 'NOT_SIGNED'); end if;
    i := (p_arg->>'i')::int;
    if i is null or i < 0 or i >= jsonb_array_length(coalesce(d#>'{done,fix}', '[]'::jsonb)) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    -- 보수 완료 표시·취소(서명은 그대로: 계약서 앱 donefix와 같음)
    nd := jsonb_set(d, array['done', 'fix', i::text, 'doneAt'], to_jsonb(case when coalesce(d#>>array['done', 'fix', i::text, 'doneAt'], '') = '' then today else '' end));
  end if;

  nd := nd || jsonb_build_object('updated', nowms);
  -- 계약서 앱이 이 수정 전 내용으로 저장해도 지워지지 않게(op_save 세 갈래 합치기)
  perform public._doc_base_keep('c', p_id, cur.data);
  update public.contracts set data = nd, updated_at = now() where id = p_id;
  perform public._org_log(a, 'dada', 'contract.' || p_op, 'contract', p_id, jsonb_strip_nulls(jsonb_build_object('no', d->'no', 'amount', x->'amount', 'kind', x->'kind', 'label', x->'label', 'name', nm, 'reset', case when p_op = 'done.save' then reset end, 'voided', nullif(nvoid, 0))));
  return jsonb_build_object('ok', true, 'updated', public._ms(now()), 'reset', reset);
end $$;

-- 3) 계약서 한 장의 덧붙임 정보(관리 화면 서버만 씀): 인건비 기본 일당, 완료확인서 서명이 들어왔는지, 아직 안 붙은 링크 서명(확인코드 비교용)
create or replace function public.oa_doc_contract_extra(p_key text, p_actor text, p_id text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); w jsonb := public._doc_who(a); c public.contracts;
  s jsonb := coalesce((select settings from public.owner where id = 1), '{}'::jsonb);
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if w is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into c from public.contracts where id = p_id;
  if not found or not public._mine(w, c.data) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true,
    'doneSig', coalesce(jsonb_typeof(c.data#>'{done,sig}'), 'null') <> 'null',
    'doneSsig', coalesce(jsonb_typeof(c.data#>'{done,ssig}'), 'null') <> 'null',
    'supSig', coalesce(jsonb_typeof(s->'sig'), 'null') <> 'null',
    'files', (select count(*) from public.docs x where x.ot = 'c' and x.oid = c.id),
    -- 사람 등록의 일당(인건비 계산 기본값). 대표만
    'wages', case when w->>'role' <> 'owner' then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('name', e->>'name', 'wage', public._doc_num(e->>'wage'), 'role', e->>'role'))
      from jsonb_array_elements(case when jsonb_typeof(s->'staff') = 'array' then s->'staff' else '[]'::jsonb end) e
      where jsonb_typeof(c.data->'staff') = 'array' and (c.data->'staff') ? (e->>'name')), '[]'::jsonb) end,
    'pendingApply', case when c.status = 'signed' and jsonb_typeof(c.data->'done') = 'object' and coalesce(jsonb_typeof(c.data#>'{done,sig}'), 'null') = 'null'
      then coalesce((select jsonb_agg(jsonb_build_object('token', x.token, 'hash', x.hash) order by x.signed_at desc) from public.done_signs x where x.contract_id = c.id and x.status = 'signed'), '[]'::jsonb)
      else '[]'::jsonb end);
end $$;

-- 4) 완료확인서 서명 링크 만들기(계약서 앱 dSend → op_dsign_create와 같음). 확인코드(doneHash)는 관리 화면 서버가 지금 내용으로 계산해 넘기고,
--    그사이 내용이 바뀌지 않았는지 p_ver(저장 시각)로 확인한다.
create or replace function public.oa_doc_contract_dsign(p_key text, p_actor text, p_id text, p_ver bigint, p_hash text) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); w jsonb := public._doc_who(a); c public.contracts; snap jsonb; tok text; nvoid int := 0;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if coalesce(w->>'role', '') not in ('owner', 'manager', 'leader') then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if coalesce(p_hash, '') !~ '^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$' then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  select * into c from public.contracts where id = p_id for update;
  if not found or not public._mine(w, c.data) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if c.status <> 'signed' then return jsonb_build_object('error', 'NOT_SIGNED'); end if;
  if jsonb_typeof(c.data->'done') <> 'object' then return jsonb_build_object('error', 'NO_DONE'); end if;
  if coalesce(jsonb_typeof(c.data#>'{done,sig}'), 'null') <> 'null' then return jsonb_build_object('error', 'DONE_SIGNED'); end if;
  if public._ms(c.updated_at) is distinct from p_ver then return jsonb_build_object('error', 'CHANGED'); end if;
  -- dSnapOf: 서명·서명 시각·서명자·방법은 비우고, 손님에게 안 보낼 칸은 op_dsign_create처럼 뺀다
  snap := jsonb_set(c.data, '{done}', ((c.data->'done') - 'signer' - 'via') || jsonb_build_object('sig', null, 'at', null));
  snap := snap - 'payments' - 'staff' - 'sched' - 'schedMemo' - 'crewDays' - 'crewWage' - 'costs' - 'sub' - 'reqLink' - 'subpay' - 'idv';
  update public.done_signs set status = 'void' where contract_id = p_id and status = 'pending';
  get diagnostics nvoid = row_count;
  tok := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
  insert into public.done_signs(token, contract_id, snapshot, hash, by) values (tok, p_id, snap, p_hash, coalesce(w->>'name', '사장님'));
  perform public._org_log(a, 'dada', 'contract.dsign', 'contract', p_id, jsonb_build_object('no', c.data->'no', 'hash', p_hash, 'voided', nvoid));
  return jsonb_build_object('ok', true, 'link', 'https://sign.bandeutjipsuri.co.kr/d/?t=' || tok);
end $$;

-- 5) 링크로 들어온 완료확인서 서명을 계약서에 붙이기(계약서 앱 loadDS와 같음): 지금 완료확인서의 확인코드가 서명한 링크의 코드와 같을 때만
create or replace function public.oa_doc_contract_dsign_apply(p_key text, p_actor text, p_id text, p_token text, p_hash text) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); w jsonb := public._doc_who(a); c public.contracts; x public.done_signs;
  s jsonb := coalesce((select settings from public.owner where id = 1), '{}'::jsonb); dn jsonb;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if w is null then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into c from public.contracts where id = p_id for update;
  if not found or not public._mine(w, c.data) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into x from public.done_signs where token = p_token and contract_id = p_id;
  if not found or x.status <> 'signed' or x.hash is distinct from p_hash then return jsonb_build_object('error', 'NO_MATCH'); end if;
  if c.status <> 'signed' or jsonb_typeof(c.data->'done') <> 'object' or coalesce(jsonb_typeof(c.data#>'{done,sig}'), 'null') <> 'null' then return jsonb_build_object('ok', true, 'applied', false); end if;
  dn := (c.data->'done') || jsonb_build_object('sig', x.sig, 'at', public._ms(x.signed_at), 'signer', coalesce(x.signer, ''), 'via', 'link');
  if coalesce(jsonb_typeof(dn->'ssig'), 'null') = 'null' and w->>'role' <> 'leader' and coalesce(jsonb_typeof(s->'sig'), 'null') <> 'null' then dn := dn || jsonb_build_object('ssig', s->'sig'); end if;
  perform public._doc_base_keep('c', p_id, c.data);
  update public.contracts set data = data || jsonb_build_object('done', dn, 'updated', (extract(epoch from now()) * 1000)::bigint), updated_at = now() where id = p_id;
  perform public._org_log(a, 'dada', 'contract.dsign_in', 'contract', p_id, jsonb_build_object('no', c.data->'no', 'signer', x.signer));
  return jsonb_build_object('ok', true, 'applied', true);
end $$;

-- 6) 계약서 지우기(계약서 앱 '이 계약서 삭제'). 관리 화면에서는 서명 전(작성 중·서명 대기) 계약서만, 사진·서류가 붙어 있지 않을 때만 지운다:
--    계약서를 지우면 붙은 사진·서류도 함께 지워져(contracts_docs_gone) 되살릴 수 없기 때문. 지운 계약서는 doc_trash에 통째로 남긴다.
create or replace function public.oa_doc_contract_delete(p_key text, p_actor text, p_id text) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); w jsonb := public._doc_who(a); c public.contracts; nvoid int := 0;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if coalesce(w->>'role', '') not in ('owner', 'manager') then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into c from public.contracts where id = p_id for update;
  if not found or not public._mine(w, c.data) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if c.status = 'signed' then return jsonb_build_object('error', 'SIGNED'); end if;
  if exists(select 1 from public.docs x where x.ot = 'c' and x.oid = c.id) then return jsonb_build_object('error', 'HAS_FILES'); end if;
  insert into public.doc_trash(kind, id, data, by) values ('c', p_id, jsonb_build_object('data', c.data, 'status', c.status, 'updated_at', c.updated_at), a);
  update public.sign_requests set status = 'void' where contract_id = p_id and status = 'pending';
  get diagnostics nvoid = row_count;
  delete from public.doc_merge_base where kind = 'c' and id = p_id;
  delete from public.contracts where id = p_id;
  perform public._org_log(a, 'dada', 'contract.delete', 'contract', p_id, jsonb_build_object('no', c.data->'no', 'status', c.status, 'voided', nvoid));
  return jsonb_build_object('ok', true);
end $$;


-- 7) 세 갈래 합치기에서 'id'가 있는 줄 목록(받은 돈·비용 등)은 줄 단위로 합친다:
--    한쪽이 더한 줄은 남기고, 한쪽이 지운 줄은 지운다. (예전에는 둘 다 고치면 계약서 앱 목록이 통째로 이겨 관리 화면이 더한 줄이 사라질 수 있었다)
--    id 없는 목록(공사 항목 등)은 예전과 같다.
create or replace function public._doc_ids_ok(x jsonb) returns boolean language sql immutable as $$
  select x is null or jsonb_typeof(x) = 'null' or (jsonb_typeof(x) = 'array' and not exists(
    select 1 from jsonb_array_elements(x) e where jsonb_typeof(e) <> 'object' or coalesce(e->>'id', '') = ''))
$$;
create or replace function public._doc_merge3(b jsonb, a jsonb, p jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare k text; o jsonb := '{}'::jsonb; v jsonb; bi jsonb; e jsonb; r jsonb := '[]'::jsonb; seen text[] := '{}';
begin
  if p is not distinct from b then return a; end if;          -- 계약서 앱이 안 건드림 → 관리 화면 값
  if a is not distinct from b then return p; end if;          -- 관리 화면이 안 건드림 → 계약서 앱 값
  if p is not distinct from a then return a; end if;
  if jsonb_typeof(b) = 'object' and jsonb_typeof(a) = 'object' and jsonb_typeof(p) = 'object' then
    for k in select x from jsonb_object_keys(b) x union select x from jsonb_object_keys(a) x union select x from jsonb_object_keys(p) x loop
      v := public._doc_merge3(b -> k, a -> k, p -> k);
      if v is not null then o := o || jsonb_build_object(k, v); end if;
    end loop;
    return o;
  end if;
  -- docs_v8: id 있는 줄 목록은 줄 단위로
  if jsonb_typeof(a) = 'array' and jsonb_typeof(p) = 'array' and jsonb_array_length(a) + jsonb_array_length(p) > 0
     and public._doc_ids_ok(a) and public._doc_ids_ok(p) and public._doc_ids_ok(b) then
    bi := coalesce((select jsonb_object_agg(x->>'id', x) from jsonb_array_elements(case when jsonb_typeof(b) = 'array' then b else '[]'::jsonb end) x), '{}'::jsonb);
    -- 관리 화면 순서대로, 그다음 계약서 앱에만 있는 줄
    for e in select x from jsonb_array_elements(a) x union all select x from jsonb_array_elements(p) x loop
      k := e->>'id';
      continue when k = any(seen);
      seen := seen || k;
      -- 원래 있던 줄을 한쪽이 지웠으면 지움
      if bi ? k and (not exists(select 1 from jsonb_array_elements(a) x where x->>'id' = k) or not exists(select 1 from jsonb_array_elements(p) x where x->>'id' = k)) then continue; end if;
      v := public._doc_merge3(bi -> k, (select x from jsonb_array_elements(a) x where x->>'id' = k limit 1), (select x from jsonb_array_elements(p) x where x->>'id' = k limit 1));
      if v is not null then r := r || jsonb_build_array(v); end if;
    end loop;
    return r;
  end if;
  return p;                                                    -- 둘 다 다르게 고침 → 나중에 저장한 계약서 앱 값
end $$;

revoke all on function public._doc_ymd_ok(text) from public;
revoke all on function public._doc_ids_ok(jsonb) from public;
revoke all on function public.oa_doc_contract_act(text, text, text, text, jsonb) from public;
revoke all on function public.oa_doc_contract_extra(text, text, text) from public;
revoke all on function public.oa_doc_contract_dsign(text, text, text, bigint, text) from public;
revoke all on function public.oa_doc_contract_dsign_apply(text, text, text, text, text) from public;
revoke all on function public.oa_doc_contract_delete(text, text, text) from public;
grant execute on function public.oa_doc_contract_act(text, text, text, text, jsonb) to anon, authenticated;
grant execute on function public.oa_doc_contract_extra(text, text, text) to anon, authenticated;
grant execute on function public.oa_doc_contract_dsign(text, text, text, bigint, text) to anon, authenticated;
grant execute on function public.oa_doc_contract_dsign_apply(text, text, text, text, text) to anon, authenticated;
grant execute on function public.oa_doc_contract_delete(text, text, text) to anon, authenticated;
