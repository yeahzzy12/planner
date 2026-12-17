import { useEffect, useMemo, useState } from 'react'
import Icon from '../components/Icon'
import { useTodos } from '../features/todos/useTodos'
import { useRoutines } from '../features/routines/useRoutines'
import { usePlanEditors } from '../features/plan/usePlanEditors'
import PlanItemRow from '../features/plan/PlanItemRow'
import DayTimeline from '../features/plan/DayTimeline'
import { hourLabel } from '../lib/timeLayout'
import Dialog from '../components/Dialog'
import TagFilter from '../features/tags/TagFilter'
import { useTags } from '../features/tags/tagsContext'
import { addDays, formatDate, todayISO } from '../lib/date'
import { collectItems, compareItems, itemsOnDate, todoItem, type PlanItem } from '../lib/planItems'
import { matchesTagFilter } from '../lib/tagFilter'
import { holidayName } from '../lib/holidays'

/** 시간대 표시 범위 (시작 시 ~ 끝 시, 끝 미포함). 범위 밖 항목이 있으면 그만큼 늘어난다. 기기에 저장 */
interface HourRange {
  start: number
  end: number
}
const DEFAULT_RANGE: HourRange = { start: 8, end: 21 }
const RANGE_KEY = 'planner.dailyHours'

function loadRange(): HourRange {
  try {
    const v = JSON.parse(localStorage.getItem(RANGE_KEY) ?? 'null') as Partial<HourRange> | null
    const start = Number(v?.start)
    const end = Number(v?.end)
    if (Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end <= 24 && start < end) return { start, end }
  } catch {
    // 기본값
  }
  return DEFAULT_RANGE
}

const endLabel = (h: number) => (h === 24 ? '자정 (오전 12시)' : hourLabel(h))

/** 1분마다 바뀌는 현재 시각 (분 단위) */
function useNowMinutes(): number {
  const read = () => {
    const d = new Date()
    return d.getHours() * 60 + d.getMinutes()
  }
  const [now, setNow] = useState(read)
  useEffect(() => {
    const id = window.setInterval(() => setNow(read()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  return now
}

export default function DailyPage() {
  const todosApi = useTodos()
  const routinesApi = useRoutines()
  const editors = usePlanEditors(todosApi, routinesApi)
  const today = todayISO()
  const [date, setDate] = useState(today)
  const { filter, setFilter } = useTags()
  const nowMin = useNowMinutes()
  const [range, setRangeState] = useState<HourRange>(loadRange)
  const [rangeOpen, setRangeOpen] = useState(false)
  const setRange = (r: HourRange) => {
    setRangeState(r)
    localStorage.setItem(RANGE_KEY, JSON.stringify(r))
  }

  const isToday = date === today
  const loading = todosApi.loading || routinesApi.loading
  const loadError = todosApi.error ?? routinesApi.error

  const items = useMemo(
    () =>
      itemsOnDate(collectItems(todosApi.todos, routinesApi.series, date, date, today), date).filter((i) =>
        matchesTagFilter(i.tagIds, filter),
      ),
    [todosApi.todos, routinesApi.series, date, today, filter],
  )

  // 오늘 화면에서만: 지난 날짜인데 안 끝낸 할일
  const overdue = useMemo(
    () =>
      isToday
        ? todosApi.todos
            .filter((t) => !t.done && (t.end_date ?? t.start_date) < today && matchesTagFilter(t.tagIds, filter))
            .map(todoItem)
            .sort((a, b) => a.start.localeCompare(b.start) || compareItems(a, b))
        : [],
    [isToday, todosApi.todos, today, filter],
  )

  const allDay = items.filter((i) => !i.start_time || i.start !== i.end)
  const timed = items.filter((i) => i.start_time && i.start === i.end)

  const doneCount = items.filter((i) => i.done).length
  const percent = items.length ? Math.round((doneCount / items.length) * 100) : 0

  const row = (it: PlanItem, showDate: boolean | 'always' = false) => (
    <PlanItemRow
      key={it.key}
      item={it}
      showDate={showDate}
      onOpen={() => editors.openItem(it)}
      onToggle={(d) => editors.toggle(it, d)}
    />
  )

  const holiday = holidayName(date)

  return (
    <div className="page daily">
      <header className="daily-head">
        <div className="daily-date">
          <button className="icon-btn" aria-label="전날" onClick={() => setDate((d) => addDays(d, -1))}>‹</button>
          <div>
            <p className="daily-kicker">{isToday ? '오늘' : date < today ? '지난 날' : '다가올 날'}</p>
            <h1 className={holiday ? 'is-holiday' : undefined}>{formatDate(date)}</h1>
          </div>
          <button className="icon-btn" aria-label="다음 날" onClick={() => setDate((d) => addDays(d, 1))}>›</button>
          {!isToday && <button className="btn btn-sm" onClick={() => setDate(today)}>오늘</button>}
          <label className="date-jump" aria-label="날짜 고르기">
            <Icon name="calendar" size={18} />
            <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </label>
        </div>
        <button className="btn btn-primary" onClick={() => editors.newTodo(date)}>
          <Icon name="plus" size={18} /> 할일
        </button>
      </header>

      {items.length > 0 && (
        <div className="daily-progress">
          <div className="progress"><div className="progress-fill" style={{ width: `${percent}%`, background: 'var(--accent)' }} /></div>
          <span>
            {doneCount} / {items.length} 완료
          </span>
        </div>
      )}

      <TagFilter value={filter} onChange={setFilter} />

      {(loadError || editors.error) && <p className="form-error">{loadError ? `일정을 불러오지 못했어요: ${loadError}` : editors.error}</p>}

      {loading ? (
        <div className="empty">불러오는 중…</div>
      ) : (
        <>
          {overdue.length > 0 && (
            <section className="group">
              <h2 className="group-title warn">밀린 할일 <span className="count">{overdue.length}</span></h2>
              <div className="card item-list">{overdue.map((it) => row(it, 'always'))}</div>
            </section>
          )}

          <section className="group">
            <h2 className="group-title">
              종일 <span className="count">{allDay.length + (holiday ? 1 : 0)}</span>
              <button className="link add-inline" onClick={() => editors.newTodo(date)}>+ 추가</button>
            </h2>
            {allDay.length === 0 && !holiday ? (
              <p className="group-empty">종일 일정이 없어요.</p>
            ) : (
              <div className="card item-list">
                {holiday && (
                  // 국가공휴일: 맨 위, 체크·수정·삭제 없음
                  <div className="item-row holiday-row">
                    <span className="holiday-mark" aria-hidden="true" />
                    <div className="item-body">
                      <span className="item-title">{holiday}</span>
                      <span className="item-meta">공휴일</span>
                    </div>
                  </div>
                )}
                {allDay.map((it) => row(it, true))}
              </div>
            )}
          </section>

          <section className="group">
            <h2 className="group-title">
              시간대 <span className="count">{timed.length}</span>
              <button className="link add-inline" onClick={() => setRangeOpen(true)}>
                {hourLabel(range.start)}~{range.end === 24 ? '자정' : hourLabel(range.end)} · 설정
              </button>
            </h2>
            <div className="card timeline">
              <DayTimeline
                items={timed}
                startHour={range.start}
                endHour={range.end}
                isToday={isToday}
                nowMin={nowMin}
                onOpen={editors.openItem}
                onToggle={editors.toggle}
                onAdd={(h) => editors.newTodo(date, `${String(h).padStart(2, '0')}:00`)}
              />
            </div>
          </section>

          {items.length === 0 && overdue.length === 0 && (
            <p className="hint" style={{ textAlign: 'center' }}>
              {filter.length ? '고른 태그의 일정이 없어요.' : '시간대를 눌러 바로 할일을 추가할 수 있어요.'}
            </p>
          )}
        </>
      )}

      {rangeOpen && (
        <Dialog title="시간대 표시 범위" onClose={() => setRangeOpen(false)}>
          <div className="range-form">
            <label className="field">
              <span>시작</span>
              <select
                value={range.start}
                onChange={(e) => {
                  const start = Number(e.target.value)
                  setRange({ start, end: Math.max(range.end, start + 1) })
                }}
              >
                {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
              </select>
            </label>
            <label className="field">
              <span>끝</span>
              <select value={range.end} onChange={(e) => setRange({ ...range, end: Number(e.target.value) })}>
                {Array.from({ length: 24 - range.start }, (_, i) => range.start + 1 + i).map((h) => (
                  <option key={h} value={h}>{endLabel(h)}</option>
                ))}
              </select>
            </label>
          </div>
          <p className="hint">이 범위 밖에 일정이 있는 날은 그 시간까지 늘려서 보여줘요. 설정은 이 기기에 저장돼요.</p>
          <div className="dialog-actions">
            <button type="button" className="btn" onClick={() => setRange(DEFAULT_RANGE)}>기본값 (오전 8시 ~ 오후 9시)</button>
            <span className="spacer" />
            <button type="button" className="btn btn-primary" onClick={() => setRangeOpen(false)}>완료</button>
          </div>
        </Dialog>
      )}
      {editors.dialogs}
    </div>
  )
}
