/** The top of the accuracy test: how it works, and a live picture of what the tape reads. */
import { View } from 'react-native'

import { KneeFigure } from '@/components/tape/knee-figure'
import { TapeMeter } from '@/components/tape/tape-meter'
import type { MeterMark } from '@/components/tape/tape-meter'
import { Card } from '@/components/ui/card'
import { SectionLabel } from '@/components/ui/section-label'
import { Txt } from '@/components/ui/txt'
import { calibrateCopy, devCopy } from '@/copy-tape'
import { referenceCurve } from '@/dev/dev-store'
import { useStore } from '@/store/provider'
import type { LiveAngle } from '@/tape/live-angle'
import { space } from '@/theme/tokens'

const t = devCopy.test

export function HowItWorks() {
  return (
    <Card>
      <SectionLabel>{t.howTitle}</SectionLabel>
      {t.how.map((line, i) => (
        <View key={line} style={{ flexDirection: 'row', gap: space.sm }}>
          <Txt kind="bodyStrong" style={{ width: 18 }}>{`${i + 1}`}</Txt>
          <Txt color="textSecondary" style={{ flex: 1 }}>
            {line}
          </Txt>
        </View>
      ))}
    </Card>
  )
}

/** The leg at the angle the tape reads, the number, and the tape bar with every known point on it. */
export function TapeNow({ live }: { readonly live: LiveAngle }) {
  const { state } = useStore()
  const curve = referenceCurve.useValue()
  const cal = state.tapeCalibration
  const marks: MeterMark[] = []
  if (cal) {
    marks.push({ raw: cal.restRaw, label: calibrateCopy.meter.straight })
    // Each angle on the installed curve, where it falls in this tape's readings.
    if (curve) for (const p of curve.points.slice(1)) marks.push({ raw: cal.restRaw + (curve.direction * p.deltaRaw) / cal.gain, label: `${p.deg}°` })
    else if (cal.comfortRaw !== undefined) marks.push({ raw: cal.comfortRaw, label: calibrateCopy.meter.comfortable })
  }
  const deg = live.angleDeg
  return (
    <Card>
      <SectionLabel>{t.nowTitle}</SectionLabel>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Txt kind="number" style={{ fontSize: 48, lineHeight: 54 }}>
          {deg === null ? '–' : `${Math.round(deg)}°`}
        </Txt>
        <View style={{ flex: 1 }}>
          <KneeFigure angleDeg={deg ?? 0} />
        </View>
      </View>
      {deg === null ? (
        <Txt kind="small" color="textMuted">
          {t.noDegrees}
        </Txt>
      ) : null}
      <TapeMeter raw={live.raw} marks={marks} {...(live.raw !== null ? { caption: t.rawCaption(live.raw) } : {})} />
    </Card>
  )
}
