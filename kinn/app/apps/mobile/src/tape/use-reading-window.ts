/**
 * The last few seconds of live readings, raw and in degrees, for screens that need to know when
 * the knee is being held still (calibration, the accuracy test) and what it read meanwhile.
 * A fresh array on every packet, as the React Compiler needs.
 */
import { useEffect, useRef, useState } from 'react'

import { useLiveAngle } from './live-angle'
import { useTape } from './use-tape'

export interface WindowSample {
  /** Tape uptime, ms. */
  readonly t: number
  readonly raw: number
  readonly deg: number | null
  readonly sensorOk: boolean
}

const DEFAULT_WINDOW_MS = 3000
const NONE: readonly WindowSample[] = []

export function useReadingWindow(windowMs: number = DEFAULT_WINDOW_MS): readonly WindowSample[] {
  const { latest } = useTape()
  const { angleDeg } = useLiveAngle()
  const [samples, setSamples] = useState<readonly WindowSample[]>([])
  // The angle arrives one render after its packet; read the newest one when the next packet lands.
  const angle = useRef(angleDeg)
  useEffect(() => {
    angle.current = angleDeg
  }, [angleDeg])

  useEffect(() => {
    if (!latest) return
    const sample: WindowSample = { t: latest.uptimeMs, raw: latest.raw, deg: angle.current, sensorOk: latest.sensorOk }
    setSamples((prev) => {
      const last = prev[prev.length - 1]
      // The tape rebooted (uptime went backwards): start the window again.
      const kept = last && sample.t < last.t ? [] : prev.filter((s) => s.t >= sample.t - windowMs)
      return [...kept, sample]
    })
  }, [latest, windowMs])

  // No tape, no window: old readings never outlive the connection.
  return latest ? samples : NONE
}
