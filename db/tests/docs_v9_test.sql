-- docs_v9 시험: 현장 진입 정보·고객 진행 상황 (bash db/tests/docs_run.sh)
\set ON_ERROR_STOP on
-- 로컬 시험 바탕(dt)에 없는 계약서 앱 도움 함수·기본값은 운영과 같은 모양으로(운영에는 이미 있음)
alter table public.site_access alter column status set default 'pending', alter column views set default '[]'::jsonb, alter column n_submit set default 0;
create table if not exists public.doc_chunks (doc_id text not null references public.docs(id) on delete cascade, idx int not null, data bytea not null, primary key (doc_id, idx));
alter table public.docs alter column id set default replace(gen_random_uuid()::text, '-', ''), alter column done set default false, alter column created set default now();
do $$ begin
  if to_regprocedure('public._acc_key()') is null then
    execute $f$create function public._acc_key() returns text language sql as 'select ''local-test-key''::text'$f$; end if;
  if to_regprocedure('public._acc_purge()') is null then
    execute $f$create function public._acc_purge() returns int language plpgsql as 'declare k int; begin update public.site_access set enc = null, status = ''deleted'', deleted_at = now(), del_reason = ''expired'' where status <> ''deleted'' and purge_at < now(); get diagnostics k = row_count; return k; end'$f$; end if;
  if to_regprocedure('public._acc_wipe(text,text,text)') is null then
    execute $f$create function public._acc_wipe(p_where_cid text, p_token text, p_reason text) returns int language plpgsql as 'declare k int; begin update public.site_access set enc = null, status = ''deleted'', deleted_at = now(), del_reason = p_reason where status <> ''deleted'' and ((p_token is not null and token = p_token) or (p_where_cid is not null and contract_id = p_where_cid)); get diagnostics k = row_count; return k; end'$f$; end if;
  if to_regprocedure('public._staff_key()') is null then
    execute $f$create function public._staff_key() returns text language sql as 'select ''local-staff-key''::text'$f$; end if;
  if to_regprocedure('public._doc_meta(public.docs)') is null then
    execute $f$create function public._doc_meta(d public.docs) returns jsonb language sql as 'select jsonb_build_object(''id'', d.id, ''kind'', d.kind, ''name'', d.name, ''mime'', d.mime, ''size'', d.size, ''n'', d.n)'$f$; end if;
  delete from public.contracts where id in ('zv9s', 'zv9d');
  insert into public.contracts(id, status, data) values ('zv9s', 'signed', '{"id":"zv9s","no":"V9S","status":"signed","staff":["이팀장"],"work":{"start":"2026-12-20","end":"2026-12-21"}}');
  insert into public.contracts(id, status, data) values ('zv9d', 'draft', '{"id":"zv9d","no":"V9D","status":"draft"}');
end $$;
do $$
declare k text := repeat('k', 40); j jsonb; tok text; lee text; han text; pid text;
begin
  select id into lee from public.org_people where login = 'lee';
  select id into han from public.org_people where login = 'han';
  -- 진입 정보
  assert public.oa_doc_acc(k, null, 'zv9s', 'state')->'data' = 'null', 'no acc yet';
  assert public.oa_doc_acc(k, null, 'zv9d', 'new')->>'error' = 'NOT_SIGNED', 'draft acc';
  j := public.oa_doc_acc(k, null, 'zv9s', 'new');
  assert j->>'link' ~ '^https://sign\.bandeutjipsuri\.co\.kr/a/\?t=[A-Za-z0-9_-]{24}$', 'acc link ' || j::text;
  tok := substring(j->>'link' from 't=(.*)$');
  assert (select purge_at::date from public.site_access where token = tok) = date '2026-12-24' or (select purge_at from public.site_access where token = tok) > now(), 'purge';
  assert public.oa_doc_acc(k, null, 'zv9s', 'view')->>'error' = 'EMPTY', 'not filled';
  -- 손님이 입력(계약서 앱 손님 화면이 하는 일)
  update public.site_access set status = 'filled', filled_at = now(), enc = extensions.pgp_sym_encrypt('{"gate":"1234*","door":"5678"}', public._acc_key()) where token = tok;
  j := public.oa_doc_acc(k, lee, 'zv9s', 'view');
  assert j->'data'->>'gate' = '1234*', 'view ' || j::text;
  assert jsonb_array_length((select views from public.site_access where token = tok)) = 1 and (select views->0->>'by' from public.site_access where token = tok) = '이팀장', 'view logged';
  assert public.oa_doc_acc(k, han, 'zv9s', 'view')->>'error' = 'NOT_FOUND', 'other leader';
  j := public.oa_doc_acc(k, null, 'zv9s', 'state');
  assert j->'data'->>'status' = 'filled' and j->'data'->'link' = 'null', 'state filled hides link ' || j::text;
  assert public.oa_doc_acc(k, null, 'zv9s', 'delete')->>'ok' = 'true', 'delete';
  assert (select status from public.site_access where token = tok) = 'deleted' and (select enc from public.site_access where token = tok) is null, 'wiped';
  assert public.oa_doc_acc(k, null, 'zv9s', 'view')->>'error' = 'DELETED', 'deleted view';
  update public.contracts set data = data || '{"done":{"date":"2026-12-21"}}' where id = 'zv9s';
  assert public.oa_doc_acc(k, null, 'zv9s', 'new')->>'error' = 'DONE', 'done no new';
  update public.contracts set data = data - 'done' where id = 'zv9s';
  raise notice 'PASS 현장 진입 정보(링크·열람 기록·삭제·끝난 현장)';
  -- 진행 상황
  assert public.oa_doc_prog(k, null, 'zv9d', 'link')->>'error' = 'NOT_SIGNED', 'draft prog';
  j := public.oa_doc_prog(k, null, 'zv9s', 'link');
  assert j->>'url' ~ '^https://sign\.bandeutjipsuri\.co\.kr/p/\?t=', 'prog link ' || j::text;
  assert public.oa_doc_prog(k, null, 'zv9s', 'link')->>'url' = j->>'url', 'same link';
  assert public.oa_doc_prog(k, null, 'zv9s', 'post', '{"day":"2026-12-20","body":""}')->>'error' = 'EMPTY', 'empty post';
  j := public.oa_doc_prog(k, lee, 'zv9s', 'post', '{"day":"2026-12-20","body":"오늘 거실 철거를 마쳤습니다."}');
  pid := j->>'id'; assert pid is not null, 'post ' || j::text;
  assert (select by from public.progress_posts where id = pid) = '이팀장 팀장', 'by';
  update public.progress_posts set photos = '[{"fid":"f1","mime":"image/jpeg"}]' where id = pid;
  j := public.oa_doc_prog(k, null, 'zv9s', 'post', jsonb_build_object('id', pid, 'day', '2026-12-21', 'body', '고침'));
  assert (select body from public.progress_posts where id = pid) = '고침' and (select jsonb_array_length(photos) from public.progress_posts where id = pid) = 1, 'edit keeps photos';
  j := public.oa_doc_prog(k, null, 'zv9s', 'get');
  assert jsonb_array_length(j->'data'->'posts') = 1 and (j->'data'->'posts'->0->>'photos')::int = 1 and j->'data'->'link'->>'url' is not null, 'get ' || j::text;
  assert public.oa_doc_prog(k, null, 'zv9s', 'delete', jsonb_build_object('id', pid))->>'ok' = 'true', 'del';
  assert jsonb_array_length(public.oa_doc_prog(k, null, 'zv9s', 'get')->'data'->'posts') = 0, 'deleted';
  assert public.oa_doc_prog(k, null, 'zv9s', 'revoke')->>'ok' = 'true', 'revoke';
  assert public.oa_doc_prog(k, null, 'zv9s', 'get')->'data'->'link' = 'null', 'revoked';
  assert public.oa_doc_prog(k, han, 'zv9s', 'get')->>'error' = 'NOT_FOUND', 'other leader prog';
  raise notice 'PASS 고객 진행 상황(링크·소식 쓰기·고치기·내리기·링크 끄기)';
  -- 서류·사진
  j := public.oa_doc_file(k, null, 'zv9s', 'begin', '{"kind":"현장사진","name":"a.jpg","mime":"image/jpeg","size":6,"n":2}');
  pid := j->>'id'; assert pid is not null, 'begin ' || j::text;
  assert public.oa_doc_file(k, null, 'zv9s', 'begin', '{"kind":"신분증","name":"a.jpg","mime":"image/jpeg","size":6,"n":1}')->>'error' = 'BAD_INPUT', 'id kind not for contract';
  assert public.oa_doc_file(k, lee, 'zv9s', 'list')->>'error' = 'FORBIDDEN', 'leader no files';
  assert public.oa_doc_file(k, null, 'zv9s', 'chunk', jsonb_build_object('id', pid, 'idx', 0, 'b64', encode('abc'::bytea, 'base64')))->>'ok' = 'true', 'chunk0';
  assert public.oa_doc_file(k, null, 'zv9s', 'finish', jsonb_build_object('id', pid))->>'error' = 'INCOMPLETE', 'incomplete';
  assert public.oa_doc_file(k, null, 'zv9s', 'chunk', jsonb_build_object('id', pid, 'idx', 1, 'b64', encode('def'::bytea, 'base64')))->>'ok' = 'true', 'chunk1';
  assert public.oa_doc_file(k, null, 'zv9s', 'finish', jsonb_build_object('id', pid))->>'ok' = 'true', 'finish';
  assert public.oa_doc_file(k, null, 'zv9s', 'chunk', jsonb_build_object('id', pid, 'idx', 1, 'b64', 'AA=='))->>'error' = 'BAD_INPUT', 'no chunk after done';
  assert jsonb_array_length(public.oa_doc_file(k, null, 'zv9s', 'list')->'data') = 1, 'list';
  assert decode(public.oa_doc_file(k, null, 'zv9s', 'get', jsonb_build_object('id', pid, 'idx', 1))->>'data', 'base64') = 'def'::bytea, 'get round trip';
  assert public.oa_doc_file(k, null, 'zv9d', 'get', jsonb_build_object('id', pid, 'idx', 0))->>'error' = 'NOT_FOUND', 'other contract';
  assert public.oa_doc_file(k, null, 'zv9s', 'delete', jsonb_build_object('id', pid))->>'ok' = 'true', 'delete';
  assert not exists(select 1 from public.doc_chunks where doc_id = pid) and exists(select 1 from public.org_log where action = 'contract.file_delete'), 'deleted+log';
  raise notice 'PASS 서류·사진(올리기 조각·보기·지우기, 대표·실장만)';
end $$;
