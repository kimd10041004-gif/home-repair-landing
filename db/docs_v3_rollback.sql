-- docs_v3.sql 되돌리기: 업체별 견적 기준 함수와 표를 지운다(지난 견적서·계약서·업체 명부는 그대로)
drop function if exists public.oa_doc_ptn_rules(text, text);
drop function if exists public.oa_ptn_qrule_save(text, text, text, jsonb);
drop function if exists public.oa_ptn_qrule_get(text, text, text);
drop function if exists public._ptn_qrule_clean(jsonb);
drop table if exists public.ptn_quote_rules;
