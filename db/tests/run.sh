#!/bin/bash
# 필요: 로컬 Postgres 16 (소켓 /tmp, 포트 5544, 사용자 postgres). 운영 DB에는 붙지 않는다.
# 로컬 시험 DB를 처음부터 다시 만들고 합치기를 시험한다. 사용: bash db/tests/run.sh
set -e
P="psql -h /tmp -p 5544 -U postgres -v ON_ERROR_STOP=1 -q"
D=$(cd "$(dirname "$0")/.." && pwd)
psql -h /tmp -p 5544 -U postgres -q -c "drop database if exists t" -c "create database t"
for f in $D/tests/local_stubs.sql $D/partner_accounts_v1.sql $D/partner_accounts_v2_register_key.sql $D/partner_accounts_v3_claim_key.sql $D/tests/ptn_base_snapshot.sql $D/tests/ptn_op_before.sql; do $P -d t -f $f; done
$P -d t -f $D/tests/ptn_merge_v1_seed.sql
$P -d t -At -c "select public.op_ptn_list('S.owner')" > /tmp/before_list.json
$P -d t -f $D/ptn_merge_v1.sql
$P -d t -At -c "select public.op_ptn_list('S.owner')" > /tmp/after_list.json
$P -d t -f $D/tests/ptn_merge_v1_test.sql 2>&1
