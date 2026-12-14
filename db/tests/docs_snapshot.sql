-- 로컬 시험용: 계약서 앱(운영 DB) 표·함수 중 '계약·견적 보기'가 읽는 것만 같은 모양으로 만든다.
-- 운영 DB에는 이미 있다(2026-12-14 운영에서 구조만 읽어 옮김, 데이터는 없음). 이 파일은 운영에 쓰지 않는다.
alter table public.contracts add column if not exists updated_at timestamptz default now();
create table if not exists public.quotes (id text primary key, data jsonb not null default '{}', updated_at timestamptz default now());
-- 운영 정의(원본 01_tables.sql)와 같은 기본값: 상태 pending, 링크 14일
create table if not exists public.sign_requests (token text primary key, contract_id text, snapshot jsonb, hash text, status text not null default 'pending', client_sig jsonb, consents jsonb, signer text,
  signed_at timestamptz, viewed_at timestamptz, created_at timestamptz default now(), expires_at timestamptz not null default (now() + interval '14 days'), fill jsonb, idv jsonb);
create table if not exists public.change_orders (token text primary key, id text not null, contract_id text not null, no integer not null default 1, snapshot jsonb not null, status text not null default 'pending', client_sig jsonb, signer text, consents jsonb,
  signed_at timestamptz, viewed_at timestamptz, created_at timestamptz not null default now(), expires_at timestamptz not null default (now() + interval '14 days'), by text);
create table if not exists public.done_signs (token text primary key, contract_id text, snapshot jsonb, hash text, status text, sig jsonb, signer text, consents jsonb,
  signed_at timestamptz, viewed_at timestamptz, created_at timestamptz default now(), expires_at timestamptz, by text);
create table if not exists public.papers (token text primary key, kind text, ref text, cid text, snapshot jsonb, hash text, status text, data jsonb, sig jsonb, consents jsonb, signer text,
  signed_at timestamptz, viewed_at timestamptz, applied boolean, created_at timestamptz default now(), expires_at timestamptz, idv jsonb, idchk jsonb);
create table if not exists public.progress_links (token text primary key, contract_id text, created_at timestamptz default now(), revoked_at timestamptz, views integer default 0, last_view timestamptz, by text);
create table if not exists public.progress_posts (id text primary key, contract_id text, day date, body text, photos jsonb, by text, created_at timestamptz default now(), updated_at timestamptz default now(), deleted_at timestamptz);
create table if not exists public.site_access (token text primary key, contract_id text, status text, enc bytea, n_submit integer, views jsonb, created_at timestamptz default now(),
  filled_at timestamptz, purge_at timestamptz, deleted_at timestamptz, del_reason text, by text);
create table if not exists public.docs (id text primary key, ot text, oid text, kind text, name text, mime text, size integer, n integer, done boolean, created timestamptz default now());
create table if not exists public.idv_attempts (id bigserial primary key, at timestamptz default now(), token text, contract_id text, party text, src text, result text, name text, birth text,
  pg_id text, test boolean, note text, seen_at timestamptz);

CREATE OR REPLACE FUNCTION public._ms(t timestamp with time zone) RETURNS bigint LANGUAGE sql IMMUTABLE
AS $function$ select case when t is null then null else (extract(epoch from t) * 1000)::bigint end $function$;

CREATE OR REPLACE FUNCTION public._c_for(w jsonb, d jsonb)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE
AS $function$
  select case w->>'role'
    when 'owner' then d
    when 'manager' then d - 'costs' - 'crewWage'
    else jsonb_strip_nulls(jsonb_build_object(
      'id', d->'id', 'no', d->'no', 'title', d->'title', 'status', d->'status', 'date', d->'date', 'created', d->'created', 'updated', d->'updated',
      'client', jsonb_build_object('kind', d->'client'->'kind', 'name', d->'client'->'name', 'bizname', d->'client'->'bizname', 'phone', d->'client'->'phone', 'addr', d->'client'->'addr'),
      'fill', jsonb_strip_nulls(jsonb_build_object('name', d->'fill'->'name', 'bizname', d->'fill'->'bizname', 'phone', d->'fill'->'phone', 'addr', d->'fill'->'addr')),
      'site', d->'site', 'work', d->'work', 'keep', d->'keep', 'special', d->'special', 'check', d->'check', 'waste', d->'waste', 'wasteNote', d->'wasteNote',
      'items', (select coalesce(jsonb_agg(it - 'price'), '[]'::jsonb) from jsonb_array_elements(case when jsonb_typeof(d->'items') = 'array' then d->'items' else '[]'::jsonb end) it),
      'staff', d->'staff', 'sched', d->'sched', 'schedMemo', d->'schedMemo', 'crewDays', d->'crewDays', 'done', d->'done',
      'tv', d->'tv', 'tol', d->'tol', 'confirmDays', d->'confirmDays', 'defectM', d->'defectM', 'signedAt', d->'signedAt', 'signer', d->'signer', 'hash', d->'hash',
      'sup', (d->'sup') - 'bank' - 'acct' - 'holder', '_lim', true))
  end $function$;
