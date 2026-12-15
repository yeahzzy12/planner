/** 날짜는 로컬 기준 'YYYY-MM-DD' 문자열로 다룬다 (DB date 와 같은 형식). */

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

export function toISO(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseISO(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function todayISO(): string {
  return toISO(new Date())
}

export function addDays(s: string, n: number): string {
  const d = parseISO(s)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

/** 12월 15일 (화) — 올해가 아니면 연도 포함 */
export function formatDate(s: string, withWeekday = true): string {
  const d = parseISO(s)
  const thisYear = new Date().getFullYear()
  const base = `${d.getFullYear() !== thisYear ? `${d.getFullYear()}년 ` : ''}${d.getMonth() + 1}월 ${d.getDate()}일`
  return withWeekday ? `${base} (${WEEKDAYS[d.getDay()]})` : base
}

/** 오늘 / 내일 / 어제 또는 날짜 */
export function relativeDateLabel(s: string): string {
  const t = todayISO()
  if (s === t) return '오늘'
  if (s === addDays(t, 1)) return '내일'
  if (s === addDays(t, -1)) return '어제'
  return formatDate(s)
}

export function formatDateRange(start: string, end: string | null): string {
  if (!end || end === start) return formatDate(start)
  return `${formatDate(start)} ~ ${formatDate(end)}`
}

/** DB time('07:30:00') → '오전 7:30' */
export function formatTime(t: string | null): string {
  if (!t) return ''
  const [hh, mm] = t.split(':').map(Number)
  const ampm = hh < 12 ? '오전' : '오후'
  const h12 = hh % 12 === 0 ? 12 : hh % 12
  return `${ampm} ${h12}:${String(mm).padStart(2, '0')}`
}

export function formatTimeRange(start: string | null, end: string | null): string {
  if (!start) return '종일'
  return end ? `${formatTime(start)} ~ ${formatTime(end)}` : formatTime(start)
}

/** <input type="time"> 값('07:30')과 DB 값('07:30:00') 맞추기 */
export function timeInputValue(t: string | null): string {
  return t ? t.slice(0, 5) : ''
}
