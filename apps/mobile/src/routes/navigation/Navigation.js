import React from 'react'
import { NavigationContainer } from '@react-navigation/native'
import Toast from 'react-native-toast-message'
import TabNavigator from './tabs/Tabs'
import DownloadKeepAwake from '../../components/ai/DownloadKeepAwake'

export default function Navigation() {
  return (
    <>
      <NavigationContainer>
        <TabNavigator />
      </NavigationContainer>
      <Toast />
      <DownloadKeepAwake />
    </>
  )
}
