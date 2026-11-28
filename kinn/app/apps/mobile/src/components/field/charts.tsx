import Svg, { Circle, Polyline, Rect } from 'react-native-svg'

import { useColors } from '@/theme/use-tokens'

/** All tile charts share one strip: the deck's 92 × 24, stretched to the tile. */
const W = 92
const H = 24
const BAR_Y = 10
const BAR_H = 5
const MARKER_R = 5

/** Bends per day, oldest first; today in the live colour. */
export function DayBars({ values }: { readonly values: readonly number[] }) {
  const colors = useColors()
  const max = Math.max(1, ...values)
  const step = W / values.length
  const barW = Math.max(3, step * 0.55)
  return (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {values.map((v, i) => {
        const h = v > 0 ? Math.max(2, (v / max) * (H - 2)) : 2
        const last = i === values.length - 1
        return <Rect key={i} x={i * step} y={H - h} width={barW} height={h} rx={1.5} fill={last ? colors.live : v > 0 ? colors.accent : colors.track} />
      })}
    </Svg>
  )
}

/** A thin line through recent measurements. */
export function Sparkline({ values }: { readonly values: readonly number[] }) {
  const colors = useColors()
  if (values.length < 2) return null
  const min = Math.min(...values)
  const span = Math.max(1, Math.max(...values) - min)
  const points = values.map((v, i) => `${(i / (values.length - 1)) * (W - 4) + 2},${H - 3 - ((v - min) / span) * (H - 6)}`).join(' ')
  const [lx, ly] = points.split(' ').pop()!.split(',').map(Number)
  return (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Polyline points={points} fill="none" stroke={colors.accent} strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" />
      <Circle cx={lx} cy={ly} r={2.6} fill={colors.live} />
    </Svg>
  )
}

/** A filled share of a track: active minutes against the busiest day, or pain out of ten. */
export function Meter({ share, color }: { readonly share: number; readonly color?: string }) {
  const colors = useColors()
  const fill = Math.max(0, Math.min(1, share)) * W
  return (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Rect x={0} y={BAR_Y} width={W} height={BAR_H} rx={BAR_H / 2} fill={colors.track} />
      {fill > 0 ? <Rect x={0} y={BAR_Y} width={Math.max(BAR_H, fill)} height={BAR_H} rx={BAR_H / 2} fill={color ?? colors.accent} /> : null}
    </Svg>
  )
}

/**
 * Load against the person's line: light, usual, over the line. The scale runs to a third past the
 * line so the marker has room on both sides of it.
 */
export function LineGauge({ score, line }: { readonly score: number; readonly line: number }) {
  const colors = useColors()
  const max = Math.max(1, line * 1.35)
  const lineX = (line / max) * W
  const lightX = W * 0.3
  const x = Math.max(MARKER_R, Math.min(W - MARKER_R, (score / max) * W))
  return (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Rect x={0} y={BAR_Y} width={lightX - 2} height={BAR_H} rx={BAR_H / 2} fill={colors.caution} opacity={0.35} />
      <Rect x={lightX} y={BAR_Y} width={lineX - lightX - 2} height={BAR_H} fill={colors.good} opacity={0.45} />
      <Rect x={lineX} y={BAR_Y} width={W - lineX} height={BAR_H} rx={BAR_H / 2} fill={colors.warn} opacity={0.35} />
      <Circle cx={x} cy={BAR_Y + BAR_H / 2} r={MARKER_R} fill={colors.surface} stroke={colors.accent} strokeWidth={2} />
    </Svg>
  )
}
