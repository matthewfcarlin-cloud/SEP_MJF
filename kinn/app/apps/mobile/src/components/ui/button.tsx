import { Pressable } from 'react-native'
import type { PressableProps, StyleProp, ViewStyle } from 'react-native'

import { Txt } from './txt'
import { radius, space } from '@/theme/tokens'
import { useColors } from '@/theme/use-tokens'

/** ink: the primary weight in the page's own ink, for Home, where the olive card already carries the colour. */
type Variant = 'primary' | 'ink' | 'secondary' | 'ghost'

interface ButtonProps extends Omit<PressableProps, 'style'> {
  readonly label: string
  readonly variant?: Variant
  readonly style?: StyleProp<ViewStyle>
  /** For the one destructive label. */
  readonly labelColor?: 'warn'
}

export function Button({ label, variant = 'primary', disabled, style, labelColor, ...rest }: ButtonProps) {
  const colors = useColors()
  const bg = variant === 'primary' ? colors.accent : variant === 'ink' ? colors.text : variant === 'secondary' ? colors.surfaceRaised : 'transparent'
  const fg = variant === 'primary' ? 'onAccent' : variant === 'ink' ? 'bg' : variant === 'secondary' ? 'text' : 'textSecondary'
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      style={({ pressed }) => [
        {
          backgroundColor: bg,
          borderWidth: 1,
          borderColor: variant === 'secondary' ? colors.border : 'transparent',
          borderRadius: radius.pill,
          paddingVertical: 13,
          paddingHorizontal: space.lg,
          alignItems: 'center',
          opacity: disabled ? 0.4 : pressed ? 0.75 : 1,
        },
        style,
      ]}
      {...rest}>
      <Txt kind="bodyStrong" color={labelColor ?? fg}>
        {label}
      </Txt>
    </Pressable>
  )
}
