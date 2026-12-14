-- docs_v2.sql 되돌리기: 2단계 함수만 지운다(표·자료는 그대로, docs_v1 읽기 함수도 그대로)
drop function if exists public.oa_doc_contract_save(text, text, text, jsonb);
drop function if exists public.oa_doc_quote_approve(text, text, text, boolean);
drop function if exists public.oa_doc_quote_save(text, text, text, jsonb);
drop function if exists public.oa_doc_meta(text, text);
drop function if exists public._doc_qedit(text);
drop function if exists public._doc_qown(text);
drop function if exists public._doc_rand(int, boolean);
drop function if exists public._doc_quote_total(jsonb);
drop function if exists public._doc_num(text);
