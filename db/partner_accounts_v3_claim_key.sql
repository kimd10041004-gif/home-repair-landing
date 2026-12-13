-- 업체 계정 3: 사장님 비밀번호 없이 홈페이지 서버 키 지문 등록 (2026-12-13, 사장님 "알아서줘")
-- 등록된 키가 하나도 없고, DB 관리자(대화 밖 SQL)가 연 '연결 창'이 아직 열려 있을 때만 한 번 받는다.
-- 지문은 홈페이지 서버가 직접 만들어 보낸다(호출자가 고를 수 없음은 서버 코드가 보장, DB는 빈 상태·창·한 번만을 보장).
create table public.partner_setup_window (
  id int primary key check (id = 1),
  open_until timestamptz not null
);
alter table public.partner_setup_window enable row level security;
revoke all on public.partner_setup_window from anon, authenticated;

create function public.pa_claim_key(p_hash text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare w public.partner_setup_window;
begin
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  select * into w from public.partner_setup_window where id = 1 for update;
  if not found or w.open_until < now() then return jsonb_build_object('error', 'CLOSED'); end if;
  if exists(select 1 from public.partner_admin_keys) then return jsonb_build_object('error', 'ALREADY'); end if;
  insert into public.partner_admin_keys(key_hash, label) values (p_hash, 'homepage-derived(claim) ' || to_char(now(), 'YYYY-MM-DD'));
  delete from public.partner_setup_window;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.pa_claim_key(text) from public, anon, authenticated;
grant execute on function public.pa_claim_key(text) to anon;
