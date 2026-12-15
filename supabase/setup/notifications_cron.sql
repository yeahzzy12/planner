-- 알림 예약 작업: 1분마다 send-notifications 함수를 부른다.
-- 아래 url 의 PROJECT_REF 자리와 x-cron-secret 값을 채워서 SQL Editor 에서 실행한다.
-- (supabase/setup/notifications_cron.local.sql 에 값을 채운 파일이 있으면 그걸 쓰면 된다 — git 에는 안 올라감)
-- 다시 실행해도 같은 이름의 작업을 덮어쓴다.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'planner-notifications',
  '* * * * *',
  $$
  select net.http_post(
    url     := 'https://<PROJECT_REF>.supabase.co/functions/v1/send-notifications',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', '<CRON_SECRET>'),
    body    := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $$
);

-- 멈추려면: select cron.unschedule('planner-notifications');
