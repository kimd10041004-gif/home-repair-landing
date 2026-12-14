-- ─────────────────────────────────────────────────────────────────────────
-- 직원·권한 2단계: 영업 연락(먼저 연락하는 곳·통화 기록), 요청하고 승인하기
-- org_v1.sql 위에 깐다. 되돌리기: db/org_v2_rollback.sql
--
-- - 영업 연락: 회사·지점·담당자가 있어서 org_v1 권한 규칙(sales.view/edit, 범위)이 그대로 걸린다.
--   '연락 거절'(dnc)이면 오늘 연락할 곳에서 빠지고 다시 연락하지 않게 표시한다.
-- - 승인: 돈이 나가거나 되돌릴 수 없는 일은 요청 → 승인 → 실행. 누가 요청·승인·실행했는지 남는다.
--   자기 요청은 자기가 승인하지 못한다(사장님만 예외: 사장님은 요청 없이 바로 한다).
-- ─────────────────────────────────────────────────────────────────────────

create table public.sales_targets (
  id text primary key,
  company_id text not null references public.org_companies(id),
  branch_id text references public.org_branches(id),
  owner text references public.org_people(id),           -- 맡은 영업 직원
  name text not null check (char_length(name) between 1 and 60),   -- 업체·가게 이름
  kind text not null default 'etc' check (kind in ('interior', 'realty', 'mall', 'builder', 'franchise', 'etc')),
  contact_name text not null default '',
  phone text not null default '',
  region text not null default '',
  source text not null default '',
  status text not null default 'new' check (status in ('new', 'contacted', 'interested', 'meeting', 'won', 'paused', 'refused')),
  next_at date,
  dnc boolean not null default false,                      -- 연락 거절: 다시 연락하지 않음
  partner_id text,                                         -- 거래 시작 뒤 업체 명부(ptn_partners) id
  note text not null default '',
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sales_targets_company_idx on public.sales_targets(company_id, status);
create index sales_targets_owner_idx on public.sales_targets(owner);
create index sales_targets_next_idx on public.sales_targets(next_at) where not dnc;

create table public.sales_touches (
  id bigserial primary key,
  target_id text not null references public.sales_targets(id) on delete cascade,
  at timestamptz not null default now(),
  by_person text references public.org_people(id),
  channel text not null default 'call' check (channel in ('call', 'sms', 'kakao', 'visit', 'email', 'etc')),
  result text not null default 'talked' check (result in ('no_answer', 'talked', 'interested', 'meeting', 'refused', 'won', 'etc')),
  memo text not null default '',
  next_at date
);
create index sales_touches_target_idx on public.sales_touches(target_id, at desc);

create table public.org_approvals (
  id bigserial primary key,
  company_id text not null references public.org_companies(id),
  kind text not null check (kind in ('pay', 'lead.delete', 'ptn.terms')),
  target text not null default '',                          -- 무엇에 대한 요청인지(예: 업체id:2026-12, 상담 id)
  title text not null default '',
  amount numeric,
  payload jsonb not null default '{}',
  requested_by text not null references public.org_people(id),
  requested_at timestamptz not null default now(),
  note text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled', 'done')),
  decided_by text references public.org_people(id),
  decided_at timestamptz,
  decision_note text not null default '',
  done_by text references public.org_people(id),
  done_at timestamptz
);
create index org_approvals_status_idx on public.org_approvals(company_id, status, requested_at desc);
create index org_approvals_target_idx on public.org_approvals(kind, target);
-- 같은 일에 대한 요청은 한 번에 하나만(기다리는 중이거나 승인된 것)
create unique index org_approvals_one_open on public.org_approvals(kind, target) where status in ('pending', 'approved');

alter table public.sales_targets enable row level security;
alter table public.sales_touches enable row level security;
alter table public.org_approvals enable row level security;
revoke all on public.sales_targets, public.sales_touches, public.org_approvals from anon, authenticated;
revoke all on sequence public.sales_touches_id_seq, public.org_approvals_id_seq from anon, authenticated;

-- 승인 종류 → 승인에 필요한 권한
create function public._org_approve_perm(p_kind text) returns text
language sql immutable as $$
  select case p_kind when 'pay' then 'pay.approve' when 'lead.delete' then 'inq.approve' when 'ptn.terms' then 'ptn.approve' end;
$$;
create function public._org_request_perm(p_kind text) returns text
language sql immutable as $$
  select case p_kind when 'pay' then 'pay.edit' when 'lead.delete' then 'inq.edit' when 'ptn.terms' then 'ptn.edit' end;
$$;

create function public._sales_json(t public.sales_targets, p_actor text) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(t) || jsonb_build_object(
    'ownerName', (select name from public.org_people where id = t.owner),
    'touches', (select count(*) from public.sales_touches where target_id = t.id),
    'lastAt', (select max(at) from public.sales_touches where target_id = t.id),
    'canEdit', public._org_can(p_actor, 'sales.edit', t.company_id, t.branch_id, null, t.owner),
    'canAssign', public._org_rank_at(p_actor, 'sales.edit', t.company_id, t.branch_id, null) >= 2,
    'piiHidden', not public._org_can(p_actor, 'cust.pii', t.company_id, t.branch_id, null, t.owner));
$$;

-- 연락처 권한이 없으면 담당자 이름·전화를 가린다
create function public._sales_mask(j jsonb) returns jsonb
language sql immutable as $$
  select case when (j ->> 'piiHidden')::boolean then
    j || jsonb_build_object('phone', case when char_length(regexp_replace(j ->> 'phone', '[^0-9]', '', 'g')) >= 8
                                       then left(regexp_replace(j ->> 'phone', '[^0-9]', '', 'g'), 3) || '-****-' || right(regexp_replace(j ->> 'phone', '[^0-9]', '', 'g'), 4) else '' end,
                            'contact_name', case when (j ->> 'contact_name') <> '' then left(j ->> 'contact_name', 1) || '**' else '' end)
  else j end;
$$;

-- ── 영업 연락 ─────────────────────────────────────────────────────────────
create function public.oa_sales_list(p_key text, p_actor text, p_filter jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root));
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return jsonb_build_object('ok', true, 'items', coalesce((
    select jsonb_agg(public._sales_mask(public._sales_json(t, a)) order by (t.next_at is null), t.next_at, t.updated_at desc)
      from public.sales_targets t
     where public._org_can(a, 'sales.view', t.company_id, t.branch_id, null, t.owner)), '[]'::jsonb));
end $$;

create function public.oa_sales_get(p_key text, p_actor text, p_id text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); t public.sales_targets;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into t from public.sales_targets where id = p_id;
  if not found or not public._org_can(a, 'sales.view', t.company_id, t.branch_id, null, t.owner) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true, 'item', public._sales_mask(public._sales_json(t, a)),
    'log', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'at', x.at, 'by', p.name, 'channel', x.channel, 'result', x.result, 'memo', x.memo, 'next_at', x.next_at) order by x.at desc)
                       from public.sales_touches x left join public.org_people p on p.id = x.by_person where x.target_id = t.id), '[]'::jsonb));
end $$;

-- 연락할 곳 추가·고치기. 맡은 것만 고칠 수 있는 사람은 자기 것으로만 만든다.
create function public.oa_sales_save(p_key text, p_actor text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  tid text := nullif(p_data ->> 'id', '');
  t public.sales_targets;
  v_company text; v_branch text; v_owner text; m record;
  v_name text := btrim(coalesce(p_data ->> 'name', ''));
  v_kind text := coalesce(nullif(p_data ->> 'kind', ''), 'etc');
  v_phone text := regexp_replace(coalesce(p_data ->> 'phone', ''), '[^0-9]', '', 'g');
  v_status text := nullif(p_data ->> 'status', '');
  v_next date;
  v_dnc boolean := coalesce((p_data ->> 'dnc')::boolean, false);
  can_assign boolean;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if char_length(v_name) < 1 or char_length(v_name) > 60 then return jsonb_build_object('error', 'BAD_NAME'); end if;
  if v_kind not in ('interior', 'realty', 'mall', 'builder', 'franchise', 'etc') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  if v_phone <> '' and v_phone !~ '^0[0-9]{8,10}$' then return jsonb_build_object('error', 'BAD_PHONE'); end if;
  if v_status is not null and v_status not in ('new', 'contacted', 'interested', 'meeting', 'won', 'paused', 'refused') then return jsonb_build_object('error', 'BAD_STATUS'); end if;
  begin v_next := nullif(p_data ->> 'next_at', '')::date; exception when others then return jsonb_build_object('error', 'BAD_DATE'); end;

  if tid is null then
    -- 새로 만들 때: 영업 권한이 있는 첫 소속에 넣는다(사장님은 다다철거 본점)
    if public._org_root(a) then v_company := 'dada'; v_branch := 'dada-main';
    else
      select mb.company_id, mb.branch_id into m from public.org_members mb join public.org_roles r on r.id = mb.role_id
       where mb.person_id = a and mb.status = 'active' and r.perms ? 'sales.edit' limit 1;
      if not found then return jsonb_build_object('error', 'NO_PERM'); end if;
      v_company := m.company_id; v_branch := m.branch_id;
    end if;
    can_assign := public._org_rank_at(a, 'sales.edit', v_company, v_branch, null) >= 2;
    v_owner := case when can_assign then nullif(p_data ->> 'owner', '') else a end;
    if v_owner is not null and not public._org_root(v_owner)
       and not exists(select 1 from public.org_members where person_id = v_owner and company_id = v_company and status = 'active') then
      return jsonb_build_object('error', 'BAD_OWNER');
    end if;
    if not public._org_can(a, 'sales.edit', v_company, v_branch, null, coalesce(v_owner, a)) then return jsonb_build_object('error', 'NO_PERM'); end if;
    tid := public._pid('s');
    insert into public.sales_targets(id, company_id, branch_id, owner, name, kind, contact_name, phone, region, source, status, next_at, dnc, note, created_by)
    values (tid, v_company, v_branch, v_owner, v_name, v_kind, left(btrim(coalesce(p_data ->> 'contact_name', '')), 30), v_phone,
            left(btrim(coalesce(p_data ->> 'region', '')), 40), left(btrim(coalesce(p_data ->> 'source', '')), 40),
            coalesce(v_status, 'new'), coalesce(v_next, current_date), v_dnc, left(coalesce(p_data ->> 'note', ''), 1000), a);
    perform public._org_log(a, v_company, 'sales.add', 'sales', tid, jsonb_build_object('name', v_name, 'owner', v_owner));
    select * into t from public.sales_targets where id = tid;
    return jsonb_build_object('ok', true, 'id', tid, 'item', public._sales_mask(public._sales_json(t, a)));
  end if;

  select * into t from public.sales_targets where id = tid for update;
  if not found or not public._org_can(a, 'sales.view', t.company_id, t.branch_id, null, t.owner) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if not public._org_can(a, 'sales.edit', t.company_id, t.branch_id, null, t.owner) then return jsonb_build_object('error', 'NO_PERM'); end if;
  can_assign := public._org_rank_at(a, 'sales.edit', t.company_id, t.branch_id, null) >= 2;
  v_owner := t.owner;
  if p_data ? 'owner' and nullif(p_data ->> 'owner', '') is distinct from t.owner then
    if not can_assign then return jsonb_build_object('error', 'NO_PERM'); end if;
    v_owner := nullif(p_data ->> 'owner', '');
    if v_owner is not null and not public._org_root(v_owner)
       and not exists(select 1 from public.org_members where person_id = v_owner and company_id = t.company_id and status = 'active') then
      return jsonb_build_object('error', 'BAD_OWNER');
    end if;
    perform public._org_log(a, t.company_id, 'sales.assign', 'sales', t.id, jsonb_build_object('from', t.owner, 'to', v_owner));
  end if;
  -- 가려진 연락처로 덮어쓰지 않게: 연락처 권한이 없으면 이름·전화는 그대로 둔다
  update public.sales_targets set
    name = v_name, kind = v_kind, owner = v_owner,
    contact_name = case when public._org_can(a, 'cust.pii', t.company_id, t.branch_id, null, t.owner) and p_data ? 'contact_name' then left(btrim(p_data ->> 'contact_name'), 30) else contact_name end,
    phone = case when public._org_can(a, 'cust.pii', t.company_id, t.branch_id, null, t.owner) and p_data ? 'phone' then v_phone else phone end,
    region = case when p_data ? 'region' then left(btrim(p_data ->> 'region'), 40) else region end,
    source = case when p_data ? 'source' then left(btrim(p_data ->> 'source'), 40) else source end,
    status = coalesce(v_status, status),
    next_at = case when p_data ? 'next_at' then v_next else next_at end,
    dnc = case when p_data ? 'dnc' then v_dnc else dnc end,
    partner_id = case when p_data ? 'partner_id' then nullif(left(p_data ->> 'partner_id', 40), '') else partner_id end,
    note = case when p_data ? 'note' then left(p_data ->> 'note', 1000) else note end,
    updated_at = now()
  where id = t.id;
  if p_data ? 'dnc' and v_dnc and not t.dnc then perform public._org_log(a, t.company_id, 'sales.dnc', 'sales', t.id, '{}'); end if;
  select * into t from public.sales_targets where id = tid;
  return jsonb_build_object('ok', true, 'id', tid, 'item', public._sales_mask(public._sales_json(t, a)));
end $$;

-- 연락 기록 남기기: 결과에 따라 상태와 다음 연락일을 같이 바꾼다
create function public.oa_sales_touch(p_key text, p_actor text, p_id text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  t public.sales_targets;
  v_channel text := coalesce(nullif(p_data ->> 'channel', ''), 'call');
  v_result text := coalesce(nullif(p_data ->> 'result', ''), 'talked');
  v_next date;
  v_status text;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if v_channel not in ('call', 'sms', 'kakao', 'visit', 'email', 'etc') or v_result not in ('no_answer', 'talked', 'interested', 'meeting', 'refused', 'won', 'etc') then
    return jsonb_build_object('error', 'BAD_INPUT');
  end if;
  begin v_next := nullif(p_data ->> 'next_at', '')::date; exception when others then return jsonb_build_object('error', 'BAD_DATE'); end;
  select * into t from public.sales_targets where id = p_id for update;
  if not found or not public._org_can(a, 'sales.view', t.company_id, t.branch_id, null, t.owner) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if not public._org_can(a, 'sales.edit', t.company_id, t.branch_id, null, t.owner) then return jsonb_build_object('error', 'NO_PERM'); end if;
  if t.dnc and v_result <> 'refused' then return jsonb_build_object('error', 'DNC'); end if;
  insert into public.sales_touches(target_id, by_person, channel, result, memo, next_at)
  values (t.id, a, v_channel, v_result, left(coalesce(p_data ->> 'memo', ''), 1000), v_next);
  v_status := case v_result
    when 'no_answer' then case when t.status = 'new' then 'new' else t.status end
    when 'talked' then case when t.status in ('new') then 'contacted' else t.status end
    when 'interested' then 'interested' when 'meeting' then 'meeting' when 'won' then 'won' when 'refused' then 'refused'
    else t.status end;
  update public.sales_targets set status = v_status,
         next_at = case when v_result in ('refused', 'won') then null else v_next end,
         dnc = case when v_result = 'refused' and coalesce((p_data ->> 'dnc')::boolean, false) then true else dnc end,
         updated_at = now()
   where id = t.id;
  if v_result = 'refused' and coalesce((p_data ->> 'dnc')::boolean, false) and not t.dnc then
    perform public._org_log(a, t.company_id, 'sales.dnc', 'sales', t.id, '{}');
  end if;
  select * into t from public.sales_targets where id = p_id;
  return jsonb_build_object('ok', true, 'item', public._sales_mask(public._sales_json(t, a)));
end $$;

-- ── 요청하고 승인하기 ────────────────────────────────────────────────────
-- 요청: 그 일을 '하기' 권한이 있는 사람. 승인 권한이 있는 사람은 요청 없이 바로 하므로 요청할 필요가 없다.
create function public.oa_approval_request(p_key text, p_actor text, p_kind text, p_company text, p_target text, p_title text, p_amount numeric, p_payload jsonb, p_note text, p_branch text, p_owner text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); rid bigint;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if public._org_request_perm(p_kind) is null then return jsonb_build_object('error', 'BAD_KIND'); end if;
  if p_target is null or char_length(p_target) < 1 or char_length(p_target) > 80 then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  if p_amount is not null and (p_amount < 0 or p_amount > 10000000000) then return jsonb_build_object('error', 'BAD_AMOUNT'); end if;
  if not public._org_can(a, public._org_request_perm(p_kind), p_company, p_branch, null, p_owner) then return jsonb_build_object('error', 'NO_PERM'); end if;
  if exists(select 1 from public.org_approvals where kind = p_kind and target = p_target and status in ('pending', 'approved')) then
    return jsonb_build_object('error', 'ALREADY');
  end if;
  insert into public.org_approvals(company_id, kind, target, title, amount, payload, requested_by, note)
  values (p_company, p_kind, p_target, left(coalesce(p_title, ''), 120), p_amount, coalesce(p_payload, '{}'::jsonb), a, left(coalesce(p_note, ''), 300))
  returning id into rid;
  perform public._org_log(a, p_company, 'approval.request', 'approval', rid::text, jsonb_build_object('kind', p_kind, 'title', p_title, 'amount', p_amount));
  return jsonb_build_object('ok', true, 'id', rid);
end $$;

create function public.oa_approval_list(p_key text, p_actor text, p_filter jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  a text := coalesce(p_actor, (select id from public.org_people where is_root));
  f_kind text := nullif(p_filter ->> 'kind', '');
  f_target text := nullif(p_filter ->> 'target', '');
  f_open boolean := coalesce((p_filter ->> 'open')::boolean, false);
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return jsonb_build_object('ok', true, 'items', coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'company', x.company_id, 'kind', x.kind, 'target', x.target, 'title', x.title, 'amount', x.amount,
             'payload', x.payload, 'note', x.note, 'status', x.status, 'requestedAt', x.requested_at, 'requestedBy', x.requested_by, 'requester', rp.name,
             'decidedAt', x.decided_at, 'decider', dp.name, 'decisionNote', x.decision_note, 'doneAt', x.done_at,
             'canDecide', x.status = 'pending' and x.requested_by <> a and public._org_rank_at(a, public._org_approve_perm(x.kind), x.company_id, null, null) >= 4,
             'mine', x.requested_by = a) order by (x.status = 'pending') desc, x.requested_at desc)
      from public.org_approvals x
      left join public.org_people rp on rp.id = x.requested_by
      left join public.org_people dp on dp.id = x.decided_by
     where (x.requested_by = a or public._org_rank_at(a, public._org_approve_perm(x.kind), x.company_id, null, null) >= 4)
       and (f_kind is null or x.kind = f_kind) and (f_target is null or x.target = f_target)
       and (not f_open or x.status in ('pending', 'approved'))
     limit 200), '[]'::jsonb),
    'canApprove', jsonb_build_object('pay', public._org_rank_at(a, 'pay.approve', 'dada', null, null) >= 4,
                                     'lead.delete', public._org_rank_at(a, 'inq.approve', 'dada', null, null) >= 4));
end $$;

-- 승인·거절·취소. 승인은 회사 전체 범위의 승인 권한이 있고, 자기 요청이 아닐 때만.
create function public.oa_approval_decide(p_key text, p_actor text, p_id bigint, p_decision text, p_note text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); x public.org_approvals;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into x from public.org_approvals where id = p_id for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_decision = 'cancel' then
    if x.requested_by <> a then return jsonb_build_object('error', 'NO_PERM'); end if;
    if x.status <> 'pending' then return jsonb_build_object('error', 'NOT_PENDING'); end if;
    update public.org_approvals set status = 'cancelled', decided_by = a, decided_at = now() where id = x.id;
  elsif p_decision in ('approve', 'reject') then
    if x.status <> 'pending' then return jsonb_build_object('error', 'NOT_PENDING'); end if;
    if x.requested_by = a then return jsonb_build_object('error', 'OWN_REQUEST'); end if;
    if public._org_rank_at(a, public._org_approve_perm(x.kind), x.company_id, null, null) < 4 then return jsonb_build_object('error', 'NO_PERM'); end if;
    update public.org_approvals set status = case when p_decision = 'approve' then 'approved' else 'rejected' end,
           decided_by = a, decided_at = now(), decision_note = left(coalesce(p_note, ''), 300) where id = x.id;
  else
    return jsonb_build_object('error', 'BAD_INPUT');
  end if;
  perform public._org_log(a, x.company_id, 'approval.' || p_decision, 'approval', x.id::text, jsonb_build_object('kind', x.kind, 'title', x.title, 'note', left(coalesce(p_note, ''), 300)));
  return jsonb_build_object('ok', true, 'kind', x.kind, 'target', x.target, 'payload', x.payload, 'requestedBy', x.requested_by);
end $$;

-- 승인된 일을 실제로 했을 때(홈페이지 서버가 일을 끝낸 뒤 부른다)
create function public.oa_approval_done(p_key text, p_actor text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); x public.org_approvals;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into x from public.org_approvals where id = p_id for update;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if x.status <> 'approved' then return jsonb_build_object('error', 'NOT_APPROVED'); end if;
  update public.org_approvals set status = 'done', done_by = a, done_at = now() where id = x.id;
  perform public._org_log(a, x.company_id, 'approval.done', 'approval', x.id::text, jsonb_build_object('kind', x.kind, 'title', x.title));
  return jsonb_build_object('ok', true);
end $$;

-- 알림 보낼 사람 찾기: 활동 중인 직원과 그 소속·역할 권한(홈페이지 서버가 알림 대상을 고른다)
create function public.oa_people_perms(p_key text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return jsonb_build_object('ok', true, 'people', coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name,
             'm', coalesce((select jsonb_agg(jsonb_build_object('c', m.company_id, 'b', m.branch_id, 't', m.team_id, 'r', m.role_id))
                              from public.org_members m join public.org_companies c on c.id = m.company_id and c.status = 'active'
                             where m.person_id = p.id and m.status = 'active'), '[]'::jsonb),
             'r', coalesce((select jsonb_object_agg(r.id, r.perms) from public.org_roles r
                             where r.status = 'active' and r.id in (select role_id from public.org_members where person_id = p.id and status = 'active')), '{}'::jsonb)))
      from public.org_people p where p.status = 'active' and not p.is_root), '[]'::jsonb));
end $$;

revoke execute on function public._org_approve_perm(text), public._org_request_perm(text), public._sales_json(public.sales_targets, text), public._sales_mask(jsonb)
  from public, anon, authenticated;
revoke execute on function public.oa_sales_list(text, text, jsonb), public.oa_sales_get(text, text, text), public.oa_sales_save(text, text, jsonb),
  public.oa_sales_touch(text, text, text, jsonb),
  public.oa_approval_request(text, text, text, text, text, text, numeric, jsonb, text, text, text), public.oa_approval_list(text, text, jsonb),
  public.oa_approval_decide(text, text, bigint, text, text), public.oa_approval_done(text, text, bigint), public.oa_people_perms(text) from public;
grant execute on function public.oa_sales_list(text, text, jsonb), public.oa_sales_get(text, text, text), public.oa_sales_save(text, text, jsonb),
  public.oa_sales_touch(text, text, text, jsonb),
  public.oa_approval_request(text, text, text, text, text, text, numeric, jsonb, text, text, text), public.oa_approval_list(text, text, jsonb),
  public.oa_approval_decide(text, text, bigint, text, text), public.oa_approval_done(text, text, bigint), public.oa_people_perms(text) to anon;
