-- 로컬 시험용 바탕: 운영 DB의 기존 것 중 업체 기능이 쓰는 최소한만 흉내 낸다.
do $$ begin if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; create role authenticated nologin; create role service_role nologin; end if; end $$;
create schema extensions;
create extension pgcrypto schema extensions;
create table public.owner (id int primary key, settings jsonb not null default '{}');
insert into public.owner values (1, '{"bizno":"505-26-66695","rep":"권태우","ptnIdvLive":false}');
create table public.contracts (id text primary key, status text, data jsonb default '{}', updated_at timestamptz default now());
create table public.events (id text primary key, data jsonb not null default '{}');
-- 사장님 확인 흉내: 'ownerpw' 비밀번호, 'S.owner' 세션
create function public._auth_pass(p_pass text) returns text language sql as $$ select case when p_pass = 'ownerpw' then 'OK' else 'BAD_PASS' end $$;
create function public._role(p_pass text, p_roles text[]) returns jsonb language sql as $$
  select case when p_pass = 'S.owner' then '{"role":"owner","login":"dada"}'::jsonb else '{"err":"BAD_SESSION"}'::jsonb end $$;
