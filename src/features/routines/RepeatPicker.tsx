import { defaultRule, describeRule, WEEK_LABELS, WEEKDAY_LABELS, type RepeatChoice } from '../../lib/recurrence'
import { parseISO } from '../../lib/date'
import type { RepeatRule } from '../../lib/types'

type Choice = RepeatChoice

function choiceOf(r: RepeatRule): Choice {
  if (!r.repeat_freq) return 'none'
  if (r.repeat_freq === 'monthly' && r.repeat_interval === 3) return 'quarterly'
  return r.repeat_freq
}

interface Props {
  value: RepeatRule
  onChange: (r: RepeatRule) => void
  startDate: string
  allowNone?: boolean
}

export default function RepeatPicker({ value, onChange, startDate, allowNone }: Props) {
  const choice = choiceOf(value)
  const set = (patch: Partial<RepeatRule>) => onChange({ ...value, ...patch })

  const choices: { id: Choice; label: string }[] = [
    ...(allowNone ? [{ id: 'none' as const, label: '반복 없음' }] : []),
    { id: 'weekly', label: '매주' },
    { id: 'monthly', label: '매월' },
    { id: 'quarterly', label: '분기' },
    { id: 'yearly', label: '매년' },
  ]

  const toggleDay = (w: number) =>
    set({ weekdays: value.weekdays.includes(w) ? value.weekdays.filter((x) => x !== w) : [...value.weekdays, w].sort() })

  const unit = choice === 'weekly' ? '주' : choice === 'yearly' ? '년' : '개월'

  return (
    <div className="repeat-picker">
      <div className="segmented segmented-full" role="radiogroup" aria-label="반복">
        {choices.map((c) => (
          <button
            key={c.id}
            type="button"
            role="radio"
            aria-checked={choice === c.id}
            aria-selected={choice === c.id}
            onClick={() => choice !== c.id && onChange(defaultRule(startDate, c.id))}
          >
            {c.label}
          </button>
        ))}
      </div>

      {(choice === 'weekly' || choice === 'monthly' || choice === 'yearly') && (
        <label className="inline-field">
          <input
            type="number"
            min={1}
            max={99}
            value={value.repeat_interval}
            onChange={(e) => set({ repeat_interval: Math.max(1, Math.min(99, Number(e.target.value) || 1)) })}
            aria-label="반복 간격"
          />
          {unit}마다
        </label>
      )}

      {choice === 'weekly' && (
        <>
          <div className="weekday-picker" role="group" aria-label="요일">
            {WEEKDAY_LABELS.map((l, w) => (
              <button
                key={w}
                type="button"
                className={`weekday${w === 0 ? ' sun' : w === 6 ? ' sat' : ''}`}
                aria-pressed={value.weekdays.includes(w)}
                onClick={() => toggleDay(w)}
              >
                {l}
              </button>
            ))}
          </div>
          <div className="quick-row">
            <button type="button" className="link" onClick={() => set({ weekdays: [0, 1, 2, 3, 4, 5, 6] })}>매일</button>
            <button type="button" className="link" onClick={() => set({ weekdays: [1, 2, 3, 4, 5] })}>평일</button>
            <button type="button" className="link" onClick={() => set({ weekdays: [0, 6] })}>주말</button>
          </div>
        </>
      )}

      {(choice === 'monthly' || choice === 'quarterly' || choice === 'yearly') && (
        <div className="month-rule">
          {choice === 'yearly' && (
            <select value={value.year_month ?? 1} onChange={(e) => set({ year_month: Number(e.target.value) })} aria-label="월">
              {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1}월</option>)}
            </select>
          )}
          <label className="radio-line">
            <input type="radio" checked={value.month_mode === 'day'} onChange={() => set({ month_mode: 'day', month_day: value.month_day ?? parseISO(startDate).getDate() })} />
            <select
              value={value.month_day ?? 1}
              onChange={(e) => set({ month_mode: 'day', month_day: Number(e.target.value) })}
              aria-label="날짜"
            >
              {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}일</option>)}
            </select>
          </label>
          <label className="radio-line">
            <input type="radio" checked={value.month_mode === 'weekday'} onChange={() => {
              const d = parseISO(startDate)
              set({ month_mode: 'weekday', month_week: value.month_week ?? Math.min(4, Math.ceil(d.getDate() / 7)), month_weekday: value.month_weekday ?? d.getDay() })
            }} />
            <select value={value.month_week ?? 1} onChange={(e) => set({ month_mode: 'weekday', month_week: Number(e.target.value), month_weekday: value.month_weekday ?? 1 })} aria-label="몇째 주">
              {[1, 2, 3, 4, 5].map((w) => <option key={w} value={w}>{WEEK_LABELS[w]}</option>)}
            </select>
            <select value={value.month_weekday ?? 1} onChange={(e) => set({ month_mode: 'weekday', month_weekday: Number(e.target.value), month_week: value.month_week ?? 1 })} aria-label="요일">
              {WEEKDAY_LABELS.map((l, w) => <option key={w} value={w}>{l}요일</option>)}
            </select>
          </label>
          {value.month_mode === 'day' && (value.month_day ?? 0) > 28 && (
            <p className="hint">{value.month_day}일이 없는 달은 그 달의 마지막 날로 잡혀요.</p>
          )}
        </div>
      )}

      {choice !== 'none' && <p className="rule-summary">{describeRule(value)} · {startDate.replaceAll('-', '.')}부터</p>}
    </div>
  )
}
