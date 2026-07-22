import { Pressable, Text, View } from 'react-native'
import type { ConsentGrant } from '@datavault/shared'

interface ConsentCardProps {
  grant: ConsentGrant
  granteeName: string
  onRevoke: (tokenId: string) => void
}

export function ConsentCard({ grant, granteeName, onRevoke }: ConsentCardProps) {
  const expiresAt = new Date(grant.validUntil)

  return (
    <View className="mb-3 rounded-lg border border-slate-200 bg-white p-4">
      <View className="flex-row items-center justify-between">
        <Text className="text-base font-semibold text-[#0D2240]">{granteeName}</Text>
        <Text className="text-xs text-slate-500">Expires {expiresAt.toLocaleDateString()}</Text>
      </View>

      <Text className="mt-1 text-sm text-slate-600">{grant.purpose}</Text>

      <View className="mt-3 flex-row flex-wrap gap-2">
        {grant.grantedFields.map((field) => (
          <View key={field} className="rounded-full bg-[#0D7377]/10 px-2 py-1">
            <Text className="text-xs font-medium text-[#0D7377]">{field}</Text>
          </View>
        ))}
      </View>

      <Pressable
        onPress={() => onRevoke(grant.id)}
        className="mt-4 self-start rounded-md border border-red-200 bg-red-50 px-3 py-2"
      >
        <Text className="text-sm font-medium text-red-600">Revoke access</Text>
      </Pressable>
    </View>
  )
}
