-- ─────────────────────────────────────────────────────────────────────────
-- 계약·견적 3단계: 업체별 견적 기준 (관리자 화면 업체 상세 '견적 기준', 견적서 '업체 기준')
--
-- - 기본 단가표(계약서 앱 catalog.js, 홈페이지 src/lib/priceBook.ts)는 그대로 둔다.
--   업체마다 다른 단가·할인율·진입비·부가세 처음 값 등을 덧씌워 저장하고, 견적서를 쓸 때 업체를 고르면 그 견적서에만 적용한다.
-- - 지난 견적서·계약서는 바꾸지 않는다(새 표 하나와 함수만 더한다).
-- - 고치기: 업체를 고칠 수 있는 사람(ptn.edit, 다다철거 회사 전체). 보기: 업체를 볼 수 있는 사람.
--   견적서 쓰는 사람(견적 고치기 권한)은 기준이 있는 업체 이름·기준만 받는다(연락처·정산 조건은 안 줌).
-- - 값 모양 검사는 화면(src/lib/partnerQuote.ts cleanRule)과 같게 서버에서도 한다.
-- 되돌리기: docs_v3_rollback.sql
-- ─────────────────────────────────────────────────────────────────────────

create table if not exists public.ptn_quote_rules (
  partner_id text primary key references public.ptn_partners(id) on delete cascade,
  rule jsonb not null default '{}'::jsonb check (jsonb_typeof(rule) = 'object' and pg_column_size(rule) < 20000),
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table public.ptn_quote_rules enable row level security;
revoke all on public.ptn_quote_rules from public, anon, authenticated;

-- 기준 모양 검사: 맞으면 정리한 값, 틀리면 null
create or replace function public._ptn_qrule_clean(p jsonb) returns jsonb
language plpgsql immutable set search_path = public as $$
declare o jsonb := '{}'::jsonb; k text; v jsonb; pr jsonb := '{}'::jsonb; n numeric; s text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then return null; end if;
  -- 모르는 칸이 있으면 받지 않는다
  if exists(select 1 from jsonb_object_keys(p) x where x not in ('prices', 'discountPct', 'entry', 'vat', 'roundDown', 'stages', 'validDays', 'note')) then return null; end if;
  if p ? 'prices' and jsonb_typeof(p->'prices') <> 'null' then
    if jsonb_typeof(p->'prices') <> 'object' then return null; end if;
    if (select count(*) from jsonb_object_keys(p->'prices')) > 200 then return null; end if;
    for k, v in select * from jsonb_each(p->'prices') loop
      if k !~ '^[A-Za-z0-9]{2,24}$' or jsonb_typeof(v) <> 'number' then return null; end if;
      n := (v #>> '{}')::numeric;
      if n <> trunc(n) or n < 0 or n > 100000000 then return null; end if;
      pr := pr || jsonb_build_object(k, n::bigint);
    end loop;
    if pr <> '{}'::jsonb then o := o || jsonb_build_object('prices', pr); end if;
  end if;
  if p ? 'discountPct' and jsonb_typeof(p->'discountPct') <> 'null' then
    if jsonb_typeof(p->'discountPct') <> 'number' then return null; end if;
    n := (p->>'discountPct')::numeric;
    if n < 0 or n > 50 or n * 10 <> trunc(n * 10) then return null; end if;
    if n > 0 then o := o || jsonb_build_object('discountPct', n); end if;
  end if;
  if p ? 'entry' and jsonb_typeof(p->'entry') <> 'null' then
    if p->>'entry' not in ('keep', 'waive') then return null; end if;
    if p->>'entry' = 'waive' then o := o || jsonb_build_object('entry', 'waive'); end if;
  end if;
  if p ? 'vat' and jsonb_typeof(p->'vat') <> 'null' then
    if p->>'vat' not in ('excl', 'add', 'incl', 'none') then return null; end if;
    o := o || jsonb_build_object('vat', p->>'vat');
  end if;
  if p ? 'roundDown' and jsonb_typeof(p->'roundDown') <> 'null' then
    if jsonb_typeof(p->'roundDown') <> 'boolean' then return null; end if;
    o := o || jsonb_build_object('roundDown', (p->>'roundDown')::boolean);
  end if;
  if p ? 'stages' and jsonb_typeof(p->'stages') <> 'null' then
    if p->>'stages' not in ('30,70', '50,50', '10,40,50', '100') then return null; end if;
    o := o || jsonb_build_object('stages', p->>'stages');
  end if;
  if p ? 'validDays' and jsonb_typeof(p->'validDays') <> 'null' then
    if p->>'validDays' not in ('0', '7', '14', '30') then return null; end if;
    o := o || jsonb_build_object('validDays', p->>'validDays');
  end if;
  if p ? 'note' and jsonb_typeof(p->'note') <> 'null' then
    if jsonb_typeof(p->'note') <> 'string' then return null; end if;
    s := btrim(p->>'note');
    if char_length(s) > 200 then return null; end if;
    if s <> '' then o := o || jsonb_build_object('note', s); end if;
  end if;
  return o;
end $$;

-- 업체 하나의 견적 기준 보기(업체 볼 권한)
create or replace function public.oa_ptn_qrule_get(p_key text, p_actor text, p_partner text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); r public.ptn_quote_rules;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not public._org_can(a, 'ptn.view', 'dada', null, null, null) then return jsonb_build_object('error', 'NO_PERM'); end if;
  if not exists(select 1 from public.ptn_partners where id = p_partner) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into r from public.ptn_quote_rules where partner_id = p_partner;
  return jsonb_build_object('ok', true, 'rule', coalesce(r.rule, '{}'::jsonb), 'updatedAt', r.updated_at,
    'updatedBy', (select name from public.org_people where id = r.updated_by),
    'canEdit', public._org_can(a, 'ptn.edit', 'dada', null, null, null));
end $$;

-- 업체 견적 기준 저장(업체 고칠 권한). 빈 기준이면 지운다(기본 단가표 그대로)
create or replace function public.oa_ptn_qrule_save(p_key text, p_actor text, p_partner text, p_rule jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); c jsonb; old jsonb;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not public._org_can(a, 'ptn.edit', 'dada', null, null, null) then return jsonb_build_object('error', 'NO_PERM'); end if;
  if not exists(select 1 from public.ptn_partners where id = p_partner) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  c := public._ptn_qrule_clean(p_rule);
  if c is null then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  select rule into old from public.ptn_quote_rules where partner_id = p_partner;
  if c = '{}'::jsonb then
    delete from public.ptn_quote_rules where partner_id = p_partner;
  else
    insert into public.ptn_quote_rules(partner_id, rule, updated_at, updated_by) values (p_partner, c, now(), a)
      on conflict (partner_id) do update set rule = excluded.rule, updated_at = now(), updated_by = excluded.updated_by;
  end if;
  -- 기록: 무엇이 바뀌었는지 요약(단가 개수·할인율·진입비)
  perform public._org_log(a, 'dada', 'ptn.qrule', 'partner', p_partner, jsonb_strip_nulls(jsonb_build_object(
    'prices', (select count(*) from jsonb_object_keys(coalesce(c->'prices', '{}'::jsonb))),
    'discountPct', c->'discountPct', 'entry', c->'entry', 'vat', c->'vat',
    'before', case when old is null then null else jsonb_build_object('prices', (select count(*) from jsonb_object_keys(coalesce(old->'prices', '{}'::jsonb))), 'discountPct', old->'discountPct') end)));
  return jsonb_build_object('ok', true, 'rule', c);
end $$;

-- 견적서 쓰는 사람에게: 일을 주는 쪽 업체(일감 주는 업체·직접 신청 고객사·소개처, 멈춘 업체·시험 업체 빼고)와
-- 기준이 있는 업체의 이름·종류·기준만. 기준이 없는 업체도 '누구 일인지' 고를 수 있게 rule 없이 준다(연락처·정산 조건은 안 줌)
create or replace function public.oa_doc_ptn_rules(p_key text, p_actor text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root));
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not (public._doc_qedit(a) or public._doc_qown(a)) then return jsonb_build_object('ok', true, 'items', '[]'::jsonb); end if;
  return jsonb_build_object('ok', true, 'items', coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'kind', p.kind, 'rule', coalesce(r.rule, '{}'::jsonb), 'updatedAt', r.updated_at) order by r.rule is null, p.name)
      from public.ptn_partners p left join public.ptn_quote_rules r on r.partner_id = p.id
     where p.status <> 'stopped' and not p.is_test and (r.partner_id is not null or p.kind in ('jobgiver', 'client', 'referrer'))), '[]'::jsonb));
end $$;

revoke execute on function public._ptn_qrule_clean(jsonb) from public, anon, authenticated;
revoke execute on function public.oa_ptn_qrule_get(text, text, text), public.oa_ptn_qrule_save(text, text, text, jsonb), public.oa_doc_ptn_rules(text, text) from public;
grant execute on function public.oa_ptn_qrule_get(text, text, text), public.oa_ptn_qrule_save(text, text, text, jsonb), public.oa_doc_ptn_rules(text, text) to anon, authenticated;
