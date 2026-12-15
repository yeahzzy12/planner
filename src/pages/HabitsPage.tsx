import { useMemo, useState, type CSSProperties } from 'react'
import { DayPicker } from 'react-day-picker'
import { ko } from 'react-day-picker/locale'
import 'react-day-picker/style.css'
import { addMonths, endOfMonth, startOfMonth } from 'date-fns'
import Icon from '../components/Icon'
import TagChip from '../components/TagChip'
import RoutineEditor from '../features/routines/RoutineEditor'
import { useRoutines } from '../features/routines/useRoutines'
import { useOccurrenceDialog } from '../features/routines/useOccurrenceActions'
import TagFilter from '../features/tags/TagFilter'
import { useTags } from '../features/tags/tagsContext'
import { formatTimeRange, parseISO, toISO, todayISO } from '../lib/date'
import { describeRule } from '../lib/recurrence'
import { habitMonthRecord, occurrencesInRange } from '../lib/schedule'
import { matchesTagFilter } from '../lib/tagFilter'
import { NO_TAG_COLOR, type Series } from '../lib/types'

type Editing = { mode: 'new' } | { mode: 'edit'; id: string } | null

export default function HabitsPage() {
  const api = useRoutines()
  const { series, loading, error, createRoutine, updateSeries, deleteSeries, setOccurrenceDone } = api
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const { filter, setFilter } = useTags()
  const [editing, setEditing] = useState<Editing>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const { openOccurrence, dialog } = useOccurrenceDialog(api, (s) => setEditing({ mode: 'edit', id: s.id }))

  const today = todayISO()
  const habits = useMemo(
    () => series.filter((s) => s.kind === 'habit' && matchesTagFilter(s.current.tagIds, filter)),
    [series, filter],
  )
  const ended = (s: Series) => {
    const end = s.segments.at(-1)!.end_date
    return Boolean(end && end < today)
  }
  const active = habits.filter((s) => !ended(s))
  const finished = habits.filter(ended)
  const editingSeries = editing?.mode === 'edit' ? series.find((s) => s.id === editing.id) ?? null : null
  const isThisMonth = toISO(month).slice(0, 7) === today.slice(0, 7)

  const card = (s: Series) => (
    <HabitCard
      key={s.id}
      series={s}
      month={month}
      today={today}
      onEdit={() => setEditing({ mode: 'edit', id: s.id })}
      onOpenDay={openOccurrence}
      onToggleToday={async (occ, done) => setActionError(await setOccurrenceDone(occ, done))}
    />
  )

  return (
    <div className="page page-wide">
      <header className="page-header">
        <h1>습관</h1>
        <button className="btn btn-primary" onClick={() => setEditing({ mode: 'new' })}>
          <Icon name="plus" size={18} /> 습관
        </button>
      </header>

      <div className="month-nav">
        <button className="icon-btn" aria-label="이전 달" onClick={() => setMonth((m) => addMonths(m, -1))}>‹</button>
        <strong>{month.getFullYear()}년 {month.getMonth() + 1}월</strong>
        <button className="icon-btn" aria-label="다음 달" onClick={() => setMonth((m) => addMonths(m, 1))}>›</button>
        {!isThisMonth && <button className="btn btn-ghost btn-sm" onClick={() => setMonth(startOfMonth(parseISO(today)))}>이번 달</button>}
      </div>

      <TagFilter value={filter} onChange={setFilter} />

      {(error || actionError) && <p className="form-error">{error ? `습관을 불러오지 못했어요: ${error}` : actionError}</p>}

      {loading ? (
        <div className="empty">불러오는 중…</div>
      ) : habits.length === 0 ? (
        <div className="empty">
          {filter.length ? '고른 태그의 습관이 없어요.' : '"+ 습관"으로 첫 습관을 만들어 보세요.'}
        </div>
      ) : (
        <>
          <div className="card-grid">{active.map(card)}</div>
          {finished.length > 0 && (
            <section className="group">
              <h2 className="group-title">종료된 습관 <span className="count">{finished.length}</span></h2>
              <div className="card-grid">{finished.map(card)}</div>
            </section>
          )}
        </>
      )}

      {editing && (
        <RoutineEditor
          key={editing.mode === 'edit' ? editing.id : 'new'}
          kind="habit"
          series={editingSeries}
          onClose={() => setEditing(null)}
          onSave={(input) => (editingSeries ? updateSeries(editingSeries, input) : createRoutine('habit', input))}
          onDelete={editingSeries ? () => deleteSeries(editingSeries) : undefined}
        />
      )}
      {dialog}
    </div>
  )
}

interface CardProps {
  series: Series
  month: Date
  today: string
  onEdit: () => void
  onOpenDay: (occ: ReturnType<typeof occurrencesInRange>[number]) => void
  onToggleToday: (occ: ReturnType<typeof occurrencesInRange>[number], done: boolean) => void
}

function HabitCard({ series, month, today, onEdit, onOpenDay, onToggleToday }: CardProps) {
  const { tagById } = useTags()
  const cur = series.current
  const tags = cur.tagIds.map((id) => tagById.get(id)).filter((t) => t !== undefined)
  const color = tags[0]?.color ?? NO_TAG_COLOR

  const from = toISO(month)
  const to = toISO(endOfMonth(month))
  const occs = useMemo(() => occurrencesInRange(series, from, to, today), [series, from, to, today])
  const byDate = useMemo(() => new Map(occs.map((o) => [o.date, o])), [occs])
  const rec = useMemo(() => habitMonthRecord(series, from, to, today), [series, from, to, today])
  const todayOcc = occurrencesInRange(series, today, today, today)[0]

  const dates = (xs: string[]) => xs.map(parseISO)

  return (
    <article className="card habit-card" style={{ '--habit-color': color } as CSSProperties}>
      <header className="habit-head">
        <button type="button" className="habit-title" onClick={onEdit}>
          <span className="tag-dot" style={{ background: color }} />
          <span>{cur.title}</span>
        </button>
        {todayOcc && (
          <button
            type="button"
            className={`today-check${todayOcc.done ? ' on' : ''}`}
            onClick={() => onToggleToday(todayOcc, !todayOcc.done)}
            aria-pressed={todayOcc.done}
          >
            {todayOcc.done ? '✓ 오늘 완료' : '오늘 하기'}
          </button>
        )}
      </header>
      <p className="habit-meta">
        {describeRule(cur)} · {formatTimeRange(cur.start_time, cur.end_time)}
      </p>
      {tags.length > 0 && <div className="item-tags">{tags.map((t) => <TagChip key={t.id} name={t.name} color={t.color} />)}</div>}

      <DayPicker
        className="habit-cal"
        locale={ko}
        weekStartsOn={0}
        month={month}
        hideNavigation
        disableNavigation
        modifiers={{
          done: dates(rec.done),
          missed: dates(rec.missed),
          upcoming: dates(rec.upcoming),
          scheduled: (d: Date) => byDate.has(toISO(d)),
        }}
        modifiersClassNames={{ done: 'rec-done', missed: 'rec-missed', upcoming: 'rec-upcoming', scheduled: 'rec-scheduled' }}
        onDayClick={(d: Date) => {
          const occ = byDate.get(toISO(d))
          if (occ) onOpenDay(occ)
        }}
      />

      <footer className="habit-foot">
        <span className="legend"><i className="lg-done" /> 완료 {rec.done.length}</span>
        <span className="legend"><i className="lg-missed" /> 못 함 {rec.missed.length}</span>
        <span className="legend"><i className="lg-upcoming" /> 남음 {rec.upcoming.length}</span>
        <span className="rate">{rec.rate === null ? '—' : `달성률 ${rec.rate}%`}</span>
      </footer>
    </article>
  )
}
