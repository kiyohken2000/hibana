import React from 'react'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { Ionicons } from '@expo/vector-icons'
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
    icon: 'speedometer',
  },
  {
    name: 'CompareTab',
    component: CompareStacks,
    labelKey: 'tabs.compare',
    icon: 'podium',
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
    icon: 'settings',
  },
]

export default function TabNavigator() {
  const { t } = useTranslation()
  return (
    <Tab.Navigator
      initialRouteName="TryTab"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.iosBlue,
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
              <Ionicons name={icon} color={color} size={size} />
            ),
          }}
        />
      ))}
    </Tab.Navigator>
  )
}
