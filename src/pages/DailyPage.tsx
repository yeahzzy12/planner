import { useEffect, useMemo, useState } from 'react'
import Icon from '../components/Icon'
import { useTodos } from '../features/todos/useTodos'
import { useRoutines } from '../features/routines/useRoutines'
import { usePlanEditors } from '../features/plan/usePlanEditors'
import PlanItemRow from '../features/plan/PlanItemRow'
import TagFilter from '../features/tags/TagFilter'
import { useTags } from '../features/tags/tagsContext'
import { addDays, formatDate, todayISO } from '../lib/date'
import { collectItems, compareItems, itemsOnDate, todoItem, type PlanItem } from '../lib/planItems'
import { matchesTagFilter } from '../lib/tagFilter'

/** 기본으로 보여줄 시간대 (항목이 있으면 그 밖의 시간도 보여준다) */
const DAY_START = 6
const DAY_END = 23

function hourLabel(h: number): string {
  if (h === 0) return '오전 12시'
  if (h < 12) return `오전 ${h}시`
  if (h === 12) return '오후 12시'
  return `오후 ${h - 12}시`
}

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
  const byHour = new Map<number, PlanItem[]>()
  for (const it of timed) {
    const h = Number(it.start_time!.slice(0, 2))
    byHour.set(h, [...(byHour.get(h) ?? []), it])
  }
  const usedHours = [...byHour.keys()]
  const firstHour = Math.min(DAY_START, ...usedHours)
  const lastHour = Math.max(DAY_END, ...usedHours)
  const hours = Array.from({ length: lastHour - firstHour + 1 }, (_, i) => firstHour + i)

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

  return (
    <div className="page daily">
      <header className="daily-head">
        <div className="daily-date">
          <button className="icon-btn" aria-label="전날" onClick={() => setDate((d) => addDays(d, -1))}>‹</button>
          <div>
            <p className="daily-kicker">{isToday ? '오늘' : date < today ? '지난 날' : '다가올 날'}</p>
            <h1>{formatDate(date)}</h1>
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
              종일 <span className="count">{allDay.length}</span>
              <button className="link add-inline" onClick={() => editors.newTodo(date)}>+ 추가</button>
            </h2>
            {allDay.length === 0 ? (
              <p className="group-empty">종일 일정이 없어요.</p>
            ) : (
              <div className="card item-list">{allDay.map((it) => row(it, true))}</div>
            )}
          </section>

          <section className="group">
            <h2 className="group-title">시간대 <span className="count">{timed.length}</span></h2>
            <div className="card timeline">
              {hours.map((h) => {
                const list = (byHour.get(h) ?? []).sort(compareItems)
                const nowHere = isToday && Math.floor(nowMin / 60) === h
                return (
                  <div key={h} className={`hour${list.length ? ' has' : ''}${isToday && h < Math.floor(nowMin / 60) ? ' past' : ''}${nowHere ? ' now' : ''}`}>
                    <button
                      type="button"
                      className="hour-label"
                      onClick={() => editors.newTodo(date, `${String(h).padStart(2, '0')}:00`)}
                      aria-label={`${hourLabel(h)}에 할일 추가`}
                    >
                      {hourLabel(h)}
                      {nowHere && <span className="now-badge">지금</span>}
                    </button>
                    <div className="hour-body">
                      {list.length > 0 ? (
                        list.map((it) => row(it))
                      ) : (
                        <button
                          type="button"
                          className="hour-empty"
                          onClick={() => editors.newTodo(date, `${String(h).padStart(2, '0')}:00`)}
                          aria-label={`${hourLabel(h)}에 할일 추가`}
                        >
                          <span>+</span>
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          {items.length === 0 && overdue.length === 0 && (
            <p className="hint" style={{ textAlign: 'center' }}>
              {filter.length ? '고른 태그의 일정이 없어요.' : '시간대를 눌러 바로 할일을 추가할 수 있어요.'}
            </p>
          )}
        </>
      )}

      {editors.dialogs}
    </div>
  )
}
