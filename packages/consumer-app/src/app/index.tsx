import { Redirect } from 'expo-router'
import { ActivityIndicator, View } from 'react-native'
import { useWebOIDC } from '../hooks/useWebOIDC.js'

/**
 * Not in the original file tree, but required as the app's entry route —
 * without it, `/` has nothing to render. Redirects based on session state
 * once `useWebOIDC` has finished its initial SecureStore read.
 */
export default function Index() {
  const { isAuthenticated, loading } = useWebOIDC()

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-white">
        <ActivityIndicator color="#0D7377" />
      </View>
    )
  }

  return <Redirect href={isAuthenticated ? '/(tabs)/dashboard' : '/(auth)/login'} />
}
