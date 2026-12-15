import { useState, type FormEvent } from 'react'
import Dialog from '../../components/Dialog'
import ConfirmBox from '../../components/ConfirmBox'
import Icon from '../../components/Icon'
import TagPicker from '../tags/TagPicker'
import { timeInputValue, todayISO } from '../../lib/date'
import type { Todo, TodoInput } from '../../lib/types'

interface Props {
  todo: Todo | null // null = 새 할일
  defaultDate?: string
  defaultTime?: string
  onSave: (input: TodoInput, done: boolean) => Promise<string | null>
  onDelete?: () => Promise<string | null>
  onClose: () => void
}

export default function TodoEditor({ todo, defaultDate, defaultTime, onSave, onDelete, onClose }: Props) {
  const [title, setTitle] = useState(todo?.title ?? '')
  const [startDate, setStartDate] = useState(todo?.start_date ?? defaultDate ?? todayISO())
  const [isPeriod, setIsPeriod] = useState(Boolean(todo?.end_date))
  const [endDate, setEndDate] = useState(todo?.end_date ?? '')
  const [hasTime, setHasTime] = useState(Boolean(todo?.start_time ?? defaultTime))
  const [startTime, setStartTime] = useState(timeInputValue(todo?.start_time ?? defaultTime ?? null) || '09:00')
  const [endTime, setEndTime] = useState(timeInputValue(todo?.end_time ?? null))
  const [tagIds, setTagIds] = useState<string[]>(todo?.tagIds ?? [])
  const [memo, setMemo] = useState(todo?.memo ?? '')
  const [done, setDone] = useState(todo?.done ?? false)

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  function validate(): string | null {
    if (!title.trim()) return '제목을 입력해 주세요.'
    if (!startDate) return '날짜를 골라 주세요.'
    if (isPeriod) {
      if (!endDate) return '종료일을 골라 주세요.'
      if (endDate < startDate) return '종료일이 시작일보다 빨라요.'
    }
    if (hasTime && !startTime) return '시작 시간을 입력해 주세요.'
    if (hasTime && endTime && endTime <= startTime && !(isPeriod && endDate > startDate))
      return '끝나는 시간이 시작 시간보다 늦어야 해요.'
    return null
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const v = validate()
    if (v) return setError(v)
    setBusy(true)
    const err = await onSave(
      {
        title: title.trim(),
        start_date: startDate,
        end_date: isPeriod ? endDate : null,
        start_time: hasTime ? startTime : null,
        end_time: hasTime && endTime ? endTime : null,
        memo,
        tagIds,
      },
      done,
    )
    setBusy(false)
    if (err) setError(err)
    else onClose()
  }

  async function remove() {
    if (!onDelete) return
    setBusy(true)
    const err = await onDelete()
    setBusy(false)
    if (err) setError(err)
    else onClose()
  }

  return (
    <Dialog title={todo ? '할일' : '새 할일'} onClose={onClose}>
      <form onSubmit={submit} className="editor">
        <input
          className="title-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="할일 제목"
          maxLength={200}
          autoFocus={!todo}
          aria-label="제목"
        />

        {todo && (
          <label className="check-line">
            <input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} />
            <span>완료</span>
          </label>
        )}

        <section className="editor-section">
          <div className="section-head">
            <span>날짜</span>
            <label className="switch-label">
              <input type="checkbox" className="switch" checked={isPeriod} onChange={(e) => {
                setIsPeriod(e.target.checked)
                if (e.target.checked && !endDate) setEndDate(startDate)
              }} />
              기간
            </label>
          </div>
          <div className="row-2">
            <label className="field">
              {isPeriod && <span>시작일</span>}
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            </label>
            {isPeriod && (
              <label className="field">
                <span>종료일</span>
                <input type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} required />
              </label>
            )}
          </div>
        </section>

        <section className="editor-section">
          <div className="section-head">
            <span>시간</span>
            <label className="switch-label">
              <input type="checkbox" className="switch" checked={hasTime} onChange={(e) => setHasTime(e.target.checked)} />
              시간 지정
            </label>
          </div>
          {hasTime ? (
            <div className="row-2">
              <label className="field">
                <span>시작</span>
                <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
              </label>
              <label className="field">
                <span>끝 (선택)</span>
                <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
              </label>
            </div>
          ) : (
            <p className="hint">종일 — 달력과 데일리에서 맨 위에 보여요.</p>
          )}
        </section>

        <section className="editor-section">
          <div className="section-head"><span>태그 <small className="hint">선택 · 먼저 고른 태그가 대표색</small></span></div>
          <TagPicker value={tagIds} onChange={setTagIds} />
        </section>

        <label className="field">
          <span>메모</span>
          <textarea rows={3} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="메모 (선택)" />
        </label>

        {error && <p className="form-error" role="alert">{error}</p>}

        {confirmDelete ? (
          <ConfirmBox
            message="이 할일을 삭제할까요? 되돌릴 수 없어요."
            busy={busy}
            onConfirm={remove}
            onCancel={() => setConfirmDelete(false)}
          />
        ) : (
          <div className="dialog-actions">
            {onDelete && (
              <button type="button" className="btn btn-danger btn-ghost" onClick={() => setConfirmDelete(true)} disabled={busy}>
                <Icon name="trash" size={18} /> 삭제
              </button>
            )}
            <span className="spacer" />
            <button type="button" className="btn" onClick={onClose} disabled={busy}>취소</button>
            <button className="btn btn-primary" disabled={busy}>{busy ? '저장 중…' : '저장'}</button>
          </div>
        )}
      </form>
    </Dialog>
  )
}
