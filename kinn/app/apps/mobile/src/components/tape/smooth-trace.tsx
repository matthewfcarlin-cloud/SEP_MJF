import Svg, { Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg'

import type { Point } from '@/tape/display'
import { useColors } from '@/theme/use-tokens'

const WIDTH = 320
/** Every nth smoothed point is enough for a smooth curve and keeps the path short. */
const STEP = 2

interface SmoothTraceProps {
  /** Already smoothed, oldest first. */
  readonly series: readonly Point[]
  readonly scaleMax: number
  readonly windowMs: number
  readonly height: number
  /** A dashed reference line: the bend limit, or 100% of the comfortable bend. */
  readonly reference?: number
}

/** Catmull–Rom through the points as cubic Béziers: a soft line with no corners at each sample. */
function curve(points: readonly (readonly [number, number])[]): string {
  if (points.length < 2) return ''
  const [first] = points
  let d = `M${first![0].toFixed(1)} ${first![1].toFixed(1)}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]!
    const p1 = points[i]!
    const p2 = points[i + 1]!
    const p3 = points[i + 2] ?? p2
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${c1[0]!.toFixed(1)} ${c1[1]!.toFixed(1)} ${c2[0]!.toFixed(1)} ${c2[1]!.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`
  }
  return d
}

/** The last ten seconds as one soft line over a faint fill. */
export function SmoothTrace({ series, scaleMax, windowMs, height, reference }: SmoothTraceProps) {
  const colors = useColors()
  const end = series[series.length - 1]?.t ?? 0
  const x = (t: number) => WIDTH - ((end - t) / windowMs) * WIDTH
  const y = (v: number) => height - (Math.max(0, Math.min(scaleMax, v)) / scaleMax) * (height - 6) - 3
  const thinned = series.filter((_, i) => i % STEP === 0 || i === series.length - 1)
  const pts = thinned.map((p) => [x(p.t), y(p.v)] as const)
  const line = curve(pts)
  const area = pts.length > 1 ? `${line} L${pts[pts.length - 1]![0].toFixed(1)} ${height} L${pts[0]![0].toFixed(1)} ${height} Z` : ''
  return (
    <Svg width="100%" height={height} viewBox={`0 0 ${WIDTH} ${height}`} preserveAspectRatio="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Defs>
        <LinearGradient id="trace-fill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.accent} stopOpacity={0.18} />
          <Stop offset="1" stopColor={colors.accent} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      {reference !== undefined ? <Line x1={0} x2={WIDTH} y1={y(reference)} y2={y(reference)} stroke={colors.textMuted} strokeWidth={1} strokeDasharray="4 4" /> : null}
      {area ? <Path d={area} fill="url(#trace-fill)" /> : null}
      {line ? <Path d={line} fill="none" stroke={colors.accent} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" /> : null}
    </Svg>
  )
}
