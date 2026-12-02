/**
 * Developer mode and its bench data, all on this phone only. Developer mode is turned on by
 * tapping the version number in Settings seven times; it shows the tape's raw readings and the
 * accuracy test. The reference curve measured there is what turns readings into degrees.
 */
import type { AccuracyTrial, CurvePoint, TapeCurve } from '@reco/core'

import { createPersisted, isFiniteNumber, isRecord } from './persisted'

export const devMode = createPersisted<boolean>('reco.dev.mode.v1', false, (x) => (typeof x === 'boolean' ? x : undefined))

function parsePoint(x: unknown): CurvePoint | undefined {
  if (!isRecord(x) || !isFiniteNumber(x.deltaRaw) || !isFiniteNumber(x.deg)) return undefined
  return { deltaRaw: x.deltaRaw, deg: x.deg }
}

/** A saved curve is only used if it still has the shape angleFromRaw needs. */
export function parseCurve(x: unknown): TapeCurve | undefined {
  if (!isRecord(x) || (x.direction !== 1 && x.direction !== -1) || !Array.isArray(x.points) || !isFiniteNumber(x.capturedAt)) return undefined
  const points = x.points.map(parsePoint)
  if (points.length < 2 || points.some((p) => p === undefined)) return undefined
  const ok = (points as CurvePoint[]).every((p, i, all) => i === 0 || (p.deltaRaw > all[i - 1]!.deltaRaw && p.deg > all[i - 1]!.deg))
  if (!ok || points[0]?.deltaRaw !== 0 || points[0].deg !== 0) return undefined
  return { direction: x.direction, points: points as CurvePoint[], capturedAt: x.capturedAt, ...(typeof x.note === 'string' ? { note: x.note } : {}) }
}

/** null until a reference has been measured and installed. */
export const referenceCurve = createPersisted<TapeCurve | null>('reco.tape.curve.v1', null, (x) => (x === null ? null : parseCurve(x)))

function parseTrial(x: unknown): AccuracyTrial | undefined {
  if (!isRecord(x) || typeof x.id !== 'string' || !isFiniteNumber(x.t) || !isFiniteNumber(x.targetDeg) || !isFiniteNumber(x.rawMean) || !isFiniteNumber(x.rawSd)) return undefined
  if (x.measuredDeg !== null && !isFiniteNumber(x.measuredDeg)) return undefined
  return { id: x.id, t: x.t, targetDeg: x.targetDeg, measuredDeg: x.measuredDeg as number | null, rawMean: x.rawMean, rawSd: x.rawSd, ...(typeof x.note === 'string' ? { note: x.note } : {}) }
}

export const benchTrials = createPersisted<readonly AccuracyTrial[]>('reco.dev.trials.v1', [], (x) => {
  if (!Array.isArray(x)) return undefined
  const trials = x.map(parseTrial)
  return trials.every((t) => t !== undefined) ? (trials as AccuracyTrial[]) : undefined
})
