/**
 * The version line at the foot of Settings doubles as the developer-mode switch: seven taps in a
 * row turn it on (or off), with a countdown from the fourth tap. When it is on, a Developer card
 * leads to the tape accuracy test.
 */
import { router } from 'expo-router'
import { useRef, useState } from 'react'
import { Pressable } from 'react-native'

import { Card } from '@/components/ui/card'
import { ListRow } from '@/components/ui/list-row'
import { SectionLabel } from '@/components/ui/section-label'
import { Txt } from '@/components/ui/txt'
import { devCopy } from '@/copy-tape'
import { devMode } from '@/dev/dev-store'
import { successFeedback, tapFeedback } from '@/haptics'

const TAPS = 7
/** Taps further apart than this start the count again. */
const TAP_GAP_MS = 1500
const COUNTDOWN_FROM = 4

export function VersionLine({ label }: { readonly label: string }) {
  const on = devMode.useValue()
  const taps = useRef<{ n: number; at: number }>({ n: 0, at: 0 })
  const [hint, setHint] = useState<string | null>(null)

  const tap = () => {
    const now = Date.now()
    const n = now - taps.current.at > TAP_GAP_MS ? 1 : taps.current.n + 1
    taps.current = { n, at: now }
    if (n >= TAPS) {
      taps.current = { n: 0, at: 0 }
      devMode.set(!on)
      successFeedback()
      setHint(on ? devCopy.turnedOff : devCopy.turnedOn)
      return
    }
    if (n >= COUNTDOWN_FROM) {
      tapFeedback()
      setHint(devCopy.versionTapsLeft(TAPS - n))
    }
  }

  return (
    <Pressable accessibilityRole="text" onPress={tap} hitSlop={12}>
      <Txt kind="small" color="textMuted" style={{ textAlign: 'center' }}>
        {hint ? `${label} · ${hint}` : label}
      </Txt>
    </Pressable>
  )
}

export function DeveloperCard() {
  const on = devMode.useValue()
  if (!on) return null
  return (
    <Card style={{ gap: 0 }}>
      <SectionLabel spaced>{devCopy.section}</SectionLabel>
      <ListRow title={devCopy.accuracy} sub={devCopy.accuracySub} onPress={() => router.push('/dev-accuracy')} />
      <ListRow title={devCopy.turnOff} onPress={() => devMode.set(false)} />
    </Card>
  )
}
