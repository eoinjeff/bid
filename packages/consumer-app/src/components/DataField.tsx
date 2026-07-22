import { Text, TextInput, View } from 'react-native'

interface DataFieldProps {
  label: string
  value: string
  editable?: boolean
  onChangeText?: (text: string) => void
  /** Grey "self-attested" pill — no eIDAS verification exists yet. */
  showAttestationBadge?: boolean
}

/**
 * A single labelled data row used throughout the data locker.
 *
 * TODO: eIDAS — once wallet-verified claims are available, add a second
 * badge state ("verified", green) and only fall back to "self-attested"
 * (grey) for fields the user entered manually.
 */
export function DataField({ label, value, editable = false, onChangeText, showAttestationBadge = true }: DataFieldProps) {
  return (
    <View className="flex-row items-center justify-between border-b border-slate-100 py-3">
      <View className="flex-1">
        <Text className="text-xs uppercase tracking-wide text-slate-500">{label}</Text>
        {editable ? (
          <TextInput
            value={value}
            onChangeText={onChangeText}
            className="mt-1 text-base text-[#0D2240]"
            placeholderTextColor="#94A3B8"
          />
        ) : (
          <Text className="mt-1 text-base text-[#0D2240]">{value || '—'}</Text>
        )}
      </View>
      {showAttestationBadge && (
        <View className="ml-3 rounded-full bg-slate-100 px-2 py-1">
          <Text className="text-[10px] font-medium text-slate-500">Self-attested</Text>
        </View>
      )}
    </View>
  )
}
