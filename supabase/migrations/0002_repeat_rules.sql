-- =========================================================
-- 반복 규칙 확장: 매주 / 매월 / 분기(매월+3개월) / 매년
-- 0001_init.sql 다음에 실행하세요.
-- =========================================================

alter table public.routines
  add column repeat_freq     text     check (repeat_freq in ('weekly', 'monthly', 'yearly')),
  add column repeat_interval smallint not null default 1 check (repeat_interval between 1 and 99),
  add column month_mode      text     check (month_mode in ('day', 'weekday')),
  add column month_day       smallint check (month_day between 1 and 31),
  add column month_week      smallint check (month_week between 1 and 5),   -- 5 = 마지막 주
  add column month_weekday   smallint check (month_weekday between 0 and 6), -- 0 = 일요일
  add column year_month      smallint check (year_month between 1 and 12);

-- 기존 행(있다면): 요일이 있으면 매주 반복으로
update public.routines set repeat_freq = 'weekly' where cardinality(weekdays) > 0;

alter table public.routines
  -- 습관은 반드시 반복, 목표는 반복 없음(null) 가능
  add constraint routines_habit_repeats check (kind = 'goal' or repeat_freq is not null),
  -- 매주: 요일 1개 이상
  add constraint routines_weekly_rule check (
    repeat_freq is distinct from 'weekly' or cardinality(weekdays) > 0),
  -- 매월·매년: 날짜 또는 몇째 주 무슨 요일
  add constraint routines_monthly_rule check (
    repeat_freq is null or repeat_freq = 'weekly' or (
      (month_mode = 'day' and month_day is not null) or
      (month_mode = 'weekday' and month_week is not null and month_weekday is not null))),
  -- 매년: 월 필요
  add constraint routines_yearly_rule check (
    repeat_freq is distinct from 'yearly' or year_month is not null);
