import type { CSSProperties } from 'react'
import { formatTime, todayISO } from '../../lib/date'
import type { PlanItem } from '../../lib/planItems'
import { hourLabel, hourSpan, layoutSpans } from '../../lib/timeLayout'
import { NO_TAG_COLOR } from '../../lib/types'
import { useTags } from '../tags/tagsContext'

const SOURCE_LABEL = { todo: '할일', habit: '습관', goal: '목표' }

/** 오후 3:00~6:00 처럼 짧게 (오전/오후가 같으면 한 번만) */
function shortRange(start: string, end: string | null): string {
  const a = formatTime(start)
  if (!end) return a
  const b = formatTime(end)
  return a.slice(0, 2) === b.slice(0, 2) ? `${a}~${b.slice(3)}` : `${a}~${b}`
}

interface Props {
  /** 시간이 정해진 그날 항목 */
  items: PlanItem[]
  /** 보여줄 범위 (시작 시 ~ 끝 시, 끝 미포함). 범위 밖 항목이 있으면 늘어난다 */
  startHour: number
  endHour: number
  isToday: boolean
  /** 지금 시각 (분) */
  nowMin: number
  onOpen: (item: PlanItem) => void
  onToggle: (item: PlanItem, done: boolean) => void
  onAdd: (hour: number) => void
}

/** 데일리 시간대: 1시간 칸 위에 항목을 시작~끝 길이의 블록으로, 겹치면 나란히 놓는다 */
export default function DayTimeline({ items, startHour, endHour, isToday, nowMin, onOpen, onToggle, onAdd }: Props) {
  const { tagById } = useTags()
  const today = todayISO()

  const placed = layoutSpans(items.map((item) => ({ item, span: hourSpan(item.start_time!, item.end_time) })))
  const first = Math.min(startHour, ...placed.map((p) => p.span.startHour))
  const last = Math.max(endHour, ...placed.map((p) => p.span.endHour))
  const hours = Array.from({ length: last - first }, (_, i) => first + i)
  const nowHour = Math.floor(nowMin / 60)
  const showNow = isToday && nowHour >= first && nowHour < last

  return (
    <div className="tl" style={{ '--tl-rows': hours.length } as CSSProperties}>
      <div className="tl-labels">
        {hours.map((h) => (
          <div key={h} className={`tl-label${isToday && h < nowHour ? ' past' : ''}${isToday && h === nowHour ? ' now' : ''}`}>
            {hourLabel(h)}
            {isToday && h === nowHour && <span className="now-badge">지금</span>}
          </div>
        ))}
      </div>

      <div className="tl-grid">
        {hours.map((h, i) => (
          <button
            key={h}
            type="button"
            className="tl-slot"
            style={{ top: `calc(${i} * var(--hour-h))` }}
            onClick={() => onAdd(h)}
            aria-label={`${hourLabel(h)}에 할일 추가`}
          >
            <span>+</span>
          </button>
        ))}

        {showNow && <div className="tl-now" style={{ top: `calc(${(nowMin - first * 60) / 60} * var(--hour-h))` }} aria-hidden />}

        {placed.map(({ item, span, lane, lanes }) => {
          const color = tagById.get(item.tagIds[0] ?? '')?.color ?? NO_TAG_COLOR
          const canCheck = item.source === 'todo' || item.start <= today
          const rows = span.endHour - span.startHour
          return (
            <div
              key={item.key}
              className={`tl-ev${item.done ? ' done' : ''}${item.missed ? ' missed' : ''}${lanes >= 3 ? ' narrow' : ''}`}
              style={
                {
                  '--ev-color': color,
                  top: `calc(${span.startHour - first} * var(--hour-h) + 2px)`,
                  height: `calc(${rows} * var(--hour-h) - 4px)`,
                  left: `calc(${lane} / ${lanes} * 100%)`,
                  width: `calc(100% / ${lanes} - 4px)`,
                } as CSSProperties
              }
            >
              <button
                type="button"
                className="tl-check"
                style={{ borderRadius: item.source === 'todo' ? '50%' : 5, background: item.done ? color : undefined }}
                aria-label={item.done ? `${item.title} 완료 취소` : `${item.title} 완료`}
                aria-pressed={item.done}
                disabled={!canCheck}
                title={canCheck ? undefined : '아직 예정일이 아니에요'}
                onClick={() => onToggle(item, !item.done)}
              >
                {item.done && (
                  <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M5 12l5 5 9-10" />
                  </svg>
                )}
              </button>
              <button type="button" className="tl-body" onClick={() => onOpen(item)}>
                <span className="tl-title">{item.title}</span>
                <span className="tl-meta">
                  {shortRange(item.start_time!, item.end_time)}
                  {lanes < 3 && ` · ${SOURCE_LABEL[item.source]}`}
                  {item.missed && ' · 놓침'}
                </span>
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
