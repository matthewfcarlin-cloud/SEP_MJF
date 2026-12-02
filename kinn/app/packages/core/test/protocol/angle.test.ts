import { describe, expect, it } from 'vitest'

import { ANGLE_LIMITS, angleFromRaw, fineTuneGain, fitCurve } from '../../src/protocol/angle-model'
import type { TapeCurve } from '../../src/protocol/angle-model'
import { FILTER_IDLE, stepAngleFilter } from '../../src/protocol/angle-filter'
import type { FilterState } from '../../src/protocol/angle-filter'
import { accuracyStats, steadyWindow, trialsCsv } from '../../src/protocol/accuracy'
import type { AccuracyTrial } from '../../src/protocol/accuracy'

/** A sensor that rises fast at first and flattens: 0° → 0, 30° → 600, 60° → 900, 90° → 1050 above rest. */
const CURVED: TapeCurve = {
  direction: 1,
  capturedAt: 0,
  points: [
    { deltaRaw: 0, deg: 0 },
    { deltaRaw: 600, deg: 30 },
    { deltaRaw: 900, deg: 60 },
    { deltaRaw: 1050, deg: 90 },
  ],
}

describe('fitCurve', () => {
  it('anchors on the 0° reading and averages repeats at each angle', () => {
    const fit = fitCurve([
      { targetDeg: 0, rawMean: 300 },
      { targetDeg: 0, rawMean: 310 },
      { targetDeg: 45, rawMean: 905 },
      { targetDeg: 90, rawMean: 1305 },
    ])
    expect(fit.problems).toEqual([])
    expect(fit.curve?.points).toEqual([
      { deltaRaw: 0, deg: 0 },
      { deltaRaw: 600, deg: 45 },
      { deltaRaw: 1000, deg: 90 },
    ])
    expect(fit.curve?.direction).toBe(1)
  })

  it('needs a 0° reading and at least three angles', () => {
    expect(fitCurve([{ targetDeg: 30, rawMean: 500 }, { targetDeg: 60, rawMean: 800 }, { targetDeg: 90, rawMean: 900 }]).problems).toContain('no-zero')
    expect(fitCurve([{ targetDeg: 0, rawMean: 300 }, { targetDeg: 90, rawMean: 900 }]).problems).toContain('too-few')
  })

  it('handles a sensor that reads lower as the knee bends', () => {
    const fit = fitCurve([
      { targetDeg: 0, rawMean: 2000 },
      { targetDeg: 45, rawMean: 1500 },
      { targetDeg: 90, rawMean: 1200 },
    ])
    expect(fit.curve?.direction).toBe(-1)
    expect(fit.curve && angleFromRaw(1500, 2000, fit.curve)).toBeCloseTo(45)
  })

  it('pools angles that read out of order and says so', () => {
    const fit = fitCurve([
      { targetDeg: 0, rawMean: 300 },
      { targetDeg: 30, rawMean: 900 },
      { targetDeg: 60, rawMean: 800 },
      { targetDeg: 90, rawMean: 1400 },
    ])
    expect(fit.problems).toContain('out-of-order')
    const raws = fit.curve?.points.map((p) => p.deltaRaw) ?? []
    expect([...raws].sort((a, b) => a - b)).toEqual(raws)
  })

  it('flags a range where the sensor barely moves', () => {
    const fit = fitCurve([
      { targetDeg: 0, rawMean: 300 },
      { targetDeg: 45, rawMean: 900 },
      { targetDeg: 90, rawMean: 905 },
    ])
    expect(fit.problems).toContain('flat')
  })
})

describe('angleFromRaw', () => {
  it('follows the curve between points, not a straight line', () => {
    expect(angleFromRaw(300, 300, CURVED)).toBe(0)
    expect(angleFromRaw(900, 300, CURVED)).toBe(30)
    expect(angleFromRaw(1050, 300, CURVED)).toBeCloseTo(45)
    expect(angleFromRaw(1350, 300, CURVED)).toBe(90)
  })

  it('reads 0° under the straight-leg point unless asked for the raw value', () => {
    expect(angleFromRaw(200, 300, CURVED)).toBe(0)
    expect(angleFromRaw(200, 300, CURVED, 1, { clamp: false })).toBeCloseTo(-5)
  })

  it('extends the last segment past the top point and caps at the anatomical limit', () => {
    expect(angleFromRaw(1500, 300, CURVED)).toBeCloseTo(120)
    expect(angleFromRaw(4000, 300, CURVED)).toBe(ANGLE_LIMITS.maxDeg)
  })

  it('scales the reading by a personal gain', () => {
    expect(angleFromRaw(600, 300, CURVED, 2)).toBe(30)
  })
})

describe('fineTuneGain', () => {
  it('finds the gain that makes a PT-measured angle read true', () => {
    const gain = fineTuneGain(600, 300, CURVED, 30)
    expect(gain).toBeCloseTo(2)
    expect(angleFromRaw(600, 300, CURVED, gain ?? 1)).toBeCloseTo(30)
  })

  it('refuses when the tape has not moved off the straight-leg point', () => {
    expect(fineTuneGain(305, 300, CURVED, 30)).toBeNull()
  })
})

describe('stepAngleFilter', () => {
  const model = (raw: number) => angleFromRaw(raw, 300, CURVED, 1, { clamp: false })
  const feed = (raws: readonly number[], start: FilterState = FILTER_IDLE) => {
    let state = start
    return raws.map((raw, i) => {
      const out = stepAngleFilter(state, { t: i * 50, raw, sensorOk: true }, model)
      state = out.state
      return out
    })
  }

  it('passes steady readings through', () => {
    const out = feed([900, 902, 898, 901, 900])
    expect(out.every((o) => o.quality === 'good')).toBe(true)
    expect(out[4]?.angleDeg).toBeCloseTo(30, 0)
  })

  it('replaces a one-sample spike with the recent median', () => {
    const out = feed([900, 901, 899, 900, 1350, 900])
    expect(out[4]?.quality).toBe('spike')
    expect(out[4]?.angleDeg).toBeCloseTo(30, 0)
    expect(out[5]?.quality).toBe('good')
  })

  it('lets a fast real bend through without calling it a spike', () => {
    // 0° to about 90° in 50 ms steps: about 300°/s, a brisk but ordinary knee bend.
    const out = feed([300, 300, 300, 300, 600, 750, 900, 1000, 1080, 1180, 1300])
    expect(out.every((o) => o.quality === 'good')).toBe(true)
  })

  it('follows a real change once it holds for a few samples', () => {
    const out = feed([900, 900, 900, 900, 1350, 1350, 1350, 1350])
    expect(out[7]?.quality).toBe('good')
    expect(out[7]?.angleDeg).toBeCloseTo(90, 0)
  })

  it('reports no contact and saturated readings without an angle', () => {
    const noContact = stepAngleFilter(FILTER_IDLE, { t: 0, raw: 900, sensorOk: false }, model)
    expect(noContact).toMatchObject({ angleDeg: null, quality: 'no-contact' })
    const railed = stepAngleFilter(FILTER_IDLE, { t: 0, raw: 4095, sensorOk: true }, model)
    expect(railed).toMatchObject({ angleDeg: null, quality: 'saturated' })
  })

  it('flags readings well under the straight-leg point as drift and shows 0°', () => {
    const out = feed([100, 100, 100])
    expect(out[2]).toMatchObject({ angleDeg: 0, quality: 'below-zero' })
  })

  it('caps impossible bends and says so', () => {
    const out = feed([4000, 4000, 4000])
    expect(out[2]).toMatchObject({ angleDeg: ANGLE_LIMITS.maxDeg, quality: 'out-of-range' })
  })

  it('starts fresh after a gap in the stream', () => {
    const first = feed([900, 900, 900, 900])
    const after = stepAngleFilter(first[3]!.state, { t: 5000, raw: 1350, sensorOk: true }, model)
    expect(after.quality).toBe('good')
    expect(after.angleDeg).toBeCloseTo(90, 0)
  })

  it('has no angle without a model', () => {
    expect(stepAngleFilter(FILTER_IDLE, { t: 0, raw: 900, sensorOk: true }, null)).toMatchObject({ angleDeg: null, quality: 'uncalibrated' })
  })
})

describe('steadyWindow', () => {
  it('is steady when the last two seconds barely move', () => {
    const samples = Array.from({ length: 40 }, (_, i) => ({ t: i * 50, v: 900 + (i % 2) }))
    const s = steadyWindow(samples)
    expect(s?.steady).toBe(true)
    expect(s?.mean).toBeCloseTo(900.5, 0)
  })

  it('is not steady while the knee is moving', () => {
    const samples = Array.from({ length: 40 }, (_, i) => ({ t: i * 50, v: 300 + i * 20 }))
    expect(steadyWindow(samples)?.steady).toBe(false)
  })

  it('needs enough samples', () => {
    expect(steadyWindow([{ t: 0, v: 900 }])).toBeNull()
  })
})

describe('accuracyStats', () => {
  const trial = (targetDeg: number, measuredDeg: number, i = 0): AccuracyTrial => ({ id: `${targetDeg}-${i}`, t: i, targetDeg, measuredDeg, rawMean: 0, rawSd: 0 })

  it('summarises error against the true angle', () => {
    const s = accuracyStats([trial(0, 2), trial(45, 41), trial(90, 96)])
    expect(s).not.toBeNull()
    expect(s?.n).toBe(3)
    expect(s?.bias).toBeCloseTo(4 / 3)
    expect(s?.mae).toBeCloseTo(4)
    expect(s?.rmse).toBeCloseTo(Math.sqrt((4 + 16 + 36) / 3))
    expect(s?.maxAbs).toBe(6)
    expect(s?.within5).toBeCloseTo(2 / 3)
    expect(s?.within10).toBe(1)
    expect(s?.slope).toBeCloseTo(1.04, 2)
    expect(s?.r2).toBeGreaterThan(0.98)
  })

  it('groups repeats by target for repeatability', () => {
    const s = accuracyStats([trial(30, 31, 1), trial(30, 33, 2), trial(60, 60, 3)])
    expect(s?.byTarget).toEqual([
      { targetDeg: 30, n: 2, meanErr: 2, sd: Math.SQRT2 },
      { targetDeg: 60, n: 1, meanErr: 0, sd: 0 },
    ])
  })

  it('skips trials with no reading and needs at least one', () => {
    expect(accuracyStats([{ ...trial(30, 0), measuredDeg: null }])).toBeNull()
  })
})

describe('trialsCsv', () => {
  it('writes one row per trial with the error', () => {
    const csv = trialsCsv([{ id: 'a', t: Date.UTC(2026, 11, 1), targetDeg: 45, measuredDeg: 43.25, rawMean: 905.4, rawSd: 3.21, note: 'jig, run 1' }])
    const [head, row] = csv.trim().split('\n')
    expect(head).toBe('time,target_deg,measured_deg,error_deg,raw_mean,raw_sd,note')
    expect(row).toBe('2026-12-01T00:00:00.000Z,45,43.3,-1.8,905.4,3.2,"jig, run 1"')
  })
})
