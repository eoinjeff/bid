import { Pressable, ScrollView, Text, View } from 'react-native'
import { router } from 'expo-router'
import { usePod } from '../../hooks/usePod.js'
import { useConsent } from '../../hooks/useConsent.js'
import { AuditEntry } from '../../components/AuditEntry.js'

export default function DashboardScreen() {
  const { pod } = usePod()
  const { log } = useConsent()

  const usedKB = pod ? 12 : 0 // TODO: replace with a real storage-usage endpoint on pod-service
  const quotaKB = (pod?.storageQuotaMB ?? 5) * 1024

  return (
    <ScrollView className="flex-1 bg-white px-5 pt-4">
      <View className="rounded-lg bg-[#0D2240] p-5">
        <Text className="text-sm text-slate-300">Your Data Pod</Text>
        <Text className="mt-1 text-2xl font-bold text-white">
          {usedKB}KB <Text className="text-base font-normal text-slate-300">/ {quotaKB}KB</Text>
        </Text>
      </View>

      <Text className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wide text-slate-500">Recent activity</Text>
      <View className="rounded-lg border border-slate-100">
        {log.slice(0, 5).map((event) => (
          <AuditEntry key={event.id} event={event} />
        ))}
        {log.length === 0 && <Text className="p-4 text-sm text-slate-400">No activity yet.</Text>}
      </View>

      <Pressable onPress={() => router.push('/(tabs)/quotes')} className="mt-6 rounded-md bg-[#0D7377] py-4">
        <Text className="text-center text-base font-semibold text-white">Get Motor Insurance Quotes</Text>
      </Pressable>

      <Pressable
        onPress={() => router.push('/(tabs)/data-locker')}
        className="mb-8 mt-3 rounded-md border border-slate-300 py-4"
      >
        <Text className="text-center text-base font-semibold text-[#0D2240]">Manage Your Data</Text>
      </Pressable>
    </ScrollView>
  )
}
