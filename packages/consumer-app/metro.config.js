// The build spec's directory layout nests Expo Router's app directory
// under `src/app` rather than Expo's zero-config default of `app` at the
// project root. `expo-router/entry` resolves its root from
// EXPO_ROUTER_APP_ROOT, so we point it at `src/app` here before handing
// off to the default Expo Metro config.
const path = require('node:path')
const { getDefaultConfig } = require('expo/metro-config')

process.env.EXPO_ROUTER_APP_ROOT = path.resolve(__dirname, 'src/app')

module.exports = getDefaultConfig(__dirname)
