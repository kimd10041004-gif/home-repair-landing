-- docs_v7: 계약서 앱 견적서 도구의 기능을 새 관리 화면 견적서에 빠짐없이 옮기기 위한 서버 부분.
--
-- 1) 견적서 번호를 고칠 수 있게(견적서 도구의 '견적번호' 칸). 비우면 예전처럼 원래 번호 또는 새 번호.
-- 2) 견적서 지우기(견적서 도구 견적 목록의 '삭제'). 지운 견적서는 doc_trash에 통째로 남겨 되살릴 수 있게 한다.
--    권한: 견적 고치기 권한(맡은 것만이면 내가 쓴 견적서만). 견적서 도구 op_quote_delete와 같이 승인·계약 여부와 상관없이 지울 수 있다.
-- 3) 견적 목록 한 줄에 이 견적으로 계약서를 만들었는지(contractAt, 견적서 도구 목록의 '계약서 만듦').
-- 4) 공급자 정보(상호·대표자·사업자등록번호·연락처·사업장 주소·카카오톡·직인)를 읽고 고치기(견적서 도구 8번 칸).
--    계약서와 같은 사장님 설정(owner.settings)에 저장한다. 고치기는 대표만(견적서 도구도 대표 계정만 저장됨).
-- 5) 견적서 저장이 저장된 시각(updated)을 돌려준다: 관리 화면 자동 저장이 다음 저장 때 덮어쓰기 검사(p_ver)에 쓴다.

create table if not exists public.doc_trash (
  kind text not null check (kind in ('c', 'q')),
  id text not null,
  data jsonb not null,
  by text,
  at timestamptz not null default now(),
  primary key (kind, id, at)
);
alter table public.doc_trash enable row level security;
revoke all on public.doc_trash from public, anon, authenticated;

create or replace function public.oa_doc_quote_save(p_key text, p_actor text, p_id text, p_quote jsonb, p_ver bigint default null) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  root boolean := exists(select 1 from public.org_people where id = a and is_root);
  pii boolean; qe boolean := public._doc_qedit(a);
  qid text := nullif(p_id, '');
  old public.quotes; oq jsonb := '{}'::jsonb; nq jsonb; d jsonb; vno text; today date := (now() at time zone 'Asia/Seoul')::date; pre text; kept boolean := false; isnew boolean := false;
  pno text := btrim(coalesce(p_quote->>'no', ''));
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
  -- 견적 번호: 직접 적은 번호(견적서 도구처럼 고칠 수 있음) → 원래 번호 → 새 견적서는 DD-날짜-순번(계약서 앱과 같은 모양)
  if pno !~ '^[0-9A-Za-z가-힣_.() -]{1,30}$' then pno := ''; end if;
  vno := coalesce(nullif(pno, ''), nullif(oq->>'no', ''), nullif(old.data->>'no', ''));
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
  return jsonb_build_object('ok', true, 'id', qid, 'no', vno, 'updated', public._ms(now()), 'total', d->'total', 'approvalCleared', (jsonb_typeof(oq->'approval') = 'object' and not kept));
end $$;

-- 견적서 지우기: 통째로 doc_trash에 남기고 지운다
create or replace function public.oa_doc_quote_delete(p_key text, p_actor text, p_id text) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  qe boolean := public._doc_qedit(a);
  old public.quotes;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not (qe or public._doc_qown(a)) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if coalesce(p_id, '') !~ '^[A-Za-z0-9_-]{4,40}$' then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  select * into old from public.quotes where id = p_id for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if not qe and coalesce(old.data->>'by', '') <> a then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  insert into public.doc_trash(kind, id, data, by) values ('q', p_id, jsonb_build_object('data', old.data, 'updated_at', old.updated_at), a);
  delete from public.quotes where id = p_id;
  delete from public.doc_merge_base where kind = 'q' and id = p_id;
  perform public._org_log(a, 'dada', 'quote.delete', 'quote', p_id,
    jsonb_build_object('no', old.data->>'no', 'customer', old.data->>'customer', 'total', old.data->'total'));
  return jsonb_build_object('ok', true);
end $$;

-- 공급자 정보 읽기(견적서 쓰는 사람 누구나: 손님께 보내는 견적서에 찍히는 정보)
create or replace function public.oa_doc_biz(p_key text, p_actor text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  s jsonb := coalesce((select settings from public.owner where id = 1), '{}'::jsonb);
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not (public._doc_qedit(a) or public._doc_qown(a)) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return jsonb_build_object('ok', true,
    'biz', jsonb_build_object('name', s->'name', 'rep', s->'rep', 'bizno', s->'bizno', 'phone', s->'phone', 'addr', s->'addr', 'kakao', s->'kakao', 'stamp', s->'stamp'),
    'canEdit', exists(select 1 from public.org_people where id = a and is_root and status = 'active'));
end $$;

-- 공급자 정보 고치기(대표만). 준 칸만 바꾼다. 직인은 사진(data:image) 또는 빈 값
create or replace function public.oa_doc_biz_save(p_key text, p_actor text, p_biz jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  k text; v jsonb; patch jsonb := '{}'::jsonb; s jsonb;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not exists(select 1 from public.org_people where id = a and is_root and status = 'active') then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if jsonb_typeof(p_biz) <> 'object' or pg_column_size(p_biz) > 150000 then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  for k, v in select * from jsonb_each(p_biz) loop
    if k not in ('name', 'rep', 'bizno', 'phone', 'addr', 'kakao', 'stamp') then continue; end if;
    if jsonb_typeof(v) not in ('string', 'null') then return jsonb_build_object('error', 'BAD_INPUT'); end if;
    if k = 'stamp' then
      if v is not null and jsonb_typeof(v) = 'string' and v #>> '{}' <> '' and (v #>> '{}' !~ '^data:image/(jpeg|png);base64,[A-Za-z0-9+/=]+$' or length(v #>> '{}') > 140000) then
        return jsonb_build_object('error', 'BAD_STAMP'); end if;
    elsif length(coalesce(v #>> '{}', '')) > 120 then return jsonb_build_object('error', 'BAD_INPUT');
    end if;
    patch := patch || jsonb_build_object(k, coalesce(v #>> '{}', ''));
  end loop;
  if patch = '{}'::jsonb then return jsonb_build_object('ok', true); end if;
  update public.owner set settings = coalesce(settings, '{}'::jsonb) || patch, updated_at = now() where id = 1 returning settings into s;
  if s is null then return jsonb_build_object('error', 'NO_OWNER'); end if;
  if pg_column_size(s) > 200000 then raise exception 'too big'; end if;
  perform public._org_log(a, 'dada', 'biz.edit', 'settings', 'biz', jsonb_build_object('keys', (select jsonb_agg(x) from jsonb_object_keys(patch) x)));
  return jsonb_build_object('ok', true);
end $$;

-- 견적 목록 한 줄에 '계약서 만듦'(견적서 도구 목록의 표시)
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
        'approved', (q.data->'quote' ? 'approval'), 'sample', q.data->'quote'->'sample', 'contractAt', q.data->'quote'->'contractAt')) order by q.updated_at desc)
        from (select * from public.quotes where canq or coalesce(data->>'by', '') = a order by updated_at desc limit 300) q), '[]'::jsonb) end);
end $$;

revoke execute on function public.oa_doc_quote_delete(text, text, text), public.oa_doc_biz(text, text), public.oa_doc_biz_save(text, text, jsonb) from public;
grant execute on function public.oa_doc_quote_delete(text, text, text), public.oa_doc_biz(text, text), public.oa_doc_biz_save(text, text, jsonb) to anon, authenticated;
