/**
 * Calibration on Live: a prompt until the tape is calibrated, then one line with a way to redo
 * it. If the cleaned reading keeps landing under the straight-leg point, the tape has probably
 * loosened or moved, and the card says so.
 */
import { router } from 'expo-router'
import { View } from 'react-native'

import { FieldCard } from '@/components/field/parts'
import { Button } from '@/components/ui/button'
import { SectionLabel } from '@/components/ui/section-label'
import { Txt } from '@/components/ui/txt'
import { calibrateCopy as c } from '@/copy-tape'
import { shortDate } from '@/format'
import { useStore } from '@/store/provider'
import { useLiveAngle } from '@/tape/live-angle'
import { space } from '@/theme/tokens'
import { useColors } from '@/theme/use-tokens'

export function CalibrationCard() {
  const { state } = useStore()
  const { quality } = useLiveAngle()
  const colors = useColors()
  const cal = state.tapeCalibration
  const open = () => router.push('/calibrate')

  if (!cal) {
    return (
      <FieldCard style={{ padding: space.md, gap: space.sm }}>
        <SectionLabel>{c.live.cardTitle}</SectionLabel>
        <Txt color="textSecondary">{c.live.cardBody}</Txt>
        <Button label={c.live.cardAction} onPress={open} />
      </FieldCard>
    )
  }
  const drifting = quality === 'below-zero'
  return (
    <FieldCard style={{ padding: space.md, gap: space.sm, ...(drifting ? { borderWidth: 1, borderColor: colors.warn } : {}) }}>
      {drifting ? <Txt color="warn">{c.live.drift}</Txt> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm }}>
        <Txt kind="small" color="textSecondary">
          {c.live.calibrated(shortDate(cal.date))}
        </Txt>
        <Button label={c.live.recalibrate} variant={drifting ? 'primary' : 'ghost'} onPress={open} />
      </View>
    </FieldCard>
  )
}
