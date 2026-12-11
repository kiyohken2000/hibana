import React from 'react'
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
} from '@react-navigation/native'
import { colors, getColorScheme } from '../../theme'
import Toast from 'react-native-toast-message'
import { toastConfig } from '../../components/toastConfig'
import TabNavigator from './tabs/Tabs'
import DownloadKeepAwake from '../../components/ai/DownloadKeepAwake'
import PresetWelcome from '../../components/ai/PresetWelcome'

// 外観を替えると下が作り直されるので、どの画面にいたかをここに取っておき、作り直したあとに戻す
let savedState

export default function Navigation() {
  const dark = getColorScheme() === 'dark'
  const base = dark ? DarkTheme : DefaultTheme
  const theme = {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.lightPurple,
      background: colors.background,
      card: colors.surface,
      text: colors.black,
      border: colors.grayFifth,
    },
  }
  return (
    <>
      <NavigationContainer
        theme={theme}
        initialState={savedState}
        onStateChange={(state) => {
          savedState = state
        }}
      >
        <TabNavigator />
      </NavigationContainer>
      <Toast config={toastConfig} />
      <DownloadKeepAwake />
      <PresetWelcome />
    </>
  )
}
