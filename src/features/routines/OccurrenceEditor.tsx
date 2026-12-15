import { useState, type FormEvent } from 'react'
import Dialog from '../../components/Dialog'
import ScopeDialog from '../../components/ScopeDialog'
import Icon from '../../components/Icon'
import TagChip from '../../components/TagChip'
import { formatDate, timeInputValue, todayISO } from '../../lib/date'
import { describeRule } from '../../lib/recurrence'
import type { Occurrence, Series } from '../../lib/types'
import { useTags } from '../tags/tagsContext'
import type { OccurrenceChanges, Scope } from './useRoutines'

interface Props {
  series: Series
  occ: Occurrence
  onToggleDone: (done: boolean) => Promise<string | null>
  onSave: (changes: OccurrenceChanges, scope: Scope) => Promise<string | null>
  onDelete: (scope: Scope) => Promise<string | null>
  /** 습관/목표 전체 설정 열기 */
  onOpenSeries?: () => void
  onClose: () => void
}

/** 반복 일정의 날짜 하나 — 완료 체크, 이 일정만/이후 모두 수정·삭제 */
export default function OccurrenceEditor({ series, occ, onToggleDone, onSave, onDelete, onOpenSeries, onClose }: Props) {
  const { tagById } = useTags()
  const seg = series.segments.find((s) => s.id === occ.routineId) ?? series.current
  const [title, setTitle] = useState(occ.title)
  const [hasTime, setHasTime] = useState(Boolean(occ.start_time))
  const [startTime, setStartTime] = useState(timeInputValue(occ.start_time) || '07:00')
  const [endTime, setEndTime] = useState(timeInputValue(occ.end_time))
  const [memo, setMemo] = useState(occ.memo)
  const [done, setDone] = useState(occ.done)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [asking, setAsking] = useState<'edit' | 'delete' | null>(null)

  const canCheck = occ.date <= todayISO()
  const changes: OccurrenceChanges = {
    title: title.trim(),
    start_time: hasTime ? `${startTime}:00` : null,
    end_time: hasTime && endTime ? `${endTime}:00` : null,
    memo,
  }
  const changed =
    changes.title !== occ.title ||
    changes.memo !== occ.memo ||
    timeInputValue(changes.start_time) !== timeInputValue(occ.start_time) ||
    timeInputValue(changes.end_time) !== timeInputValue(occ.end_time)

  async function toggle() {
    const next = !done
    setDone(next)
    const err = await onToggleDone(next)
    if (err) {
      setDone(!next)
      setError(err)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!changes.title) return setError('제목을 입력해 주세요.')
    if (hasTime && endTime && endTime <= startTime) return setError('끝나는 시간이 시작 시간보다 늦어야 해요.')
    if (!changed) return onClose()
    setAsking('edit')
  }

  async function choose(scope: Scope) {
    const action = asking
    setAsking(null)
    setBusy(true)
    const err = action === 'edit' ? await onSave(changes, scope) : await onDelete(scope)
    setBusy(false)
    if (err) setError(err)
    else onClose()
  }

  const tags = seg.tagIds.map((id) => tagById.get(id)).filter((t) => t !== undefined)

  return (
    <Dialog title={formatDate(occ.date)} onClose={onClose}>
      <form onSubmit={submit} className="editor">
        <div className="occ-head">
          <button
            type="button"
            className={`done-toggle${done ? ' on' : ''}`}
            onClick={toggle}
            disabled={!canCheck || busy}
            aria-pressed={done}
          >
            <span className="done-box" aria-hidden>{done && '✓'}</span>
            {done ? '완료했어요' : canCheck ? '완료 체크' : '아직 예정일이 아니에요'}
          </button>
          <span className="hint">
            {series.kind === 'habit' ? '습관' : '목표'} · {describeRule(seg)}
          </span>
        </div>

        <input className="title-input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} aria-label="제목" />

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
            <p className="hint">종일</p>
          )}
        </section>

        <label className="field">
          <span>메모</span>
          <textarea rows={3} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="메모 (선택)" />
        </label>

        {tags.length > 0 && (
          <div className="item-tags">{tags.map((t) => <TagChip key={t.id} name={t.name} color={t.color} />)}</div>
        )}

        {occ.hasException && <p className="hint">이 날짜만 따로 수정된 일정이에요.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}

        <div className="dialog-actions">
          <button type="button" className="btn btn-danger btn-ghost" onClick={() => setAsking('delete')} disabled={busy}>
            <Icon name="trash" size={18} /> 삭제
          </button>
          {onOpenSeries && (
            <button type="button" className="btn btn-ghost" onClick={onOpenSeries} disabled={busy}>전체 설정</button>
          )}
          <span className="spacer" />
          <button className="btn btn-primary" disabled={busy}>{busy ? '저장 중…' : changed ? '저장' : '닫기'}</button>
        </div>
      </form>

      {asking && <ScopeDialog action={asking} onChoose={choose} onClose={() => setAsking(null)} />}
    </Dialog>
  )
}
