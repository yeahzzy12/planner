import { addDays } from './date.ts'
import { ruleDates, matchesRule } from './recurrence.ts'
import type { Completion, Occurrence, Routine, RoutineException, Series } from './types.ts'

const key = (routineId: string, date: string) => `${routineId}|${date}`

/** 목표 남은 일정을 찾을 때 최대 몇 년 앞까지 볼지 */
const SEARCH_YEARS = 50

export function buildSeries(
  routines: Routine[],
  exceptions: RoutineException[],
  completions: Completion[],
  today: string,
): Series[] {
  const bySeries = new Map<string, Routine[]>()
  for (const r of routines) bySeries.set(r.series_id, [...(bySeries.get(r.series_id) ?? []), r])

  const exByRoutine = new Map<string, RoutineException[]>()
  for (const e of exceptions) exByRoutine.set(e.routine_id, [...(exByRoutine.get(e.routine_id) ?? []), e])
  const compByRoutine = new Map<string, Completion[]>()
  for (const c of completions) compByRoutine.set(c.routine_id, [...(compByRoutine.get(c.routine_id) ?? []), c])

  const out: Series[] = []
  for (const [id, segs] of bySeries) {
    const segments = [...segs].sort((a, b) => a.start_date.localeCompare(b.start_date))
    const current =
      segments.find((s) => s.start_date <= today && (!s.end_date || s.end_date >= today)) ??
      segments.filter((s) => s.start_date <= today).at(-1) ??
      segments[0]
    const exMap = new Map<string, RoutineException>()
    const comps: Completion[] = []
    for (const s of segments) {
      for (const e of exByRoutine.get(s.id) ?? []) exMap.set(key(s.id, e.date), e)
      comps.push(...(compByRoutine.get(s.id) ?? []))
    }
    comps.sort((a, b) => a.date.localeCompare(b.date) || a.done_at.localeCompare(b.done_at))
    out.push({ id, kind: current.kind, segments, current, completions: comps, exceptions: exMap })
  }
  return out.sort((a, b) => a.current.created_at.localeCompare(b.current.created_at))
}

/** 그 날짜를 담당하는 구간 */
export function segmentFor(series: Series, date: string): Routine | undefined {
  return series.segments.find((s) => s.start_date <= date && (!s.end_date || s.end_date >= date))
}

function scheduledDoneKeys(series: Series): Set<string> {
  return new Set(series.completions.filter((c) => c.scheduled).map((c) => key(c.routine_id, c.date)))
}

/** 예외(이 일정만 수정/삭제)를 적용한 일정 하나. 삭제된 날이면 null */
function makeOccurrence(series: Series, seg: Routine, date: string, done: boolean, today: string): Occurrence | null {
  const ex = series.exceptions.get(key(seg.id, date))
  if (ex?.cancelled) return null
  const allDay = ex?.all_day === true
  return {
    seriesId: series.id,
    routineId: seg.id,
    kind: seg.kind,
    date,
    title: ex?.title ?? seg.title,
    start_time: allDay ? null : ex?.start_time ?? seg.start_time,
    end_time: allDay ? null : ex?.start_time ? ex.end_time : seg.end_time,
    memo: ex?.memo ?? seg.memo,
    tagIds: seg.tagIds,
    done,
    missed: !done && date < today,
    hasException: Boolean(ex),
  }
}

/** 규칙상 예정일 전부 (구간·예외 반영) */
function scheduledInRange(series: Series, from: string, to: string, today: string): Occurrence[] {
  const doneKeys = scheduledDoneKeys(series)
  const out: Occurrence[] = []
  for (const seg of series.segments)
    for (const d of ruleDates(seg, seg.start_date, seg.end_date, from, to)) {
      const occ = makeOccurrence(series, seg, d, doneKeys.has(key(seg.id, d)), today)
      if (occ) out.push(occ)
    }
  return out
}

// ---------------------------------------------------------
// 목표
// ---------------------------------------------------------

export interface GoalProgress {
  count: number
  target: number
  remaining: number
  percent: number
  achieved: boolean
  /** 달성했으면 마지막 기록일 */
  achievedDate: string | null
  /** 남은 횟수만큼의 앞으로 일정 (오늘 포함) */
  planned: Occurrence[]
  /** 예상 완료일 — 남은 일정의 마지막 날. 반복이 없거나 일정이 부족하면 null */
  expectedEnd: string | null
  /** 반복 규칙으로 남은 횟수를 다 채울 수 없음 (종료된 구간 등) */
  shortBy: number
}

export function goalProgress(series: Series, today: string): GoalProgress {
  const target = series.current.target_count ?? 0
  const count = series.completions.length
  const remaining = Math.max(0, target - count)
  const achieved = target > 0 && remaining === 0
  const achievedDate = achieved ? series.completions.at(-1)?.date ?? null : null

  const planned: Occurrence[] = []
  if (remaining > 0) {
    const doneKeys = scheduledDoneKeys(series)
    const limit = addDays(today, 366 * SEARCH_YEARS)
    const lastEnd = series.segments.some((s) => !s.end_date) ? limit : series.segments.map((s) => s.end_date!).sort().at(-1)!
    const hi = lastEnd < limit ? lastEnd : limit
    for (let d = today; d <= hi && planned.length < remaining; d = addDays(d, 1)) {
      const seg = segmentFor(series, d)
      if (!seg || !matchesRule(seg, seg.start_date, d)) continue
      if (doneKeys.has(key(seg.id, d))) continue // 이미 한 날은 남은 일정이 아님
      const occ = makeOccurrence(series, seg, d, false, today)
      if (occ) planned.push(occ)
    }
  }

  return {
    count,
    target,
    remaining,
    percent: target ? Math.min(100, Math.round((count / target) * 100)) : 0,
    achieved,
    achievedDate,
    planned,
    expectedEnd: achieved ? achievedDate : planned.length === remaining ? planned.at(-1)?.date ?? null : null,
    shortBy: remaining - planned.length,
  }
}

// ---------------------------------------------------------
// 공통: 날짜 범위의 일정
// ---------------------------------------------------------

/**
 * [from, to] 안의 일정.
 * - 습관: 규칙상 예정일 전부
 * - 목표: 지난 날은 한 날·놓친 날(달성 전까지), 오늘부터는 한 날 + 남은 횟수만큼의 예정일
 */
export function occurrencesInRange(series: Series, from: string, to: string, today: string): Occurrence[] {
  const all = scheduledInRange(series, from, to, today)
  if (series.kind === 'habit') return all

  const p = goalProgress(series, today)
  const plannedDates = new Set(p.planned.map((o) => o.date))
  return all.filter((o) => {
    if (o.done) return true
    if (o.date < today) return !p.achievedDate || o.date <= p.achievedDate
    return plannedDates.has(o.date)
  })
}

// ---------------------------------------------------------
// 습관: 월간 기록
// ---------------------------------------------------------

export interface MonthRecord {
  done: string[]
  missed: string[]
  upcoming: string[]
  /** 오늘까지의 예정일 중 완료 비율 (예정이 없으면 null) */
  rate: number | null
}

export function habitMonthRecord(series: Series, monthStart: string, monthEnd: string, today: string): MonthRecord {
  const occ = occurrencesInRange(series, monthStart, monthEnd, today)
  const done = occ.filter((o) => o.done).map((o) => o.date)
  const missed = occ.filter((o) => o.missed).map((o) => o.date)
  const upcoming = occ.filter((o) => !o.done && o.date >= today).map((o) => o.date)
  const due = done.length + missed.length
  return { done, missed, upcoming, rate: due ? Math.round((done.length / due) * 100) : null }
}
