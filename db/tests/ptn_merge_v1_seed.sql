-- 시험 데이터 (로컬 시험 DB 전용)
insert into public.partner_admin_keys(key_hash, label) values (encode(extensions.digest(repeat('k', 40), 'sha256'), 'hex'), 'test');
insert into public.ptn_partners(id, kind, name, aliases, settle, status, is_test) values
  ('pExample01', 'jobgiver', '예시업체가', '{예가,예가 컴퍼니}', public._ptn_default_settle('jobgiver'), 'invited', false),
  ('pExample02', 'jobgiver', '예시디자인', '{}', public._ptn_default_settle('jobgiver'), 'invited', false),
  ('pTestJob01', 'jobgiver', '시험 일감업체', '{}', public._ptn_default_settle('jobgiver'), 'active', true),
  ('pTestCli01', 'client', '시험 고객사', '{}', public._ptn_default_settle('client'), 'invited', true),
  ('pTestSub01', 'subcon', '시험 외주', '{}', public._ptn_default_settle('subcon'), 'invited', true);
insert into public.ptn_joins(token, partner_id, status, snapshot, snap_hash, signed_at, doc_hash, consents, is_test)
  values ('tok-signed-0000000001', 'pTestJob01', 'signed', '{}', 'h', now() - interval '1 day', 'doc1', '{"terms_ver":"ptn-1.0"}', true);
insert into public.events(id, data) values
  ('e1', '{"start":"2026-12-01","title":"아파트 철거","job":{"co":"예가","amount":500000,"rate":10}}'),
  ('e2', '{"start":"2026-12-05","title":"욕실 철거","job":{"co":"예가 컴퍼니","amount":400000,"rate":10}}'),
  ('e3', '{"start":"2026-12-09","title":"상가","job":{"co":"예시업체가","amount":100000,"rate":10}}'),
  ('e4', '{"start":"2026-12-10","title":"폐기물 운반","job":{"co":"예시디자인","amount":300000,"rate":10}}'),
  ('e5', '{"start":"2026-12-11","title":"미등록 업체 일","job":{"co":"새벽인테리어","amount":500000}}'),
  ('e6', '{"start":"2026-12-12","title":"일반 일정"}');
