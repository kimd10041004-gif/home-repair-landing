-- 업체 화면: 맡긴 일마다 담당·계약 진행 보여 주기 (2026-12-15, 시험판)
-- 업체가 홈페이지 업체 화면(/partners/app)으로 맡긴 일은 관리 화면 '상담'으로 들어가고(lead.partnerJob),
-- 업체 화면은 그 상담의 담당자 이름·진행 단계·방문 약속·견적·계약 상태를 보여 준다.
-- 상담은 사진 저장소(Blob)에 있어서 홈페이지 서버가 읽고, DB에서는 이름과 계약서 상태만 이 함수로 읽는다.
--
-- 안전장치
-- - 읽기만 한다. 표·기존 함수는 바꾸지 않는다.
-- - 홈페이지 서버만 아는 관리 키(_pa_ok)로만 열린다. 업체가 직접 부를 수 없다.
-- - p_org 업체의 요청 현장(partner_jobs.org_id)만 답한다. 다른 업체 일감으로 이어진 계약서(ptn_doc_jobs)는 빼고 답한다.
-- - 직원은 이름과 휴대폰(사장님 결정 12/15: 업체가 담당자에게 바로 걸 수 있게), 아이디·권한 없음. 계약서는 번호·상태·서명 시각·공사 날짜만(금액·손님 정보 없음).
-- 되돌리기: ptn_portal_v1_rollback.sql

create or replace function public.pa_portal_info(p_key text, p_org text, p_refs jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb; o jsonb := '{}'::jsonb; j public.partner_jobs; pr public.org_people; c public.contracts; pj jsonb; cj jsonb; n int := 0;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if coalesce(p_org, '') = '' or jsonb_typeof(p_refs) is distinct from 'array' then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  for r in select x from jsonb_array_elements(p_refs) x loop
    n := n + 1;
    exit when n > 300;
    continue when jsonb_typeof(r) <> 'object';
    select * into j from public.partner_jobs where id = r->>'job' and org_id = p_org;
    continue when not found;
    pj := null; cj := null;
    if coalesce(r->>'person', '') <> '' then
      select * into pr from public.org_people where id = r->>'person' and status = 'active';
      if found then pj := jsonb_strip_nulls(jsonb_build_object('name', case when pr.is_root then '대표' else pr.name end, 'root', pr.is_root,
        'phone', case when regexp_replace(coalesce(pr.phone, ''), '[^0-9]', '', 'g') ~ '^0[0-9]{8,10}$' then regexp_replace(pr.phone, '[^0-9]', '', 'g') end)); end if;
    end if;
    if coalesce(r->>'contract', '') <> '' then
      select * into c from public.contracts where id = r->>'contract';
      if found and c.status is distinct from 'void'
         and not exists (select 1 from public.ptn_doc_jobs d where d.contract_id = c.id and d.partner_id <> p_org) then
        cj := jsonb_strip_nulls(jsonb_build_object('no', c.data->>'no', 'status', c.status,
          'signedAt', case when jsonb_typeof(c.data->'signedAt') = 'number' then c.data->'signedAt' end,
          'start', case when coalesce(c.data->'work'->>'start', '') ~ '^\d{4}-\d{2}-\d{2}$' then c.data->'work'->>'start' end,
          'end', case when coalesce(c.data->'work'->>'end', '') ~ '^\d{4}-\d{2}-\d{2}$' then c.data->'work'->>'end' end,
          'done', c.data ? 'done'));
      end if;
    end if;
    o := o || jsonb_build_object(j.id, jsonb_strip_nulls(jsonb_build_object('person', pj, 'contract', cj)));
  end loop;
  return jsonb_build_object('ok', true, 'items', o);
end $$;

revoke execute on function public.pa_portal_info(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.pa_portal_info(text, text, jsonb) to anon;
