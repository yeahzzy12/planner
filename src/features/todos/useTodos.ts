import { useCallback, useEffect, useState } from 'react'
import { db, dbErrorMessage } from '../../lib/supabase'
import { useRefreshOnFocus } from '../../lib/useRefreshOnFocus'
import type { Todo, TodoInput } from '../../lib/types'

type Row = Omit<Todo, 'tagIds'> & { todo_tags: { tag_id: string; position: number }[] }

function fromRow({ todo_tags, ...rest }: Row): Todo {
  return { ...rest, tagIds: [...todo_tags].sort((a, b) => a.position - b.position).map((t) => t.tag_id) }
}

const SELECT = '*, todo_tags(tag_id, position)'

function columns(input: TodoInput) {
  return {
    title: input.title,
    start_date: input.start_date,
    end_date: input.end_date && input.end_date !== input.start_date ? input.end_date : null,
    start_time: input.start_time || null,
    end_time: input.start_time ? input.end_time || null : null,
    memo: input.memo,
  }
}

async function replaceTags(todoId: string, tagIds: string[]): Promise<string | null> {
  const del = await db().from('todo_tags').delete().eq('todo_id', todoId)
  if (del.error) return del.error.message
  if (tagIds.length === 0) return null
  const ins = await db()
    .from('todo_tags')
    .insert(tagIds.map((tag_id, position) => ({ todo_id: todoId, tag_id, position })))
  return ins.error?.message ?? null
}

export function useTodos() {
  const [todos, setTodos] = useState<Todo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    const { data, error } = await db().from('todos').select(SELECT).order('start_date').order('start_time', { nullsFirst: true })
    if (error) setError(dbErrorMessage(error.message))
    else {
      setTodos((data as Row[]).map(fromRow))
      setError(null)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 최초 로드
    reload()
  }, [reload])
  useRefreshOnFocus(reload)

  const fetchOne = async (id: string): Promise<Todo | null> => {
    const { data } = await db().from('todos').select(SELECT).eq('id', id).single()
    return data ? fromRow(data as Row) : null
  }

  const createTodo = useCallback(async (input: TodoInput): Promise<string | null> => {
    const { data, error } = await db().from('todos').insert(columns(input)).select('id').single()
    if (error) return error.message
    const tagErr = await replaceTags(data.id, input.tagIds)
    const fresh = await fetchOne(data.id)
    if (fresh) setTodos((prev) => [...prev, fresh])
    return tagErr
  }, [])

  const updateTodo = useCallback(async (id: string, input: TodoInput): Promise<string | null> => {
    const { error } = await db().from('todos').update(columns(input)).eq('id', id)
    if (error) return error.message
    const tagErr = await replaceTags(id, input.tagIds)
    const fresh = await fetchOne(id)
    if (fresh) setTodos((prev) => prev.map((t) => (t.id === id ? fresh : t)))
    return tagErr
  }, [])

  const setDone = useCallback(async (id: string, done: boolean): Promise<string | null> => {
    const done_at = done ? new Date().toISOString() : null
    // 화면 먼저 바꾸고, 실패하면 되돌린다
    let before: Todo | undefined
    setTodos((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t
        before = t
        return { ...t, done, done_at }
      }),
    )
    const { error } = await db().from('todos').update({ done, done_at }).eq('id', id)
    if (error) {
      if (before) setTodos((prev) => prev.map((t) => (t.id === id ? before! : t)))
      return error.message
    }
    return null
  }, [])

  const deleteTodo = useCallback(async (id: string): Promise<string | null> => {
    const { error } = await db().from('todos').delete().eq('id', id)
    if (error) return error.message
    setTodos((prev) => prev.filter((t) => t.id !== id))
    return null
  }, [])

  return { todos, loading, error, reload, createTodo, updateTodo, setDone, deleteTodo }
}
