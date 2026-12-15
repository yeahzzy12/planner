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
import { useMediaQuery } from '../lib/useMediaQuery'

export default function CalendarPage() {
  const todosApi = useTodos()
  const routinesApi = useRoutines()
  const editors = usePlanEditors(todosApi, routinesApi)
  const [range, setRange] = useState<{ from: string; to: string } | null>(null)
  const { tagById, filter, setFilter } = useTags()
  const [dayOpen, setDayOpen] = useState<string | null>(null)
  const isWide = useMediaQuery('(min-width: 768px)')

  const today = todayISO()
  const items = useMemo(() => {
    if (!range) return []
    return collectItems(todosApi.todos, routinesApi.series, range.from, range.to, today).filter((i) =>
      matchesTagFilter(i.tagIds, filter),
    )
  }, [todosApi.todos, routinesApi.series, range, today, filter])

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
          extendedProps: { item: it, color },
        }
      }),
    [items, tagById],
  )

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
        <button className="btn btn-primary" onClick={() => editors.newTodo(today)}>+ 할일</button>
      </header>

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
          eventOrder="start,-duration,allDay,title"
          events={events}
          eventContent={renderEvent}
          eventClick={(arg) => {
            arg.jsEvent.preventDefault()
            editors.openItem(arg.event.extendedProps.item as PlanItem)
          }}
          dateClick={(arg) => setDayOpen(arg.dateStr)}
          datesSet={onDatesSet}
          dayCellContent={(arg) => arg.dayNumberText.replace('일', '')}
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
  const it = arg.event.extendedProps.item as PlanItem
  const color = arg.event.extendedProps.color as string
  return (
    <div
      className={`cal-ev${it.done ? ' done' : ''}${it.missed ? ' missed' : ''}`}
      style={{ '--ev-color': color } as CSSProperties}
      title={it.title}
    >
      {it.title}
    </div>
  )
}
