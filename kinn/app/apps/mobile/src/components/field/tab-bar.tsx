import type { MaterialTopTabBarProps } from 'expo-router/js-top-tabs'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg'

import { tapFeedback } from '@/haptics'
import { useColors } from '@/theme/use-tokens'

type IconProps = { readonly color: string }
const ICON = 20
const stroke = { strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const

function SunIcon({ color }: IconProps) {
  const rays = [0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
    const a = (deg * Math.PI) / 180
    return <Line key={deg} x1={12 + 7.5 * Math.cos(a)} y1={12 + 7.5 * Math.sin(a)} x2={12 + 10 * Math.cos(a)} y2={12 + 10 * Math.sin(a)} stroke={color} {...stroke} />
  })
  return (
    <Svg width={ICON} height={ICON} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={4} stroke={color} {...stroke} />
      {rays}
    </Svg>
  )
}

function ListIcon({ color }: IconProps) {
  return (
    <Svg width={ICON} height={ICON} viewBox="0 0 24 24">
      {[6, 12, 18].map((y) => (
        <Line key={y} x1={8} y1={y} x2={20} y2={y} stroke={color} {...stroke} />
      ))}
      {[6, 12, 18].map((y) => (
        <Circle key={y} cx={4} cy={y} r={1.1} fill={color} />
      ))}
    </Svg>
  )
}

function SparkIcon({ color }: IconProps) {
  return (
    <Svg width={ICON} height={ICON} viewBox="0 0 24 24">
      <Path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" stroke={color} {...stroke} />
    </Svg>
  )
}

function TrendIcon({ color }: IconProps) {
  return (
    <Svg width={ICON} height={ICON} viewBox="0 0 24 24">
      <Polyline points="4,18 9,12 13,15 20,6" stroke={color} {...stroke} />
    </Svg>
  )
}

function DocIcon({ color }: IconProps) {
  return (
    <Svg width={ICON} height={ICON} viewBox="0 0 24 24">
      <Rect x={6} y={3} width={12} height={18} rx={2} stroke={color} {...stroke} />
      <Line x1={9.5} y1={11} x2={14.5} y2={11} stroke={color} {...stroke} />
      <Line x1={9.5} y1={15} x2={14.5} y2={15} stroke={color} {...stroke} />
    </Svg>
  )
}

/** Tab route name to its icon. Routes not listed here get no button. */
export const TAB_ICONS: Readonly<Record<string, (p: IconProps) => React.JSX.Element>> = {
  index: SunIcon,
  log: ListIcon,
  insights: SparkIcon,
  progress: TrendIcon,
  report: DocIcon,
}

const BAR_PAD = 6
const ITEM = 46
/** Gap between the pill and the home bar. */
const BAR_GAP = 8
const BAR_BG = 'rgba(251,250,247,0.96)'

type TabBarProps = Pick<MaterialTopTabBarProps, 'state' | 'descriptors' | 'emitter' | 'navigateToTab'>

/**
 * The floating pill. Every tab is the same round button, so nothing jumps when you change tab:
 * the current one only gets a soft fill and dark ink. It floats over the page, so tab screens
 * pad their bottom by bottomTabInset.
 */
export function FieldTabBar({ state, descriptors, emitter, navigateToTab }: TabBarProps) {
  const insets = useSafeAreaInsets()
  const colors = useColors()
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: Math.max(insets.bottom - 6, 0) + BAR_GAP, alignItems: 'center' }}>
      <View
        accessibilityRole="tablist"
        style={{ flexDirection: 'row', gap: 6, padding: BAR_PAD, borderRadius: ITEM, backgroundColor: BAR_BG, boxShadow: '0 14px 34px -14px rgba(30,30,20,0.4), 0 0 0 1px rgba(0,0,0,0.04)' }}>
        {state.routes.map((route, i) => {
          const Icon = TAB_ICONS[route.name]
          if (!Icon) return null
          const focused = state.index === i
          const label = descriptors[route.key]?.options.title ?? route.name
          const onPress = () => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
            if (focused || event.defaultPrevented) return
            tapFeedback()
            navigateToTab(route.key)
          }
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: focused }}
              onPress={onPress}
              style={({ pressed }) => ({
                width: ITEM,
                height: ITEM,
                borderRadius: ITEM / 2,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: focused ? colors.surfaceRaised : 'transparent',
                opacity: pressed && !focused ? 0.6 : 1,
              })}>
              <Icon color={focused ? colors.text : colors.textMuted} />
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}
