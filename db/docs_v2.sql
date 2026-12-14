-- ─────────────────────────────────────────────────────────────────────────
-- 계약·견적 2단계 (관리자 화면 '계약·견적' 칸) — 견적서 쓰기·고치기·대표 승인, 계약서 쓰기·고치기
--
-- docs_v1.sql(읽기) 위에 올린다. 계약서 앱(dada-contract)과 같은 표(quotes·contracts)에 같은 모양으로 쓴다.
-- 계약서 앱 함수(op_quote_save·op_quote_approve·op_save)의 규칙을 그대로 따른다:
-- - 견적서: 내용이 그대로면 대표 승인을 남기고, 바뀌면 승인을 지운다(op_quote_save와 같음). 합계는 서버가 계산한다
--   (항목 단가×수량 합 − 할인, '만 원 아래 버림'이 켜져 있으면 만 원 아래를 버림. 운영 견적서와 같은 식임을 12/14 확인).
-- - 대표 승인: 사장님만, 사장님 서명(owner.settings.sig)이 있어야 함(op_quote_approve와 같음).
-- - 계약서: 서명 끝난 계약서는 여기서 고치지 않는다(변경 계약·완료 확인은 계약서 앱). 작성 중 계약서를 고치면
--   보낸 서명 링크는 취소된다(op_save와 같음). 실장은 원가·인건비를 못 바꾼다(op_save와 같음).
-- - 서명 요청 만들기는 여기서 하지 않는다: 손님 서명 화면이 계약서 내용을 검사하는 코드(hashOf)가 계약서 앱 본체에 있어 맞출 수 없음.
-- - 새 계약서의 계약 조건(취소·지체·하자·확인·통지 등)은 가장 최근 계약서와 같게 가져온다(값을 코드에 적지 않음).
-- - 입력에 없는 칸은 원래 값을 그대로 둔다(덮어써서 내용이 사라지지 않게). 손님 연락처 권한이 없으면 연락처 칸은 아예 안 바꾼다.
-- 되돌리기: docs_v2_rollback.sql
-- ─────────────────────────────────────────────────────────────────────────

-- 글자로 적힌 숫자 읽기("1,200,000" → 1200000). 못 읽으면 0
create or replace function public._doc_num(p text) returns numeric
language plpgsql immutable set search_path = public as $$
declare s text := regexp_replace(coalesce(p, ''), '[^0-9.\-]', '', 'g');
begin
  if s = '' or s !~ '^-?[0-9]*\.?[0-9]+$' then return 0; end if;
  return s::numeric;
exception when others then return 0;
end $$;

-- 견적 합계: 항목 단가×수량 합 − 할인(금액, 또는 '10%'처럼 비율), '만 원 아래 버림'이면 만 원 단위로 버림
create or replace function public._doc_quote_total(q jsonb) returns bigint
language plpgsql immutable set search_path = public as $$
declare s numeric := 0; d numeric := 0; t numeric; it jsonb; dtx text := coalesce(q->>'discount', '');
begin
  for it in select * from jsonb_array_elements(case when jsonb_typeof(q->'items') = 'array' then q->'items' else '[]'::jsonb end) loop
    s := s + public._doc_num(it->>'price') * public._doc_num(it->>'qty');
  end loop;
  if dtx ~ '%' then d := round(s * public._doc_num(dtx) / 100); else d := public._doc_num(dtx); end if;
  t := greatest(s - d, 0);
  if coalesce((q->>'roundDown')::boolean, false) then t := floor(t / 10000) * 10000; end if;
  return round(t)::bigint;
end $$;

-- 영문 소문자·숫자 n자리
create or replace function public._doc_rand(n int, p_upper boolean default false) returns text
language sql volatile set search_path = public, extensions as $$
  select string_agg(substr(case when p_upper then 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' else 'abcdefghijkmnpqrstuvwxyz23456789' end,
    1 + (get_byte(b, i) % 32), 1), '')
  from (select extensions.gen_random_bytes(n) b) x, generate_series(0, n - 1) i
$$;

-- 견적서를 고칠 수 있는 사람: 사장님 또는 견적 고치기 '회사 전체'
create or replace function public._doc_qedit(a text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.org_people where id = a and is_root and status = 'active')
      or public._org_rank_at(a, 'quote.edit', 'dada', null, null) >= 4
$$;

-- '맡은 것만' 견적 고치기(상담 직원): 새 견적서를 쓰고, 내가 쓴 견적서(data.by)만 고친다
create or replace function public._doc_qown(a text) returns boolean
language sql stable security definer set search_path = public as $$
  select public._org_has_any(a, 'quote.edit', 'dada')
$$;

-- 쓰기 화면에 필요한 것: 권한, 사장님 기본값(계약금 비율·작업 시간 등), 계약 항목 묶음(presets), 작업자 이름, 지난 견적에 자주 쓴 항목
create or replace function public.oa_doc_meta(p_key text, p_actor text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  w jsonb := public._doc_who(a);
  root boolean := exists(select 1 from public.org_people where id = a and is_root);
  s jsonb := coalesce((select settings from public.owner where id = 1), '{}'::jsonb);
  qe boolean := public._doc_qedit(a);
  qo boolean := public._doc_qown(a);
  ce boolean := coalesce(w->>'role', '') in ('owner', 'manager');
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return jsonb_build_object('ok', true, 'canEditQuote', qe or qo, 'quoteOwn', not qe and qo, 'canEditContract', ce, 'canApprove', root,
    'pii', root or public._org_has_any(a, 'cust.pii', 'dada'),
    'hasSig', root and coalesce(jsonb_typeof(s->'sig'), '') = 'array' and jsonb_array_length(s->'sig') > 0,
    'defaults', jsonb_strip_nulls(jsonb_build_object('dep', s->'dep', 'late', s->'late', 'delay', s->'delay', 'tFrom', s->'tFrom', 'tTo', s->'tTo')),
    'presets', case when not ce then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('name', x->'name', 'desc', x->'desc', 'unit', x->'unit', 'waste', x->'waste', 'price', x->'price')))
        from jsonb_array_elements(case when jsonb_typeof(s->'presets') = 'array' then s->'presets' else '[]'::jsonb end) x where jsonb_typeof(x) = 'object'), '[]'::jsonb) end,
    -- 작업자: 이름만(연락처·계좌 등은 안 보냄)
    'crew', case when not ce then '[]'::jsonb else coalesce((select jsonb_agg(x->>'name') from jsonb_array_elements(case when jsonb_typeof(s->'staff') = 'array' then s->'staff' else '[]'::jsonb end) x
        where jsonb_typeof(x) = 'object' and coalesce(x->>'name', '') <> ''), '[]'::jsonb) end,
    -- 지난 견적서 항목: 같은 이름·단위끼리 묶어 가장 최근 단가, 많이 쓴 순
    'quoteItems', case when not (qe or qo) then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('name', n, 'spec', sp, 'unit', u, 'price', pr, 'uses', c) order by c desc, n)
        from (select it->>'name' n, it->>'unit' u, count(*) c,
                (array_agg(it->>'price' order by q.updated_at desc))[1] pr, (array_agg(coalesce(it->>'spec', '') order by q.updated_at desc))[1] sp
              from (select * from public.quotes order by updated_at desc limit 100) q,
                   jsonb_array_elements(case when jsonb_typeof(q.data->'quote'->'items') = 'array' then q.data->'quote'->'items' else '[]'::jsonb end) it
              where coalesce(it->>'name', '') <> ''
              group by 1, 2 order by count(*) desc limit 80) z), '[]'::jsonb) end);
end $$;

-- 견적서 저장(새로 만들기: p_id 빈 값). 돌려주는 것: {ok, id}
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
    pre := 'DD-' || to_char(today, 'YYMMDD') || '-';
    vno := pre || lpad((1 + (select count(*) from public.quotes where data->>'no' like pre || '%'))::text, 2, '0');
  end if;
  nq := (oq - 'approval') || p_quote || jsonb_build_object('id', qid, 'no', vno);
  if coalesce(nq->>'date', '') = '' then nq := nq || jsonb_build_object('date', to_char(today, 'YYYY-MM-DD')); end if;
  -- 대표 승인: 내용이 그대로면 남기고 바뀌면 지움(op_quote_save와 같음)
  if jsonb_typeof(oq->'approval') = 'object' and (oq - 'approval' - 'contractAt') = (nq - 'approval' - 'contractAt') then
    nq := nq || jsonb_build_object('approval', oq->'approval'); kept := true;
  end if;
  d := coalesce(old.data, '{}'::jsonb) || jsonb_build_object(
    'id', qid, 'no', vno, 'title', coalesce(nq->>'title', ''), 'customer', coalesce(nq->>'customer', ''), 'site', coalesce(nq->>'site', ''),
    'siteType', coalesce(nq->>'siteType', ''), 'date', nq->>'date', 'total', public._doc_quote_total(nq),
    'vatLabel', case when nq->>'vat' = 'incl' then '부가세 포함' else '부가세 별도' end,
    'updatedAt', (extract(epoch from now()) * 1000)::bigint, 'device', 'admin', 'quote', nq)
    -- 쓴 사람(새 견적서만): '맡은 것만' 권한이 자기 견적서를 찾을 때
    || case when isnew then jsonb_build_object('by', a) else '{}'::jsonb end;
  insert into public.quotes(id, data, updated_at) values (qid, d, now())
    on conflict (id) do update set data = excluded.data, updated_at = now();
  perform public._org_log(a, 'dada', case when isnew then 'quote.add' else 'quote.edit' end, 'quote', qid,
    jsonb_build_object('no', vno, 'total', d->'total', 'approvalCleared', (jsonb_typeof(oq->'approval') = 'object' and not kept)));
  return jsonb_build_object('ok', true, 'id', qid, 'no', vno, 'total', d->'total', 'approvalCleared', (jsonb_typeof(oq->'approval') = 'object' and not kept));
end $$;

-- 대표 승인 켜기·끄기: 사장님만, 사장님 서명이 있어야(op_quote_approve와 같음)
create or replace function public.oa_doc_quote_approve(p_key text, p_actor text, p_id text, p_on boolean) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  d jsonb; sig jsonb;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not exists(select 1 from public.org_people where id = a and is_root and status = 'active') then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select data into d from public.quotes where id = p_id for update;
  if not found or coalesce(jsonb_typeof(d->'quote'), '') <> 'object' then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if coalesce(p_on, false) then
    sig := (select settings->'sig' from public.owner where id = 1);
    if coalesce(jsonb_typeof(sig), '') <> 'array' or jsonb_array_length(sig) = 0 then return jsonb_build_object('error', 'NO_SIG'); end if;
    d := jsonb_set(d, '{quote,approval}', jsonb_build_object('at', (extract(epoch from now()) * 1000)::bigint, 'sig', sig));
  else
    d := d #- '{quote,approval}';
  end if;
  update public.quotes set data = d, updated_at = now() where id = p_id;
  perform public._org_log(a, 'dada', case when coalesce(p_on, false) then 'quote.approve' else 'quote.unapprove' end, 'quote', p_id, '{}');
  return jsonb_build_object('ok', true, 'at', d->'quote'->'approval'->'at');
end $$;

-- 계약서 저장(새로 만들기: p_id 빈 값). 작성 중 계약서만. 돌려주는 것: {ok, id, voided(취소된 서명 링크 수)}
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
    cid := 'm' || public._doc_rand(12);
    s := coalesce((select settings from public.owner where id = 1), '{}'::jsonb);
    -- 계약 조건은 가장 최근 계약서에서(없으면 비워 두고 계약서 앱이 채움). 지체·지연은 사장님 설정 우선
    select jsonb_strip_nulls(jsonb_build_object('cancel', x.data->'cancel', 'late', x.data->'late', 'delay', x.data->'delay', 'defectM', x.data->'defectM',
             'confirmDays', x.data->'confirmDays', 'noticeDays', x.data->'noticeDays', 'tol', x.data->'tol'))
      into terms from public.contracts x where jsonb_typeof(x.data->'cancel') = 'object' order by x.updated_at desc limit 1;
    terms := coalesce(terms, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object('late', s->'late', 'delay', s->'delay'));
    -- 새 계약서 기본값: 운영 계약서와 같은 칸, 공급자는 사장님 설정
    base := jsonb_build_object(
      'id', cid, 'no', 'DD-' || to_char(today, 'YYMMDD') || '-' || public._doc_rand(4, true), 'tv', 3, 'status', 'draft',
      'date', to_char(today, 'YYYY-MM-DD'), 'created', nowms, 'title', '',
      'client', jsonb_build_object('kind', 'person', 'name', '', 'phone', '', 'birth', '', 'addr', '', 'bizname', '', 'bizno', ''),
      'site', jsonb_build_object('addr', '', 'type', '', 'typeEtc', '', 'py', '', 'm2', '', 'year', ''),
      'work', jsonb_build_object('name', '', 'start', '', 'end', '', 'tFrom', coalesce(s->>'tFrom', '09:00'), 'tTo', coalesce(s->>'tTo', '17:00')),
      'items', '[]'::jsonb, 'vat', 'excl', 'discount', 0,
      'pay', jsonb_build_object('dep', coalesce((s->>'dep')::numeric, 30), 'mid', 0, 'bal', 100 - coalesce((s->>'dep')::numeric, 30), 'balDays', 0, 'midWhen', ''),
      'waste', 'incl', 'wasteNote', '', 'keep', '', 'special', '[]'::jsonb,
      'check', jsonb_build_object('elev', false, 'keep', false, 'mgmt', false, 'util', false, 'wall', false, 'year', false, 'photo', false, 'waste', '', 'breaker', false, 'license', false),
      'consents', '{}'::jsonb, 'sigs', jsonb_build_object('client', null, 'supplier', null), 'signer', '',
      'staff', '[]'::jsonb, 'schedMemo', '', 'crewWage', '{}'::jsonb, 'payments', '[]'::jsonb,
      'sup', jsonb_strip_nulls(jsonb_build_object('name', s->'name', 'brand', s->'brand', 'rep', s->'rep', 'bizno', s->'bizno', 'addr', s->'addr', 'phone', s->'phone',
        'lic', s->'lic', 'ins', s->'ins', 'insCo', s->'insCo', 'insLimit', s->'insLimit', 'bank', s->'bank', 'acct', s->'acct', 'holder', s->'holder'))) || terms;
  else
    select * into cur from public.contracts where id = cid for update;
    if not found or not public._mine(w, cur.data) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    -- 서명 끝난 계약서는 계약서 앱(변경 계약)에서
    if cur.status = 'signed' then return jsonb_build_object('error', 'SIGNED'); end if;
    base := cur.data;
  end if;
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

revoke execute on function public._doc_num(text), public._doc_quote_total(jsonb), public._doc_rand(int, boolean), public._doc_qedit(text), public._doc_qown(text) from public, anon, authenticated;
revoke execute on function public.oa_doc_meta(text, text), public.oa_doc_quote_save(text, text, text, jsonb), public.oa_doc_quote_approve(text, text, text, boolean),
  public.oa_doc_contract_save(text, text, text, jsonb) from public;
grant execute on function public.oa_doc_meta(text, text), public.oa_doc_quote_save(text, text, text, jsonb), public.oa_doc_quote_approve(text, text, text, boolean),
  public.oa_doc_contract_save(text, text, text, jsonb) to anon, authenticated;
