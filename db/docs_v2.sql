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

-- 견적서 숫자 읽기(quote.js toInt·toQty와 같게): 정수는 숫자만 모아서, 수량은 숫자·점만 모아 앞에서부터 읽는다
create or replace function public._doc_int(p text) returns numeric
language sql immutable set search_path = public as $$
  select coalesce(nullif(regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g'), '')::numeric, 0)
$$;
create or replace function public._doc_qty(p text) returns numeric
language sql immutable set search_path = public as $$
  select coalesce(nullif(nullif(substring(regexp_replace(coalesce(p, ''), '[^0-9.]', '', 'g') from '^[0-9]*\.?[0-9]*'), ''), '.')::numeric, 0)
$$;

-- 견적 합계(quote.js compute와 같은 식):
--   줄 금액 = 반올림(수량×단가), 이름도 금액도 없는 줄은 뺌
--   할인 = 할인 칸의 숫자(합계보다 크면 합계까지), '만원 미만 절사'면 남는 만 원 미만을 할인에 더함
--   부가세: excl(별도: 합계=공급가액) · add(10% 더해 청구) · incl(단가에 포함) · none(미적용)
create or replace function public._doc_quote_calc(q jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare s numeric := 0; amt numeric; it jsonb; disc numeric; net numeric; r numeric; m text := coalesce(nullif(q->>'vat', ''), 'excl'); total numeric;
begin
  for it in select * from jsonb_array_elements(case when jsonb_typeof(q->'items') = 'array' then q->'items' else '[]'::jsonb end) loop
    amt := round(public._doc_qty(it->>'qty') * public._doc_int(it->>'price'));
    if trim(coalesce(it->>'name', '')) <> '' or amt <> 0 then s := s + amt; end if;
  end loop;
  disc := least(public._doc_int(q->>'discount'), s); net := s - disc;
  if coalesce((q->>'roundDown')::boolean, false) then r := mod(net, 10000); net := net - r; disc := disc + r; end if;
  total := case when m = 'add' then net + round(net * 0.1) else net end;
  return jsonb_build_object('sum', s, 'disc', disc, 'net', net, 'total', total, 'mode', m,
    'label', case m when 'excl' then '부가세 별도' when 'add' then '부가세 포함' when 'incl' then '부가세 포함' when 'none' then '부가세 미적용' else '' end);
end $$;
create or replace function public._doc_quote_total(q jsonb) returns bigint
language sql immutable set search_path = public as $$ select (public._doc_quote_calc(q)->>'total')::numeric::bigint $$;



-- 36진수(소문자). JS Number.prototype.toString(36)과 같음(양의 정수)
create or replace function public._doc_b36(n bigint) returns text
language plpgsql immutable set search_path = public as $$
declare d text := '0123456789abcdefghijklmnopqrstuvwxyz'; o text := '';
begin
  if n <= 0 then return '0'; end if;
  while n > 0 loop o := substr(d, (n % 36)::int + 1, 1) || o; n := n / 36; end loop;
  return o;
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

-- ─────────────────────────────────────────────────────────────────────────
-- 서명 요청 보내기(계약서 앱 op.js sendRequest + op_create_request와 같은 순서·같은 모양)
--   1) oa_doc_contract_reqprep: 요청 때 바뀌는 칸을 채운 계약 내용(공급자 sup = 사장님 설정 13칸, 동의 비움, 상태 request, reqAt)과 빠진 것 목록
--   2) 서버(Next.js)가 그 내용으로 확인코드(hashOf)를 계산 — 손님 서명 화면이 같은 식으로 다시 계산해 맞춰 본다
--   3) oa_doc_contract_request: 그사이 계약서가 안 바뀌었는지 보고, 계약서 저장 + 이전 대기 링크 취소 + 새 서명 링크(14일)
-- 손님 서명·본인인증 화면(/s/)과 DB 서명 함수는 그대로 쓴다.
-- ─────────────────────────────────────────────────────────────────────────
create or replace function public._doc_supsnap() returns jsonb
language sql stable security definer set search_path = public as $$
  -- core.js: Object.fromEntries(SUPKEYS.map(x => [x, S[x]])), S = DEF_S + 사장님 설정
  select jsonb_build_object('name', coalesce(s->'name', '"다다워크"'), 'brand', coalesce(s->'brand', '"다다철거"'), 'rep', coalesce(s->'rep', '""'), 'bizno', coalesce(s->'bizno', '""'),
    'lic', coalesce(s->'lic', '""'), 'addr', coalesce(s->'addr', '""'), 'phone', coalesce(s->'phone', '""'), 'bank', coalesce(s->'bank', '""'), 'acct', coalesce(s->'acct', '""'),
    'holder', coalesce(s->'holder', '""'), 'ins', coalesce(s->'ins', '"no"'), 'insCo', coalesce(s->'insCo', '""'), 'insLimit', coalesce(s->'insLimit', '""'))
  from (select coalesce((select settings from public.owner where id = 1), '{}'::jsonb) s) x
$$;

-- 서명 요청 때 채우는 칸(이 칸들 말고는 계약 내용이 그대로여야 함)
create or replace function public._doc_req_fill(d jsonb, p_reqat bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select d || jsonb_build_object('sup', public._doc_supsnap(),
    'consents', case when public._doc_jsnum(d->>'tv') >= 2 then '{"all":false,"c3":false,"c11":false,"c15":false,"c18":false,"priv":false}'::jsonb
                     else '{"all":false,"c15":false,"c18":false,"priv":false}'::jsonb end,
    'signer', '', 'status', 'request', 'reqLink', '', 'reqAt', p_reqat)
$$;

-- 계약서 앱 missing(c, true): 링크로 보낼 때 꼭 있어야 하는 것(철거 계약)
create or replace function public._doc_req_missing(d jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare m jsonb := '[]'::jsonb; sp jsonb := public._doc_supsnap(); s jsonb := coalesce((select settings from public.owner where id = 1), '{}'::jsonb);
  base numeric := 0; it jsonb; total numeric; pct numeric;
begin
  for it in select * from jsonb_array_elements(case when jsonb_typeof(d->'items') = 'array' then d->'items' else '[]'::jsonb end) loop
    base := base + public._doc_jsnum(it->>'qty') * public._doc_jsnum(it->>'price'); end loop;
  base := base - public._doc_jsnum(d->>'discount');
  total := case when d->>'vat' = 'excl' then base + round(base * 0.1) else base end;
  pct := public._doc_jsnum(d#>>'{pay,dep}') + public._doc_jsnum(d#>>'{pay,mid}') + public._doc_jsnum(d#>>'{pay,bal}');
  if trim(coalesce(d#>>'{site,addr}', '')) = '' then m := m || '"현장 주소"'; end if;
  if coalesce(d#>>'{work,start}', '') = '' or coalesce(d#>>'{work,end}', '') = '' then m := m || '"공사 기간"'; end if;
  if not (total > 0) then m := m || '"공사 금액"'; end if;
  if pct <> 100 then m := m || '"지급 비율 100%"'; end if;
  if coalesce(sp->>'rep', '') = '' or coalesce(sp->>'bizno', '') = '' or coalesce(sp->>'addr', '') = '' then m := m || '"다다철거 정보(대표자·사업자번호·주소)"'; end if;
  if total >= 15000000 and coalesce(sp->>'lic', '') = '' then m := m || '"건설업 등록번호(1,500만원 이상)"'; end if;
  if jsonb_typeof(d#>'{sigs,supplier}') is distinct from 'array' and jsonb_typeof(s->'sig') is distinct from 'array' then m := m || '"수급인 서명(사장님 서명)"'; end if;
  return m;
end $$;

create or replace function public.oa_doc_contract_reqprep(p_key text, p_actor text, p_id text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); w jsonb := public._doc_who(a); cur public.contracts; d jsonb;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if coalesce(w->>'role', '') not in ('owner', 'manager') then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into cur from public.contracts where id = p_id;
  if not found or not public._mine(w, cur.data) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if cur.status = 'signed' then return jsonb_build_object('error', 'SIGNED'); end if;
  if cur.status <> 'draft' then return jsonb_build_object('error', 'NOT_DRAFT'); end if;
  if coalesce(cur.data->>'kind', 'demo') <> 'demo' then return jsonb_build_object('error', 'KIND'); end if;
  d := public._doc_req_fill(cur.data, (extract(epoch from now()) * 1000)::bigint);
  -- 서명 그림은 확인코드에 안 들어가서 돌려주지 않음(서버 밖으로도 안 나감)
  return jsonb_build_object('ok', true, 'ver', public._ms(cur.updated_at), 'data', d - 'sigs', 'missing', public._doc_req_missing(cur.data));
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

-- 계약서 본문 보기용 자료(계약서 앱 blocks()에 그대로 넣는다). 사장님·실장만(금액이 다 들어가는 문서라 팀장은 안 봄).
-- 서명 그림 대신 '서명함' 표시만, 작성 중이면 지금 사장님 설정(공급자 정보), 손님 연락처 권한이 없으면 연락처·생년월일·사업자번호 빼기
create or replace function public.oa_doc_contract_body(p_key text, p_actor text, p_id text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); w jsonb := public._doc_who(a); cur public.contracts; d jsonb; mark jsonb;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if w is null or w->>'role' not in ('owner', 'manager') then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into cur from public.contracts where id = p_id;
  if not found or not public._mine(w, cur.data) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  d := cur.data - 'costs' - 'crewWage';
  mark := jsonb_build_object('client', case when jsonb_typeof(d#>'{sigs,client}') = 'array' and jsonb_array_length(d#>'{sigs,client}') > 0 then '["signed"]'::jsonb else null end,
    'supplier', case when jsonb_typeof(d#>'{sigs,supplier}') = 'array' and jsonb_array_length(d#>'{sigs,supplier}') > 0 then '["signed"]'::jsonb else null end);
  d := jsonb_set(d, '{sigs}', mark);
  if jsonb_typeof(d->'done') = 'object' then
    d := jsonb_set(d, '{done}', (d->'done') || jsonb_build_object('sig', case when jsonb_typeof(d#>'{done,sig}') = 'array' then '["signed"]'::jsonb else null end,
      'ssig', case when jsonb_typeof(d#>'{done,ssig}') = 'array' then '["signed"]'::jsonb else null end));
  end if;
  if not coalesce((w->>'pii')::boolean, false) then
    d := jsonb_set(d, '{client}', coalesce(d->'client', '{}'::jsonb) - 'phone' - 'birth' - 'bizno');
    if jsonb_typeof(d->'fill') = 'object' then d := jsonb_set(d, '{fill}', (d->'fill') - 'phone' - 'birth' - 'bizno'); end if;
    if jsonb_typeof(d->'idv') = 'object' then d := jsonb_set(d, '{idv}', (d->'idv') - 'phone' - 'birth'); end if;
  end if;
  return jsonb_build_object('ok', true, 'data', d, 'settings', public._doc_supsnap());
end $$;

-- 추가 공사(변경 계약): 계약서 앱 op_co_save와 같은 규칙·같은 표(change_orders). 확인서 내용(snap)은 계약서 앱 coDialog와 같게 서버(API)가 만든다.
-- p_mode: 'link'(손님 서명 링크) / 'agreed'(문자·카톡으로 이미 합의, 기록만). 사장님·실장만.
create or replace function public.oa_doc_co_save(p_key text, p_actor text, p_cid text, p_id text, p_snap jsonb, p_mode text) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); w jsonb := public._doc_who(a); c public.contracts; tok text; n int; it jsonb; sup numeric := 0; vat numeric; tot numeric; vm text;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if w is null or w->>'role' not in ('owner', 'manager') then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_id !~ '^[A-Za-z0-9_-]{4,40}$' or p_mode not in ('link','agreed') or jsonb_typeof(p_snap) <> 'object' or pg_column_size(p_snap) > 60000 then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  select * into c from public.contracts where id = p_cid;
  if not found or not public._mine(w, c.data) then return jsonb_build_object('error', 'NO_CONTRACT'); end if;
  if coalesce(c.data->>'status', '') not in ('signed','request') then return jsonb_build_object('error', 'NOT_SIGNED'); end if;
  if exists(select 1 from public.change_orders where id = p_id and contract_id = p_cid and status = 'signed') then return jsonb_build_object('error', 'ALREADY_SIGNED'); end if;
  if jsonb_typeof(p_snap->'items') <> 'array' or jsonb_array_length(p_snap->'items') < 1 or jsonb_array_length(p_snap->'items') > 30 then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  for it in select * from jsonb_array_elements(p_snap->'items') loop
    if btrim(coalesce(it->>'t', '')) = '' or char_length(it->>'t') > 200 or coalesce(it->>'amt', '') !~ '^-?[0-9]{1,10}$' then return jsonb_build_object('error', 'BAD_INPUT'); end if;
    sup := sup + (it->>'amt')::numeric;
  end loop;
  vm := coalesce(p_snap->>'vm', 'excl'); if vm not in ('excl','incl','none') then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  if vm = 'excl' then vat := round(sup * 0.1); tot := sup + vat; elsif vm = 'incl' then tot := sup; vat := tot - round(sup / 1.1); sup := tot - vat; else vat := 0; tot := sup; end if;
  if coalesce((p_snap->>'total')::numeric, -1) <> tot then return jsonb_build_object('error', 'BAD_TOTAL', 'total', tot); end if;
  select coalesce(max(no), 0) into n from public.change_orders where contract_id = p_cid and id = p_id;
  if n = 0 then select coalesce(max(no), 0) + 1 into n from public.change_orders where contract_id = p_cid; end if;
  update public.change_orders set status = 'void' where contract_id = p_cid and id = p_id and status in ('pending','agreed');
  tok := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
  insert into public.change_orders(token, id, contract_id, no, snapshot, status, signed_at, by)
    values (tok, p_id, p_cid, n, p_snap || jsonb_build_object('no', n, 'supply', sup, 'vat', vat, 'total', tot), case when p_mode = 'agreed' then 'agreed' else 'pending' end,
      case when p_mode = 'agreed' then now() else null end, coalesce(w->>'name', '사장님'));
  perform public._org_log(a, 'dada', 'contract.change', 'contract', p_cid, jsonb_build_object('no', n, 'total', tot, 'mode', p_mode));
  return jsonb_build_object('ok', true, 'token', tok, 'no', n, 'total', tot);
end $$;

-- 추가 공사 취소: 계약서 앱 op_co_void와 같음(손님이 서명한 것은 못 지움). 추가 공사 id로(서명 링크 토큰은 화면에 안 내보냄)
create or replace function public.oa_doc_co_void(p_key text, p_actor text, p_cid text, p_id text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); w jsonb := public._doc_who(a); c public.contracts; n int;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if w is null or w->>'role' not in ('owner', 'manager') then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into c from public.contracts where id = p_cid;
  if not found or not public._mine(w, c.data) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if exists(select 1 from public.change_orders where contract_id = p_cid and id = p_id and status = 'signed') then return jsonb_build_object('error', 'ALREADY_SIGNED'); end if;
  update public.change_orders set status = 'void' where contract_id = p_cid and id = p_id and status in ('pending', 'agreed');
  get diagnostics n = row_count;
  if n = 0 then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  perform public._org_log(a, 'dada', 'contract.change_void', 'contract', p_cid, jsonb_build_object('id', p_id));
  return jsonb_build_object('ok', true);
end $$;

-- 추가 공사 서명 링크 다시 보내기: 기다리는 링크만
create or replace function public.oa_doc_co_link(p_key text, p_actor text, p_cid text, p_id text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); w jsonb := public._doc_who(a); c public.contracts; t text;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if w is null or w->>'role' not in ('owner', 'manager') then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into c from public.contracts where id = p_cid;
  if not found or not public._mine(w, c.data) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select token into t from public.change_orders where contract_id = p_cid and id = p_id and status = 'pending' and expires_at > now() order by created_at desc limit 1;
  if t is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true, 'token', t);
end $$;

-- 손님께 보내는 견적서 그림(계약서 앱 견적서 도구 paint와 같은 모양)을 그릴 자료: 견적 내용 + 대표 승인 서명 + 공급자 정보·도장.
-- 볼 수 있는 사람·빼는 칸은 oa_doc_quote와 같다(승인 서명만 더 나감)
create or replace function public.oa_doc_quote_paper(p_key text, p_actor text, p_id text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb := public.oa_doc_quote(p_key, p_actor, p_id); q jsonb; s jsonb := coalesce((select settings from public.owner where id = 1), '{}'::jsonb);
begin
  if r ? 'error' then return r; end if;
  q := r->'data'->'quote';
  if jsonb_typeof(q) <> 'object' then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  q := q || jsonb_build_object('approval', (select data->'quote'->'approval' from public.quotes where id = p_id));
  return jsonb_build_object('ok', true, 'quote', q,
    'biz', jsonb_build_object('name', s->'name', 'rep', s->'rep', 'bizno', s->'bizno', 'phone', s->'phone', 'addr', s->'addr', 'kakao', s->'kakao', 'stamp', s->'stamp'));
end $$;

revoke execute on function public._doc_num(text), public._doc_int(text), public._doc_qty(text), public._doc_quote_calc(jsonb), public._doc_quote_total(jsonb), public._doc_rand(int, boolean), public._doc_b36(bigint), public._doc_supsnap(), public._doc_req_fill(jsonb, bigint), public._doc_req_missing(jsonb), public._doc_qedit(text), public._doc_qown(text) from public, anon, authenticated;
revoke execute on function public.oa_doc_meta(text, text), public.oa_doc_quote_save(text, text, text, jsonb), public.oa_doc_quote_approve(text, text, text, boolean),
  public.oa_doc_contract_save(text, text, text, jsonb), public.oa_doc_contract_reqprep(text, text, text), public.oa_doc_contract_request(text, text, text, bigint, jsonb, text), public.oa_doc_contract_body(text, text, text), public.oa_doc_co_save(text, text, text, text, jsonb, text), public.oa_doc_co_void(text, text, text, text), public.oa_doc_co_link(text, text, text, text), public.oa_doc_quote_paper(text, text, text) from public;
grant execute on function public.oa_doc_meta(text, text), public.oa_doc_quote_save(text, text, text, jsonb), public.oa_doc_quote_approve(text, text, text, boolean),
  public.oa_doc_contract_save(text, text, text, jsonb), public.oa_doc_contract_reqprep(text, text, text), public.oa_doc_contract_request(text, text, text, bigint, jsonb, text), public.oa_doc_contract_body(text, text, text), public.oa_doc_co_save(text, text, text, text, jsonb, text), public.oa_doc_co_void(text, text, text, text), public.oa_doc_co_link(text, text, text, text), public.oa_doc_quote_paper(text, text, text) to anon, authenticated;
