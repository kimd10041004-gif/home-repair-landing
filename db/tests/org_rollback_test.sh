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
# 3단계 되돌리기: 계약서 앱 로그인 함수가 운영 모습 그대로 돌아오는지
psql -h /tmp -p 5544 -U postgres -q -c "drop database if exists orb4" -c "create database orb4" 2>/dev/null
for f in $D/tests/local_stubs.sql $D/partner_accounts_v1.sql $D/partner_accounts_v2_register_key.sql $D/partner_accounts_v3_claim_key.sql $D/tests/contract_app_snapshot.sql $D/org_v1.sql $D/org_v2.sql; do $P -d orb4 -f $f; done
SUM="select md5(string_agg(proname || prosrc, '|' order by proname)) from pg_proc where proname in ('_who','op_signin2','op_consent_accept','_org_login_taken')"
BEFORE=$($P -d orb4 -At -c "$SUM")
$P -d orb4 -f $D/org_v3_apps.sql
$P -d orb4 -c "insert into owner(id, login, pass_hash) values (1, 'dada', extensions.crypt('owner-pass-1', extensions.gen_salt('bf', 4)))"
$P -d orb4 -c "insert into team_users(id, login, name, role, pass_hash) values ('uOld1', 'old1', '예전', 'leader', extensions.crypt('old-pass-1', extensions.gen_salt('bf', 4)))"
if $P -d orb4 -f $D/org_v1_rollback.sql >/dev/null 2>&1; then echo "FAIL R8"; else echo "PASS R8 3단계가 있으면 1단계 되돌리기 멈춤"; fi
$P -d orb4 -f $D/org_v3_rollback.sql
[ "$($P -d orb4 -At -c "$SUM")" = "$BEFORE" ] && echo "PASS R9 계약서 앱 로그인 함수가 원래 그대로"
[ "$($P -d orb4 -At -c "select (op_signin2('old1','old-pass-1','x')->>'ok') || (op_signin2('dada','owner-pass-1','x')->>'ok')")" = "truetrue" ] && echo "PASS R10 예전 계정·사장님 로그인 그대로"
[ "$($P -d orb4 -At -c "select count(*) from information_schema.columns where table_name='org_people' and column_name in ('app_consents','app_staff_name')")" = 0 ] && echo "PASS R11 추가한 칸 지워짐"
[ "$($P -d orb4 -At -c "select count(*) from pg_proc where proname in ('oa_app_roster','oa_app_link','oa_app_link_auto','_org_app_roster')")" = 0 ] && echo "PASS R11b 팀장 연결 함수 지워짐"
$P -d orb4 -f $D/org_v3_apps.sql && echo "PASS R12 3단계 다시 깔 수 있음"
