import { useEffect, useState } from 'react'
import { Alert, Pressable, ScrollView, Text, View } from 'react-native'
import type { Vehicle } from '@datavault/shared'
import { usePod } from '../../hooks/usePod.js'
import { DataField } from '../../components/DataField.js'

const TABS = ['Vehicle', 'Drivers', 'Claims', 'Financial'] as const
type Tab = (typeof TABS)[number]

export default function DataLockerScreen() {
  const { vehicle, loading, saveVehicle } = usePod()
  const [tab, setTab] = useState<Tab>('Vehicle')
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<Vehicle | null>(vehicle)
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    setDraft(vehicle)
  }, [vehicle])

  function updateDraft<K extends keyof Vehicle>(key: K, value: Vehicle[K]) {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev))
    setDirty(true)
  }

  async function handleSave() {
    if (!draft) return
    try {
      await saveVehicle(draft)
      setEditing(false)
      setDirty(false)
    } catch {
      Alert.alert('Save failed', 'Could not save your vehicle details. Please try again.')
    }
  }

  function handleToggleEdit() {
    if (editing && dirty) {
      Alert.alert('Discard changes?', 'You have unsaved changes.', [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => { setDraft(vehicle); setDirty(false); setEditing(false) } },
      ])
      return
    }
    setEditing((e) => !e)
  }

  return (
    <View className="flex-1 bg-white">
      <View className="flex-row border-b border-slate-100 px-5">
        {TABS.map((t) => (
          <Pressable key={t} onPress={() => setTab(t)} disabled={t === 'Financial'} className="mr-6 py-3">
            <Text
              className={
                t === tab
                  ? 'text-sm font-semibold text-[#0D7377]'
                  : t === 'Financial'
                    ? 'text-sm text-slate-300'
                    : 'text-sm text-slate-500'
              }
            >
              {t}
              {t === 'Financial' ? ' (Soon)' : ''}
            </Text>
          </Pressable>
        ))}
      </View>

      <ScrollView className="flex-1 px-5 pt-4">
        {tab === 'Vehicle' && (
          <>
            <View className="mb-4 flex-row justify-end">
              <Pressable onPress={handleToggleEdit}>
                <Text className="text-sm font-medium text-[#0D7377]">{editing ? 'Cancel' : 'Edit'}</Text>
              </Pressable>
            </View>

            {loading && <Text className="text-sm text-slate-400">Loading…</Text>}

            {!loading && draft && (
              <>
                <DataField label="Registration" value={draft.registration} editable={editing} onChangeText={(v) => updateDraft('registration', v as Vehicle['registration'])} />
                <DataField label="Make" value={draft.make} editable={editing} onChangeText={(v) => updateDraft('make', v)} />
                <DataField label="Model" value={draft.model} editable={editing} onChangeText={(v) => updateDraft('model', v)} />
                <DataField label="Year" value={String(draft.year)} editable={editing} onChangeText={(v) => updateDraft('year', Number(v) || draft.year)} />
                <DataField label="Fuel type" value={draft.fuelType} editable={editing} onChangeText={(v) => updateDraft('fuelType', v as Vehicle['fuelType'])} />
                <DataField label="Body type" value={draft.bodyType} editable={editing} onChangeText={(v) => updateDraft('bodyType', v as Vehicle['bodyType'])} />
                <DataField label="Estimated value (€)" value={String(draft.estimatedValue)} editable={editing} onChangeText={(v) => updateDraft('estimatedValue', Number(v) || draft.estimatedValue)} />
                <DataField label="Annual mileage" value={String(draft.annualMileage)} editable={editing} onChangeText={(v) => updateDraft('annualMileage', Number(v) || draft.annualMileage)} />
                <DataField label="Parking type" value={draft.parkingType} editable={editing} onChangeText={(v) => updateDraft('parkingType', v as Vehicle['parkingType'])} />

                {editing && (
                  <Pressable onPress={handleSave} className="my-6 rounded-md bg-[#0D7377] py-3">
                    <Text className="text-center text-base font-semibold text-white">Save changes</Text>
                  </Pressable>
                )}
              </>
            )}

            {!loading && !draft && (
              <Text className="mt-8 text-center text-sm text-slate-400">No vehicle on file yet.</Text>
            )}
          </>
        )}

        {tab === 'Drivers' && (
          <Text className="mt-8 text-center text-sm text-slate-400">
            Driver records are managed from the auction flow for now — a dedicated editor is planned.
          </Text>
        )}

        {tab === 'Claims' && (
          <Text className="mt-8 text-center text-sm text-slate-400">No claims on file.</Text>
        )}
      </ScrollView>
    </View>
  )
}
