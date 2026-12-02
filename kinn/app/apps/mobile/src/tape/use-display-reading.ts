/**
 * The one reading Live shows, smoothed for the eye: knee flexion in degrees when there is a
 * model for it, otherwise the share of the calibrated comfortable bend, otherwise the tape's own
 * activation. Returns the smoothed last-10-seconds series for the graph and its latest value for
 * the big number.
 */
import { useStore } from '@/store/provider'

import { emaSeries, reachPct } from './display'
import type { Point } from './display'
import { useReadingWindow } from './use-reading-window'
import { useTape } from './use-tape'

export type ReadingKind = 'deg' | 'reach' | 'activation'

export interface DisplayReading {
  readonly kind: ReadingKind
  /** Smoothed latest value, or null with no tape. */
  readonly value: number | null
  /** Smoothed last 10 seconds, oldest first. */
  readonly series: readonly Point[]
  /** Top of the graph and the gauge for this kind. */
  readonly scaleMax: number
}

const TRACE_MS = 10_000
/** About a quarter of a second: steady to read, still keeps up with a bend. */
const NUMBER_TAU_MS = 280
const SCALE: Readonly<Record<ReadingKind, number>> = { deg: 140, reach: 150, activation: 100 }

export function useDisplayReading(): DisplayReading {
  const samples = useReadingWindow(TRACE_MS)
  const { buffer } = useTape()
  const { state } = useStore()
  const cal = state.tapeCalibration
  const last = samples[samples.length - 1]

  let kind: ReadingKind
  let raw: Point[]
  if (last && last.deg !== null) {
    kind = 'deg'
    raw = samples.filter((s) => s.deg !== null && s.sensorOk).map((s) => ({ t: s.t, v: s.deg as number }))
  } else if (last && reachPct(last.raw, cal) !== null) {
    kind = 'reach'
    raw = samples.filter((s) => s.sensorOk).map((s) => ({ t: s.t, v: reachPct(s.raw, cal) as number }))
  } else {
    kind = 'activation'
    raw = buffer.map((s) => ({ t: s.t, v: s.v }))
  }

  const series = emaSeries(raw, NUMBER_TAU_MS)
  return { kind, value: series[series.length - 1]?.v ?? null, series, scaleMax: SCALE[kind] }
}
