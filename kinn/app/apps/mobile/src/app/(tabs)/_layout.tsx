import { Redirect, Tabs } from 'expo-router'

import { FieldTabBar } from '@/components/field/tab-bar'
import { copy } from '@/copy'
import { useStore } from '@/store/provider'
import { useColors } from '@/theme/use-tokens'

/**
 * The Field tab bar from the pitch deck: a floating pill with the active tab in olive. Same on
 * iOS and the web build, so it replaces the native tab bar and the web-only layout.
 */
export default function TabsLayout() {
  const { ready, state } = useStore()
  const colors = useColors()
  if (!ready) return null
  if (!state.onboarded) return <Redirect href="/onboarding" />

  return (
    <Tabs tabBar={(props) => <FieldTabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}>
      <Tabs.Screen name="index" options={{ title: copy.tabs.today }} />
      <Tabs.Screen name="log" options={{ title: copy.tabs.log }} />
      <Tabs.Screen name="insights" options={{ title: copy.tabs.insights }} />
      <Tabs.Screen name="progress" options={{ title: copy.tabs.progress }} />
      <Tabs.Screen name="report" options={{ title: copy.tabs.report }} />
    </Tabs>
  )
}
