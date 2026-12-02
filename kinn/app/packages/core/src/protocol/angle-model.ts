/**
 * Knee angle from the tape's pressure strip. The ZD10-100 is a thin-film pressure sensor in a
 * voltage divider, so its reading does not rise in a straight line with knee flexion. Instead of
 * a line through two points, the angle comes from a reference curve measured off the patient:
 * on a hinge jig or a healthy knee, bent to known angles against a goniometer.
 *
 * The patient only gives their straight-leg reading (the zero), so nobody with a sore knee has to
 * bend far to calibrate. An optional gain, from one angle a PT measured, scales the reading for a
 * tape that was put on tighter or looser than the reference.
 */

export interface CurvePoint {
  /** Reading above (or below, for a falling sensor) the straight-leg reading. */
  readonly deltaRaw: number
  readonly deg: number
}

export interface TapeCurve {
  /** 1 when the reading rises as the knee bends, -1 when it falls. */
  readonly direction: 1 | -1
  /** Strictly increasing in both deltaRaw and deg, starting at { 0, 0 }. */
  readonly points: readonly CurvePoint[]
  /** Epoch ms the reference was measured. */
  readonly capturedAt: number
  readonly note?: string
}

/** A patient's own calibration for the tape they are wearing now. */
export interface PatientCalibration {
  /** Date key it was taken. */
  readonly date: string
  /** Mean reading with the leg straight and relaxed: the patient's 0°. */
  readonly restRaw: number
  /** Peak reading at the deepest bend that was comfortable, if they did that step. */
  readonly comfortRaw?: number
  /** 1 unless fine-tuned against an angle a PT measured. */
  readonly gain: number
}

export const ANGLE_LIMITS = {
  /** Past this a reading is not a knee: the deepest passive knee flexion is about 160°. */
  maxDeg: 160,
  /** Neighbouring angles closer than this in reading are a range where the sensor barely moves. */
  minStepRaw: 15,
  /** Distinct angles a reference curve needs, 0° included. */
  minAngles: 3,
  /** A fine-tune needs the tape this far off the straight-leg point to mean anything. */
  minFineTuneRaw: 20,
  /** Gains outside this range mean the measurement or the tape is wrong, not a tighter tape. */
  gainRange: [0.4, 2.5] as const,
} as const

export interface CurveSample {
  readonly targetDeg: number
  readonly rawMean: number
}

export type CurveProblem = 'no-zero' | 'too-few' | 'out-of-order' | 'flat' | 'no-change'

export interface CurveFit {
  /** Present unless the samples cannot make a curve at all. */
  readonly curve: TapeCurve | undefined
  readonly problems: readonly CurveProblem[]
}

interface Group {
  readonly deg: number
  readonly raw: number
  readonly weight: number
}

function groupByAngle(samples: readonly CurveSample[]): readonly Group[] {
  const by = new Map<number, number[]>()
  for (const s of samples) by.set(s.targetDeg, [...(by.get(s.targetDeg) ?? []), s.rawMean])
  return [...by.entries()]
    .map(([deg, raws]) => ({ deg, raw: raws.reduce((a, b) => a + b, 0) / raws.length, weight: raws.length }))
    .sort((a, b) => a.deg - b.deg)
}

/**
 * Pool-adjacent-violators: the closest non-decreasing sequence, merging neighbours that read out
 * of order into their weighted mean. Returns blocks of merged groups.
 */
function isotonic(groups: readonly Group[]): readonly Group[] {
  const blocks: Group[] = []
  for (const g of groups) {
    blocks.push(g)
    while (blocks.length > 1 && blocks[blocks.length - 2]!.raw > blocks[blocks.length - 1]!.raw) {
      const b = blocks.pop()!
      const a = blocks.pop()!
      const weight = a.weight + b.weight
      blocks.push({ deg: (a.deg * a.weight + b.deg * b.weight) / weight, raw: (a.raw * a.weight + b.raw * b.weight) / weight, weight })
    }
  }
  return blocks
}

/** A reference curve from readings taken at known angles. 0° is the anchor. */
export function fitCurve(samples: readonly CurveSample[], capturedAt = 0): CurveFit {
  const groups = groupByAngle(samples)
  const zero = groups.find((g) => g.deg === 0)
  const problems: CurveProblem[] = []
  if (!zero) problems.push('no-zero')
  if (groups.length < ANGLE_LIMITS.minAngles) problems.push('too-few')
  if (!zero || groups.length < 2) return { curve: undefined, problems }

  const top = groups[groups.length - 1]!
  if (top.raw === zero.raw) return { curve: undefined, problems: [...problems, 'no-change'] }
  const direction: 1 | -1 = top.raw > zero.raw ? 1 : -1
  const signed = groups.map((g) => ({ ...g, raw: (g.raw - zero.raw) * direction }))
  const pooled = isotonic(signed)
  if (pooled.length < signed.length) problems.push('out-of-order')

  // The anchor stays at exactly { 0, 0 }; anything pooled into it is dropped rather than shifting zero.
  const points = pooled
    .map((b) => ({ deltaRaw: Math.round(b.raw), deg: Math.round(b.deg * 10) / 10 }))
    .filter((p, i) => i === 0 || p.deltaRaw > 0)
    .map((p, i) => (i === 0 ? { deltaRaw: 0, deg: 0 } : p))
  if (points.some((p, i) => i > 0 && p.deltaRaw - points[i - 1]!.deltaRaw < ANGLE_LIMITS.minStepRaw)) problems.push('flat')
  if (points.length < 2) return { curve: undefined, problems: [...problems, 'no-change'] }
  return { curve: { direction, points, capturedAt }, problems }
}

function interpolate(x: number, xs: readonly number[], ys: readonly number[]): number {
  const last = xs.length - 1
  if (x <= xs[0]!) {
    const slope = (ys[1]! - ys[0]!) / (xs[1]! - xs[0]!)
    return ys[0]! + (x - xs[0]!) * slope
  }
  for (let i = 1; i <= last; i++) {
    if (x <= xs[i]!) return ys[i - 1]! + ((x - xs[i - 1]!) / (xs[i]! - xs[i - 1]!)) * (ys[i]! - ys[i - 1]!)
  }
  const slope = (ys[last]! - ys[last - 1]!) / (xs[last]! - xs[last - 1]!)
  return ys[last]! + (x - xs[last]!) * slope
}

export interface AngleOptions {
  /** Clamp to 0°..ANGLE_LIMITS.maxDeg (default). Off for the outlier filter, which needs to see the overshoot. */
  readonly clamp?: boolean
}

/** Degrees of knee flexion for a reading, given the patient's straight-leg reading and the reference curve. */
export function angleFromRaw(raw: number, restRaw: number, curve: TapeCurve, gain = 1, { clamp = true }: AngleOptions = {}): number {
  const delta = (raw - restRaw) * curve.direction * gain
  const deg = interpolate(delta, curve.points.map((p) => p.deltaRaw), curve.points.map((p) => p.deg))
  return clamp ? Math.max(0, Math.min(ANGLE_LIMITS.maxDeg, deg)) : deg
}

/**
 * The gain that makes a held bend read as the angle a PT measured, or null when the tape has
 * hardly moved off the straight-leg point or the gain would be implausible.
 */
export function fineTuneGain(raw: number, restRaw: number, curve: TapeCurve, measuredDeg: number): number | null {
  const delta = (raw - restRaw) * curve.direction
  if (delta < ANGLE_LIMITS.minFineTuneRaw || measuredDeg <= 0) return null
  const wanted = interpolate(measuredDeg, curve.points.map((p) => p.deg), curve.points.map((p) => p.deltaRaw))
  const gain = wanted / delta
  const [lo, hi] = ANGLE_LIMITS.gainRange
  return gain >= lo && gain <= hi ? gain : null
}
