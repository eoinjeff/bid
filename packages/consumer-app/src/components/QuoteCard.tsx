import { Pressable, Text, View } from 'react-native'
import type { Bid } from '@datavault/shared'

interface QuoteCardProps {
  bid: Bid
  insurerName: string
  onSelect: (insurerAgentId: string) => void
}

export function QuoteCard({ bid, insurerName, onSelect }: QuoteCardProps) {
  return (
    <View className="mb-3 rounded-lg border border-slate-200 bg-white p-4">
      <Text className="text-sm font-medium text-slate-500">{insurerName}</Text>
      <Text className="mt-1 text-3xl font-bold text-[#0D2240]">
        €{bid.proposedPremium.toLocaleString()}
        <Text className="text-base font-normal text-slate-500"> / yr</Text>
      </Text>

      <View className="mt-3 flex-row gap-4">
        <View>
          <Text className="text-xs uppercase text-slate-400">Cover</Text>
          <Text className="text-sm text-[#0D2240]">{bid.coverType.replace(/_/g, ' ')}</Text>
        </View>
        <View>
          <Text className="text-xs uppercase text-slate-400">Excess</Text>
          <Text className="text-sm text-[#0D2240]">€{bid.excess}</Text>
        </View>
      </View>

      <Pressable onPress={() => onSelect(bid.insurerAgentId)} className="mt-4 rounded-md bg-[#0D7377] py-3">
        <Text className="text-center text-sm font-semibold text-white">Select quote</Text>
      </Pressable>
    </View>
  )
}
