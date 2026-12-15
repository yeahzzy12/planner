-- 0003: 로그인한 사용자(authenticated)에게 테이블 권한 주기
--
-- 최근 Supabase 프로젝트는 SQL 로 만든 테이블을 Data API 에 자동으로 열어주지 않는다.
-- 그러면 모든 요청이 403 (permission denied for table ...) 이 된다.
-- 어떤 행을 볼 수 있는지는 여전히 RLS("own rows": 자기 데이터만)가 막는다.
-- 로그인 안 한 사용자(anon)에게는 아무 권한도 주지 않는다.
-- 여러 번 실행해도 괜찮다.

grant usage on schema public to authenticated;

grant select, insert, update, delete on table
  public.tags,
  public.todos,
  public.routines,
  public.routine_exceptions,
  public.completions,
  public.todo_tags,
  public.routine_tags
to authenticated;

grant usage, select on all sequences in schema public to authenticated;

-- 이후 이 스키마에 새로 만드는 테이블도 같은 권한을 받게
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public
  grant usage, select on sequences to authenticated;
