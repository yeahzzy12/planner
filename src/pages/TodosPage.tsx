import { useMemo, useState } from 'react'
import Icon from '../components/Icon'
import TodoEditor from '../features/todos/TodoEditor'
import TodoRow from '../features/todos/TodoRow'
import { useTodos } from '../features/todos/useTodos'
import TagFilter from '../features/tags/TagFilter'
import { useTags } from '../features/tags/tagsContext'
import { matchesTagFilter } from '../lib/tagFilter'
import { relativeDateLabel, todayISO } from '../lib/date'
import type { Todo } from '../lib/types'

type Tab = 'upcoming' | 'done'
type Editing = { mode: 'new' } | { mode: 'edit'; id: string } | null

/** 종일 먼저, 그다음 시간순 */
function byTime(a: Todo, b: Todo): number {
  if (!a.start_time !== !b.start_time) return a.start_time ? 1 : -1
  return (a.start_time ?? '').localeCompare(b.start_time ?? '') || a.created_at.localeCompare(b.created_at)
}

interface Group {
  key: string
  label: string
  items: Todo[]
  tone?: 'warn'
}

function groupUpcoming(todos: Todo[], today: string): Group[] {
  const overdue: Todo[] = []
  const todayItems: Todo[] = []
  const later = new Map<string, Todo[]>()
  for (const t of todos) {
    const end = t.end_date ?? t.start_date
    if (end < today) overdue.push(t)
    else if (t.start_date <= today) todayItems.push(t)
    else later.set(t.start_date, [...(later.get(t.start_date) ?? []), t])
  }
  const groups: Group[] = []
  if (overdue.length)
    groups.push({
      key: 'overdue',
      label: '밀린 할일',
      tone: 'warn',
      items: overdue.sort((a, b) => a.start_date.localeCompare(b.start_date) || byTime(a, b)),
    })
  groups.push({ key: today, label: '오늘', items: todayItems.sort(byTime) })
  for (const [date, items] of [...later.entries()].sort(([a], [b]) => a.localeCompare(b)))
    groups.push({ key: date, label: relativeDateLabel(date), items: items.sort(byTime) })
  return groups
}

export default function TodosPage() {
  const { todos, loading, error, createTodo, updateTodo, setDone, deleteTodo } = useTodos()
  const [tab, setTab] = useState<Tab>('upcoming')
  const { filter, setFilter } = useTags()
  const [editing, setEditing] = useState<Editing>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  // 방금 체크한 항목은 탭을 바꿀 때까지 그 자리에 둔다 (줄 긋기만)
  const [justToggled, setJustToggled] = useState<Set<string>>(new Set())

  const today = todayISO()
  const filtered = useMemo(() => todos.filter((t) => matchesTagFilter(t.tagIds, filter)), [todos, filter])

  const upcomingGroups = useMemo(
    () => groupUpcoming(filtered.filter((t) => !t.done || justToggled.has(t.id)), today),
    [filtered, justToggled, today],
  )
  const doneItems = useMemo(
    () =>
      filtered
        .filter((t) => t.done || justToggled.has(t.id))
        .sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? '')),
    [filtered, justToggled],
  )

  async function toggle(t: Todo, done: boolean) {
    setJustToggled((s) => new Set(s).add(t.id))
    const err = await setDone(t.id, done)
    setActionError(err)
  }

  function switchTab(next: Tab) {
    setTab(next)
    setJustToggled(new Set())
  }

  const editingTodo = editing?.mode === 'edit' ? todos.find((t) => t.id === editing.id) ?? null : null

  return (
    <div className="page">
      <header className="page-header">
        <h1>할일</h1>
        <button className="btn btn-primary" onClick={() => setEditing({ mode: 'new' })}>
          <Icon name="plus" size={18} /> 할일
        </button>
      </header>

      <div className="segmented" role="tablist">
        <button role="tab" aria-selected={tab === 'upcoming'} onClick={() => switchTab('upcoming')}>예정</button>
        <button role="tab" aria-selected={tab === 'done'} onClick={() => switchTab('done')}>완료</button>
      </div>

      <TagFilter value={filter} onChange={setFilter} />

      {(error || actionError) && <p className="form-error">{error ? `할일을 불러오지 못했어요: ${error}` : actionError}</p>}

      {loading ? (
        <div className="empty">불러오는 중…</div>
      ) : tab === 'upcoming' ? (
        <div className="groups">
          {upcomingGroups.map((g) => (
            <section key={g.key} className="group">
              <h2 className={`group-title${g.tone === 'warn' ? ' warn' : ''}`}>
                {g.label} <span className="count">{g.items.length}</span>
              </h2>
              {g.items.length === 0 ? (
                <p className="group-empty">
                  {g.key === today ? '오늘 할일이 없어요.' : '없음'}
                </p>
              ) : (
                <div className="card item-list">
                  {g.items.map((t) => (
                    <TodoRow
                      key={t.id}
                      todo={t}
                      showDate={g.key === 'overdue' || Boolean(t.end_date)}
                      onToggle={(d) => toggle(t, d)}
                      onOpen={() => setEditing({ mode: 'edit', id: t.id })}
                    />
                  ))}
                </div>
              )}
            </section>
          ))}
          {upcomingGroups.length === 1 && upcomingGroups[0].items.length === 0 && (
            <p className="hint" style={{ textAlign: 'center' }}>
              {filter.length ? '고른 태그의 예정된 할일이 없어요.' : '"+ 할일"로 추가해 보세요.'}
            </p>
          )}
        </div>
      ) : doneItems.length === 0 ? (
        <div className="empty">완료한 할일이 없어요.</div>
      ) : (
        <div className="card item-list">
          {doneItems.map((t) => (
            <TodoRow key={t.id} todo={t} onToggle={(d) => toggle(t, d)} onOpen={() => setEditing({ mode: 'edit', id: t.id })} />
          ))}
        </div>
      )}

      {editing && (
        <TodoEditor
          todo={editingTodo}
          onClose={() => setEditing(null)}
          onSave={async (input, done) => {
            if (!editingTodo) return createTodo(input)
            const err = await updateTodo(editingTodo.id, input)
            if (err) return err
            return done !== editingTodo.done ? setDone(editingTodo.id, done) : null
          }}
          onDelete={editingTodo ? () => deleteTodo(editingTodo.id) : undefined}
        />
      )}
    </div>
  )
}
