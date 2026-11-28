// Pair a RECO tape (Web Bluetooth in the browser build; the phone offers the simulated tape
// until native Bluetooth lands) and show the live signal. The session lives in TapeProvider,
// so it keeps streaming on Today after this sheet closes.
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { RESULT_NAME } from '@reco/core'

import { copy } from '@/copy'
import { tapeBendCopy } from '@/copy-path'
import { Field } from '@/components/ui/field'
import { useStore } from '@/store/provider'
import { useLiveBend } from '@/tape/bend-watch'
import { FieldScreen } from '@/components/field/field-screen'
import { LiveHeader, LiveTiles } from '@/components/field/live'
import { FieldCard } from '@/components/field/parts'
import { LiveTrace } from '@/components/tape/live-gauge'
import { Button } from '@/components/ui/button'
import { SectionLabel } from '@/components/ui/section-label'
import { Txt } from '@/components/ui/txt'
import { isConnected, useTape } from '@/tape/use-tape'
import { space } from '@/theme/tokens'
import { useColors } from '@/theme/use-tokens'

const WINDOW_MS = 10_000
const DEFAULT_THRESHOLD_PCT = 30
const MIN_MAX_DEG = 30
const MAX_MAX_DEG = 150
/** The gauge runs from straight to a full knee flexion. */
const GAUGE_MAX_DEG = 140
const LIVE_PHOTO = 440
const TRACE_HEIGHT = 72

/** What the max calibration means in degrees. With it, every reading becomes a bend and the limit can be watched. */
function BendSetup() {
  const { state, setBendMaxDeg } = useStore()
  const saved = state.data.bendCalibration?.maxDeg
  const [text, setText] = useState(saved !== undefined ? String(saved) : '')
  const [invalid, setInvalid] = useState(false)
  const save = () => {
    const n = Number(text)
    const ok = Number.isInteger(n) && n >= MIN_MAX_DEG && n <= MAX_MAX_DEG
    setInvalid(!ok)
    if (ok) setBendMaxDeg(n)
  }
  return (
    <FieldCard style={{ padding: space.md, gap: space.sm }}>
      <SectionLabel>{tapeBendCopy.title}</SectionLabel>
      <Txt color="textSecondary">{tapeBendCopy.body}</Txt>
      <Field label={tapeBendCopy.field} value={text} onChangeText={setText} keyboardType="number-pad" maxLength={3} placeholder="80" />
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button label={tapeBendCopy.save} onPress={save} style={{ flex: 1 }} />
        {saved !== undefined ? (
          <Button
            label={tapeBendCopy.clear}
            variant="ghost"
            onPress={() => {
              setText('')
              setBendMaxDeg(undefined)
            }}
            style={{ flex: 1 }}
          />
        ) : null}
      </View>
      <Txt kind="small" color={invalid ? 'warn' : 'textMuted'}>
        {invalid ? tapeBendCopy.invalid : saved !== undefined ? tapeBendCopy.saved(saved) : ''}
      </Txt>
    </FieldCard>
  )
}

function Stat({ label, value, foot }: { readonly label: string; readonly value: string; readonly foot?: string }) {
  return (
    <View style={{ flex: 1, minWidth: 120, gap: 2 }}>
      <Txt kind="label" color="textMuted">
        {label}
      </Txt>
      <Txt kind="heading">{value}</Txt>
      {foot ? (
        <Txt kind="small" color="textMuted">
          {foot}
        </Txt>
      ) : null}
    </View>
  )
}

/** The one thing to do before there is a live graph: pair the tape. Scanning takes a few seconds. */
function PairCard() {
  const tape = useTape()
  const t = copy.tape
  const [pairing, setPairing] = useState(false)
  const pair = async () => {
    if (pairing) return
    setPairing(true)
    tape.clearError()
    try {
      await tape.connectTape()
    } finally {
      setPairing(false)
    }
  }
  return (
    <FieldCard style={{ padding: space.md, gap: space.sm }}>
      <SectionLabel>{t.pairTitle}</SectionLabel>
      <Txt color="textSecondary">{t.pairBody}</Txt>
      <Button label={pairing ? t.pairing : t.connect} disabled={!tape.support.ok || pairing} onPress={() => void pair()} />
      {!tape.support.ok ? (
        <Txt kind="small" color="textMuted">
          {tape.support.reason}
        </Txt>
      ) : null}
      {tape.error ? (
        <Txt kind="small" color="warn">
          {tape.error}
        </Txt>
      ) : null}
    </FieldCard>
  )
}

export default function TapeScreen() {
  const colors = useColors()
  const tape = useTape()
  const { view } = useStore()
  const bend = useLiveBend()
  const t = copy.tape

  if (!tape.source) {
    return (
      <FieldScreen inTabs={false} photoHeight={LIVE_PHOTO} header={<LiveHeader flexion={null} maxDeg={GAUGE_MAX_DEG} limitDeg={null} pct={0} threshold={DEFAULT_THRESHOLD_PCT} bending={false} />}>
        <PairCard />
        <FieldCard style={{ padding: space.md, gap: space.sm }}>
          <SectionLabel>{t.demoTitle}</SectionLabel>
          <Txt color="textSecondary">{t.demoBody}</Txt>
          <Button label={t.demo} variant="secondary" onPress={() => void tape.startDemo()} />
        </FieldCard>
        <Txt kind="small" color="textMuted" style={{ textAlign: 'center' }}>
          {t.footnote}
        </Txt>
      </FieldScreen>
    )
  }

  const connected = isConnected(tape.phase)
  const threshold = tape.status?.thresholdPct ?? DEFAULT_THRESHOLD_PCT
  const pct = tape.latest ? tape.latest.activationPermille / 10 : 0
  const contracting = tape.latest?.contracting ?? false
  const peak = tape.buffer.reduce((m, s) => Math.max(m, s.v), 0)
  const lastRep = tape.reps[tape.reps.length - 1]
  const calib = tape.lastCalibration
  const limitDeg = view.path?.limits.flexionMaxDeg ?? null

  return (
    <FieldScreen
      inTabs={false}
      photoHeight={LIVE_PHOTO}
      header={<LiveHeader flexion={bend} maxDeg={GAUGE_MAX_DEG} limitDeg={limitDeg} pct={pct} threshold={threshold} bending={contracting} />}>
      {tape.latest && !tape.latest.sensorOk ? (
        <FieldCard style={{ padding: space.md, borderWidth: 1, borderColor: colors.warn }}>
          <Txt color="warn">{t.noContact}</Txt>
        </FieldCard>
      ) : null}

      <LiveTiles />

      <FieldCard style={{ paddingVertical: 14, paddingHorizontal: space.md, gap: space.sm }}>
        <SectionLabel>{t.traceTitle}</SectionLabel>
        <LiveTrace buffer={tape.buffer} threshold={threshold} windowMs={WINDOW_MS} height={TRACE_HEIGHT} />
        <Txt kind="small" color="textMuted">
          {tape.holdMs !== null ? t.holding((tape.holdMs / 1000).toFixed(1)) : lastRep ? t.lastHold((lastRep.holdMs / 1000).toFixed(1), Math.round(lastRep.peakPermille / 10)) : t.traceHint(threshold)}
        </Txt>
      </FieldCard>

      <FieldCard style={{ padding: space.md, gap: space.sm }}>
        <SectionLabel>{copy.field.signalTitle}</SectionLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
          {bend !== null ? <Stat label={t.activation} value={`${Math.round(pct)}%`} /> : null}
          <Stat label={t.repsHere} value={String(tape.reps.length)} foot={t.repsHereFoot} />
          <Stat label={t.peak} value={`${Math.round(peak)}%`} />
          <Stat label={t.signal} value={tape.latest ? String(tape.latest.raw) : '—'} foot={t.signalFoot} />
        </View>
        <Button label={t.resetReps} variant="ghost" onPress={tape.resetReps} />
      </FieldCard>

      <FieldCard style={{ padding: space.md, gap: space.sm }}>
        <SectionLabel>{t.calibrateTitle}</SectionLabel>
        <Txt color="textSecondary">{t.calibrateBody}</Txt>
        <Txt kind="small" color="textMuted">
          {tape.status?.calibrated ? t.calibrated(tape.status.restRaw, tape.status.maxRaw) : t.notCalibrated}
        </Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <Button label={tape.busy === 'rest' ? t.sampling : t.calibrateRest} variant="secondary" disabled={!connected || tape.busy !== null} onPress={() => void tape.calibrate('rest')} style={{ flexGrow: 1 }} />
          <Button label={tape.busy === 'max' ? t.sampling : t.calibrateMax} variant="secondary" disabled={!connected || tape.busy !== null} onPress={() => void tape.calibrate('max')} style={{ flexGrow: 1 }} />
        </View>
        {calib ? (
          <Txt kind="small" color={calib.result === 0 ? 'good' : 'warn'}>
            {calib.result === 0 ? t.calibrationOk : t.calibrationFailed(RESULT_NAME[calib.result] ?? String(calib.result))}
          </Txt>
        ) : null}
      </FieldCard>

      <BendSetup />

      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button label={tape.busy === 'identify' ? t.blinking : t.blink} variant="secondary" disabled={!connected || tape.busy !== null} onPress={() => void tape.identify()} style={{ flex: 1 }} />
        <Button label={t.disconnect} variant="secondary" onPress={() => void tape.disconnect()} style={{ flex: 1 }} />
      </View>
      {tape.error ? (
        <Txt kind="small" color="warn">
          {tape.error}
        </Txt>
      ) : null}
      <Txt kind="small" color="textMuted" style={{ textAlign: 'center' }}>
        {t.footnote}
      </Txt>
      <Button label={copy.done} variant="ghost" onPress={() => router.back()} />
    </FieldScreen>
  )
}
