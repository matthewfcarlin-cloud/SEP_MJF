import { router } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import * as WebBrowser from 'expo-web-browser'
import type { ReactNode } from 'react'
import { View } from 'react-native'

import { FieldScreen } from '@/components/field/field-screen'
import { FieldCard } from '@/components/field/parts'
import { PlanHeader } from '@/components/field/plan-header'
import { planFrom } from '@/components/field/plan-source'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { CheckCircle } from '@/components/ui/check'
import { ListRow } from '@/components/ui/list-row'
import { Screen } from '@/components/ui/screen'
import { SectionLabel } from '@/components/ui/section-label'
import { Txt } from '@/components/ui/txt'
import { copy } from '@/copy'
import { weekdayLetter } from '@/format'
import { FIND_PT_URL } from '@/links'
import { useStore } from '@/store/provider'
import { usePlan } from '@/store/use-plan'
import type { PlanDayModel } from '@/store/use-plan'
import { fonts, space } from '@/theme/tokens'
import { useColors } from '@/theme/use-tokens'

/** Photo height under the status bar: back, title, phase strip, fading out behind the week card. */
const PLAN_PHOTO = 250
const THUMB = 40

interface ExerciseRowProps {
  readonly title: string
  readonly sub: string
  readonly first?: boolean
  readonly right?: ReactNode
}

/** One exercise on the Field plan: a soft thumb, the name, the dose, the check. */
function ExerciseRow({ title, sub, first = false, right }: ExerciseRowProps) {
  const colors = useColors()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, paddingHorizontal: space.md, borderTopWidth: first ? 0 : 1, borderTopColor: colors.border }}>
      <View style={{ width: THUMB, height: THUMB, borderRadius: 12, backgroundColor: colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' }}>
        <SymbolView name="figure.strengthtraining.functional" size={19} tintColor={colors.textSecondary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Txt style={{ fontFamily: fonts.medium, fontSize: 15.5, lineHeight: 21 }}>{title}</Txt>
        <Txt kind="small" color="textMuted" style={{ fontSize: 12.5, lineHeight: 17 }}>
          {sub}
        </Txt>
      </View>
      {right}
    </View>
  )
}

function WeekDots({ days, today }: { readonly days: readonly PlanDayModel[]; readonly today: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      {days.map((d) => (
        <View key={d.date} style={{ alignItems: 'center', gap: 6 }}>
          <Txt kind="label" color={d.date === today ? 'text' : 'textMuted'}>
            {weekdayLetter(d.date)}
          </Txt>
          {d.rest ? <Txt color="textMuted">–</Txt> : <CheckCircle done={d.allDone} />}
        </View>
      ))}
    </View>
  )
}

function WherePhase() {
  const { view, state } = useStore()
  const phase = copy.plan.phase[view.plan.phase]
  const injury = copy.setup.injuries[state.data.profile.injury as keyof typeof copy.setup.injuries] ?? copy.setup.injuries.other
  return (
    <Screen variant="fullscreen" back={copy.settingsFlow.back} eyebrow={copy.plan.whereEyebrow(Math.floor(view.weeksSinceInjury), injury)} title={copy.plan.whereTitle}>
      <Card>
        <Txt kind="bodyStrong">{phase.title}</Txt>
        <Txt kind="small" color="textSecondary">
          {phase.body}
        </Txt>
      </Card>
      <Card>
        <Txt kind="bodyStrong">{copy.plan.noPtTitle}</Txt>
        <Txt kind="small" color="textSecondary">
          {copy.plan.noPtBody}
        </Txt>
        <Button label={copy.setup.findPt} variant="secondary" onPress={() => void WebBrowser.openBrowserAsync(FIND_PT_URL)} />
      </Card>
    </Screen>
  )
}

/** A generated plan is advice, and a red flag stops all advice. A PT's own exercises stay, since RECO only keeps count of them. */
function PlanPaused() {
  return (
    <Screen variant="fullscreen" back={copy.settingsFlow.back} title={copy.plan.title}>
      <Card>
        <Txt kind="bodyStrong">{copy.redFlag.title}</Txt>
        <Txt kind="small" color="textSecondary">
          {copy.plan.paused}
        </Txt>
      </Card>
    </Screen>
  )
}

export default function PlanScreen() {
  const { state, today, view, togglePlanMark } = useStore()
  const plan = usePlan()
  if (plan.kind === 'none') return <WherePhase />
  if (plan.kind === 'guided' && view.redFlag) return <PlanPaused />

  const eyebrow = planFrom(plan, state.data.profile.ptName)
  const exercises = state.data.exercises ?? []
  const typed = plan.kind === 'typed'
  const open = (id: string) => router.push({ pathname: '/exercise', params: { id } })

  if (plan.empty) {
    return (
      <Screen variant="fullscreen" back={copy.settingsFlow.back} eyebrow={eyebrow} title={copy.plan.title} subtitle={copy.plan.noneScreenBody}>
        <Card>
          <Txt kind="bodyStrong">{copy.plan.noneTitle}</Txt>
          <Txt kind="small" color="textSecondary">
            {copy.plan.noneScreenSub}
          </Txt>
          <Button label={copy.plan.add} onPress={() => router.push('/exercise')} />
        </Card>
      </Screen>
    )
  }

  const detailOf = (id: string, detail: string): string => {
    const days = exercises.find((e) => e.id === id)?.daysPerWeek
    return days === undefined ? detail : copy.plan.detail(detail, days)
  }

  const todayDone = plan.today.rows.filter((r) => r.done).length
  return (
    <FieldScreen inTabs={false} wash="plan" photoHeight={PLAN_PHOTO} header={<PlanHeader from={eyebrow} done={todayDone} planned={plan.today.rows.length} />}>
      <FieldCard style={{ paddingVertical: 12, paddingHorizontal: space.md, gap: space.xs }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: space.xs }}>
          <SectionLabel>{copy.plan.thisWeek}</SectionLabel>
          <Txt kind="small" color="textSecondary">{copy.plan.weekCount(plan.done, plan.planned)}</Txt>
        </View>
        <WeekDots days={plan.week} today={today} />
      </FieldCard>
      <FieldCard>
        {plan.today.rest ? <ExerciseRow first title={copy.plan.rest} sub={copy.plan.restSub} /> : null}
        {plan.today.rows.map((row, i) => (
          <ExerciseRow
            key={row.id}
            first={i === 0 && !plan.today.rest}
            title={row.name}
            sub={row.lighter ? copy.plan.lighterToday(detailOf(row.id, row.detail)) : detailOf(row.id, row.detail)}
            right={<CheckCircle done={row.done} doneColor="good" label={row.name} onPress={() => togglePlanMark(row.id)} />}
          />
        ))}
      </FieldCard>
      {plan.tomorrow && !plan.tomorrow.rest ? (
        <FieldCard style={{ paddingHorizontal: space.md, paddingTop: space.md }}>
          <SectionLabel spaced>{copy.plan.tomorrow}</SectionLabel>
          {plan.tomorrow.rows.map((row) => (
            <ListRow key={row.id} title={row.name} sub={row.detail} />
          ))}
        </FieldCard>
      ) : null}
      {typed ? (
        <FieldCard style={{ paddingHorizontal: space.md, paddingTop: space.md }}>
          <SectionLabel spaced>{copy.plan.allExercises}</SectionLabel>
          {exercises.map((e) => (
            <ListRow key={e.id} title={e.name} sub={copy.plan.detail(`${e.sets} sets of ${e.reps}`, e.daysPerWeek)} onPress={() => open(e.id)} />
          ))}
        </FieldCard>
      ) : null}
      {typed ? <Button label={copy.plan.add} variant="secondary" onPress={() => router.push('/exercise')} /> : null}
      {plan.lighterToday ? (
        <Txt kind="small" color="textSecondary">
          {copy.plan.lighterNote}
        </Txt>
      ) : null}
      <Txt kind="small" color="textSecondary">
        {plan.kind === 'pt' ? copy.plan.ptPlanNote : typed ? copy.plan.ptCanChange : copy.plan.guidedNote}
      </Txt>
      {plan.kind !== 'guided' ? null : (
        <Txt kind="small" color="textMuted">
          {copy.inDevelopment}
        </Txt>
      )}
    </FieldScreen>
  )
}
