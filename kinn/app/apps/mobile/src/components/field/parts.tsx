import type { ReactNode } from 'react'
import { View } from 'react-native'
import type { ViewProps } from 'react-native'

import { Txt } from '@/components/ui/txt'
import type { ColorToken } from '@/theme/tokens'
import { fonts } from '@/theme/tokens'
import { useColors } from '@/theme/use-tokens'

/** White type on the photo header, with the deck's soft shadow so it holds on bright snow. */
export const ON_PHOTO = '#FFFFFF'
export const PHOTO_TEXT_SHADOW = { textShadowColor: 'rgba(0,0,0,0.25)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 10 } as const
const CHIP_BG = 'rgba(255,255,255,0.92)'
const CHIP_HEIGHT = 26
const DOT = 7
/** Chip ink for each dot colour, darker than the dot so the label passes on white. */
const CHIP_INK: Partial<Record<ColorToken, string>> = { good: '#3F6B3A', live: '#1C7A66', caution: '#7A5A16', warn: '#9A3F1E' }

interface FieldChipProps {
  readonly label: string
  /** A coloured dot before the label; the label takes a darker shade of it. */
  readonly dot?: ColorToken
}

/** The small white pill on the photo: "Keep going", "+3 this week", "Tracking". */
export function FieldChip({ label, dot }: FieldChipProps) {
  const colors = useColors()
  const ink = dot ? (CHIP_INK[dot] ?? colors[dot]) : '#1C1E1A'
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, height: CHIP_HEIGHT, paddingHorizontal: 10, borderRadius: CHIP_HEIGHT / 2, backgroundColor: CHIP_BG }}>
      {dot ? <View style={{ width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: colors[dot] }} /> : null}
      <Txt style={{ fontFamily: fonts.semibold, fontSize: 12.5, lineHeight: 16, color: ink }}>{label}</Txt>
    </View>
  )
}

/** A Field card: the page surface, round 22, a soft drop instead of a border. */
export function FieldCard({ style, ...rest }: ViewProps) {
  const colors = useColors()
  return (
    <View
      style={[{ backgroundColor: colors.surface, borderRadius: 22, boxShadow: '0 8px 20px -14px rgba(40,38,30,0.3)' }, style]}
      {...rest}
    />
  )
}

interface TileProps {
  readonly label: string
  readonly value: string
  /** A smaller unit after the value, as in "1h 05m" or "132°". */
  readonly valueColor?: ColorToken
  readonly small?: boolean
  readonly detail: string
  readonly chart?: ReactNode
  readonly accessibilityLabel?: string
}

/** One of the three tiles under the ring: label, number, one line, a small chart. */
export function Tile({ label, value, valueColor = 'text', small = false, detail, chart, accessibilityLabel }: TileProps) {
  return (
    <FieldCard style={{ flex: 1, padding: 12, minHeight: 112 }} accessible accessibilityLabel={accessibilityLabel ?? `${label}, ${value}, ${detail}`}>
      <Txt kind="label" color="textMuted" numberOfLines={1} style={{ fontSize: 10.5, letterSpacing: 1 }}>
        {label}
      </Txt>
      <Txt
        color={valueColor}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{ fontFamily: fonts.semibold, fontSize: small ? 19 : 26, lineHeight: small ? 26 : 32, letterSpacing: small ? -0.3 : -0.8, marginTop: small ? 6 : 2 }}>
        {value}
      </Txt>
      <Txt kind="small" color="textSecondary" numberOfLines={1} style={{ fontSize: 12, lineHeight: 16 }}>
        {detail}
      </Txt>
      {chart ? <View style={{ marginTop: 6 }}>{chart}</View> : null}
    </FieldCard>
  )
}
