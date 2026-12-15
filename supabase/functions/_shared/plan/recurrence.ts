import { differenceInCalendarMonths, differenceInCalendarWeeks, getDaysInMonth } from 'date-fns'
import { addDays, parseISO } from './date.ts'
import type { RepeatRule } from './types.ts'

export type RepeatChoice = 'none' | 'weekly' | 'monthly' | 'quarterly' | 'yearly'

export const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토']
export const WEEK_LABELS = ['', '첫째', '둘째', '셋째', '넷째', '마지막']

/** 매월·매년: 그 달의 날짜 규칙에 맞는지 (없는 날짜는 말일로) */
function matchesMonthDay(rule: RepeatRule, d: Date): boolean {
  const dim = getDaysInMonth(d)
  if (rule.month_mode === 'weekday') {
    if (rule.month_weekday === null || rule.month_week === null) return false
    if (d.getDay() !== rule.month_weekday) return false
    return rule.month_week === 5 ? d.getDate() + 7 > dim : Math.ceil(d.getDate() / 7) === rule.month_week
  }
  if (rule.month_day === null) return false
  return d.getDate() === Math.min(rule.month_day, dim)
}

/**
 * date 가 반복 규칙에 해당하는지.
 * anchor(시작일)부터 N주/N개월/N년 간격을 센다.
 */
export function matchesRule(rule: RepeatRule, anchor: string, date: string): boolean {
  if (!rule.repeat_freq || date < anchor) return false
  const d = parseISO(date)
  const a = parseISO(anchor)
  const n = Math.max(1, rule.repeat_interval || 1)
  switch (rule.repeat_freq) {
    case 'weekly':
      if (!rule.weekdays.includes(d.getDay())) return false
      return differenceInCalendarWeeks(d, a, { weekStartsOn: 0 }) % n === 0
    case 'monthly':
      if (differenceInCalendarMonths(d, a) % n !== 0) return false
      return matchesMonthDay(rule, d)
    case 'yearly':
      if (d.getMonth() + 1 !== rule.year_month) return false
      if ((d.getFullYear() - a.getFullYear()) % n !== 0) return false
      return matchesMonthDay(rule, d)
  }
}

/** [from, to] 안에서 규칙에 맞는 날짜들 (start~end 구간 안만) */
export function ruleDates(
  rule: RepeatRule,
  start: string,
  end: string | null,
  from: string,
  to: string,
): string[] {
  if (!rule.repeat_freq) return []
  const lo = from > start ? from : start
  const hi = end && end < to ? end : to
  const out: string[] = []
  for (let d = lo; d <= hi; d = addDays(d, 1)) if (matchesRule(rule, start, d)) out.push(d)
  return out
}

/** "매주 월·수·금", "2주마다 토", "매월 15일", "분기마다 마지막 금요일", "매년 3월 2일" */
export function describeRule(rule: RepeatRule): string {
  const n = Math.max(1, rule.repeat_interval || 1)
  const dayPart = () =>
    rule.month_mode === 'weekday'
      ? `${WEEK_LABELS[rule.month_week ?? 1]} ${WEEKDAY_LABELS[rule.month_weekday ?? 0]}요일`
      : `${rule.month_day ?? 1}일`
  switch (rule.repeat_freq) {
    case null:
      return '반복 없음'
    case 'weekly': {
      const days = [...rule.weekdays].sort().map((w) => WEEKDAY_LABELS[w])
      const dayText = days.length === 7 ? '매일' : days.join('·')
      if (n === 1) return days.length === 7 ? '매일' : `매주 ${dayText}`
      return `${n}주마다 ${dayText}`
    }
    case 'monthly':
      if (n === 1) return `매월 ${dayPart()}`
      if (n === 3) return `분기마다 ${dayPart()}`
      if (n === 6) return `반년마다 ${dayPart()}`
      return `${n}개월마다 ${dayPart()}`
    case 'yearly':
      return `${n === 1 ? '매년' : `${n}년마다`} ${rule.year_month}월 ${dayPart()}`
  }
}

/** 시작일 기준 기본값 */
export function defaultRule(startDate: string, choice: RepeatChoice = 'weekly'): RepeatRule {
  const d = parseISO(startDate)
  const base: RepeatRule = {
    repeat_freq: null, repeat_interval: 1, weekdays: [], month_mode: null, month_day: null,
    month_week: null, month_weekday: null, year_month: null,
  }
  switch (choice) {
    case 'none':
      return base
    case 'weekly':
      return { ...base, repeat_freq: 'weekly', weekdays: [d.getDay()] }
    case 'monthly':
    case 'quarterly':
      return { ...base, repeat_freq: 'monthly', repeat_interval: choice === 'quarterly' ? 3 : 1, month_mode: 'day', month_day: d.getDate() }
    case 'yearly':
      return { ...base, repeat_freq: 'yearly', month_mode: 'day', month_day: d.getDate(), year_month: d.getMonth() + 1 }
  }
}
