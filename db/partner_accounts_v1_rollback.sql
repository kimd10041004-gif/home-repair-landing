-- 업체 계정 1단계 되돌리기: 새로 만든 함수·표만 지운다(기존 계약서 표·함수는 건드리지 않음).
drop function if exists public.pa_job_update(text, text, jsonb), public.pa_job_list(text), public.pa_user_save(text, jsonb),
  public.pa_org_save(text, jsonb), public.pa_org_list(text), public.partner_pass_change(text, text, text),
  public.partner_job_cancel(text, text), public.partner_job_save(text, jsonb), public.partner_home(text),
  public.partner_signout(text), public.partner_signin(text, text, text), public._pwho(text), public._pid(text), public._pa_ok(text);
drop table if exists public.partner_jobs, public.partner_sessions, public.partner_users, public.partner_orgs, public.partner_admin_keys;
drop function if exists public.pa_register_key(text, text);
drop function if exists public.pa_claim_key(text);
drop table if exists public.partner_setup_window;
