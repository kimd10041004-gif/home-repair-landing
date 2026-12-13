#!/bin/bash
# 필요: 로컬 Postgres 16 (소켓 /tmp, 포트 5544, 사용자 postgres). 운영 DB에는 붙지 않는다.
# 합친 뒤 되돌리기를 시험한다: 되돌린 뒤 예전 홈페이지 업체 기능이 다시 돌아가야 함.
set -e
P="psql -h /tmp -p 5544 -U postgres -v ON_ERROR_STOP=1 -q"
D=$(cd "$(dirname "$0")/.." && pwd)
psql -h /tmp -p 5544 -U postgres -q -c "drop database if exists t2" -c "create database t2"
for f in $D/tests/local_stubs.sql $D/partner_accounts_v1.sql $D/partner_accounts_v2_register_key.sql $D/partner_accounts_v3_claim_key.sql $D/tests/ptn_base_snapshot.sql $D/tests/ptn_op_before.sql $D/tests/ptn_merge_v1_seed.sql; do $P -d t2 -f $f; done
$P -d t2 -At -c "select public.op_ptn_list('S.owner')" > /tmp/rb_before.json
$P -d t2 -f $D/ptn_merge_v1.sql
$P -d t2 -f $D/ptn_merge_v1_rollback.sql
$P -d t2 -At -c "select public.op_ptn_list('S.owner')" > /tmp/rb_after.json
cmp /tmp/rb_before.json /tmp/rb_after.json && echo "PASS 되돌린 뒤 업체용 사이트 명부 같음"
$P -d t2 <<'SQL'
do $$ declare k text := repeat('k', 40); r jsonb; oid text; begin
  r := public.pa_org_save(k, '{"name":"옛방식업체","discount_pct":10}'); assert r->>'ok' = 'true', r::text; oid := r->>'data';
  r := public.pa_user_save(k, jsonb_build_object('org_id', oid, 'login', 'old1', 'name', '담당', 'pass', 'pass12345')); assert r->>'ok' = 'true', r::text;
  r := public.partner_signin('old1', 'pass12345', 'x'); assert r->>'ok' = 'true' and (r->'me'->>'discount_pct')::int = 10, r::text;
  assert not exists (select 1 from pg_proc where proname in ('pa_ptn_invite','_ptn_list_do')), '새 함수 지워짐';
  raise notice 'PASS 되돌린 뒤 예전 홈페이지 업체 기능 동작';
end $$;
SQL
# 합친 뒤 업체 계정이 생기면 되돌리기가 멈추는지
psql -h /tmp -p 5544 -U postgres -q -c "drop database if exists t3" -c "create database t3"
for f in $D/tests/local_stubs.sql $D/partner_accounts_v1.sql $D/partner_accounts_v2_register_key.sql $D/partner_accounts_v3_claim_key.sql $D/tests/ptn_base_snapshot.sql $D/tests/ptn_op_before.sql $D/tests/ptn_merge_v1_seed.sql $D/ptn_merge_v1.sql; do $P -d t3 -f $f; done
$P -d t3 -c "select public.pa_user_save(repeat('k',40), '{\"org_id\":\"pHSo1urkLAOx\",\"login\":\"jj1\",\"name\":\"a\",\"pass\":\"pass12345\"}')" >/dev/null
if $P -d t3 -f $D/ptn_merge_v1_rollback.sql 2>/tmp/rb_err.txt; then echo "FAIL 계정 있는데 되돌림"; else grep -q "되돌리기를 멈춥니다" /tmp/rb_err.txt && echo "PASS 계정 있으면 되돌리기 멈춤"; fi
# 합치기 전 partner_orgs에 데이터가 있으면 합치기가 멈추는지
psql -h /tmp -p 5544 -U postgres -q -c "drop database if exists t4" -c "create database t4"
for f in $D/tests/local_stubs.sql $D/partner_accounts_v1.sql $D/partner_accounts_v2_register_key.sql $D/partner_accounts_v3_claim_key.sql $D/tests/ptn_base_snapshot.sql $D/tests/ptn_op_before.sql $D/tests/ptn_merge_v1_seed.sql; do $P -d t4 -f $f; done
$P -d t4 -c "insert into public.partner_orgs(id,name) values ('o1','x')"
if $P -d t4 -f $D/ptn_merge_v1.sql 2>/tmp/m_err.txt; then echo "FAIL 데이터 있는데 합침"; else grep -q "합치기를 멈춥니다" /tmp/m_err.txt && echo "PASS 옛 업체 표에 데이터 있으면 합치기 멈춤"; fi
