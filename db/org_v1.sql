-- ─────────────────────────────────────────────────────────────────────────
-- 직원·권한 1단계: 회사·지점·팀 틀, 한 사람 한 계정, 권한 묶음(역할), 기록
--
-- 처음부터 여러 회사(직영·지점·가맹·합류 사장님·업체 회사)가 함께 쓰는 구조로 깔고,
-- 지금은 '다다 본사'와 '다다철거 직영'(본점 하나)만 켠다.
--
-- - 권한은 '기능.동작' 열쇠(inq.view 등)마다 범위를 준다: own(내 것) < team(우리 팀)
--   < branch(우리 지점) < company(우리 회사) < all(플랫폼 전체).
-- - 역할은 이 열쇠들을 묶어 둔 틀이다. 사장님이 고치거나 새로 만들 수 있다.
-- - 한 사람이 여러 곳에 속할 수 있다(org_members 여러 줄).
-- - 기록(org_log)은 쌓기만 하고 고치거나 지우는 함수가 없다.
-- - 모든 함수는 홈페이지 서버만 아는 관리 키(p_key, _pa_ok)로만 열린다.
--   그 위에서 '누가 하는지'(p_actor)의 권한을 이 DB가 다시 확인한다.
-- - 비밀번호 원문은 DB에 오지 않는다. 홈페이지 서버가 만든 해시만 저장한다.
--
-- 되돌리기: db/org_v1_rollback.sql
-- ─────────────────────────────────────────────────────────────────────────

-- ── 표 ────────────────────────────────────────────────────────────────────
create table public.org_companies (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  name text not null check (char_length(name) between 1 and 60),
  -- hq: 플랫폼 본사, direct: 직영, franchise: 가맹점, owner: 합류한 다른 사장님 회사, partner: 업체 회사(5단계)
  kind text not null check (kind in ('hq', 'direct', 'franchise', 'owner', 'partner')),
  parent_id text references public.org_companies(id),
  status text not null default 'active' check (status in ('active', 'off', 'closed')),
  settings jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.org_branches (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  company_id text not null references public.org_companies(id),
  name text not null check (char_length(name) between 1 and 60),
  region text not null default '',
  status text not null default 'active' check (status in ('active', 'off', 'closed')),
  created_at timestamptz not null default now()
);
create index org_branches_company_idx on public.org_branches(company_id);

create table public.org_teams (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  company_id text not null references public.org_companies(id),
  branch_id text references public.org_branches(id),
  name text not null check (char_length(name) between 1 and 60),
  status text not null default 'active' check (status in ('active', 'off', 'closed')),
  created_at timestamptz not null default now()
);
create index org_teams_company_idx on public.org_teams(company_id);

create table public.org_people (
  id text primary key,
  login text unique check (login is null or login ~ '^[a-z0-9][a-z0-9._-]{2,29}$'),
  name text not null check (char_length(name) between 1 and 40),
  phone text not null default '',
  pass_hash text,
  -- invited: 비밀번호를 아직 안 정함, active, paused: 잠시 막음, left: 그만둠
  status text not null default 'invited' check (status in ('invited', 'active', 'paused', 'left')),
  is_root boolean not null default false,          -- 플랫폼 주인(사장님). 한 명.
  session_ver int not null default 1,              -- 올리면 그 사람의 모든 로그인이 끊긴다
  fail_count int not null default 0,
  locked_until timestamptz,
  setup_hash text,                                 -- 비밀번호 정하기 링크의 지문(원문은 저장 안 함)
  setup_exp timestamptz,
  last_login_at timestamptz,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index org_people_one_root on public.org_people(is_root) where is_root;
create unique index org_people_setup_idx on public.org_people(setup_hash) where setup_hash is not null;

-- 권한 열쇠 목록(화면의 이름표는 홈페이지 코드 src/lib/orgShared.ts와 같아야 한다)
create table public.org_perm_keys (
  key text primary key,
  sort int not null
);

create table public.org_roles (
  id text primary key,
  company_id text references public.org_companies(id),  -- null = 모든 회사가 쓰는 기본 틀
  name text not null check (char_length(name) between 1 and 30),
  about text not null default '',
  perms jsonb not null default '{}' check (jsonb_typeof(perms) = 'object'),
  side text not null default 'inside' check (side in ('inside', 'outside')),  -- outside: 업체·소개처 등 바깥 사람
  locked boolean not null default false,            -- 사장 역할: 고칠 수 없음
  status text not null default 'active' check (status in ('active', 'off')),
  sort int not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.org_members (
  id bigserial primary key,
  person_id text not null references public.org_people(id),
  company_id text not null references public.org_companies(id),
  branch_id text references public.org_branches(id),
  team_id text references public.org_teams(id),
  role_id text not null references public.org_roles(id),
  status text not null default 'active' check (status in ('active', 'ended')),
  started_at timestamptz not null default now(),
  ended_at timestamptz
);
create unique index org_members_one_per_company on public.org_members(person_id, company_id) where status = 'active';
create index org_members_person_idx on public.org_members(person_id) where status = 'active';

-- 누가 언제 무엇을 했는지. 쌓기만 한다.
create table public.org_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor text,                -- org_people.id (없으면 시스템)
  company_id text,
  action text not null,
  target_type text not null default '',
  target_id text not null default '',
  detail jsonb not null default '{}'
);
create index org_log_at_idx on public.org_log(at desc);
create index org_log_target_idx on public.org_log(target_type, target_id);
create index org_log_actor_idx on public.org_log(actor, at desc);

alter table public.org_companies enable row level security;
alter table public.org_branches enable row level security;
alter table public.org_teams enable row level security;
alter table public.org_people enable row level security;
alter table public.org_perm_keys enable row level security;
alter table public.org_roles enable row level security;
alter table public.org_members enable row level security;
alter table public.org_log enable row level security;
revoke all on public.org_companies, public.org_branches, public.org_teams, public.org_people, public.org_perm_keys,
  public.org_roles, public.org_members, public.org_log from anon, authenticated;
revoke all on sequence public.org_members_id_seq, public.org_log_id_seq from anon, authenticated;

-- ── 처음 값 ───────────────────────────────────────────────────────────────
insert into public.org_perm_keys(key, sort) values
  ('inq.view', 10), ('inq.edit', 11), ('inq.approve', 12),
  ('sales.view', 20), ('sales.edit', 21),
  ('quote.view', 30), ('quote.edit', 31), ('quote.approve', 32),
  ('contract.view', 40), ('contract.edit', 41), ('contract.approve', 42),
  ('site.view', 50), ('site.edit', 51),
  ('sched.view', 60), ('sched.edit', 61),
  ('ptn.view', 70), ('ptn.edit', 71), ('ptn.approve', 72),
  ('settle.view', 80), ('settle.edit', 81), ('settle.approve', 82),
  ('pay.view', 90), ('pay.edit', 91), ('pay.approve', 92),
  ('money.view', 100),
  ('cust.pii', 110),
  ('staff.view', 120), ('staff.edit', 121), ('staff.approve', 122),
  ('web.view', 130), ('web.edit', 131),
  ('org.view', 140), ('org.edit', 141),
  ('audit.view', 150);

insert into public.org_companies(id, name, kind, parent_id, status) values
  ('dada-hq', '다다 본사', 'hq', null, 'active'),
  ('dada', '다다철거', 'direct', 'dada-hq', 'active');
insert into public.org_branches(id, company_id, name, region) values ('dada-main', 'dada', '본점', '');

-- 사장님(플랫폼 주인). 로그인은 지금처럼 홈페이지 사장님 계정(환경 설정)으로 하고, 기록에서는 이 사람으로 남는다.
insert into public.org_people(id, login, name, status, is_root) values ('p-root', null, '사장님', 'active', true);

-- 기본 역할 틀. 범위는 그 사람이 속한 곳 기준이다.
insert into public.org_roles(id, company_id, name, about, perms, locked, sort)
select 'r-owner', null, '사장', '그 회사의 모든 일. 고칠 수 없는 역할이에요.',
       (select jsonb_object_agg(key, 'company') from public.org_perm_keys), true, 1;
insert into public.org_roles(id, company_id, name, about, perms, sort) values
  ('r-manager', null, '실장', '운영 전반. 돈이 나가는 일과 직원 권한은 사장님 승인.', '{
    "inq.view":"company","inq.edit":"company","inq.approve":"company",
    "sales.view":"company","sales.edit":"company",
    "quote.view":"company","quote.edit":"company",
    "contract.view":"company","contract.edit":"company",
    "site.view":"company","site.edit":"company","sched.view":"company","sched.edit":"company",
    "ptn.view":"company","ptn.edit":"company",
    "settle.view":"company","settle.edit":"company","pay.view":"company","pay.edit":"company",
    "money.view":"company","cust.pii":"company","staff.view":"company","web.view":"company","web.edit":"company",
    "org.view":"company"}', 10),
  ('r-inbound', null, '상담', '들어오는 문의를 받아 견적까지. 맡은 상담만 봐요.', '{
    "inq.view":"own","inq.edit":"own","quote.view":"own","quote.edit":"own","cust.pii":"own","sched.view":"company"}', 20),
  ('r-outbound', null, '영업', '업체·고객사에 먼저 연락해 일감을 만들어요. 맡은 연락만 봐요.', '{
    "sales.view":"own","sales.edit":"own","inq.view":"own","inq.edit":"own","ptn.view":"company","cust.pii":"own"}', 30),
  ('r-partner-mgr', null, '업체 관리', '업체 가입·계정·현장 요청.', '{
    "ptn.view":"company","ptn.edit":"company","settle.view":"company","contract.view":"company"}', 40),
  ('r-settle', null, '정산', '정산서를 만들고 지급을 요청해요. 지급 승인은 사장님.', '{
    "settle.view":"company","settle.edit":"company","pay.view":"company","pay.edit":"company",
    "ptn.view":"company","contract.view":"company","money.view":"company"}', 50),
  ('r-leader', null, '팀장', '우리 팀 현장 일지·사진·일정.', '{
    "site.view":"team","site.edit":"team","sched.view":"team","cust.pii":"team"}', 60);

-- ── 내부 도우미 ───────────────────────────────────────────────────────────
create function public._org_rank(p_scope text) returns int
language sql immutable as $$
  select case p_scope when 'own' then 1 when 'team' then 2 when 'branch' then 3 when 'company' then 4 when 'all' then 5 else 0 end;
$$;

create function public._org_root(p_person text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.org_people where id = p_person and is_root and status = 'active');
$$;

-- p_person이 (회사 c, 지점 b, 팀 t, 주인 o)인 일에 대해 p_perm을 갖는지
create function public._org_can(p_person text, p_perm text, p_company text, p_branch text, p_team text, p_owner text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare m record; s text;
begin
  if p_person is null then return false; end if;
  if public._org_root(p_person) then return true; end if;
  if not exists(select 1 from public.org_people where id = p_person and status = 'active') then return false; end if;
  for m in
    select mb.company_id, mb.branch_id, mb.team_id, r.perms
      from public.org_members mb
      join public.org_roles r on r.id = mb.role_id and r.status = 'active'
      join public.org_companies c on c.id = mb.company_id and c.status = 'active'
     where mb.person_id = p_person and mb.status = 'active'
  loop
    s := m.perms ->> p_perm;
    if s is null then continue; end if;
    if s = 'all' then return true; end if;
    if s = 'company' and m.company_id = p_company then return true; end if;
    if s = 'branch' and m.company_id = p_company and m.branch_id is not null and m.branch_id = p_branch then return true; end if;
    if s = 'team' and m.company_id = p_company and m.team_id is not null and m.team_id = p_team then return true; end if;
    if s = 'own' and m.company_id = p_company and p_owner is not null and p_owner = p_person then return true; end if;
  end loop;
  return false;
end $$;

-- p_person이 (회사, 지점, 팀) 단위 전체에 대해 p_perm을 어느 범위까지 갖는지(0~5)
create function public._org_rank_at(p_person text, p_perm text, p_company text, p_branch text, p_team text)
returns int language plpgsql stable security definer set search_path = public as $$
declare m record; s text; best int := 0; r int;
begin
  if public._org_root(p_person) then return 5; end if;
  if not exists(select 1 from public.org_people where id = p_person and status = 'active') then return 0; end if;
  for m in
    select mb.company_id, mb.branch_id, mb.team_id, r.perms
      from public.org_members mb
      join public.org_roles r on r.id = mb.role_id and r.status = 'active'
      join public.org_companies c on c.id = mb.company_id and c.status = 'active'
     where mb.person_id = p_person and mb.status = 'active'
  loop
    s := m.perms ->> p_perm;
    if s is null then continue; end if;
    r := public._org_rank(s);
    -- 그 단위를 덮는 범위인지
    if s = 'all'
       or (s = 'company' and m.company_id = p_company)
       or (s = 'branch' and m.company_id = p_company and p_branch is not null and m.branch_id = p_branch)
       or (s = 'team' and m.company_id = p_company and p_team is not null and m.team_id = p_team)
    then best := greatest(best, r); end if;
  end loop;
  return best;
end $$;

-- 역할 r을 (회사, 지점, 팀)에 줄 때, 주는 사람이 그 권한을 모두 그 범위 이상으로 갖는지(권한 키우기 막기)
create function public._org_covers_role(p_actor text, p_perms jsonb, p_company text, p_branch text, p_team text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare k text; v text;
begin
  if public._org_root(p_actor) then return true; end if;
  for k, v in select * from jsonb_each_text(p_perms) loop
    if v = 'all' then return false; end if;  -- 플랫폼 전체 권한은 사장님만 줄 수 있다
    if public._org_rank_at(p_actor, k, p_company, p_branch, p_team) < public._org_rank(v) then return false; end if;
  end loop;
  return true;
end $$;

-- p_actor가 p_person보다 넓은 권한을 가졌는지(자기보다 센 사람은 막거나 바꿀 수 없다)
create function public._org_dominates(p_actor text, p_person text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare m record;
begin
  if public._org_root(p_actor) then return true; end if;
  if exists(select 1 from public.org_people where id = p_person and is_root) then return false; end if;
  for m in
    select mb.company_id, mb.branch_id, mb.team_id, r.perms from public.org_members mb
      join public.org_roles r on r.id = mb.role_id
     where mb.person_id = p_person and mb.status = 'active'
  loop
    if not public._org_covers_role(p_actor, m.perms, m.company_id, m.branch_id, m.team_id) then return false; end if;
  end loop;
  return true;
end $$;

create function public._org_log(p_actor text, p_company text, p_action text, p_type text, p_id text, p_detail jsonb)
returns void language sql security definer set search_path = public as $$
  insert into public.org_log(actor, company_id, action, target_type, target_id, detail)
  values (p_actor, p_company, p_action, coalesce(p_type, ''), coalesce(p_id, ''), coalesce(p_detail, '{}'::jsonb));
$$;

create function public._org_valid_perms(p_perms jsonb) returns boolean
language sql stable security definer set search_path = public as $$
  select jsonb_typeof(p_perms) = 'object'
     and not exists(
       select 1 from jsonb_each(p_perms) e
        where e.key not in (select key from public.org_perm_keys)
           or jsonb_typeof(e.value) <> 'string'
           or (e.value #>> '{}') not in ('own', 'team', 'branch', 'company', 'all'));
$$;

-- 한 사람의 화면용 정보(소속·역할·권한)
create function public._org_person_json(p_person text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', p.id, 'login', p.login, 'name', p.name, 'phone', p.phone, 'status', p.status, 'root', p.is_root,
    'hasPass', p.pass_hash is not null, 'setupOpen', p.setup_hash is not null and p.setup_exp > now(),
    'setupExp', p.setup_exp, 'locked', p.locked_until is not null and p.locked_until > now(),
    'lastLogin', p.last_login_at, 'createdAt', p.created_at,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'company', m.company_id, 'branch', m.branch_id, 'team', m.team_id,
               'role', m.role_id, 'since', m.started_at) order by m.started_at)
        from public.org_members m where m.person_id = p.id and m.status = 'active'), '[]'::jsonb))
  from public.org_people p where p.id = p_person;
$$;

-- ── 로그인·세션 ──────────────────────────────────────────────────────────
-- 비밀번호는 DB 안에서만 확인한다(bcrypt, 계약서 앱 직원 계정과 같은 방식). 해시는 DB 밖으로 나가지 않는다.
-- 홈페이지·계약서 앱·업체 사이트가 모두 이 함수로 확인하므로 틀린 횟수도 한곳에서 센다. 5번 틀리면 15분 잠금.
create function public._org_login_try(p_login text, p_pass text, p_via text, p_ip text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare p public.org_people;
begin
  select * into p from public.org_people where login = lower(btrim(coalesce(p_login, ''))) for update;
  if not found or p.pass_hash is null or p.status <> 'active' or p.is_root
     or not exists(select 1 from public.org_members m join public.org_companies c on c.id = m.company_id and c.status = 'active'
                    where m.person_id = p.id and m.status = 'active') then
    perform pg_sleep(0.3);
    return jsonb_build_object('error', 'BAD_PASS');
  end if;
  if p.locked_until is not null and p.locked_until > now() then return jsonb_build_object('error', 'LOCKED', 'until', p.locked_until); end if;
  if extensions.crypt(coalesce(p_pass, ''), p.pass_hash) <> p.pass_hash then
    update public.org_people
       set fail_count = case when p.fail_count + 1 >= 5 then 0 else p.fail_count + 1 end,
           locked_until = case when p.fail_count + 1 >= 5 then now() + interval '15 minutes' else null end
     where id = p.id;
    perform public._org_log(p.id, null, case when p.fail_count + 1 >= 5 then 'login.locked' else 'login.fail' end, 'person', p.id,
      jsonb_build_object('ip', left(coalesce(p_ip, ''), 60), 'via', p_via, 'count', p.fail_count + 1));
    return jsonb_build_object('error', case when p.fail_count + 1 >= 5 then 'LOCKED' else 'BAD_PASS' end);
  end if;
  update public.org_people set fail_count = 0, locked_until = null, last_login_at = now() where id = p.id;
  perform public._org_log(p.id, null, 'login.ok', 'person', p.id, jsonb_build_object('ip', left(coalesce(p_ip, ''), 60), 'via', p_via));
  return jsonb_build_object('ok', true, 'id', p.id, 'ver', p.session_ver, 'name', p.name, 'login', p.login);
end $$;

-- 홈페이지 직원 로그인
create function public.oa_login(p_key text, p_login text, p_pass text, p_ip text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return public._org_login_try(p_login, p_pass, 'web', p_ip);
end $$;

-- 비밀번호 규칙(홈페이지도 같은 규칙으로 먼저 본다). bcrypt는 72바이트까지만 쓴다.
create function public._org_pass_ok(p_pass text) returns boolean
language sql immutable as $$
  select p_pass is not null and char_length(p_pass) >= 10 and octet_length(p_pass) <= 72;
$$;

-- 아이디가 이미 쓰이는지. 계약서 앱 계정이 같은 DB에 있으면 org_v3이 그쪽도 보게 바꾼다.
create function public._org_login_taken(p_login text, p_except text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.org_people where login = p_login and id is distinct from p_except);
$$;

-- 로그인한 사람의 소속·권한. 세션 번호가 다르거나 막힌 사람이면 SESSION_OLD.
-- p_person이 null이면 사장님(환경 설정 계정)으로 본다.
create function public.oa_me(p_key text, p_person text, p_ver int) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare p public.org_people;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_person is null then select * into p from public.org_people where is_root;
  else select * into p from public.org_people where id = p_person; end if;
  if not found then return jsonb_build_object('error', 'SESSION_OLD'); end if;
  if p.status <> 'active' or (p_person is not null and (p.session_ver <> coalesce(p_ver, -1) or p.is_root)) then
    return jsonb_build_object('error', 'SESSION_OLD');
  end if;
  return jsonb_build_object('ok', true, 'ver', p.session_ver, 'person', public._org_person_json(p.id),
    'roles', coalesce((select jsonb_object_agg(r.id, jsonb_build_object('name', r.name, 'perms', r.perms))
                          from public.org_roles r
                         where r.status = 'active' and r.id in (select role_id from public.org_members where person_id = p.id and status = 'active')), '{}'::jsonb),
    'companies', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'kind', c.kind) order by c.created_at)
                             from public.org_companies c
                            where c.status = 'active' and (p.is_root or c.id in (select company_id from public.org_members where person_id = p.id and status = 'active'))), '[]'::jsonb));
end $$;

-- 비밀번호 정하기 링크 확인(로그인 전 화면)
create function public.oa_setup_check(p_key text, p_token text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare p public.org_people;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_token is null or char_length(p_token) < 30 then return jsonb_build_object('error', 'BAD_LINK'); end if;
  select * into p from public.org_people where setup_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if not found or p.setup_exp < now() or p.status in ('paused', 'left') then return jsonb_build_object('error', 'BAD_LINK'); end if;
  return jsonb_build_object('ok', true, 'name', p.name, 'login', p.login);
end $$;

create function public.oa_setup_set(p_key text, p_token text, p_pass text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare p public.org_people;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not public._org_pass_ok(p_pass) then return jsonb_build_object('error', 'WEAK_PASS'); end if;
  if p_token is null or char_length(p_token) < 30 then return jsonb_build_object('error', 'BAD_LINK'); end if;
  select * into p from public.org_people where setup_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') for update;
  if not found or p.setup_exp < now() or p.status in ('paused', 'left') then return jsonb_build_object('error', 'BAD_LINK'); end if;
  update public.org_people
     set pass_hash = extensions.crypt(p_pass, extensions.gen_salt('bf', 10)), status = 'active', setup_hash = null, setup_exp = null,
         session_ver = p.session_ver + 1, fail_count = 0, locked_until = null, updated_at = now()
   where id = p.id;
  perform public._org_log(p.id, null, 'person.password_set', 'person', p.id, '{}');
  return jsonb_build_object('ok', true, 'login', p.login);
end $$;

-- 내 비밀번호 바꾸기. 지금 비밀번호도 DB가 확인한다(틀리면 로그인 실패와 같이 센다).
create function public.oa_password_change(p_key text, p_person text, p_ver int, p_old text, p_new text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare p public.org_people; t jsonb;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not public._org_pass_ok(p_new) then return jsonb_build_object('error', 'WEAK_PASS'); end if;
  select * into p from public.org_people where id = p_person;
  if not found or p.status <> 'active' or p.session_ver <> p_ver or p.is_root then return jsonb_build_object('error', 'SESSION_OLD'); end if;
  t := public._org_login_try(p.login, p_old, 'pw_change', null);
  if t ? 'error' then return jsonb_build_object('error', case when t->>'error' = 'LOCKED' then 'LOCKED' else 'BAD_OLD_PASS' end); end if;
  update public.org_people set pass_hash = extensions.crypt(p_new, extensions.gen_salt('bf', 10)), session_ver = p.session_ver + 1, updated_at = now() where id = p.id;
  perform public._org_log(p.id, null, 'person.password_changed', 'person', p.id, '{}');
  return jsonb_build_object('ok', true, 'ver', p.session_ver + 1);
end $$;

-- ── 권한 확인(홈페이지 서버가 묻는다) ─────────────────────────────────────
create function public.oa_can(p_key text, p_actor text, p_perm text, p_company text, p_branch text, p_team text, p_owner text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return jsonb_build_object('ok', true, 'can', public._org_can(coalesce(p_actor, (select id from public.org_people where is_root)), p_perm, p_company, p_branch, p_team, p_owner));
end $$;

-- 홈페이지 쪽 일(상담 열람·배정 등)을 기록에 남긴다
create function public.oa_log_add(p_key text, p_actor text, p_company text, p_action text, p_type text, p_id text, p_detail jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_action is null or p_action !~ '^[a-z]+\.[a-z_]+$' then return jsonb_build_object('error', 'BAD_ACTION'); end if;
  perform public._org_log(coalesce(p_actor, (select id from public.org_people where is_root)), p_company, p_action,
    left(coalesce(p_type, ''), 30), left(coalesce(p_id, ''), 80), coalesce(p_detail, '{}'::jsonb));
  return jsonb_build_object('ok', true);
end $$;

-- ── 직원·권한 화면 ───────────────────────────────────────────────────────
-- 화면 첫 로딩: 회사·지점·팀·역할·사람. 직원을 볼 권한(staff.view)이 닿는 곳만.
create function public.oa_org(p_key text, p_actor text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); root boolean;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  root := public._org_root(a);
  if not root and not exists(
       select 1 from public.org_members m where m.person_id = a and m.status = 'active'
          and public._org_rank_at(a, 'staff.view', m.company_id, m.branch_id, m.team_id) >= 2) then
    return jsonb_build_object('error', 'NO_PERM');
  end if;
  return jsonb_build_object('ok', true, 'me', a, 'root', root,
    'companies', coalesce((select jsonb_agg(to_jsonb(c) - 'settings' order by c.created_at) from public.org_companies c
                            where root or public._org_rank_at(a, 'staff.view', c.id, null, null) >= 4
                               or exists(select 1 from public.org_members m where m.person_id = a and m.status = 'active' and m.company_id = c.id)), '[]'::jsonb),
    'branches', coalesce((select jsonb_agg(to_jsonb(b) order by b.created_at) from public.org_branches b
                           where root or public._org_rank_at(a, 'staff.view', b.company_id, b.id, null) >= 3
                              or exists(select 1 from public.org_members m where m.person_id = a and m.status = 'active' and m.branch_id = b.id)), '[]'::jsonb),
    'teams', coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at) from public.org_teams t
                        where root or public._org_rank_at(a, 'staff.view', t.company_id, t.branch_id, t.id) >= 2), '[]'::jsonb),
    'roles', coalesce((select jsonb_agg(to_jsonb(r) order by r.sort, r.created_at) from public.org_roles r
                        where r.company_id is null or root or public._org_rank_at(a, 'staff.view', r.company_id, null, null) >= 4), '[]'::jsonb),
    'people', coalesce((select jsonb_agg(public._org_person_json(p.id) order by p.is_root desc, p.status, p.created_at)
                         from public.org_people p
                        where root or p.id = a or exists(
                          select 1 from public.org_members m where m.person_id = p.id and m.status = 'active'
                             and public._org_rank_at(a, 'staff.view', m.company_id, m.branch_id, m.team_id) >= 2)), '[]'::jsonb),
    'perm_keys', (select jsonb_agg(key order by sort) from public.org_perm_keys));
end $$;

-- 직원 추가·고치기(이름·전화·아이디·소속·역할). 새 사람이면 비밀번호 정하기 링크를 돌려준다(원문은 이때 한 번만).
create function public.oa_person_save(p_key text, p_actor text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  pid text := nullif(p_data ->> 'id', '');
  v_name text := btrim(coalesce(p_data ->> 'name', ''));
  v_phone text := regexp_replace(coalesce(p_data ->> 'phone', ''), '[^0-9]', '', 'g');
  v_login text := lower(btrim(coalesce(p_data ->> 'login', '')));
  v_company text := nullif(p_data ->> 'company', '');
  v_branch text := nullif(p_data ->> 'branch', '');
  v_team text := nullif(p_data ->> 'team', '');
  v_role text := nullif(p_data ->> 'role', '');
  r public.org_roles; p public.org_people; old public.org_members; tok text; isnew boolean := pid is null;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if char_length(v_name) < 1 or char_length(v_name) > 40 then return jsonb_build_object('error', 'BAD_NAME'); end if;
  if v_login !~ '^[a-z0-9][a-z0-9._-]{2,29}$' then return jsonb_build_object('error', 'BAD_LOGIN'); end if;
  if v_phone <> '' and v_phone !~ '^0[0-9]{8,10}$' then return jsonb_build_object('error', 'BAD_PHONE'); end if;
  if v_company is null or not exists(select 1 from public.org_companies where id = v_company and status = 'active') then
    return jsonb_build_object('error', 'BAD_UNIT');
  end if;
  if v_branch is not null and not exists(select 1 from public.org_branches where id = v_branch and company_id = v_company and status = 'active') then
    return jsonb_build_object('error', 'BAD_UNIT');
  end if;
  if v_team is not null and not exists(select 1 from public.org_teams where id = v_team and company_id = v_company and status = 'active'
                                          and (branch_id is null or branch_id is not distinct from v_branch)) then
    return jsonb_build_object('error', 'BAD_UNIT');
  end if;
  select * into r from public.org_roles where id = v_role and status = 'active' and (company_id is null or company_id = v_company);
  if not found then return jsonb_build_object('error', 'BAD_ROLE'); end if;
  if r.locked and not public._org_root(a) then return jsonb_build_object('error', 'NO_PERM'); end if;
  -- 직원을 그 자리에 넣을 권한 + 그 역할의 권한을 모두 가진 사람만
  if public._org_rank_at(a, 'staff.edit', v_company, v_branch, v_team) < (case when v_team is not null then 2 when v_branch is not null then 3 else 4 end) then
    return jsonb_build_object('error', 'NO_PERM');
  end if;
  if not public._org_covers_role(a, r.perms, v_company, v_branch, v_team) then return jsonb_build_object('error', 'ROLE_TOO_HIGH'); end if;

  if isnew then
    if public._org_login_taken(v_login, null) then return jsonb_build_object('error', 'LOGIN_TAKEN'); end if;
    pid := public._pid('p');
    tok := 'S' || translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
    insert into public.org_people(id, login, name, phone, status, setup_hash, setup_exp, created_by)
    values (pid, v_login, v_name, v_phone, 'invited', encode(extensions.digest(tok, 'sha256'), 'hex'), now() + interval '72 hours', a);
    insert into public.org_members(person_id, company_id, branch_id, team_id, role_id) values (pid, v_company, v_branch, v_team, v_role);
    perform public._org_log(a, v_company, 'person.add', 'person', pid,
      jsonb_build_object('name', v_name, 'login', v_login, 'role', v_role, 'branch', v_branch, 'team', v_team));
    return jsonb_build_object('ok', true, 'id', pid, 'setup', tok, 'person', public._org_person_json(pid));
  end if;

  select * into p from public.org_people where id = pid for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p.is_root then return jsonb_build_object('error', 'NO_PERM'); end if;
  if p.id = a then return jsonb_build_object('error', 'NOT_SELF'); end if;   -- 자기 역할은 스스로 못 바꿈
  if not public._org_dominates(a, p.id) then return jsonb_build_object('error', 'NO_PERM'); end if;
  if public._org_login_taken(v_login, p.id) then return jsonb_build_object('error', 'LOGIN_TAKEN'); end if;
  update public.org_people set name = v_name, phone = v_phone, login = v_login, updated_at = now() where id = p.id;
  select * into old from public.org_members where person_id = p.id and company_id = v_company and status = 'active';
  if found and (old.branch_id is distinct from v_branch or old.team_id is distinct from v_team or old.role_id <> v_role) then
    update public.org_members set status = 'ended', ended_at = now() where id = old.id;
    insert into public.org_members(person_id, company_id, branch_id, team_id, role_id) values (p.id, v_company, v_branch, v_team, v_role);
    -- 권한이 바뀌면 다시 로그인하게(줄어든 권한이 바로 적용되도록)
    update public.org_people set session_ver = session_ver + 1 where id = p.id;
    perform public._org_log(a, v_company, 'person.role', 'person', p.id,
      jsonb_build_object('from', jsonb_build_object('role', old.role_id, 'branch', old.branch_id, 'team', old.team_id),
                         'to', jsonb_build_object('role', v_role, 'branch', v_branch, 'team', v_team)));
  elsif not found then
    insert into public.org_members(person_id, company_id, branch_id, team_id, role_id) values (p.id, v_company, v_branch, v_team, v_role);
    update public.org_people set session_ver = session_ver + 1 where id = p.id;
    perform public._org_log(a, v_company, 'person.join', 'person', p.id, jsonb_build_object('role', v_role, 'branch', v_branch, 'team', v_team));
  end if;
  if p.name <> v_name or p.phone <> v_phone or coalesce(p.login, '') <> v_login then
    perform public._org_log(a, v_company, 'person.edit', 'person', p.id,
      jsonb_build_object('name', v_name, 'login', v_login, 'phone_changed', p.phone <> v_phone));
  end if;
  return jsonb_build_object('ok', true, 'id', p.id, 'person', public._org_person_json(p.id));
end $$;

-- 비밀번호 정하기 링크 새로 만들기(처음 초대·비밀번호 잊음). 지금 로그인은 끊긴다.
create function public.oa_person_setup_link(p_key text, p_actor text, p_person text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); p public.org_people; tok text; c text;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into p from public.org_people where id = p_person for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p.is_root or p.id = a or p.status = 'left' then return jsonb_build_object('error', 'NO_PERM'); end if;
  if not public._org_dominates(a, p.id) then return jsonb_build_object('error', 'NO_PERM'); end if;
  select m.company_id into c from public.org_members m where m.person_id = p.id and m.status = 'active'
     and public._org_rank_at(a, 'staff.edit', m.company_id, m.branch_id, m.team_id) >= 2 limit 1;
  if c is null then return jsonb_build_object('error', 'NO_PERM'); end if;
  tok := 'S' || translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/=', '-_');
  update public.org_people set setup_hash = encode(extensions.digest(tok, 'sha256'), 'hex'), setup_exp = now() + interval '72 hours',
         session_ver = p.session_ver + 1, updated_at = now() where id = p.id;
  perform public._org_log(a, c, 'person.setup_link', 'person', p.id, '{}');
  return jsonb_build_object('ok', true, 'setup', tok);
end $$;

-- 잠시 막기·다시 열기·그만둠. 막거나 그만두면 그 사람의 로그인이 바로 끊긴다.
create function public.oa_person_status(p_key text, p_actor text, p_person text, p_status text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); p public.org_people; c text;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_status not in ('active', 'paused', 'left') then return jsonb_build_object('error', 'BAD_STATUS'); end if;
  select * into p from public.org_people where id = p_person for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p.is_root or p.id = a then return jsonb_build_object('error', 'NO_PERM'); end if;
  if p.status = 'left' then return jsonb_build_object('error', 'LEFT'); end if;
  if not public._org_dominates(a, p.id) then return jsonb_build_object('error', 'NO_PERM'); end if;
  select m.company_id into c from public.org_members m where m.person_id = p.id and m.status = 'active'
     and public._org_rank_at(a, 'staff.edit', m.company_id, m.branch_id, m.team_id) >= 2 limit 1;
  if c is null then return jsonb_build_object('error', 'NO_PERM'); end if;
  if p_status = 'active' and p.pass_hash is null then return jsonb_build_object('error', 'NO_PASS'); end if;
  update public.org_people
     set status = p_status, session_ver = case when p_status = 'active' then p.session_ver else p.session_ver + 1 end,
         setup_hash = case when p_status = 'active' then setup_hash else null end,
         setup_exp = case when p_status = 'active' then setup_exp else null end,
         locked_until = null, fail_count = 0, updated_at = now()
   where id = p.id;
  if p_status = 'left' then update public.org_members set status = 'ended', ended_at = now() where person_id = p.id and status = 'active'; end if;
  perform public._org_log(a, c, 'person.' || p_status, 'person', p.id, jsonb_build_object('from', p.status));
  return jsonb_build_object('ok', true, 'person', public._org_person_json(p.id));
end $$;

-- 역할 만들기·고치기·끄기. 직원 권한 승인(staff.approve)이 회사 범위로 있어야 하고, 자기가 가진 권한까지만 넣을 수 있다.
create function public.oa_role_save(p_key text, p_actor text, p_role jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  rid text := nullif(p_role ->> 'id', '');
  v_company text := nullif(p_role ->> 'company', '');
  v_name text := btrim(coalesce(p_role ->> 'name', ''));
  v_about text := left(btrim(coalesce(p_role ->> 'about', '')), 200);
  v_perms jsonb := coalesce(p_role -> 'perms', '{}'::jsonb);
  v_status text := coalesce(nullif(p_role ->> 'status', ''), 'active');
  v_side text := coalesce(nullif(p_role ->> 'side', ''), 'inside');
  r public.org_roles; root boolean := public._org_root(a);
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if char_length(v_name) < 1 or char_length(v_name) > 30 then return jsonb_build_object('error', 'BAD_NAME'); end if;
  if not public._org_valid_perms(v_perms) then return jsonb_build_object('error', 'BAD_PERMS'); end if;
  if v_status not in ('active', 'off') or v_side not in ('inside', 'outside') then return jsonb_build_object('error', 'BAD_STATUS'); end if;
  if rid is not null then
    select * into r from public.org_roles where id = rid for update;
    if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    if r.locked then return jsonb_build_object('error', 'LOCKED_ROLE'); end if;
    v_company := r.company_id;  -- 역할이 속한 회사는 바꾸지 않는다
  end if;
  -- 기본 틀(모든 회사 공용)은 사장님만. 회사 역할은 그 회사의 staff.approve(회사 범위).
  if v_company is null and not root then return jsonb_build_object('error', 'NO_PERM'); end if;
  if v_company is not null and not exists(select 1 from public.org_companies where id = v_company) then return jsonb_build_object('error', 'BAD_UNIT'); end if;
  if v_company is not null and public._org_rank_at(a, 'staff.approve', v_company, null, null) < 4 then return jsonb_build_object('error', 'NO_PERM'); end if;
  if not root and not public._org_covers_role(a, v_perms, v_company, null, null) then return jsonb_build_object('error', 'ROLE_TOO_HIGH'); end if;
  if v_status = 'off' and rid is not null and exists(select 1 from public.org_members where role_id = rid and status = 'active') then
    return jsonb_build_object('error', 'ROLE_IN_USE');
  end if;
  if rid is null then
    rid := public._pid('r');
    insert into public.org_roles(id, company_id, name, about, perms, side, status, sort)
    values (rid, v_company, v_name, v_about, v_perms, v_side, v_status, 100);
    perform public._org_log(a, v_company, 'role.add', 'role', rid, jsonb_build_object('name', v_name, 'perms', v_perms));
  else
    update public.org_roles set name = v_name, about = v_about, perms = v_perms, side = v_side, status = v_status, updated_at = now() where id = rid;
    -- 이 역할을 가진 사람들은 다시 로그인(바뀐 권한 바로 적용)
    update public.org_people set session_ver = session_ver + 1
     where id in (select person_id from public.org_members where role_id = rid and status = 'active');
    perform public._org_log(a, v_company, 'role.edit', 'role', rid,
      jsonb_build_object('name', v_name, 'status', v_status, 'from', r.perms, 'to', v_perms));
  end if;
  return jsonb_build_object('ok', true, 'id', rid);
end $$;

-- 회사·지점·팀 만들기·고치기·켜고 끄기.
-- 새 회사(가맹점·합류 사장님)는 사장님만. 지점·팀은 그 회사의 org.edit(회사 범위).
create function public.oa_unit_save(p_key text, p_actor text, p_kind text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  root boolean := public._org_root(a);
  v_id text := nullif(lower(btrim(coalesce(p_data ->> 'id', ''))), '');
  v_name text := btrim(coalesce(p_data ->> 'name', ''));
  v_status text := coalesce(nullif(p_data ->> 'status', ''), 'active');
  v_company text := nullif(p_data ->> 'company', '');
  v_branch text := nullif(p_data ->> 'branch', '');
  v_kind text := coalesce(nullif(p_data ->> 'type', ''), 'franchise');
  v_region text := left(btrim(coalesce(p_data ->> 'region', '')), 40);
  existed boolean;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if char_length(v_name) < 1 or char_length(v_name) > 60 then return jsonb_build_object('error', 'BAD_NAME'); end if;
  if v_status not in ('active', 'off', 'closed') then return jsonb_build_object('error', 'BAD_STATUS'); end if;
  if v_id is null or v_id !~ '^[a-z0-9][a-z0-9-]{1,39}$' then return jsonb_build_object('error', 'BAD_ID'); end if;

  if p_kind = 'company' then
    if not root then return jsonb_build_object('error', 'NO_PERM'); end if;
    if v_kind not in ('direct', 'franchise', 'owner', 'partner') then return jsonb_build_object('error', 'BAD_KIND'); end if;
    if v_id in ('dada-hq') then return jsonb_build_object('error', 'NO_PERM'); end if;
    select true into existed from public.org_companies where id = v_id;
    insert into public.org_companies(id, name, kind, parent_id, status) values (v_id, v_name, v_kind, 'dada-hq', v_status)
    on conflict (id) do update set name = excluded.name, status = excluded.status;
    perform public._org_log(a, v_id, case when existed then 'company.edit' else 'company.add' end, 'company', v_id,
      jsonb_build_object('name', v_name, 'kind', v_kind, 'status', v_status));
  elsif p_kind = 'branch' then
    if v_company is null or not exists(select 1 from public.org_companies where id = v_company) then return jsonb_build_object('error', 'BAD_UNIT'); end if;
    if public._org_rank_at(a, 'org.edit', v_company, null, null) < 4 then return jsonb_build_object('error', 'NO_PERM'); end if;
    if exists(select 1 from public.org_branches where id = v_id and company_id <> v_company) then return jsonb_build_object('error', 'BAD_ID'); end if;
    if v_status <> 'active' and exists(select 1 from public.org_members where branch_id = v_id and status = 'active') then
      return jsonb_build_object('error', 'UNIT_IN_USE');
    end if;
    select true into existed from public.org_branches where id = v_id;
    insert into public.org_branches(id, company_id, name, region, status) values (v_id, v_company, v_name, v_region, v_status)
    on conflict (id) do update set name = excluded.name, region = excluded.region, status = excluded.status;
    perform public._org_log(a, v_company, case when existed then 'branch.edit' else 'branch.add' end, 'branch', v_id,
      jsonb_build_object('name', v_name, 'region', v_region, 'status', v_status));
  elsif p_kind = 'team' then
    if v_company is null or not exists(select 1 from public.org_companies where id = v_company) then return jsonb_build_object('error', 'BAD_UNIT'); end if;
    if v_branch is not null and not exists(select 1 from public.org_branches where id = v_branch and company_id = v_company) then return jsonb_build_object('error', 'BAD_UNIT'); end if;
    if public._org_rank_at(a, 'org.edit', v_company, v_branch, null) < (case when v_branch is null then 4 else 3 end) then
      return jsonb_build_object('error', 'NO_PERM');
    end if;
    if exists(select 1 from public.org_teams where id = v_id and company_id <> v_company) then return jsonb_build_object('error', 'BAD_ID'); end if;
    if v_status <> 'active' and exists(select 1 from public.org_members where team_id = v_id and status = 'active') then
      return jsonb_build_object('error', 'UNIT_IN_USE');
    end if;
    select true into existed from public.org_teams where id = v_id;
    insert into public.org_teams(id, company_id, branch_id, name, status) values (v_id, v_company, v_branch, v_name, v_status)
    on conflict (id) do update set name = excluded.name, branch_id = excluded.branch_id, status = excluded.status;
    perform public._org_log(a, v_company, case when existed then 'team.edit' else 'team.add' end, 'team', v_id,
      jsonb_build_object('name', v_name, 'branch', v_branch, 'status', v_status));
  else
    return jsonb_build_object('error', 'BAD_KIND');
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- 기록 보기. audit.view가 닿는 회사의 기록 + 자기 것.
create function public.oa_log_list(p_key text, p_actor text, p_filter jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  root boolean := public._org_root(a);
  f_person text := nullif(p_filter ->> 'person', '');
  f_type text := nullif(p_filter ->> 'type', '');
  f_id text := nullif(p_filter ->> 'id', '');
  f_before bigint := nullif(p_filter ->> 'before', '')::bigint;
  lim int := least(greatest(coalesce((p_filter ->> 'limit')::int, 50), 1), 200);
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return jsonb_build_object('ok', true, 'items', coalesce((
    select jsonb_agg(x order by (x ->> 'id')::bigint desc) from (
      select jsonb_build_object('id', l.id, 'at', l.at, 'actor', l.actor, 'actorName', p.name, 'company', l.company_id,
               'action', l.action, 'type', l.target_type, 'target', l.target_id, 'detail', l.detail) as x
        from public.org_log l left join public.org_people p on p.id = l.actor
       where (root or l.actor = a
              or (l.company_id is not null and public._org_rank_at(a, 'audit.view', l.company_id, null, null) >= 4))
         and (f_person is null or l.actor = f_person or (l.target_type = 'person' and l.target_id = f_person))
         and (f_type is null or l.target_type = f_type)
         and (f_id is null or l.target_id = f_id)
         and (f_before is null or l.id < f_before)
       order by l.id desc limit lim) s), '[]'::jsonb));
end $$;

-- ── 권한 묶기 ─────────────────────────────────────────────────────────────
revoke execute on function public._org_rank(text), public._org_root(text), public._org_can(text, text, text, text, text, text),
  public._org_rank_at(text, text, text, text, text), public._org_covers_role(text, jsonb, text, text, text),
  public._org_dominates(text, text), public._org_log(text, text, text, text, text, jsonb), public._org_valid_perms(jsonb),
  public._org_person_json(text), public._org_login_try(text, text, text, text), public._org_login_taken(text, text) from public, anon, authenticated;
revoke execute on function public.oa_login(text, text, text, text), public.oa_me(text, text, int),
  public.oa_setup_check(text, text), public.oa_setup_set(text, text, text), public.oa_password_change(text, text, int, text, text),
  public.oa_can(text, text, text, text, text, text, text), public.oa_log_add(text, text, text, text, text, text, jsonb),
  public.oa_org(text, text), public.oa_person_save(text, text, jsonb), public.oa_person_setup_link(text, text, text),
  public.oa_person_status(text, text, text, text), public.oa_role_save(text, text, jsonb), public.oa_unit_save(text, text, text, jsonb),
  public.oa_log_list(text, text, jsonb) from public;
grant execute on function public.oa_login(text, text, text, text), public.oa_me(text, text, int),
  public.oa_setup_check(text, text), public.oa_setup_set(text, text, text), public.oa_password_change(text, text, int, text, text),
  public.oa_can(text, text, text, text, text, text, text), public.oa_log_add(text, text, text, text, text, text, jsonb),
  public.oa_org(text, text), public.oa_person_save(text, text, jsonb), public.oa_person_setup_link(text, text, text),
  public.oa_person_status(text, text, text, text), public.oa_role_save(text, text, jsonb), public.oa_unit_save(text, text, text, jsonb),
  public.oa_log_list(text, text, jsonb) to anon;
