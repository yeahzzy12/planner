import { useState, type FormEvent, type ReactNode } from 'react'
import Dialog from '../../components/Dialog'
import ConfirmBox from '../../components/ConfirmBox'
import Icon from '../../components/Icon'
import TagPicker from '../tags/TagPicker'
import RepeatPicker from './RepeatPicker'
import { defaultRule } from '../../lib/recurrence'
import { timeInputValue, todayISO } from '../../lib/date'
import type { RepeatRule, RoutineInput, RoutineKind, Series } from '../../lib/types'

interface Props {
  kind: RoutineKind
  series: Series | null // null = 새로 만들기
  defaultStartDate?: string
  onSave: (input: RoutineInput) => Promise<string | null>
  onDelete?: () => Promise<string | null>
  onClose: () => void
  /** 목표의 기록 목록 등 추가 영역 */
  children?: ReactNode
}

const NAMES = { habit: '습관', goal: '목표' }

export default function RoutineEditor({ kind, series, defaultStartDate, onSave, onDelete, onClose, children }: Props) {
  const cur = series?.current
  const today = todayISO()
  const started = Boolean(series) && (series!.segments.length > 1 || cur!.start_date < today || series!.completions.length > 0)

  const [title, setTitle] = useState(cur?.title ?? '')
  const [startDate, setStartDate] = useState(series?.segments[0].start_date ?? defaultStartDate ?? today)
  const [rule, setRule] = useState<RepeatRule>(() =>
    cur
      ? {
          repeat_freq: cur.repeat_freq, repeat_interval: cur.repeat_interval, weekdays: cur.weekdays,
          month_mode: cur.month_mode, month_day: cur.month_day, month_week: cur.month_week,
          month_weekday: cur.month_weekday, year_month: cur.year_month,
        }
      : defaultRule(defaultStartDate ?? today),
  )
  const [hasTime, setHasTime] = useState(Boolean(cur?.start_time))
  const [startTime, setStartTime] = useState(timeInputValue(cur?.start_time ?? null) || '07:00')
  const [endTime, setEndTime] = useState(timeInputValue(cur?.end_time ?? null))
  const lastEnd = series?.segments.at(-1)?.end_date ?? null
  const [hasEnd, setHasEnd] = useState(Boolean(lastEnd))
  const [endDate, setEndDate] = useState(lastEnd ?? '')
  const [target, setTarget] = useState(String(cur?.target_count ?? 10))
  const [unit, setUnit] = useState(cur?.unit ?? '회')
  const [tagIds, setTagIds] = useState<string[]>(cur?.tagIds ?? [])
  const [memo, setMemo] = useState(cur?.memo ?? '')

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  function validate(): string | null {
    if (!title.trim()) return '제목을 입력해 주세요.'
    if (rule.repeat_freq === 'weekly' && rule.weekdays.length === 0) return '요일을 하나 이상 골라 주세요.'
    if (hasTime && endTime && endTime <= startTime) return '끝나는 시간이 시작 시간보다 늦어야 해요.'
    if (kind === 'goal') {
      const n = Number(target)
      if (!Number.isInteger(n) || n < 1) return '총 횟수는 1 이상이어야 해요.'
    }
    if (kind === 'habit' && hasEnd) {
      if (!endDate) return '종료일을 골라 주세요.'
      const min = started ? today : startDate
      if (endDate < min) return started ? '종료일은 오늘 이후로 골라 주세요.' : '종료일이 시작일보다 빨라요.'
    }
    return null
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const v = validate()
    if (v) return setError(v)
    setBusy(true)
    const err = await onSave({
      ...rule,
      title: title.trim(),
      start_date: startDate,
      end_date: kind === 'habit' && hasEnd ? endDate : null,
      start_time: hasTime ? startTime : null,
      end_time: hasTime && endTime ? endTime : null,
      target_count: kind === 'goal' ? Number(target) : null,
      unit: kind === 'goal' ? unit.trim() || null : null,
      memo,
      tagIds,
    })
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
    <Dialog title={series ? NAMES[kind] : `새 ${NAMES[kind]}`} onClose={onClose}>
      <form onSubmit={submit} className="editor">
        <input
          className="title-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={kind === 'habit' ? '습관 이름 (예: 아침 운동)' : '목표 이름 (예: 토익 강의 듣기)'}
          maxLength={200}
          autoFocus={!series}
          aria-label="제목"
        />

        {kind === 'goal' && (
          <section className="editor-section">
            <div className="section-head"><span>목표 횟수</span></div>
            <div className="row-2">
              <label className="field">
                <span>총 횟수</span>
                <input type="number" min={1} max={100000} value={target} onChange={(e) => setTarget(e.target.value)} required />
              </label>
              <label className="field">
                <span>단위</span>
                <input value={unit} onChange={(e) => setUnit(e.target.value)} maxLength={10} placeholder="강, 권, 회…" />
              </label>
            </div>
          </section>
        )}

        <section className="editor-section">
          <div className="section-head"><span>반복</span></div>
          {!started && (
            <label className="field">
              <span>시작일</span>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
            </label>
          )}
          <RepeatPicker value={rule} onChange={setRule} startDate={started ? today : startDate} allowNone={kind === 'goal'} />
          {kind === 'goal' && rule.repeat_freq && <p className="hint">남은 횟수만큼만 일정이 잡혀요. 예상 완료일은 자동으로 계산돼요.</p>}
          {kind === 'goal' && !rule.repeat_freq && <p className="hint">달력에는 표시되지 않고, "+1 기록"으로만 진행해요.</p>}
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
            <p className="hint">종일</p>
          )}
        </section>

        {kind === 'habit' && (
          <section className="editor-section">
            <div className="section-head">
              <span>종료일</span>
              <label className="switch-label">
                <input type="checkbox" className="switch" checked={hasEnd} onChange={(e) => {
                  setHasEnd(e.target.checked)
                  if (e.target.checked && !endDate) setEndDate(started ? today : startDate)
                }} />
                종료일 지정
              </label>
            </div>
            {hasEnd ? (
              <label className="field">
                <input type="date" value={endDate} min={started ? today : startDate} onChange={(e) => setEndDate(e.target.value)} aria-label="종료일" />
              </label>
            ) : (
              <p className="hint">계속 반복</p>
            )}
          </section>
        )}

        {started && (
          <p className="form-notice">반복·시간·종료일을 바꾸면 <b>오늘부터</b> 적용돼요. 이전 일정과 기록은 그대로예요.</p>
        )}

        <section className="editor-section">
          <div className="section-head"><span>태그 <small className="hint">선택 · 먼저 고른 태그가 대표색</small></span></div>
          <TagPicker value={tagIds} onChange={setTagIds} />
        </section>

        <label className="field">
          <span>메모</span>
          <textarea rows={3} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="메모 (선택)" />
        </label>

        {children}

        {error && <p className="form-error" role="alert">{error}</p>}

        {confirmDelete ? (
          <ConfirmBox
            message={`이 ${kind === 'habit' ? '습관과' : '목표와'} 지금까지의 기록을 모두 삭제할까요? 되돌릴 수 없어요.`}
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
