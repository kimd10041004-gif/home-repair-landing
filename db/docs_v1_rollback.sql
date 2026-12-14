-- docs_v1.sql 되돌리기: 읽기 전용 함수만 지운다(표·데이터는 건드리지 않음)
drop function if exists public.oa_doc_quote(text, text, text);
drop function if exists public.oa_doc_contract(text, text, text);
drop function if exists public.oa_doc_list(text, text);
drop function if exists public._doc_csum(jsonb, public.contracts);
drop function if exists public._doc_who(text);
drop function if exists public._doc_ctotal(jsonb);
drop function if exists public._doc_jsnum(text);
