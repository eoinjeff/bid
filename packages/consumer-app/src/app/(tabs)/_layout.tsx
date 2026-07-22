import { Tabs } from 'expo-router'
import { Text } from 'react-native'

/**
 * Not explicitly listed in the original file tree, but required for
 * Expo Router to render `(tabs)` as an actual tab bar rather than a plain
 * stack — the four screens beneath it (dashboard, data-locker, consent,
 * quotes) are meaningless as separate tabs without this.
 */
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: '#0D2240' },
        headerTintColor: '#FFFFFF',
        tabBarActiveTintColor: '#0D7377',
        tabBarInactiveTintColor: '#94A3B8',
        tabBarStyle: { borderTopColor: '#E2E8F0' },
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{ title: 'Dashboard', tabBarIcon: ({ color }) => <Text style={{ color }}>⌂</Text> }}
      />
      <Tabs.Screen
        name="data-locker"
        options={{ title: 'Data Locker', tabBarIcon: ({ color }) => <Text style={{ color }}>🔐</Text> }}
      />
      <Tabs.Screen
        name="consent"
        options={{ title: 'Consent', tabBarIcon: ({ color }) => <Text style={{ color }}>✓</Text> }}
      />
      <Tabs.Screen
        name="quotes"
        options={{ title: 'Quotes', tabBarIcon: ({ color }) => <Text style={{ color }}>€</Text> }}
      />
    </Tabs>
  )
}
