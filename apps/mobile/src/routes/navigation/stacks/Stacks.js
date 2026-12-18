import React from 'react'
import { createStackNavigator } from '@react-navigation/stack'
import { useTranslation } from 'react-i18next'
import { navigationProps } from './navigationProps'

import Try from '../../../scenes/try/Try'
import Measure from '../../../scenes/measure/Measure'
import ToolBench from '../../../scenes/measure/ToolBench'
import Compare from '../../../scenes/compare/Compare'
import Models from '../../../scenes/models/Models'
import Settings from '../../../scenes/settings/Settings'
import VerifyLab from '../../../scenes/settings/dev/VerifyLab'
import Licenses from '../../../scenes/settings/Licenses'
import IrodoriCpuLab from '../../../scenes/settings/dev/IrodoriCpuLab'
import AnswerSettings from '../../../scenes/settings/AnswerSettings'
import Chat from '../../../scenes/try/Chat'
import Assistant from '../../../scenes/try/Assistant'
import Translate from '../../../scenes/try/Translate'
import Vision from '../../../scenes/try/Vision'
import Decide from '../../../scenes/try/Decide'
import Speak from '../../../scenes/try/Speak'
import Draw from '../../../scenes/try/Draw'
import Transcribe from '../../../scenes/try/Transcribe'
import Research from '../../../scenes/try/Research'
import Extract from '../../../scenes/try/Extract'

const Stack = createStackNavigator()

// タブごとに 1 つのスタック。画面が増えたら extraScreens に足す。
// extraScreens: [{ name, component, titleKey }]。titleKey の代わりに title（そのまま出す文字列）も使える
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
            options={{ title: screen.titleKey ? t(screen.titleKey) : screen.title }}
          />
        ))}
      </Stack.Navigator>
    )
  }
  TabStack.displayName = `${name}Stack`
  return TabStack
}

export const TryStacks = createTabStack('Try', Try, 'screens.try.title', [
  { name: 'Assistant', component: Assistant, titleKey: 'try.tasks.assistant.title' },
  { name: 'Chat', component: Chat, titleKey: 'try.tasks.chat.title' },
  { name: 'Research', component: Research, titleKey: 'try.tasks.research.title' },
  { name: 'Translate', component: Translate, titleKey: 'try.tasks.translate.title' },
  { name: 'Vision', component: Vision, titleKey: 'try.tasks.vision.title' },
  { name: 'Extract', component: Extract, titleKey: 'try.tasks.extract.title' },
  { name: 'Draw', component: Draw, titleKey: 'try.tasks.draw.title' },
  { name: 'Decide', component: Decide, titleKey: 'try.tasks.decide.title' },
  { name: 'Speak', component: Speak, titleKey: 'try.tasks.speak.title' },
  { name: 'Transcribe', component: Transcribe, titleKey: 'try.tasks.transcribe.title' },
])
export const MeasureStacks = createTabStack(
  'Measure',
  Measure,
  'screens.measure.title',
  [{ name: 'ToolBench', component: ToolBench, titleKey: 'toolBench.title' }],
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
  [
    { name: 'AnswerSettings', component: AnswerSettings, titleKey: 'settings.answer.title' },
    { name: 'Licenses', component: Licenses, titleKey: 'settings.licenses.title' },
    // 検証用の画面は開発ビルドだけ
    ...(__DEV__
      ? [
          { name: 'VerifyLab', component: VerifyLab, title: 'Verify Lab' },
          { name: 'IrodoriCpuLab', component: IrodoriCpuLab, title: 'irodori-cpu Lab' },
        ]
      : []),
  ],
)
