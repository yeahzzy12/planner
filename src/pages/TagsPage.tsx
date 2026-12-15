import { useState } from 'react'
import Icon from '../components/Icon'
import TagChip from '../components/TagChip'
import TagEditor from '../features/tags/TagEditor'
import { useTags } from '../features/tags/tagsContext'
import type { Tag } from '../lib/types'

type Editing = { mode: 'new' } | { mode: 'edit'; tag: Tag } | null

export default function TagsPage() {
  const { tags, loading, error, createTag, updateTag, deleteTag } = useTags()
  const [editing, setEditing] = useState<Editing>(null)

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1>태그 관리</h1>
          <p className="page-desc">할일 · 습관 · 목표에 붙일 태그를 만들고 색상을 정해요.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setEditing({ mode: 'new' })}>
          <Icon name="plus" size={18} /> 새 태그
        </button>
      </header>

      {error && <p className="form-error">태그를 불러오지 못했어요: {error}</p>}

      {loading ? (
        <div className="empty">불러오는 중…</div>
      ) : tags.length === 0 ? (
        <div className="empty">
          <p>아직 태그가 없어요.</p>
          <p style={{ marginTop: 6 }}>"새 태그"로 첫 태그를 만들어 보세요.</p>
        </div>
      ) : (
        <ul className="tag-list card">
          {tags.map((t) => (
            <li key={t.id}>
              <button className="tag-row" onClick={() => setEditing({ mode: 'edit', tag: t })}>
                <span className="tag-dot" style={{ background: t.color, width: 14, height: 14 }} />
                <span className="tag-row-name">{t.name}</span>
                <TagChip name={t.name} color={t.color} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <TagEditor
          tag={editing.mode === 'edit' ? editing.tag : null}
          onClose={() => setEditing(null)}
          onSave={(name, color) =>
            editing.mode === 'edit'
              ? updateTag(editing.tag.id, { name, color })
              : createTag(name, color).then((r) => r.error)
          }
          onDelete={editing.mode === 'edit' ? () => deleteTag(editing.tag.id) : undefined}
        />
      )}
    </div>
  )
}
