-- 운영 DB의 op_ptn_* (2026-12-13 기준 정의 그대로). 되돌리기 파일에도 같은 내용을 쓴다.
CREATE OR REPLACE FUNCTION public.op_ptn_evidence(p_pass text, p_id text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare w jsonb := public._role(p_pass, array[]::text[]);
begin
  if w ? 'err' then return jsonb_build_object('error', w->>'err'); end if;
  if w->>'role' <> 'owner' then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if not exists (select 1 from public.ptn_partners where id = p_id) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  return jsonb_build_object('ok', true,
    'partner', (select to_jsonb(p) from public.ptn_partners p where id = p_id),
    'joins', coalesce((select jsonb_agg(to_jsonb(j) - 'token' || jsonb_build_object('token8', left(j.token, 8), 'idv', j.idv - 'id') order by j.created_at desc) from public.ptn_joins j where j.partner_id = p_id), '[]'::jsonb),
    'statements', coalesce((select jsonb_agg(jsonb_build_object('token', s.token, 'month', s.month, 'status', s.status, 'hash', s.hash, 'due_at', s.due_at, 'answered_at', s.answered_at,
        'answer', s.answer - 'sig', 'totals', s.snapshot->'totals', 'deemed', s.status = 'sent' and s.due_at < now()) order by s.month desc) from public.ptn_statements s where s.partner_id = p_id and s.status <> 'void'), '[]'::jsonb),
    'log', coalesce((select jsonb_agg(jsonb_build_object('at', l.at, 'ev', l.ev, 'detail', l.detail - 'before') order by l.id) from public.ptn_log l where l.ref = p_id), '[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION public.op_ptn_invite(p_pass text, p_id text, p_req jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare w jsonb := public._role(p_pass, array[]::text[]); p public.ptn_partners; t text; s jsonb;
begin
  if w ? 'err' then return jsonb_build_object('error', w->>'err'); end if;
  if w->>'role' <> 'owner' then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into p from public.ptn_partners where id = p_id;
  if not found or p.status = 'stopped' then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  /* 실제 업체는 사업자 조회·본인인증을 끌 수 없다. 시험 업체만 끌 수 있음 */
  if not p.is_test then p_req := '{}'::jsonb; end if;
  /* 본인인증이 아직 테스트 채널이면 실제 업체 가입 링크를 만들지 않는다 (증거 효력 약함) */
  if not p.is_test and not public._ptn_idv_live() then return jsonb_build_object('error', 'IDV_TEST_MODE'); end if;
  update public.ptn_joins set status = 'void' where partner_id = p_id and status = 'pending';
  t := public._ptn_tok();
  s := public._ptn_snapshot(p, p_req);
  insert into public.ptn_joins(token, partner_id, snapshot, snap_hash, is_test) values (t, p_id, s, public._ptn_hash(s), p.is_test);
  perform public._ptn_log(p_id, 'join.invite', jsonb_build_object('token8', left(t, 8), 'snap_hash', public._ptn_hash(s)));
  return jsonb_build_object('ok', true, 'token', t);
end $function$;

CREATE OR REPLACE FUNCTION public.op_ptn_list(p_pass text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare w jsonb := public._role(p_pass, array[]::text[]);
begin
  if w ? 'err' then return jsonb_build_object('error', w->>'err'); end if;
  if w->>'role' <> 'owner' then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  return jsonb_build_object('ok', true,
    'data', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'kind', p.kind, 'kindLabel', public._ptn_kind_label(p.kind), 'name', p.name, 'aliases', p.aliases,
       'bizno', p.bizno, 'rep', p.rep, 'phone', p.phone, 'email', p.email, 'settle', p.settle, 'status', p.status, 'joined_at', p.joined_at, 'test', p.is_test, 'memo', p.memo,
       'join', (select jsonb_build_object('token', j.token, 'status', j.status, 'signed_at', j.signed_at, 'expires_at', j.expires_at, 'views', j.views,
                 'idv', j.idv is not null, 'biz', j.bizchk->>'status') from public.ptn_joins j where j.partner_id = p.id and j.status <> 'void' order by j.created_at desc limit 1),
       'jobs', (select count(*) from public.events e where e.data ? 'job' and public._ptn_norm(e.data->'job'->>'co') = any(array(select public._ptn_norm(x) from unnest(array[p.name] || p.aliases) x))))
       order by p.is_test, p.kind, p.name) from public.ptn_partners p), '[]'::jsonb),
    'found', coalesce((select jsonb_agg(jsonb_build_object('co', co, 'jobs', n, 'amount', amt)) from (
        select e.data->'job'->>'co' co, count(*) n, sum(coalesce((e.data->'job'->>'amount')::numeric, 0)) amt from public.events e
        where e.data ? 'job' and coalesce(e.data->'job'->>'co', '') <> ''
          and not exists (select 1 from public.ptn_partners p where public._ptn_norm(e.data->'job'->>'co') = any(array(select public._ptn_norm(x) from unnest(array[p.name] || p.aliases) x)))
        group by 1) f), '[]'::jsonb),
    'kinds', jsonb_build_object('jobgiver', public._ptn_default_settle('jobgiver'), 'client', public._ptn_default_settle('client'), 'subcon', public._ptn_default_settle('subcon'), 'referrer', public._ptn_default_settle('referrer')));
end $function$;

CREATE OR REPLACE FUNCTION public.op_ptn_save(p_pass text, p_p jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare w jsonb := public._role(p_pass, array[]::text[]); v_id text; old public.ptn_partners; st jsonb; al text[];
begin
  if w ? 'err' then return jsonb_build_object('error', w->>'err'); end if;
  if w->>'role' <> 'owner' then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if jsonb_typeof(p_p) <> 'object' or pg_column_size(p_p) > 20000 then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  v_id := nullif(p_p->>'id', '');
  if v_id is not null then select * into old from public.ptn_partners where id = v_id; if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if; end if;
  if coalesce(p_p->>'kind', old.kind, '') not in ('jobgiver','client','subcon','referrer') then return jsonb_build_object('error', 'BAD_KIND'); end if;
  if char_length(btrim(coalesce(p_p->>'name', old.name, ''))) not between 1 and 60 then return jsonb_build_object('error', 'BAD_NAME'); end if;
  st := coalesce(p_p->'settle', old.settle, public._ptn_default_settle(coalesce(p_p->>'kind', old.kind)));
  if jsonb_typeof(st) <> 'object' then return jsonb_build_object('error', 'BAD_SETTLE'); end if;
  al := coalesce(array(select left(btrim(x), 60) from jsonb_array_elements_text(case when jsonb_typeof(p_p->'aliases') = 'array' then p_p->'aliases' end) x where btrim(x) <> ''), old.aliases, '{}');
  if p_p ? 'status' and p_p->>'status' not in ('invited','applied','review','active','stopped') then return jsonb_build_object('error', 'BAD_STATUS'); end if;
  if v_id is null then
    v_id := 'p' || substr(translate(public._ptn_tok(), '-_', 'xy'), 1, 11);
    insert into public.ptn_partners(id, kind, name, aliases, settle, status, is_test, memo, phone)
    values (v_id, p_p->>'kind', btrim(p_p->>'name'), al, st, coalesce(p_p->>'status', 'invited'), coalesce((p_p->>'test')::boolean, false), left(p_p->>'memo', 500), left(p_p->>'phone', 20));
    perform public._ptn_log(v_id, 'partner.create', jsonb_build_object('by', coalesce(w->>'login', 'owner'), 'kind', p_p->>'kind', 'settle', st));
  else
    update public.ptn_partners set kind = coalesce(p_p->>'kind', kind), name = btrim(coalesce(p_p->>'name', name)), aliases = al, settle = st,
      status = coalesce(p_p->>'status', status), memo = coalesce(left(p_p->>'memo', 500), memo), phone = coalesce(left(p_p->>'phone', 20), phone), updated_at = now() where id = v_id;
    perform public._ptn_log(v_id, 'partner.update', jsonb_build_object('by', coalesce(w->>'login', 'owner'), 'before', to_jsonb(old) - 'created_at', 'patch', p_p));
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $function$;

CREATE OR REPLACE FUNCTION public.op_ptn_stmt_make(p_pass text, p_id text, p_month text, p_lines jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
declare w jsonb := public._role(p_pass, array[]::text[]); p public.ptn_partners; j public.ptn_joins; lines jsonb; tot jsonb; s jsonb; t text; days int;
begin
  if w ? 'err' then return jsonb_build_object('error', w->>'err'); end if;
  if w->>'role' <> 'owner' then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then return jsonb_build_object('error', 'BAD_MONTH'); end if;
  select * into p from public.ptn_partners where id = p_id;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  select * into j from public.ptn_joins where partner_id = p_id and status = 'signed' order by signed_at desc limit 1;
  if not found then return jsonb_build_object('error', 'NOT_JOINED'); end if;
  if p.is_test and jsonb_typeof(p_lines) = 'array' then
    lines := (select coalesce(jsonb_agg(jsonb_build_object('eid', null, 'date', x->>'date', 'title', left(x->>'title', 80), 'amount', (x->>'amount')::numeric,
      'paid', coalesce((x->>'paid')::boolean, false), 'paidAt', x->>'paidAt')), '[]'::jsonb) from jsonb_array_elements(p_lines) x);
  else
    lines := (select coalesce(jsonb_agg(jsonb_build_object('eid', e.id, 'date', e.data->>'start', 'title', left(e.data->>'title', 80),
      'amount', coalesce((e.data->'job'->>'amount')::numeric, 0), 'vat', e.data->'job'->>'vat', 'rate', e.data->'job'->>'rate',
      'paid', coalesce((e.data->'job'->>'paid')::boolean, false), 'paidAt', e.data->'job'->>'paidAt', 'feePaid', coalesce((e.data->'job'->>'feePaid')::boolean, false)) order by e.data->>'start'), '[]'::jsonb)
      from public.events e where e.data ? 'job' and left(e.data->>'start', 7) = p_month
        and public._ptn_norm(e.data->'job'->>'co') = any(array(select public._ptn_norm(x) from unnest(array[p.name] || p.aliases) x)));
  end if;
  if jsonb_array_length(lines) = 0 then return jsonb_build_object('error', 'NO_LINES'); end if;
  tot := (select jsonb_build_object('count', count(*), 'amount', sum((x->>'amount')::numeric),
      'rate', coalesce((p.settle->>'rate')::numeric, 0), 'mode', p.settle->>'mode',
      'calc', round(sum((x->>'amount')::numeric) * coalesce((p.settle->>'rate')::numeric, 0) / 100),
      'paidAmount', sum(case when (x->>'paid')::boolean then (x->>'amount')::numeric else 0 end))
    from jsonb_array_elements(lines) x);
  days := greatest(3, least(30, coalesce((p.settle->>'objectDays')::int, 7)));
  s := jsonb_build_object('partner', jsonb_build_object('id', p.id, 'name', p.name, 'kind', p.kind, 'kindLabel', public._ptn_kind_label(p.kind), 'bizno', p.bizno, 'rep', p.rep),
    'month', p_month, 'lines', lines, 'totals', tot, 'settle', p.settle, 'objectDays', days,
    'join', jsonb_build_object('doc_hash', j.doc_hash, 'signed_at', j.signed_at, 'terms_ver', j.consents->>'terms_ver'), 'test', p.is_test,
    'issuer', jsonb_build_object('name', '다다워크', 'brand', '다다철거'), 'at', (extract(epoch from now()) * 1000)::bigint);
  update public.ptn_statements set status = 'void' where partner_id = p_id and month = p_month and status = 'sent';
  t := public._ptn_tok();
  insert into public.ptn_statements(token, partner_id, month, snapshot, hash, due_at, is_test) values (t, p_id, p_month, s, public._ptn_hash(s), now() + make_interval(days => days), p.is_test);
  perform public._ptn_log(p_id, 'stmt.make', jsonb_build_object('token8', left(t, 8), 'month', p_month, 'hash', public._ptn_hash(s), 'totals', tot));
  return jsonb_build_object('ok', true, 'token', t, 'totals', tot);
end $function$;
