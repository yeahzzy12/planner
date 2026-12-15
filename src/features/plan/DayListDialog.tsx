import Dialog from '../../components/Dialog'
import Icon from '../../components/Icon'
import { formatDate } from '../../lib/date'
import type { PlanItem } from '../../lib/planItems'
import PlanItemRow from './PlanItemRow'

interface Props {
  date: string
  items: PlanItem[]
  onOpenItem: (item: PlanItem) => void
  onToggle: (item: PlanItem, done: boolean) => void
  onAddTodo: () => void
  onAddHabit: () => void
  onAddGoal: () => void
  onClose: () => void
}

/** 날짜 하나의 전체 목록 (+N개 / 날짜 칸 눌렀을 때) */
export default function DayListDialog({ date, items, onOpenItem, onToggle, onAddTodo, onAddHabit, onAddGoal, onClose }: Props) {
  return (
    <Dialog title={formatDate(date)} onClose={onClose}>
      {items.length === 0 ? (
        <p className="group-empty">이 날은 일정이 없어요.</p>
      ) : (
        <div className="card item-list day-list">
          {items.map((it) => (
            <PlanItemRow key={it.key} item={it} showDate onOpen={() => onOpenItem(it)} onToggle={(d) => onToggle(it, d)} />
          ))}
        </div>
      )}
      <div className="dialog-actions">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onAddHabit}>+ 습관</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onAddGoal}>+ 목표</button>
        <span className="spacer" />
        <button type="button" className="btn btn-primary" onClick={onAddTodo}>
          <Icon name="plus" size={18} /> 할일
        </button>
      </div>
    </Dialog>
  )
}
