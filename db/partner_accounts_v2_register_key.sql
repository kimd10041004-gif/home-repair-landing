-- 업체 계정 2: 홈페이지 서버 관리 키 등록 (2026-12-13, 사장님 "그 방법으로")
-- 홈페이지 서버가 SESSION_SECRET으로 관리 키를 스스로 만들고, 사장님이 /admin/partners에서
-- 계약서 앱 비밀번호를 직접 넣으면 그 키의 지문(sha256)만 여기에 저장한다. 키 원본은 서버 밖으로 나가지 않는다.
-- 기존 사장님 비밀번호 확인(_auth_pass: 10번 틀리면 15분 잠김)을 그대로 쓴다. 세션 토큰은 받지 않는다.
create function public.pa_register_key(p_pass text, p_hash text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a text;
begin
  if p_pass is null or p_pass like 'S.%' then return jsonb_build_object('error', 'BAD_PASS'); end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  a := public._auth_pass(p_pass);
  if a <> 'OK' then return jsonb_build_object('error', a); end if;
  delete from public.partner_admin_keys;
  insert into public.partner_admin_keys(key_hash, label) values (p_hash, 'homepage-derived ' || to_char(now(), 'YYYY-MM-DD'));
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.pa_register_key(text, text) from public, anon, authenticated;
grant execute on function public.pa_register_key(text, text) to anon;
