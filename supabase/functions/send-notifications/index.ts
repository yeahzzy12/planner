// 휴대폰 알림 보내기 — Supabase 예약 작업(cron)이 1분마다 부른다.
//
// 1) 일정 시작 전 알림: 시간이 정해진 할일·습관·목표, 설정한 N분 전에
// 2) 아침 요약: 설정한 시각에 오늘 일정 수와 밀린 할일 수
//
// 필요한 비밀값 (supabase secrets): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET
// SUPABASE_URL, SUPABASE_SECRET_KEYS(또는 SUPABASE_SERVICE_ROLE_KEY) 는 Supabase 가 자동으로 넣어준다.

import { createClient } from '@supabase/supabase-js'
import webpush from 'web-push'
import { addDays, formatTime } from '../_shared/plan/date.ts'
import { buildSeries } from '../_shared/plan/schedule.ts'
import { collectItems, compareItems, itemsOnDate, type PlanItem } from '../_shared/plan/planItems.ts'
import type { Completion, Routine, RoutineException, Todo } from '../_shared/plan/types.ts'

/** cron 이 1분마다 부르지만 늦을 수 있어서, 이 시간 안에 놓친 알림은 보낸다 */
const LATE_WINDOW_MIN = 10
/** 아침 요약은 설정 시각부터 이 시간 안에만 보낸다 (늦게 켜도 밤에 오지 않게) */
const MORNING_WINDOW_MIN = 120

interface Settings {
  user_id: string
  remind_enabled: boolean
  remind_minutes: number
  morning_enabled: boolean
  morning_time: string
  timezone: string
}
interface Subscription {
  id: string
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
}
interface Payload {
  title: string
  body: string
  url: string
  tag: string
}

const DEFAULT_SETTINGS: Omit<Settings, 'user_id'> = {
  remind_enabled: true,
  remind_minutes: 10,
  morning_enabled: true,
  morning_time: '08:00:00',
  timezone: 'Asia/Seoul',
}

const env = (k: string) => {
  const v = Deno.env.get(k)
  if (!v) throw new Error(`${k} 비밀값이 없습니다`)
  return v
}

/** 사용자 시간대의 오늘 날짜와 지금 시각(분) */
function localNow(timezone: string, now: Date): { today: string; minutes: number } {
  let tz = timezone
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: tz })
  } catch {
    tz = DEFAULT_SETTINGS.timezone
  }
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  )
  return { today: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) }
}

/** DB 관리자 키: 새 방식(SUPABASE_SECRET_KEYS, sb_secret_…)을 먼저, 없으면 예전 service_role 키 */
function adminKey(): string {
  const raw = Deno.env.get('SUPABASE_SECRET_KEYS')
  if (raw) {
    try {
      const keys = JSON.parse(raw) as Record<string, string>
      const key = keys.default ?? Object.values(keys)[0]
      if (key) return key
    } catch {
      // 형식이 다르면 예전 키로
    }
  }
  return env('SUPABASE_SERVICE_ROLE_KEY')
}

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

Deno.serve(async (req) => {
  try {
    return await handle(req)
  } catch (e) {
    // 비밀값은 담지 않는다 — 어떤 단계에서 실패했는지만
    console.error('알림 함수 실패', (e as Error).message)
    return Response.json({ error: (e as Error).message }, { status: 500 })
  }
})

async function handle(req: Request): Promise<Response> {
  if (req.headers.get('x-cron-secret') !== env('CRON_SECRET')) {
    return new Response('forbidden', { status: 403 })
  }

  webpush.setVapidDetails(env('VAPID_SUBJECT'), env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'))
  const db = createClient(env('SUPABASE_URL'), adminKey(), {
    auth: { persistSession: false },
  })

  const subs = check<Subscription[]>(await db.from('push_subscriptions').select('id, user_id, endpoint, p256dh, auth'))
  const userIds = [...new Set(subs.map((s) => s.user_id))]
  if (userIds.length === 0) return Response.json({ users: 0, sent: 0 })

  const settingsRows = check<Settings[]>(await db.from('notification_settings').select('*').in('user_id', userIds))
  const settingsBy = new Map(settingsRows.map((s) => [s.user_id, s]))
  const now = new Date()
  let sent = 0

  /** 처음 보내는 알림이면 기록하고 true (두 번 보내지 않기) */
  const claim = async (userId: string, key: string) => {
    const { error } = await db.from('notification_log').insert({ user_id: userId, key })
    if (!error) return true
    if (error.code === '23505') return false // 이미 보냄
    throw new Error(error.message)
  }

  const push = async (userId: string, payload: Payload) => {
    for (const s of subs.filter((x) => x.user_id === userId)) {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(payload),
          { TTL: 60 * 60 },
        )
        sent++
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        // 앱을 지웠거나 알림을 끈 기기 — 구독을 지운다
        if (status === 404 || status === 410) await db.from('push_subscriptions').delete().eq('id', s.id)
        else console.error('push 실패', status, (e as Error).message)
      }
    }
  }

  for (const userId of userIds) {
    try {
      const st = { ...DEFAULT_SETTINGS, ...settingsBy.get(userId) }
      if (!st.remind_enabled && !st.morning_enabled) continue
      const { today, minutes } = localNow(st.timezone, now)
      const tomorrow = addDays(today, 1)

      const morningAt = toMinutes(st.morning_time)
      const morningDue = st.morning_enabled && minutes >= morningAt && minutes < morningAt + MORNING_WINDOW_MIN

      // 데이터 불러오기 (서비스 키는 RLS 를 건너뛰므로 user_id 로 꼭 거른다)
      const [todoRows, routineRows, exRows, compRows] = await Promise.all([
        db.from('todos').select('*').eq('user_id', userId).eq('done', false),
        db.from('routines').select('*').eq('user_id', userId),
        db.from('routine_exceptions').select('*').eq('user_id', userId),
        db.from('completions').select('*').eq('user_id', userId),
      ])
      const todos = check<Omit<Todo, 'tagIds'>[]>(todoRows).map((t) => ({ ...t, tagIds: [] }) as Todo)
      const routines = check<Omit<Routine, 'tagIds'>[]>(routineRows).map((r) => ({ ...r, tagIds: [] }) as Routine)
      const series = buildSeries(routines, check<RoutineException[]>(exRows), check<Completion[]>(compRows), today)
      const items = collectItems(todos, series, today, tomorrow, today).filter((i) => !i.done)

      // 1) 일정 시작 전 알림
      if (st.remind_enabled) {
        for (const it of items) {
          if (!it.start_time) continue
          // 기간 할일은 시작하는 날에만
          const day = it.start
          if (day !== today && day !== tomorrow) continue
          const startAt = (day === tomorrow ? 1440 : 0) + toMinutes(it.start_time)
          const due = startAt - st.remind_minutes
          if (due > minutes || due <= minutes - LATE_WINDOW_MIN) continue
          if (!(await claim(userId, `remind:${it.key}:${day}:${it.start_time}:${st.remind_minutes}`))) continue
          const left = startAt - minutes
          await push(userId, {
            title: it.title,
            body: `${left <= 0 ? '지금 시작해요' : `${left}분 뒤 시작`} · ${formatTime(it.start_time)}`,
            url: '/',
            tag: `remind:${it.key}`,
          })
        }
      }

      // 2) 아침 요약
      // 시각을 바꾸면 그날도 새 시각에 다시 보낸다 (같은 시각으로는 하루 한 번)
      if (morningDue && (await claim(userId, `morning:${today}:${st.morning_time.slice(0, 5)}`))) {
        const todayItems = itemsOnDate(items, today).sort(compareItems)
        const overdue = todos.filter((t) => (t.end_date ?? t.start_date) < today).length
        if (todayItems.length > 0 || overdue > 0) {
          const line = (i: PlanItem) => `${i.start_time && i.start === i.end ? formatTime(i.start_time) : '종일'} ${i.title}`
          const lines = todayItems.slice(0, 4).map(line)
          if (todayItems.length > 4) lines.push(`외 ${todayItems.length - 4}개`)
          if (overdue > 0) lines.push(`밀린 할일 ${overdue}개`)
          await push(userId, {
            title: todayItems.length > 0 ? `오늘 일정 ${todayItems.length}개` : `밀린 할일 ${overdue}개`,
            body: lines.join('\n'),
            url: '/',
            tag: 'morning',
          })
        }
      }
    } catch (e) {
      console.error('사용자 처리 실패', userId, (e as Error).message)
    }
  }

  // 오래된 기록 정리
  await db.from('notification_log').delete().lt('sent_at', new Date(now.getTime() - 3 * 86400_000).toISOString())

  return Response.json({ users: userIds.length, sent })
}
