import { createContext, useContext } from 'react'
import type { Tag } from '../../lib/types'

export interface TagsState {
  tags: Tag[]
  tagById: Map<string, Tag>
  loading: boolean
  error: string | null
  reload: () => Promise<void>
  createTag: (name: string, color: string) => Promise<{ error: string | null; tag?: Tag }>
  updateTag: (id: string, patch: Pick<Tag, 'name' | 'color'>) => Promise<string | null>
  deleteTag: (id: string) => Promise<string | null>
  /** 태그 필터 — 화면을 옮겨도 유지된다 (비어 있으면 전체) */
  filter: string[]
  setFilter: (ids: string[]) => void
}

export const TagsContext = createContext<TagsState | null>(null)

export function useTags(): TagsState {
  const ctx = useContext(TagsContext)
  if (!ctx) throw new Error('useTags는 TagsProvider 안에서만 사용할 수 있습니다.')
  return ctx
}
