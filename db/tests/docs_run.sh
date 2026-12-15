#!/bin/bash
# 계약·견적 시험(로컬 Postgres 16, 소켓 /tmp 포트 5544 전용). 운영 DB에는 붙지 않는다. 사용: bash db/tests/docs_run.sh
set -e
P="psql -h /tmp -p 5544 -U postgres -v ON_ERROR_STOP=1 -q"
D=$(cd "$(dirname "$0")/.." && pwd)
psql -h /tmp -p 5544 -U postgres -q -c "drop database if exists dt" -c "create database dt" 2>/dev/null
for f in $D/tests/local_stubs.sql $D/partner_accounts_v1.sql $D/partner_accounts_v2_register_key.sql $D/partner_accounts_v3_claim_key.sql $D/tests/ptn_base_snapshot.sql $D/tests/contract_app_snapshot.sql $D/org_v1.sql $D/org_v2.sql $D/org_v3_apps.sql $D/tests/docs_snapshot.sql $D/docs_v1.sql $D/docs_v2.sql $D/docs_v3.sql; do $P -d dt -f $f >/dev/null; done
$P -d dt -c "insert into partner_admin_keys(key_hash,label) select encode(extensions.digest(repeat('k',40),'sha256'),'hex'),'t' on conflict do nothing"
$P -d dt -f $D/tests/docs_v1_test.sql 2>&1 | sed -n -e 's/.*NOTICE:  /1단계 /p' -e '/ERROR/p'
$P -d dt -f $D/tests/docs_v2_test.sql 2>&1 | sed -n -e 's/.*NOTICE:  /2단계 /p' -e '/ERROR/p'
$P -d dt -f $D/tests/docs_v3_test.sql 2>&1 | sed -n -e 's/.*NOTICE:  /3단계 /p' -e '/ERROR/p'
# 되돌리기: 3단계 표·함수만 사라지고 2단계는 그대로
$P -d dt -f $D/docs_v3_rollback.sql
$P -d dt -tAc "select case when to_regclass('public.ptn_quote_rules') is null and to_regprocedure('public.oa_doc_ptn_rules(text,text)') is null and to_regprocedure('public.oa_doc_quote_save(text,text,text,jsonb)') is not null then 'PASS 3단계 되돌리기' else 'FAIL 3단계 되돌리기' end"
# 되돌리기: 2단계 함수만 사라지고 1단계 읽기는 그대로
$P -d dt -f $D/docs_v2_rollback.sql
$P -d dt -tAc "select case when to_regprocedure('public.oa_doc_quote_save(text,text,text,jsonb)') is null and to_regprocedure('public.oa_doc_list(text,text)') is not null then 'PASS 되돌리기' else 'FAIL 되돌리기' end"
