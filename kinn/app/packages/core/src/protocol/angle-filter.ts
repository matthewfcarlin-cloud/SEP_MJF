/**
 * Live angle clean-up between the tape and the screen. Each 20 Hz reading is checked before it
 * becomes a number on screen or a bend-limit alert:
 *
 * - no contact (the firmware's sensor_ok) or a reading stuck at the ADC rails: no angle at all;
 * - a one-off spike (a knock, a pinch of the strip): replaced by the median of the last few
 *   readings. A reading is a spike only when it is far from the recent median (a Hampel test:
 *   distance in units of the median absolute deviation) and also further from where the motion
 *   was heading than a knee can move between two readings, so a brisk real bend is not cut, and
 *   a real change that holds for a few samples still comes through;
 * - an angle past what a knee can do: capped and flagged;
 * - a reading well under the straight-leg point: shown as 0° and flagged as drift, which usually
 *   means the tape has loosened and wants recalibrating;
 * - a gap in the stream: the history is dropped so old readings don't vote on new ones.
 */
import { ANGLE_LIMITS } from './angle-model'

export type ReadingQuality = 'good' | 'spike' | 'no-contact' | 'saturated' | 'out-of-range' | 'below-zero' | 'uncalibrated'

export const FILTER = {
  /** Readings the median is taken over (250 ms at 20 Hz). */
  window: 5,
  /** A reading this many robust standard deviations from the median is a spike. */
  hampelK: 3,
  /** Never call a difference this small a spike, however still the knee has been. */
  minSpikeDeg: 8,
  /** Lowest and highest ADC values that still mean a working divider (firmware uses ≤ 5 and ≥ 4090). */
  railLow: 5,
  railHigh: 4090,
  /** Faster than any knee moves: about the peak angular velocity in sport. Sets the per-reading step limit. */
  maxRateDegPerS: 600,
  /** Readings arrive at 20 Hz; a shorter gap is treated as this long. */
  minStepMs: 50,
  /** A gap this long between readings starts the history again. */
  gapMs: 500,
  /** Further than this under 0° is drift, not noise. */
  belowZeroDeg: -8,
} as const

/** Scales a median absolute deviation to a standard deviation for normally distributed noise. */
const MAD_TO_SD = 1.4826

export interface FilterState {
  /** Recent unfiltered angles, newest last. */
  readonly window: readonly number[]
  readonly lastT: number | null
}

export const FILTER_IDLE: FilterState = { window: [], lastT: null }

export interface FilterInput {
  /** Epoch or uptime ms; only differences are used. */
  readonly t: number
  readonly raw: number
  readonly sensorOk: boolean
}

export interface FilterOutput {
  readonly state: FilterState
  readonly angleDeg: number | null
  readonly quality: ReadingQuality
}

const median = (xs: readonly number[]): number => {
  const s = [...xs].sort((a, b) => a - b)
  const m = Math.floor(s.length / 2)
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2
}

const reset = (t: number, quality: ReadingQuality): FilterOutput => ({ state: { window: [], lastT: t }, angleDeg: null, quality })

/** Shape the final number: cap overshoot, floor drift. */
function settle(state: FilterState, deg: number, quality: ReadingQuality): FilterOutput {
  if (deg > ANGLE_LIMITS.maxDeg) return { state, angleDeg: ANGLE_LIMITS.maxDeg, quality: 'out-of-range' }
  if (deg < FILTER.belowZeroDeg) return { state, angleDeg: 0, quality: 'below-zero' }
  return { state, angleDeg: Math.max(0, deg), quality }
}

/**
 * One reading in, a cleaned angle and its quality out. `model` turns a reading into unclamped
 * degrees; null means there is no calibration yet.
 */
export function stepAngleFilter(state: FilterState, input: FilterInput, model: ((raw: number) => number) | null): FilterOutput {
  if (!input.sensorOk) return reset(input.t, 'no-contact')
  if (input.raw <= FILTER.railLow || input.raw >= FILTER.railHigh) return reset(input.t, 'saturated')
  if (!model) return reset(input.t, 'uncalibrated')

  const fresh = state.lastT === null || input.t - state.lastT > FILTER.gapMs
  const history = fresh ? [] : state.window
  const deg = model(input.raw)
  const window = [...history, deg].slice(-FILTER.window)
  const next: FilterState = { window, lastT: input.t }
  if (history.length < 3) return settle(next, deg, 'good')

  const m = median(history)
  const spread = MAD_TO_SD * median(history.map((x) => Math.abs(x - m)))
  const limit = Math.max(FILTER.minSpikeDeg, FILTER.hampelK * spread)
  const farFromMedian = Math.abs(deg - m) > limit && Math.abs(deg - median(window)) > limit
  // Where the motion was heading: the last reading plus the last step.
  const last = history[history.length - 1]!
  const predicted = last + (last - history[history.length - 2]!)
  const dt = Math.max(FILTER.minStepMs, input.t - (state.lastT ?? input.t))
  const offCourse = Math.abs(deg - predicted) > Math.max(limit, (FILTER.maxRateDegPerS * dt) / 1000)
  if (farFromMedian && offCourse) return settle(next, m, 'spike')
  return settle(next, deg, 'good')
}
