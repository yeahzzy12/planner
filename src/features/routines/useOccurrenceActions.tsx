import { useState } from 'react'
import OccurrenceEditor from './OccurrenceEditor'
import type { Occurrence, Series } from '../../lib/types'
import type { useRoutines } from './useRoutines'

type Api = ReturnType<typeof useRoutines>

/** 날짜 하나 상세(이 일정만/이후 모두)를 여는 상태와 다이얼로그 */
export function useOccurrenceDialog(api: Api, onOpenSeries?: (s: Series) => void) {
  const [open, setOpen] = useState<{ seriesId: string; occ: Occurrence } | null>(null)
  const series = open ? api.series.find((s) => s.id === open.seriesId) : undefined

  const dialog =
    open && series ? (
      <OccurrenceEditor
        key={`${open.seriesId}|${open.occ.date}`}
        series={series}
        occ={open.occ}
        onToggleDone={(done) => api.setOccurrenceDone(open.occ, done)}
        onSave={(ch, scope) => api.editOccurrence(series, open.occ, ch, scope)}
        onDelete={(scope) => api.deleteOccurrence(series, open.occ, scope)}
        onOpenSeries={onOpenSeries ? () => { setOpen(null); onOpenSeries(series) } : undefined}
        onClose={() => setOpen(null)}
      />
    ) : null

  return { openOccurrence: (occ: Occurrence) => setOpen({ seriesId: occ.seriesId, occ }), dialog }
}
