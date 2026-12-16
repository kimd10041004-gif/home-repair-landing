-- docs_v7 되돌리기: 견적서 저장을 docs_v6 그대로, 새 함수 지우기. 지운 견적서 보관함(doc_trash)은 비어 있을 때만 지운다.
create or replace function public.oa_doc_quote_save(p_key text, p_actor text, p_id text, p_quote jsonb, p_ver bigint default null) returns jsonb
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
    -- docs_v6: 화면을 연 뒤 그사이 견적서 도구나 다른 사람이 고쳤으면 덮어쓰지 않음
    if p_ver is not null and public._ms(old.updated_at) is distinct from p_ver then return jsonb_build_object('error', 'CHANGED'); end if;
    perform public._doc_base_keep('q', qid, old.data #- '{quote,approval}');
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

create or replace function public.oa_doc_list(p_key text, p_actor text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  w jsonb := public._doc_who(a);
  root boolean := exists(select 1 from public.org_people where id = a and is_root);
  -- 견적서는 아직 맡은 사람이 없어서 '회사 전체' 범위로 견적을 볼 수 있는 사람만(계약서 앱도 실장 이상만 봄)
  canq boolean := root or public._org_rank_at(a, 'quote.view', 'dada', null, null) >= 4 or public._org_rank_at(a, 'quote.edit', 'dada', null, null) >= 4;
  -- '맡은 것만' 견적 권한(상담 직원): 내가 쓴 견적서(data.by)만
  qown boolean := public._org_has_any(a, 'quote.view', 'dada') or public._org_has_any(a, 'quote.edit', 'dada');
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return jsonb_build_object('ok', true, 'role', w->>'role', 'canContract', w is not null, 'canQuote', canq or qown, 'quoteOwn', not canq and qown,
    'contracts', case when w is null then '[]'::jsonb else coalesce((select jsonb_agg(public._doc_csum(w, c) order by c.updated_at desc)
        from public.contracts c where public._mine(w, c.data)), '[]'::jsonb) end,
    'quotes', case when not (canq or qown) then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', q.id, 'no', q.data->'no', 'title', q.data->'title', 'customer', q.data->'customer', 'site', q.data->'site', 'siteType', q.data->'siteType',
        'total', q.data->'total', 'vatLabel', q.data->'vatLabel', 'date', q.data->'date', 'updated', coalesce(q.data->'updatedAt', to_jsonb(public._ms(q.updated_at))),
        'approved', (q.data->'quote' ? 'approval'), 'sample', q.data->'quote'->'sample')) order by q.updated_at desc)
        from (select * from public.quotes where canq or coalesce(data->>'by', '') = a order by updated_at desc limit 300) q), '[]'::jsonb) end);
end $$;

drop function if exists public.oa_doc_quote_delete(text, text, text);
drop function if exists public.oa_doc_biz(text, text);
drop function if exists public.oa_doc_biz_save(text, text, jsonb);
do $$ begin
  if not exists(select 1 from public.doc_trash) then drop table public.doc_trash; end if;
end $$;
