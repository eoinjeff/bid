import { useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import { createPod } from '../../lib/pod-client.js'
import { useWebOIDC } from '../../hooks/useWebOIDC.js'

export default function RegisterScreen() {
  const { login } = useWebOIDC()
  const [userId, setUserId] = useState('')
  const [email, setEmail] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleRegister() {
    if (!userId.trim() || !email.trim() || !displayName.trim()) return
    setSubmitting(true)
    setError(null)
    try {
      const pod = await createPod(userId.trim(), email.trim(), displayName.trim())
      await login(pod.userId, pod.webId)
      router.replace('/(tabs)/dashboard')
    } catch {
      setError('Could not create your pod. That userId may already be taken.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <View className="flex-1 justify-center bg-white px-6">
      <Text className="mb-1 text-3xl font-bold text-[#0D2240]">Create your pod</Text>
      <Text className="mb-8 text-sm text-slate-500">
        Your personal data pod stays under your control — insurers only ever see what you consent to share.
      </Text>

      <Text className="mb-2 text-xs uppercase tracking-wide text-slate-500">User ID</Text>
      <TextInput
        value={userId}
        onChangeText={setUserId}
        autoCapitalize="none"
        placeholder="e.g. test-user-001"
        className="mb-4 rounded-md border border-slate-300 px-3 py-3 text-base text-[#0D2240]"
      />

      <Text className="mb-2 text-xs uppercase tracking-wide text-slate-500">Email</Text>
      <TextInput
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        placeholder="you@example.ie"
        className="mb-4 rounded-md border border-slate-300 px-3 py-3 text-base text-[#0D2240]"
      />

      <Text className="mb-2 text-xs uppercase tracking-wide text-slate-500">Display name</Text>
      <TextInput
        value={displayName}
        onChangeText={setDisplayName}
        placeholder="Jane Doe"
        className="mb-4 rounded-md border border-slate-300 px-3 py-3 text-base text-[#0D2240]"
      />

      {error && <Text className="mb-4 text-sm text-red-600">{error}</Text>}

      <Pressable onPress={handleRegister} disabled={submitting} className="rounded-md bg-[#0D2240] py-3">
        <Text className="text-center text-base font-semibold text-white">
          {submitting ? 'Creating pod…' : 'Create pod'}
        </Text>
      </Pressable>

      <Pressable onPress={() => router.back()} className="mt-4">
        <Text className="text-center text-sm text-[#0D7377]">Already have a pod? Sign in</Text>
      </Pressable>
    </View>
  )
}
