import { Redirect } from 'expo-router'
import { TopTabs } from 'expo-router/js-top-tabs'

import { FieldTabBar } from '@/components/field/tab-bar'
import { copy } from '@/copy'
import { useStore } from '@/store/provider'
import { useColors } from '@/theme/use-tokens'

/**
 * The five tabs as swipeable pages: drag sideways to move to the next one, or tap the floating
 * pill. The pill sits over the pages rather than under them, as on the pitch deck.
 */
export default function TabsLayout() {
  const { ready, state } = useStore()
  const colors = useColors()
  if (!ready) return null
  if (!state.onboarded) return <Redirect href="/onboarding" />

  return (
    <TopTabs
      tabBarPosition="bottom"
      tabBar={(props) => <FieldTabBar {...props} />}
      screenOptions={{ swipeEnabled: true, animationEnabled: false, sceneStyle: { backgroundColor: colors.bg } }}
      style={{ backgroundColor: colors.bg }}>
      <TopTabs.Screen name="index" options={{ title: copy.tabs.today }} />
      <TopTabs.Screen name="log" options={{ title: copy.tabs.log }} />
      <TopTabs.Screen name="insights" options={{ title: copy.tabs.insights }} />
      <TopTabs.Screen name="progress" options={{ title: copy.tabs.progress }} />
      <TopTabs.Screen name="report" options={{ title: copy.tabs.report }} />
    </TopTabs>
  )
}
