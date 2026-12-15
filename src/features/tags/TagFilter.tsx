import { NO_TAG_COLOR } from '../../lib/types'
import { NO_TAG } from '../../lib/tagFilter'
import { useTags } from './tagsContext'

interface Props {
  value: string[] // 비어 있으면 전체
  onChange: (ids: string[]) => void
}

/** 태그 필터 — 여러 개 고르면 그중 하나라도 붙은 항목을 보여준다 */
export default function TagFilter({ value, onChange }: Props) {
  const { tags } = useTags()
  if (tags.length === 0) return null

  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])

  const options = [...tags.map((t) => ({ id: t.id, name: t.name, color: t.color })), { id: NO_TAG, name: '태그 없음', color: NO_TAG_COLOR }]

  return (
    <div className="filter-bar" role="group" aria-label="태그 필터">
      <button type="button" className={`filter-chip${value.length === 0 ? ' on' : ''}`} aria-pressed={value.length === 0} onClick={() => onChange([])}>
        전체
      </button>
      {options.map((o) => (
        <button key={o.id} type="button" className={`filter-chip${value.includes(o.id) ? ' on' : ''}`} aria-pressed={value.includes(o.id)} onClick={() => toggle(o.id)}>
          <span className="tag-dot" style={{ background: o.color }} />
          {o.name}
        </button>
      ))}
    </div>
  )
}

