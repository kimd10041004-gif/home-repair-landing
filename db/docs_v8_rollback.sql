-- docs_v8 되돌리기: op_save를 docs_v6 내용으로, 새 함수 지우기. (doc_trash는 docs_v7 것이라 그대로)
CREATE OR REPLACE FUNCTION public.op_save(p_pass text, p_id text, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare w jsonb := public._role(p_pass, array['manager']); cur public.contracts; st text := coalesce(p_data->>'status', 'draft'); mg jsonb;
begin
  if w ? 'err' then return jsonb_build_object('error', w->>'err'); end if;
  if jsonb_typeof(p_data) <> 'object' or pg_column_size(p_data) > 400000 or p_data->>'id' is distinct from p_id then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  if st not in ('draft','request','signed') then return jsonb_build_object('error', 'BAD_INPUT'); end if;
  select * into cur from public.contracts where id = p_id for update;
  if w->>'role' = 'manager' then
    p_data := (p_data - 'costs' - 'crewWage') || jsonb_strip_nulls(jsonb_build_object('costs', cur.data->'costs', 'crewWage', cur.data->'crewWage'));
  end if;
  if found and cur.status = 'signed' and st <> 'signed' and coalesce(p_data->>'unsignedByOwner', '') <> 'true' then
    return jsonb_build_object('ok', true, 'data', public._c_for(w, cur.data), 'kept', 'signed');
  end if;
  if found and cur.status = 'signed' and st = 'signed' then
    p_data := p_data || jsonb_build_object('sigs', cur.data->'sigs', 'consents', cur.data->'consents', 'signer', cur.data->'signer', 'signedAt', cur.data->'signedAt', 'hash', cur.data->'hash', 'sup', cur.data->'sup');
  end if;
  -- docs_v6: 관리 화면이 그사이 고친 칸은 지키고 계약서 앱이 고친 칸만 반영(서명 전 계약서만)
  if found and cur.status <> 'signed' then
    mg := public._doc_merge_in('c', p_id, cur.data, p_data);
    if mg is distinct from p_data then
      p_data := mg;
      st := coalesce(p_data->>'status', 'draft');
      if st not in ('draft','request','signed') then st := 'draft'; end if;
      -- 관리 화면이 서명 요청을 보낸 뒤 계약서 앱이 내용을 고쳤으면, 계약서 앱 규칙대로 요청을 취소하고 작성 중으로(보낸 링크와 내용이 어긋나지 않게)
      if st = 'request' and (p_data - 'updated' - 'status' - 'reqLink' - 'reqAt' - 'hash' - 'sup' - 'consents' - 'signer' - 'unsignedByOwner')
           is distinct from (cur.data - 'updated' - 'status' - 'reqLink' - 'reqAt' - 'hash' - 'sup' - 'consents' - 'signer' - 'unsignedByOwner') then
        p_data := p_data || jsonb_build_object('status', 'draft'); st := 'draft';
      end if;
    end if;
  end if;
  p_data := p_data - 'unsignedByOwner';
  insert into public.contracts(id, data, status, updated_at) values (p_id, p_data, st, now())
    on conflict (id) do update set data = excluded.data, status = excluded.status, updated_at = now();
  if st <> 'request' then update public.sign_requests set status = 'void' where contract_id = p_id and status = 'pending'; end if;
  return jsonb_build_object('ok', true, 'data', public._c_for(w, p_data));
end $function$;

drop function if exists public.oa_doc_contract_act(text, text, text, text, jsonb);
drop function if exists public.oa_doc_contract_extra(text, text, text);
drop function if exists public.oa_doc_contract_dsign(text, text, text, bigint, text);
drop function if exists public.oa_doc_contract_dsign_apply(text, text, text, text, text);
drop function if exists public.oa_doc_contract_delete(text, text, text);
drop function if exists public._doc_ymd_ok(text);
CREATE OR REPLACE FUNCTION public._doc_merge3(b jsonb, a jsonb, p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
declare k text; o jsonb := '{}'::jsonb; v jsonb;
begin
  if p is not distinct from b then return a; end if;          -- 계약서 앱이 안 건드림 → 관리 화면 값
  if a is not distinct from b then return p; end if;          -- 관리 화면이 안 건드림 → 계약서 앱 값
  if p is not distinct from a then return a; end if;
  if jsonb_typeof(b) = 'object' and jsonb_typeof(a) = 'object' and jsonb_typeof(p) = 'object' then
    for k in select x from jsonb_object_keys(b) x union select x from jsonb_object_keys(a) x union select x from jsonb_object_keys(p) x loop
      v := public._doc_merge3(b -> k, a -> k, p -> k);
      if v is not null then o := o || jsonb_build_object(k, v); end if;
    end loop;
    return o;
  end if;
  return p;                                                    -- 둘 다 다르게 고침 → 나중에 저장한 계약서 앱 값
end $function$;
drop function if exists public._doc_ids_ok(jsonb);
