import { useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import { router } from 'expo-router'
import { useWebOIDC } from '../../hooks/useWebOIDC.js'

export default function LoginScreen() {
  const { login } = useWebOIDC()
  const [userId, setUserId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleLogin() {
    if (!userId.trim()) return
    setSubmitting(true)
    setError(null)
    try {
      await login(userId.trim())
      router.replace('/(tabs)/dashboard')
    } catch {
      setError('Could not sign in. Check the userId and try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <View className="flex-1 justify-center bg-white px-6">
      <Text className="mb-1 text-3xl font-bold text-[#0D2240]">DataVault</Text>
      <Text className="mb-8 text-sm text-slate-500">Your data. Your terms. Your quotes.</Text>

      <Text className="mb-2 text-xs uppercase tracking-wide text-slate-500">User ID</Text>
      <TextInput
        value={userId}
        onChangeText={setUserId}
        autoCapitalize="none"
        placeholder="e.g. test-user-001"
        className="mb-4 rounded-md border border-slate-300 px-3 py-3 text-base text-[#0D2240]"
      />

      {error && <Text className="mb-4 text-sm text-red-600">{error}</Text>}

      <Pressable onPress={handleLogin} disabled={submitting} className="rounded-md bg-[#0D2240] py-3">
        <Text className="text-center text-base font-semibold text-white">{submitting ? 'Signing in…' : 'Sign in'}</Text>
      </Pressable>

      <Pressable onPress={() => router.push('/(auth)/register')} className="mt-4">
        <Text className="text-center text-sm text-[#0D7377]">Need a pod? Create one</Text>
      </Pressable>
    </View>
  )
}
