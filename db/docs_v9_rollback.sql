-- docs_v9 되돌리기: 새 함수만 지움(표와 계약서 앱 함수는 그대로)
drop function if exists public.oa_doc_acc(text, text, text, text, jsonb);
drop function if exists public.oa_doc_prog(text, text, text, text, jsonb);
drop function if exists public.oa_doc_file(text, text, text, text, jsonb);
