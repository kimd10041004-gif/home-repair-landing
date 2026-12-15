#!/bin/bash
# 직원·권한 1단계 시험(로컬 Postgres 16, 소켓 /tmp 포트 5544 전용). 운영 DB에는 붙지 않는다. 사용: bash db/tests/org_run.sh
set -e
P="psql -h /tmp -p 5544 -U postgres -v ON_ERROR_STOP=1 -q"
D=$(cd "$(dirname "$0")/.." && pwd)
psql -h /tmp -p 5544 -U postgres -q -c "drop database if exists ot" -c "create database ot" 2>/dev/null
for f in $D/tests/local_stubs.sql $D/partner_accounts_v1.sql $D/partner_accounts_v2_register_key.sql $D/partner_accounts_v3_claim_key.sql $D/org_v1.sql; do $P -d ot -f $f; done
$P -d ot -f $D/tests/org_v1_test.sql 2>&1 | sed -n 's/.*NOTICE:  //p'
# 2단계: 새 DB에 v1 + v2
psql -h /tmp -p 5544 -U postgres -q -c "drop database if exists ot2" -c "create database ot2" 2>/dev/null
for f in $D/tests/local_stubs.sql $D/partner_accounts_v1.sql $D/partner_accounts_v2_register_key.sql $D/partner_accounts_v3_claim_key.sql $D/org_v1.sql $D/org_v2.sql; do $P -d ot2 -f $f; done
$P -d ot2 -c "insert into partner_admin_keys(key_hash,label) select encode(extensions.digest(repeat('k',40),'sha256'),'hex'),'t' on conflict do nothing"
$P -d ot2 -f $D/tests/org_v2_test.sql 2>&1 | sed -n 's/.*NOTICE:  /2단계 /p'
# 3단계: 계약서 앱 로그인 연결(운영 계약서 앱 함수 모습 위에)
psql -h /tmp -p 5544 -U postgres -q -c "drop database if exists ot3" -c "create database ot3" 2>/dev/null
for f in $D/tests/local_stubs.sql $D/partner_accounts_v1.sql $D/partner_accounts_v2_register_key.sql $D/partner_accounts_v3_claim_key.sql $D/tests/contract_app_snapshot.sql $D/org_v1.sql $D/org_v2.sql $D/org_v3_apps.sql; do $P -d ot3 -f $f; done
$P -d ot3 -c "insert into partner_admin_keys(key_hash,label) select encode(extensions.digest(repeat('k',40),'sha256'),'hex'),'t' on conflict do nothing"
$P -d ot3 -f $D/tests/org_v3_test.sql 2>&1 | sed -n 's/.*NOTICE:  /3단계 /p'
