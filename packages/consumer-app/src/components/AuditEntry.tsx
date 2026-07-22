import { Text, View } from 'react-native'
import type { ConsentEvent } from '@datavault/shared'

const ICONS: Record<ConsentEvent['type'], string> = {
  grant: '🔒',
  access: '👁',
  revoke: '✕',
  expiry: '⏱',
}

const LABELS: Record<ConsentEvent['type'], string> = {
  grant: 'Access granted',
  access: 'Data accessed',
  revoke: 'Access revoked',
  expiry: 'Access expired',
}

export function AuditEntry({ event }: { event: ConsentEvent }) {
  const timestamp = new Date(event.timestamp)

  return (
    <View className="flex-row items-start gap-3 border-b border-slate-100 py-3">
      <Text className="w-5 text-base">{ICONS[event.type]}</Text>
      <View className="flex-1">
        <Text className="text-sm font-medium text-[#0D2240]">{LABELS[event.type]}</Text>
        <Text className="text-xs text-slate-500">
          {event.actor} · {event.fields.join(', ')}
        </Text>
      </View>
      <Text className="text-xs text-slate-400">{timestamp.toLocaleString()}</Text>
    </View>
  )
}
