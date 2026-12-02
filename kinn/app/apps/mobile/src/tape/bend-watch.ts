/**
 * Live bend from the tape, checked against the bend limit in force. Angles come from the live-angle
 * provider, already cleaned of spikes and contact faults; on a bend held past the limit the phone
 * buzzes and an alert is saved, which Today counts. A capped or drifting reading never raises an
 * alert. A real tape records in either mode; the demo tape only records into sample data, so it
 * never writes into a person's own record.
 */
import { BEND_WATCH_IDLE, stepBendWatch } from '@reco/core'
import type { BendWatchState } from '@reco/core'
import { useEffect, useRef } from 'react'

import { warningFeedback } from '@/haptics'
import { useStore } from '@/store/provider'

import { useLiveAngle } from './live-angle'
import { useTape } from './use-tape'

/** The knee's bend right now in degrees, or null without a reading and a way to turn it into degrees. */
export function useLiveBend(): number | null {
  return useLiveAngle().angleDeg
}

/** Mounted once under the providers. Renders nothing. */
export function BendWatch() {
  const { latest, source } = useTape()
  const { view, mode, addBendAlert } = useStore()
  const { angleDeg, quality } = useLiveAngle()
  const watch = useRef<BendWatchState>(BEND_WATCH_IDLE)
  const limits = view.path?.limits
  const records = source === 'ble' || mode === 'sample'
  const trusted = quality === 'good' || quality === 'spike'

  useEffect(() => {
    if (!latest || angleDeg === null || !trusted || !limits) {
      watch.current = BEND_WATCH_IDLE
      return
    }
    // The tape can't tell yet whether the leg is taking weight, so only the plain bend limit applies.
    const out = stepBendWatch(watch.current, { t: Date.now(), uptimeMs: latest.uptimeMs, angleDeg, loaded: false }, limits)
    watch.current = out.state
    if (!out.alert) return
    warningFeedback()
    if (records) addBendAlert(out.alert)
  }, [latest, angleDeg, trusted, limits, records, addBendAlert])

  return null
}
