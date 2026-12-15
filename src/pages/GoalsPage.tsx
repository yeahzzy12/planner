import { useMemo, useState, type CSSProperties, type FormEvent } from 'react'
import Dialog from '../components/Dialog'
import Icon from '../components/Icon'
import TagChip from '../components/TagChip'
import RoutineEditor from '../features/routines/RoutineEditor'
import { useRoutines } from '../features/routines/useRoutines'
import { useOccurrenceDialog } from '../features/routines/useOccurrenceActions'
import TagFilter from '../features/tags/TagFilter'
import { useTags } from '../features/tags/tagsContext'
import { formatDate, formatTimeRange, relativeDateLabel, todayISO } from '../lib/date'
import { describeRule } from '../lib/recurrence'
import { goalProgress, type GoalProgress } from '../lib/schedule'
import { matchesTagFilter } from '../lib/tagFilter'
import { NO_TAG_COLOR, type Occurrence, type Series } from '../lib/types'

type Editing = { mode: 'new' } | { mode: 'edit'; id: string } | null

export default function GoalsPage() {
  const api = useRoutines()
  const { series, loading, error, createRoutine, updateSeries, deleteSeries, setOccurrenceDone, addRecord, deleteCompletion } = api
  const { filter, setFilter } = useTags()
  const [editing, setEditing] = useState<Editing>(null)
  const [recording, setRecording] = useState<string | null>(null) // series id
  const [actionError, setActionError] = useState<string | null>(null)
  const { openOccurrence, dialog } = useOccurrenceDialog(api, (s) => setEditing({ mode: 'edit', id: s.id }))

  const today = todayISO()
  const goals = useMemo(
    () =>
      series
        .filter((s) => s.kind === 'goal' && matchesTagFilter(s.current.tagIds, filter))
        .map((s) => ({ s, p: goalProgress(s, today) })),
    [series, filter, today],
  )
  const active = goals.filter((g) => !g.p.achieved)
  const achieved = goals.filter((g) => g.p.achieved)
  const editingSeries = editing?.mode === 'edit' ? series.find((s) => s.id === editing.id) ?? null : null
  const recordingSeries = recording ? series.find((s) => s.id === recording) ?? null : null

  const card = ({ s, p }: { s: Series; p: GoalProgress }) => (
    <GoalCard
      key={s.id}
      series={s}
      progress={p}
      today={today}
      onEdit={() => setEditing({ mode: 'edit', id: s.id })}
      onRecord={() => setRecording(s.id)}
      onOpenDay={openOccurrence}
      onToggleToday={async (occ, done) => setActionError(await setOccurrenceDone(occ, done))}
    />
  )

  return (
    <div className="page page-wide">
      <header className="page-header">
        <h1>목표</h1>
        <button className="btn btn-primary" onClick={() => setEditing({ mode: 'new' })}>
          <Icon name="plus" size={18} /> 목표
        </button>
      </header>

      <TagFilter value={filter} onChange={setFilter} />

      {(error || actionError) && <p className="form-error">{error ? `목표를 불러오지 못했어요: ${error}` : actionError}</p>}

      {loading ? (
        <div className="empty">불러오는 중…</div>
      ) : goals.length === 0 ? (
        <div className="empty">
          {filter.length ? '고른 태그의 목표가 없어요.' : '"+ 목표"로 만들어 보세요. 예: 강의 40강 듣기'}
        </div>
      ) : (
        <>
          {active.length > 0 && <div className="card-grid">{active.map(card)}</div>}
          {achieved.length > 0 && (
            <section className="group">
              <h2 className="group-title">달성한 목표 <span className="count">{achieved.length}</span></h2>
              <div className="card-grid">{achieved.map(card)}</div>
            </section>
          )}
        </>
      )}

      {editing && (
        <RoutineEditor
          key={editing.mode === 'edit' ? editing.id : 'new'}
          kind="goal"
          series={editingSeries}
          onClose={() => setEditing(null)}
          onSave={(input) => (editingSeries ? updateSeries(editingSeries, input) : createRoutine('goal', input))}
          onDelete={editingSeries ? () => deleteSeries(editingSeries) : undefined}
        >
          {editingSeries && editingSeries.completions.length > 0 && (
            <RecordList series={editingSeries} onDelete={(id) => deleteCompletion(id)} />
          )}
        </RoutineEditor>
      )}

      {recordingSeries && (
        <RecordDialog
          series={recordingSeries}
          onClose={() => setRecording(null)}
          onSave={(date) => addRecord(recordingSeries, date)}
        />
      )}
      {dialog}
    </div>
  )
}

interface CardProps {
  series: Series
  progress: GoalProgress
  today: string
  onEdit: () => void
  onRecord: () => void
  onOpenDay: (occ: Occurrence) => void
  onToggleToday: (occ: Occurrence, done: boolean) => void
}

function GoalCard({ series, progress: p, today, onEdit, onRecord, onOpenDay, onToggleToday }: CardProps) {
  const { tagById } = useTags()
  const cur = series.current
  const unit = cur.unit ?? ''
  const tags = cur.tagIds.map((id) => tagById.get(id)).filter((t) => t !== undefined)
  const color = tags[0]?.color ?? NO_TAG_COLOR
  const todayPlanned = p.planned[0]?.date === today ? p.planned[0] : null
  const todayDone = series.completions.some((c) => c.date === today && c.scheduled)

  return (
    <article className={`card goal-card${p.achieved ? ' achieved' : ''}`} style={{ '--habit-color': color } as CSSProperties}>
      <header className="habit-head">
        <button type="button" className="habit-title" onClick={onEdit}>
          <span className="tag-dot" style={{ background: color }} />
          <span>{cur.title}</span>
        </button>
        {todayPlanned && (
          <button type="button" className="today-check" onClick={() => onToggleToday(todayPlanned, true)}>
            오늘 하기
          </button>
        )}
        {!todayPlanned && todayDone && <span className="today-check on">✓ 오늘 완료</span>}
      </header>

      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={p.target} aria-valuenow={p.count} aria-label="진행률">
        <div className="progress-fill" style={{ width: `${p.percent}%` }} />
      </div>
      <div className="progress-text">
        <strong>{p.count}</strong> / {p.target}{unit} <span className="percent">{p.percent}%</span>
      </div>

      <p className="habit-meta">
        {p.achieved
          ? `🎉 ${p.achievedDate ? formatDate(p.achievedDate) : ''} 달성`
          : `남은 ${p.remaining}${unit}${p.expectedEnd ? ` · 예상 완료 ${formatDate(p.expectedEnd)}` : ''}`}
      </p>
      <p className="habit-meta">
        {describeRule(cur)}
        {cur.repeat_freq && ` · ${formatTimeRange(cur.start_time, cur.end_time)}`}
      </p>
      {!p.achieved && p.shortBy > 0 && cur.repeat_freq && (
        <p className="hint warn">반복 일정이 끝나서 {p.shortBy}{unit}만큼 일정이 부족해요.</p>
      )}
      {tags.length > 0 && <div className="item-tags">{tags.map((t) => <TagChip key={t.id} name={t.name} color={t.color} />)}</div>}

      {!p.achieved && p.planned.length > 0 && (
        <div className="next-dates">
          <span className="hint">다음 일정</span>
          {p.planned.slice(0, 4).map((o) => (
            <button key={o.date} type="button" className="date-pill" onClick={() => onOpenDay(o)}>
              {relativeDateLabel(o.date)}
            </button>
          ))}
          {p.planned.length > 4 && <span className="hint">외 {p.planned.length - 4}개</span>}
        </div>
      )}

      {!p.achieved && (
        <footer className="goal-foot">
          <button type="button" className="btn btn-sm" onClick={onRecord}>
            <Icon name="plus" size={16} /> 1{unit} 기록
          </button>
        </footer>
      )}
    </article>
  )
}

function RecordDialog({ series, onSave, onClose }: { series: Series; onSave: (date: string) => Promise<string | null>; onClose: () => void }) {
  const [date, setDate] = useState(todayISO())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const unit = series.current.unit ?? '회'

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const err = await onSave(date)
    setBusy(false)
    if (err) setError(err)
    else onClose()
  }

  return (
    <Dialog title={`${series.current.title} · 1${unit} 기록`} onClose={onClose}>
      <form onSubmit={submit} className="editor">
        <label className="field">
          <span>한 날짜</span>
          <input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <p className="hint">예정일이 아닌 날에도 기록할 수 있어요. 기록하면 남은 일정이 하나 줄어요.</p>
        {error && <p className="form-error">{error}</p>}
        <div className="dialog-actions">
          <span className="spacer" />
          <button type="button" className="btn" onClick={onClose} disabled={busy}>취소</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? '저장 중…' : '기록'}</button>
        </div>
      </form>
    </Dialog>
  )
}

function RecordList({ series, onDelete }: { series: Series; onDelete: (id: string) => Promise<string | null> }) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const recs = [...series.completions].reverse()
  return (
    <section className="editor-section">
      <div className="section-head"><span>기록 {recs.length}개</span></div>
      <ul className="record-list">
        {recs.map((c, i) => (
          <li key={c.id}>
            <span className="record-no">{recs.length - i}</span>
            <span>{formatDate(c.date)}</span>
            {!c.scheduled && <span className="badge">추가 기록</span>}
            <span className="spacer" />
            <button
              type="button"
              className="icon-btn"
              aria-label="기록 삭제"
              disabled={busyId === c.id}
              onClick={async () => {
                setBusyId(c.id)
                await onDelete(c.id)
                setBusyId(null)
              }}
            >
              <Icon name="close" size={16} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
