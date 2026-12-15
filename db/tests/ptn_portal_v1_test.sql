-- 업체 화면 진행 보기(ptn_portal_v1) 시험: 자기 업체 현장만, 직원은 이름만, 다른 업체 계약서는 빼기(로컬 시험 DB 전용)
\set ON_ERROR_STOP on
create function pg_temp.k() returns text language sql as $$ select repeat('k', 40) $$;
do $$ declare r jsonb; pid text; it jsonb; begin
  insert into public.ptn_partners(id, kind, name, status, is_test, settle) values
    ('pV50001', 'jobgiver', '다섯째 인테리어', 'active', false, '{}'),
    ('pV50002', 'client', '다섯째 상가관리', 'active', false, '{}') on conflict do nothing;
  insert into public.partner_jobs(id, org_id, status, data) values
    ('jV5000001a', 'pV50001', 'requested', '{"title":"A현장","addr":"예시구 A동"}'),
    ('jV5000002b', 'pV50001', 'requested', '{"title":"B현장","addr":"예시구 B동"}'),
    ('jV5000003c', 'pV50002', 'requested', '{"title":"남의 현장","addr":"예시구 C동"}') on conflict do nothing;
  insert into public.contracts(id, status, data, updated_at) values
    ('cV5sign01', 'signed', '{"no":"DD-V5-01","signedAt":1765843200000,"work":{"start":"2026-12-22","end":"2026-12-24"},"client":{"name":"손님","phone":"010-0000-0000"},"items":[{"qty":"1","price":"990000"}]}', now()),
    ('cV5other1', 'signed', '{"no":"DD-V5-02","work":{"start":"2026-12-23"}}', now()),
    ('cV5void01', 'void', '{"no":"DD-V5-03"}', now()) on conflict do nothing;
  insert into public.ptn_doc_jobs(contract_id, partner_id) values ('cV5other1', 'pV50002') on conflict do nothing;
  r := public.oa_person_save(pg_temp.k(), null, jsonb_build_object('name', '최담당5', 'login', 'choi5', 'phone', '010-1234-5678', 'company', 'dada', 'branch', 'dada-main', 'role', 'r-inbound'));
  pid := r ->> 'id';
  assert (public.oa_setup_set(pg_temp.k(), r ->> 'setup', 'test-pass-1234') ->> 'ok') = 'true', 'pw';

  -- 관리 키 없으면 막힘
  r := public.pa_portal_info('x', 'pV50001', '[]');
  assert r ->> 'error' = 'FORBIDDEN', 'key ' || r::text;
  raise notice 'PASS 1 관리 키 없으면 막힘';

  r := public.pa_portal_info(pg_temp.k(), 'pV50001', jsonb_build_array(
    jsonb_build_object('job', 'jV5000001a', 'person', pid, 'contract', 'cV5sign01'),
    jsonb_build_object('job', 'jV5000002b', 'person', 'p-root', 'contract', 'cV5other1'),
    jsonb_build_object('job', 'jV5000003c', 'person', pid, 'contract', 'cV5sign01'),
    jsonb_build_object('job', 'jNoSuch000', 'person', pid)));
  assert r ->> 'ok' = 'true', r::text;
  it := r -> 'items';
  assert it ? 'jV5000001a' and it ? 'jV5000002b' and not (it ? 'jV5000003c') and not (it ? 'jNoSuch000'), 'own jobs only ' || it::text;
  raise notice 'PASS 2 자기 업체 현장만(남의 업체·없는 현장은 답 없음)';
  assert it -> 'jV5000001a' -> 'person' = jsonb_build_object('name', '최담당5', 'root', false, 'phone', '01012345678'), 'person ' || it::text;
  assert it -> 'jV5000002b' -> 'person' ->> 'name' = '대표' and not (it -> 'jV5000002b' -> 'person' ? 'phone'), 'root ' || it::text;
  assert position('choi5' in r::text) = 0, 'no login';
  raise notice 'PASS 3 직원은 이름·휴대폰만(아이디 없음, 번호 없는 사장님은 대표·번호 없음)';
  assert it -> 'jV5000001a' -> 'contract' = '{"no":"DD-V5-01","status":"signed","signedAt":1765843200000,"start":"2026-12-22","end":"2026-12-24","done":false}'::jsonb, 'contract ' || it::text;
  assert position('010-0000-0000' in r::text) = 0 and position('990000' in r::text) = 0, 'no pii/amount';
  raise notice 'PASS 4 계약서는 번호·상태·날짜만(손님 전화·금액 없음)';
  assert not (it -> 'jV5000002b' ? 'contract'), 'other partner contract ' || it::text;
  r := public.pa_portal_info(pg_temp.k(), 'pV50001', '[{"job":"jV5000001a","contract":"cV5void01"}]');
  assert not (r -> 'items' -> 'jV5000001a' ? 'contract'), 'void ' || r::text;
  raise notice 'PASS 5 다른 업체 일감으로 이은 계약서·취소한 계약서는 빼기';
  update public.org_people set status = 'paused' where id = pid;
  r := public.pa_portal_info(pg_temp.k(), 'pV50001', jsonb_build_array(jsonb_build_object('job', 'jV5000001a', 'person', pid)));
  assert not (r -> 'items' -> 'jV5000001a' ? 'person'), 'paused ' || r::text;
  raise notice 'PASS 6 멈춘 직원 이름은 안 보임';
  r := public.pa_portal_info(pg_temp.k(), 'pV50001', '{"job":"x"}');
  assert r ->> 'error' = 'BAD_INPUT', 'bad ' || r::text;
  raise notice 'PASS 7 잘못된 입력 막힘';
end $$;
