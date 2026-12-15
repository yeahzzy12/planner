import { useState } from 'react'
import TodoEditor from '../todos/TodoEditor'
import RoutineEditor from '../routines/RoutineEditor'
import { useOccurrenceDialog } from '../routines/useOccurrenceActions'
import type { useTodos } from '../todos/useTodos'
import type { useRoutines } from '../routines/useRoutines'
import type { PlanItem } from '../../lib/planItems'
import type { RoutineKind, Series, Todo } from '../../lib/types'

type TodosApi = ReturnType<typeof useTodos>
type RoutinesApi = ReturnType<typeof useRoutines>

type Open =
  | { type: 'todo'; id: string | null; date?: string; time?: string }
  | { type: 'routine'; kind: RoutineKind; seriesId: string | null; date?: string }
  | null

/** 달력·데일리에서 항목을 열고(수정), 체크하고, 새로 추가하는 공통 처리 */
export function usePlanEditors(todosApi: TodosApi, routinesApi: RoutinesApi) {
  const [open, setOpen] = useState<Open>(null)
  const [error, setError] = useState<string | null>(null)
  const occ = useOccurrenceDialog(routinesApi, (s) => setOpen({ type: 'routine', kind: s.kind, seriesId: s.id }))

  function openItem(item: PlanItem) {
    if (item.todo) setOpen({ type: 'todo', id: item.todo.id })
    else if (item.occ) occ.openOccurrence(item.occ)
  }

  async function toggle(item: PlanItem, done: boolean) {
    const err = item.todo
      ? await todosApi.setDone(item.todo.id, done)
      : item.occ
        ? await routinesApi.setOccurrenceDone(item.occ, done)
        : null
    setError(err)
  }

  const todo = open?.type === 'todo' && open.id ? todosApi.todos.find((t) => t.id === open.id) ?? null : null
  const series = open?.type === 'routine' && open.seriesId ? routinesApi.series.find((s) => s.id === open.seriesId) ?? null : null

  const dialogs = (
    <>
      {open?.type === 'todo' && (
        <TodoEditor
          todo={todo}
          defaultDate={open.date}
          defaultTime={open.time}
          onClose={() => setOpen(null)}
          onSave={async (input, done) => {
            if (!todo) return todosApi.createTodo(input)
            const err = await todosApi.updateTodo(todo.id, input)
            if (err) return err
            return done !== todo.done ? todosApi.setDone(todo.id, done) : null
          }}
          onDelete={todo ? () => todosApi.deleteTodo(todo.id) : undefined}
        />
      )}
      {open?.type === 'routine' && (
        <RoutineEditor
          kind={open.kind}
          series={series}
          defaultStartDate={open.date}
          onClose={() => setOpen(null)}
          onSave={(input) => (series ? routinesApi.updateSeries(series, input) : routinesApi.createRoutine(open.kind, input))}
          onDelete={series ? () => routinesApi.deleteSeries(series) : undefined}
        />
      )}
      {occ.dialog}
    </>
  )

  return {
    openItem,
    toggle,
    openTodo: (t: Todo) => setOpen({ type: 'todo', id: t.id }),
    openSeries: (s: Series) => setOpen({ type: 'routine', kind: s.kind, seriesId: s.id }),
    newTodo: (date: string, time?: string) => setOpen({ type: 'todo', id: null, date, time }),
    newRoutine: (kind: RoutineKind, date: string) => setOpen({ type: 'routine', kind, seriesId: null, date }),
    error,
    dialogs,
  }
}
