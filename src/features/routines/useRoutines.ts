import { useCallback, useEffect, useMemo, useState } from 'react'
import { db, dbErrorMessage } from '../../lib/supabase'
import { useRefreshOnFocus } from '../../lib/useRefreshOnFocus'
import { addDays, todayISO } from '../../lib/date'
import { buildSeries, segmentFor } from '../../lib/schedule'
import { matchesRule } from '../../lib/recurrence'
import type { Completion, Occurrence, Routine, RoutineException, RoutineInput, RoutineKind, Series } from '../../lib/types'

type Row = Omit<Routine, 'tagIds'> & { routine_tags: { tag_id: string; position: number }[] }

function fromRow({ routine_tags, ...rest }: Row): Routine {
  return { ...rest, tagIds: [...routine_tags].sort((a, b) => a.position - b.position).map((t) => t.tag_id) }
}

/** 반복 일정에 영향을 주는 값 — 바뀌면 "오늘부터/이후" 새 구간으로 나눈다 */
const SCHEDULE_FIELDS = [
  'repeat_freq', 'repeat_interval', 'weekdays', 'month_mode', 'month_day', 'month_week', 'month_weekday',
  'year_month', 'start_time', 'end_time', 'end_date',
] as const
/** 습관/목표 자체를 나타내는 값 — 모든 구간에 같이 적용 */
const IDENTITY_FIELDS = ['title', 'memo', 'target_count', 'unit'] as const

type ScheduleFields = Partial<Pick<RoutineInput, (typeof SCHEDULE_FIELDS)[number] | 'title' | 'memo'>>

function check<T>(res: { error: { message: string } | null; data?: T | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

/** 규칙 종류에 맞지 않는 값은 비워서 저장 (DB 제약과 맞춤) */
function normalize<T extends Partial<RoutineInput>>(v: T): T {
  const out = { ...v }
  if ('repeat_freq' in out) {
    const f = out.repeat_freq
    if (f !== 'weekly') out.weekdays = []
    if (f !== 'monthly' && f !== 'yearly') {
      out.month_mode = null
      out.month_day = null
      out.month_week = null
      out.month_weekday = null
    } else if (out.month_mode === 'day') {
      out.month_week = null
      out.month_weekday = null
    } else if (out.month_mode === 'weekday') out.month_day = null
    if (f !== 'yearly') out.year_month = null
    if (!f) out.repeat_interval = 1
  }
  if ('start_time' in out && !out.start_time) out.end_time = null
  return out
}

function routineRow(r: Routine | RoutineInput): Omit<RoutineInput, 'tagIds'> {
  return {
    title: r.title, memo: r.memo, target_count: r.target_count, unit: r.unit,
    start_time: r.start_time, end_time: r.end_time, start_date: r.start_date, end_date: r.end_date,
    repeat_freq: r.repeat_freq, repeat_interval: r.repeat_interval, weekdays: r.weekdays, month_mode: r.month_mode,
    month_day: r.month_day, month_week: r.month_week, month_weekday: r.month_weekday, year_month: r.year_month,
  }
}

async function replaceTags(routineId: string, tagIds: string[]) {
  check(await db().from('routine_tags').delete().eq('routine_id', routineId))
  if (tagIds.length)
    check(await db().from('routine_tags').insert(tagIds.map((tag_id, position) => ({ routine_id: routineId, tag_id, position }))))
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/**
 * D 날짜부터 새 설정 적용 ("이후 일정 모두").
 * D 이전 일정과 완료 기록은 그대로 두고, D 부터는 새 구간이 담당한다.
 */
async function splitFrom(series: Series, date: string, fields: ScheduleFields, tagIds?: string[]) {
  const segs = series.segments
  let D = date
  let R = segmentFor(series, D)
  if (!R) {
    // 시작 전이면 첫 구간, 이미 끝난 습관이면 마지막 구간을 그대로 고친다
    R = D < segs[0].start_date ? segs[0] : segs.filter((s) => s.start_date <= D).at(-1)!
    D = R.start_date
  }
  const later = segs.filter((s) => s.start_date > R.start_date)
  const finalEnd = 'end_date' in fields ? fields.end_date ?? null : (later.at(-1) ?? R).end_date
  const merged = normalize({ ...routineRow(R), ...fields, end_date: finalEnd })

  let targetId = R.id
  if (D <= R.start_date) {
    check(await db().from('routines').update(merged).eq('id', R.id))
    if (tagIds) await replaceTags(R.id, tagIds)
  } else {
    const created = check<{ id: string }>(
      await db().from('routines')
        .insert({ ...merged, kind: R.kind, series_id: series.id, start_date: D })
        .select('id').single(),
    )
    targetId = created.id
    await replaceTags(targetId, tagIds ?? R.tagIds)
    // D 이후 완료 기록·삭제한 날은 새 구간으로 옮긴다
    check(await db().from('completions').update({ routine_id: targetId }).eq('routine_id', R.id).gte('date', D))
    check(await db().from('routine_exceptions').update({ routine_id: targetId }).eq('routine_id', R.id).eq('cancelled', true).gte('date', D))
    check(await db().from('routines').update({ end_date: addDays(D, -1) }).eq('id', R.id))
  }

  const laterIds = later.map((s) => s.id)
  if (laterIds.length) {
    check(await db().from('completions').update({ routine_id: targetId }).in('routine_id', laterIds))
    check(await db().from('routine_exceptions').update({ routine_id: targetId }).in('routine_id', laterIds).eq('cancelled', true))
    check(await db().from('routines').delete().in('id', laterIds))
  }
  // D 이후 "이 일정만 수정"한 내용은 새 설정으로 덮는다 (삭제한 날은 유지)
  check(await db().from('routine_exceptions').delete().eq('routine_id', targetId).eq('cancelled', false).gte('date', D))
}

export type Scope = 'one' | 'following'

export interface OccurrenceChanges {
  title: string
  start_time: string | null
  end_time: string | null
  memo: string
}

export function useRoutines() {
  const [routines, setRoutines] = useState<Routine[]>([])
  const [exceptions, setExceptions] = useState<RoutineException[]>([])
  const [completions, setCompletions] = useState<Completion[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    const [r, e, c] = await Promise.all([
      db().from('routines').select('*, routine_tags(tag_id, position)'),
      db().from('routine_exceptions').select('*'),
      db().from('completions').select('*'),
    ])
    const err = r.error ?? e.error ?? c.error
    if (err) setError(dbErrorMessage(err.message))
    else {
      setRoutines((r.data as Row[]).map(fromRow))
      setExceptions(e.data as RoutineException[])
      setCompletions(c.data as Completion[])
      setError(null)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 최초 로드
    reload()
  }, [reload])
  useRefreshOnFocus(reload)

  const today = todayISO()
  const series = useMemo(() => buildSeries(routines, exceptions, completions, today), [routines, exceptions, completions, today])

  /** 실행 후 다시 불러온다. 실패하면 메시지 반환 */
  const run = useCallback(
    async (fn: () => Promise<void>): Promise<string | null> => {
      try {
        await fn()
        return null
      } catch (e) {
        return e instanceof Error ? e.message : String(e)
      } finally {
        await reload()
      }
    },
    [reload],
  )

  const createRoutine = useCallback(
    (kind: RoutineKind, input: RoutineInput) =>
      run(async () => {
        const created = check<{ id: string }>(
          await db().from('routines').insert({ ...normalize(routineRow(input)), kind }).select('id').single(),
        )
        await replaceTags(created.id, input.tagIds)
      }),
    [run],
  )

  /**
   * 목록에서 수정: 이름·메모·태그·목표 횟수는 전체에, 반복·시간 변경은 오늘부터 적용.
   * 아직 시작 전이면 그대로 고친다.
   */
  const updateSeries = useCallback(
    (s: Series, input: RoutineInput) =>
      run(async () => {
        const cur = s.current
        const next = normalize(routineRow(input))
        const notStarted = s.segments.length === 1 && cur.start_date >= today && s.completions.length === 0
        if (notStarted) {
          check(await db().from('routines').update(next).eq('id', cur.id))
          await replaceTags(cur.id, input.tagIds)
          return
        }
        const schedule: ScheduleFields = {}
        for (const f of SCHEDULE_FIELDS) if (!same(next[f], cur[f])) Object.assign(schedule, { [f]: next[f] })
        if (Object.keys(schedule).length) {
          // 반복 규칙을 바꾸면 관련 값을 함께 넘긴다
          if (SCHEDULE_FIELDS.some((f) => f !== 'end_date' && f in schedule))
            for (const f of SCHEDULE_FIELDS) if (f !== 'end_date') Object.assign(schedule, { [f]: next[f] })
          await splitFrom(s, today, schedule)
        }
        const identity: Record<string, unknown> = {}
        for (const f of IDENTITY_FIELDS) identity[f] = next[f]
        check(await db().from('routines').update(identity).eq('series_id', s.id))
        const segIds = (check<{ id: string }[]>(await db().from('routines').select('id').eq('series_id', s.id))).map((x) => x.id)
        for (const id of segIds) await replaceTags(id, input.tagIds)
      }),
    [run, today],
  )

  const deleteSeries = useCallback(
    (s: Series) => run(async () => void check(await db().from('routines').delete().eq('series_id', s.id))),
    [run],
  )

  /** 완료 체크 / 해제 (예정된 날) — 화면 먼저 바꾼다 */
  const setOccurrenceDone = useCallback(async (occ: Occurrence, done: boolean): Promise<string | null> => {
    const temp: Completion = { id: `temp-${occ.routineId}-${occ.date}`, routine_id: occ.routineId, date: occ.date, scheduled: true, done_at: new Date().toISOString() }
    const prev = completions
    setCompletions((cs) =>
      done ? [...cs, temp] : cs.filter((c) => !(c.routine_id === occ.routineId && c.date === occ.date && c.scheduled)),
    )
    const res = done
      ? await db().from('completions').insert({ routine_id: occ.routineId, date: occ.date, scheduled: true }).select().single()
      : await db().from('completions').delete().eq('routine_id', occ.routineId).eq('date', occ.date).eq('scheduled', true)
    if (res.error && !(done && res.error.message.includes('duplicate'))) {
      setCompletions(prev)
      return res.error.message
    }
    if (done && res.data) setCompletions((cs) => cs.map((c) => (c.id === temp.id ? (res.data as Completion) : c)))
    return null
  }, [completions])

  /** 목표: +1 기록. 그날이 아직 안 한 예정일이면 그 예정을 완료로, 아니면 예정 외 기록 */
  const addRecord = useCallback(
    (s: Series, date: string) =>
      run(async () => {
        const seg = segmentFor(s, date) ?? s.current
        const isPlannedDay =
          matchesRule(seg, seg.start_date, date) &&
          !s.exceptions.get(`${seg.id}|${date}`)?.cancelled &&
          !s.completions.some((c) => c.routine_id === seg.id && c.date === date && c.scheduled)
        check(await db().from('completions').insert({ routine_id: seg.id, date, scheduled: isPlannedDay }))
      }),
    [run],
  )

  const deleteCompletion = useCallback(
    (id: string) => run(async () => void check(await db().from('completions').delete().eq('id', id))),
    [run],
  )

  /** 상세에서 날짜 하나 수정 — 이 일정만 / 이후 일정 모두 */
  const editOccurrence = useCallback(
    (s: Series, occ: Occurrence, ch: OccurrenceChanges, scope: Scope) =>
      run(async () => {
        const seg = s.segments.find((x) => x.id === occ.routineId)!
        if (scope === 'following') {
          await splitFrom(s, occ.date, { title: ch.title, memo: ch.memo, start_time: ch.start_time, end_time: ch.start_time ? ch.end_time : null })
          return
        }
        const ex = {
          routine_id: seg.id,
          date: occ.date,
          cancelled: false,
          title: ch.title !== seg.title ? ch.title : null,
          memo: ch.memo !== seg.memo ? ch.memo : null,
          all_day: !ch.start_time && Boolean(seg.start_time) ? true : null,
          start_time: ch.start_time && (ch.start_time !== seg.start_time || ch.end_time !== seg.end_time) ? ch.start_time : null,
          end_time: ch.start_time && (ch.start_time !== seg.start_time || ch.end_time !== seg.end_time) ? ch.end_time : null,
        }
        const nothing = !ex.title && ex.memo === null && !ex.all_day && !ex.start_time
        if (nothing) check(await db().from('routine_exceptions').delete().eq('routine_id', seg.id).eq('date', occ.date))
        else check(await db().from('routine_exceptions').upsert(ex, { onConflict: 'routine_id,date' }))
      }),
    [run],
  )

  /** 상세에서 날짜 하나 삭제 — 이 일정만 / 이후 일정 모두 */
  const deleteOccurrence = useCallback(
    (s: Series, occ: Occurrence, scope: Scope) =>
      run(async () => {
        const seg = s.segments.find((x) => x.id === occ.routineId)!
        if (scope === 'one') {
          check(await db().from('completions').delete().eq('routine_id', seg.id).eq('date', occ.date).eq('scheduled', true))
          check(await db().from('routine_exceptions').upsert(
            { routine_id: seg.id, date: occ.date, cancelled: true, title: null, memo: null, start_time: null, end_time: null, all_day: null },
            { onConflict: 'routine_id,date' },
          ))
          return
        }
        const later = s.segments.filter((x) => x.start_date > seg.start_date).map((x) => x.id)
        if (later.length) check(await db().from('routines').delete().in('id', later))
        if (occ.date <= seg.start_date) {
          check(await db().from('routines').delete().eq('id', seg.id))
        } else {
          check(await db().from('completions').delete().eq('routine_id', seg.id).gte('date', occ.date))
          check(await db().from('routine_exceptions').delete().eq('routine_id', seg.id).gte('date', occ.date))
          check(await db().from('routines').update({ end_date: addDays(occ.date, -1) }).eq('id', seg.id))
        }
      }),
    [run],
  )

  return {
    series, loading, error, reload,
    createRoutine, updateSeries, deleteSeries,
    setOccurrenceDone, addRecord, deleteCompletion,
    editOccurrence, deleteOccurrence,
  }
}
