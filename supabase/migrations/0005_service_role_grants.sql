-- 0005: 서버 함수(알림)가 쓰는 관리자 역할(service_role)에게 테이블 권한 주기
--
-- 0003 과 같은 이유: 최근 Supabase 프로젝트는 SQL 로 만든 테이블에 권한을 자동으로 주지 않는다.
-- service_role 은 서버(Edge Function)에서만 쓰는 역할이다. 앱(브라우저)은 이 역할을 쓸 수 없다.
-- 여러 번 실행해도 괜찮다.

grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public
  grant usage, select on sequences to service_role;
