-- =========================================================
-- 올인원 플래너 — 초기 스키마
-- Supabase 대시보드 > SQL Editor 에 붙여넣고 실행하세요.
-- 모든 테이블은 RLS 로 "자기 데이터만" 읽고 쓸 수 있습니다.
-- =========================================================

-- 공통: updated_at 자동 갱신
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------
-- 태그
-- ---------------------------------------------------------
create table public.tags (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 30),
  color       text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, name)
);

-- ---------------------------------------------------------
-- 할일
-- ---------------------------------------------------------
create table public.todos (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 200),
  start_date  date not null,
  end_date    date,                       -- 기간 할일이면 종료일
  start_time  time,                       -- 없으면 종일
  end_time    time,
  memo        text not null default '',
  done        boolean not null default false,
  done_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (end_date is null or end_date >= start_date),
  check (end_time is null or start_time is not null)
);
create index todos_user_dates on public.todos (user_id, start_date, end_date);

-- ---------------------------------------------------------
-- 반복 항목: 습관(habit) / 목표(goal)
-- ---------------------------------------------------------
create table public.routines (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind          text not null check (kind in ('habit', 'goal')),
  series_id     uuid not null default gen_random_uuid(), -- "이후 모두 수정"으로 나뉜 것끼리 묶음
  title         text not null check (char_length(title) between 1 and 200),
  weekdays      smallint[] not null default '{}',        -- 0=일 ... 6=토
  start_time    time,
  end_time      time,
  start_date    date not null default current_date,
  end_date      date,                                    -- 습관: 없으면 무기한 / 목표: "이후 모두"로 잘린 경우만 사용
  target_count  integer check (target_count is null or target_count > 0), -- 목표만
  unit          text,                                    -- 목표만 (강, 권, 회 …)
  memo          text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (weekdays <@ array[0,1,2,3,4,5,6]::smallint[]),
  check (end_date is null or end_date >= start_date),
  check (end_time is null or start_time is not null),
  check (kind = 'goal' or (target_count is null and unit is null)),
  check (kind = 'habit' or target_count is not null)
);
create index routines_user on public.routines (user_id, kind);
create index routines_series on public.routines (series_id);

-- 특정 날짜 하나만 변경/삭제 ("이 일정만")
create table public.routine_exceptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  routine_id  uuid not null references public.routines(id) on delete cascade,
  date        date not null,
  cancelled   boolean not null default false,
  title       text,
  start_time  time,
  end_time    time,
  all_day     boolean,                    -- true 면 그날만 종일로 변경
  memo        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (routine_id, date)
);

-- 완료 기록 (습관: 날짜별 체크 / 목표: 체크 + 예정 외 추가 기록)
create table public.completions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  routine_id  uuid not null references public.routines(id) on delete cascade,
  date        date not null,
  scheduled   boolean not null default true,   -- false = 예정 외 추가 기록
  done_at     timestamptz not null default now()
);
create index completions_routine_date on public.completions (routine_id, date);
-- 예정된 날의 체크는 하루 1번만 (예정 외 기록은 하루 여러 번 가능)
create unique index completions_scheduled_once
  on public.completions (routine_id, date) where scheduled;

-- ---------------------------------------------------------
-- 태그 연결 (position 0 = 대표색)
-- ---------------------------------------------------------
create table public.todo_tags (
  todo_id   uuid not null references public.todos(id) on delete cascade,
  tag_id    uuid not null references public.tags(id) on delete cascade,
  user_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  position  smallint not null default 0,
  primary key (todo_id, tag_id)
);

create table public.routine_tags (
  routine_id  uuid not null references public.routines(id) on delete cascade,
  tag_id      uuid not null references public.tags(id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  position    smallint not null default 0,
  primary key (routine_id, tag_id)
);

-- ---------------------------------------------------------
-- updated_at 트리거
-- ---------------------------------------------------------
create trigger tags_updated_at     before update on public.tags     for each row execute function public.set_updated_at();
create trigger todos_updated_at    before update on public.todos    for each row execute function public.set_updated_at();
create trigger routines_updated_at before update on public.routines for each row execute function public.set_updated_at();
create trigger routine_exceptions_updated_at before update on public.routine_exceptions for each row execute function public.set_updated_at();

-- ---------------------------------------------------------
-- RLS: 자기 데이터만
-- ---------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['tags','todos','routines','routine_exceptions','completions','todo_tags','routine_tags']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "own rows" on public.%I for all to authenticated
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;
