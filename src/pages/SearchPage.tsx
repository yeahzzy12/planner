import { useMemo, useState, type ReactNode } from 'react'
import Icon from '../components/Icon'
import TagChip from '../components/TagChip'
import { useTodos } from '../features/todos/useTodos'
import { useRoutines } from '../features/routines/useRoutines'
import { usePlanEditors } from '../features/plan/usePlanEditors'
import TagFilter from '../features/tags/TagFilter'
import { useTags } from '../features/tags/tagsContext'
import { formatDateRange, formatTimeRange, todayISO } from '../lib/date'
import { describeRule } from '../lib/recurrence'
import { goalProgress } from '../lib/schedule'
import { matchesTagFilter } from '../lib/tagFilter'
import { NO_TAG_COLOR, type Series, type Todo } from '../lib/types'

/** 검색어 부분을 <mark>로 */
function highlight(text: string, q: string): ReactNode {
  if (!q) return text
  const lower = text.toLowerCase()
  const out: ReactNode[] = []
  let i = 0
  for (let at = lower.indexOf(q); at !== -1; at = lower.indexOf(q, i)) {
    if (at > i) out.push(text.slice(i, at))
    out.push(<mark key={at}>{text.slice(at, at + q.length)}</mark>)
    i = at + q.length
  }
  out.push(text.slice(i))
  return out
}

/** 메모에서 검색어 주변만 잘라 보여주기 */
function snippet(memo: string, q: string): string | null {
  const at = memo.toLowerCase().indexOf(q)
  if (at === -1) return null
  const start = Math.max(0, at - 20)
  const end = Math.min(memo.length, at + q.length + 40)
  return `${start > 0 ? '…' : ''}${memo.slice(start, end).replace(/\s+/g, ' ')}${end < memo.length ? '…' : ''}`
}

/** 습관/목표는 모든 구간과 "이 일정만" 수정한 내용까지 찾는다 */
function seriesText(s: Series): { titles: string[]; memos: string[] } {
  const titles = new Set<string>()
  const memos = new Set<string>()
  for (const seg of s.segments) {
    titles.add(seg.title)
    if (seg.memo) memos.add(seg.memo)
  }
  for (const ex of s.exceptions.values()) {
    if (ex.title) titles.add(ex.title)
    if (ex.memo) memos.add(ex.memo)
  }
  return { titles: [...titles], memos: [...memos] }
}

export default function SearchPage() {
  const todosApi = useTodos()
  const routinesApi = useRoutines()
  const editors = usePlanEditors(todosApi, routinesApi)
  const { tagById, filter, setFilter } = useTags()
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const today = todayISO()

  const todoHits = useMemo(() => {
    if (!q) return []
    return todosApi.todos
      .filter((t) => matchesTagFilter(t.tagIds, filter))
      .filter((t) => t.title.toLowerCase().includes(q) || t.memo.toLowerCase().includes(q))
      // 안 끝낸 것 먼저, 그다음 날짜가 가까운 순
      .sort((a, b) => Number(a.done) - Number(b.done) || a.start_date.localeCompare(b.start_date))
  }, [todosApi.todos, q, filter])

  const seriesHits = useMemo(() => {
    if (!q) return []
    return routinesApi.series
      .filter((s) => matchesTagFilter(s.current.tagIds, filter))
      .map((s) => ({ s, text: seriesText(s) }))
      .filter(({ text }) => [...text.titles, ...text.memos].some((x) => x.toLowerCase().includes(q)))
  }, [routinesApi.series, q, filter])

  const habits = seriesHits.filter((h) => h.s.kind === 'habit')
  const goals = seriesHits.filter((h) => h.s.kind === 'goal')
  const total = todoHits.length + seriesHits.length
  const loading = todosApi.loading || routinesApi.loading

  const tagChips = (ids: string[]) => {
    const tags = ids.map((id) => tagById.get(id)).filter((t) => t !== undefined)
    return tags.length ? <span className="item-tags">{tags.map((t) => <TagChip key={t.id} name={t.name} color={t.color} />)}</span> : null
  }
  const dot = (ids: string[]) => tagById.get(ids[0] ?? '')?.color ?? NO_TAG_COLOR

  const todoRow = (t: Todo) => {
    const memo = snippet(t.memo, q)
    return (
      <button key={t.id} type="button" className={`search-row${t.done ? ' done' : ''}`} onClick={() => editors.openTodo(t)}>
        <span className="tag-dot" style={{ background: dot(t.tagIds) }} />
        <span className="search-body">
          <span className="item-title">{highlight(t.title, q)}</span>
          <span className="item-meta">
            <span className="source-badge src-todo">할일</span>
            <span>{formatDateRange(t.start_date, t.end_date)}</span>
            <span>{formatTimeRange(t.start_time, t.end_time)}</span>
            {t.done && <span>완료</span>}
          </span>
          {memo && <span className="search-memo">{highlight(memo, q)}</span>}
          {tagChips(t.tagIds)}
        </span>
      </button>
    )
  }

  const seriesRow = ({ s, text }: { s: Series; text: ReturnType<typeof seriesText> }) => {
    const cur = s.current
    const title = text.titles.find((x) => x.toLowerCase().includes(q)) ?? cur.title
    const memo = text.memos.map((m) => snippet(m, q)).find(Boolean) ?? null
    const p = s.kind === 'goal' ? goalProgress(s, today) : null
    return (
      <button key={s.id} type="button" className="search-row" onClick={() => editors.openSeries(s)}>
        <span className="tag-dot" style={{ background: dot(cur.tagIds) }} />
        <span className="search-body">
          <span className="item-title">{highlight(title, q)}</span>
          <span className="item-meta">
            <span className={`source-badge src-${s.kind}`}>{s.kind === 'habit' ? '습관' : '목표'}</span>
            <span>{describeRule(cur)}</span>
            {p && <span>{p.count} / {p.target}{cur.unit ?? ''}{p.achieved ? ' · 달성' : ''}</span>}
          </span>
          {memo && <span className="search-memo">{highlight(memo, q)}</span>}
          {tagChips(cur.tagIds)}
        </span>
      </button>
    )
  }

  const section = (label: string, rows: ReactNode[]) =>
    rows.length > 0 && (
      <section className="group">
        <h2 className="group-title">{label} <span className="count">{rows.length}</span></h2>
        <div className="card item-list">{rows}</div>
      </section>
    )

  return (
    <div className="page">
      <header className="page-header"><h1>검색</h1></header>

      <label className="search-box">
        <Icon name="search" size={18} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="제목이나 메모로 찾기"
          autoFocus
          aria-label="검색어"
        />
        {query && (
          <button type="button" className="icon-btn" aria-label="지우기" onClick={() => setQuery('')}>
            <Icon name="close" size={16} />
          </button>
        )}
      </label>

      <TagFilter value={filter} onChange={setFilter} />

      {loading ? (
        <div className="empty">불러오는 중…</div>
      ) : !q ? (
        <p className="hint" style={{ textAlign: 'center' }}>할일 · 습관 · 목표의 제목과 메모에서 찾아요.</p>
      ) : total === 0 ? (
        <div className="empty">"{query.trim()}"에 맞는 항목이 없어요.{filter.length > 0 && ' 태그 필터도 확인해 보세요.'}</div>
      ) : (
        <div className="groups">
          {section('할일', todoHits.map(todoRow))}
          {section('습관', habits.map(seriesRow))}
          {section('목표', goals.map(seriesRow))}
        </div>
      )}

      {editors.dialogs}
    </div>
  )
}
