/**
 * Tape calibration, for someone whose knee may only bend a little. Two steps:
 * 1. leg straight and still: the patient's 0° (and the tape's own rest calibration);
 * 2. one gentle bend, only as far as is comfortable: checks the tape responds, and sets the tape's
 *    own max so reps count. No angle is asked for.
 * Degrees then come from the reference curve measured off the patient. An optional last step
 * fine-tunes against an angle a PT measured that day.
 */
import { router } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import { MIN_RAW_SPAN, RESULT, STEADY, steadyWindow } from '@reco/core'
import type { PatientCalibration } from '@reco/core'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Screen } from '@/components/ui/screen'
import { SectionLabel } from '@/components/ui/section-label'
import { Txt } from '@/components/ui/txt'
import { calibrateCopy as c } from '@/copy-tape'
import { referenceCurve } from '@/dev/dev-store'
import { successFeedback, tapFeedback } from '@/haptics'
import { useStore } from '@/store/provider'
import { useLiveAngle } from '@/tape/live-angle'
import { useReadingWindow } from '@/tape/use-reading-window'
import { useTape } from '@/tape/use-tape'
import { radius } from '@/theme/tokens'
import { useColors } from '@/theme/use-tokens'
import { CalibrationFineTune } from '@/components/tape/calibration-fine-tune'
import { KneeFigure } from '@/components/tape/knee-figure'
import { TapeMeter } from '@/components/tape/tape-meter'
import type { MeterMark } from '@/components/tape/tape-meter'

type Step = 'intro' | 'straight' | 'bend' | 'bending' | 'fine-tune' | 'done'

/** How full the stillness bar is: full once the last two seconds are steady. */
function stillness(stats: ReturnType<typeof steadyWindow>, count: number): number {
  if (!stats) return Math.min(1, count / STEADY.minSamples) * 0.5
  if (stats.steady) return 1
  return Math.max(0, 1 - (stats.sd - STEADY.maxSdRaw) / (STEADY.maxSdRaw * 3))
}

function Bar({ share }: { readonly share: number }) {
  const colors = useColors()
  return (
    <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: colors.track, overflow: 'hidden' }}>
      <View style={{ width: `${Math.round(share * 100)}%`, height: '100%', backgroundColor: colors.accent }} />
    </View>
  )
}

function Intro({ onStart }: { readonly onStart: () => void }) {
  const tape = useTape()
  const [pairing, setPairing] = useState(false)
  const pair = async () => {
    setPairing(true)
    try {
      await tape.connectTape()
    } finally {
      setPairing(false)
    }
  }
  return (
    <Card>
      <KneeFigure angleDeg={0} />
      <Txt color="textSecondary">{c.intro.body}</Txt>
      <Txt kind="small" color="textMuted">
        {c.intro.when}
      </Txt>
      {tape.source ? (
        <Button label={c.intro.start} onPress={onStart} />
      ) : (
        <>
          <Txt kind="small" color="warn">
            {c.intro.needTape}
          </Txt>
          <Button label={pairing ? c.intro.pairing : c.intro.pair} disabled={pairing} onPress={() => void pair()} />
          <Button label={c.intro.demo} variant="secondary" onPress={() => void tape.startDemo()} />
          {tape.error ? (
            <Txt kind="small" color="warn">
              {tape.error}
            </Txt>
          ) : null}
        </>
      )}
    </Card>
  )
}

export default function CalibrateScreen() {
  const tape = useTape()
  const { today, view, setTapeCalibration } = useStore()
  const curve = referenceCurve.useValue()
  const live = useLiveAngle()
  const samples = useReadingWindow()
  const [step, setStep] = useState<Step>('intro')
  const [problem, setProblem] = useState<string | null>(null)
  const [restRaw, setRestRaw] = useState<number | null>(null)
  const [comfortRaw, setComfortRaw] = useState<number | null>(null)
  const peak = useRef<number | null>(null)
  const limit = view.path?.limits.flexionMaxDeg ?? null
  const contact = samples.length === 0 || samples[samples.length - 1]!.sensorOk
  const stats = steadyWindow(samples.map((s) => ({ t: s.t, v: s.raw })))

  // Step 1: as soon as the last two seconds are still, save them as the straight-leg point while
  // the tape takes its own rest calibration. The tape being busy is what shows "saving".
  const capturing = useRef(false)
  const saving = step === 'straight' && tape.busy === 'rest'
  useEffect(() => {
    if (step !== 'straight' || !stats?.steady || !contact || capturing.current) return
    capturing.current = true
    const mean = stats.mean
    void tape.calibrate('rest').then((outcome) => {
      capturing.current = false
      if (!outcome || outcome.result !== RESULT.OK) {
        setProblem(c.straight.failed)
        return
      }
      tapFeedback()
      setRestRaw(mean)
      setProblem(null)
      setStep('bend')
    })
  }, [step, stats?.steady, stats?.mean, contact, tape])

  // Step 2: track the furthest reading from the straight-leg point while the tape samples its max.
  const latestRaw = samples[samples.length - 1]?.raw
  const liveRaw = latestRaw ?? null
  const straightMark: readonly MeterMark[] = restRaw !== null ? [{ raw: restRaw, label: c.meter.straight }] : []
  // Furthest from straight in the last few seconds, for the bar while the tape samples its max.
  const furthest = step === 'bending' && restRaw !== null && samples.length ? samples.reduce((a, b) => (Math.abs(b.raw - restRaw) > Math.abs(a.raw - restRaw) ? b : a)).raw : null
  const bendMarks: readonly MeterMark[] = [...straightMark, ...(furthest !== null ? [{ raw: furthest, label: c.meter.furthest }] : [])]
  // Well under the straight point means step 1 was taken with the knee bent (or the tape moved).
  const belowStraight = restRaw !== null && liveRaw !== null && liveRaw - restRaw < -MIN_RAW_SPAN
  const doneMarks: readonly MeterMark[] = [...straightMark, ...(comfortRaw !== null ? [{ raw: comfortRaw, label: c.meter.comfortable }] : [])]
  useEffect(() => {
    if (step !== 'bending' || latestRaw === undefined || restRaw === null) return
    if (peak.current === null || Math.abs(latestRaw - restRaw) > Math.abs(peak.current - restRaw)) peak.current = latestRaw
  }, [step, latestRaw, restRaw])

  const startBend = async () => {
    peak.current = null
    setProblem(null)
    setStep('bending')
    const outcome = await tape.calibrate('max')
    const reached = peak.current
    if (!outcome || outcome.result !== RESULT.OK || reached === null || restRaw === null || Math.abs(reached - restRaw) < MIN_RAW_SPAN) {
      setProblem(c.bend.tooSmall)
      setStep('bend')
      return
    }
    successFeedback()
    setComfortRaw(reached)
    if (curve) setStep('fine-tune')
    else save(1, reached)
  }

  /** Saves and finishes. comfort is passed in when it was only just measured and not yet in state. */
  const save = (gain: number, comfort: number | null = comfortRaw) => {
    if (restRaw === null) return
    const calibration: PatientCalibration = { date: today, restRaw: Math.round(restRaw), gain, ...(comfort !== null ? { comfortRaw: Math.round(comfort) } : {}) }
    setTapeCalibration(calibration)
    setStep('done')
  }

  return (
    <Screen variant="fullscreen" back={c.cancel} eyebrow={step === 'intro' ? c.intro.eyebrow : undefined} title={c.title}>
      {step === 'intro' ? <Intro onStart={() => setStep('straight')} /> : null}

      {step === 'straight' ? (
        <Card>
          <SectionLabel>{c.straight.step}</SectionLabel>
          <Txt kind="heading">{c.straight.title}</Txt>
          <KneeFigure angleDeg={0} />
          <Txt color="textSecondary">{c.straight.body}</Txt>
          <TapeMeter raw={liveRaw} marks={[]} title={c.meter.title} />
          <Txt kind="label" color="textMuted">
            {c.meter.stillness}
          </Txt>
          <Bar share={saving ? 1 : stillness(stats, samples.length)} />
          <Txt kind="small" color={!contact || problem ? 'warn' : 'textMuted'}>
            {!contact ? c.straight.noContact : saving ? c.straight.saving : (problem ?? (stats && !stats.steady ? c.straight.moving : ' '))}
          </Txt>
        </Card>
      ) : null}

      {step === 'bend' || step === 'bending' ? (
        <Card>
          <SectionLabel>{c.bend.step}</SectionLabel>
          <Txt kind="heading">{c.bend.title}</Txt>
          <KneeFigure demo />
          <Txt color="textSecondary">{c.bend.body}</Txt>
          <TapeMeter raw={liveRaw} marks={bendMarks} title={c.meter.title} />
          {limit !== null ? <Txt color="warn">{c.bend.limit(limit)}</Txt> : null}
          {belowStraight && step === 'bend' ? (
            <>
              <Txt kind="small" color="warn">
                {c.bend.belowStraight}
              </Txt>
              <Button
                label={c.bend.redoStraight}
                variant="secondary"
                onPress={() => {
                  setRestRaw(null)
                  setProblem(null)
                  setStep('straight')
                }}
              />
            </>
          ) : null}
          {step === 'bending' ? <Txt color="textMuted">{c.bend.listening}</Txt> : <Button label={problem ? c.bend.retry : c.bend.go} onPress={() => void startBend()} />}
          {problem ? (
            <Txt kind="small" color="warn">
              {problem}
            </Txt>
          ) : null}
        </Card>
      ) : null}

      {step === 'fine-tune' && curve && restRaw !== null ? <CalibrationFineTune curve={curve} restRaw={restRaw} samples={samples} onSave={(gain) => save(gain)} onSkip={() => save(1)} /> : null}

      {step === 'done' ? (
        <Card>
          <Txt kind="heading">{c.done.title}</Txt>
          {live.source ? <KneeFigure angleDeg={live.angleDeg} /> : null}
          <TapeMeter raw={liveRaw} marks={doneMarks} title={c.meter.title} />
          {live.source ? (
            <>
              <Txt color="textSecondary">{c.done.body}</Txt>
              <SectionLabel>{c.done.nowLabel}</SectionLabel>
              <Txt kind="number">{live.angleDeg === null ? '–' : `${Math.round(live.angleDeg)}°`}</Txt>
            </>
          ) : (
            <Txt color="textSecondary">{c.done.noCurve}</Txt>
          )}
          <Button label={c.done.finish} onPress={() => router.back()} />
        </Card>
      ) : null}
    </Screen>
  )
}
