// 会話を消すボタンをヘッダーの右に出す（なんでも、話す）。
// 押すと確かめてから onClear を呼ぶ。返事を書いている途中と、会話がないときは押せない。
import React, { useLayoutEffect } from 'react'
import { Alert, TouchableOpacity } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { colors } from '../../theme'

export default function useClearChat({ enabled, onClear, testID = 'chat-clear' }) {
  const navigation = useNavigation()
  const { t } = useTranslation()

  useLayoutEffect(() => {
    const confirm = () =>
      Alert.alert(t('clearChat.title'), t('clearChat.message'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('clearChat.confirm'), style: 'destructive', onPress: onClear },
      ])
    navigation.setOptions({
      headerRight: () => (
        <TouchableOpacity
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={t('clearChat.title')}
          disabled={!enabled}
          onPress={confirm}
          hitSlop={10}
          style={{ paddingHorizontal: 4, opacity: enabled ? 1 : 0.3 }}
        >
          <Ionicons name="trash-outline" size={22} color={colors.accentText} />
        </TouchableOpacity>
      ),
    })
  }, [navigation, enabled, onClear, t, testID])
}
