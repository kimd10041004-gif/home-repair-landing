-- 직원·권한 2단계 되돌리기(영업 연락·승인). 영업 연락 기록과 승인 기록이 사라진다.
do $$ begin
  if exists(select 1 from public.sales_touches) or exists(select 1 from public.org_approvals where status <> 'cancelled') then
    raise exception '영업 연락 기록이나 승인 기록이 이미 있어요. 되돌리면 사라집니다. 정말 지우려면 이 검사를 빼고 실행하세요.';
  end if;
end $$;
drop function if exists public.oa_sales_list(text, text, jsonb), public.oa_sales_get(text, text, text), public.oa_sales_save(text, text, jsonb),
  public.oa_sales_touch(text, text, text, jsonb),
  public.oa_approval_request(text, text, text, text, text, text, numeric, jsonb, text, text, text), public.oa_approval_list(text, text, jsonb),
  public.oa_approval_decide(text, text, bigint, text, text), public.oa_approval_done(text, text, bigint), public.oa_people_perms(text),
  public._sales_mask(jsonb), public._sales_json(public.sales_targets, text), public._org_request_perm(text), public._org_approve_perm(text);
drop table if exists public.org_approvals, public.sales_touches, public.sales_targets;
