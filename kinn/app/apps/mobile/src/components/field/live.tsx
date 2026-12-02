import { router } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { Pressable, View } from 'react-native'
import Svg, { Circle, Line } from 'react-native-svg'

import { FieldChip, ON_PHOTO, PHOTO_TEXT_SHADOW, Tile } from '@/components/field/parts'
import { StrainTile } from '@/components/field/home'
import { FIELD_GAP } from '@/components/field/field-screen'
import { Txt } from '@/components/ui/txt'
import { copy } from '@/copy'
import { useStore } from '@/store/provider'
import type { DisplayReading, ReadingKind } from '@/tape/use-display-reading'
import { isConnected, useTape } from '@/tape/use-tape'
import type { ColorToken } from '@/theme/tokens'
import { fonts, space } from '@/theme/tokens'
import { useColors } from '@/theme/use-tokens'

export const LIVE_RING = 214
const STROKE = 9
const SWEEP_DEG = 270
const START_DEG = 135
const TRACK = 'rgba(255,255,255,0.28)'
const LIMIT_TICK = '#E3805A'
const BACK = 36
const CHIP_LIFT = Math.round(LIVE_RING * 0.16)

interface LiveRingProps {
  /** 0..1 of the arc. */
  readonly share: number
  /** 0..1 where the limit or threshold tick sits, if there is one. */
  readonly tickAt?: number
  readonly value: string
  readonly unit?: string
  readonly label: string
}

/** The deck's open white gauge on the photo: three quarters of a circle, a tick at the limit. */
function LiveRing({ share, tickAt, value, unit, label }: LiveRingProps) {
  const r = (LIVE_RING - STROKE) / 2
  const c = LIVE_RING / 2
  const circumference = 2 * Math.PI * r
  const sweep = circumference * (SWEEP_DEG / 360)
  const dash = sweep * Math.max(0, Math.min(1, share))
  const tick = tickAt === undefined ? null : (() => {
    const a = ((START_DEG + SWEEP_DEG * tickAt) * Math.PI) / 180
    return { x1: c + (r - 10) * Math.cos(a), y1: c + (r - 10) * Math.sin(a), x2: c + (r + 10) * Math.cos(a), y2: c + (r + 10) * Math.sin(a) }
  })()
  return (
    <View style={{ width: LIVE_RING, height: LIVE_RING, alignItems: 'center', justifyContent: 'center' }} accessible accessibilityLabel={`${label} ${value}${unit ?? ''}`}>
      <Svg width={LIVE_RING} height={LIVE_RING} style={{ position: 'absolute', overflow: 'visible' }}>
        <Circle cx={c} cy={c} r={r} stroke={TRACK} strokeWidth={STROKE} fill="none" strokeLinecap="round" strokeDasharray={`${sweep} ${circumference}`} transform={`rotate(${START_DEG} ${c} ${c})`} />
        {dash > 0 ? <Circle cx={c} cy={c} r={r} stroke={ON_PHOTO} strokeWidth={STROKE} fill="none" strokeLinecap="round" strokeDasharray={`${dash} ${circumference}`} transform={`rotate(${START_DEG} ${c} ${c})`} /> : null}
        {tick ? <Line {...tick} stroke={LIMIT_TICK} strokeWidth={3} strokeLinecap="round" /> : null}
      </Svg>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <Txt style={[{ fontFamily: fonts.medium, fontSize: 70, lineHeight: 76, letterSpacing: -2.8, color: ON_PHOTO }, PHOTO_TEXT_SHADOW]}>{value}</Txt>
        {unit ? <Txt style={[{ fontFamily: fonts.medium, fontSize: 36, lineHeight: 44, color: ON_PHOTO }, PHOTO_TEXT_SHADOW]}>{unit}</Txt> : null}
      </View>
      <Txt kind="label" style={[{ color: ON_PHOTO, letterSpacing: 1.8, marginTop: -2 }, PHOTO_TEXT_SHADOW]}>
        {label}
      </Txt>
    </View>
  )
}

interface LiveHeaderProps {
  /** The smoothed reading to show; null before a tape is paired. */
  readonly reading: DisplayReading | null
  readonly limitDeg: number | null
  /** The tape's own contraction threshold, marked on the gauge for the activation reading. */
  readonly threshold: number
  readonly bending: boolean
}

const LABEL: Readonly<Record<ReadingKind, string>> = { deg: copy.field.flexionLabel, reach: copy.field.reachLabel, activation: copy.field.activationLabel }

/** Back, the live tag, the title, the gauge and its two chips. White on the photo. */
export function LiveHeader({ reading, limitDeg, threshold, bending }: LiveHeaderProps) {
  const tape = useTape()
  const connected = isConnected(tape.phase)
  const paired = tape.source !== null
  const tag = !paired ? copy.tape.notPaired : connected ? (tape.source === 'demo' ? copy.field.liveDemo : copy.field.liveFrom) : copy.tape.phase[tape.phase]
  const dot: ColorToken = !paired ? 'textMuted' : connected ? 'live' : tape.phase === 'reconnecting' ? 'caution' : 'warn'
  const degrees = reading?.kind === 'deg'
  const value = reading?.value ?? null
  const scale = reading?.scaleMax ?? 100
  return (
    <View style={{ paddingBottom: space.lg }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.settingsFlow.back}
        hitSlop={10}
        onPress={() => router.back()}
        style={{ width: BACK, height: BACK, borderRadius: BACK / 2, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
        <SymbolView name="chevron.left" size={15} weight="semibold" tintColor={ON_PHOTO} />
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
        <LiveDot token={dot} />
        <Txt kind="label" style={[{ color: ON_PHOTO, opacity: 0.9, letterSpacing: 1.5 }, PHOTO_TEXT_SHADOW]}>
          {tag}
        </Txt>
      </View>
      <Txt style={[{ fontFamily: fonts.semibold, fontSize: 29, lineHeight: 36, letterSpacing: -0.7, color: ON_PHOTO }, PHOTO_TEXT_SHADOW]}>
        {degrees || !paired ? copy.field.flexionTitle : copy.field.activationTitle}
      </Txt>
      <View style={{ alignItems: 'center', marginTop: space.md, gap: space.md }}>
        {!paired || !reading ? (
          <LiveRing share={0} value="–" label={copy.tape.notPairedLabel} />
        ) : (
          <LiveRing
            share={value === null ? 0 : value / scale}
            {...(degrees && limitDeg !== null ? { tickAt: limitDeg / scale } : reading.kind === 'activation' ? { tickAt: threshold / 100 } : reading.kind === 'reach' ? { tickAt: 100 / scale } : {})}
            value={value === null ? '–' : `${Math.round(value)}`}
            unit={value === null ? '' : degrees ? '°' : '%'}
            label={LABEL[reading.kind]}
          />
        )}
        {/* The gauge is open at the bottom, so the chips sit up inside the gap as on the deck. */}
        <View style={{ flexDirection: 'row', gap: space.sm, marginTop: -CHIP_LIFT, minHeight: 26, opacity: paired ? 1 : 0 }}>
          <FieldChip label={bending ? copy.tape.contracting : copy.tape.relaxed} dot={bending ? 'live' : 'good'} />
          {degrees && limitDeg !== null ? <FieldChip label={copy.field.limit(limitDeg)} /> : null}
        </View>
      </View>
    </View>
  )
}

function LiveDot({ token }: { readonly token: ColorToken }) {
  const colors = useColors()
  return <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors[token] }} />
}

/** Reps today from the tape, today's load against usual, and the strain tile from Home. */
export function LiveTiles() {
  const tape = useTape()
  const { view } = useStore()
  const usual = Math.round(view.baselineScore)
  return (
    <View style={{ flexDirection: 'row', gap: FIELD_GAP }}>
      <Tile label={copy.field.bends} value={tape.status ? String(tape.status.repsToday) : '–'} detail={copy.field.repsNow(tape.reps.length)} />
      <Tile label={copy.field.load} value={`${view.todayLoad.score}`} detail={usual > 0 ? copy.field.loadOf(usual) : copy.field.today} />
      <StrainTile />
    </View>
  )
}
