-- 직원·권한 1단계 되돌리기. 직원 계정·기록이 모두 사라진다.
-- 사장님 로그인(홈페이지 환경 설정 계정)은 이 표들과 상관없이 그대로 된다.
-- 직원 계정이 이미 쓰이고 있으면(사장님 말고 로그인한 사람이 있으면) 멈춘다.
do $$ begin
  if exists(select 1 from information_schema.columns where table_schema = 'public' and table_name = 'org_people' and column_name = 'app_consents') then
    raise exception '3단계(계약서 앱 로그인 연결)가 깔려 있어요. db/org_v3_rollback.sql을 먼저 실행하세요.';
  end if;
  if to_regclass('public.sales_targets') is not null or to_regclass('public.org_approvals') is not null then
    raise exception '2단계(영업 연락·승인)가 깔려 있어요. db/org_v2_rollback.sql을 먼저 실행하세요.';
  end if;
  if exists(select 1 from public.org_people where not is_root and last_login_at is not null) then
    raise exception '직원이 이미 로그인해 쓰고 있어요. 되돌리면 직원 계정과 기록이 사라집니다. 정말 지우려면 이 검사를 빼고 실행하세요.';
  end if;
end $$;
drop function if exists public.oa_login(text, text, text, text), public.oa_me(text, text, int),
  public.oa_setup_check(text, text), public.oa_setup_set(text, text, text), public.oa_password_change(text, text, int, text, text),
  public._org_login_try(text, text, text, text), public._org_pass_ok(text), public._org_login_taken(text, text),
  public.oa_can(text, text, text, text, text, text, text), public.oa_log_add(text, text, text, text, text, text, jsonb),
  public.oa_org(text, text), public.oa_person_save(text, text, jsonb), public.oa_person_setup_link(text, text, text),
  public.oa_person_status(text, text, text, text), public.oa_role_save(text, text, jsonb), public.oa_unit_save(text, text, text, jsonb),
  public.oa_log_list(text, text, jsonb),
  public._org_person_json(text), public._org_valid_perms(jsonb), public._org_log(text, text, text, text, text, jsonb),
  public._org_dominates(text, text), public._org_covers_role(text, jsonb, text, text, text), public._org_rank_at(text, text, text, text, text),
  public._org_can(text, text, text, text, text, text), public._org_root(text), public._org_rank(text);
drop table if exists public.org_log, public.org_members, public.org_roles, public.org_perm_keys, public.org_people,
  public.org_teams, public.org_branches, public.org_companies;
