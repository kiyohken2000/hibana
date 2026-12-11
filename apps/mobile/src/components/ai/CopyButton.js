// 文の横に置くコピーのボタン。押すとクリップボードに入れ、トーストで知らせ、少しのあいだ ✓ に変わる。
import React, { useEffect, useRef, useState } from 'react'
import { Pressable } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import Toast from 'react-native-toast-message'
import { Ionicons } from '@expo/vector-icons'
import { useTranslation } from 'react-i18next'
import { colors } from '../../theme'

export default function CopyButton({
  text,
  testID = 'copy-button',
  style,
  color = colors.grayPrimary,
  doneColor = colors.purple,
}) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = async () => {
    await Clipboard.setStringAsync(text ?? '')
    setCopied(true)
    Toast.show({
      type: 'success',
      text1: t('common.copied'),
      visibilityTime: 1500,
    })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 1500)
  }

  return (
    <Pressable
      testID={testID}
      onPress={copy}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={copied ? t('common.copied') : t('common.copy')}
      style={style}
    >
      <Ionicons
        name={copied ? 'checkmark' : 'copy-outline'}
        size={16}
        color={copied ? doneColor : color}
      />
    </Pressable>
  )
}
