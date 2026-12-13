-- 운영 DB의 ptn_* 표와 도움 함수 (2026-12-13 운영 정의를 그대로 옮김)
create table public.ptn_partners (id text primary key check (id ~ '^[A-Za-z0-9_-]{4,40}$'), kind text not null check (kind in ('jobgiver','client','subcon','referrer')),
  name text not null check (char_length(name) between 1 and 60), aliases text[] not null default '{}', bizno text, rep text, phone text, email text,
  settle jsonb not null default '{}', status text not null default 'invited' check (status in ('invited','applied','review','active','stopped')),
  joined_at timestamptz, is_test boolean not null default false, memo text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.ptn_terms (ver text primary key, kind text not null, title text not null, body text not null, hash text not null,
  status text not null default 'draft' check (status in ('draft','final','retired')), created_at timestamptz not null default now());
create table public.ptn_joins (token text primary key, partner_id text not null references public.ptn_partners(id), status text not null default 'pending' check (status in ('pending','signed','void')),
  snapshot jsonb not null, snap_hash text not null, bizchk jsonb, idv jsonb, data jsonb, sig jsonb, consents jsonb, signer text, doc_hash text, ua text,
  views int not null default 0, viewed_at timestamptz, signed_at timestamptz, created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days', is_test boolean not null default false);
create index ptn_joins_partner on public.ptn_joins(partner_id);
create table public.ptn_statements (token text primary key, partner_id text not null references public.ptn_partners(id), month text not null check (month ~ '^\d{4}-\d{2}$'),
  snapshot jsonb not null, hash text not null, status text not null default 'sent' check (status in ('sent','confirmed','objected','void')), due_at timestamptz not null,
  answer jsonb, views int not null default 0, viewed_at timestamptz, answered_at timestamptz, created_at timestamptz not null default now(), is_test boolean not null default false);
create index ptn_stmt_partner on public.ptn_statements(partner_id);
create table public.ptn_log (id bigserial primary key, at timestamptz not null default now(), ref text not null, ev text not null, detail jsonb not null default '{}');
create index ptn_log_ref on public.ptn_log(ref);
alter table public.ptn_partners enable row level security; alter table public.ptn_terms enable row level security; alter table public.ptn_joins enable row level security;
alter table public.ptn_statements enable row level security; alter table public.ptn_log enable row level security;
insert into public.ptn_terms values ('ptn-1.0','partner','다다철거 업체 거래·정산 약관','(본문)','h10','final',now());

create function public._ptn_default_settle(p_kind text) returns jsonb language sql immutable set search_path to 'public' as $$
  select case p_kind
    when 'jobgiver' then jsonb_build_object('mode','fee','rate',10,'base','공사금액(부가세 별도)','vat','excl','close','매월 말일','stmt','다음 달 5일까지 정산서 발송','pay','다음 달 20일, 주말·공휴일이면 다음 영업일 (공사대금은 현장마다 받고, 한 달 치 수수료를 모아 지급)','objectDays',7)
    when 'client'   then jsonb_build_object('mode','discount','rate',10,'base','견적 금액','vat','excl','close','매월 말일','stmt','다음 달 5일까지 정산서 발송','pay','다음 달 20일, 주말·공휴일이면 다음 영업일 (한 달 치 공사대금을 모아 다다에 입금)','objectDays',7)
    when 'subcon'   then jsonb_build_object('mode','unit','rate',0,'base','건별 합의 단가','vat','excl','close','매월 말일','stmt','다음 달 5일까지 정산서 발송','pay','다음 달 20일, 주말·공휴일이면 다음 영업일 (한 달 치 대금을 모아 다다가 지급)','objectDays',7)
    when 'referrer' then jsonb_build_object('mode','referral','rate',5,'base','철거 공사금액(부가세 포함)','vat','incl','close','작업 착수일 기준','stmt','지급 전 정산서 발송','pay','착수일 1~10일은 다음 달 25일, 11일 이후는 다다음 달 25일 (25일이 주말이면 앞 평일, 공휴일이면 다음 영업일)','objectDays',7)
  end $$;
create function public._ptn_kind_label(p_kind text) returns text language sql immutable set search_path to 'public' as $$
  select case p_kind when 'jobgiver' then '일감 주는 업체' when 'client' then '직접 신청 고객사' when 'subcon' then '외주 협력업체' when 'referrer' then '소개처' else p_kind end $$;
create function public._ptn_log(p_ref text, p_ev text, p_d jsonb) returns void language sql security definer set search_path to 'public' as $$
  insert into public.ptn_log(ref, ev, detail) values (p_ref, p_ev, coalesce(p_d, '{}'::jsonb)) $$;
create function public._ptn_norm(s text) returns text language sql immutable set search_path to 'public' as $$
  select lower(regexp_replace(coalesce(s, ''), '(주식회사|㈜|\(주\)|[\s.·-])', '', 'g')) $$;
create function public._ptn_tok() returns text language sql set search_path to 'public' as $$ select translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_') $$;
create function public._ptn_hash(j jsonb) returns text language sql immutable set search_path to 'public' as $$ select encode(extensions.digest(j::text, 'sha256'), 'hex') $$;
create function public._ptn_idv_live() returns boolean language sql stable security definer set search_path to 'public' as $$
  select coalesce((select (settings->>'ptnIdvLive')::boolean from public.owner where id = 1), false) $$;
create function public._ptn_terms_cur() returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('ver', ver, 'title', title, 'body', body, 'hash', hash, 'status', status)
  from public.ptn_terms where status in ('final','draft') order by (status = 'final') desc, created_at desc limit 1 $$;
create function public._ptn_snapshot(p ptn_partners, p_req jsonb) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('partner', jsonb_build_object('id', p.id, 'kind', p.kind, 'kindLabel', public._ptn_kind_label(p.kind), 'name', p.name, 'bizno', p.bizno, 'rep', p.rep),
    'settle', p.settle, 'terms', public._ptn_terms_cur(), 'priv', '(개인정보 안내)',
    'issuer', (select jsonb_build_object('name', '다다워크', 'brand', '다다철거', 'bizno', s->>'bizno', 'rep', s->>'rep') from (select coalesce((select settings from public.owner where id = 1), '{}'::jsonb) s) x),
    'req', jsonb_build_object('biz', coalesce((p_req->>'biz')::boolean, true), 'idv', coalesce((p_req->>'idv')::boolean, true), 'bank', p.kind <> 'client'),
    'test', p.is_test, 'at', (extract(epoch from now()) * 1000)::bigint) $$;
