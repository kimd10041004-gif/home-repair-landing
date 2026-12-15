-- 소개처 소개 수수료 지급일 문구: 사장님 결정(12/15 "모두 다음 달")
-- 착수일과 상관없이 착수한 달의 다음 달 25일. 정산 계산(달 단위로 묶어 다음 달 지급)과 맞춘다.
-- 바꾸는 것: 새로 등록하는 소개처의 기본 정산 조건 문구 하나(_ptn_default_settle). 이미 등록된 업체의 조건은 건드리지 않는다.
create or replace function public._ptn_default_settle(p_kind text) returns jsonb language sql immutable set search_path to 'public' as $$
  select case p_kind
    when 'jobgiver' then jsonb_build_object('mode','fee','rate',10,'base','공사금액(부가세 별도)','vat','excl','close','매월 말일','stmt','다음 달 5일까지 정산서 발송','pay','다음 달 20일, 주말·공휴일이면 다음 영업일 (공사대금은 현장마다 받고, 한 달 치 수수료를 모아 지급)','objectDays',7)
    when 'client'   then jsonb_build_object('mode','discount','rate',10,'base','견적 금액','vat','excl','close','매월 말일','stmt','다음 달 5일까지 정산서 발송','pay','다음 달 20일, 주말·공휴일이면 다음 영업일 (한 달 치 공사대금을 모아 다다에 입금)','objectDays',7)
    when 'subcon'   then jsonb_build_object('mode','unit','rate',0,'base','건별 합의 단가','vat','excl','close','매월 말일','stmt','다음 달 5일까지 정산서 발송','pay','다음 달 20일, 주말·공휴일이면 다음 영업일 (한 달 치 대금을 모아 다다가 지급)','objectDays',7)
    when 'referrer' then jsonb_build_object('mode','referral','rate',5,'base','철거 공사금액(부가세 포함)','vat','incl','close','작업 착수일 기준','stmt','지급 전 정산서 발송','pay','다음 달 25일 (25일이 주말이면 앞 평일, 공휴일이면 다음 영업일)','objectDays',7)
  end $$;
