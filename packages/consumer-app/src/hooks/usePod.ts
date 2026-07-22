import { useCallback, useEffect, useState } from 'react'
import type { PodConfig } from '@datavault/shared'
import type { Vehicle } from '@datavault/shared'
import { getPod, readPodData, writePodData } from '../lib/pod-client.js'
import { useWebOIDC } from './useWebOIDC.js'

export function usePod() {
  const { session } = useWebOIDC()
  const [pod, setPod] = useState<PodConfig | null>(null)
  const [vehicle, setVehicle] = useState<Vehicle | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!session) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [podConfig, vehicleData] = await Promise.all([
        getPod(session.userId),
        readPodData<Vehicle>(session.userId, 'insurance/vehicle'),
      ])
      setPod(podConfig)
      setVehicle(vehicleData)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load pod data')
    } finally {
      setLoading(false)
    }
  }, [session])

  useEffect(() => {
    refresh()
  }, [refresh])

  const saveVehicle = useCallback(
    async (data: Vehicle) => {
      if (!session) throw new Error('Not authenticated')
      await writePodData(session.userId, 'insurance/vehicle', data as unknown as Record<string, unknown>)
      setVehicle(data)
    },
    [session],
  )

  return { pod, vehicle, loading, error, refresh, saveVehicle }
}
