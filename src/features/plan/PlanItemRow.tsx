import TagChip from '../../components/TagChip'
import { formatDateRange, formatTimeRange, todayISO } from '../../lib/date'
import type { PlanItem } from '../../lib/planItems'
import { NO_TAG_COLOR } from '../../lib/types'
import { useTags } from '../tags/tagsContext'

const SOURCE_LABEL = { todo: '할일', habit: '습관', goal: '목표' }

interface Props {
  item: PlanItem
  onToggle: (done: boolean) => void
  onOpen: () => void
  /** true: 기간이면 날짜 표시 / 'always': 항상 날짜 표시 (밀린 할일 등) */
  showDate?: boolean | 'always'
}

/** 할일·습관·목표 공통 한 줄 (완료 체크 + 제목 + 시간 + 태그) */
export default function PlanItemRow({ item, onToggle, onOpen, showDate }: Props) {
  const { tagById } = useTags()
  const tags = item.tagIds.map((id) => tagById.get(id)).filter((t) => t !== undefined)
  const color = tags[0]?.color ?? NO_TAG_COLOR
  // 반복 일정은 그날이 되어야 체크할 수 있다
  const canCheck = item.source === 'todo' || item.start <= todayISO()

  return (
    <div className={`item-row${item.done ? ' done' : ''}${item.missed ? ' missed' : ''}`}>
      <button
        type="button"
        className="check"
        style={{ borderColor: color, background: item.done ? color : undefined, borderRadius: item.source === 'todo' ? '50%' : 7 }}
        aria-label={item.done ? '완료 취소' : '완료'}
        aria-pressed={item.done}
        disabled={!canCheck}
        title={canCheck ? undefined : '아직 예정일이 아니에요'}
        onClick={() => onToggle(!item.done)}
      >
        {item.done && (
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 12l5 5 9-10" />
          </svg>
        )}
      </button>
      <button type="button" className="item-body" onClick={onOpen}>
        <span className="item-title">{item.title}</span>
        <span className="item-meta">
          <span className={`source-badge src-${item.source}`}>{SOURCE_LABEL[item.source]}</span>
          {(showDate === 'always' || (showDate && item.start !== item.end)) && <span>{formatDateRange(item.start, item.end === item.start ? null : item.end)}</span>}
          <span>{item.start !== item.end && item.start_time ? `시작 ${formatTimeRange(item.start_time, item.end_time)}` : formatTimeRange(item.start_time, item.end_time)}</span>
          {item.missed && <span className="missed-text">놓침</span>}
          {item.memo.trim() && <span>메모</span>}
        </span>
        {tags.length > 0 && (
          <span className="item-tags">{tags.map((t) => <TagChip key={t.id} name={t.name} color={t.color} />)}</span>
        )}
      </button>
    </div>
  )
}
