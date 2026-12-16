/** 데일리 시간대: 항목을 시간 칸(1시간 단위)에 배치하고, 겹치면 옆으로 나눈다 */

export interface TimedSpan {
  /** 시작 시 (0~23, 분은 버림) */
  startHour: number
  /** 끝 시 (미포함, 1~24). 3:00~6:00 이면 6, 3:20~6:30 이면 7 */
  endHour: number
}

/** 'HH:MM[:SS]' 시작·끝 시각 → 시간 칸 범위. 끝이 없거나 시작보다 이르면 1시간 */
export function hourSpan(startTime: string, endTime: string | null): TimedSpan {
  const startHour = Number(startTime.slice(0, 2))
  let endHour = startHour + 1
  if (endTime) {
    const h = Number(endTime.slice(0, 2))
    const m = Number(endTime.slice(3, 5))
    const end = m > 0 ? h + 1 : h // 분이 있으면 그 시간 칸까지 포함
    if (end > startHour) endHour = end
  }
  return { startHour, endHour: Math.min(endHour, 24) }
}

export interface Placed<T> {
  item: T
  span: TimedSpan
  /** 몇 번째 칸(열)인지 0부터 */
  lane: number
  /** 같이 겹치는 묶음의 전체 열 수 */
  lanes: number
}

/**
 * 겹치는 항목을 나란히 놓는다 (구글 캘린더 일간 보기 방식).
 * - 시간이 이어서 겹치는 항목끼리 한 묶음이 되고, 묶음 안에서 빈 열부터 채운다.
 * - 묶음의 열 수만큼 너비를 나눈다. 겹치지 않는 항목은 전체 너비를 쓴다.
 */
export function layoutSpans<T>(entries: { item: T; span: TimedSpan }[]): Placed<T>[] {
  const sorted = [...entries].sort(
    (a, b) => a.span.startHour - b.span.startHour || b.span.endHour - a.span.endHour,
  )
  const out: Placed<T>[] = []
  let group: Placed<T>[] = []
  let laneEnds: number[] = [] // 열마다 마지막 항목의 끝 시
  let groupEnd = -1

  const closeGroup = () => {
    for (const p of group) p.lanes = laneEnds.length
    out.push(...group)
    group = []
    laneEnds = []
  }

  for (const e of sorted) {
    if (group.length > 0 && e.span.startHour >= groupEnd) closeGroup()
    let lane = laneEnds.findIndex((end) => end <= e.span.startHour)
    if (lane === -1) {
      lane = laneEnds.length
      laneEnds.push(e.span.endHour)
    } else {
      laneEnds[lane] = e.span.endHour
    }
    group.push({ ...e, lane, lanes: 1 })
    groupEnd = Math.max(group.length === 1 ? 0 : groupEnd, e.span.endHour)
  }
  if (group.length > 0) closeGroup()
  return out
}

/** 0~24 시 → 오전 9시 / 오후 3시 */
export function hourLabel(h: number): string {
  if (h === 0 || h === 24) return '오전 12시'
  if (h < 12) return `오전 ${h}시`
  if (h === 12) return '오후 12시'
  return `오후 ${h - 12}시`
}
