/**
 * Bench accuracy for the tape: hold a known angle (a goniometer, or a hinge jig), let the reading
 * settle, record what the tape says, repeat across angles. The stats are the ones a validation
 * study reports: bias, mean absolute error, RMSE, share within ±5° and ±10°, Bland–Altman limits
 * of agreement, and the line of measured against true. Repeats at one angle give repeatability.
 */

export interface TimedValue {
  readonly t: number
  readonly v: number
}

export interface SteadyStats {
  readonly mean: number
  readonly sd: number
  readonly n: number
  /** The window is long and still enough to record. */
  readonly steady: boolean
}

export const STEADY = {
  /** How much of the recent stream to judge (40 readings at 20 Hz). */
  windowMs: 2000,
  /** Fewest readings in the window to judge at all. */
  minSamples: 20,
  /** Raw units: the strip's own noise is about ±5 after the firmware's smoothing. */
  maxSdRaw: 8,
} as const

/** Mean and spread of the last windowMs of readings, or null when there are too few to judge. */
export function steadyWindow(samples: readonly TimedValue[], windowMs: number = STEADY.windowMs, maxSd: number = STEADY.maxSdRaw): SteadyStats | null {
  const last = samples[samples.length - 1]
  if (!last) return null
  const recent = samples.filter((s) => s.t >= last.t - windowMs)
  if (recent.length < STEADY.minSamples) return null
  const mean = recent.reduce((a, s) => a + s.v, 0) / recent.length
  const sd = Math.sqrt(recent.reduce((a, s) => a + (s.v - mean) ** 2, 0) / (recent.length - 1))
  return { mean, sd, n: recent.length, steady: sd <= maxSd }
}

export interface AccuracyTrial {
  readonly id: string
  /** Epoch ms it was recorded. */
  readonly t: number
  /** The true angle: what the goniometer or jig was set to. */
  readonly targetDeg: number
  /** What the tape read, or null when there was no calibration to read degrees with. */
  readonly measuredDeg: number | null
  readonly rawMean: number
  readonly rawSd: number
  readonly note?: string
}

export interface TargetStats {
  readonly targetDeg: number
  readonly n: number
  readonly meanErr: number
  /** Sample standard deviation of the readings at this angle; 0 for a single trial. */
  readonly sd: number
}

export interface AccuracyStats {
  readonly n: number
  /** Mean of measured minus true. Positive reads high. */
  readonly bias: number
  readonly mae: number
  readonly rmse: number
  readonly maxAbs: number
  readonly within5: number
  readonly within10: number
  /** Bland–Altman 95% limits of agreement: bias ± 1.96 SD of the errors. */
  readonly loaLow: number
  readonly loaHigh: number
  /** Least-squares line of measured on true; null with fewer than two distinct angles. */
  readonly slope: number | null
  readonly intercept: number | null
  readonly r2: number | null
  readonly byTarget: readonly TargetStats[]
}

const mean = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length
const sampleSd = (xs: readonly number[]): number => {
  if (xs.length < 2) return 0
  const m = mean(xs)
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1))
}

function line(pairs: readonly (readonly [number, number])[]): { slope: number; intercept: number; r2: number } | null {
  const xs = pairs.map(([x]) => x)
  const ys = pairs.map(([, y]) => y)
  const mx = mean(xs)
  const my = mean(ys)
  const sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0)
  if (sxx === 0) return null
  const sxy = pairs.reduce((a, [x, y]) => a + (x - mx) * (y - my), 0)
  const slope = sxy / sxx
  const intercept = my - slope * mx
  const ssTot = ys.reduce((a, y) => a + (y - my) ** 2, 0)
  const ssRes = pairs.reduce((a, [x, y]) => a + (y - (slope * x + intercept)) ** 2, 0)
  return { slope, intercept, r2: ssTot === 0 ? 1 : 1 - ssRes / ssTot }
}

/** Error stats over every trial that has a reading, or null when none does. */
export function accuracyStats(trials: readonly AccuracyTrial[]): AccuracyStats | null {
  const read = trials.filter((t): t is AccuracyTrial & { measuredDeg: number } => t.measuredDeg !== null)
  if (read.length === 0) return null
  const errors = read.map((t) => t.measuredDeg - t.targetDeg)
  const abs = errors.map(Math.abs)
  const bias = mean(errors)
  const sd = sampleSd(errors)
  const fit = line(read.map((t) => [t.targetDeg, t.measuredDeg] as const))
  const targets = [...new Set(read.map((t) => t.targetDeg))].sort((a, b) => a - b)
  return {
    n: read.length,
    bias,
    mae: mean(abs),
    rmse: Math.sqrt(mean(errors.map((e) => e * e))),
    maxAbs: Math.max(...abs),
    within5: abs.filter((e) => e <= 5).length / abs.length,
    within10: abs.filter((e) => e <= 10).length / abs.length,
    loaLow: bias - 1.96 * sd,
    loaHigh: bias + 1.96 * sd,
    slope: fit?.slope ?? null,
    intercept: fit?.intercept ?? null,
    r2: fit?.r2 ?? null,
    byTarget: targets.map((targetDeg) => {
      const here = read.filter((t) => t.targetDeg === targetDeg)
      const measured = here.map((t) => t.measuredDeg)
      return { targetDeg, n: here.length, meanErr: mean(measured) - targetDeg, sd: sampleSd(measured) }
    }),
  }
}

/** To 0.1, halves away from zero so a -1.75° error reads -1.8 like a +1.75° one reads 1.8. */
const one = (x: number): string => ((Math.sign(x) * Math.round(Math.abs(x) * 10)) / 10 || 0).toString()
const quote = (s: string): string => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)

/** Trials as CSV for a spreadsheet: one row each, angles to 0.1°. */
export function trialsCsv(trials: readonly AccuracyTrial[]): string {
  const head = 'time,target_deg,measured_deg,error_deg,raw_mean,raw_sd,note'
  const rows = trials.map((t) =>
    [
      new Date(t.t).toISOString(),
      one(t.targetDeg),
      t.measuredDeg === null ? '' : one(t.measuredDeg),
      t.measuredDeg === null ? '' : one(t.measuredDeg - t.targetDeg),
      one(t.rawMean),
      one(t.rawSd),
      quote(t.note ?? ''),
    ].join(','),
  )
  return [head, ...rows].join('\n') + '\n'
}
