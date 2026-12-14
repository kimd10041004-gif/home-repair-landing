#!/bin/bash
# 직원·권한 1단계 시험(로컬 Postgres 16, 소켓 /tmp 포트 5544 전용). 운영 DB에는 붙지 않는다. 사용: bash db/tests/org_run.sh
set -e
P="psql -h /tmp -p 5544 -U postgres -v ON_ERROR_STOP=1 -q"
D=$(cd "$(dirname "$0")/.." && pwd)
psql -h /tmp -p 5544 -U postgres -q -c "drop database if exists ot" -c "create database ot" 2>/dev/null
for f in $D/tests/local_stubs.sql $D/partner_accounts_v1.sql $D/partner_accounts_v2_register_key.sql $D/partner_accounts_v3_claim_key.sql $D/org_v1.sql; do $P -d ot -f $f; done
$P -d ot -f $D/tests/org_v1_test.sql 2>&1 | sed -n 's/.*NOTICE:  //p'
