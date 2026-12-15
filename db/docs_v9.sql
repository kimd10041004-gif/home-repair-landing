-- docs_v9: 계약서 앱의 '현장 진입 정보'와 '고객 진행 상황' 카드를 새 관리 화면 계약서에 옮기기 위한 서버 부분.
-- 계약서 앱 op_acc_*·op_prog_*와 같은 표(site_access, progress_links, progress_posts)를 같은 규칙으로 쓴다:
--   대표·실장·담당 팀장(내 이름이 작업자에 든 계약만). 진입 정보는 암호화 그대로, 볼 때마다 열람 기록을 남긴다.
--   완료확인서를 저장하면 진입 정보가 지워지는 장치(contracts_acc_wipe)는 그대로.
-- 1) oa_doc_acc(op: state | new | view | delete)
-- 3) oa_doc_file(op: list | get | begin | chunk | finish | delete): 계약서 '서류·사진'(op_doc_*와 같은 표·같은 암호화, 512KB 조각).
--    대표·실장만(계약서 앱과 같음). 지우기는 되돌릴 수 없어 기록을 남긴다.
-- 2) oa_doc_prog(op: get | link | revoke | post | delete). 소식 사진은 계약서 앱 현장 기록 사진만 고를 수 있어(_prog_photos),
--    여기서 고친 소식은 원래 고른 사진을 그대로 둔다.

create or replace function public.oa_doc_acc(p_key text, p_actor text, p_cid text, p_op text, p_arg jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); w jsonb := public._doc_who(a);
  c public.contracts; x public.site_access; tok text; e text; pa timestamptz; who text;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if coalesce(w->>'role', '') not in ('owner', 'manager', 'leader') then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into c from public.contracts where id = p_cid;
  if not found or not public._mine(w, c.data) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  who := case when w->>'role' = 'owner' then '사장님' else coalesce(w->>'name', '') end;
  perform public._acc_purge();
  select * into x from public.site_access where contract_id = p_cid order by created_at desc limit 1;
  if p_op = 'state' then
    return jsonb_build_object('ok', true, 'data', case when x.token is null then null else jsonb_build_object('status', x.status, 'by', x."by",
      'created', public._ms(x.created_at), 'filled', public._ms(x.filled_at), 'purge', public._ms(x.purge_at), 'deleted', public._ms(x.deleted_at),
      'reason', x.del_reason, 'views', x.views, 'link', case when x.status = 'pending' then 'https://sign.bandeutjipsuri.co.kr/a/?t=' || x.token end) end);
  elsif p_op = 'new' then
    -- op_acc_new와 같음: 끝난 현장은 안 됨, 이전 것은 지우고 새 링크, 자동 삭제는 공사 끝난 날 + 3일(2~60일 사이)
    if c.status not in ('signed', 'request') then return jsonb_build_object('error', 'NOT_SIGNED'); end if;
    if jsonb_typeof(c.data->'done') = 'object' then return jsonb_build_object('error', 'DONE'); end if;
    perform public._acc_wipe(p_cid, null, 'replaced');
    e := coalesce(nullif(c.data#>>'{sched,end}', ''), nullif(c.data#>>'{work,end}', ''), nullif(c.data#>>'{sched,start}', ''), nullif(c.data#>>'{work,start}', ''));
    pa := case when e ~ '^\d{4}-\d{2}-\d{2}$' then (e::date + 3)::timestamp at time zone 'Asia/Seoul' else now() + interval '30 days' end;
    pa := least(greatest(pa, now() + interval '2 days'), now() + interval '60 days');
    tok := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
    insert into public.site_access(token, contract_id, purge_at, by) values (tok, p_cid, pa, who);
    perform public._org_log(a, 'dada', 'contract.acc_new', 'contract', p_cid, jsonb_build_object('no', c.data->'no'));
    return jsonb_build_object('ok', true, 'link', 'https://sign.bandeutjipsuri.co.kr/a/?t=' || tok, 'purge', public._ms(pa));
  elsif p_op = 'view' then
    if x.token is null then return jsonb_build_object('error', 'EMPTY'); end if;
    if x.status = 'pending' then return jsonb_build_object('error', 'EMPTY'); end if;
    if x.status <> 'filled' or x.enc is null then return jsonb_build_object('error', 'DELETED'); end if;
    update public.site_access set views = views || jsonb_build_array(jsonb_build_object('by', who, 'at', (extract(epoch from now()) * 1000)::bigint)) where token = x.token;
    perform public._org_log(a, 'dada', 'contract.acc_view', 'contract', p_cid, jsonb_build_object('no', c.data->'no'));
    return jsonb_build_object('ok', true, 'data', extensions.pgp_sym_decrypt(x.enc, public._acc_key())::jsonb);
  elsif p_op = 'delete' then
    if x.token is null then return jsonb_build_object('ok', true); end if;
    perform public._acc_wipe(null, x.token, 'manual');
    perform public._org_log(a, 'dada', 'contract.acc_delete', 'contract', p_cid, jsonb_build_object('no', c.data->'no'));
    return jsonb_build_object('ok', true);
  end if;
  return jsonb_build_object('error', 'BAD_INPUT');
end $$;

create or replace function public.oa_doc_prog(p_key text, p_actor text, p_cid text, p_op text, p_arg jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); w jsonb := public._doc_who(a);
  c public.contracts; l public.progress_links; tok text; old public.progress_posts; pid text; body text; who text; ph jsonb;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if coalesce(w->>'role', '') not in ('owner', 'manager', 'leader') then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into c from public.contracts where id = p_cid;
  if not found or not public._mine(w, c.data) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_op = 'get' then
    select * into l from public.progress_links where contract_id = p_cid and revoked_at is null order by created_at desc limit 1;
    return jsonb_build_object('ok', true, 'data', jsonb_build_object(
      'link', case when l.token is null then null else jsonb_build_object('url', 'https://sign.bandeutjipsuri.co.kr/p/?t=' || l.token, 'views', l.views, 'lastView', public._ms(l.last_view), 'created', public._ms(l.created_at)) end,
      'posts', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'day', p.day, 'body', p.body, 'photos', jsonb_array_length(p.photos), 'by', p.by, 'at', public._ms(p.updated_at)) order by p.day desc, p.created_at desc)
        from public.progress_posts p where p.contract_id = p_cid and p.deleted_at is null), '[]'::jsonb)));
  end if;
  if coalesce(c.status, '') <> 'signed' then return jsonb_build_object('error', 'NOT_SIGNED'); end if;
  if p_op = 'link' then
    if coalesce((p_arg->>'new')::boolean, false) then update public.progress_links set revoked_at = now() where contract_id = p_cid and revoked_at is null; end if;
    select token into tok from public.progress_links where contract_id = p_cid and revoked_at is null order by created_at desc limit 1;
    if tok is null then
      tok := translate(encode(extensions.gen_random_bytes(18), 'base64'), '+/', '-_');
      insert into public.progress_links(token, contract_id, by) values (tok, p_cid, case when w->>'role' = 'owner' then '사장님' else coalesce(w->>'name', '') end);
    end if;
    return jsonb_build_object('ok', true, 'url', 'https://sign.bandeutjipsuri.co.kr/p/?t=' || tok);
  elsif p_op = 'revoke' then
    update public.progress_links set revoked_at = now() where contract_id = p_cid and revoked_at is null;
    perform public._org_log(a, 'dada', 'contract.prog_revoke', 'contract', p_cid, jsonb_build_object('no', c.data->'no'));
    return jsonb_build_object('ok', true);
  elsif p_op = 'post' then
    pid := coalesce(nullif(p_arg->>'id', ''), 'pa' || public._doc_b36((extract(epoch from now()) * 1000)::bigint) || public._doc_rand(4));
    body := btrim(coalesce(p_arg->>'body', ''));
    if pid !~ '^[A-Za-z0-9_-]{4,48}$' or coalesce(p_arg->>'day', '') !~ '^\d{4}-\d{2}-\d{2}$' or char_length(body) > 1000 then return jsonb_build_object('error', 'BAD_INPUT'); end if;
    select * into old from public.progress_posts where id = pid;
    if found and old.contract_id <> p_cid then return jsonb_build_object('error', 'BAD_INPUT'); end if;
    ph := coalesce(old.photos, '[]'::jsonb);   -- 고른 사진은 그대로(사진 고르기는 계약서 앱 현장 기록에서)
    if body = '' and jsonb_array_length(ph) = 0 then return jsonb_build_object('error', 'EMPTY'); end if;
    who := case when w->>'role' = 'owner' then '대표' when w->>'role' = 'manager' then coalesce(w->>'name', '') || ' 실장' else coalesce(w->>'name', '') || ' 팀장' end;
    insert into public.progress_posts(id, contract_id, day, body, photos, by) values (pid, p_cid, (p_arg->>'day')::date, body, ph, who)
      on conflict (id) do update set day = excluded.day, body = excluded.body, by = excluded.by, updated_at = now(), deleted_at = null;
    return jsonb_build_object('ok', true, 'id', pid);
  elsif p_op = 'delete' then
    update public.progress_posts set deleted_at = now() where id = p_arg->>'id' and contract_id = p_cid;
    return jsonb_build_object('ok', true);
  end if;
  return jsonb_build_object('error', 'BAD_INPUT');
end $$;

create or replace function public.oa_doc_file(p_key text, p_actor text, p_cid text, p_op text, p_arg jsonb default '{}'::jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public, extensions as $$
declare a text := coalesce(p_actor, (select id from public.org_people where is_root)); w jsonb := public._doc_who(a);
  c public.contracts; d public.docs; v bytea; vid text; vn int; vsize int; vidx int;
begin
  if not public._pa_ok(p_key) then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  if coalesce(w->>'role', '') not in ('owner', 'manager') then return jsonb_build_object('error', 'FORBIDDEN'); end if;
  select * into c from public.contracts where id = p_cid;
  if not found or not public._mine(w, c.data) then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_op = 'list' then
    return jsonb_build_object('ok', true, 'data', coalesce((select jsonb_agg(public._doc_meta(x) order by x.created) from public.docs x where x.ot = 'c' and x.oid = p_cid and x.done), '[]'::jsonb));
  elsif p_op = 'begin' then
    vn := (p_arg->>'n')::int; vsize := (p_arg->>'size')::int;
    if coalesce(p_arg->>'kind', '') not in ('철거 전 내부','철거 전 외부','철거 후 내부','철거 후 외부','현장사진','폐기물 서류','세금계산서·영수증','고객 서류','기타')
       or length(coalesce(p_arg->>'name', '')) not between 1 and 80 or coalesce(p_arg->>'mime', '') not in ('image/jpeg','image/png','image/webp','application/pdf')
       or vsize is null or vsize < 1 or vsize > 10485760 or vn is null or vn < 1 or vn > 21 then return jsonb_build_object('error', 'BAD_INPUT'); end if;
    delete from public.docs where done = false and created < now() - interval '1 day';
    if (select count(*) from public.docs) >= 5000 then return jsonb_build_object('error', 'TOO_MANY'); end if;
    insert into public.docs(ot, oid, kind, name, mime, size, n) values ('c', p_cid, p_arg->>'kind', p_arg->>'name', p_arg->>'mime', vsize, vn) returning id into vid;
    return jsonb_build_object('ok', true, 'id', vid);
  end if;
  select * into d from public.docs where id = p_arg->>'id' and ot = 'c' and oid = p_cid;
  if not found then return jsonb_build_object('error', 'NOT_FOUND'); end if;
  if p_op = 'get' then
    vidx := (p_arg->>'idx')::int;
    select x.data into v from public.doc_chunks x where x.doc_id = d.id and x.idx = vidx and d.done;
    if v is null then return jsonb_build_object('error', 'NOT_FOUND'); end if;
    return jsonb_build_object('ok', true, 'data', translate(encode(extensions.pgp_sym_decrypt_bytea(v, public._staff_key()), 'base64'), E'\n', ''), 'mime', d.mime, 'n', d.n);
  elsif p_op = 'chunk' then
    vidx := (p_arg->>'idx')::int;
    if d.done or vidx is null or vidx < 0 or vidx >= d.n or p_arg->>'b64' is null or length(p_arg->>'b64') > 800000 then return jsonb_build_object('error', 'BAD_INPUT'); end if;
    insert into public.doc_chunks(doc_id, idx, data) values (d.id, vidx, extensions.pgp_sym_encrypt_bytea(decode(p_arg->>'b64', 'base64'), public._staff_key()))
      on conflict (doc_id, idx) do update set data = excluded.data;
    return jsonb_build_object('ok', true);
  elsif p_op = 'finish' then
    if (select count(*) from public.doc_chunks where doc_id = d.id) <> d.n then return jsonb_build_object('error', 'INCOMPLETE'); end if;
    update public.docs set done = true where id = d.id returning * into d;
    perform public._org_log(a, 'dada', 'contract.file_add', 'contract', p_cid, jsonb_build_object('no', c.data->'no', 'kind', d.kind, 'size', d.size));
    return jsonb_build_object('ok', true, 'data', public._doc_meta(d));
  elsif p_op = 'delete' then
    delete from public.docs where id = d.id;
    perform public._org_log(a, 'dada', 'contract.file_delete', 'contract', p_cid, jsonb_build_object('no', c.data->'no', 'kind', d.kind, 'name', d.name));
    return jsonb_build_object('ok', true);
  end if;
  return jsonb_build_object('error', 'BAD_INPUT');
end $$;

revoke all on function public.oa_doc_file(text, text, text, text, jsonb) from public;
grant execute on function public.oa_doc_file(text, text, text, text, jsonb) to anon, authenticated;
revoke all on function public.oa_doc_acc(text, text, text, text, jsonb) from public;
revoke all on function public.oa_doc_prog(text, text, text, text, jsonb) from public;
grant execute on function public.oa_doc_acc(text, text, text, text, jsonb) to anon, authenticated;
grant execute on function public.oa_doc_prog(text, text, text, text, jsonb) to anon, authenticated;
