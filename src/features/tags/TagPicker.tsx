import { useState } from 'react'
import { chipStyle } from '../../lib/colors'
import Icon from '../../components/Icon'
import TagEditor from './TagEditor'
import { useTags } from './tagsContext'

interface Props {
  value: string[] // 선택 순서대로, 첫 번째 = 대표색
  onChange: (ids: string[]) => void
}

/** 태그 선택 (선택 사항, 여러 개 가능). 먼저 고른 태그가 대표색. */
export default function TagPicker({ value, onChange }: Props) {
  const { tags, createTag } = useTags()
  const [creating, setCreating] = useState(false)

  function toggle(id: string) {
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id])
  }

  return (
    <div className="tag-picker">
      {tags.map((t) => {
        const idx = value.indexOf(t.id)
        const on = idx >= 0
        return (
          <button
            key={t.id}
            type="button"
            className={`tag-chip tag-chip-toggle${on ? ' on' : ''}`}
            style={on ? { ...chipStyle(t.color), boxShadow: `inset 0 0 0 1.5px ${t.color}` } : undefined}
            aria-pressed={on}
            onClick={() => toggle(t.id)}
          >
            <span className="tag-dot" style={{ background: t.color }} />
            {t.name}
            {on && idx === 0 && value.length > 1 && <span className="tag-primary">대표</span>}
          </button>
        )
      })}
      <button type="button" className="tag-chip tag-chip-add" onClick={() => setCreating(true)}>
        <Icon name="plus" size={14} /> 새 태그
      </button>

      {creating && (
        <TagEditor
          tag={null}
          onClose={() => setCreating(false)}
          onSave={async (name, color) => {
            const r = await createTag(name, color)
            if (r.tag) onChange([...value, r.tag.id])
            return r.error
          }}
        />
      )}
    </div>
  )
}
