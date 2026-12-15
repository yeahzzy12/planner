-- 0004: 휴대폰 알림 (일정 시작 전 알림 · 아침 요약)
--
-- push_subscriptions    기기마다 하나. 앱에서 "이 기기에서 알림 받기"를 누르면 생긴다.
-- notification_settings 사용자마다 하나. 알림 종류·시간·시간대.
-- notification_log      같은 알림을 두 번 보내지 않으려는 기록. 서버 함수만 쓴다.

create table public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  user_agent  text not null default '',
  created_at  timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

create table public.notification_settings (
  user_id          uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  remind_enabled   boolean  not null default true,
  remind_minutes   smallint not null default 10 check (remind_minutes between 0 and 1440),
  morning_enabled  boolean  not null default true,
  morning_time     time     not null default '08:00',
  timezone         text     not null default 'Asia/Seoul',
  updated_at       timestamptz not null default now()
);

create table public.notification_log (
  user_id  uuid not null references auth.users (id) on delete cascade,
  key      text not null,
  sent_at  timestamptz not null default now(),
  primary key (user_id, key)
);
create index notification_log_sent_idx on public.notification_log (sent_at);

-- 자기 행만 (0001 과 같은 방식)
alter table public.push_subscriptions enable row level security;
alter table public.notification_settings enable row level security;
alter table public.notification_log enable row level security; -- 정책 없음 = 앱에서는 못 씀

create policy "own rows" on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.notification_settings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, update, delete on public.push_subscriptions, public.notification_settings to authenticated;
