import { formatDateRange, formatTimeRange } from '../../lib/date'
import { NO_TAG_COLOR, type Todo } from '../../lib/types'
import TagChip from '../../components/TagChip'
import { useTags } from '../tags/tagsContext'

interface Props {
  todo: Todo
  showDate?: boolean
  onToggle: (done: boolean) => void
  onOpen: () => void
}

export default function TodoRow({ todo, showDate = true, onToggle, onOpen }: Props) {
  const { tagById } = useTags()
  const tags = todo.tagIds.map((id) => tagById.get(id)).filter((t) => t !== undefined)
  const color = tags[0]?.color ?? NO_TAG_COLOR

  return (
    <div className={`item-row${todo.done ? ' done' : ''}`}>
      <button
        type="button"
        className="check"
        style={{ borderColor: color, background: todo.done ? color : undefined }}
        aria-label={todo.done ? '완료 취소' : '완료'}
        aria-pressed={todo.done}
        onClick={() => onToggle(!todo.done)}
      >
        {todo.done && (
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 12l5 5 9-10" />
          </svg>
        )}
      </button>
      <button type="button" className="item-body" onClick={onOpen}>
        <span className="item-title">{todo.title}</span>
        <span className="item-meta">
          {showDate && <span>{formatDateRange(todo.start_date, todo.end_date)}</span>}
          <span>{formatTimeRange(todo.start_time, todo.end_time)}</span>
          {todo.memo.trim() && <span title={todo.memo}>메모</span>}
        </span>
        {tags.length > 0 && (
          <span className="item-tags">
            {tags.map((t) => <TagChip key={t.id} name={t.name} color={t.color} />)}
          </span>
        )}
      </button>
    </div>
  )
}
