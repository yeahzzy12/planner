import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { db, dbErrorMessage } from '../../lib/supabase'
import { useRefreshOnFocus } from '../../lib/useRefreshOnFocus'
import type { Tag } from '../../lib/types'
import { NO_TAG } from '../../lib/tagFilter'
import { TagsContext, type TagsState } from './tagsContext'

function friendly(message: string): string {
  if (message.includes('tags_user_id_name_key') || message.includes('duplicate key')) return '같은 이름의 태그가 이미 있어요.'
  return message
}

const FILTER_KEY = 'planner.tagFilter'

function loadFilter(): string[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(FILTER_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function TagsProvider({ children }: { children: ReactNode }) {
  const [tags, setTags] = useState<Tag[]>([])
  const [rawFilter, setRawFilter] = useState<string[]>(loadFilter)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const reload = useCallback(async () => {
    const { data, error } = await db().from('tags').select('*').order('created_at')
    if (error) setError(dbErrorMessage(error.message))
    else {
      setTags(data as Tag[])
      setError(null)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 최초 로드
    reload()
  }, [reload])
  useRefreshOnFocus(reload)

  const createTag = useCallback<TagsState['createTag']>(async (name, color) => {
    const { data, error } = await db().from('tags').insert({ name, color }).select().single()
    if (error) return { error: friendly(error.message) }
    setTags((prev) => [...prev, data as Tag])
    return { error: null, tag: data as Tag }
  }, [])

  const updateTag = useCallback<TagsState['updateTag']>(async (id, patch) => {
    const { data, error } = await db().from('tags').update(patch).eq('id', id).select().single()
    if (error) return friendly(error.message)
    setTags((prev) => prev.map((t) => (t.id === id ? (data as Tag) : t)))
    return null
  }, [])

  const deleteTag = useCallback<TagsState['deleteTag']>(async (id) => {
    const { error } = await db().from('tags').delete().eq('id', id)
    if (error) return friendly(error.message)
    setTags((prev) => prev.filter((t) => t.id !== id))
    return null
  }, [])

  const setFilter = useCallback((ids: string[]) => {
    setRawFilter(ids)
    sessionStorage.setItem(FILTER_KEY, JSON.stringify(ids))
  }, [])
  // 삭제된 태그는 필터에서 뺀다
  const filter = useMemo(
    () => (loading ? rawFilter : rawFilter.filter((id) => id === NO_TAG || tags.some((t) => t.id === id))),
    [rawFilter, tags, loading],
  )

  const value = useMemo<TagsState>(
    () => ({
      tags,
      tagById: new Map(tags.map((t) => [t.id, t])),
      loading,
      error,
      reload,
      createTag,
      updateTag,
      deleteTag,
      filter,
      setFilter,
    }),
    [tags, loading, error, reload, createTag, updateTag, deleteTag, filter, setFilter],
  )

  return <TagsContext.Provider value={value}>{children}</TagsContext.Provider>
}
