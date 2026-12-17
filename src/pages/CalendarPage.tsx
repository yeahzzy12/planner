import { useMemo, useState, type CSSProperties } from 'react'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import interactionPlugin from '@fullcalendar/interaction'
import koLocale from '@fullcalendar/core/locales/ko'
import type { DatesSetArg, EventContentArg, EventInput } from '@fullcalendar/core'
import { useTodos } from '../features/todos/useTodos'
import { useRoutines } from '../features/routines/useRoutines'
import { usePlanEditors } from '../features/plan/usePlanEditors'
import DayListDialog from '../features/plan/DayListDialog'
import TagFilter from '../features/tags/TagFilter'
import { useTags } from '../features/tags/tagsContext'
import { addDays, toISO, todayISO } from '../lib/date'
import { collectItems, itemsOnDate, type PlanItem } from '../lib/planItems'
import { matchesTagFilter } from '../lib/tagFilter'
import { NO_TAG_COLOR } from '../lib/types'
import { textOn } from '../lib/colors'
import { holidayName, holidaysInRange } from '../lib/holidays'
import { useMediaQuery } from '../lib/useMediaQuery'

type Source = PlanItem['source']
const SOURCES: { id: Source; label: string }[] = [
  { id: 'todo', label: '할일' },
  { id: 'habit', label: '습관' },
  { id: 'goal', label: '목표' },
]

/** 달력 보기 설정 — 다음에 열어도 유지 */
interface ViewPrefs {
  sources: Source[] // 비어 있으면 전체
  showDone: boolean
}
// v2: 기본값을 바꾸면서 이전에 저장된 값은 한 번 초기화
const PREFS_KEY = 'planner.calendarView.v2'
const DEFAULT_PREFS: ViewPrefs = { sources: ['todo'], showDone: false }

function loadPrefs(): ViewPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<ViewPrefs>
    return {
      sources: Array.isArray(v.sources) ? v.sources.filter((x) => SOURCES.some((o) => o.id === x)) : DEFAULT_PREFS.sources,
      showDone: typeof v.showDone === 'boolean' ? v.showDone : DEFAULT_PREFS.showDone,
    }
  } catch {
    return DEFAULT_PREFS
  }
}

export default function CalendarPage() {
  const todosApi = useTodos()
  const routinesApi = useRoutines()
  const editors = usePlanEditors(todosApi, routinesApi)
  const [range, setRange] = useState<{ from: string; to: string } | null>(null)
  const { tagById, filter, setFilter } = useTags()
  const [dayOpen, setDayOpen] = useState<string | null>(null)
  const isWide = useMediaQuery('(min-width: 768px)')
  const [prefs, setPrefsState] = useState<ViewPrefs>(loadPrefs)
  const setPrefs = (patch: Partial<ViewPrefs>) =>
    setPrefsState((p) => {
      const next = { ...p, ...patch }
      localStorage.setItem(PREFS_KEY, JSON.stringify(next))
      return next
    })
  const toggleSource = (id: Source) =>
    setPrefs({ sources: prefs.sources.includes(id) ? prefs.sources.filter((x) => x !== id) : [...prefs.sources, id] })

  const today = todayISO()
  const items = useMemo(() => {
    if (!range) return []
    return collectItems(todosApi.todos, routinesApi.series, range.from, range.to, today).filter(
      (i) =>
        matchesTagFilter(i.tagIds, filter) &&
        (prefs.sources.length === 0 || prefs.sources.includes(i.source)) &&
        (prefs.showDone || !i.done),
    )
  }, [todosApi.todos, routinesApi.series, range, today, filter, prefs])

  const events = useMemo<EventInput[]>(
    () =>
      items.map((it) => {
        const color = tagById.get(it.tagIds[0] ?? '')?.color ?? NO_TAG_COLOR
        const multiDay = it.start !== it.end
        const allDay = multiDay || !it.start_time
        return {
          id: it.key,
          title: it.title,
          start: allDay ? it.start : `${it.start}T${it.start_time}`,
          end: allDay ? addDays(it.end, 1) : undefined, // 종일 일정의 끝은 다음 날 0시(미포함)
          allDay,
          extendedProps: { item: it, color, holiday: 0 },
        }
      }),
    [items, tagById],
  )
  // 국가공휴일: 필터와 상관없이 항상, 칸 맨 위에 빨간 글씨로 (편집 불가)
  const holidayEvents = useMemo<EventInput[]>(
    () =>
      range
        ? holidaysInRange(range.from, range.to).map((h) => ({
            id: `holiday:${h.date}`,
            title: h.name,
            start: h.date,
            allDay: true,
            editable: false,
            classNames: ['fc-holiday'],
            extendedProps: { holiday: 1 },
          }))
        : [],
    [range],
  )
  const allEvents = useMemo(() => [...holidayEvents, ...events], [holidayEvents, events])

  function onDatesSet(arg: DatesSetArg) {
    const from = toISO(arg.start)
    const to = addDays(toISO(arg.end), -1)
    setRange((r) => (r && r.from === from && r.to === to ? r : { from, to }))
  }

  const loadError = todosApi.error ?? routinesApi.error
  const dayItems = dayOpen ? itemsOnDate(items, dayOpen) : []

  return (
    <div className="page page-calendar">
      <header className="page-header">
        <h1>달력</h1>
        <div className="page-header-actions">
          <label className="switch-label cal-done-toggle">
            <input type="checkbox" className="switch" checked={prefs.showDone} onChange={(e) => setPrefs({ showDone: e.target.checked })} />
            완료 표시
          </label>
          <button className="btn btn-primary" onClick={() => editors.newTodo(today)}>+ 할일</button>
        </div>
      </header>

      <div className="filter-bar" role="group" aria-label="종류 필터">
        <button
          type="button"
          className={`filter-chip${prefs.sources.length === 0 ? ' on' : ''}`}
          aria-pressed={prefs.sources.length === 0}
          onClick={() => setPrefs({ sources: [] })}
        >
          전체
        </button>
        {SOURCES.map((o) => (
          <button
            key={o.id}
            type="button"
            className={`filter-chip${prefs.sources.includes(o.id) ? ' on' : ''}`}
            aria-pressed={prefs.sources.includes(o.id)}
            onClick={() => toggleSource(o.id)}
          >
            <span className={`source-dot src-${o.id}`} />
            {o.label}
          </button>
        ))}
      </div>
      <TagFilter value={filter} onChange={setFilter} />
      {(loadError || editors.error) && <p className="form-error">{loadError ? `일정을 불러오지 못했어요: ${loadError}` : editors.error}</p>}

      <div className="card calendar-wrap">
        <FullCalendar
          plugins={[dayGridPlugin, interactionPlugin]}
          initialView="dayGridMonth"
          locale={koLocale}
          headerToolbar={{ left: 'title', center: '', right: 'today prev,next' }}
          height="auto"
          fixedWeekCount={false}
          dayMaxEvents={isWide ? 4 : 3}
          moreLinkContent={(arg) => `+${arg.num}개`}
          moreLinkClick={(arg) => {
            setDayOpen(toISO(arg.date))
            // 기본 팝오버 대신 우리 날짜 목록 창을 연다 (같은 월간 보기 유지)
            return 'dayGridMonth'
          }}
          eventDisplay="block"
          displayEventTime={false}
          eventOrder="-holiday,start,-duration,allDay,title"
          events={allEvents}
          eventContent={renderEvent}
          eventClick={(arg) => {
            arg.jsEvent.preventDefault()
            if (arg.event.extendedProps.holiday) return // 공휴일은 편집하지 않는다
            editors.openItem(arg.event.extendedProps.item as PlanItem)
          }}
          dateClick={(arg) => setDayOpen(arg.dateStr)}
          datesSet={onDatesSet}
          dayCellContent={(arg) => arg.dayNumberText.replace('일', '')}
          dayCellClassNames={(arg) => (holidayName(toISO(arg.date)) ? ['is-holiday'] : [])}
        />
      </div>

      {dayOpen && (
        <DayListDialog
          date={dayOpen}
          items={dayItems}
          onClose={() => setDayOpen(null)}
          onOpenItem={editors.openItem}
          onToggle={editors.toggle}
          onAddTodo={() => editors.newTodo(dayOpen)}
          onAddHabit={() => editors.newRoutine('habit', dayOpen)}
          onAddGoal={() => editors.newRoutine('goal', dayOpen)}
        />
      )}
      {editors.dialogs}
    </div>
  )
}

function renderEvent(arg: EventContentArg) {
  if (arg.event.extendedProps.holiday) return <div className="cal-holiday" title={arg.event.title}>{arg.event.title}</div>
  const it = arg.event.extendedProps.item as PlanItem
  const color = arg.event.extendedProps.color as string
  return (
    <div
      className={`cal-ev${it.done ? ' done' : ''}${it.missed ? ' missed' : ''}`}
      style={{ '--ev-color': color, '--ev-text': textOn(color) } as CSSProperties}
      title={it.title}
    >
      <span className="cal-ev-t">{it.title}</span>
    </div>
  )
}
