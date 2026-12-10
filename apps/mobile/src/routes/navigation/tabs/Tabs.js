import React from 'react'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import FontIcon from 'react-native-vector-icons/FontAwesome'
import { useTranslation } from 'react-i18next'
import { colors } from 'theme'

import {
  TryStacks,
  MeasureStacks,
  CompareStacks,
  ModelsStacks,
  SettingsStacks,
} from '../stacks/Stacks'

const Tab = createBottomTabNavigator()

const tabs = [
  { name: 'TryTab', component: TryStacks, labelKey: 'tabs.try', icon: 'flask' },
  {
    name: 'MeasureTab',
    component: MeasureStacks,
    labelKey: 'tabs.measure',
    icon: 'tachometer',
  },
  {
    name: 'CompareTab',
    component: CompareStacks,
    labelKey: 'tabs.compare',
    icon: 'bar-chart',
  },
  {
    name: 'ModelsTab',
    component: ModelsStacks,
    labelKey: 'tabs.models',
    icon: 'cube',
  },
  {
    name: 'SettingsTab',
    component: SettingsStacks,
    labelKey: 'tabs.settings',
    icon: 'cog',
  },
]

export default function TabNavigator() {
  const { t } = useTranslation()
  return (
    <Tab.Navigator
      initialRouteName="TryTab"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.lightPurple,
        tabBarInactiveTintColor: colors.gray,
      }}
    >
      {tabs.map(({ name, component, labelKey, icon }) => (
        <Tab.Screen
          key={name}
          name={name}
          component={component}
          options={{
            tabBarLabel: t(labelKey),
            tabBarIcon: ({ color, size }) => (
              <FontIcon name={icon} color={color} size={size} />
            ),
          }}
        />
      ))}
    </Tab.Navigator>
  )
}
