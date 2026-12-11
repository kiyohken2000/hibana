import React, { useState, useEffect } from 'react'
import { View } from 'react-native'
import { Provider } from 'react-redux'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import store from 'utils/store'
import 'utils/ignore'
import './i18n'
import useLanguageSync from './i18n/useLanguageSync'
import { runLlamaSmoke, shouldRunLlamaSmoke } from './dev/autoLlamaSmoke'
import initRevenueCat from './utils/revenuecat'

// assets
import { imageAssets } from 'theme/images'
import { fontAssets } from 'theme/fonts'
import Router from './routes'
import ThemeProvider from './theme/ThemeProvider'

export default function App() {
  // state
  const [didLoad, setDidLoad] = useState(false)
  useLanguageSync()

  // handler
  const handleLoadAssets = async () => {
    // assets preloading
    await Promise.all([...imageAssets, ...fontAssets])
    setDidLoad(true)
  }

  // lifecycle
  useEffect(() => {
    handleLoadAssets()
    initRevenueCat()
    if (shouldRunLlamaSmoke()) runLlamaSmoke()
  }, [])

  // rendering
  if (!didLoad) return <View />
  return (
    <SafeAreaProvider>
      <KeyboardProvider>
        <Provider store={store}>
          {/* 外観（ライト / ダーク）とステータスバーの文字色 */}
          <ThemeProvider>
            <Router />
          </ThemeProvider>
        </Provider>
      </KeyboardProvider>
    </SafeAreaProvider>
  )
}
