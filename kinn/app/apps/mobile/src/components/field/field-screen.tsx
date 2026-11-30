import { useIsFocused } from 'expo-router'
import { Image } from 'expo-image'
import { StatusBar } from 'expo-status-bar'
import { SymbolView } from 'expo-symbols'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { ActivityIndicator, View } from 'react-native'
import Animated, { interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'

import { SampleBanner } from '@/components/ui/sample-banner'
import { tapFeedback } from '@/haptics'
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
/** How far to pull past the top before letting go refreshes. */
const PULL_TO_REFRESH = 80
/** Keep the spinner up at least this long, so a quick refresh still reads as one. */
const MIN_SPIN_MS = 700
const INDICATOR = 28

export type FieldWash = keyof typeof WASH

const pct = (at: number): string => `${Math.round(at * 100)}%`

/** Ink at the top easing off, then the page colour fading in, as one CSS gradient. */
function washGradient(w: (typeof WASH)[FieldWash], page: string): string {
  return `linear-gradient(180deg, ${INK}${w.top}) 0%, ${INK}${w.mid}) ${pct(w.midAt)}, ${page}00 ${pct(w.clearAt)}, ${page} ${pct(w.pageAt)})`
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
  /** Pull down past the top to run this; the spinner shows until it settles. */
  readonly onRefresh?: () => Promise<void>
}

/**
 * Direction A · Field: a graded photo header with white type, then cards on the bone page.
 * Pulling down stretches the photo up into the gap instead of showing the page behind it.
 */
export function FieldScreen({ header, children, photoHeight, wash = 'home', inTabs = true, onRefresh }: FieldScreenProps) {
  const insets = useSafeAreaInsets()
  const colors = useColors()
  // White clock and battery on the photo, only while this screen is in front: the last mounted
  // StatusBar wins, so dropping it on blur hands the bar back to the screen underneath.
  const focused = useIsFocused()
  const [refreshing, setRefreshing] = useState(false)
  const scrollY = useSharedValue(0)
  const base = insets.top + photoHeight
  const w = WASH[wash]

  const refresh = async () => {
    if (!onRefresh || refreshing) return
    tapFeedback()
    setRefreshing(true)
    try {
      await Promise.all([onRefresh(), new Promise((r) => setTimeout(r, MIN_SPIN_MS))])
    } catch (error) {
      console.warn('RECO: refresh did not finish.', error)
    } finally {
      setRefreshing(false)
    }
  }

  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.set(e.contentOffset.y)
    },
    onEndDrag: (e) => {
      if (onRefresh && e.contentOffset.y < -PULL_TO_REFRESH) scheduleOnRN(refresh)
    },
  })

  // Past the top, the photo grows upward by exactly the overscroll, so its top edge stays pinned.
  const photoStyle = useAnimatedStyle(() => {
    const over = Math.min(scrollY.get(), 0)
    return { height: base - over, transform: [{ translateY: over }] }
  })
  const pullStyle = useAnimatedStyle(() => {
    const pulled = -Math.min(scrollY.get(), 0)
    return {
      opacity: interpolate(pulled, [12, PULL_TO_REFRESH * 0.7], [0, 1], 'clamp'),
      transform: [{ rotate: pulled > PULL_TO_REFRESH ? '180deg' : '0deg' }],
    }
  })

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {focused ? <StatusBar style="light" /> : null}
      <Animated.ScrollView
        style={{ flex: 1 }}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: insets.bottom + (inTabs ? bottomTabInset : 0) + space.md, alignItems: 'center' }}
        keyboardShouldPersistTaps="handled">
        <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, right: 0 }, photoStyle]}>
          <Image source={HEADER_PHOTO} contentFit="cover" contentPosition="top" blurRadius={PHOTO_BLUR} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundImage: washGradient(w, colors.bg) }} />
        </Animated.View>
        <View style={{ width: '100%', maxWidth: maxContentWidth, paddingTop: insets.top + space.md, paddingHorizontal: space.lg }}>{header}</View>
        <View style={{ width: '100%', maxWidth: maxContentWidth, paddingHorizontal: space.md, gap: FIELD_GAP }}>
          {children}
          {/* Under the cards, so the photo runs straight into the tiles as on the deck. */}
          {inTabs ? <SampleBanner /> : null}
        </View>
      </Animated.ScrollView>
      {onRefresh ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: insets.top + 4, left: 0, right: 0, height: INDICATOR, alignItems: 'center', justifyContent: 'center' }}>
          {refreshing ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Animated.View style={pullStyle}>
              <SymbolView name="arrow.down" size={18} weight="semibold" tintColor="#FFFFFF" />
            </Animated.View>
          )}
        </View>
      ) : null}
    </View>
  )
}

/** Space between Field cards, tighter than the rest of the app as on the deck. */
export const FIELD_GAP = 10
