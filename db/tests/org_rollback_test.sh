#!/bin/bash
# 직원·권한 되돌리기 시험(로컬 전용): 쓰기 전이면 깨끗이 지워지고 다시 깔 수 있다, 직원이 로그인한 뒤면 멈춘다.
set -e
P="psql -h /tmp -p 5544 -U postgres -v ON_ERROR_STOP=1 -q"
D=$(cd "$(dirname "$0")/.." && pwd)
mk() { psql -h /tmp -p 5544 -U postgres -q -c "drop database if exists $1" -c "create database $1" 2>/dev/null
  for f in $D/tests/local_stubs.sql $D/partner_accounts_v1.sql $D/partner_accounts_v2_register_key.sql $D/partner_accounts_v3_claim_key.sql $D/org_v1.sql; do $P -d $1 -f $f; done; }
mk orb1; $P -d orb1 -f $D/org_v1_rollback.sql
[ "$($P -d orb1 -At -c "select count(*) from pg_tables where tablename like 'org\_%'")" = 0 ] && echo "PASS R1 깨끗이 지워짐"
[ "$($P -d orb1 -At -c "select count(*) from pg_proc where proname like 'oa\_%' or proname like '\_org\_%'")" = 0 ] && echo "PASS R2 함수도 지워짐"
$P -d orb1 -f $D/org_v1.sql && echo "PASS R3 다시 깔 수 있음"
mk orb2; $P -d orb2 -f $D/tests/org_v1_test.sql >/dev/null 2>&1
if $P -d orb2 -f $D/org_v1_rollback.sql >/dev/null 2>&1; then echo "FAIL R4"; else echo "PASS R4 직원이 쓰기 시작하면 멈춤"; fi
# 2단계 되돌리기
mk orb3; $P -d orb3 -f $D/org_v2.sql; $P -d orb3 -f $D/org_v2_rollback.sql
[ "$($P -d orb3 -At -c "select count(*) from pg_tables where tablename in ('sales_targets','sales_touches','org_approvals')")" = 0 ] && echo "PASS R5 2단계 깨끗이 지워짐(1단계는 남음)"
[ "$($P -d orb3 -At -c "select count(*) from org_roles")" = 7 ] && echo "PASS R6 1단계 그대로"
$P -d orb3 -f $D/org_v2.sql && echo "PASS R7 2단계 다시 깔 수 있음"
