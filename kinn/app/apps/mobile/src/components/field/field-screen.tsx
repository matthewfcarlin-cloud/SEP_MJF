import { useIsFocused } from 'expo-router'
import { Image } from 'expo-image'
import { StatusBar } from 'expo-status-bar'
import type { ReactNode } from 'react'
import { ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { SampleBanner } from '@/components/ui/sample-banner'
import { bottomTabInset, maxContentWidth, space } from '@/theme/tokens'
import { useColors } from '@/theme/use-tokens'

const HEADER_PHOTO = require('../../../assets/images/field-header.jpg')
/** The deck's "darker wash": ink over the photo, easing off, then fading into the page. */
const INK = 'rgba(20,22,18,'
const WASH = {
  home: { top: 0.62, mid: 0.52, midAt: 0.55, clearAt: 0.82, pageAt: 1 },
  plan: { top: 0.62, mid: 0.52, midAt: 0.47, clearAt: 0.74, pageAt: 0.92 },
} as const
const PHOTO_BLUR = 2

export type FieldWash = keyof typeof WASH

const pct = (at: number): string => `${Math.round(at * 100)}%`

/** Ink at the top easing off, then the page colour fading in, as one CSS gradient. */
function washGradient(w: (typeof WASH)[FieldWash], page: string): string {
  return `linear-gradient(180deg, ${INK}${w.top}) 0%, ${INK}${w.mid}) ${pct(w.midAt)}, ${page}00 ${pct(w.clearAt)}, ${page} ${pct(w.pageAt)})`
}

/** The graded photo across the top of a Field screen. Decorative; scrolls with the page. */
function FieldPhoto({ height, wash }: { readonly height: number; readonly wash: FieldWash }) {
  const colors = useColors()
  const w = WASH[wash]
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height }}>
      <Image source={HEADER_PHOTO} contentFit="cover" contentPosition="top" blurRadius={PHOTO_BLUR} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundImage: washGradient(w, colors.bg) }} />
    </View>
  )
}

interface FieldScreenProps {
  /** White text on the photo: greeting, ring, chips. */
  readonly header: ReactNode
  /** Cards on the page, starting where the photo fades out. */
  readonly children: ReactNode
  /** Photo height below the status bar. */
  readonly photoHeight: number
  readonly wash?: FieldWash
  /** In the tab bar: leave room for the floating pill. */
  readonly inTabs?: boolean
}

/** Direction A · Field: a graded photo header with white type, then cards on the bone page. */
export function FieldScreen({ header, children, photoHeight, wash = 'home', inTabs = true }: FieldScreenProps) {
  const insets = useSafeAreaInsets()
  const colors = useColors()
  // White clock and battery on the photo, only while this screen is in front: the last mounted
  // StatusBar wins, so dropping it on blur hands the bar back to the screen underneath.
  const focused = useIsFocused()
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {focused ? <StatusBar style="light" /> : null}
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: insets.bottom + (inTabs ? bottomTabInset : 0) + space.xl, alignItems: 'center' }}
        keyboardShouldPersistTaps="handled">
        <FieldPhoto height={insets.top + photoHeight} wash={wash} />
        <View style={{ width: '100%', maxWidth: maxContentWidth, paddingTop: insets.top + space.md, paddingHorizontal: space.lg }}>{header}</View>
        <View style={{ width: '100%', maxWidth: maxContentWidth, paddingHorizontal: space.md, gap: FIELD_GAP }}>
          {children}
          {/* Under the cards, so the photo runs straight into the tiles as on the deck. */}
          {inTabs ? <SampleBanner /> : null}
        </View>
      </ScrollView>
    </View>
  )
}

/** Space between Field cards, tighter than the rest of the app as on the deck. */
export const FIELD_GAP = 10
