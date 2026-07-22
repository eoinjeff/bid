import { useMemo, useState } from 'react'
import { Alert, ScrollView, Text, View } from 'react-native'
import type { ConsentEvent } from '@datavault/shared'
import { useConsent } from '../../hooks/useConsent.js'
import { ConsentCard } from '../../components/ConsentCard.js'
import { AuditEntry } from '../../components/AuditEntry.js'

const FILTERS = ['All', 'Grants', 'Accesses', 'Revocations'] as const
type Filter = (typeof FILTERS)[number]

function granteeName(webId: string): string {
  // TODO: resolve against a real insurer directory once one exists —
  // for now, derive a display name from the synthetic WebID convention
  // (see exchange-service/src/services/token_service.py insurer_web_id).
  const match = /\/\/insurers\.datavault\.ie\/([^/]+)\//.exec(webId)
  if (match) return match[1].replace(/-/g, ' ')
  return webId.includes('exchange.datavault.ie') ? 'DataVault Exchange' : webId
}

export default function ConsentScreen() {
  const { grants, log, revoke } = useConsent()
  const [filter, setFilter] = useState<Filter>('All')

  const filteredLog = useMemo(() => {
    const typeMap: Record<Filter, ConsentEvent['type'] | null> = {
      All: null,
      Grants: 'grant',
      Accesses: 'access',
      Revocations: 'revoke',
    }
    const type = typeMap[filter]
    return type ? log.filter((e) => e.type === type) : log
  }, [log, filter])

  function handleRevoke(tokenId: string, name: string) {
    Alert.alert(
      'Revoke access?',
      `Revoking access will cancel any in-progress auctions with ${name}. Continue?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Revoke', style: 'destructive', onPress: () => revoke(tokenId) },
      ],
    )
  }

  return (
    <ScrollView className="flex-1 bg-white px-5 pt-4">
      <Text className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Active grants</Text>
      {grants.length === 0 && <Text className="mb-4 text-sm text-slate-400">No active grants.</Text>}
      {grants.map((grant) => (
        <ConsentCard
          key={grant.id}
          grant={grant}
          granteeName={granteeName(grant.grantedTo)}
          onRevoke={(tokenId) => handleRevoke(tokenId, granteeName(grant.grantedTo))}
        />
      ))}

      <Text className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wide text-slate-500">Audit log</Text>
      <View className="mb-4 flex-row gap-2">
        {FILTERS.map((f) => (
          <Text
            key={f}
            onPress={() => setFilter(f)}
            className={
              f === filter
                ? 'rounded-full bg-[#0D7377] px-3 py-1 text-xs font-medium text-white'
                : 'rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-500'
            }
          >
            {f}
          </Text>
        ))}
      </View>

      <View className="mb-8 rounded-lg border border-slate-100">
        {filteredLog.map((event) => (
          <AuditEntry key={event.id} event={event} />
        ))}
        {filteredLog.length === 0 && <Text className="p-4 text-sm text-slate-400">No events.</Text>}
      </View>
    </ScrollView>
  )
}
