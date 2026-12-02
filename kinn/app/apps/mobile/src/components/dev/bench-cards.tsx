/** The read-outs on the accuracy test: live reading, error stats, the reference curve. */
import { useState } from 'react'
import { Alert, View } from 'react-native'
import { dayKey, fitCurve } from '@reco/core'
import type { AccuracyStats, AccuracyTrial, CurveFit, ReadingQuality, TapeCurve } from '@reco/core'

import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { SectionLabel } from '@/components/ui/section-label'
import { Txt } from '@/components/ui/txt'
import { devCopy } from '@/copy-tape'
import { referenceCurve } from '@/dev/dev-store'
import { shareCurveJson } from '@/dev/bench-export'
import { shortDate } from '@/format'
import type { LiveAngle } from '@/tape/live-angle'
import { space } from '@/theme/tokens'

const t = devCopy.test
const one = (x: number): string => (Math.round(x * 10) / 10).toFixed(1)
const pct = (x: number): string => `${Math.round(x * 100)}%`

/** The share sheet failed: say so on screen and keep the detail for debugging. */
export function exportFailed(error: unknown): void {
  console.warn('RECO: bench export failed.', error)
  Alert.alert(t.exportFailed)
}

function Row({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
      <Txt kind="small" color="textSecondary">
        {label}
      </Txt>
      <Txt kind="small" style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </Txt>
    </View>
  )
}

export function LiveReadout({ live, sdRaw }: { readonly live: LiveAngle; readonly sdRaw: number | null }) {
  const counted = (Object.entries(live.counts) as [ReadingQuality, number][]).filter(([q, n]) => n > 0 && q !== 'good')
  return (
    <Card>
      <SectionLabel>{t.live}</SectionLabel>
      <Row label={t.raw} value={live.raw === null ? '–' : String(live.raw)} />
      <Row label={t.angle} value={live.angleDeg === null ? '–' : `${one(live.angleDeg)}°`} />
      <Row label={t.spread} value={sdRaw === null ? '–' : one(sdRaw)} />
      <Row label="Model" value={t.source[live.source ?? 'none']} />
      <Row label="Quality" value={t.quality[live.quality]} />
      {counted.length ? (
        <Txt kind="small" color="textMuted">
          {`${t.filterTitle}: ${counted.map(([q, n]) => `${t.quality[q]} ${n}`).join(' · ')} · ${t.quality.good} ${live.counts.good}`}
        </Txt>
      ) : null}
    </Card>
  )
}

export function StatsCard({ stats }: { readonly stats: AccuracyStats | null }) {
  return (
    <Card>
      <SectionLabel>{t.stats}</SectionLabel>
      {!stats ? (
        <Txt kind="small" color="textMuted">
          {t.statsNeedDegrees}
        </Txt>
      ) : (
        <>
          <Row label="Trials" value={String(stats.n)} />
          <Row label="Bias (mean error)" value={`${one(stats.bias)}°`} />
          <Row label="Mean absolute error" value={`${one(stats.mae)}°`} />
          <Row label="RMSE" value={`${one(stats.rmse)}°`} />
          <Row label="Largest error" value={`${one(stats.maxAbs)}°`} />
          <Row label="Within ±5° / ±10°" value={`${pct(stats.within5)} / ${pct(stats.within10)}`} />
          <Row label="Limits of agreement" value={`${one(stats.loaLow)}° to ${one(stats.loaHigh)}°`} />
          {stats.slope !== null && stats.intercept !== null && stats.r2 !== null ? (
            <Row label="Measured vs true" value={`${stats.slope.toFixed(3)}x ${stats.intercept >= 0 ? '+' : '−'} ${one(Math.abs(stats.intercept))}, R² ${stats.r2.toFixed(3)}`} />
          ) : null}
          {stats.byTarget.map((g) => (
            <Row key={g.targetDeg} label={`At ${g.targetDeg}° (n ${g.n})`} value={`${g.meanErr >= 0 ? '+' : ''}${one(g.meanErr)}° ± ${one(g.sd)}`} />
          ))}
        </>
      )}
    </Card>
  )
}

export function CurveCard({ trials }: { readonly trials: readonly AccuracyTrial[] }) {
  const installed = referenceCurve.useValue()
  const [fit, setFit] = useState<CurveFit | null>(null)
  const describe = (curve: TapeCurve): string => curve.points.map((p) => `${p.deg}° @ ${curve.direction * p.deltaRaw}`).join(' · ')
  return (
    <Card>
      <SectionLabel>{t.curve}</SectionLabel>
      <Txt kind="small" color="textSecondary">
        {installed ? t.curveInstalled(installed.points.length, shortDate(dayKey(installed.capturedAt))) : t.curveNone}
      </Txt>
      {installed ? (
        <Txt kind="small" color="textMuted">
          {describe(installed)}
        </Txt>
      ) : null}
      <Button label={t.fit} variant="secondary" disabled={trials.length === 0} onPress={() => setFit(fitCurve(trials.map((x) => ({ targetDeg: x.targetDeg, rawMean: x.rawMean })), Date.now()))} />
      {fit ? (
        <View style={{ gap: space.xs }}>
          {fit.curve ? (
            <Txt kind="small" color="textMuted">
              {describe(fit.curve)}
            </Txt>
          ) : null}
          {fit.problems.map((p) => (
            <Txt key={p} kind="small" color="warn">
              {t.problems[p]}
            </Txt>
          ))}
          {fit.curve ? (
            <Button
              label={t.install}
              onPress={() => {
                if (fit.curve) referenceCurve.set(fit.curve)
                setFit(null)
              }}
            />
          ) : null}
        </View>
      ) : null}
      {installed ? (
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button label={t.exportCurve} variant="ghost" onPress={() => void shareCurveJson(installed).catch(exportFailed)} style={{ flex: 1 }} />
          <Button label={t.remove} variant="ghost" labelColor="warn" onPress={() => referenceCurve.set(null)} style={{ flex: 1 }} />
        </View>
      ) : null}
    </Card>
  )
}
