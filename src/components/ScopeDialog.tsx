import Dialog from './Dialog'
import type { Scope } from '../features/routines/useRoutines'

interface Props {
  action: 'edit' | 'delete'
  onChoose: (scope: Scope) => void
  onClose: () => void
}

/** 반복 일정 수정/삭제 범위 묻기 */
export default function ScopeDialog({ action, onChoose, onClose }: Props) {
  const verb = action === 'edit' ? '수정' : '삭제'
  return (
    <Dialog title={`반복 일정 ${verb}`} onClose={onClose}>
      <div className="scope-options">
        <button type="button" className="scope-option" onClick={() => onChoose('one')}>
          <strong>이 일정만</strong>
          <span>이 날짜 하나만 {verb}해요.</span>
        </button>
        <button type="button" className={`scope-option${action === 'delete' ? ' danger' : ''}`} onClick={() => onChoose('following')}>
          <strong>이후 일정 모두</strong>
          <span>이 날짜부터 {action === 'edit' ? '새로 적용해요' : '모두 삭제해요'}. 이전 일정과 기록은 그대로예요.</span>
        </button>
      </div>
      <div className="dialog-actions">
        <span className="spacer" />
        <button type="button" className="btn" onClick={onClose}>취소</button>
      </div>
    </Dialog>
  )
}
