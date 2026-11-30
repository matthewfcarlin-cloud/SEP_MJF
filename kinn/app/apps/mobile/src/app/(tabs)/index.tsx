import { router } from 'expo-router'
import { Platform, Pressable } from 'react-native'

import { FieldScreen } from '@/components/field/field-screen'
import { AdviceCard, HomeHeader, HomeTiles, PlanRow } from '@/components/field/home'
import { TapeLiveCard } from '@/components/tape/live-card'
import { useMorningReveal } from '@/components/today/morning-reveal'
import { BackupCard, BendAlertCard, QuietCard } from '@/components/today/notices'
import { RedFlagCard } from '@/components/today/red-flag'
import { WarningCard } from '@/components/today/warning-card'
import { Button } from '@/components/ui/button'
import { Txt } from '@/components/ui/txt'
import { copy } from '@/copy'
import { successFeedback, tapFeedback } from '@/haptics'
import { useStore } from '@/store/provider'
import { radius, space } from '@/theme/tokens'
import { useColors } from '@/theme/use-tokens'

/** Photo height under the status bar: the greeting, the ring and its chips, fading out behind the tiles. */
const HOME_PHOTO = 400
/** On a red-flag day there is no ring, so the photo stops short. */
const RED_FLAG_PHOTO = 200

/** One tap saves the time first; the detail sheet that follows is all optional. */
function PainButton() {
  const { pressPain } = useStore()
  const colors = useColors()
  const press = () => {
    const id = pressPain()
    successFeedback()
    router.push({ pathname: '/pain', params: { id, fresh: '1' } })
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={copy.today.painButtonHint}
      onPress={press}
      style={({ pressed }) => ({ borderRadius: radius.pill, paddingVertical: space.md, alignItems: 'center', borderWidth: 1, borderColor: colors.warn, opacity: pressed ? 0.7 : 1 })}>
      <Txt kind="bodyStrong" style={{ fontSize: 17 }}>
        {copy.today.painButton}
      </Txt>
    </Pressable>
  )
}

/** The one next step, if there is one: check in first, then last night's pain. */
function NextStep() {
  const { view } = useStore()
  if (!view.checkInDone) return <Button label={copy.simple.checkIn} variant="ink" onPress={() => router.push('/checkin')} />
  if (view.pendingSettle[0]) return <Button label={copy.simple.settle} variant="secondary" onPress={() => router.push('/settle')} />
  return null
}

/**
 * Before there is a score, Today is mostly empty. One quiet button shows the whole app filled in
 * with the sample athlete; the banner on every tab brings the person straight back to their own data.
 */
function SampleButton() {
  const { mode, view, setMode } = useStore()
  const hasScore = !view.firstDay && view.meter.kind !== 'building'
  if (Platform.OS === 'web' || mode !== 'real' || hasScore) return null
  return (
    <Button
      label={copy.simple.seeSample}
      variant="ghost"
      onPress={() => {
        tapFeedback()
        setMode('sample')
      }}
    />
  )
}

/**
 * Today in the Field look from the pitch deck: the graded photo with the white score ring, three
 * tiles, RECO's read in the olive card and today's plan. Notices only show when they apply.
 */
export default function TodayScreen() {
  const { view, today, refresh } = useStore()
  // Only a scored day has a reveal; on day 1 and red-flag days things come in as usual.
  const revealing = useMorningReveal(today, !view.firstDay && !view.redFlag)
  if (view.redFlag) {
    return (
      <FieldScreen photoHeight={RED_FLAG_PHOTO} onRefresh={refresh} header={<HomeHeader reveal={false} showRing={false} />}>
        <RedFlagCard log={view.redFlag} />
        <PainButton />
      </FieldScreen>
    )
  }
  return (
    <FieldScreen photoHeight={HOME_PHOTO} onRefresh={refresh} header={<HomeHeader reveal={revealing} showRing />}>
      <QuietCard />
      <HomeTiles />
      <AdviceCard />
      <NextStep />
      <PlanRow />
      <WarningCard index={1} />
      <BendAlertCard />
      {Platform.OS === 'web' ? <TapeLiveCard index={1} /> : null}
      <PainButton />
      <SampleButton />
      <BackupCard />
    </FieldScreen>
  )
}
