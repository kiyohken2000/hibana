import React from 'react'
import { createStackNavigator } from '@react-navigation/stack'
import { useTranslation } from 'react-i18next'
import { navigationProps } from './navigationProps'

import Try from '../../../scenes/try/Try'
import Measure from '../../../scenes/measure/Measure'
import Compare from '../../../scenes/compare/Compare'
import Models from '../../../scenes/models/Models'
import Settings from '../../../scenes/settings/Settings'
import VerifyLab from '../../../scenes/settings/dev/VerifyLab'

const Stack = createStackNavigator()

// タブごとに 1 つのスタック。画面が増えたら extraScreens に足す。
// extraScreens: [{ name, component, title }]（title は辞書のキーではなく、そのまま出す文字列）
const createTabStack = (name, component, titleKey, extraScreens = []) => {
  const TabStack = () => {
    const { t } = useTranslation()
    return (
      <Stack.Navigator initialRouteName={name} screenOptions={navigationProps}>
        <Stack.Screen
          name={name}
          component={component}
          // タブの一番上の画面はヘッダーを出さない（題名は画面の中に書く）
          options={{ title: t(titleKey), headerShown: false }}
        />
        {extraScreens.map((screen) => (
          <Stack.Screen
            key={screen.name}
            name={screen.name}
            component={screen.component}
            options={{ title: screen.title }}
          />
        ))}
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
  // 検証用の画面は開発ビルドだけ
  __DEV__ ? [{ name: 'VerifyLab', component: VerifyLab, title: 'Verify Lab' }] : [],
)
