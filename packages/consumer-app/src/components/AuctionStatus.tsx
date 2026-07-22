import { ActivityIndicator, Text, View } from 'react-native'
import type { AuctionStatus as AuctionStatusType } from '@datavault/shared'

const STATUS_LABEL: Record<AuctionStatusType, string> = {
  pending: 'Preparing your request',
  open: 'Insurers are bidding',
  closing: 'Finalising bids',
  closed: 'Quotes ready',
  cancelled: 'No quotes received',
}

interface AuctionStatusProps {
  status: AuctionStatusType
  bidsReceived: number
}

export function AuctionStatus({ status, bidsReceived }: AuctionStatusProps) {
  const inProgress = status === 'pending' || status === 'open' || status === 'closing'

  return (
    <View className="flex-row items-center gap-3 rounded-lg bg-[#0D2240] px-4 py-3">
      {inProgress && <ActivityIndicator color="#0D7377" />}
      <View className="flex-1">
        <Text className="text-sm font-semibold text-white">{STATUS_LABEL[status]}</Text>
        <Text className="text-xs text-slate-300">{bidsReceived} bid{bidsReceived === 1 ? '' : 's'} received</Text>
      </View>
    </View>
  )
}
