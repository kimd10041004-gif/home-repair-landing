-- 시험 데이터 (로컬 시험 DB 전용)
insert into public.partner_admin_keys(key_hash, label) values (encode(extensions.digest(repeat('k', 40), 'sha256'), 'hex'), 'test');
insert into public.ptn_partners(id, kind, name, aliases, settle, status, is_test) values
  ('p3company01', 'jobgiver', '3컴퍼니', '{3s,3S 컴퍼니}', public._ptn_default_settle('jobgiver'), 'invited', false),
  ('pgumpdesign', 'jobgiver', '검프디자인', '{}', public._ptn_default_settle('jobgiver'), 'invited', false),
  ('pHSo1urkLAOx', 'jobgiver', '시험 일감업체', '{}', public._ptn_default_settle('jobgiver'), 'active', true),
  ('pvTbEEdcs3ty', 'client', '시험 고객사', '{}', public._ptn_default_settle('client'), 'invited', true),
  ('pfZ9daFrEJnt', 'subcon', '시험 외주', '{}', public._ptn_default_settle('subcon'), 'invited', true);
insert into public.ptn_joins(token, partner_id, status, snapshot, snap_hash, signed_at, doc_hash, consents, is_test)
  values ('tok-signed-0000000001', 'pHSo1urkLAOx', 'signed', '{}', 'h', now() - interval '1 day', 'doc1', '{"terms_ver":"ptn-1.0"}', true);
insert into public.events(id, data) values
  ('e1', '{"start":"2026-12-01","title":"아파트 철거","job":{"co":"3s","amount":790000,"rate":10}}'),
  ('e2', '{"start":"2026-12-05","title":"욕실 철거","job":{"co":"3S 컴퍼니","amount":607000,"rate":10}}'),
  ('e3', '{"start":"2026-12-09","title":"상가","job":{"co":"3컴퍼니","amount":170000,"rate":10}}'),
  ('e4', '{"start":"2026-12-10","title":"직영) 폐기물운반","job":{"co":"검프디자인","amount":340000,"rate":10}}'),
  ('e5', '{"start":"2026-12-11","title":"미등록 업체 일","job":{"co":"새벽인테리어","amount":500000}}'),
  ('e6', '{"start":"2026-12-12","title":"일반 일정"}');
