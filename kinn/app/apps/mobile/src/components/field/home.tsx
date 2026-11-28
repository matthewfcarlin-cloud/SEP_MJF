import { Link, router } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import Svg, { Path } from 'react-native-svg'
import { dailyRead } from '@reco/core'

import { DayBars, LineGauge, Meter, Sparkline } from '@/components/field/charts'
import { flexionWeek, strain, tapeWeek } from '@/components/field/data'
import { FIELD_GAP } from '@/components/field/field-screen'
import { FieldCard, FieldChip, ON_PHOTO, PHOTO_TEXT_SHADOW, Tile } from '@/components/field/parts'
import { planFrom } from '@/components/field/plan-source'
import { Ring } from '@/components/ring'
import { REVEAL_SWEEP_DELAY_MS } from '@/components/today/morning-reveal'
import { useCountUp } from '@/components/use-count-up'
import { statusColor } from '@/components/ui/status-pill'
import { Txt } from '@/components/ui/txt'
import { copy } from '@/copy'
import { shortDate, weekday } from '@/format'
import { useStore } from '@/store/provider'
import { usePlan } from '@/store/use-plan'
import { useTape } from '@/tape/use-tape'
import { fonts, space } from '@/theme/tokens'
import { useColors } from '@/theme/use-tokens'

export const RING_SIZE = 196
const RING_STROKE = 9
const RING_TRACK = 'rgba(255,255,255,0.28)'
const STALE_OPACITY = 0.55
const ADVICE_ICON = '#C6C366'
const PAIN_MAX = 10

/** Greeting, date and week on the photo, with the tape chip and settings on the right. */
function Greeting() {
  const { view, state, today } = useStore()
  const tape = useTape()
  const [hour] = useState(() => new Date().getHours())
  const tracking = tape.phase === 'ready' || tape.phase === 'syncing'
  const week = view.firstDay ? copy.today.dayOne : copy.today.weekLabel(view.weeksSinceInjury)
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: space.sm }}>
      <View style={{ flex: 1 }}>
        <Txt style={[{ fontFamily: fonts.semibold, fontSize: 28, lineHeight: 34, letterSpacing: -0.6, color: ON_PHOTO }, PHOTO_TEXT_SHADOW]}>{copy.today.timeGreeting(hour, state.data.profile.name)}</Txt>
        <Txt style={[{ fontSize: 14.5, lineHeight: 20, color: ON_PHOTO, opacity: 0.88 }, PHOTO_TEXT_SHADOW]}>{copy.field.dateWeek(`${weekday(today)} ${shortDate(today)}`, week)}</Txt>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: 4 }}>
        <Pressable accessibilityRole="button" accessibilityHint={copy.field.openLive} hitSlop={8} onPress={() => router.push('/tape')}>
          {({ pressed }) => (
            <View style={{ opacity: pressed ? 0.7 : 1 }}>
              <FieldChip label={tracking ? copy.field.tracking : copy.field.pairTape} dot={tracking ? 'live' : 'textMuted'} />
            </View>
          )}
        </Pressable>
        <Link href="/settings" asChild>
          <Pressable accessibilityRole="button" accessibilityLabel={copy.settings.title} hitSlop={10} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
            <SymbolView name="gearshape" size={16} tintColor={ON_PHOTO} />
          </Pressable>
        </Link>
      </View>
    </View>
  )
}

/** The white ring on the photo with today's score, and the word and weekly change under it. */
function ScoreRing({ reveal }: { readonly reveal: boolean }) {
  const { view, state } = useStore()
  const read = dailyRead(view, state.guidance)
  const { meter } = view
  const showing = meter.kind !== 'building' && !view.firstDay
  const score = showing ? meter.percent : 0
  const counted = useCountUp(score, { enabled: reveal && showing, delayMs: REVEAL_SWEEP_DELAY_MS })
  const delta = view.progressChange.delta
  return (
    <View style={{ alignItems: 'center', marginTop: space.lg, gap: space.md }}>
      <View style={{ width: RING_SIZE, height: RING_SIZE, opacity: meter.kind === 'stale' ? STALE_OPACITY : 1 }}>
        <Ring value={score} color="text" tint={ON_PHOTO} trackTint={RING_TRACK} size={RING_SIZE} stroke={RING_STROKE} sweep={reveal} delayMs={REVEAL_SWEEP_DELAY_MS} />
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <Txt
            {...(showing ? { accessibilityLabel: `${score}` } : {})}
            style={[{ fontFamily: fonts.medium, fontSize: 70, lineHeight: 76, letterSpacing: -2.8, color: ON_PHOTO }, PHOTO_TEXT_SHADOW]}>
            {showing ? `${counted}` : '–'}
          </Txt>
          <Txt kind="label" style={[{ color: ON_PHOTO, letterSpacing: 1.8, marginTop: -2 }, PHOTO_TEXT_SHADOW]}>
            {showing ? copy.read.dialLabel : copy.read.dialBuilding}
          </Txt>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm, minHeight: 26 }}>
        {read.word ? <FieldChip label={read.word} dot={statusColor[view.status.status]} /> : null}
        {showing && delta !== 0 ? <FieldChip label={copy.field.weekChange(delta)} /> : null}
      </View>
    </View>
  )
}

/** Everything on the photo: greeting, ring, chips. */
export function HomeHeader({ reveal, showRing }: { readonly reveal: boolean; readonly showRing: boolean }) {
  return (
    <View style={{ paddingBottom: space.lg }}>
      <Greeting />
      {showRing ? <ScoreRing reveal={reveal} /> : null}
    </View>
  )
}

/** Bends from the tape when it was worn today, otherwise the last knee flexion measurement. */
function FirstTile() {
  const { view, state } = useStore()
  const tape = tapeWeek(view)
  if (tape) return <Tile label={copy.field.bends} value={`${tape.today.reps}`} detail={copy.field.today} chart={<DayBars values={tape.reps} />} />
  const flex = flexionWeek(state.data.romDays)
  if (!flex) return <Tile label={copy.field.flexion} value="–" detail={copy.field.notMeasured} />
  return <Tile label={copy.field.flexion} value={`${flex.latest}°`} detail={copy.field.flexionChange(flex.delta)} chart={<Sparkline values={flex.series} />} />
}

/** Active minutes from the tape, otherwise this morning's pain from the check-in. */
function SecondTile() {
  const { view } = useStore()
  const tape = tapeWeek(view)
  if (tape) {
    const active = tape.today.activeMinutes
    const scale = Math.max(active, tape.usualActive * 1.5, 1)
    return <Tile label={copy.field.active} value={copy.field.minutes(active)} detail={copy.field.today} chart={<Meter share={active / scale} />} />
  }
  const pain = view.checkIn?.pain
  if (pain === undefined) return <Tile label={copy.field.pain} value="–" detail={copy.field.afterCheckIn} />
  return <Tile label={copy.field.pain} value={`${pain}`} detail={copy.field.thisMorning} chart={<PainMeter pain={pain} />} />
}

function PainMeter({ pain }: { readonly pain: number }) {
  const colors = useColors()
  return <Meter share={pain / PAIN_MAX} color={pain >= 5 ? colors.warn : pain >= 3 ? colors.caution : colors.good} />
}

/** Load against the person's own line. */
export function StrainTile() {
  const { view } = useStore()
  const s = strain(view)
  if (!s) return <Tile label={copy.field.strain} value="–" detail={copy.field.noLoad} small />
  return (
    <Tile
      label={copy.field.strain}
      value={s.over ? copy.field.overLine : copy.field.inRange}
      valueColor={s.over ? 'caution' : 'good'}
      small
      detail={copy.field.loadVs(s.score, s.usual)}
      accessibilityLabel={`${copy.field.strain}, ${s.yesterday ? copy.field.loadYesterday(s.score, s.usual) : copy.field.loadVs(s.score, s.usual)}`}
      chart={<LineGauge score={s.score} line={s.line} />}
    />
  )
}

export function HomeTiles() {
  return (
    <View style={{ flexDirection: 'row', gap: FIELD_GAP }}>
      <FirstTile />
      <SecondTile />
      <StrainTile />
    </View>
  )
}

/** The olive card: the week's knee flexion change as the headline, then today's read in RECO's words. */
export function AdviceCard() {
  const { view, state } = useStore()
  const colors = useColors()
  const read = dailyRead(view, state.guidance)
  const flex = flexionWeek(state.data.romDays)
  const title = flex ? copy.field.flexionHeadline(flex.delta, flex.latest) : copy.field.readHeadline
  const body = read.suggestion ? `${read.facts} ${read.suggestion}` : read.facts
  return (
    <View style={{ borderRadius: 22, paddingVertical: 16, paddingHorizontal: 18, flexDirection: 'row', gap: 12, alignItems: 'flex-start', backgroundColor: colors.accent }}>
      <Svg width={22} height={22} viewBox="0 0 24 24" style={{ marginTop: 1 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Path d="M4 16l5-5 4 4 7-8" stroke={ADVICE_ICON} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Path d="M15 7h5v5" stroke={ADVICE_ICON} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
      <View style={{ flex: 1, gap: 3 }}>
        <Txt style={{ fontFamily: fonts.semibold, fontSize: 16.5, lineHeight: 22, letterSpacing: -0.2, color: colors.onAccent }}>{title}</Txt>
        <Txt style={{ fontSize: 14, lineHeight: 20, color: colors.onAccent, opacity: 0.82 }}>{body}</Txt>
      </View>
    </View>
  )
}

const PLAN_DOT = 9

/** "Today's plan": who it is from, and today's exercises done as dots. Opens the plan. */
export function PlanRow() {
  const { state } = useStore()
  const colors = useColors()
  const plan = usePlan()
  if (plan.kind === 'none' || plan.empty || plan.today.rest) return null
  const rows = plan.today.rows
  const done = rows.filter((r) => r.done).length
  return (
    <Pressable accessibilityRole="button" accessibilityHint={copy.plan.title} onPress={() => router.push('/plan')}>
      {({ pressed }) => (
        <FieldCard style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 16, opacity: pressed ? 0.75 : 1 }}>
          <View style={{ flex: 1 }}>
            <Txt style={{ fontFamily: fonts.semibold, fontSize: 15.5, lineHeight: 21 }}>{copy.field.planRow}</Txt>
            <Txt kind="small" color="textMuted" numberOfLines={1}>
              {planFrom(plan, state.data.profile.ptName)}
            </Txt>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Txt kind="small" color="textSecondary" style={{ fontSize: 13.5 }}>
              {copy.field.planCount(done, rows.length)}
            </Txt>
            <View style={{ flexDirection: 'row', gap: 5 }}>
              {rows.map((r) => (
                <View key={r.id} style={{ width: PLAN_DOT, height: PLAN_DOT, borderRadius: PLAN_DOT / 2, backgroundColor: r.done ? colors.good : colors.track }} />
              ))}
            </View>
          </View>
        </FieldCard>
      )}
    </Pressable>
  )
}
