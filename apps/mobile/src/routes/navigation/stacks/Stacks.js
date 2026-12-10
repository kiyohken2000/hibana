import React from 'react'
import { createStackNavigator } from '@react-navigation/stack'
import { useTranslation } from 'react-i18next'
import { navigationProps } from './navigationProps'
import GradientHeader from '../../../components/GradientHeader'

import Try from '../../../scenes/try/Try'
import Measure from '../../../scenes/measure/Measure'
import Compare from '../../../scenes/compare/Compare'
import Models from '../../../scenes/models/Models'
import Settings from '../../../scenes/settings/Settings'

const Stack = createStackNavigator()

// タブごとに 1 つのスタック。画面が増えたらここに足す。
const createTabStack = (name, component, titleKey) => {
  const TabStack = () => {
    const { t } = useTranslation()
    return (
      <Stack.Navigator initialRouteName={name} screenOptions={navigationProps}>
        <Stack.Screen
          name={name}
          component={component}
          options={{
            title: t(titleKey),
            headerBackground: () => <GradientHeader />,
          }}
        />
      </Stack.Navigator>
    )
  }
  TabStack.displayName = `${name}Stack`
  return TabStack
}

export const TryStacks = createTabStack('Try', Try, 'screens.try.title')
export const MeasureStacks = createTabStack(
  'Measure',
  Measure,
  'screens.measure.title',
)
export const CompareStacks = createTabStack(
  'Compare',
  Compare,
  'screens.compare.title',
)
export const ModelsStacks = createTabStack(
  'Models',
  Models,
  'screens.models.title',
)
export const SettingsStacks = createTabStack(
  'Settings',
  Settings,
  'screens.settings.title',
)
