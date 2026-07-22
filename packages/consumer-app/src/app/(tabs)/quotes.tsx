import { useState } from 'react'
import { Alert, ScrollView, Text, View } from 'react-native'
import { useAuction } from '../../hooks/useAuction.js'
import { useConsent } from '../../hooks/useConsent.js'
import { AuctionStatus } from '../../components/AuctionStatus.js'
import { QuoteCard } from '../../components/QuoteCard.js'

export default function QuotesScreen() {
  const { grants } = useConsent()
  const { auctionId, result, start, select } = useAuction()
  const [starting, setStarting] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  async function handleStart() {
    const exchangeGrant = grants.find((g) => g.grantedTo.includes('exchange.datavault.ie'))
    if (!exchangeGrant) {
      Alert.alert('Grant access first', 'Grant DataVault Exchange access to your insurance data from the Consent tab before requesting quotes.')
      return
    }
    setStarting(true)
    try {
      await start(exchangeGrant.id, exchangeGrant.grantedFields, 'comprehensive')
    } catch {
      Alert.alert('Could not start auction', 'Please try again shortly.')
    } finally {
      setStarting(false)
    }
  }

  function handleSelect(winnerId: string) {
    const bid = result?.rankedBids.find((b) => b.insurerAgentId === winnerId)
    Alert.alert(
      'Confirm quote selection',
      `Your vehicle and driver details will be shared with ${winnerId} to issue this policy. Proceed?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: async () => {
            await select(winnerId)
            setSelectedId(winnerId)
          },
        },
      ],
    )
    void bid
  }

  return (
    <ScrollView className="flex-1 bg-white px-5 pt-4">
      {!auctionId && (
        <View className="items-center rounded-lg border border-dashed border-slate-300 p-8">
          <Text className="mb-4 text-center text-sm text-slate-500">
            Request live quotes from every registered insurer in a single, anonymised auction.
          </Text>
          <Text
            onPress={handleStart}
            className="rounded-md bg-[#0D7377] px-6 py-3 text-sm font-semibold text-white"
          >
            {starting ? 'Starting…' : 'Request quotes'}
          </Text>
        </View>
      )}

      {auctionId && result && (
        <>
          <AuctionStatus status={result.status} bidsReceived={result.bidsReceived} />

          {selectedId && (
            <View className="mt-4 rounded-lg bg-[#0D7377]/10 p-4">
              <Text className="text-sm font-semibold text-[#0D7377]">Quote selected</Text>
              <Text className="mt-1 text-xs text-slate-500">Policy reference: {auctionId.slice(0, 8).toUpperCase()}</Text>
            </View>
          )}

          {!selectedId && result.status === 'closed' && (
            <View className="mt-4">
              {result.rankedBids.map((bid) => (
                <QuoteCard key={bid.id} bid={bid} insurerName={bid.insurerAgentId} onSelect={handleSelect} />
              ))}
              {result.rankedBids.length === 0 && (
                <Text className="mt-4 text-center text-sm text-slate-400">No quotes were received for this request.</Text>
              )}
            </View>
          )}
        </>
      )}
    </ScrollView>
  )
}
