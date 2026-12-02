/**
 * A side view of a leg stretched out, thigh flat and shin hinging down at the knee, with the tape
 * marked across the front of the knee. Shows an angle as it is (a live reading) or plays a slow
 * demonstration bend for instructions. Decorative to screen readers: the text says what to do.
 */
import { useEffect } from 'react'
import Animated, { Easing, useAnimatedProps, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated'
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg'

import { useColors } from '@/theme/use-tokens'

const AnimatedLine = Animated.createAnimatedComponent(Line)
const AnimatedCircle = Animated.createAnimatedComponent(Circle)
const AnimatedPath = Animated.createAnimatedComponent(Path)

const W = 240
const H = 150
const FOOT = 16
const HIP = { x: 28, y: 52 } as const
const KNEE = { x: 128, y: 52 } as const
const SHIN = 92
const ARC_R = 26
const LIMB = 16
/** The demonstration bend: up to this, and back, slowly. */
const DEMO_DEG = 45
const DEMO_MS = 1600
const DEMO_HOLD_MS = 700

const rad = (deg: number): number => (deg * Math.PI) / 180

/** Where the ankle is for a knee flexion angle, in a worklet-safe function. */
function ankle(deg: number): { x: number; y: number } {
  'worklet'
  const a = (deg * Math.PI) / 180
  return { x: KNEE.x + SHIN * Math.cos(a), y: KNEE.y + SHIN * Math.sin(a) }
}

function arcPath(deg: number): string {
  'worklet'
  const a = (Math.max(0, Math.min(170, deg)) * Math.PI) / 180
  const ex = KNEE.x + ARC_R * Math.cos(a)
  const ey = KNEE.y + ARC_R * Math.sin(a)
  return `M${KNEE.x + ARC_R} ${KNEE.y} A${ARC_R} ${ARC_R} 0 0 1 ${ex} ${ey}`
}

interface KneeFigureProps {
  /** Show this knee flexion. Ignored when demo is set. */
  readonly angleDeg?: number | null
  /** Play the slow demonstration bend instead. */
  readonly demo?: boolean
}

export function KneeFigure({ angleDeg = 0, demo = false }: KneeFigureProps) {
  const colors = useColors()
  const reduceMotion = useReducedMotion()
  const animate = demo && !reduceMotion
  const deg = useSharedValue(demo ? 0 : (angleDeg ?? 0))

  useEffect(() => {
    if (animate) {
      const ease = Easing.inOut(Easing.cubic)
      deg.set(withRepeat(withSequence(withTiming(DEMO_DEG, { duration: DEMO_MS, easing: ease }), withDelay(DEMO_HOLD_MS, withTiming(0, { duration: DEMO_MS, easing: ease })), withDelay(DEMO_HOLD_MS, withTiming(0, { duration: 1 }))), -1))
      return
    }
    // Reduced motion shows the demo bend held still; a live angle moves gently to each new value.
    deg.set(withTiming(demo ? DEMO_DEG : Math.max(0, angleDeg ?? 0), { duration: 160 }))
  }, [animate, demo, angleDeg, deg])

  const shin = useAnimatedProps(() => {
    const a = ankle(deg.get())
    return { x2: a.x, y2: a.y }
  })
  const foot = useAnimatedProps(() => {
    const a = ankle(deg.get())
    return { cx: a.x, cy: a.y }
  })
  const arc = useAnimatedProps(() => ({ d: arcPath(deg.get()), strokeOpacity: deg.get() > 2 ? 1 : 0 }))
  // The foot points up off the end of the shin, so the drawing reads as a leg, not a bar.
  const footLine = useAnimatedProps(() => {
    const a = (deg.get() * Math.PI) / 180
    const k = ankle(deg.get())
    return { x1: k.x, y1: k.y, x2: k.x + FOOT * Math.sin(a), y2: k.y - FOOT * Math.cos(a) }
  })

  // The tape: a short band across the front (top) of the knee, bending with it.
  const tapeHalf = 22
  return (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Line x1={10} x2={W - 10} y1={KNEE.y + LIMB / 2 + 4} y2={KNEE.y + LIMB / 2 + 4} stroke={colors.border} strokeWidth={1} strokeDasharray="3 5" />
      <Line x1={HIP.x} y1={HIP.y} x2={KNEE.x} y2={KNEE.y} stroke={colors.textSecondary} strokeWidth={LIMB} strokeLinecap="round" />
      <AnimatedLine x1={KNEE.x} y1={KNEE.y} stroke={colors.textSecondary} strokeWidth={LIMB - 2} strokeLinecap="round" animatedProps={shin} />
      <AnimatedCircle r={LIMB / 2} fill={colors.textSecondary} animatedProps={foot} />
      <AnimatedLine stroke={colors.textSecondary} strokeWidth={LIMB - 4} strokeLinecap="round" animatedProps={footLine} />
      <Circle cx={HIP.x} cy={HIP.y} r={LIMB / 2 + 3} fill={colors.textSecondary} />
      <Circle cx={KNEE.x} cy={KNEE.y} r={LIMB / 2 + 2} fill={colors.surface} stroke={colors.textSecondary} strokeWidth={2} />
      <AnimatedPath fill="none" stroke={colors.accent} strokeWidth={2} strokeDasharray="3 3" animatedProps={arc} />
      <SvgText x={KNEE.x} y={KNEE.y - LIMB / 2 - 12} fill={colors.live} fontSize={11} fontWeight="600" textAnchor="middle">
        TAPE
      </SvgText>
      <Line x1={KNEE.x - tapeHalf} y1={KNEE.y - LIMB / 2 - 3} x2={KNEE.x + tapeHalf * Math.cos(rad(10))} y2={KNEE.y - LIMB / 2 - 3} stroke={colors.live} strokeWidth={5} strokeLinecap="round" />
    </Svg>
  )
}
