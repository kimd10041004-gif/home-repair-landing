#!/bin/bash
# 계약·견적 시험(로컬 Postgres 16, 소켓 /tmp 포트 5544 전용). 운영 DB에는 붙지 않는다. 사용: bash db/tests/docs_run.sh
set -e
P="psql -h /tmp -p 5544 -U postgres -v ON_ERROR_STOP=1 -q"
D=$(cd "$(dirname "$0")/.." && pwd)
psql -h /tmp -p 5544 -U postgres -q -c "drop database if exists dt" -c "create database dt" 2>/dev/null
for f in $D/tests/local_stubs.sql $D/partner_accounts_v1.sql $D/partner_accounts_v2_register_key.sql $D/partner_accounts_v3_claim_key.sql $D/tests/ptn_base_snapshot.sql $D/tests/ptn_op_before.sql $D/tests/contract_app_snapshot.sql $D/ptn_merge_v1.sql $D/org_v1.sql $D/org_v2.sql $D/org_v3_apps.sql $D/tests/docs_snapshot.sql $D/docs_v1.sql $D/docs_v2.sql $D/docs_v3.sql $D/docs_v4.sql $D/docs_v5.sql $D/ptn_portal_v1.sql $D/ptn_referral_pay_v1.sql $D/docs_v6.sql $D/docs_v7.sql $D/docs_v8.sql $D/docs_v9.sql; do $P -d dt -f $f >/dev/null; done
$P -d dt -c "insert into partner_admin_keys(key_hash,label) select encode(extensions.digest(repeat('k',40),'sha256'),'hex'),'t' on conflict do nothing"
$P -d dt -f $D/tests/docs_v1_test.sql 2>&1 | sed -n -e 's/.*NOTICE:  /1단계 /p' -e '/ERROR/p'
$P -d dt -f $D/tests/docs_v2_test.sql 2>&1 | sed -n -e 's/.*NOTICE:  /2단계 /p' -e '/ERROR/p'
$P -d dt -f $D/tests/docs_v3_test.sql 2>&1 | sed -n -e 's/.*NOTICE:  /3단계 /p' -e '/ERROR/p'
$P -d dt -f $D/tests/docs_v4_test.sql 2>&1 | sed -n -e 's/.*NOTICE:  /4단계 /p' -e '/ERROR/p'
$P -d dt -f $D/tests/docs_v5_test.sql 2>&1 | sed -n -e 's/.*NOTICE:  /5단계 /p' -e '/ERROR/p'
$P -d dt -f $D/tests/docs_v6_test.sql 2>&1 | sed -n -e 's/.*NOTICE:  /6단계 /p' -e '/ERROR/p'
$P -d dt -f $D/tests/docs_v7_test.sql 2>&1 | sed -n -e 's/.*NOTICE:  /7단계 /p' -e '/ERROR/p'
$P -d dt -f $D/tests/docs_v8_test.sql 2>&1 | sed -n -e 's/.*NOTICE:  /8단계 /p' -e '/ERROR/p'
$P -d dt -f $D/tests/docs_v9_test.sql 2>&1 | sed -n -e 's/.*NOTICE:  /9단계 /p' -e '/ERROR/p'
$P -d dt -f $D/docs_v9_rollback.sql
$P -d dt -tAc "select case when to_regprocedure('public.oa_doc_acc(text,text,text,text,jsonb)') is null and to_regprocedure('public.oa_doc_prog(text,text,text,text,jsonb)') is null and to_regprocedure('public.oa_doc_file(text,text,text,text,jsonb)') is null then 'PASS 9단계 되돌리기' else 'FAIL 9단계 되돌리기' end"
$P -d dt -f $D/docs_v8_rollback.sql
$P -d dt -tAc "select case when to_regprocedure('public.oa_doc_contract_act(text,text,text,text,jsonb)') is null and to_regprocedure('public.oa_doc_contract_delete(text,text,text)') is null and position('docs_v8' in pg_get_functiondef('public.op_save(text,text,jsonb)'::regprocedure)) = 0 and position('docs_v8' in pg_get_functiondef('public._doc_merge3(jsonb,jsonb,jsonb)'::regprocedure)) = 0 and to_regprocedure('public._doc_ids_ok(jsonb)') is null and position('_doc_merge_in' in pg_get_functiondef('public.op_save(text,text,jsonb)'::regprocedure)) > 0 then 'PASS 8단계 되돌리기' else 'FAIL 8단계 되돌리기' end"
$P -d dt -f $D/docs_v7_rollback.sql
$P -d dt -tAc "select case when to_regprocedure('public.oa_doc_quote_delete(text,text,text)') is null and to_regprocedure('public.oa_doc_biz(text,text)') is null and to_regclass('public.doc_trash') is not null and position('pno' in pg_get_functiondef('public.oa_doc_quote_save(text,text,text,jsonb,bigint)'::regprocedure)) = 0 and position('contractAt' in pg_get_functiondef('public.oa_doc_list(text,text)'::regprocedure)) = 0 then 'PASS 7단계 되돌리기(보관함은 남김)' else 'FAIL 7단계 되돌리기' end"
$P -d dt -f $D/docs_v6_rollback.sql
$P -d dt -tAc "select case when to_regclass('public.doc_merge_base') is null and to_regprocedure('public.oa_doc_contract_save(text,text,text,jsonb)') is not null and position('_doc_merge_in' in pg_get_functiondef('public.op_save(text,text,jsonb)'::regprocedure)) = 0 then 'PASS 6단계 되돌리기' else 'FAIL 6단계 되돌리기' end"
$P -d dt -f $D/tests/ptn_portal_v1_test.sql 2>&1 | sed -n -e 's/.*NOTICE:  /업체 화면 /p' -e '/ERROR/p'
$P -d dt -tAc "select case when public._ptn_default_settle('referrer')->>'pay' = '다음 달 25일 (25일이 주말이면 앞 평일, 공휴일이면 다음 영업일)' and public._ptn_default_settle('jobgiver')->>'rate' = '10' then 'PASS 소개처 지급일 문구' else 'FAIL 소개처 지급일 문구' end"
$P -d dt -f $D/ptn_referral_pay_v1_rollback.sql
$P -d dt -tAc "select case when position('다다음' in public._ptn_default_settle('referrer')->>'pay') > 0 then 'PASS 소개처 문구 되돌리기' else 'FAIL 소개처 문구 되돌리기' end"
$P -d dt -f $D/ptn_portal_v1_rollback.sql
$P -d dt -tAc "select case when to_regprocedure('public.pa_portal_info(text,text,jsonb)') is null and to_regprocedure('public.partner_home(text)') is not null then 'PASS 업체 화면 되돌리기' else 'FAIL 업체 화면 되돌리기' end"
# 되돌리기: 5단계는 목록 한 줄만 docs_v1 모양으로
$P -d dt -f $D/docs_v5_rollback.sql
$P -d dt -tAc "select case when not exists(select 1 from jsonb_array_elements(public.oa_doc_list(repeat('k',40), null) -> 'contracts') x where x ? 'got') and jsonb_array_length(public.oa_doc_list(repeat('k',40), null) -> 'contracts') > 0 then 'PASS 5단계 되돌리기' else 'FAIL 5단계 되돌리기' end"
# 되돌리기: 4단계 표·함수만 사라지고 정산 함수는 일정 일감만 보는 모양으로
$P -d dt -f $D/docs_v4_rollback.sql
$P -d dt -tAc "select case when to_regclass('public.ptn_doc_jobs') is null and to_regprocedure('public._ptn_jobs(public.ptn_partners)') is null and to_regprocedure('public._ptn_stmt_do(text,text,text,jsonb)') is not null and position('_ptn_jobs' in pg_get_functiondef('public._ptn_list_do()'::regprocedure)) = 0 and (select count(*) from jsonb_array_elements(public._ptn_list_do() -> 'data')) > 0 then 'PASS 4단계 되돌리기' else 'FAIL 4단계 되돌리기' end"
# 되돌리기: 3단계 표·함수만 사라지고 2단계는 그대로
$P -d dt -f $D/docs_v3_rollback.sql
$P -d dt -tAc "select case when to_regclass('public.ptn_quote_rules') is null and to_regprocedure('public.oa_doc_ptn_rules(text,text)') is null and to_regprocedure('public.oa_doc_quote_save(text,text,text,jsonb)') is not null then 'PASS 3단계 되돌리기' else 'FAIL 3단계 되돌리기' end"
# 되돌리기: 2단계 함수만 사라지고 1단계 읽기는 그대로
$P -d dt -f $D/docs_v2_rollback.sql
$P -d dt -tAc "select case when to_regprocedure('public.oa_doc_quote_save(text,text,text,jsonb)') is null and to_regprocedure('public.oa_doc_list(text,text)') is not null then 'PASS 되돌리기' else 'FAIL 되돌리기' end"
