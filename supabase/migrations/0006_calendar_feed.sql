-- 0006: 아이폰 캘린더(구독)로 할일 보기
--
-- 사용자마다 길고 무작위인 구독 토큰을 하나 둔다. 서버 함수 calendar-feed 가
-- 이 토큰으로 사용자를 찾아 할일을 캘린더 파일(.ics)로 돌려준다.
-- 토큰을 바꾸면 예전 구독 주소는 더 이상 동작하지 않는다.
-- 여러 번 실행해도 괜찮다.

create table if not exists public.calendar_feeds (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  token       text not null unique check (token ~ '^[0-9a-f]{40,128}$'),
  created_at  timestamptz not null default now()
);

alter table public.calendar_feeds enable row level security;

drop policy if exists "own rows" on public.calendar_feeds;
create policy "own rows" on public.calendar_feeds for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.calendar_feeds to authenticated;
grant select, insert, update, delete on public.calendar_feeds to service_role;
