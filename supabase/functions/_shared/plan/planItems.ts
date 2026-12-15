import { occurrencesInRange } from './schedule.ts'
import type { Occurrence, Series, Todo } from './types.ts'

/** 달력·데일리에 그리는 항목 하나 (할일 또는 습관/목표의 하루 일정) */
export interface PlanItem {
  key: string
  source: 'todo' | 'habit' | 'goal'
  title: string
  /** 시작일 ~ 종료일 (종료일 포함). 기간 할일이 아니면 같다 */
  start: string
  end: string
  start_time: string | null
  end_time: string | null
  done: boolean
  missed: boolean
  tagIds: string[]
  memo: string
  todo?: Todo
  occ?: Occurrence
}

export function todoItem(t: Todo): PlanItem {
  return {
    key: `todo:${t.id}`,
    source: 'todo',
    title: t.title,
    start: t.start_date,
    end: t.end_date ?? t.start_date,
    start_time: t.start_time,
    end_time: t.end_time,
    done: t.done,
    missed: false,
    tagIds: t.tagIds,
    memo: t.memo,
    todo: t,
  }
}

export function occItem(o: Occurrence): PlanItem {
  return {
    key: `occ:${o.seriesId}|${o.date}`,
    source: o.kind,
    title: o.title,
    start: o.date,
    end: o.date,
    start_time: o.start_time,
    end_time: o.end_time,
    done: o.done,
    missed: o.missed,
    tagIds: o.tagIds,
    memo: o.memo,
    occ: o,
  }
}

/** [from, to] 기간에 걸치는 모든 항목 */
export function collectItems(todos: Todo[], series: Series[], from: string, to: string, today: string): PlanItem[] {
  const items: PlanItem[] = []
  for (const t of todos) {
    const end = t.end_date ?? t.start_date
    if (t.start_date <= to && end >= from) items.push(todoItem(t))
  }
  for (const s of series) for (const o of occurrencesInRange(s, from, to, today)) items.push(occItem(o))
  return items
}

/** 종일(기간 포함) 먼저, 그다음 시간순, 같으면 제목순 */
export function compareItems(a: PlanItem, b: PlanItem): number {
  const aAll = !a.start_time || a.start !== a.end
  const bAll = !b.start_time || b.start !== b.end
  if (aAll !== bAll) return aAll ? -1 : 1
  return (a.start_time ?? '').localeCompare(b.start_time ?? '') || a.title.localeCompare(b.title, 'ko')
}

export function itemsOnDate(items: PlanItem[], date: string): PlanItem[] {
  return items.filter((i) => i.start <= date && i.end >= date).sort(compareItems)
}
