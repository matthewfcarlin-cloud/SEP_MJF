/**
 * Display-only smoothing for what Live shows. The tape sends 20 readings a second and every
 * small tremor of the leg shows up in them; on screen that reads as a jittery number and a
 * jagged line. These helpers average over a short time window for display. Bend alerts and
 * the accuracy test keep using the unsmoothed, outlier-filtered angle.
 */
import type { PatientCalibration } from '@reco/core'

export interface Point {
  /** ms */
  readonly t: number
  readonly v: number
}

/**
 * Exponential moving average with a time constant, so it behaves the same whatever the packet
 * rate. Larger tauMs is smoother and lags more.
 */
export function emaSeries(points: readonly Point[], tauMs: number): readonly Point[] {
  const out: Point[] = []
  for (const p of points) {
    const prev = out[out.length - 1]
    if (!prev) {
      out.push(p)
      continue
    }
    const dt = Math.max(0, p.t - prev.t)
    const alpha = 1 - Math.exp(-dt / tauMs)
    out.push({ t: p.t, v: prev.v + alpha * (p.v - prev.v) })
  }
  return out
}

/** Smallest raw distance between the straight leg and the comfortable bend that makes a usable scale. */
const MIN_REACH_SPAN = 40

/**
 * How far the knee is bent as a share of the comfortable bend from calibration: 0% straight,
 * 100% at that bend, more past it. Null without both calibration points.
 */
export function reachPct(raw: number, cal: PatientCalibration | undefined): number | null {
  if (!cal || cal.comfortRaw === undefined) return null
  const span = cal.comfortRaw - cal.restRaw
  if (Math.abs(span) < MIN_REACH_SPAN) return null
  return Math.max(0, ((raw - cal.restRaw) / span) * 100)
}
