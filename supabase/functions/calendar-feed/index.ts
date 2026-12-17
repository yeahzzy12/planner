// 할일을 캘린더 구독 파일(.ics)로 내보내기 — 아이폰 캘린더 앱·위젯에서 보기 위한 것
//
// 주소: https://<프로젝트>.supabase.co/functions/v1/calendar-feed?token=<구독 토큰>
//   &format=json 을 붙이면 Scriptable 위젯(한 달 보기)용 JSON 을 돌려준다
// 토큰은 앱(알림 화면)에서 만들고 calendar_feeds 테이블에 저장된다. 토큰을 아는 사람은
// 할일 제목·메모를 볼 수 있으므로 길고 무작위이며, 앱에서 언제든 바꾸거나 끌 수 있다.
//
// - 완료하지 않은 할일만 넣는다 (달력 기본 보기와 같게)
// - 시각은 "떠 있는 시각"(시간대 없음)으로 넣어서 휴대폰 시간대 그대로 보인다
// SUPABASE_URL, SUPABASE_SECRET_KEYS(또는 SUPABASE_SERVICE_ROLE_KEY) 는 Supabase 가 자동으로 넣어준다.

import { createClient } from '@supabase/supabase-js'
import { addDays } from '../_shared/plan/date.ts'
import { holidaysInRange } from '../_shared/plan/holidays.ts'

/** 이만큼 지난 할일까지만 (밀린 할일이 너무 많이 쌓이지 않게) */
const PAST_DAYS = 60
/** 이만큼 앞의 할일까지 */
const FUTURE_DAYS = 400

interface TodoRow {
  id: string
  title: string
  start_date: string
  end_date: string | null
  start_time: string | null
  end_time: string | null
  memo: string
  updated_at: string
  todo_tags?: { tag_id: string; position: number }[]
}

/** 태그가 없을 때 쓰는 기본 회색 (앱과 같음) */
const NO_TAG_COLOR = '#9B9BA0'

const env = (k: string) => {
  const v = Deno.env.get(k)
  if (!v) throw new Error(`${k} 비밀값이 없습니다`)
  return v
}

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

function todayIn(timezone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date())
  } catch {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date())
  }
}

// ---------------------------------------------------------
// iCalendar 만들기
// ---------------------------------------------------------
const icsDate = (d: string) => d.replaceAll('-', '')
const icsDateTime = (d: string, minutes: number) =>
  `${icsDate(d)}T${String(Math.floor(minutes / 60)).padStart(2, '0')}${String(minutes % 60).padStart(2, '0')}00`
const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const utcStamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')

function escapeText(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** 한 줄은 75바이트까지 — 넘으면 줄을 접는다 (한글이 잘리지 않게 글자 단위로) */
function fold(line: string): string {
  const enc = new TextEncoder()
  const out: string[] = []
  let cur = ''
  let bytes = 0
  for (const ch of line) {
    const n = enc.encode(ch).length
    if (bytes + n > (out.length ? 74 : 75)) {
      out.push(cur)
      cur = ''
      bytes = 0
    }
    cur += ch
    bytes += n
  }
  out.push(cur)
  return out.join('\r\n ')
}

/** 날짜 + 분(0~) 을 날짜 + 하루 안의 분으로 맞춘다 */
function normalize(date: string, minutes: number): [string, number] {
  const days = Math.floor(minutes / 1440)
  return [days ? addDays(date, days) : date, minutes - days * 1440]
}

function eventLines(t: TodoRow): string[] {
  const lines = [
    'BEGIN:VEVENT',
    `UID:todo-${t.id}@planner`,
    `DTSTAMP:${utcStamp(t.updated_at)}`,
    `LAST-MODIFIED:${utcStamp(t.updated_at)}`,
    `SUMMARY:${escapeText(t.title)}`,
  ]
  const endDate = t.end_date ?? t.start_date
  if (!t.start_time) {
    // 종일 (기간 할일이면 여러 날) — 끝 날짜는 다음 날로 적는 것이 규칙
    lines.push(`DTSTART;VALUE=DATE:${icsDate(t.start_date)}`, `DTEND;VALUE=DATE:${icsDate(addDays(endDate, 1))}`)
  } else {
    const startMin = toMinutes(t.start_time)
    let [eDate, eMin] = t.end_time ? [endDate, toMinutes(t.end_time)] : normalize(t.start_date, startMin + 60)
    // 끝이 시작보다 빠르면(잘못 들어간 값) 1시간짜리로
    if (eDate < t.start_date || (eDate === t.start_date && eMin <= startMin)) [eDate, eMin] = normalize(t.start_date, startMin + 60)
    lines.push(`DTSTART:${icsDateTime(t.start_date, startMin)}`, `DTEND:${icsDateTime(eDate, eMin)}`)
  }
  if (t.memo.trim()) lines.push(`DESCRIPTION:${escapeText(t.memo.trim())}`)
  lines.push('END:VEVENT')
  return lines
}

function buildCalendar(todos: TodoRow[]): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//planner//todo feed//KO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:플래너 할일',
    'REFRESH-INTERVAL;VALUE=DURATION:PT15M',
    'X-PUBLISHED-TTL:PT15M',
    ...todos.flatMap(eventLines),
    'END:VCALENDAR',
  ]
  return lines.map(fold).join('\r\n') + '\r\n'
}

// ---------------------------------------------------------

async function handle(req: Request): Promise<Response> {
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('GET 만 됩니다', { status: 405 })
  const params = new URL(req.url).searchParams
  const token = params.get('token') ?? ''
  const asJson = params.get('format') === 'json'
  if (!/^[0-9a-f]{40,128}$/.test(token)) return new Response('구독 주소가 올바르지 않아요', { status: 404 })

  const db = createClient(env('SUPABASE_URL'), adminKey(), { auth: { persistSession: false } })
  const feed = await db.from('calendar_feeds').select('user_id').eq('token', token).maybeSingle()
  if (feed.error) throw feed.error
  // 토큰을 바꿨거나 구독을 끈 경우
  if (!feed.data) return new Response('구독이 꺼졌거나 주소가 바뀌었어요', { status: 404 })
  const userId = feed.data.user_id as string

  const st = await db.from('notification_settings').select('timezone').eq('user_id', userId).maybeSingle()
  const today = todayIn((st.data?.timezone as string | undefined) ?? 'Asia/Seoul')
  const from = addDays(today, -PAST_DAYS)

  const res = await db
    .from('todos')
    .select('id, title, start_date, end_date, start_time, end_time, memo, updated_at, todo_tags(tag_id, position)')
    .eq('user_id', userId)
    .eq('done', false)
    .lte('start_date', addDays(today, FUTURE_DAYS))
    .or(`start_date.gte.${from},end_date.gte.${from}`)
    .order('start_date')
    .limit(2000)
  if (res.error) throw res.error

  const todos = res.data as TodoRow[]
  if (asJson) {
    const tags = await db.from('tags').select('id, color').eq('user_id', userId)
    if (tags.error) throw tags.error
    const colorOf = new Map((tags.data as { id: string; color: string }[]).map((t) => [t.id, t.color]))
    const items = todos.map((t) => {
      const first = [...(t.todo_tags ?? [])].sort((a, b) => a.position - b.position)[0]
      return {
        title: t.title,
        start: t.start_date,
        end: t.end_date ?? t.start_date,
        start_time: t.start_time?.slice(0, 5) ?? null,
        color: (first && colorOf.get(first.tag_id)) || NO_TAG_COLOR,
      }
    })
    const holidays = holidaysInRange(addDays(today, -PAST_DAYS), addDays(today, FUTURE_DAYS))
    return new Response(JSON.stringify({ today, items, holidays }), {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache, no-store' },
    })
  }

  return new Response(req.method === 'HEAD' ? null : buildCalendar(todos), {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="planner-todos.ics"',
      'Cache-Control': 'no-cache, no-store',
    },
  })
}

Deno.serve(async (req) => {
  try {
    return await handle(req)
  } catch (e) {
    console.error('캘린더 구독 실패', e instanceof Error ? e.message : e)
    return new Response('잠시 후 다시 시도해 주세요', { status: 500 })
  }
})
