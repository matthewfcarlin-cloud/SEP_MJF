import { useState } from 'react'
import { View } from 'react-native'
import { fineTuneGain, steadyWindow } from '@reco/core'
import type { TapeCurve } from '@reco/core'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Txt } from '@/components/ui/txt'
import { calibrateCopy as c } from '@/copy-tape'
import type { WindowSample } from '@/tape/use-reading-window'
import { space } from '@/theme/tokens'

const MIN_DEG = 10
const MAX_DEG = 150

interface FineTuneProps {
  readonly curve: TapeCurve
  readonly restRaw: number
  readonly samples: readonly WindowSample[]
  readonly onSave: (gain: number) => void
  readonly onSkip: () => void
}

/**
 * Optional: hold the bend a PT measured today and type the angle. The gain that makes the tape
 * read that angle scales this tape against the reference curve. Refused unless the knee is held
 * still and the answer is plausible.
 */
export function CalibrationFineTune({ curve, restRaw, samples, onSave, onSkip }: FineTuneProps) {
  const [text, setText] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const stats = steadyWindow(samples.map((s) => ({ t: s.t, v: s.raw })))

  const use = () => {
    const deg = Number(text)
    if (!Number.isFinite(deg) || deg < MIN_DEG || deg > MAX_DEG) {
      setProblem(c.fineTune.invalid)
      return
    }
    if (!stats?.steady) {
      setProblem(c.fineTune.holdStill)
      return
    }
    const gain = fineTuneGain(stats.mean, restRaw, curve, deg)
    if (gain === null) {
      setProblem(c.fineTune.invalid)
      return
    }
    onSave(gain)
  }

  return (
    <Card>
      <Txt kind="heading">{c.fineTune.title}</Txt>
      <Txt color="textSecondary">{c.fineTune.body}</Txt>
      <Field label={c.fineTune.field} value={text} onChangeText={setText} keyboardType="number-pad" maxLength={3} placeholder="45" />
      {problem ? (
        <Txt kind="small" color="warn">
          {problem}
        </Txt>
      ) : null}
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button label={c.fineTune.save} onPress={use} style={{ flex: 1 }} />
        <Button label={c.fineTune.skip} variant="ghost" onPress={onSkip} style={{ flex: 1 }} />
      </View>
    </Card>
  )
}
