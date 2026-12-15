-- ptn_portal_v1.sql 되돌리기: 읽기 함수 하나만 지운다(표·자료는 그대로)
drop function if exists public.pa_portal_info(text, text, jsonb);
