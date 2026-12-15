export interface Tag {
  id: string
  user_id: string
  name: string
  color: string
  created_at: string
  updated_at: string
}

export interface Todo {
  id: string
  user_id: string
  title: string
  start_date: string
  end_date: string | null
  start_time: string | null
  end_time: string | null
  memo: string
  done: boolean
  done_at: string | null
  created_at: string
  updated_at: string
  /** 태그 id — 순서대로, 첫 번째가 대표색 */
  tagIds: string[]
}

export type TodoInput = Pick<Todo, 'title' | 'start_date' | 'end_date' | 'start_time' | 'end_time' | 'memo' | 'tagIds'>

/** 태그가 없을 때 쓰는 기본 회색 */
export const NO_TAG_COLOR = '#9B9BA0'

// ---------------------------------------------------------
// 반복 항목 (습관 · 목표)
// ---------------------------------------------------------
export type RoutineKind = 'habit' | 'goal'
export type RepeatFreq = 'weekly' | 'monthly' | 'yearly'
export type MonthMode = 'day' | 'weekday'

/** 반복 규칙. freq 가 null 이면 반복 없음 (목표만) */
export interface RepeatRule {
  repeat_freq: RepeatFreq | null
  repeat_interval: number
  weekdays: number[] // 0=일 … 6=토 (weekly)
  month_mode: MonthMode | null // monthly · yearly
  month_day: number | null // 1~31
  month_week: number | null // 1~4, 5=마지막
  month_weekday: number | null // 0~6
  year_month: number | null // 1~12 (yearly)
}

export interface Routine extends RepeatRule {
  id: string
  user_id: string
  kind: RoutineKind
  series_id: string
  title: string
  start_time: string | null
  end_time: string | null
  start_date: string
  end_date: string | null
  target_count: number | null
  unit: string | null
  memo: string
  created_at: string
  updated_at: string
  tagIds: string[]
}

export interface RoutineException {
  id: string
  routine_id: string
  date: string
  cancelled: boolean
  title: string | null
  start_time: string | null
  end_time: string | null
  all_day: boolean | null
  memo: string | null
}

export interface Completion {
  id: string
  routine_id: string
  date: string
  scheduled: boolean
  done_at: string
}

/** "이후 모두 수정"으로 나뉜 구간들을 묶은 하나의 습관/목표 */
export interface Series {
  id: string // series_id
  kind: RoutineKind
  /** 시작일 순 */
  segments: Routine[]
  /** 오늘이 속한 구간, 없으면 마지막 구간 — 제목·태그·목표 횟수 등 대표 값 */
  current: Routine
  completions: Completion[]
  /** `${routine_id}|${date}` → 예외 */
  exceptions: Map<string, RoutineException>
}

/** 화면에 그릴 반복 일정 하나 */
export interface Occurrence {
  seriesId: string
  routineId: string
  kind: RoutineKind
  date: string
  title: string
  start_time: string | null
  end_time: string | null
  memo: string
  tagIds: string[]
  done: boolean
  /** 지난 예정일인데 안 함 */
  missed: boolean
  hasException: boolean
}

/** 편집 화면에서 다루는 값 */
export interface RoutineInput extends RepeatRule {
  title: string
  start_time: string | null
  end_time: string | null
  start_date: string
  end_date: string | null
  target_count: number | null
  unit: string | null
  memo: string
  tagIds: string[]
}
