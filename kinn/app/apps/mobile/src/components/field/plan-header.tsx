import { router } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { Pressable, View } from 'react-native'

import { FieldChip, ON_PHOTO, PHOTO_TEXT_SHADOW } from '@/components/field/parts'
import { Txt } from '@/components/ui/txt'
import { copy } from '@/copy'
import { useStore } from '@/store/provider'
import { fonts, space } from '@/theme/tokens'

const PHASES = [1, 2, 3, 4] as const
const SEGMENT_NOW = '#C6C366'
const SEGMENT_DONE = '#FFFFFF'
const SEGMENT_AHEAD = 'rgba(255,255,255,0.35)'
const BACK = 36

interface PlanHeaderProps {
  readonly from: string
  readonly done: number
  readonly planned: number
}

/** Back, who the plan is from, "Your plan" with today's count, and the phase strip. White on the photo. */
export function PlanHeader({ from, done, planned }: PlanHeaderProps) {
  const { view } = useStore()
  const { phase, phaseName } = view.plan
  const allDone = planned > 0 && done >= planned
  return (
    <View style={{ paddingBottom: space.lg }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.settingsFlow.back}
        hitSlop={10}
        onPress={() => router.back()}
        style={{ width: BACK, height: BACK, borderRadius: BACK / 2, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}>
        <SymbolView name="chevron.left" size={15} weight="semibold" tintColor={ON_PHOTO} />
      </Pressable>
      <Txt kind="label" numberOfLines={1} style={[{ color: ON_PHOTO, opacity: 0.9, letterSpacing: 1.5, marginBottom: 4 }, PHOTO_TEXT_SHADOW]}>
        {copy.field.planToday(from)}
      </Txt>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm }}>
        <Txt style={[{ fontFamily: fonts.semibold, fontSize: 29, lineHeight: 36, letterSpacing: -0.7, color: ON_PHOTO }, PHOTO_TEXT_SHADOW]}>{copy.plan.title}</Txt>
        {planned > 0 ? <FieldChip label={allDone ? copy.field.onTrack(done, planned) : copy.field.todayCount(done, planned)} dot="good" /> : null}
      </View>
      <View style={{ marginTop: 22, gap: 8 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Txt kind="label" style={[{ color: ON_PHOTO, letterSpacing: 1.5 }, PHOTO_TEXT_SHADOW]}>
            {copy.field.phaseWeek(phase, phaseName)}
          </Txt>
          <Txt kind="label" style={[{ color: ON_PHOTO, letterSpacing: 1.5 }, PHOTO_TEXT_SHADOW]}>
            {copy.field.week(view.weeksSinceInjury)}
          </Txt>
        </View>
        <View style={{ flexDirection: 'row', gap: 5 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {PHASES.map((p) => (
            <View key={p} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: p < phase ? SEGMENT_DONE : p === phase ? SEGMENT_NOW : SEGMENT_AHEAD }} />
          ))}
        </View>
      </View>
    </View>
  )
}
