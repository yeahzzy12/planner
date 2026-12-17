# 플래너

할일 · 습관 · 목표 · 달력 · 데일리를 한곳에서 관리하는 웹앱. 요구사항과 결정 사항은 [PLANNER_SPEC.md](PLANNER_SPEC.md).

## 기능

| 화면 | 내용 |
|------|------|
| 데일리 (홈) | 오늘의 밀린 할일 · 종일 · 시간대별 일정, 완료 체크, 시간대 눌러 바로 추가, 날짜 넘기기 |
| 달력 | 월간 달력(FullCalendar), 시간순 정렬, 기간 할일은 이어진 막대, +N개, 날짜 눌러 목록·추가 |
| 할일 | 예정(밀린 할일 · 오늘 · 날짜별) / 완료, 날짜·기간·시간, 메모, 태그 |
| 습관 | 매주 · 매월 · 분기 · 매년 반복, 습관별 월간 기록과 달성률 |
| 목표 | 총 횟수 진도(프로그레스바), 남은 일정·예상 완료일 자동 계산, +1 기록 |
| 검색 | 제목 · 메모 검색 |
| 태그 관리 | 이름 · 색상. 모든 화면에서 태그 필터 (화면을 옮겨도 유지) |
| 알림 | 휴대폰 알림: 일정 시작 N분 전, 아침 요약 (메뉴 → 알림) |

반복 일정의 날짜 하나를 고칠 때는 **이 일정만 / 이후 일정 모두**를 고를 수 있다.

## 처음 설정

1. [supabase.com](https://supabase.com) 에서 새 프로젝트를 만든다.
2. 대시보드 **SQL Editor** 에서 `supabase/migrations` 의 SQL 파일을 **번호 순서대로** 실행한다 (`0001_init.sql` → `0002_repeat_rules.sql` → `0003_grants.sql` → `0004_notifications.sql` → `0005_service_role_grants.sql` → `0006_calendar_feed.sql`). 요청이 모두 403 이면 `0003_grants.sql` 을 안 돌린 것이다.
3. `.env.example` 을 복사해 `.env` 를 만들고 두 값을 넣는다.
   - **Project URL** (`https://xxxx.supabase.co` 까지만): 프로젝트 화면 상단 **Connect** 버튼, 또는 **Project Settings → Data API**
   - **Publishable key** (`sb_publishable_…`): **Project Settings → API Keys**
   - Secret key(`sb_secret_…`)는 넣지 않는다 — 브라우저에 노출된다.
4. 실행:

```bash
npm install
npm run dev
```

> 회원가입 시 이메일 인증이 기본으로 켜져 있다. 개발 중에 끄려면 Supabase 대시보드 **Authentication → Sign In / Providers → Email → Confirm email** 을 끈다.

## 배포 (Vercel) · 휴대폰에 설치 (PWA)

1. GitHub 에 새 저장소를 만들어 이 폴더를 올린다. `.env` 는 올라가지 않는다(`.gitignore`).
2. Vercel 대시보드 **Add New… → Project** 에서 그 저장소를 고른다. Framework 는 **Vite** 로 자동 인식된다.
3. 같은 화면의 **Environment Variables** 에 `.env` 의 두 값을 넣는다: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`.
4. **Deploy** → `https://<프로젝트이름>.vercel.app` 주소가 나온다. 이후 GitHub 에 올릴 때마다 자동으로 다시 배포된다.
5. Supabase **Authentication → URL Configuration** 의 **Site URL** 을 그 Vercel 주소로 바꾸고, **Redirect URLs** 에 `http://localhost:5173` 도 남겨 둔다 (가입 확인 메일의 링크가 이 주소로 간다).

휴대폰에 설치:
- **아이폰**: Safari 로 주소를 열고 → 공유 버튼 → **홈 화면에 추가**
- **안드로이드**: Chrome 으로 주소를 열고 → 메뉴(⋮) → **앱 설치** (또는 홈 화면에 추가)

새 버전을 배포하면 앱을 다시 열 때 자동으로 바뀐다. 데이터는 항상 Supabase 에서 받으므로 인터넷 연결이 필요하다.

## 휴대폰 알림 설정 (한 번만)

알림은 Supabase 서버 함수(`supabase/functions/send-notifications`)가 1분마다 확인해서 보낸다.

| 파일 | 내용 | git |
|------|------|-----|
| `.env` 의 `VITE_VAPID_PUBLIC_KEY` | 알림 공개 키 (앱에 들어감) | ✗ |
| `supabase/functions/.env` | 서버 비밀값: 알림 비공개 키, 예약 작업 비밀번호 | ✗ |
| `supabase/setup/notifications_cron.local.sql` | 값이 채워진 예약 작업 SQL | ✗ |

1. SQL Editor 에서 `0004_notifications.sql` 실행
2. 터미널에서 Supabase 로그인 (브라우저가 열린다):
   ```bash
   npx supabase login
   ```
3. 서버 비밀값 넣기:
   ```bash
   npx supabase secrets set --env-file supabase/functions/.env --project-ref <PROJECT_REF>
   ```
4. 서버 함수 배포:
   ```bash
   npx supabase functions deploy send-notifications --no-verify-jwt --use-api --project-ref <PROJECT_REF>
   ```
5. SQL Editor 에서 `supabase/setup/notifications_cron.local.sql` 내용을 실행 (1분마다 함수 호출)
6. Vercel **Settings → Environment Variables** 에 `VITE_VAPID_PUBLIC_KEY` 추가 후 **Redeploy**
7. 휴대폰 앱(홈 화면에 추가한 것)에서 메뉴 → **알림** → **알림 받기**

`<PROJECT_REF>` 는 Project URL `https://<PROJECT_REF>.supabase.co` 의 앞부분.
키를 새로 만들려면 `npx web-push generate-vapid-keys` — 바꾸면 모든 기기에서 **알림 받기**를 다시 눌러야 한다.
함수 실행 기록은 Supabase 대시보드 **Edge Functions → send-notifications → Logs**, 예약 작업은 **Integrations → Cron**.

## 명령

| 명령 | 하는 일 |
|------|---------|
| `npm run dev` | 개발 서버 (http://localhost:5173) |
| `npm run build` | 타입 검사 + 배포용 빌드 (`dist/`, PWA 서비스 워커 포함) |
| `npm run preview` | 빌드 결과를 로컬에서 열어 보기 |
| `npm run lint` | 코드 검사 (oxlint) |

## 구조

- `src/lib` — 날짜(`date.ts`), 반복 규칙(`recurrence.ts`), 습관·목표 일정 계산(`schedule.ts`), 달력·데일리 공통 항목(`planItems.ts`)
- `src/features/<기능>` — 기능별 데이터 훅과 편집 화면 (`todos`, `routines`, `tags`, `plan`)
- `src/pages` — 화면별 페이지 (페이지별로 나눠 불러온다)
- `src/components` — 레이아웃(데스크톱 사이드바 / 모바일 하단 탭), 다이얼로그, 공통 부품
- `supabase/migrations` — DB 스키마와 권한(RLS: 각자 자기 데이터만)
- `supabase/functions/_shared/plan` — 반복·목표 일정 계산. 앱(`src/lib` 에서 다시 내보냄)과 알림 서버 함수가 같이 쓴다
- `supabase/functions/send-notifications` — 알림 보내는 서버 함수

## 주요 라이브러리

- React 19 + TypeScript + Vite
- Supabase (DB · 로그인)
- FullCalendar **v6** (월간 달력) — v7 은 구조가 바뀌어 v6 으로 고정 (`~6.1.22`)
- react-day-picker (습관 월간 기록), date-fns (날짜 계산)

## 아이폰 위젯으로 할일 보기 (한 달 보기)

1. SQL Editor 에서 `supabase/migrations/0006_calendar_feed.sql` 실행
2. 서버 함수 배포: `npx supabase functions deploy calendar-feed --no-verify-jwt --use-api --project-ref <프로젝트 ref>`
3. 앱 **알림** 화면 아래 "아이폰 위젯으로 할일 보기"에서 위젯 주소를 만든다
4. 한 달 보기: 무료 앱 **Scriptable** 설치 → "Scriptable 스크립트 복사" → Scriptable 에 새 스크립트로 붙여넣기(이름: 플래너 달력) → 홈 화면에 Scriptable **큰** 위젯 추가 → 위젯 편집에서 Script 선택
   (스크립트 원본: `src/features/plan/scriptable/plannerMonthWidget.js`, 서버 함수의 `&format=json` 을 읽어 달력을 그린다)
5. 또는 **아이폰 캘린더에 추가**로 기본 캘린더(.ics 구독)에 넣기

완료하지 않은 할일만 나오고, 위젯은 아이폰이 정한 간격으로 새로 그려져 반영이 조금 늦을 수 있다. 주소·스크립트에는 토큰이 들어 있으니 남에게 보내지 말 것(앱에서 바꾸거나 끌 수 있다).
