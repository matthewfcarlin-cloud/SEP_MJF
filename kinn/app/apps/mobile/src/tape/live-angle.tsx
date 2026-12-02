/**
 * The one place a live tape reading becomes a knee angle. Each LIVE packet goes through the
 * outlier filter (core protocol/angle-filter) with the best model available:
 *
 * - curve: the reference curve measured off the patient plus this patient's straight-leg zero
 *   (and gain, if a PT fine-tuned it);
 * - legacy: the older two-point line from the tape's rest/max and a max angle the person typed;
 * - none: no degrees, and screens show the tape reading as a percentage instead.
 *
 * Mounted once under the store and tape providers, so Live, bend alerts and the accuracy test all
 * see the same cleaned number.
 */
import { FILTER_IDLE, MIN_RAW_SPAN, angleFromRaw, stepAngleFilter } from '@reco/core'
import type { BendCalibration, DeviceStatus, PatientCalibration, ReadingQuality, TapeCurve } from '@reco/core'
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { referenceCurve } from '@/dev/dev-store'
import { useStore } from '@/store/provider'

import { useTape } from './use-tape'

export type AngleSource = 'curve' | 'legacy'

export interface LiveAngle {
  /** Cleaned knee flexion in degrees, or null when there is no reading or no model. */
  readonly angleDeg: number | null
  readonly quality: ReadingQuality
  readonly raw: number | null
  readonly source: AngleSource | null
  /** How many readings of each quality since the tape connected. */
  readonly counts: Readonly<Record<ReadingQuality, number>>
}

const ZERO_COUNTS: Readonly<Record<ReadingQuality, number>> = { good: 0, spike: 0, 'no-contact': 0, saturated: 0, 'out-of-range': 0, 'below-zero': 0, uncalibrated: 0 }
const EMPTY: LiveAngle = { angleDeg: null, quality: 'uncalibrated', raw: null, source: null, counts: ZERO_COUNTS }

interface AngleModel {
  readonly source: AngleSource
  /** Unclamped degrees, so the filter can see overshoot and drift. */
  readonly toDeg: (raw: number) => number
}

/** The best way available to turn a reading into degrees, or null for none. */
export function angleModel(curve: TapeCurve | null, cal: PatientCalibration | undefined, status: DeviceStatus | null, legacy: BendCalibration | undefined): AngleModel | null {
  if (curve && cal) return { source: 'curve', toDeg: (raw) => angleFromRaw(raw, cal.restRaw, curve, cal.gain, { clamp: false }) }
  if (legacy && status?.calibrated) {
    const span = status.maxRaw - status.restRaw
    if (span >= MIN_RAW_SPAN && legacy.maxDeg > 0) return { source: 'legacy', toDeg: (raw) => ((raw - status.restRaw) / span) * legacy.maxDeg }
  }
  return null
}

const LiveAngleContext = createContext<LiveAngle>(EMPTY)

export function LiveAngleProvider({ children }: { readonly children: ReactNode }) {
  const { latest, status, source } = useTape()
  const { state } = useStore()
  const curve = referenceCurve.useValue()
  const cal = state.tapeCalibration
  const legacy = state.data.bendCalibration
  const filter = useRef(FILTER_IDLE)
  const lastPacket = useRef<typeof latest>(null)
  const filteredFor = useRef<typeof source>(null)
  // Tagged with the tape it came from, so a new tape (or none) reads as empty straight away.
  const [value, setValue] = useState<{ readonly tape: typeof source; readonly angle: LiveAngle }>({ tape: null, angle: EMPTY })

  useEffect(() => {
    // Calibration changes are picked up on the next packet; the same packet is never filtered twice.
    if (!latest || latest === lastPacket.current) return
    lastPacket.current = latest
    const fresh = filteredFor.current !== source
    if (fresh) filter.current = FILTER_IDLE
    filteredFor.current = source
    const model = angleModel(curve, cal, status, legacy)
    const out = stepAngleFilter(filter.current, { t: latest.uptimeMs, raw: latest.raw, sensorOk: latest.sensorOk }, model?.toDeg ?? null)
    filter.current = out.state
    setValue((prev) => {
      const counts = fresh || prev.tape !== source ? ZERO_COUNTS : prev.angle.counts
      return {
        tape: source,
        angle: { angleDeg: out.angleDeg, quality: out.quality, raw: latest.raw, source: model?.source ?? null, counts: { ...counts, [out.quality]: counts[out.quality] + 1 } },
      }
    })
  }, [latest, source, curve, cal, status, legacy])

  const shown = source !== null && value.tape === source && latest ? value.angle : EMPTY
  return <LiveAngleContext value={shown}>{children}</LiveAngleContext>
}

export function useLiveAngle(): LiveAngle {
  return useContext(LiveAngleContext)
}
