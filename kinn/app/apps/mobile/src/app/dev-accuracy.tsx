/**
 * Developer accuracy test. Set a hinge jig or a knee to a known angle with a goniometer, hold it,
 * and record what the tape reads. Raw readings at known angles build the reference curve; a fresh
 * set afterwards (ideally another tape application or person) measures how accurate it is.
 */
import { router } from 'expo-router'
import { useState } from 'react'
import { Alert, View } from 'react-native'
import { accuracyStats, steadyWindow } from '@reco/core'
import type { AccuracyTrial } from '@reco/core'

import { CurveCard, LiveReadout, StatsCard, exportFailed } from '@/components/dev/bench-cards'
import { HowItWorks, TapeNow } from '@/components/dev/bench-visual'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Chip, ChipRow } from '@/components/ui/chip'
import { Field } from '@/components/ui/field'
import { Screen } from '@/components/ui/screen'
import { SectionLabel } from '@/components/ui/section-label'
import { Txt } from '@/components/ui/txt'
import { copy } from '@/copy'
import { devCopy } from '@/copy-tape'
import { shareTrialsCsv } from '@/dev/bench-export'
import { benchTrials } from '@/dev/dev-store'
import { successFeedback } from '@/haptics'
import { useStore } from '@/store/provider'
import { useLiveAngle } from '@/tape/live-angle'
import { useReadingWindow } from '@/tape/use-reading-window'
import { useTape } from '@/tape/use-tape'
import { space } from '@/theme/tokens'

const t = devCopy.test
const TARGETS = [0, 15, 30, 45, 60, 90, 120] as const
const SHOWN_TRIALS = 12
const one = (x: number): string => (Math.round(x * 10) / 10).toFixed(1)

function TrialRow({ trial }: { readonly trial: AccuracyTrial }) {
  const err = trial.measuredDeg === null ? null : trial.measuredDeg - trial.targetDeg
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Txt kind="small">{`${trial.targetDeg}°`}</Txt>
      <Txt kind="small" color="textSecondary" style={{ fontVariant: ['tabular-nums'] }}>
        {`${trial.measuredDeg === null ? '–' : `${one(trial.measuredDeg)}°`}${err === null ? '' : ` (${err >= 0 ? '+' : ''}${one(err)})`} · raw ${Math.round(trial.rawMean)} ± ${one(trial.rawSd)}`}
      </Txt>
    </View>
  )
}

export default function DevAccuracyScreen() {
  const tape = useTape()
  const { state } = useStore()
  const live = useLiveAngle()
  const samples = useReadingWindow()
  const trials = benchTrials.useValue()
  const [target, setTarget] = useState<number>(0)
  const [custom, setCustom] = useState('')
  const [note, setNote] = useState('')
  const rawStats = steadyWindow(samples.map((s) => ({ t: s.t, v: s.raw })))
  const contact = samples[samples.length - 1]?.sensorOk ?? false
  const customDeg = custom.trim() === '' ? null : Number(custom)
  const trueDeg = customDeg !== null && Number.isFinite(customDeg) ? customDeg : target
  const canRecord = rawStats?.steady === true && contact

  const record = () => {
    if (!rawStats?.steady) return
    const recent = samples.filter((s) => s.t >= samples[samples.length - 1]!.t - 2000 && s.deg !== null).map((s) => s.deg as number)
    const measuredDeg = recent.length ? recent.reduce((a, b) => a + b, 0) / recent.length : null
    const trial: AccuracyTrial = { id: `${Date.now()}`, t: Date.now(), targetDeg: trueDeg, measuredDeg, rawMean: rawStats.mean, rawSd: rawStats.sd, ...(note.trim() ? { note: note.trim() } : {}) }
    benchTrials.set([...trials, trial])
    successFeedback()
  }

  const clearAll = () =>
    Alert.alert(t.clearTitle, t.clearBody, [
      { text: t.cancel, style: 'cancel' },
      { text: t.clear, style: 'destructive', onPress: () => benchTrials.set([]) },
    ])

  return (
    <Screen variant="fullscreen" back={copy.done} eyebrow={t.eyebrow} title={t.title} subtitle={t.steps}>
      {!tape.source ? (
        <Card>
          <Txt color="warn">{t.needTape}</Txt>
          <Button label={devCopy.test.live} variant="secondary" onPress={() => router.push('/tape')} />
        </Card>
      ) : null}
      {tape.source && !state.tapeCalibration ? (
        <Card>
          <Txt kind="small" color="textSecondary">
            {t.needZero}
          </Txt>
          <Button label={t.calibrate} variant="secondary" onPress={() => router.push('/calibrate')} />
        </Card>
      ) : null}

      <HowItWorks />
      <TapeNow live={live} />
      <LiveReadout live={live} sdRaw={rawStats?.sd ?? null} />

      <Card>
        <SectionLabel>{t.target}</SectionLabel>
        <ChipRow>
          {TARGETS.map((deg) => (
            <Chip
              key={deg}
              label={`${deg}°`}
              selected={customDeg === null && target === deg}
              onPress={() => {
                setTarget(deg)
                setCustom('')
              }}
            />
          ))}
        </ChipRow>
        <Field label={t.custom} value={custom} onChangeText={setCustom} keyboardType="decimal-pad" maxLength={5} />
        <Field label={t.note} value={note} onChangeText={setNote} maxLength={60} />
        <Button label={canRecord ? `${t.record} ${trueDeg}°` : t.holdStill} disabled={!canRecord} onPress={record} />
      </Card>

      <Card>
        <SectionLabel>{t.trials}</SectionLabel>
        {trials.length === 0 ? (
          <Txt kind="small" color="textMuted">
            {t.noTrials}
          </Txt>
        ) : (
          [...trials].reverse().slice(0, SHOWN_TRIALS).map((trial) => <TrialRow key={trial.id} trial={trial} />)
        )}
        {trials.length ? (
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Button label={t.undo} variant="ghost" onPress={() => benchTrials.set(trials.slice(0, -1))} style={{ flex: 1 }} />
            <Button label={t.clear} variant="ghost" labelColor="warn" onPress={clearAll} style={{ flex: 1 }} />
          </View>
        ) : null}
        {trials.length ? <Button label={t.exportCsv} variant="secondary" onPress={() => void shareTrialsCsv(trials).catch(exportFailed)} /> : null}
      </Card>

      <StatsCard stats={accuracyStats(trials)} />
      <CurveCard trials={trials} />
    </Screen>
  )
}
