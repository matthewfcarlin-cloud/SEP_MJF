/**
 * What the tape reads right now, as a dot moving along a bar, with the calibration points marked:
 * where it read with the leg straight and at the comfortable bend. Lets anyone see the tape
 * respond as the knee moves, before any degrees exist.
 */
import { View } from 'react-native'

import { Txt } from '@/components/ui/txt'
import { radius, space } from '@/theme/tokens'
import { useColors } from '@/theme/use-tokens'

const DOT = 16
const BAR = 8
/** Room either side of the marked points so the dot has somewhere to go. */
const PAD_RAW = 80
/** With only a straight-leg point, show this much reading above it. */
const DEFAULT_SPAN_RAW = 600

export interface MeterMark {
  readonly raw: number
  readonly label: string
}

interface TapeMeterProps {
  readonly raw: number | null
  readonly marks: readonly MeterMark[]
  /** Shown under the bar on the right, e.g. the raw number in developer mode. */
  readonly caption?: string
  /** A small heading over the bar. */
  readonly title?: string
}

export function TapeMeter({ raw, marks, caption, title }: TapeMeterProps) {
  const colors = useColors()
  const points = [...marks.map((m) => m.raw), ...(raw !== null ? [raw] : [])]
  const lo = (points.length ? Math.min(...points) : 0) - PAD_RAW
  const hiBase = marks.length > 1 ? Math.max(...marks.map((m) => m.raw)) : (marks[0]?.raw ?? lo) + DEFAULT_SPAN_RAW
  const hi = Math.max(hiBase, raw ?? hiBase) + PAD_RAW
  const at = (v: number): `${number}%` => `${Math.round(((v - lo) / Math.max(1, hi - lo)) * 1000) / 10}%`

  return (
    <View style={{ gap: space.xs }}>
      {title ? (
        <Txt kind="label" color="textMuted" style={{ marginBottom: DOT / 2 }}>
          {title}
        </Txt>
      ) : null}
      <View style={{ height: BAR, marginTop: title ? 0 : DOT / 2, borderRadius: radius.pill, backgroundColor: colors.track, justifyContent: 'center' }}>
        {marks.map((m) => (
          <View key={m.label} style={{ position: 'absolute', left: at(m.raw), width: 2, height: BAR + 10, marginLeft: -1, backgroundColor: colors.textMuted, borderRadius: 1 }} />
        ))}
        {raw !== null ? (
          <View style={{ position: 'absolute', left: at(raw), width: DOT, height: DOT, marginLeft: -DOT / 2, borderRadius: DOT / 2, backgroundColor: colors.live, borderWidth: 3, borderColor: colors.surface }} />
        ) : null}
      </View>
      <View style={{ height: 18 }}>
        {marks.map((m) => (
          <Txt key={m.label} kind="small" color="textMuted" numberOfLines={1} style={{ position: 'absolute', left: at(m.raw), transform: [{ translateX: -30 }], width: 60, textAlign: 'center', fontSize: 11 }}>
            {m.label}
          </Txt>
        ))}
      </View>
      {caption ? (
        <Txt kind="small" color="textMuted" style={{ textAlign: 'right', fontSize: 11 }}>
          {caption}
        </Txt>
      ) : null}
    </View>
  )
}
